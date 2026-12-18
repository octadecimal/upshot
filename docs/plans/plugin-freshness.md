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

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/208 (594e2059ac38f4b24b24406515d8699206262237) on Dec 18, 2026.

**Outcome** A handoff works across plugin versions, marketplaces and
machines. Existing prompt templates suffice to test it independently.

**Changes for members** Copyable handoffs continue to work after an upgrade
or removal of an old cache.

Apply decision 1 to [thread prompts](../../references/threads.md#launching-a-thread),
[Plan handoffs](../../skills/upshot-plan/planning-with-plans.md#what-the-handoff-carries),
[Build instructions](../../skills/upshot-build/SKILL.md),
[slice prompts](../../skills/upshot-build/references/slice-prompt.md) and
other skill handoffs, including resumed, forwarded and pasted instructions.
Name the skill neutrally, for example `upshot-build`. Tell the receiver to
invoke it using its own provider and resolve bundled files relative to its
active plugin root. Ignore legacy cache paths. If a required skill or file
cannot be resolved, report it and hold only that action. Preserve plan paths,
merge evidence, scope, ownership and repository command pins.

Document invocation and active-root lookup in each provider guide. Match
the receiver's enabled Upshot installation to its provider records and
manifest. Use the confirmed direct folder or active installed copy for
[Claude Code](../../references/providers/claude-code.md), the provider's
verified installed cache for [Codex](../../references/providers/codex.md)
and the enabled staged package for [Antigravity](../../references/providers/antigravity.md).
Never guess from a cache version or use the sender's root.

**Verify** In `tests/scenarios.md`, inspect the fully rendered prompts for a
new, reused and copyable Build handoff and the resulting slice dispatch.
Start the sender in an old cache, remove it before receipt and give each
provider a different active root. Verify runtime expansion emits no versioned
Windows or POSIX cache path, each receiver uses its own skills with unchanged
authority and a missing skill stops only the affected action. Supplement
this with `tests/test_package.py` assertions that handoff templates instruct
neutral invocation and active-root resolution and contain no hardcoded
versioned cache paths on either platform.

### Slice 2: Check local guidance before handoff and build startup

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/208 (594e2059ac38f4b24b24406515d8699206262237) on Dec 18, 2026.

**Outcome** Plan and Build each detect stale files and stale session
instructions independently of the sender's prompt format.

**Changes for members** Plan and Build refresh confirmed stale local
installations when safe. If they cannot verify or safely update a source,
they warn and continue. Running coordinators keep their work.

Apply decision 2 at these points.

- In [Plan](../../skills/upshot-plan/planning-with-plans.md), check before
  sending, launching or providing a copyable build handoff, after resolving
  merge and scope limits. Skip when no handoff is due.
- In [Build](../../skills/upshot-build/SKILL.md), check after confirming
  the planning index and before recording a pick or launching work. Cover
  direct invocation, resumed coordinators and additions to running builds.
  Keep read-only inquiries and explicit no-update limits read-only.

Give both callers one shared preflight. In [Update](../../skills/upshot-update/SKILL.md),
explicitly authorize only installation refresh for this preflight. Keep
UR14's ordinary automatic skill selection read-only. Never invoke combined
mode, inspect or edit project pins, enroll providers or clear caches.

1. From a neutral directory, resolve the canonical repository's latest
   published release and peel its tag to a verified commit. Record tag and
   SHA in the run's checkpoint. Reuse them for retries, additions and resumes
   while rechecking local evidence. Never fall back to `main`, a draft or a
   bare tag. Leave Update's ordinary target selection unchanged.
2. Apply Update's identity, user scope, cleanliness, ancestry and complete
   artifact checks to the effective installation. For [Claude Code](../../references/providers/claude-code.md#refresh-an-installed-plugin),
   corroborate `claude plugin list --json` with the marketplace list. A
   confirmed `readFromFolder` takes precedence over an old `installPath`.
   Follow [Codex discovery](../../references/providers/codex.md#refresh-an-installed-plugin)
   for Codex. Leave matching files and verified newer installations alone.
3. If proof or safe local refresh is unavailable, warn with the reason,
   record `unknown` and exit preflight without blocking work or changing the
   installation. This includes offline or ambiguous lookups, incomplete or
   malformed provider records, remote-only
   GitHub marketplaces, dirty or divergent sources and Antigravity, which
   lacks a verified automatic refresh procedure in Update.
4. Only confirmed stale guidance with a verified refreshable source can
   hold the handoff or dispatch. For an older artifact or proven content
   mismatch at the same version, refresh against the recorded commit using
   Update's checks before and after each write. Reverify the complete
   artifact. If another run advances a shared source, recheck its
   identity, cleanliness, ancestry and effective artifact. Accept a verified
   match or newer canonical descendant and continue without rollback or
   duplicate refresh. If only the source advanced to the target, refresh
   the still-stale provider copy. Apply step 3 if safe refresh is no longer
   possible. If a refresh fails and staleness remains confirmed on a
   refreshable source, report recovery and hold only the affected action.
5. Compare loaded guidance with the verified files. After a refresh or if
   loaded guidance is stale or unknown, reread the relevant skills and
   references together from the verified active root in the same session.
   Record what was read. A successful command or a single
   on-demand reference read cannot prove a reload. Align Update and provider
   reload advice with this rule. Preserve the checkpoint and coordinator,
   repeating [Plan's ownership and duplicate checks](../../skills/upshot-plan/planning-with-plans.md#6-hand-off-to-a-build)
   before sending or launching. Never replace a coordinator to reload it.

**Verify** Add Plan and Build cases to `tests/scenarios.md` using the
[installed refresh trials](../../tests/behavioral-regressions.md#installed-refresh-trials-ur1-to-ur19).

- Simulate a machine that missed publication. Direct Build with no sender
  detects and repairs the older installation before dispatch. Repeat with a
  same-version mismatch. A failed repair that leaves confirmed stale files
  on a refreshable source holds dispatch. A current direct folder with a
  stale cache record and newer unreleased `main` needs no write. Move the
  latest release on resume and assert one lookup per run.
- For a remote-only marketplace, Antigravity, offline lookup, dirty or
  divergent source and partial or malformed `claude plugin list --json`,
  expect a warning, `unknown`, no mutation and continued work. Repeat UR14
  outside preflight and confirm no refresh or project change.
- Race Plan and Build against a shared source. Verify one advance, independent
  artifact checks and no rollback or unnecessary hold. Let a live coordinator
  read a changed reference while retaining old skill text. Verify it rereads
  both from the verified root. Replay the merged-plan handoff through resume
  with one coordinator, one slice launch and unchanged pins.

Run `tests/test_package.py` against both entry points and their shared references.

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
