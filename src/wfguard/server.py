"""Local HTTP server backing the wfguard interactive web panel."""

from __future__ import annotations

import hashlib
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib import resources
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from wfguard import __version__
from wfguard.github_client import (
    GitHubError,
    get_authenticated_user,
    list_scannable_repos,
    resolve_github_token,
    validate_git_ref,
    validate_repo_name,
)
from wfguard.rules import ALL_RULES

_VALID_FAIL_ON = {"info", "low", "medium", "high", "critical", "none"}
_RULE_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]+$")
_MAX_BODY_BYTES = 1_048_576  # 1 MiB
_DEFAULT_TIMEOUT_SECONDS = 30
_REPO_CACHE_TTL_SECONDS = 120.0
_REPO_CACHE_LOCK = threading.Lock()
_REPO_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


def clear_repo_cache() -> None:
    """Clear the in-memory scannable repository cache."""
    with _REPO_CACHE_LOCK:
        _REPO_CACHE.clear()


def _read_web_asset(filename: str) -> bytes:
    """Load a static web asset packaged inside wfguard.web."""
    asset = resources.files("wfguard").joinpath("web", filename)
    return asset.read_bytes()


def _sanitize_ignore(raw_ignore: str) -> list[str]:
    """Validate and normalize comma-separated rule IDs."""
    tokens: list[str] = []
    for part in raw_ignore.split(","):
        cleaned = part.strip().upper()
        if cleaned:
            if not _RULE_TOKEN_RE.match(cleaned):
                raise ValueError(f"Invalid rule ID format: '{part.strip()}'")
            tokens.append(cleaned)
    return tokens


def _run_cli(
    args: list[str],
    cwd: Path,
    *,
    extra_env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    """Execute wfguard CLI safely as a subprocess without a shell."""
    cmd = [sys.executable, "-m", "wfguard.cli", *args]
    env = None
    if extra_env:
        env = os.environ.copy()
        env.update(extra_env)
    return subprocess.run(  # noqa: S603
        cmd,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        timeout=_DEFAULT_TIMEOUT_SECONDS,
        check=False,
    )


def execute_github_status(explicit_token: str | None = None) -> tuple[int, dict[str, Any]]:
    """Return GitHub connection status and authenticated login if available."""
    token, source = resolve_github_token(explicit_token)
    if not token:
        return HTTPStatus.OK, {"connected": False, "user": None, "source": "none"}
    try:
        user = get_authenticated_user(token)
        return HTTPStatus.OK, {"connected": bool(user), "user": user, "source": source}
    except GitHubError as exc:
        return exc.status_code, {
            "connected": False,
            "user": None,
            "source": source,
            "error": str(exc),
        }


def execute_github_repos(
    explicit_token: str | None = None,
    *,
    force_refresh: bool = False,
) -> tuple[int, dict[str, Any]]:
    """Fetch scannable repositories (containing workflow YAML files) with short-lived caching."""
    token, source = resolve_github_token(explicit_token)
    cache_key = hashlib.sha256(f"{source}:{token or ''}".encode()).hexdigest()
    now = time.monotonic()

    if not force_refresh:
        with _REPO_CACHE_LOCK:
            cached = _REPO_CACHE.get(cache_key)
            if cached is not None and (now - cached[0]) < _REPO_CACHE_TTL_SECONDS:
                return HTTPStatus.OK, cached[1]

    try:
        user = get_authenticated_user(token)
        repos = list_scannable_repos(token)
        payload = {
            "user": user,
            "source": source,
            "repos": [
                {
                    "full_name": r.full_name,
                    "private": r.private,
                    "default_branch": r.default_branch,
                    "updated_at": r.updated_at,
                    "html_url": r.html_url,
                    "description": r.description,
                    "workflow_count": r.workflow_count,
                }
                for r in repos
            ],
        }
        with _REPO_CACHE_LOCK:
            _REPO_CACHE[cache_key] = (time.monotonic(), payload)
        return HTTPStatus.OK, payload
    except GitHubError as exc:
        return exc.status_code, {"error": str(exc)}


def execute_scan_request(
    payload: dict[str, Any],
    workspace_dir: Path,
    *,
    header_token: str | None = None,
) -> tuple[int, dict[str, Any]]:
    """Run wfguard scan in the background for a local path, pasted YAML, or GitHub repo."""
    fail_on = str(payload.get("fail_on", "high")).strip().lower()
    if fail_on not in _VALID_FAIL_ON:
        return HTTPStatus.BAD_REQUEST, {"error": f"Invalid fail_on value: '{fail_on}'"}

    try:
        ignore_tokens = _sanitize_ignore(str(payload.get("ignore", "")))
    except ValueError as exc:
        return HTTPStatus.BAD_REQUEST, {"error": str(exc)}

    yaml_content = payload.get("yaml_content")
    github_repo_raw = str(payload.get("github_repo", "")).strip()
    github_ref_raw = str(payload.get("ref", "")).strip() or None
    raw_path = str(payload.get("path", ".")).strip() or "."

    temp_file: Path | None = None
    extra_env: dict[str, str] | None = None
    is_github_scan = False
    try:
        if github_repo_raw:
            try:
                valid_repo = validate_repo_name(github_repo_raw)
                valid_ref = validate_git_ref(github_ref_raw)
            except GitHubError as exc:
                return exc.status_code, {"error": str(exc)}

            is_github_scan = True
            if header_token and header_token.strip():
                extra_env = {"WFGUARD_GITHUB_TOKEN": header_token.strip()}

            target_args = ["--github", valid_repo]
            if valid_ref:
                target_args.extend(["--ref", valid_ref])
            display_args = ["wfguard", "scan", *target_args, "--fail-on", fail_on]
            common_args = ["scan", *target_args, "--fail-on", fail_on]
        elif isinstance(yaml_content, str) and yaml_content.strip():
            with tempfile.NamedTemporaryFile(
                mode="w",
                suffix=".yml",
                prefix="wfguard-paste-",
                encoding="utf-8",
                delete=False,
            ) as handle:
                handle.write(yaml_content)
                temp_file = Path(handle.name)
            scan_target = str(temp_file)
            display_target = "<pasted-workflow.yml>"
            common_args = ["scan", scan_target, "--fail-on", fail_on]
            display_args = ["wfguard", "scan", display_target, "--fail-on", fail_on]
        else:
            common_args = ["scan", raw_path, "--fail-on", fail_on]
            display_args = ["wfguard", "scan", raw_path, "--fail-on", fail_on]

        if ignore_tokens:
            ignore_str = ",".join(ignore_tokens)
            common_args.extend(["--ignore", ignore_str])
            display_args.extend(["--ignore", ignore_str])

        sarif_base = ["scan", *common_args[1 : common_args.index("--fail-on")], "--fail-on", "none"]
        json_proc = _run_cli(
            [*common_args, "--format", "json"],
            cwd=workspace_dir,
            extra_env=extra_env,
        )
        term_proc = _run_cli(
            [*common_args, "--format", "terminal", "--no-color"],
            cwd=workspace_dir,
            extra_env=extra_env,
        )
        sarif_proc = _run_cli(
            [*sarif_base, "--format", "sarif"],
            cwd=workspace_dir,
            extra_env=extra_env,
        )

        display_command = " ".join(shlex.quote(part) for part in display_args)

        if json_proc.returncode == 2 and not json_proc.stdout.strip():
            return HTTPStatus.BAD_REQUEST, {
                "command": display_command,
                "exit_code": json_proc.returncode,
                "error": json_proc.stderr.strip() or "Scan failed.",
            }

        try:
            json_report = json.loads(json_proc.stdout)
        except json.JSONDecodeError:
            return HTTPStatus.INTERNAL_SERVER_ERROR, {
                "command": display_command,
                "exit_code": json_proc.returncode,
                "error": json_proc.stderr.strip() or "Unexpected non-JSON CLI output.",
            }

        if temp_file is not None:
            temp_str = str(temp_file)
            display_target = "<pasted-workflow.yml>"
            json_report["files"] = [
                display_target if f == temp_str else f for f in json_report.get("files", [])
            ]
            for finding in json_report.get("findings", []):
                if finding.get("file_path") == temp_str:
                    finding["file_path"] = display_target
            for err in json_report.get("errors", []):
                if err.get("file_path") == temp_str:
                    err["file_path"] = display_target

        terminal_output = term_proc.stdout
        sarif_output = sarif_proc.stdout
        if temp_file is not None:
            terminal_output = terminal_output.replace(str(temp_file), "<pasted-workflow.yml>")
            sarif_output = sarif_output.replace(str(temp_file), "<pasted-workflow.yml>")

        notice = ""
        if is_github_scan and json_report.get("summary", {}).get("files_scanned", 0) == 0:
            notice = (
                f"'{github_repo_raw}' reposunda .github/workflows klasoru "
                "veya YAML dosyasi bulunamadi."
            )

        return HTTPStatus.OK, {
            "command": display_command,
            "exit_code": json_proc.returncode,
            "stderr": json_proc.stderr.strip(),
            "notice": notice,
            "report": json_report,
            "terminal_output": terminal_output,
            "sarif_output": sarif_output,
        }
    except subprocess.TimeoutExpired:
        return HTTPStatus.GATEWAY_TIMEOUT, {"error": "Background scan command timed out."}
    finally:
        if temp_file is not None and temp_file.exists():
            temp_file.unlink(missing_ok=True)


def execute_rules_request(workspace_dir: Path) -> dict[str, Any]:
    """Run 'wfguard rules' in the background and combine with structured rule metadata."""
    proc = _run_cli(["rules"], cwd=workspace_dir)
    return {
        "command": "wfguard rules",
        "exit_code": proc.returncode,
        "terminal_output": proc.stdout,
        "rules": [
            {
                "rule_id": r.metadata.rule_id,
                "title": r.metadata.title,
                "severity": r.metadata.severity.value,
                "cwe": r.metadata.cwe,
                "description": r.metadata.description,
                "remediation": r.metadata.remediation,
            }
            for r in ALL_RULES
        ],
    }


def make_handler(workspace_dir: Path) -> type[BaseHTTPRequestHandler]:
    """Create a request handler bound to workspace_dir."""

    class PanelHandler(BaseHTTPRequestHandler):
        """HTTP handler serving the static UI and background CLI endpoints."""

        def log_message(self, format: str, *args: object) -> None:
            return

        def _send_security_headers(self) -> None:
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Cache-Control", "no-store")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; img-src 'self' data:; "
                "style-src 'self' https://fonts.googleapis.com; "
                "font-src 'self' https://fonts.gstatic.com; "
                "script-src 'self'",
            )

        def _send_json(self, status: int, data: dict[str, Any]) -> None:
            encoded = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self._send_security_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def _send_bytes(self, status: int, content_type: str, body: bytes) -> None:
            self.send_response(status)
            self._send_security_headers()
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:  # noqa: N802
            parsed_url = urlparse(self.path)
            path_only = parsed_url.path
            query_params = parse_qs(parsed_url.query)
            if path_only == "/api/health":
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "status": "ok",
                        "version": __version__,
                        "workspace": str(workspace_dir),
                    },
                )
                return

            if path_only == "/api/rules":
                self._send_json(HTTPStatus.OK, execute_rules_request(workspace_dir))
                return

            if path_only == "/api/github/status":
                header_token = self.headers.get("X-GitHub-Token")
                status, data = execute_github_status(header_token)
                self._send_json(status, data)
                return

            if path_only == "/api/github/repos":
                header_token = self.headers.get("X-GitHub-Token")
                refresh_flag = query_params.get("refresh", ["0"])[0] in ("1", "true", "yes")
                status, data = execute_github_repos(header_token, force_refresh=refresh_flag)
                self._send_json(status, data)
                return

            if path_only in ("/", "/index.html"):
                body = _read_web_asset("index.html")
                self._send_bytes(HTTPStatus.OK, "text/html; charset=utf-8", body)
                return
            if path_only == "/app.css":
                body = _read_web_asset("app.css")
                self._send_bytes(HTTPStatus.OK, "text/css; charset=utf-8", body)
                return
            if path_only == "/app.js":
                body = _read_web_asset("app.js")
                self._send_bytes(HTTPStatus.OK, "application/javascript; charset=utf-8", body)
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

        def do_POST(self) -> None:  # noqa: N802
            path_only = self.path.split("?", 1)[0]
            if path_only != "/api/scan":
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
                return

            raw_len = self.headers.get("Content-Length", "0")
            try:
                content_length = int(raw_len)
            except ValueError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid Content-Length"})
                return

            if content_length <= 0 or content_length > _MAX_BODY_BYTES:
                self._send_json(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                    {"error": "Request body is empty or exceeds 1 MiB limit."},
                )
                return

            raw_body = self.rfile.read(content_length)
            try:
                payload = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body."})
                return

            if not isinstance(payload, dict):
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "JSON payload must be an object."},
                )
                return

            header_token = self.headers.get("X-GitHub-Token")
            status, response_data = execute_scan_request(
                payload,
                workspace_dir,
                header_token=header_token,
            )
            self._send_json(status, response_data)

    return PanelHandler


def serve_panel(
    *,
    host: str = "127.0.0.1",
    port: int = 8765,
    workspace_dir: Path | None = None,
    open_browser: bool = False,
) -> None:
    """Start the local web panel server until interrupted."""
    target_dir = (workspace_dir or Path.cwd()).resolve()
    server = ThreadingHTTPServer((host, port), make_handler(target_dir))
    actual_port = server.server_address[1]
    url = f"http://{host}:{actual_port}"
    threading.Thread(target=execute_github_repos, daemon=True).start()
    print(f"wfguard panel running at {url} (workspace: {target_dir})")
    print("Press Ctrl+C to stop.")
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down wfguard panel.")
    finally:
        server.server_close()
