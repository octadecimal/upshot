# Plugin freshness

**Status:** complete
**Area:** Install and release
**Follows:** [Upshot Release Skill](upshot-release.md)

Completed on Dec 18, 2026. All three slices merged (`#213`, `#212`, `#211`).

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
5. Decision 1 covers every handoff surface through
   [skills in a handoff](../../references/threads.md#skills-in-a-handoff).
   Other pages link it and restate nothing (promoted from #213).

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

- **Status:** merged in #211
- **Merge:** on green

The repository-local [Release skill](../../.agents/skills/upshot-release/SKILL.md)
now refreshes existing Upshot installations after a confirmed publication, on
the publishing machine and on each reachable linked machine, and reports an
outcome for each. `tests/scenarios.md` holds scenarios RU1 to RU9, and
`PRIVACY.md` discloses the refresh.

Rules:

- The Publish prompt discloses the refresh, so its approval covers it without
  a second prompt. Downstream repository changes keep their own approval.
- Refresh only after the host shows the release published and its tag on the
  recorded merge commit.
- `local-only` contacts no linked machine. Other limits carry into each brief.
- Dispatch once to each environment, with a project, provider and model
  verified on that environment. A target that cannot be verified is blocked.
- A target refreshes only itself. It proves its canonical snapshot contains
  the published commit and never moves a newer source back.
- A retry acts only on outstanding targets and never publishes again.
