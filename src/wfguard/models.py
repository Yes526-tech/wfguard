"""Core data models for wfguard AST nodes, rules, and findings."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any


class Severity(StrEnum):
    """Severity levels aligned with security reporting standards."""

    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

    @property
    def rank(self) -> int:
        """Return numeric rank for threshold comparisons."""
        order = {
            Severity.INFO: 0,
            Severity.LOW: 1,
            Severity.MEDIUM: 2,
            Severity.HIGH: 3,
            Severity.CRITICAL: 4,
        }
        return order[self]

    @property
    def sarif_level(self) -> str:
        """Map severity to SARIF result level."""
        if self in (Severity.CRITICAL, Severity.HIGH):
            return "error"
        if self == Severity.MEDIUM:
            return "warning"
        return "note"


@dataclass(frozen=True)
class RuleMetadata:
    """Static metadata describing a security rule."""

    rule_id: str
    title: str
    severity: Severity
    cwe: str
    description: str
    remediation: str
    help_uri: str = ""


@dataclass(frozen=True)
class Finding:
    """A single security finding located in a workflow file."""

    rule_id: str
    title: str
    severity: Severity
    cwe: str
    file_path: str
    line: int
    column: int
    end_line: int
    end_column: int
    message: str
    remediation: str
    snippet: str = ""


@dataclass
class YamlNode:
    """YAML AST node preserving 1-based source line and column positions."""

    value: Any
    line: int
    column: int
    end_line: int
    end_column: int
    key_line: int | None = None
    key_column: int | None = None
    is_block_scalar: bool = False

    def is_mapping(self) -> bool:
        """Return True if this node represents a YAML mapping."""
        return isinstance(self.value, dict)

    def is_sequence(self) -> bool:
        """Return True if this node represents a YAML sequence."""
        return isinstance(self.value, list)

    def get(self, key: str) -> YamlNode | None:
        """Look up a mapping key and return its value node, if present."""
        if isinstance(self.value, dict):
            return self.value.get(key)
        return None

    def items(self) -> list[tuple[str, YamlNode]]:
        """Return key-value pairs for mapping nodes, or an empty list."""
        if isinstance(self.value, dict):
            return list(self.value.items())
        return []

    def elements(self) -> list[YamlNode]:
        """Return child elements for sequence nodes, or an empty list."""
        if isinstance(self.value, list):
            return self.value
        return []

    def as_str(self) -> str | None:
        """Return string representation for scalar nodes, else None."""
        if isinstance(self.value, (dict, list)) or self.value is None:
            return None
        return str(self.value)


@dataclass
class ParsedWorkflow:
    """Parsed workflow document along with raw lines and inline suppressions."""

    file_path: str
    root: YamlNode
    lines: list[str] = field(default_factory=list)
    suppressions: dict[int, set[str]] = field(default_factory=dict)
    parse_error: str | None = None
