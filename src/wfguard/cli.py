"""Command-line interface for wfguard."""

from __future__ import annotations

import argparse
import sys
import tempfile
from pathlib import Path

from wfguard import __version__
from wfguard.config import GuardConfig, load_config
from wfguard.engine import ScanResult, scan_paths
from wfguard.github_client import GitHubError, fetch_workflow_files, resolve_github_token
from wfguard.models import Finding, Severity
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
    scan_cmd.add_argument(
        "--github",
        default=None,
        help="Scan a GitHub repository (owner/repo) via GitHub API.",
    )
    scan_cmd.add_argument(
        "--ref",
        default=None,
        help="Optional branch, tag, or commit SHA when using --github.",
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


def _rewrite_github_paths(result: ScanResult, tmp_root: Path, repo_name: str) -> ScanResult:
    """Replace temporary download directory prefix with owner/repo display prefix."""
    prefix = str(tmp_root)

    def _map_path(path_str: str) -> str:
        if path_str.startswith(prefix):
            rel = path_str[len(prefix) :].lstrip("/\\")
            return f"{repo_name}/{rel}"
        return path_str

    result.files_scanned = [_map_path(p) for p in result.files_scanned]
    result.findings = [
        Finding(
            rule_id=f.rule_id,
            title=f.title,
            severity=f.severity,
            cwe=f.cwe,
            file_path=_map_path(f.file_path),
            line=f.line,
            column=f.column,
            end_line=f.end_line,
            end_column=f.end_column,
            message=f.message,
            remediation=f.remediation,
            snippet=f.snippet,
        )
        for f in result.findings
    ]
    result.errors = [(_map_path(p), err) for p, err in result.errors]
    return result


def _scan_github_repo(args: argparse.Namespace, cfg: GuardConfig) -> ScanResult | None:
    """Fetch workflows from a GitHub repo and scan them in a temporary directory."""
    token, _ = resolve_github_token()
    with tempfile.TemporaryDirectory(prefix="wfguard-gh-") as tmp_dir:
        tmp_root = Path(tmp_dir)
        try:
            files = fetch_workflow_files(
                args.github,
                tmp_root,
                ref=args.ref,
                token=token,
            )
        except GitHubError as exc:
            print(f"wfguard error: {exc}", file=sys.stderr)
            return None

        if not files:
            return ScanResult()

        result = scan_paths([tmp_root], cfg)
        return _rewrite_github_paths(result, tmp_root, args.github.strip())


def _run_scan(args: argparse.Namespace) -> int:
    if args.github:
        cfg = GuardConfig()
        if args.config is not None:
            cfg = load_config(Path.cwd(), args.config)
        if args.ignore:
            cli_ignored = {r.strip().upper() for r in args.ignore.split(",") if r.strip()}
            cfg.ignore_rules.update(cli_ignored)
        result = _scan_github_repo(args, cfg)
        if result is None:
            return 2
    else:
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

        result = scan_paths(targets, cfg)

    fail_threshold: Severity | None
    if args.fail_on == "none":
        fail_threshold = None
    elif args.fail_on is not None:
        fail_threshold = Severity(args.fail_on)
    else:
        fail_threshold = cfg.fail_on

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
