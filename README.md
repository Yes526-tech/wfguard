# wfguard

`wfguard` is a static security auditor for GitHub Actions workflows written in Python. It uses a line-aware YAML node parser to detect CI/CD supply-chain, injection, permission, and runner isolation risks, and outputs human-readable terminal diagnostics, structured JSON, or GitHub Code Scanning SARIF v2.1.0 reports.

## Why wfguard

GitHub Actions workflows frequently run with repository write tokens, deployment secrets, and third-party actions. Small configuration mistakes (mutable action tags, `pull_request_target` checkouts, or `${{ ... }}` interpolation inside `run:` blocks) can expose secrets or grant repository takeover. `wfguard` catches these issues locally in pre-commit/CLI or in CI without executing workflow code.

## Installation

Install directly from source using `pip` or `uv`:

```bash
pip install .
```

Or for development (includes `pytest` and `ruff`):

```bash
pip install ".[dev]"
```

## CLI Usage

Scan the current repository's `.github/workflows` directory:

```bash
wfguard scan .
```

Scan a specific workflow file and fail on `medium` or higher findings:

```bash
wfguard scan .github/workflows/ci.yml --fail-on medium
```

Generate a SARIF report for GitHub Code Scanning:

```bash
wfguard scan . --format sarif --output wfguard-results.sarif --fail-on none
```

Generate structured JSON output:

```bash
wfguard scan . --format json
```

List all built-in rules:

```bash
wfguard rules
```

Scan a GitHub repository directly via the GitHub API (uses `gh auth token`, `GITHUB_TOKEN`, or unauthenticated access for public repos):

```bash
wfguard scan --github Yes526-tech/wfguard
```

Start the interactive local web panel (connects to your GitHub account, lists your repositories, and runs `wfguard` commands in the background):

```bash
wfguard ui --open
```

### Exit Codes

- `0`: Scan completed with no findings meeting or exceeding `--fail-on`
- `1`: One or more findings met or exceeded `--fail-on`
- `2`: Invalid CLI arguments, missing target path, or YAML parse error

## Built-in Security Rules

| Rule ID | Severity | CWE | Summary |
| --- | --- | --- | --- |
| `WFG-001` | High | CWE-829 | Third-party action or reusable workflow not pinned to a 40-char commit SHA (or `@sha256` digest for Docker) |
| `WFG-002` | Critical | CWE-94 | `pull_request_target` combined with `actions/checkout` of untrusted PR head refs |
| `WFG-003` | Critical | CWE-94 | Untrusted GitHub event context interpolated directly inside a `run:` script |
| `WFG-004` | High / Medium | CWE-250 | `permissions: write-all` or missing explicit `permissions` block |
| `WFG-005` | High / Medium | CWE-269 | `self-hosted` runner exposure, especially on externally reachable triggers |
| `WFG-006` | High | CWE-345 | Artifact download inside a privileged `workflow_run` workflow |
| `WFG-007` | High | CWE-494 | Remote script piped directly into a shell (`curl ... \| bash`, `iex`, etc.) |
| `WFG-008` | Medium | CWE-250 | Privileged container (`--privileged` / `privileged: true`) or `/var/run/docker.sock` mount |
| `WFG-009` | High | CWE-200 | Secret expressions printed in commands, embedded in URLs, or paired with `set -x` |
| `WFG-010` | Low | CWE-400 | Job missing `timeout-minutes` guard |

## Suppressing False Positives

Suppress a specific rule on a single line or the following line using comments:

```yaml
- uses: actions/checkout@v4  # wfguard-ignore: WFG-001

# wfguard-ignore-next-line: WFG-005
runs-on: self-hosted
```

You can also configure repository-wide defaults in `.wfguard.yml`:

```yaml
fail_on: high
ignore_rules:
  - WFG-010
exclude_paths:
  - "**/fixtures/**"
```

## Using as a GitHub Action

```yaml
- name: Audit GitHub Actions workflows
  uses: Yes526-tech/wfguard@main
  with:
    path: ".github/workflows"
    format: "terminal"
    fail-on: "high"
```

## Architecture and Scope Limits

- **Parser (`src/wfguard/parser.py`)**: Uses PyYAML's `compose` tree to preserve 1-based line/column positions, block scalar offsets, and raw mapping keys (avoiding YAML 1.1 `on` -> `True` coercion bugs).
- **Rules (`src/wfguard/rules/`)**: Modular rule classes evaluated by `src/wfguard/engine.py` with inline comment suppression filtering.
- **Reporters (`src/wfguard/reporters/`)**: Terminal, JSON, and SARIF v2.1.0 formatters.
- **Scope limits**: `wfguard` performs static pattern and structural analysis on workflow YAML files. It does not evaluate dynamic composite action internals on external repositories, runtime expression values, or repository-level branch protection settings.

## Development

```bash
ruff check src tests
pytest -v
```
