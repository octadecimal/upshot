# Worktree cleanup

**Status:** complete
**Area:** Plan workflow
**Follows:** [Automated plan and build workflow](automated-plan-build.md)

Proposed on Dec 19, 2026 after a Windows cleanup exposed how much disk space
finished work can retain. The original five slices merged by Dec 20, 2026.
Slices 6–12 come from the review of Slice 3. All of them merged by
Dec 25, 2026.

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

- **Status:** merged in #431
- **Merge:** after testing

Removing a checkout has its own limit of one hour, so Git can finish a large checkout on a slow disk. Just before Git starts, the command records every tracked entry that it verified. When Git fails or is killed, or the command ends first, a repeat with fresh observations removes what is left and has Git remove the registration.

Rules:

- Only `git worktree remove` has the one-hour deadline, which is for a Git that hangs.
- Dashboard reads of Git and a plain sweep keep three seconds. Only commands that record or remove set `isCommand`, which allows a minute.
- After a stopped Git removal, remove only entries that match the signed record of that run by identity, size, times and mode. Read each file just before its unlink: it must hold the committed content, as it is or with CRLF for LF. Anything else stops the repeat.
- The record may exist only if Git began. No check may come between it and Git's start, and it is deleted when Git could not start.
- A missing Git file or tracked file is accepted only with that record and the recorded intent. The registration must still have the recorded identity, branch, head and index.
- Without an intact record everything is verified as before the first try, so a checkout that is not whole is refused.
- Never force a removal or prune registrations.

### Slice 7: Handle checks that outlast the observation window

- **Status:** merged in #427
- **Merge:** after testing

Cleanup stops when its observations expire, saves signed checks of the files it read, and finishes over later calls with fresh observations.

Rules:

- Never unlink on expired observations. Check their age, by the wall clock and by elapsed time, before each unlink, before the checkout is removed, and before the journal takes an intent or an owner.
- Saved file checks hold no authority and decide no deletion. Every call repeats all other checks, and reads each file itself before it unlinks it.
- Completing a run, or repeating a completed one, deletes its manifest and saved file checks.
- Keep the journal format and the command's input readable by older installed versions.

### Slice 8: Reject conflicting ownership records

- **Status:** merged in #427
- **Merge:** after testing

Release, apply and output-only cleanup of a routed run compare the pull request and head in the assignment ledger with the evidence. The ownership identity file is opened once and read only at the size of one UUID. Checking an owner creates no ledger.

Rules:

- A recorded pull request with another ID or head is a conflict and stops the command. A record without one is no conflict.
- Check the size of an ownership file on the open file, and bound the read.

### Slice 9: Check file identity when opening output files

- **Status:** merged in #437
- **Merge:** after testing

Cleanup reads and deletes only what it inspected. It compares each open file with the inspected path, and checks a folder again before it lists it, reads in it or deletes from it. It refuses a Windows junction to a volume or device name, does not wait for a pipe, and compares link targets that are not UTF-8 by their bytes.

Rules:

- Open a file of a checkout or of Git only through `openInspected()`, and read outputs and tracked files through `contents()`.
- Never trust `isDirectory()` alone on Windows. Refuse a folder whose resolved path is not its own path before looking beneath it.
- Call `inPlace()` right after opening a folder and right before each unlink or rmdir in it. Put nothing between that check and the deletion.
- Record a link target that does not decode without loss, or that holds U+FFFD, by its bytes. Keep other targets as they were, so that older manifests stay valid.

### Slice 10: Keep independent remnant searches working

- **Status:** merged in #427
- **Merge:** after testing

A sweep names each parent, sibling or record that it cannot inspect and goes on with the others. It also names a recorded checkout that has its Git file but no registration, and a mount that can hide one.

Rules:

- One failed path never hides another. One time, entry and result limit covers all searches and ends them.
- `record begin` still refuses when any run record is unreadable.

### Slice 11: Preserve trees when identity is unreliable

- **Status:** merged in #427
- **Merge:** after testing

Every step that leads to a removal needs an inode and a creation time for each directory and output. `record begin` checks them before it creates anything. A sweep needs only the inode.

Rules:

- A creation time of zero or less is no identity, also when an older record holds the same value.
- Reading stays available where removal is refused.

### Slice 12: Cover interrupted recovery and explain refusals

- **Status:** merged in #427
- **Merge:** after testing

Tests cover an output-only cleanup that stopped after its first unlink, recovery by process ID and start time, and a tracked symbolic link. A checkout that was renamed after its removal stopped is no longer reported as removed: the command names its new path and ID, also when it was renamed a second time or back to its original path. The guide explains the refusals.

Rules:

- A process is the same one only when its ID and start time both match.
- A checkout with a tracked symbolic link needs manual inspection.
- A missing checkout counts as removed only when its recorded identity is not elsewhere in the folder that held it. If that folder cannot be read completely, holds a mount or a folder on another device, or holds two matches, refuse.
- Verify the recorded parent folder before looking at a renamed path in it.
- Recovery accepts a newer path only when nothing is left at the last recorded one and the newer one has the recorded identity.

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
