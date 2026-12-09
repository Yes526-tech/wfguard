"""Structured JSON reporter."""

from __future__ import annotations

import json
from collections import Counter

from wfguard import __version__
from wfguard.engine import ScanResult
from wfguard.models import Severity


def render_json(result: ScanResult) -> str:
    """Serialize scan results to pretty-printed JSON."""
    counts = Counter(f.severity.value for f in result.findings)
    payload = {
        "tool": "wfguard",
        "version": __version__,
        "summary": {
            "files_scanned": len(result.files_scanned),
            "total_findings": len(result.findings),
            "suppressed": result.suppressed_count,
            "errors": len(result.errors),
            "by_severity": {
                sev.value: counts.get(sev.value, 0)
                for sev in (
                    Severity.CRITICAL,
                    Severity.HIGH,
                    Severity.MEDIUM,
                    Severity.LOW,
                    Severity.INFO,
                )
            },
        },
        "files": result.files_scanned,
        "findings": [
            {
                "rule_id": f.rule_id,
                "title": f.title,
                "severity": f.severity.value,
                "cwe": f.cwe,
                "file_path": f.file_path,
                "line": f.line,
                "column": f.column,
                "end_line": f.end_line,
                "end_column": f.end_column,
                "message": f.message,
                "remediation": f.remediation,
                "snippet": f.snippet,
            }
            for f in result.findings
        ],
        "errors": [{"file_path": p, "error": err} for p, err in result.errors],
    }
    return json.dumps(payload, indent=2)
