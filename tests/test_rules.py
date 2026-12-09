"""Tests for all wfguard security rules and suppression behavior."""

from pathlib import Path

from wfguard.config import GuardConfig
from wfguard.engine import scan_paths
from wfguard.parser import parse_workflow_text
from wfguard.rules import ALL_RULES

FIXTURES_DIR = Path(__file__).parent / "fixtures"


def _rule_ids_for_yaml(text: str) -> list[str]:
    wf = parse_workflow_text(text, "inline.yml")
    assert wf.parse_error is None
    ids: list[str] = []
    for rule in ALL_RULES:
        for finding in rule.check(wf):
            ids.append(finding.rule_id)
    return ids


def test_vulnerable_fixture_triggers_all_core_rules() -> None:
    result = scan_paths([FIXTURES_DIR / "vulnerable_workflow.yml"])
    assert not result.errors
    found_ids = {f.rule_id for f in result.findings}
    expected_ids = {f"WFG-{i:03d}" for i in range(1, 11)}
    assert found_ids == expected_ids


def test_secure_fixture_produces_zero_findings() -> None:
    result = scan_paths([FIXTURES_DIR / "secure_workflow.yml"])
    assert not result.errors
    assert result.findings == []


def test_wfg_001_allows_local_and_sha_pinned_actions_and_docker_digest() -> None:
    safe = (
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  check:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - uses: ./local-action\n"
        "      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683\n"
        "      - uses: docker://alpine@sha256:" + ("a" * 64) + "\n"
    )
    assert _rule_ids_for_yaml(safe) == []


def test_wfg_001_flags_unpinned_docker_and_reusable_workflow() -> None:
    risky = (
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  call:\n"
        "    uses: org/repo/.github/workflows/reusable.yml@main\n"
        "  run:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - uses: docker://alpine:3.19\n"
    )
    assert sorted(_rule_ids_for_yaml(risky)) == ["WFG-001", "WFG-001"]


def test_wfg_003_flags_multiline_script_injection_on_exact_line() -> None:
    text = (
        "on: issue_comment\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  greet:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - run: |\n"
        "          echo ok\n"
        "          echo ${{ github.event.comment.body }}\n"
    )
    wf = parse_workflow_text(text, "comment.yml")
    findings = [f for r in ALL_RULES for f in r.check(wf)]
    assert len(findings) == 1
    assert findings[0].rule_id == "WFG-003"
    assert findings[0].line == 10


def test_wfg_009_flags_secret_in_url() -> None:
    text = (
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  notify:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - run: curl https://hooks.example.com?token=${{ secrets.HOOK_TOKEN }}\n"
    )
    assert _rule_ids_for_yaml(text) == ["WFG-009"]


def test_inline_suppression_and_config_ignore(tmp_path: Path) -> None:
    wf_file = tmp_path / "ci.yml"
    wf_file.write_text(
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  build:\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 5\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4  # wfguard-ignore: WFG-001\n"
        "      - uses: actions/setup-python@v5\n",
        encoding="utf-8",
    )
    res_suppressed = scan_paths([wf_file])
    assert res_suppressed.suppressed_count == 1
    assert len(res_suppressed.findings) == 1
    assert res_suppressed.findings[0].line == 9

    res_ignored = scan_paths([wf_file], GuardConfig(ignore_rules={"WFG-001"}))
    assert res_ignored.findings == []
