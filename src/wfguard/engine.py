"""Workflow discovery and rule evaluation engine."""

from __future__ import annotations

from dataclasses import dataclass, field
from fnmatch import fnmatch
from pathlib import Path

from wfguard.config import GuardConfig
from wfguard.models import Finding, ParsedWorkflow
from wfguard.parser import parse_workflow_file
from wfguard.rules import get_active_rules

_YAML_SUFFIXES = {".yml", ".yaml"}


@dataclass
class ScanResult:
    """Aggregated outcome of scanning one or more workflow files."""

    files_scanned: list[str] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    errors: list[tuple[str, str]] = field(default_factory=list)
    suppressed_count: int = 0


def _is_excluded(path: Path, base_dir: Path, patterns: list[str]) -> bool:
    """Check if path matches any configured glob exclusion pattern."""
    if not patterns:
        return False
    try:
        rel = path.resolve().relative_to(base_dir.resolve()).as_posix()
    except ValueError:
        rel = path.as_posix()
    return any(fnmatch(rel, pat) or fnmatch(path.name, pat) for pat in patterns)


def discover_workflow_files(
    targets: list[Path],
    exclude_paths: list[str] | None = None,
) -> list[Path]:
    """Resolve CLI targets into a sorted, deduplicated list of workflow YAML files."""
    patterns = exclude_paths or []
    discovered: list[Path] = []
    seen: set[Path] = set()

    for target in targets:
        resolved = target.resolve()
        if target.is_file():
            if target.suffix.lower() in _YAML_SUFFIXES and resolved not in seen:
                seen.add(resolved)
                discovered.append(target)
            continue

        if target.is_dir():
            gh_dir = target / ".github" / "workflows"
            search_root = gh_dir if gh_dir.is_dir() else target
            candidates = sorted(
                p
                for p in search_root.rglob("*")
                if p.is_file() and p.suffix.lower() in _YAML_SUFFIXES
            )
            for candidate in candidates:
                c_res = candidate.resolve()
                if c_res in seen or _is_excluded(candidate, target, patterns):
                    continue
                seen.add(c_res)
                discovered.append(candidate)

    return discovered


def _is_suppressed(workflow: ParsedWorkflow, finding: Finding) -> bool:
    """Return True if inline or next-line suppression disables finding at its line."""
    line_rules = workflow.suppressions.get(finding.line)
    if not line_rules:
        return False
    return "*" in line_rules or finding.rule_id.upper() in line_rules


def scan_paths(
    targets: list[Path],
    config: GuardConfig | None = None,
) -> ScanResult:
    """Scan all discovered workflow files and return deterministic ScanResult."""
    cfg = config or GuardConfig()
    rules = get_active_rules(cfg.ignore_rules)
    files = discover_workflow_files(targets, cfg.exclude_paths)
    result = ScanResult()

    for file_path in files:
        result.files_scanned.append(str(file_path))
        workflow = parse_workflow_file(file_path)
        if workflow.parse_error:
            result.errors.append((str(file_path), workflow.parse_error))
            continue

        for rule in rules:
            for finding in rule.check(workflow):
                if _is_suppressed(workflow, finding):
                    result.suppressed_count += 1
                    continue
                result.findings.append(finding)

    result.findings.sort(
        key=lambda f: (f.file_path, f.line, f.column, -f.severity.rank, f.rule_id)
    )
    return result
