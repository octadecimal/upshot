# Worktree cleanup

**Status:** active
**Area:** Plan workflow
**Follows:** [Automated plan and build workflow](automated-plan-build.md)

Proposed on Dec 19, 2026 after a Windows cleanup exposed how much disk space
finished work can retain. The original five slices merged by Dec 20, 2026.
Slices 6–12 are proposals from the review of Slice 3.

[Planning index](../plans.md)

**Goal** Members can finish a task, see which previews stopped and which
worktrees disappeared, and safely retry interrupted cleanup in any project.

## Why

One Rust and pnpm project had 188 directories and 82 registered worktrees.
Of 89 `*.removing-*` directories missing `.git`, all retained `node_modules`
and seven retained `target`, one at 11.5 GB. Another 43 live trees had
`target`. Manual cleanup stopped 52 stale processes, including executables
under per-run Rust output paths and Node dev servers. These counts establish
the scale. They do not establish which process blocked which removal.

[Deliver](../../skills/upshot-deliver/SKILL.md) already requires a verified
merge and clean, owned tree. [Settling](../../references/threads.md#settling)
only closes an inbox item. [Build](../../skills/upshot-build/references/monitor-slices.md)
can notify a live slice thread after merge, but a subagent may already have
exited. [Finish](../../skills/upshot-build/references/finish-build.md)
addresses the coordinator's own tree. Git inventory misses unregistered
remnants. None of these steps ensures someone releases every preview and
verifies the filesystem result.

## Decisions

1. Fix worktree cleanup in Upshot across projects, especially compiled Rust
   artifacts when merging pull requests and settling threads (user, Dec 19, 2026).
2. Before launching or detaching a preview, verify that its owner can stop
   that instance gracefully. Recheck process identities, the scope of the
   stop and its effects on data immediately before stopping it
   ([#270](https://github.com/octadecimal/upshot/pull/270)).
3. Before removing files, verify process exit, check for live users of the
   tree and confirm data ownership. When a task ends without a merge, keep
   files and refs unless the user separately authorized their discard
   ([#270](https://github.com/octadecimal/upshot/pull/270)).

4. Keep the cleanup run ID. Verify the last seal before rebuilding and
   seal again after all writers exit. Before giving up control, record
   the verified pushed head and release the tree
   ([#283](https://github.com/octadecimal/upshot/pull/283)).

## Proposed approach

Prevent new leftovers at delivery and use the same checks for recovery.
The owner can see the PR host, original launcher and outstanding obligations.
A local command can inspect Git and disk reliably. Keep that division of
responsibility. A saved checkpoint, dashboard entry or directory name cannot
establish current ownership.

Slices 1 and 5 can start together. Slice 2 needs the migrated Git library
from [dashboard-4/20](dashboard-4.md#slice-20-dashboard-library-in-typescript),
which includes the command loader from dashboard-4/19. Both migrations are
in progress. Slice 3 extends Slice 2. Slice 4 joins teardown and removal
and owns end-to-end verification.

Follow the [engineering principles](../engineering-principles.md). Each
slice owns its tests and any [privacy disclosure](../../PRIVACY.md) and
date change. Build coordinates shared-file merges. Run the
[contributor checks](../contributing.md#validate). No new daemon, dashboard
action, JavaScript helper, dependency or process allowlist exception.

For Slices 2–4 test the source and fresh bundle in `app/` with
`npm run check`, `npm run build` and `node build/run.ts worktrees …`.
Exercise the migrated loader against that bundle in a temporary package.
These slices leave tracked `dist/` alone. The next authorized release that
rebuilds it owns installed CLI verification and shipment. No release is
requested here. Until the installed plugin advertises the relevant
capability, skills use only the available procedures and report deferrals.

## Slices

### Slice 1: Release task previews before removal

- **Status:** merged in #270
- **Merge:** on green

Added one [preview lifecycle procedure](../../references/delivery-checkpoint.md#task-preview-lifetime-and-cleanup)
for Worktrees, Deliver and the local checkpoint. It covers service ownership,
graceful release, recovery and blockers before removal.

Rules:

- Require a reachable, scoped stop route before launch or detachment. Witness
  process identities and keep control through handoff.
- Keep previews through testing. When the task and all consumers are done,
  reverify identities, stop scope and data effects. Use documented controls
  and verify exit of all owned services and children.
- Before removal, check live jobs, process evidence and data ownership. Keep
  the tree for active or retained consumers, uncertain control or exit, and
  protected data. Report tree users discovered during removal inspection to
  their owners and leave them outside the stop list. Preserve files and refs
  after unmerged work unless discard is separately authorized.

### Slice 2: Inventory a repository without changing it

- **Status:** merged in #282
- **Merge:** on green
- **Depends on:** dashboard-4/20

Added a local, read-only worktree inventory and capability query. The next
release that rebuilds `dist/` ships them.

Rules:

- Verify the full registration list with bounded offline Git calls and the
  shared parser. Keep dashboard display limits and summaries separate.
- Inspect only registered checkouts and plausible removal remnants directly
  under explicitly named repository-specific parents. Remnants stay
  unverified. A local candidate ID grants no authority to remove anything.
- Estimate logical bytes in root-level `target` and `node_modules` from
  metadata. Bound the scan, skip linked and mounted stores and nested
  repositories, and label missing or incomplete evidence. Keep paths local.

### Slice 3: Remove one verified tree and recover interruptions

- **Status:** merged in #283
- **Merge:** on green
- **Depends on:** Slice 2

Added [record and single-candidate apply](../worktree-cleanup.md) to the
local command. The next release that rebuilds `dist/` ships this capability.

Rules:

- Create only fresh disposable roots before setup. Keep the run ID, check
  the last seal before rebuilding, seal after writers exit and record the
  verified pushed head and release before handoff.
- Use another verified checkout, reconcile ownership under the repository
  lock and supply fresh evidence of authority, process exit and merge.
  Match the merged PR head exactly and check ancestry on the fetched base.
- Verify all surviving contents before removal. Only recorded intent permits
  a partial seal. Stop on drift, reuse or ambiguous registration. Remove
  package links as leaves and keep branches intact.
- Only the same owner with continuous control may use output-only cleanup
  from the primary checkout while a shell remains. Check disk and Git
  independently and keep recovery evidence until completion.

### Slice 4: Carry cleanup through merge, Finish and settlement

- **Status:** merged in #285
- **Merge:** on green
- **Depends on:** Slice 1, Slice 3

Connected Worktrees, Deliver, Plan, and Build to one
[cleanup procedure](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).
Reports name stopped services, removed paths, deferrals and retry owners.

Rules:

- Check active command capabilities before setup. Record fresh disposable
  roots and seal after writers exit. The original owner binds terminal
  release to the confirmed pushed PR head.
  With older installations use the preview lifecycle and clean Git procedure.
- Apply only after verifying ownership, merge, process exit and consumer
  release. For ended delegated owners, verify terminal status through the
  original harness and reconcile any same-machine transfer.
- Reconcile cleanup before Plan or Build settlement, including when no
  Finish PR was needed. Preserve unmerged work and report unresolved paths
  with their retry owner.

### Slice 5: Document Rust output choices

- **Status:** merged in #269
- **Merge:** on green

Added a [Rust output guide](../workflow.md#rust-build-output-in-worktrees)
and linked it from worktree setup. The guide covers in-tree previews,
external targets, split intermediates, and existing compiler caches.

Rules:

- Stop a preview before reusing its path. Give concurrent runs distinct
  recorded paths and preserve pre-existing outputs.
- Keep preview executables in-tree. Projects own external output retention
  and the lifecycle of any external service.

### Slice 6: Let Git finish removing large checkouts

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) uses the same
three-second deadline for Git removal as for dashboard reads. Killing Git
midway can leave tracked files missing and the checkout registered.

**Outcome** Give removal its own execution policy. Keep dashboard reads
bounded. Slice 3 requires “run ordinary `git worktree remove`”.

**Verify** Delay Git past three seconds in a fixture. Check that removal
finishes and that an actual interruption still reports partial state.

### Slice 7: Handle checks that outlast the observation window

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) can spend the
entire observation window hashing files. Repeating the scan on slow storage
can fail every time. The [command guide](../worktree-cleanup.md) says
“Observations expire in five minutes.”

**Outcome** Allow fresh evidence at the point of removal without accepting
stale authority or skipping checks for changed files.

**Verify** Advance a test clock during inspection and output removal. Show
safe progress with refreshed evidence and refusal after an ownership change.

### Slice 8: Reject conflicting ownership records

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) checks the
assignment commit but can miss a conflicting PR or PR head. It also reads
the ownership identity file without a size limit. Slice 3 requires
“reconcile any previous routed owner”.

**Outcome** Stop on contradictory PR evidence or an oversized identity
file before changing the checkout.

**Verify** Keep the commit fixed and vary the PR, its head and the identity
file size. Distinguish absent optional evidence from a direct conflict.

### Slice 9: Check file identity when opening output files

- **Status:** proposed

[PR #283](https://github.com/octadecimal/upshot/pull/283) inspects a path
before opening it. A substituted link could redirect the read and a pipe
could stall it. Decoding link targets can hide differences in invalid UTF-8.
Slice 3 requires “reject substitutions and escapes”.

**Outcome** Verify the opened file before reading, avoid blocking on special
files and compare link targets without losing bytes.

**Verify** Substitute a link or pipe between inspection and open. Try two
different undecodable targets. Preserve the checkout and external files.

### Slice 10: Keep independent remnant searches working

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) can stop searching
all recorded parents after one disappears or a sibling is unreadable.
Slice 2 says “Bound the scan” and “label missing or incomplete evidence.”

**Outcome** Report the affected path and continue independent searches
within the shared time and result limits.

**Verify** Place a valid remnant after a missing parent and an inaccessible
sibling. Check the result, warning and limit with many candidates.

### Slice 11: Preserve trees when identity is unreliable

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) can accept a
zero birth time. A replacement directory that reuses an inode can then
look like the original. Slice 3 requires “stable filesystem identities”.

**Outcome** Require reliable identity for removal. Explain any refusal
while keeping read-only inspection available.

**Verify** Simulate an unavailable birth time and inode reuse. Confirm a
replacement survives and an unchanged tree with reliable identity passes.

### Slice 12: Cover interrupted recovery and explain refusals

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing

Picked for a build by the user on Dec 24, 2026.

[PR #283](https://github.com/octadecimal/upshot/pull/283) lacks regression
coverage for interrupted output-only cleanup and recovery by process
identity. The guide also omits the refusal of tracked symbolic links.
Slice 3 says “Interrupt capture and each removal phase”.

**Outcome** Make these recovery cases repeatable and document when a
checkout needs manual inspection.

**Verify** Stop after the first unlink, then retry. Test matching and
reused process IDs with different start times. Confirm a tracked link and
its target survive refusal.

## Considered and set aside

- A skill-only checklist helps at merge but cannot reliably inventory
  interrupted removals. A scheduled deleter lacks live ownership evidence.
  Leave scheduling optional for a future read-only report after measuring
  residual buildup. Install no timer.
- A host fix could help even outside Upshot. Reproduce the rename and lock
  independently before attributing it. Filing an upstream report or
  changing another repository needs separate authority.

## Risks

- Git and filesystem mutations cannot be one atomic operation. Limit apply
  to exclusive local use with reliable identity checks. If writers cannot
  be excluded or the platform cannot verify a boundary, report and preserve.
- Large manifests cost time and space. Bound scans, stream fingerprints and
  show partial coverage. Measure on a many-file fixture before choosing
  limits. Under-counting recoverable space is safer than losing local data.
