"""GitHub REST API client for listing repositories and fetching workflow files."""

from __future__ import annotations

import base64
import http.client
import json
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote

from wfguard import __version__

_REPO_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_REF_NAME_RE = re.compile(r"^[A-Za-z0-9_./-]+$")
_MAX_WORKFLOW_FILES = 100
_MAX_WORKFLOW_BYTES = 1_048_576  # 1 MiB
_YAML_SUFFIXES = {".yml", ".yaml"}


class GitHubError(Exception):
    """Raised when a GitHub API request or validation fails."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class GitHubRepo:
    """Repository metadata returned by the GitHub API."""

    full_name: str
    private: bool
    default_branch: str
    updated_at: str
    html_url: str
    description: str = ""
    workflow_count: int = 0


def validate_repo_name(repo: str) -> str:
    """Validate an owner/repo identifier against path traversal and injection."""
    cleaned = repo.strip()
    if not _REPO_NAME_RE.match(cleaned) or ".." in cleaned:
        raise GitHubError(400, f"Invalid GitHub repository format: '{repo}'. Use owner/repo.")
    return cleaned


def validate_git_ref(ref: str | None) -> str | None:
    """Validate an optional git branch, tag, or commit SHA."""
    if ref is None:
        return None
    cleaned = ref.strip()
    if not cleaned:
        return None
    if not _REF_NAME_RE.match(cleaned) or ".." in cleaned:
        raise GitHubError(400, f"Invalid git ref format: '{ref}'.")
    return cleaned


def resolve_github_token(explicit_token: str | None = None) -> tuple[str | None, str]:
    """Resolve a GitHub token from explicit input, environment, or gh CLI."""
    if explicit_token and explicit_token.strip():
        return explicit_token.strip(), "manual-token"

    for env_key in ("WFGUARD_GITHUB_TOKEN", "GITHUB_TOKEN", "GH_TOKEN"):
        val = os.environ.get(env_key, "").strip()
        if val:
            return val, "env-token"

    gh_bin = shutil.which("gh")
    if gh_bin:
        try:
            proc = subprocess.run(  # noqa: S603
                [gh_bin, "auth", "token"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            token = proc.stdout.strip()
            if proc.returncode == 0 and token:
                return token, "gh-cli"
        except (OSError, subprocess.TimeoutExpired):
            pass

    return None, "none"


def _github_get_json(api_path: str, token: str | None = None) -> Any:
    """Perform an HTTPS GET request against api.github.com and decode JSON."""
    headers = {
        "User-Agent": f"wfguard/{__version__}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    conn = http.client.HTTPSConnection("api.github.com", timeout=15)
    try:
        conn.request("GET", api_path, headers=headers)
        resp = conn.getresponse()
        raw_body = resp.read()
    except OSError as exc:
        raise GitHubError(502, f"Could not reach api.github.com: {exc}") from exc
    finally:
        conn.close()

    try:
        parsed = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except (UnicodeDecodeError, json.JSONDecodeError):
        parsed = {}

    if 200 <= resp.status < 300:
        return parsed

    api_msg = parsed.get("message", "") if isinstance(parsed, dict) else ""
    if resp.status == 401:
        raise GitHubError(
            401,
            "GitHub authentication failed. Run 'gh auth login' or provide a valid token.",
        )
    if resp.status == 403:
        raise GitHubError(403, f"GitHub API access denied or rate limited: {api_msg}".strip())
    if resp.status == 404:
        raise GitHubError(404, api_msg or "GitHub resource not found.")
    raise GitHubError(resp.status, f"GitHub API error ({resp.status}): {api_msg}".strip())


def get_authenticated_user(token: str | None) -> str | None:
    """Return the authenticated GitHub login name, or None if unauthenticated."""
    if not token:
        return None
    data = _github_get_json("/user", token=token)
    if isinstance(data, dict):
        login = data.get("login")
        return str(login) if login else None
    return None


def list_user_repos(token: str | None, *, max_pages: int = 5) -> list[GitHubRepo]:
    """List repositories accessible to the authenticated GitHub user."""
    if not token:
        raise GitHubError(
            401,
            "GitHub token not found. Authenticate with 'gh auth login' or pass a token.",
        )

    repos: list[GitHubRepo] = []
    for page in range(1, max_pages + 1):
        api_path = (
            f"/user/repos?per_page=100&sort=updated"
            f"&affiliation=owner,collaborator,organization_member&page={page}"
        )
        items = _github_get_json(api_path, token=token)
        if not isinstance(items, list) or not items:
            break

        for item in items:
            if not isinstance(item, dict):
                continue
            full_name = str(item.get("full_name", "")).strip()
            if not full_name:
                continue
            repos.append(
                GitHubRepo(
                    full_name=full_name,
                    private=bool(item.get("private", False)),
                    default_branch=str(item.get("default_branch") or "main"),
                    updated_at=str(item.get("updated_at") or ""),
                    html_url=str(item.get("html_url") or ""),
                    description=str(item.get("description") or ""),
                )
            )

        if len(items) < 100:
            break

    return repos


def count_repo_workflows(repo_full_name: str, token: str | None = None) -> int:
    """Return number of YAML workflow files in .github/workflows, or 0 if absent."""
    try:
        valid_repo = validate_repo_name(repo_full_name)
        entries = _github_get_json(
            f"/repos/{valid_repo}/contents/.github/workflows",
            token=token,
        )
    except GitHubError:
        return 0

    if not isinstance(entries, list):
        return 0

    return sum(
        1
        for entry in entries
        if isinstance(entry, dict)
        and entry.get("type") == "file"
        and Path(str(entry.get("name", ""))).suffix.lower() in _YAML_SUFFIXES
    )


def list_scannable_repos(
    token: str | None,
    *,
    max_pages: int = 5,
    max_workers: int = 12,
) -> list[GitHubRepo]:
    """Return only accessible repositories that contain at least one workflow YAML file."""
    all_repos = list_user_repos(token, max_pages=max_pages)
    if not all_repos:
        return []

    def _inspect(repo: GitHubRepo) -> GitHubRepo | None:
        wf_count = count_repo_workflows(repo.full_name, token=token)
        if wf_count <= 0:
            return None
        return GitHubRepo(
            full_name=repo.full_name,
            private=repo.private,
            default_branch=repo.default_branch,
            updated_at=repo.updated_at,
            html_url=repo.html_url,
            description=repo.description,
            workflow_count=wf_count,
        )

    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        results = list(pool.map(_inspect, all_repos))

    return [repo for repo in results if repo is not None]


def fetch_workflow_files(
    repo: str,
    dest_dir: Path,
    *,
    ref: str | None = None,
    token: str | None = None,
) -> list[Path]:
    """Download .github/workflows YAML files from a GitHub repository into dest_dir."""
    valid_repo = validate_repo_name(repo)
    valid_ref = validate_git_ref(ref)
    ref_query = f"?ref={quote(valid_ref, safe='')}" if valid_ref else ""

    contents_path = f"/repos/{valid_repo}/contents/.github/workflows{ref_query}"
    try:
        entries = _github_get_json(contents_path, token=token)
    except GitHubError as exc:
        if exc.status_code == 404:
            return []
        raise

    if not isinstance(entries, list):
        return []

    workflows_dir = dest_dir / ".github" / "workflows"
    workflows_dir.mkdir(parents=True, exist_ok=True)
    saved_files: list[Path] = []

    for entry in entries:
        if len(saved_files) >= _MAX_WORKFLOW_FILES:
            break
        if not isinstance(entry, dict) or entry.get("type") != "file":
            continue

        raw_name = str(entry.get("name", ""))
        safe_name = Path(raw_name).name
        if not safe_name or Path(safe_name).suffix.lower() not in _YAML_SUFFIXES:
            continue

        file_size = int(entry.get("size") or 0)
        if file_size > _MAX_WORKFLOW_BYTES:
            continue

        file_api_path = (
            f"/repos/{valid_repo}/contents/.github/workflows/{quote(safe_name, safe='')}{ref_query}"
        )
        file_obj = _github_get_json(file_api_path, token=token)
        if not isinstance(file_obj, dict):
            continue

        encoded_content = file_obj.get("content")
        encoding = file_obj.get("encoding")
        if not isinstance(encoded_content, str) or encoding != "base64":
            continue

        decoded = base64.b64decode(encoded_content)
        if len(decoded) > _MAX_WORKFLOW_BYTES:
            continue

        out_path = workflows_dir / safe_name
        out_path.write_bytes(decoded)
        saved_files.append(out_path)

    return saved_files
