"""Human-readable terminal reporter."""

from __future__ import annotations

import os
import sys
from collections import Counter

from wfguard.engine import ScanResult
from wfguard.models import Severity

_ANSI_COLORS = {
    Severity.CRITICAL: "\033[1;31m",
    Severity.HIGH: "\033[31m",
    Severity.MEDIUM: "\033[33m",
    Severity.LOW: "\033[36m",
    Severity.INFO: "\033[37m",
}
_RESET = "\033[0m"
_BOLD = "\033[1m"
_DIM = "\033[2m"


def _supports_color(no_color: bool) -> bool:
    if no_color or os.environ.get("NO_COLOR"):
        return False
    return sys.stdout.isatty()


def render_terminal(result: ScanResult, *, no_color: bool = False) -> str:
    """Format scan findings and summary for terminal display."""
    use_color = _supports_color(no_color)
    lines: list[str] = []

    for finding in result.findings:
        sev_label = finding.severity.value.upper()
        if use_color:
            color = _ANSI_COLORS.get(finding.severity, "")
            sev_badge = f"{color}[{sev_label}]{_RESET}"
            loc = f"{_BOLD}{finding.file_path}:{finding.line}:{finding.column}{_RESET}"
            meta = f"{_DIM}{finding.rule_id} ({finding.cwe}){_RESET}"
        else:
            sev_badge = f"[{sev_label}]"
            loc = f"{finding.file_path}:{finding.line}:{finding.column}"
            meta = f"{finding.rule_id} ({finding.cwe})"

        lines.append(f"{sev_badge} {meta} {loc}")
        lines.append(f"  {finding.message}")
        if finding.snippet:
            lines.append(f"  Code: {finding.snippet}")
        lines.append(f"  Fix:  {finding.remediation}")
        lines.append("")

    for err_file, err_msg in result.errors:
        lines.append(f"[ERROR] Failed to parse {err_file}: {err_msg}")
        lines.append("")

    counts = Counter(f.severity for f in result.findings)
    summary_parts = [
        f"{sev.value}={counts[sev]}"
        for sev in (
            Severity.CRITICAL,
            Severity.HIGH,
            Severity.MEDIUM,
            Severity.LOW,
            Severity.INFO,
        )
        if counts[sev]
    ]
    counts_text = ", ".join(summary_parts) if summary_parts else "no findings"
    lines.append(
        f"Scanned {len(result.files_scanned)} file(s): {len(result.findings)} finding(s) "
        f"({counts_text}), {result.suppressed_count} suppressed, {len(result.errors)} error(s)."
    )
    return "\n".join(lines)
