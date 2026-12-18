# Plugin freshness

**Status:** proposed

Proposed on Dec 18, 2026 after a build coordinator received instructions
from an older plugin cache. The user chose a merge policy for every slice.
No slice is authorized to start yet.

[Planning index](../plans.md)

**Goal** A build uses current Upshot instructions even when its planning
session predates a release. Publishing Upshot refreshes existing installations
locally and on reachable linked machines.

## Why

A handoff pointed at the 3.2.0 cache after 3.3.0 and 3.4.0 shipped. A
receiver can follow that path even when its own installation is current.
Conversely, naming a skill can still load an outdated installation. A
running session can also retain old instructions after an update.

[Update](upshot-update.md) already verifies the files a provider uses.
[Release](upshot-release.md) currently leaves installation refresh to a
separate choice after publication. Neither protects a build that starts
on a machine that missed the refresh.

## Decisions

1. Invoke skills by name or resolve the active plugin root on the receiving
   machine. Never embed versioned plugin cache paths in any skill handoff
   (user, Dec 18, 2026).
2. Plan checks local guidance before handing off to Build. Build checks
   independently at startup. Each run resolves the latest published Upshot
   release tag once and reuses that snapshot on resume. Unreleased changes
   on `main` do not make an installation stale. Automatically refresh only
   confirmed stale guidance from a refreshable local source (user, Dec 18, 2026).
3. After publishing Upshot, automatically refresh the local installation
   and every reachable linked T3 environment discovered through
   `t3_environment_links`, without another confirmation. This replaces the
   installation opt-in in [Release decision 3](upshot-release.md#decisions).
   Downstream repository changes retain their separate approval requirement
   (user, Dec 18, 2026).
4. Apply “merge on green for all” to every slice in this plan (user,
   Dec 18, 2026).

## Slices

All three slices can start and be tested independently. Slices 2 and 3 can
each use the existing [installation-only procedure](../../skills/upshot-update/SKILL.md#refresh-existing-installations)
and provider fixtures. In `skills/upshot-plan/planning-with-plans.md` and
`skills/upshot-build/SKILL.md`, slice 1 owns prompt wording and slice 2
owns preflight. The same split applies to provider lookup and refresh
guidance. Slice 3 owns the repository's release workflow.

Each slice owns its cases in `tests/scenarios.md`. Slices 2 and 3 each
document their access in [`PRIVACY.md`](../../PRIVACY.md) and update its
“Last changed” line in the same PR. A clean integration order is 1, 2, 3.
Build can merge in another order and reconcile shared edits on conflict,
keeping all scenarios, disclosures and the latest date.

### Slice 1: Resolve skills in the receiving session

- **Status:** merged in #213
- **Merge:** on green

Handoffs now name skills and Upshot files, and the receiver finds them in its
own active installation. Each provider guide documents invocation and the
active plugin root. Package tests and scenarios SH1 to SH6 cover it.

Rules:

- [Skills in a handoff](../../references/threads.md#skills-in-a-handoff) is the one home for this rule. Other pages link it.
- A handoff holds no path into the sender's installation. Plan paths, merge evidence, scope, ownership and pinned commands stay exact.
- Find the active root from the receiver's provider records and manifest, never from a cache version or a path in a message.
- A skill or file that does not resolve is reported and holds only the action that needs it.

### Slice 2: Check local guidance before handoff and build startup

- **Status:** merged in #212
- **Merge:** on green

Added one [guidance preflight](../../references/guidance-preflight.md) that
Plan runs before a build handoff and Build runs before it records a pick or
launches work. It refreshes a confirmed stale installation to the latest
release, rereads the session's guidance from it, and otherwise warns and goes
on.

Rules:

- The preflight may only refresh the installation this session uses. Automatic selection of Update outside it stays read-only.
- A run looks up the release once. Resumes and added slices reuse that tag and commit, and a failed lookup is the run's result.
- Only a failed refresh that leaves the installation confirmed stale, with a source that can still be refreshed, holds a handoff or a launch.
- After a refresh, a session rereads its skills and references together from the verified root. A coordinator is never replaced to reload it.

### Slice 3: Refresh installations after confirmed publication

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/208 (594e2059ac38f4b24b24406515d8699206262237) on Dec 18, 2026.

**Outcome** The repository-local [Release skill](../../.agents/skills/upshot-release/SKILL.md)
refreshes installations and reports each result. It can run against the
existing Update procedure without a Plan or Build session.

Apply decision 3 to the opening gates, diagram, Publish approval prompt,
publication follow-up and report in `.agents/skills/upshot-release/SKILL.md`.

- Keep merge and publication approvals separate. The Publish prompt must
  disclose that publication automatically refreshes existing installations
  locally and on reachable linked machines without a second prompt. Honor
  `local-only`, `no-push` and similar limits throughout. Skip remote work
  under a local-only restriction and suppress any other prohibited action.
  Downstream pin changes still require separate approval.
- Confirm on the host that the release is published and its tag resolves
  to the recorded merge commit before refreshing. A merge, draft, tag alone
  or failed publication triggers no refresh.
- Run `upshot-update local-only` on the publishing machine. Discover linked
  environments with `t3_environment_links` and deduplicate by environment ID,
  excluding the local one. Skip expired or unreachable links with a reason.
- For each reachable environment, scope `t3_project_list` and
  `orchestrator_capabilities` to its ID. Select an active project by canonical
  repository identity or use a known neutral project. Select an eligible
  child provider and model under the routing policy and access limits. If
  either selection cannot be verified, report the target as blocked and
  explain what is missing. Never guess or create a project.
- Pass those environment-local IDs and model to `delegate_task` in
  `target.environmentId`, `target.projectId`, `target.providerInstanceId`
  and `target.model`. Run the same installation-only procedure from a
  neutral directory. An accepted dispatch stays pending until it reports.
  Each target verifies its own provider records and canonical snapshot,
  which must contain the published commit. Never downgrade a newer source.
- Send only the release identity, expected commit and bounded refresh
  instructions. Return per-provider evidence without personal paths or
  credentials. Remote work ends with the local result on that machine and
  never redispatches. Respect access limits, leave absent installs absent
  and never edit a downstream project or global instructions. If a target
  lacks a verified installation-only procedure, report it as blocked.
- Record current, refreshed, skipped, blocked or failed outcomes with
  reasons and verified revisions where available. Distinguish unavailable
  discovery from an empty list. Continue independent targets after a
  failure. A retry checks outstanding targets without republishing or
  repeating successful work.

**Verify** Use stubbed publication, provider and T3 responses in
`tests/scenarios.md`. Check the Publish disclosure, local-only and no-push
limits, and no refresh before confirmed publication. Exercise duplicate,
expired and unreachable links, current and stale installs, matching and
neutral projects, missing project or provider, denied access and one failed
update followed by a successful peer and a retry. Verify target IDs, reasons
for skipped and blocked targets, no second installation prompt, no remote
fan-out and no project changes. Run `tests/test_package.py` to check that
the shipped `skills/` catalog is unchanged. Its catalog check excludes
`.agents/skills/upshot-release`.
