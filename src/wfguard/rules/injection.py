"""Command injection and secret exposure rules."""

from __future__ import annotations

import re

from wfguard.models import Finding, ParsedWorkflow, RuleMetadata, Severity
from wfguard.rules.base import BaseRule, iter_jobs, iter_steps, make_finding

_EXPR_RE = re.compile(r"\$\{\{\s*(.*?)\s*\}\}", re.DOTALL)

_UNTRUSTED_CONTEXT_RE = re.compile(
    r"\b(?:"
    r"github\.event\.issue\.(?:title|body)"
    r"|github\.event\.pull_request\.(?:title|body|head\.(?:ref|label|repo\.default_branch))"
    r"|github\.event\.comment\.body"
    r"|github\.event\.review\.body"
    r"|github\.event\.review_comment\.body"
    r"|github\.event\.discussion\.(?:title|body)"
    r"|github\.event\.head_commit\.(?:message|author\.(?:name|email))"
    r"|github\.event\.commits(?:\[[^\]]+\]|\.\*|\.[0-9]+)?\.(?:message|author\.(?:name|email))"
    r"|github\.event\.pages(?:\[[^\]]+\]|\.\*|\.[0-9]+)?\.page_name"
    r"|github\.event\.workflow_run\.(?:head_branch|head_commit\.message)"
    r"|github\.head_ref"
    r")\b",
    re.IGNORECASE,
)

_SECRET_EXPR_RE = re.compile(r"\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}")
_ECHO_SECRET_RE = re.compile(
    r"\b(?:echo|printf|cat|printenv)\b[^\n]*\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}",
    re.IGNORECASE,
)
_URL_SECRET_RE = re.compile(
    r"https?://[^\s'\"]*\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}",
    re.IGNORECASE,
)
_XTRACE_RE = re.compile(r"\bset\s+(?:-[A-Za-z]*x|-o\s+xtrace)\b")


class ScriptInjectionRule(BaseRule):
    """WFG-003: Detect untrusted GitHub context interpolation inside run scripts."""

    metadata = RuleMetadata(
        rule_id="WFG-003",
        title="GitHub Actions script injection",
        severity=Severity.CRITICAL,
        cwe="CWE-94",
        description=(
            "Interpolating attacker-controlled GitHub event fields directly inside a run block "
            "via ${{ ... }} allows arbitrary shell command execution."
        ),
        remediation=(
            "Pass untrusted expressions through an intermediate step env: variable and "
            "quote the environment variable inside the shell command."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            for idx, step_node in iter_steps(job_node):
                run_node = step_node.get("run")
                if run_node is None:
                    continue
                script = run_node.as_str()
                if not script:
                    continue

                is_multiline = "\n" in script
                for offset, line_text in enumerate(script.splitlines()):
                    for expr_match in _EXPR_RE.finditer(line_text):
                        expr_body = expr_match.group(1)
                        ctx_match = _UNTRUSTED_CONTEXT_RE.search(expr_body)
                        if ctx_match:
                            target_line = run_node.line + offset if is_multiline else run_node.line
                            findings.append(
                                make_finding(
                                    self.metadata,
                                    workflow,
                                    run_node,
                                    (
                                        f"Job '{job_id}' step #{idx + 1} interpolates untrusted "
                                        f"context '{ctx_match.group(0)}' directly in run script."
                                    ),
                                    line_override=target_line,
                                )
                            )
        return findings


class SecretExposureRule(BaseRule):
    """WFG-009: Detect patterns likely to leak GitHub Secrets to logs or URLs."""

    metadata = RuleMetadata(
        rule_id="WFG-009",
        title="Potential secret exposure in workflow script",
        severity=Severity.HIGH,
        cwe="CWE-200",
        description=(
            "Printing secrets, enabling shell xtrace (set -x) around secrets, or embedding "
            "secrets into URLs increases the risk of credential leakage."
        ),
        remediation=(
            "Pass secrets via env: variables, avoid set -x when secrets are in scope, and "
            "send credentials via Authorization headers or stdin instead of CLI/URL strings."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            for idx, step_node in iter_steps(job_node):
                run_node = step_node.get("run")
                if run_node is None:
                    continue
                script = run_node.as_str()
                if not script:
                    continue

                env_node = step_node.get("env")
                step_has_secret_env = False
                if env_node is not None and env_node.is_mapping():
                    for _, val_node in env_node.items():
                        if _SECRET_EXPR_RE.search(val_node.as_str() or ""):
                            step_has_secret_env = True
                            break

                is_multiline = "\n" in script
                for offset, line_text in enumerate(script.splitlines()):
                    target_line = run_node.line + offset if is_multiline else run_node.line
                    if _ECHO_SECRET_RE.search(line_text):
                        findings.append(
                            make_finding(
                                self.metadata,
                                workflow,
                                run_node,
                                (
                                    f"Job '{job_id}' step #{idx + 1} prints a GitHub Secret "
                                    "expression directly in a shell command."
                                ),
                                line_override=target_line,
                            )
                        )
                    elif _URL_SECRET_RE.search(line_text):
                        findings.append(
                            make_finding(
                                self.metadata,
                                workflow,
                                run_node,
                                (
                                    f"Job '{job_id}' step #{idx + 1} embeds a GitHub Secret "
                                    "directly inside a URL."
                                ),
                                line_override=target_line,
                            )
                        )
                    elif _XTRACE_RE.search(line_text) and (
                        step_has_secret_env or _SECRET_EXPR_RE.search(script)
                    ):
                        findings.append(
                            make_finding(
                                self.metadata,
                                workflow,
                                run_node,
                                (
                                    f"Job '{job_id}' step #{idx + 1} enables shell xtrace "
                                    "(set -x) while secrets are in scope."
                                ),
                                line_override=target_line,
                            )
                        )
        return findings
