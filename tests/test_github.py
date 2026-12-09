"""Tests for GitHub API client, CLI --github mode, and GitHub panel endpoints."""

from __future__ import annotations

import base64
import http.client
import json
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

from wfguard import github_client
from wfguard.cli import main
from wfguard.server import (
    clear_repo_cache,
    execute_github_repos,
    execute_github_status,
    make_handler,
)

REPO_ROOT = Path(__file__).resolve().parent.parent


@contextmanager
def _running_panel() -> Iterator[int]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(REPO_ROOT))
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield port
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def test_validate_repo_and_ref_rejects_traversal() -> None:
    assert github_client.validate_repo_name("Yes526-tech/wfguard") == "Yes526-tech/wfguard"
    with pytest.raises(github_client.GitHubError):
        github_client.validate_repo_name("../etc/passwd")
    with pytest.raises(github_client.GitHubError):
        github_client.validate_repo_name("owner/repo;rm")
    with pytest.raises(github_client.GitHubError):
        github_client.validate_git_ref("../../main")


def test_fetch_workflow_files_and_list_repos(monkeypatch, tmp_path: Path) -> None:
    sample_wf = (
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  ci:\n"
        "    runs-on: ubuntu-latest\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4\n"
    )
    encoded = base64.b64encode(sample_wf.encode("utf-8")).decode("ascii")

    def fake_get(api_path: str, token: str | None = None):
        if api_path.startswith("/user/repos"):
            return [
                {
                    "full_name": "Yes526-tech/wfguard",
                    "private": False,
                    "default_branch": "main",
                    "updated_at": "2026-12-09T09:00:00Z",
                    "html_url": "https://github.com/Yes526-tech/wfguard",
                    "description": "Auditor",
                },
                {
                    "full_name": "Yes526-tech/auto_video",
                    "private": False,
                    "default_branch": "main",
                    "updated_at": "2026-12-09T08:00:00Z",
                    "html_url": "https://github.com/Yes526-tech/auto_video",
                    "description": "No workflows",
                },
            ]
        if api_path == "/user":
            return {"login": "Yes526-tech"}
        if api_path == "/repos/Yes526-tech/wfguard/contents/.github/workflows":
            return [
                {"type": "file", "name": "ci.yml", "size": len(sample_wf)},
                {"type": "file", "name": "README.md", "size": 10},
            ]
        if api_path == "/repos/Yes526-tech/wfguard/contents/.github/workflows/ci.yml":
            return {"encoding": "base64", "content": encoded}
        raise github_client.GitHubError(404, "Not found")

    monkeypatch.setattr(github_client, "_github_get_json", fake_get)

    dummy_auth = "mock-auth-value"
    repos = github_client.list_user_repos(dummy_auth)
    assert len(repos) == 2

    scannable = github_client.list_scannable_repos(dummy_auth)
    assert len(scannable) == 1
    assert scannable[0].full_name == "Yes526-tech/wfguard"
    assert scannable[0].workflow_count == 1

    files = github_client.fetch_workflow_files(
        "Yes526-tech/wfguard", tmp_path, token=dummy_auth
    )
    assert len(files) == 1
    assert files[0].name == "ci.yml"

    missing = github_client.fetch_workflow_files(
        "Yes526-tech/no-wf", tmp_path, token=dummy_auth
    )
    assert missing == []

    status_code, status_body = execute_github_status(dummy_auth)
    assert status_code == 200
    assert status_body["user"] == "Yes526-tech"

    clear_repo_cache()
    repos_code, repos_body = execute_github_repos(dummy_auth)
    assert repos_code == 200
    assert len(repos_body["repos"]) == 1
    assert repos_body["repos"][0]["full_name"] == "Yes526-tech/wfguard"
    assert repos_body["repos"][0]["workflow_count"] == 1

    cached_code, cached_body = execute_github_repos(dummy_auth)
    assert cached_code == 200
    assert cached_body == repos_body


def test_cli_github_scan_rewrites_paths(monkeypatch, capsys) -> None:
    sample_wf = (
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  ci:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4\n"
    )

    def fake_fetch(repo: str, dest_dir: Path, *, ref: str | None = None, token: str | None = None):
        wf_dir = dest_dir / ".github" / "workflows"
        wf_dir.mkdir(parents=True, exist_ok=True)
        target = wf_dir / "ci.yml"
        target.write_text(sample_wf, encoding="utf-8")
        return [target]

    monkeypatch.setattr("wfguard.cli.fetch_workflow_files", fake_fetch)
    monkeypatch.setattr("wfguard.cli.resolve_github_token", lambda: ("tok", "env-token"))

    exit_code = main(["scan", "--github", "Yes526-tech/demo", "--format", "json"])
    assert exit_code == 1
    payload = json.loads(capsys.readouterr().out)
    assert payload["files"] == ["Yes526-tech/demo/.github/workflows/ci.yml"]
    assert payload["findings"][0]["file_path"] == "Yes526-tech/demo/.github/workflows/ci.yml"


def test_panel_rejects_invalid_github_repo() -> None:
    with _running_panel() as port:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        try:
            body = json.dumps({"github_repo": "../bad/repo"}).encode("utf-8")
            conn.request(
                "POST",
                "/api/scan",
                body=body,
                headers={"Content-Type": "application/json"},
            )
            resp = conn.getresponse()
            assert resp.status == 400
        finally:
            conn.close()
