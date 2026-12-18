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
2. Plan checks local plugin freshness before handing off to Build. Build
   checks independently at startup. Refresh stale installations before
   launching slices (user, Dec 18, 2026).
3. After publishing Upshot, automatically refresh the local installation
   and every reachable linked T3 environment discovered through
   `t3_environment_links`, without another confirmation. This replaces the
   installation opt-in in [Release decision 3](upshot-release.md#decisions).
   Downstream repository changes retain their separate approval requirement
   (user, Dec 18, 2026).
4. Apply “merge on green for all” to every slice in this plan (user,
   Dec 18, 2026).

## Slices

All three slices can start together. Slice 1 owns how prompts locate skills.
Slice 2 owns the checks at Plan and Build entry points. Slice 3 owns the
repository's release workflow. Both refresh callers can use the existing
[installation-only procedure](../../skills/upshot-update/SKILL.md#refresh-existing-installations)
and provider fixtures independently. Each slice owns its own scenarios and
package assertions. Slices 2 and 3 each document their new access in
[`PRIVACY.md`](../../PRIVACY.md) and update its “Last changed” date in the
same PR.

### Slice 1: Resolve skills in the receiving session

- **Status:** proposed
- **Merge:** on green

**Outcome** A handoff works across plugin versions, marketplaces and
machines. Existing prompt templates suffice to test it independently.

**Changes for members** Copyable handoffs continue to work after an upgrade
or removal of an old cache.

Apply decision 1 to [thread prompts](../../references/threads.md#launching-a-thread),
[Plan handoffs](../../skills/upshot-plan/planning-with-plans.md#what-the-handoff-carries),
[slice prompts](../../skills/upshot-build/references/slice-prompt.md) and
other skill handoffs, including resumed, forwarded and pasted instructions.
Use the receiver's supported invocation, such as `upshot:upshot-build`.
When a file is needed, resolve its relative path from the receiver's active
plugin root. Ignore legacy cache locations as instructions. If the skill
cannot be resolved, report it and hold the affected action. Preserve plan
paths, merge evidence, scope, ownership and repository command pins.

**Verify** Add a guard in `tests/test_package.py` for versioned Windows and
POSIX cache paths in handoff templates. In `tests/scenarios.md`, send from
an old cache to a different active root, then remove the old cache. Inspect
new, reused and copyable Build prompts and the resulting slice prompt.
Check that all use the receiver's skills, retain authority unchanged and
stop safely when the requested skill is missing.

### Slice 2: Check local guidance before handoff and build startup

- **Status:** proposed
- **Merge:** on green

**Outcome** Plan and Build each detect stale files and stale session
instructions independently of the sender's prompt format.

**Changes for members** Stale installations refresh automatically. When
the session needs a reload, members see what is stale and how to resume
the same build.

Apply decision 2 at these points.

- In [Plan](../../skills/upshot-plan/planning-with-plans.md), check before
  sending, launching or providing a copyable build handoff, after resolving
  merge and scope limits. Skip when no handoff is due.
- In [Build](../../skills/upshot-build/SKILL.md), check after confirming
  the planning index and before recording a pick or launching work. Cover
  direct invocation, resumed coordinators and additions to running builds.
  Keep read-only inquiries and explicit no-update limits read-only.
- Use one shared preflight for both callers. From a neutral directory,
  compare the effective installation with one verified canonical upstream
  `main` snapshot per check, following Update's source, scope, ancestry, race and
  complete artifact checks. Use [Claude Code](../../references/providers/claude-code.md#refresh-an-installed-plugin)
  records from `claude plugin list --json` and the marketplace list. A
  confirmed `readFromFolder` takes precedence over an old `installPath`.
  Use [Codex discovery](../../references/providers/codex.md#refresh-an-installed-plugin)
  for Codex. Leave verified current files alone. For stale installations,
  run only the installation refresh against that snapshot and verify again.
  Keep these checks separate from the calling repository's pinned command.
  Never enroll providers, clear caches, discover project pins or invoke
  Update's combined mode.
- Compare guidance actually loaded with the verified files. When stale or
  unknown, use a supported reload or fresh session and verify what it read
  by reading the relevant skills and references from the verified root.
  Carry the checkpoint and recheck ownership before continuing. If freshness
  cannot be established, report the reason and recovery step, hold the
  affected handoff or launch and preserve existing work. Never treat a
  successful provider command as evidence that a running agent reloaded.

**Verify** Add Plan and Build cases to `tests/scenarios.md` using the
[installed refresh trials](../../tests/behavioral-regressions.md#installed-refresh-trials-ur1-to-ur19).
Exercise a current direct folder with a stale cache record, an older
installation, a same-version content mismatch, an offline lookup, a dirty
source, a failed refresh and a stale running coordinator. Verify the order
of checks, writes and launches, including a direct Build with no sender.
Replay a merged-plan handoff through resume to one slice launch with no
duplicate coordinator or pin change. Run `tests/test_package.py` against
both entry points and their shared references.

### Slice 3: Refresh installations after confirmed publication

- **Status:** proposed
- **Merge:** on green

**Outcome** The repository-local [Release skill](../../.agents/skills/upshot-release/SKILL.md)
refreshes installations and reports each result. It can run against the
existing Update procedure without a Plan or Build session.

Apply decision 3 to the opening gates, diagram, publication follow-up and
report in the same PR.

- Keep release merge and publication approvals separate. Confirm on the
  host that the release is published and its tag resolves to the recorded
  merge commit before refreshing. A merge, draft, tag alone or failed
  publication triggers no refresh. Keep downstream pin changes opt-in.
- Run `upshot-update local-only` on the publishing machine. Discover linked environments
  with `t3_environment_links` and deduplicate by environment ID, excluding
  the local one. For each reachable link, use a supported T3 action scoped
  to that environment, such as `delegate_task` with `target.environmentId`,
  to run the same installation-only procedure there. An accepted dispatch
  stays pending until the target returns its result.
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
`tests/scenarios.md`. Exercise a local-only host, duplicate links, reachable
current and stale installs, expired and unreachable links, denied access
and one failed update followed by a successful peer and a retry. Check
that no installation prompt appears, no remote task fans out, and no
project changes occur. Repeat before publication and expect no refresh.
Run `tests/test_package.py` to confirm Release stays outside the shipped
skill catalog. In integration, start Build on a machine that missed the
release and verify that slice 2 catches it before dispatch.
