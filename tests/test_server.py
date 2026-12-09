"""Tests for the local wfguard web panel server and API endpoints."""

from __future__ import annotations

import http.client
import json
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from http.server import ThreadingHTTPServer
from pathlib import Path

from wfguard.server import make_handler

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


def _request(
    port: int,
    method: str,
    path: str,
    payload: dict[str, object] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
    try:
        headers: dict[str, str] = {}
        body: bytes | None = None
        if payload is not None:
            body = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        conn.request(method, path, body=body, headers=headers)
        resp = conn.getresponse()
        data = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        return resp.status, resp_headers, data
    finally:
        conn.close()


def test_panel_serves_assets_with_security_headers() -> None:
    with _running_panel() as port:
        for route, expected_ct in (
            ("/", "text/html"),
            ("/app.css", "text/css"),
            ("/app.js", "application/javascript"),
        ):
            status, headers, _ = _request(port, "GET", route)
            assert status == 200
            assert expected_ct in headers.get("content-type", "")
            assert headers.get("x-content-type-options") == "nosniff"
            assert headers.get("x-frame-options") == "DENY"
            assert "unsafe-inline" not in headers.get("content-security-policy", "")


def test_panel_rules_and_scan_endpoints() -> None:
    with _running_panel() as port:
        status, _, raw_rules = _request(port, "GET", "/api/rules")
        assert status == 200
        rules_data = json.loads(raw_rules.decode("utf-8"))
        assert rules_data["command"] == "wfguard rules"
        assert len(rules_data["rules"]) == 10

        status, _, raw_scan = _request(
            port,
            "POST",
            "/api/scan",
            {"path": "tests/fixtures/vulnerable_workflow.yml", "fail_on": "high"},
        )
        assert status == 200
        scan_data = json.loads(raw_scan.decode("utf-8"))
        assert scan_data["exit_code"] == 1
        assert scan_data["report"]["summary"]["total_findings"] == 13
        assert "WFG-001" in scan_data["terminal_output"]
        assert '"version": "2.1.0"' in scan_data["sarif_output"]


def test_panel_scans_pasted_yaml_and_rejects_invalid_inputs() -> None:
    with _running_panel() as port:
        status, _, raw_paste = _request(
            port,
            "POST",
            "/api/scan",
            {
                "yaml_content": (
                    "on: push\n"
                    "permissions: read-all\n"
                    "jobs:\n"
                    "  ci:\n"
                    "    runs-on: ubuntu-latest\n"
                    "    timeout-minutes: 5\n"
                    "    steps:\n"
                    "      - uses: actions/checkout@v4\n"
                ),
                "fail_on": "high",
            },
        )
        assert status == 200
        data = json.loads(raw_paste.decode("utf-8"))
        assert data["exit_code"] == 1
        assert data["report"]["findings"][0]["file_path"] == "<pasted-workflow.yml>"

        bad_status, _, _ = _request(
            port,
            "POST",
            "/api/scan",
            {"path": ".", "ignore": "WFG-001; rm -rf /"},
        )
        assert bad_status == 400
