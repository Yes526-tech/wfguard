"""Rule registry for wfguard."""

from __future__ import annotations

from wfguard.rules.base import BaseRule
from wfguard.rules.injection import ScriptInjectionRule, SecretExposureRule
from wfguard.rules.permissions import (
    BroadPermissionsRule,
    MissingTimeoutRule,
    PrivilegedContainerRule,
    SelfHostedRunnerRule,
)
from wfguard.rules.supply_chain import UnpinnedActionRule, UnverifiedRemoteScriptRule
from wfguard.rules.triggers import DangerousPullRequestTargetRule, WorkflowRunArtifactRule

ALL_RULES: tuple[BaseRule, ...] = (
    UnpinnedActionRule(),
    DangerousPullRequestTargetRule(),
    ScriptInjectionRule(),
    BroadPermissionsRule(),
    SelfHostedRunnerRule(),
    WorkflowRunArtifactRule(),
    UnverifiedRemoteScriptRule(),
    PrivilegedContainerRule(),
    SecretExposureRule(),
    MissingTimeoutRule(),
)


def get_active_rules(ignore_rules: set[str] | None = None) -> list[BaseRule]:
    """Return active rule instances excluding any IDs in ignore_rules."""
    ignored = {r.upper() for r in (ignore_rules or set())}
    return [rule for rule in ALL_RULES if rule.metadata.rule_id not in ignored]
