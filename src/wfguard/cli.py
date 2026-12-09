"""Command-line interface for wfguard."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from wfguard import __version__
from wfguard.config import load_config
from wfguard.engine import scan_paths
from wfguard.models import Severity
from wfguard.reporters import render_json, render_sarif, render_terminal
from wfguard.rules import ALL_RULES
from wfguard.server import serve_panel


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="wfguard",
        description="Static security auditor for GitHub Actions workflows.",
    )
    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {__version__}",
    )

    subparsers = parser.add_subparsers(dest="command", required=True)

    scan_cmd = subparsers.add_parser(
        "scan",
        help="Scan workflow YAML files or directories.",
    )
    scan_cmd.add_argument(
        "paths",
        nargs="*",
        default=["."],
        help="Workflow files or directories to scan (default: current directory).",
    )
    scan_cmd.add_argument(
        "-f",
        "--format",
        choices=("terminal", "json", "sarif"),
        default="terminal",
        help="Output format (default: terminal).",
    )
    scan_cmd.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="Write output to a file instead of stdout.",
    )
    scan_cmd.add_argument(
        "--fail-on",
        choices=("info", "low", "medium", "high", "critical", "none"),
        default=None,
        help="Minimum severity that causes a non-zero exit code (default from config or high).",
    )
    scan_cmd.add_argument(
        "--ignore",
        default="",
        help="Comma-separated rule IDs to ignore (e.g. WFG-001,WFG-010).",
    )
    scan_cmd.add_argument(
        "-c",
        "--config",
        type=Path,
        default=None,
        help="Path to a .wfguard.yml configuration file.",
    )
    scan_cmd.add_argument(
        "--no-color",
        action="store_true",
        help="Disable ANSI color output in terminal mode.",
    )

    subparsers.add_parser(
        "rules",
        help="List all built-in security rules.",
    )

    ui_cmd = subparsers.add_parser(
        "ui",
        help="Start the local interactive web panel.",
    )
    ui_cmd.add_argument(
        "--host",
        default="127.0.0.1",
        help="Host interface to bind (default: 127.0.0.1).",
    )
    ui_cmd.add_argument(
        "--port",
        type=int,
        default=8765,
        help="TCP port to listen on (default: 8765).",
    )
    ui_cmd.add_argument(
        "--workspace",
        type=Path,
        default=Path("."),
        help="Default workspace directory for relative scan paths (default: current directory).",
    )
    ui_cmd.add_argument(
        "--open",
        action="store_true",
        help="Open the panel URL in the default web browser.",
    )
    return parser


def _run_scan(args: argparse.Namespace) -> int:
    targets = [Path(p) for p in args.paths]
    missing = [str(p) for p in targets if not p.exists()]
    if missing:
        print(f"wfguard error: path not found: {', '.join(missing)}", file=sys.stderr)
        return 2

    start_dir = targets[0] if targets[0].is_dir() else targets[0].parent
    cfg = load_config(start_dir, args.config)

    if args.ignore:
        cli_ignored = {r.strip().upper() for r in args.ignore.split(",") if r.strip()}
        cfg.ignore_rules.update(cli_ignored)

    fail_threshold: Severity | None
    if args.fail_on == "none":
        fail_threshold = None
    elif args.fail_on is not None:
        fail_threshold = Severity(args.fail_on)
    else:
        fail_threshold = cfg.fail_on

    result = scan_paths(targets, cfg)

    if args.format == "json":
        rendered = render_json(result)
    elif args.format == "sarif":
        rendered = render_sarif(result)
    else:
        rendered = render_terminal(result, no_color=args.no_color)

    if args.output is not None:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered + "\n", encoding="utf-8")
    else:
        print(rendered)

    if result.errors:
        return 2

    if fail_threshold is not None and any(
        f.severity.rank >= fail_threshold.rank for f in result.findings
    ):
        return 1

    return 0


def _run_rules() -> int:
    for rule in ALL_RULES:
        m = rule.metadata
        print(f"{m.rule_id} [{m.severity.value.upper():<8}] ({m.cwe}) {m.title}")
    return 0


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint returning process exit code."""
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "rules":
        return _run_rules()
    if args.command == "scan":
        return _run_scan(args)
    if args.command == "ui":
        serve_panel(
            host=args.host,
            port=args.port,
            workspace_dir=args.workspace,
            open_browser=args.open,
        )
        return 0
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
