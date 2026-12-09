"""Base rule abstractions and shared workflow traversal helpers."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterator

from wfguard.models import Finding, ParsedWorkflow, RuleMetadata, Severity, YamlNode


class BaseRule(ABC):
    """Abstract base class for all wfguard workflow security rules."""

    metadata: RuleMetadata

    @abstractmethod
    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        """Inspect a parsed workflow and return any detected findings."""


def iter_jobs(workflow: ParsedWorkflow) -> Iterator[tuple[str, YamlNode]]:
    """Yield (job_id, job_node) pairs from a workflow's top-level jobs mapping."""
    jobs_node = workflow.root.get("jobs")
    if jobs_node is None or not jobs_node.is_mapping():
        return
    for job_id, job_node in jobs_node.items():
        if job_node.is_mapping():
            yield job_id, job_node


def iter_steps(job_node: YamlNode) -> Iterator[tuple[int, YamlNode]]:
    """Yield (0-based index, step_node) pairs for a job's steps sequence."""
    steps_node = job_node.get("steps")
    if steps_node is None or not steps_node.is_sequence():
        return
    for idx, step_node in enumerate(steps_node.elements()):
        if step_node.is_mapping():
            yield idx, step_node


def extract_triggers(root: YamlNode) -> dict[str, YamlNode | None]:
    """Return mapping of workflow trigger event names to their config nodes."""
    on_node = root.get("on")
    if on_node is None:
        return {}

    if on_node.is_mapping():
        return {event: cfg for event, cfg in on_node.items()}

    if on_node.is_sequence():
        triggers: dict[str, YamlNode | None] = {}
        for elem in on_node.elements():
            event = elem.as_str()
            if event:
                triggers[event] = elem
        return triggers

    single = on_node.as_str()
    if single:
        return {single: on_node}
    return {}


def resolve_script_line(run_node: YamlNode, offset: int) -> int:
    """Resolve 1-based file line number for a 0-based line offset inside a run scalar."""
    base = run_node.line + 1 if run_node.is_block_scalar else run_node.line
    return base + offset


def snippet_at(workflow: ParsedWorkflow, line: int) -> str:
    """Return trimmed source line for a 1-based line number, or empty string."""
    if 1 <= line <= len(workflow.lines):
        return workflow.lines[line - 1].strip()
    return ""


def make_finding(
    metadata: RuleMetadata,
    workflow: ParsedWorkflow,
    node: YamlNode,
    message: str,
    *,
    severity: Severity | None = None,
    line_override: int | None = None,
    use_key_pos: bool = False,
) -> Finding:
    """Construct a Finding using node coordinates (or key/line overrides)."""
    if line_override is not None:
        line = line_override
        column = 1
        end_line = line_override
        end_column = 1
    elif use_key_pos and node.key_line is not None:
        line = node.key_line
        column = node.key_column or 1
        end_line = node.key_line
        end_column = (node.key_column or 1) + 1
    else:
        line = node.line
        column = node.column
        end_line = node.end_line
        end_column = node.end_column

    return Finding(
        rule_id=metadata.rule_id,
        title=metadata.title,
        severity=severity or metadata.severity,
        cwe=metadata.cwe,
        file_path=workflow.file_path,
        line=line,
        column=column,
        end_line=end_line,
        end_column=end_column,
        message=message,
        remediation=metadata.remediation,
        snippet=snippet_at(workflow, line),
    )
