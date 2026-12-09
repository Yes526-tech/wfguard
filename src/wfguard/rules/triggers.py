"""Trigger and privilege boundary security rules."""

from __future__ import annotations

import re

from wfguard.models import Finding, ParsedWorkflow, RuleMetadata, Severity
from wfguard.rules.base import BaseRule, extract_triggers, iter_jobs, iter_steps, make_finding

_UNTRUSTED_PR_REF_RE = re.compile(
    r"github\.event\.pull_request\.head\.(?:sha|ref)"
    r"|github\.head_ref"
    r"|refs/pull/\$\{\{[^}]*\}\}/merge",
    re.IGNORECASE,
)


def _is_action(uses_value: str, prefix: str) -> bool:
    """Return True if a uses string matches owner/repo regardless of ref."""
    repo_part = uses_value.strip().split("@", 1)[0].lower()
    return repo_part == prefix.lower() or repo_part.startswith(f"{prefix.lower()}/")


class DangerousPullRequestTargetRule(BaseRule):
    """WFG-002: Detect pull_request_target combined with untrusted PR head checkout."""

    metadata = RuleMetadata(
        rule_id="WFG-002",
        title="Unsafe checkout under pull_request_target",
        severity=Severity.CRITICAL,
        cwe="CWE-94",
        description=(
            "Workflows triggered by pull_request_target run with write repository access and "
            "secrets. Checking out the pull request head exposes secrets and allows repo takeover."
        ),
        remediation=(
            "Use pull_request for untrusted code execution, or avoid checking out PR head refs "
            "inside pull_request_target workflows."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        triggers = extract_triggers(workflow.root)
        if "pull_request_target" not in triggers:
            return []

        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            for idx, step_node in iter_steps(job_node):
                uses_node = step_node.get("uses")
                if uses_node is None:
                    continue
                uses_val = uses_node.as_str() or ""
                if not _is_action(uses_val, "actions/checkout"):
                    continue

                with_node = step_node.get("with")
                ref_node = with_node.get("ref") if with_node else None
                ref_val = (ref_node.as_str() or "") if ref_node else ""
                if ref_node is not None and _UNTRUSTED_PR_REF_RE.search(ref_val):
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            ref_node,
                            (
                                f"Job '{job_id}' step #{idx + 1} checks out untrusted PR head "
                                f"('{ref_val}') inside a pull_request_target workflow."
                            ),
                        )
                    )
        return findings


class WorkflowRunArtifactRule(BaseRule):
    """WFG-006: Detect artifact download inside privileged workflow_run workflows."""

    metadata = RuleMetadata(
        rule_id="WFG-006",
        title="Unverified artifact consumption in workflow_run",
        severity=Severity.HIGH,
        cwe="CWE-345",
        description=(
            "Workflows triggered by workflow_run execute in a privileged context. Downloading "
            "artifacts produced by unprivileged PR runs without strict validation risks tampering."
        ),
        remediation=(
            "Validate workflow_run event origin (only trust non-fork or expected workflows), "
            "treat downloaded artifacts as untrusted data, and never execute scripts from them."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        triggers = extract_triggers(workflow.root)
        if "workflow_run" not in triggers:
            return []

        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            for idx, step_node in iter_steps(job_node):
                uses_node = step_node.get("uses")
                if uses_node is None:
                    continue
                uses_val = uses_node.as_str() or ""
                if _is_action(uses_val, "actions/download-artifact") or _is_action(
                    uses_val, "dawidd6/action-download-artifact"
                ):
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            uses_node,
                            (
                                f"Job '{job_id}' step #{idx + 1} downloads artifacts inside a "
                                "privileged workflow_run workflow."
                            ),
                        )
                    )
        return findings
