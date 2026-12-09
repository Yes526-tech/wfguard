"""Permissions, runner isolation, container hardening, and resource limit rules."""

from __future__ import annotations

from wfguard.models import Finding, ParsedWorkflow, RuleMetadata, Severity, YamlNode
from wfguard.rules.base import BaseRule, extract_triggers, iter_jobs, make_finding

_RISKY_TRIGGERS = {
    "pull_request",
    "pull_request_target",
    "issue_comment",
    "discussion",
    "discussion_comment",
}


class BroadPermissionsRule(BaseRule):
    """WFG-004: Detect write-all or missing explicit GITHUB_TOKEN permissions."""

    metadata = RuleMetadata(
        rule_id="WFG-004",
        title="Overly broad or unspecified GITHUB_TOKEN permissions",
        severity=Severity.HIGH,
        cwe="CWE-250",
        description=(
            "Granting write-all permissions or omitting explicit permissions violates least "
            "privilege and increases blast radius if a step or dependency is compromised."
        ),
        remediation=(
            "Declare top-level 'permissions: read-all' or 'permissions: {}' and grant only "
            "minimal per-job write scopes where required."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        root_perm = workflow.root.get("permissions")

        if root_perm is not None and (root_perm.as_str() or "").strip().lower() == "write-all":
            findings.append(
                make_finding(
                    self.metadata,
                    workflow,
                    root_perm,
                    "Workflow grants 'permissions: write-all' to GITHUB_TOKEN.",
                    severity=Severity.HIGH,
                )
            )

        for job_id, job_node in iter_jobs(workflow):
            job_perm = job_node.get("permissions")
            if job_perm is not None:
                if (job_perm.as_str() or "").strip().lower() == "write-all":
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            job_perm,
                            f"Job '{job_id}' grants 'permissions: write-all' to GITHUB_TOKEN.",
                            severity=Severity.HIGH,
                        )
                    )
            elif root_perm is None:
                findings.append(
                    make_finding(
                        self.metadata,
                        workflow,
                        job_node,
                        (
                            f"Job '{job_id}' has no explicit 'permissions' block at workflow or "
                            "job level."
                        ),
                        severity=Severity.MEDIUM,
                        use_key_pos=True,
                    )
                )

        return findings


class SelfHostedRunnerRule(BaseRule):
    """WFG-005: Detect self-hosted runner usage in workflows."""

    metadata = RuleMetadata(
        rule_id="WFG-005",
        title="Self-hosted runner exposure",
        severity=Severity.HIGH,
        cwe="CWE-269",
        description=(
            "Self-hosted runners often persist state across runs and reside inside private "
            "networks. Triggering them from external events risks persistence and lateral movement."
        ),
        remediation=(
            "Use GitHub-hosted ephemeral runners for untrusted triggers, or isolate ephemeral "
            "self-hosted runners behind strict approval gates."
        ),
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        triggers = set(extract_triggers(workflow.root))
        risky_trigger_list = sorted(triggers & _RISKY_TRIGGERS)
        findings: list[Finding] = []

        for job_id, job_node in iter_jobs(workflow):
            runs_on = job_node.get("runs-on")
            if runs_on is None:
                continue

            labels: list[str] = []
            if runs_on.is_sequence():
                labels = [e.as_str() or "" for e in runs_on.elements()]
            else:
                scalar = runs_on.as_str()
                if scalar:
                    labels = [scalar]

            if any(lbl.strip().lower() == "self-hosted" for lbl in labels):
                if risky_trigger_list:
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            runs_on,
                            (
                                f"Job '{job_id}' uses a self-hosted runner with externally "
                                f"reachable trigger(s): {', '.join(risky_trigger_list)}."
                            ),
                            severity=Severity.HIGH,
                        )
                    )
                else:
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            runs_on,
                            (
                                f"Job '{job_id}' uses a self-hosted runner; verify runner "
                                "ephemerality and network isolation."
                            ),
                            severity=Severity.MEDIUM,
                        )
                    )
        return findings


class PrivilegedContainerRule(BaseRule):
    """WFG-008: Detect privileged containers or Docker socket mounts."""

    metadata = RuleMetadata(
        rule_id="WFG-008",
        title="Privileged container or Docker socket mount",
        severity=Severity.MEDIUM,
        cwe="CWE-250",
        description=(
            "Running workflow containers with --privileged or mounting /var/run/docker.sock "
            "allows container escape to the underlying runner host."
        ),
        remediation=(
            "Remove --privileged flags and avoid mounting the host Docker socket into job "
            "or service containers."
        ),
    )

    def _inspect_container(
        self,
        workflow: ParsedWorkflow,
        job_id: str,
        label: str,
        node: YamlNode,
    ) -> list[Finding]:
        findings: list[Finding] = []
        if not node.is_mapping():
            return findings

        options_node = node.get("options")
        if options_node is not None and "--privileged" in (options_node.as_str() or ""):
            findings.append(
                make_finding(
                    self.metadata,
                    workflow,
                    options_node,
                    f"Job '{job_id}' {label} enables '--privileged' mode.",
                )
            )

        priv_node = node.get("privileged")
        if priv_node is not None and priv_node.value is True:
            findings.append(
                make_finding(
                    self.metadata,
                    workflow,
                    priv_node,
                    f"Job '{job_id}' {label} sets 'privileged: true'.",
                )
            )

        volumes_node = node.get("volumes")
        if volumes_node is not None and volumes_node.is_sequence():
            for vol in volumes_node.elements():
                vol_str = vol.as_str() or ""
                if "/var/run/docker.sock" in vol_str:
                    findings.append(
                        make_finding(
                            self.metadata,
                            workflow,
                            vol,
                            f"Job '{job_id}' {label} mounts '/var/run/docker.sock'.",
                        )
                    )
        return findings

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            container = job_node.get("container")
            if container is not None:
                findings.extend(self._inspect_container(workflow, job_id, "container", container))

            services = job_node.get("services")
            if services is not None and services.is_mapping():
                for svc_name, svc_node in services.items():
                    findings.extend(
                        self._inspect_container(workflow, job_id, f"service '{svc_name}'", svc_node)
                    )
        return findings


class MissingTimeoutRule(BaseRule):
    """WFG-010: Detect jobs missing an explicit timeout-minutes limit."""

    metadata = RuleMetadata(
        rule_id="WFG-010",
        title="Missing job timeout-minutes",
        severity=Severity.LOW,
        cwe="CWE-400",
        description=(
            "Jobs without timeout-minutes default to 360 minutes, allowing hung steps or "
            "denial-of-wallet abuse to consume runner minutes."
        ),
        remediation="Set a realistic 'timeout-minutes' value on every job.",
    )

    def check(self, workflow: ParsedWorkflow) -> list[Finding]:
        findings: list[Finding] = []
        for job_id, job_node in iter_jobs(workflow):
            if job_node.get("uses") is not None:
                continue
            if job_node.get("timeout-minutes") is None:
                findings.append(
                    make_finding(
                        self.metadata,
                        workflow,
                        job_node,
                        f"Job '{job_id}' does not define 'timeout-minutes'.",
                        use_key_pos=True,
                    )
                )
        return findings
