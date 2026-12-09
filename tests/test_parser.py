"""Tests for line-aware YAML parser and suppression extraction."""

from wfguard.parser import parse_workflow_text


def test_preserves_on_key_and_line_numbers() -> None:
    content = (
        "name: Test\n"
        "on:\n"
        "  push:\n"
        "    branches: [main]\n"
        "jobs:\n"
        "  lint:\n"
        "    runs-on: ubuntu-latest\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4\n"
    )
    wf = parse_workflow_text(content, "test.yml")
    assert wf.parse_error is None
    assert wf.root.get("on") is not None
    jobs = wf.root.get("jobs")
    assert jobs is not None
    lint = jobs.get("lint")
    assert lint is not None
    assert lint.key_line == 6
    steps = lint.get("steps")
    assert steps is not None
    uses_node = steps.elements()[0].get("uses")
    assert uses_node is not None
    assert uses_node.line == 9


def test_extracts_inline_and_next_line_suppressions() -> None:
    content = (
        "jobs:\n"
        "  build:\n"
        "    # wfguard-ignore-next-line: WFG-001\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4  # wfguard-ignore: WFG-001, WFG-010\n"
    )
    wf = parse_workflow_text(content)
    assert "WFG-001" in wf.suppressions[4]
    assert wf.suppressions[5] == {"WFG-001", "WFG-010"}


def test_handles_malformed_yaml_without_raising() -> None:
    wf = parse_workflow_text("jobs:\n  broken: [unclosed", "broken.yml")
    assert wf.parse_error is not None
