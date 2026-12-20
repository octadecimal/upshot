# Worktree cleanup

**Status:** active

Proposed on Dec 19, 2026 after a Windows cleanup exposed how much disk space
finished work can retain. Slices 1 and 5 have merged. Slices 2–4 wait for
the dashboard Git library migration in [dashboard-4/20](dashboard-4.md#slice-20-dashboard-library-in-typescript).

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

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1, Slice 3

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/266 (a0ada960286b7b1a97020dd8e559638f3a9081b0) on 2026-12-19.

**Outcome** Each tree has one accountable owner through delivery or a
recoverable explanation of why it remains (Decision 1).

**Changes for members** Standalone and Build reports name what stopped,
what was removed, what remains and who can retry it. Settling retains its
existing inbox meaning.

Wire the shared procedure from Slice 1 to the real record and apply commands
from Slice 3. Own the integration in Worktrees, Deliver, Plan, Build's slice
prompt, monitoring and Finish references, and
[threads](../../references/threads.md#settling).

- Query the active plugin's `worktrees capabilities` before setup. With
  an older installation use Slice 1 and report unsupported operations.
  Never substitute a recursive delete. Register before installing or
  compiling, then carry the run ID in the checkpoint. Seal after the last
  writer exits and record the verified pushed head and release before
  relinquishing control. After confirmed merge run teardown, inspect and
  apply only to this owner's tree. If the shell retains it, check for
  output-only eligibility. Report any outstanding cleanup. Respect
  local-only, keep, no-run and discard instructions.
- An escalated slice thread handles its tree and tells the coordinator.
  A live delegated owner receives the same responsibility. For an ended
  subagent, verify terminal status and transfer cleanup to the coordinator
  on the same machine under the ownership rules. Sequential slices use the
  same procedure. A ready PR, dropped slice or ended edit worker conveys no
  removal authority. Each branch retains one Git owner.
- At Finish reconcile every slice record and the coordinator's own tree
  even when there is no Finish PR. Preserve trees still needed for reviews,
  follow-ups, notifications or a build handoff. Apply the same release
  check before Plan settles. Closing a PR unmerged preserves its work.
  Report any deferral before settling as the last action. Never settle
  early to make cleanup eligible.
- On resume or an explicit sweep, idle means the owner released this tree,
  all writers and consumers are confirmed done and there is no pending
  review, test, question, transfer or PR using it. Without T3, use the
  originating harness's actual completion evidence or direct observation
  by the sole local owner. Missing tools, silence, age and settled state
  cannot substitute. Keep unverified legacy remnants for manual inspection,
  backup and separately authorized disposal.

**Verify** Run end-to-end trials in disposable checkouts with stubbed PR
and thread hosts. Cover standalone squash merge, a held interactive test,
an ended delegated worker, sequential fallback, Plan handoff, Finish with
and without a PR, and a crash between merge and cleanup. Check the actual
service, registration, disk, checkpoint and final report after replay.
Repeat without thread tools, with conflicting ownership evidence and with
an old installed command lacking record or apply support.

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
