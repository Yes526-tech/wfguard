"""Configuration loader for .wfguard.yml files."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import yaml

from wfguard.models import Severity


@dataclass
class GuardConfig:
    """Runtime configuration controlling rule selection and failure thresholds."""

    fail_on: Severity = Severity.HIGH
    ignore_rules: set[str] = field(default_factory=set)
    exclude_paths: list[str] = field(default_factory=list)


def load_config(start_dir: Path, config_path: Path | None = None) -> GuardConfig:
    """Load configuration from an explicit path or default .wfguard.yml in start_dir."""
    target = config_path
    if target is None:
        for candidate in (".wfguard.yml", ".wfguard.yaml"):
            candidate_path = start_dir / candidate
            if candidate_path.is_file():
                target = candidate_path
                break

    if target is None or not target.is_file():
        return GuardConfig()

    raw = yaml.safe_load(target.read_text(encoding="utf-8")) or {}
    if not isinstance(raw, dict):
        return GuardConfig()

    fail_on_raw = str(raw.get("fail_on", "high")).lower()
    try:
        fail_on = Severity(fail_on_raw)
    except ValueError:
        fail_on = Severity.HIGH

    ignore_raw = raw.get("ignore_rules", [])
    ignore_rules = (
        {str(item).strip().upper() for item in ignore_raw if str(item).strip()}
        if isinstance(ignore_raw, list)
        else set()
    )

    exclude_raw = raw.get("exclude_paths", [])
    exclude_paths = (
        [str(item).strip() for item in exclude_raw if str(item).strip()]
        if isinstance(exclude_raw, list)
        else []
    )

    return GuardConfig(
        fail_on=fail_on,
        ignore_rules=ignore_rules,
        exclude_paths=exclude_paths,
    )
