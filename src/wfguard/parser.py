"""Line-aware YAML parser and inline suppression extractor."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import yaml

from wfguard.models import ParsedWorkflow, YamlNode

_IGNORE_INLINE_RE = re.compile(
    r"#\s*wfguard-ignore(?:\s*:\s*([A-Za-z0-9_,\s*-]+))?",
    re.IGNORECASE,
)
_IGNORE_NEXT_RE = re.compile(
    r"#\s*wfguard-ignore-next-line(?:\s*:\s*([A-Za-z0-9_,\s*-]+))?",
    re.IGNORECASE,
)


def _parse_rule_list(raw: str | None) -> set[str]:
    """Parse comma-separated rule IDs or wildcard '*' into uppercase tokens."""
    if not raw or not raw.strip():
        return {"*"}
    tokens = {tok.strip().upper() for tok in raw.split(",") if tok.strip()}
    return tokens or {"*"}


def extract_suppressions(lines: list[str]) -> dict[int, set[str]]:
    """Extract per-line rule suppressions from inline and next-line comments."""
    suppressions: dict[int, set[str]] = {}
    for idx, line in enumerate(lines, start=1):
        next_match = _IGNORE_NEXT_RE.search(line)
        if next_match:
            target = idx + 1
            suppressions.setdefault(target, set()).update(_parse_rule_list(next_match.group(1)))
            continue

        inline_match = _IGNORE_INLINE_RE.search(line)
        if inline_match:
            suppressions.setdefault(idx, set()).update(_parse_rule_list(inline_match.group(1)))

    return suppressions


def _scalar_value(node: yaml.ScalarNode) -> Any:
    """Convert a YAML ScalarNode to a Python primitive without losing key strings."""
    tag = node.tag
    raw = node.value
    if tag == "tag:yaml.org,2002:null":
        return None
    if tag == "tag:yaml.org,2002:bool":
        lowered = raw.lower()
        if lowered in ("true", "yes", "on"):
            return True
        if lowered in ("false", "no", "off"):
            return False
        return raw
    if tag == "tag:yaml.org,2002:int":
        try:
            return int(raw, 0)
        except ValueError:
            return raw
    if tag == "tag:yaml.org,2002:float":
        try:
            return float(raw)
        except ValueError:
            return raw
    return raw


def _convert_node(
    node: yaml.Node,
    key_line: int | None = None,
    key_column: int | None = None,
) -> YamlNode:
    """Recursively convert PyYAML compose nodes into YamlNode with 1-based positions."""
    line = node.start_mark.line + 1
    column = node.start_mark.column + 1
    end_line = node.end_mark.line + 1
    end_column = node.end_mark.column + 1

    if isinstance(node, yaml.MappingNode):
        mapping: dict[str, YamlNode] = {}
        for key_node, val_node in node.value:
            key_str = str(key_node.value) if isinstance(key_node, yaml.ScalarNode) else ""
            if key_str:
                mapping[key_str] = _convert_node(
                    val_node,
                    key_line=key_node.start_mark.line + 1,
                    key_column=key_node.start_mark.column + 1,
                )
        return YamlNode(
            value=mapping,
            line=line,
            column=column,
            end_line=end_line,
            end_column=end_column,
            key_line=key_line,
            key_column=key_column,
        )

    if isinstance(node, yaml.SequenceNode):
        items = [_convert_node(child) for child in node.value]
        return YamlNode(
            value=items,
            line=line,
            column=column,
            end_line=end_line,
            end_column=end_column,
            key_line=key_line,
            key_column=key_column,
        )

    if isinstance(node, yaml.ScalarNode):
        return YamlNode(
            value=_scalar_value(node),
            line=line,
            column=column,
            end_line=end_line,
            end_column=end_column,
            key_line=key_line,
            key_column=key_column,
            is_block_scalar=node.style in ("|", ">"),
        )

    return YamlNode(
        value=None,
        line=line,
        column=column,
        end_line=end_line,
        end_column=end_column,
        key_line=key_line,
        key_column=key_column,
    )


def parse_workflow_text(text: str, file_path: str = "<memory>") -> ParsedWorkflow:
    """Parse workflow YAML text into a ParsedWorkflow with source locations."""
    lines = text.splitlines()
    suppressions = extract_suppressions(lines)

    try:
        composed = yaml.compose(text, Loader=yaml.SafeLoader)
    except yaml.YAMLError as exc:
        empty_root = YamlNode(value={}, line=1, column=1, end_line=1, end_column=1)
        return ParsedWorkflow(
            file_path=file_path,
            root=empty_root,
            lines=lines,
            suppressions=suppressions,
            parse_error=str(exc),
        )

    if composed is None:
        empty_root = YamlNode(value={}, line=1, column=1, end_line=1, end_column=1)
        return ParsedWorkflow(
            file_path=file_path,
            root=empty_root,
            lines=lines,
            suppressions=suppressions,
        )

    root = _convert_node(composed)
    return ParsedWorkflow(
        file_path=file_path,
        root=root,
        lines=lines,
        suppressions=suppressions,
    )


def parse_workflow_file(path: Path) -> ParsedWorkflow:
    """Read and parse a workflow YAML file from disk."""
    text = path.read_text(encoding="utf-8")
    return parse_workflow_text(text, file_path=str(path))
