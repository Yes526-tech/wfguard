"""Tests for reporters, configuration loading, and CLI exit codes."""

import json
from pathlib import Path

from wfguard.cli import main
from wfguard.engine import scan_paths
from wfguard.reporters import render_json, render_sarif, render_terminal

FIXTURES_DIR = Path(__file__).parent / "fixtures"


def test_json_and_sarif_reporters() -> None:
    result = scan_paths([FIXTURES_DIR / "vulnerable_workflow.yml"])

    parsed_json = json.loads(render_json(result))
    assert parsed_json["tool"] == "wfguard"
    assert parsed_json["summary"]["total_findings"] == len(result.findings)

    parsed_sarif = json.loads(render_sarif(result))
    assert parsed_sarif["version"] == "2.1.0"
    run = parsed_sarif["runs"][0]
    assert run["tool"]["driver"]["name"] == "wfguard"
    assert len(run["tool"]["driver"]["rules"]) == 10
    assert len(run["results"]) == len(result.findings)

    term_out = render_terminal(result, no_color=True)
    assert "WFG-001" in term_out
    assert "Scanned 1 file(s)" in term_out


def test_cli_exit_codes_and_output_file(tmp_path: Path, capsys) -> None:
    out_sarif = tmp_path / "results.sarif"
    code_fail = main(
        [
            "scan",
            str(FIXTURES_DIR / "vulnerable_workflow.yml"),
            "--format",
            "sarif",
            "--output",
            str(out_sarif),
            "--fail-on",
            "high",
        ]
    )
    assert code_fail == 1
    assert out_sarif.is_file()
    assert json.loads(out_sarif.read_text(encoding="utf-8"))["version"] == "2.1.0"

    code_pass = main(
        [
            "scan",
            str(FIXTURES_DIR / "secure_workflow.yml"),
            "--no-color",
        ]
    )
    assert code_pass == 0

    code_missing = main(["scan", str(tmp_path / "does-not-exist.yml")])
    assert code_missing == 2

    code_rules = main(["rules"])
    assert code_rules == 0
    captured = capsys.readouterr()
    assert "WFG-010" in captured.out


def test_cli_loads_config_file(tmp_path: Path) -> None:
    wf_dir = tmp_path / ".github" / "workflows"
    wf_dir.mkdir(parents=True)
    (wf_dir / "ci.yml").write_text(
        "on: push\n"
        "permissions: read-all\n"
        "jobs:\n"
        "  t:\n"
        "    runs-on: ubuntu-latest\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4\n",
        encoding="utf-8",
    )
    (tmp_path / ".wfguard.yml").write_text(
        "fail_on: critical\nignore_rules:\n  - WFG-001\n  - WFG-010\n",
        encoding="utf-8",
    )

    exit_code = main(["scan", str(tmp_path), "--no-color"])
    assert exit_code == 0
