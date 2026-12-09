"""SARIF v2.1.0 reporter compatible with GitHub Code Scanning."""

from __future__ import annotations

import json
from pathlib import Path

from wfguard import __version__
from wfguard.engine import ScanResult
from wfguard.models import Severity
from wfguard.rules import ALL_RULES

_SARIF_SCHEMA = (
    "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/main/sarif-2.1/schema/"
    "sarif-schema-2.1.0.json"
)

_SECURITY_SCORE = {
    Severity.CRITICAL: "9.5",
    Severity.HIGH: "7.5",
    Severity.MEDIUM: "5.5",
    Severity.LOW: "3.0",
    Severity.INFO: "1.0",
}


def _relative_uri(file_path: str) -> str:
    """Convert a file path to a forward-slash relative URI when inside cwd."""
    path = Path(file_path)
    try:
        return path.resolve().relative_to(Path.cwd().resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def render_sarif(result: ScanResult) -> str:
    """Serialize scan results as a SARIF v2.1.0 JSON document."""
    driver_rules = [
        {
            "id": rule.metadata.rule_id,
            "name": rule.metadata.title.replace(" ", ""),
            "shortDescription": {"text": rule.metadata.title},
            "fullDescription": {"text": rule.metadata.description},
            "help": {
                "text": f"{rule.metadata.description}\n\nRemediation: {rule.metadata.remediation}"
            },
            "defaultConfiguration": {"level": rule.metadata.severity.sarif_level},
            "properties": {
                "tags": ["security", "ci-cd", "github-actions", rule.metadata.cwe],
                "security-severity": _SECURITY_SCORE[rule.metadata.severity],
            },
        }
        for rule in ALL_RULES
    ]

    sarif_results = [
        {
            "ruleId": finding.rule_id,
            "level": finding.severity.sarif_level,
            "message": {"text": f"{finding.message} Remediation: {finding.remediation}"},
            "locations": [
                {
                    "physicalLocation": {
                        "artifactLocation": {
                            "uri": _relative_uri(finding.file_path),
                            "uriBaseId": "%SRCROOT%",
                        },
                        "region": {
                            "startLine": max(1, finding.line),
                            "startColumn": max(1, finding.column),
                            "endLine": max(1, finding.end_line),
                            "endColumn": max(1, finding.end_column),
                        },
                    }
                }
            ],
        }
        for finding in result.findings
    ]

    document = {
        "$schema": _SARIF_SCHEMA,
        "version": "2.1.0",
        "runs": [
            {
                "tool": {
                    "driver": {
                        "name": "wfguard",
                        "version": __version__,
                        "informationUri": "https://github.com/Yes526-tech/wfguard",
                        "rules": driver_rules,
                    }
                },
                "results": sarif_results,
            }
        ],
    }
    return json.dumps(document, indent=2)
