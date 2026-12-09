"""Supply chain security rules for GitHub Actions workflows."""

from __future__ import annotations

import re

from wfguard.models import Finding, ParsedWorkflow, RuleMetadata, Severity, YamlNode
from wfguard.rules.base import BaseRule, iter_jobs, iter_steps, make_finding

_SHA40_RE = re.compile(r"^[0-9a-fA-F]{40}$")
_DOCKER_DIGEST_RE = re.compile(r"@sha256:[0-9a-fA-F]{64}$")
_PIPE_TO_SHELL_RE = re.compile(
    r"(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|da|z|k|a)?sh\b",
    re.IGNORECASE,
)
_IEX_REMOTE_RE = re.compile(
    r"\b(?:iex|Invoke-Expression)\b[^\n]*(?:irm|Invoke-RestMethod|Invoke-WebRequest|iwr)\b"
    r"|\b(?:irm|Invoke-RestMethod|Invoke-WebRequest|iwr)\b[^\n]*\|\s*(?:iex|Invoke-Expression)\b",
    re.IGNORECASE,
)


class UnpinnedActionRule(BaseRule):
    """WFG-001: Detect third-party actions or reusable workflows not pinned to a full SHA."""

    metadata = RuleMetadata(
        rule_id="WFG-001",
        title="Unpinned third-party action reference",
        severity=Severity.HIGH,
        cwe="CWE-829",
        description=(
            "Referencing an action or reusable workflow by mutable tag or branch (such as "
            "@v4 or @main) exposes the pipeline to upstream tag mutation or account compromise."
        ),
        remediation="Pin external actions to an immutable 40-character commit SHA.",
    )

    def _check_uses(
        self,
        workflow: ParsedWorkflow,
        uses_node: YamlNode,
        context_label: str,
    ) -> Finding | None:
        raw = uses_node.as_str()
        if not raw:
            return None
        target = raw.strip()

        if target.startswith("./") or target.startswith("../"):
            return None

        if target.startswith("docker://"):
            if not _DOCKER_DIGEST_RE.search(target):
                return make_finding(
                    self.metadata,
                    workflow,
                    uses_node,
                    f"{context_label} uses Docker image '{target}' without a @sha256 digest.",
                )
            return None

        if "@" not in target:
            return make_finding(
                self.metadata,
                workflow,
                uses_node,
                f"{context_label} references '{target}' without a pinned commit SHA.",
            )

        _, ref = target.rsplit("@", 1)
        if not _SHA40_RE.match(ref):
            return make_finding(
                self.metadata,
                workflow,
                uses_node,
                f"{context_label} uses mutable ref '@{ref}' in '{target}' instead of a 40-char SHA.",
            )
        return None

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            job_uses = job_node.get("uses")
            if job_uses is not None:
                finding = self._check_uses(workflow, job_uses, f"Reusable job '{job_id}'")
                if finding is not None:
                    findings.append(finding)

            for idx, step_node in iter_steps(job_node):
                step_uses = step_node.get("uses")
                if step_uses is not None:
                    finding = self._check_uses(
                        workflow, step_uses, f"Step #{idx + 1} in job '{job_id}'"
                    )
                    if finding is not None:
                        findings.append(finding)
        return findings


class UnverifiedRemoteScriptRule(BaseRule):
    """WFG-007: Detect curl/wget piped directly to a shell without integrity verification."""

    metadata = RuleMetadata(
        rule_id="WFG-007",
        title="Unverified remote script piped to shell",
        severity=Severity.HIGH,
        cwe="CWE-494",
        description=(
            "Piping remote scripts directly into sh/bash or Invoke-Expression executes "
            "unverified remote code without checksum or signature validation."
        ),
        remediation=(
            "Download the script to a file, verify its SHA-256 checksum or GPG signature, "
            "and only then execute it."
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

                for offset, line_text in enumerate(script.splitlines()):
                    if _PIPE_TO_SHELL_RE.search(line_text) or _IEX_REMOTE_RE.search(line_text):
                        target_line = (
                            run_node.line + offset if "\n" in script else run_node.line
                        )
                        findings.append(
                            make_finding(
                                self.metadata,
                                workflow,
                                run_node,
                                (
                                    f"Step #{idx + 1} in job '{job_id}' pipes a remote download "
                                    "directly to a shell interpreter."
                                ),
                                line_override=target_line,
                            )
                        )
        return findings
