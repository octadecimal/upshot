# Worktree cleanup

**Status:** proposed

Proposed on Dec 19, 2026 after a Windows cleanup exposed how much disk space
finished work can retain. No slice is authorized.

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/266 (a0ada960286b7b1a97020dd8e559638f3a9081b0) on 2026-12-19.

**Outcome** A delivery owner can stop a proven task stack or name the
specific reason to keep the tree (Decision 1).

**Changes for members** Testing previews stay available through testing and
handoff. At completion the report distinguishes stopped services, kept
services and blocked cleanup.

Add one shared cleanup reference linked by Worktrees, Deliver and the
[delivery checkpoint](../../references/delivery-checkpoint.md). This slice
uses the human-readable checkpoint only. Slice 3 owns machine records.

- Before launch select a lifetime owner and verify an instance-specific
  stop route. For ordinary `cargo run`, `pnpm dev` or Vite, a short-lived
  worker has its coordinator start the documented stack in a dedicated,
  controllable session on the same machine. The coordinator keeps control
  through testing. A worker can launch when its successor can independently
  operate the project's stop mechanism. Confirm access before handoff or
  have the outgoing owner stop and the successor relaunch. Never detach a
  preview that nobody can stop.
- Record the witnessed launch directory, service owner, task and attempt,
  session, PID, start time, executable, absolute in-tree script or Rust
  image, children, data and stop method. Refresh on restart. Compare live
  identities with this record before stopping. On Windows use observed
  launch context and the absolute entry point. Do not assume access to
  another process's working directory or an isolated Ctrl-C. Preserve
  shared servers, external workloads, operator data and requested previews.
  Keep secrets and raw command lines out of the record.
- Release a task-owned preview once the task has ended and all consumers
  have released it. This can happen after merge, on closure without merge,
  on abandonment or at completion without a PR. In the last three cases
  keep all files, worktrees and branches unless the separate discard
  procedure applies. A pause or handoff keeps the preview available.
  Unshare any task-created preview through its original mechanism. Use the
  project's graceful stop, such as a documented quit message on the live
  session's input or an instance-specific shutdown file. Verify every
  affected child. An interrupt requires proven isolation and support.
  Wait a bounded time and verify exit of all recorded services and children.
  A wrapper exit or closed port is insufficient. Never target a PID, port,
  name or path alone. Never run a saved command as code.
- Before removing files, the caller also checks live host jobs and OS
  process information for unrecorded builds, watchers and services using
  the tree. Match executable, arguments, working directory and open files
  where available. An unknown user of the tree blocks removal. Never
  extend the stop list from this inspection.
- After a crash, use a surviving session or the recorded project stop
  mechanism after fresh identity checks. If every service already exited,
  verify that independently. If control was lost, identify the remaining
  service for its owner to stop, retain the tree and recheck on retry.
  Report a missing safe stop route before launch. No forced kills.

**Verify** Extend [behavior scenarios](../../tests/scenarios.md) for a Rust
child and Node server, a detached child, PID reuse, an unrelated listener,
a lost handle, a held test, an unrecorded watcher and a failed stop.
On real Windows and Ubuntu, start a disposable service through the
coordinator, end its worker and send the service's supported quit message.
Repeat after losing the session using a fixture that watches its private
shutdown file. Verify an unrelated session survives, an unsupported stop
leaves a blocker and removal waits for exit.
Repeat for a closed PR and an abandoned task without a PR. Verify the
services stop and every file and branch remains.

### Slice 2: Inventory a repository without changing it

- **Status:** proposed
- **Depends on:** dashboard-4/20

**Outcome** A member can find registered worktrees and possible remnants
from one repository, including old runs without records (Decision 1).

**Changes for members** `upshot worktrees sweep` defaults to a dry run.
Show a local candidate ID, path, Git state, output directories, estimated
logical bytes, missing evidence and next action. Label incomplete estimates.

Own the `worktrees` dispatch in `app/cli/index.ts`, its command module and
the inventory service in `app/server/`. The real CLI needs the migrated
worktree parser and offline Git runner from dashboard-4/20 to verify
repository identity without maintaining a second implementation.

- Use strict TypeScript, Zod for outside inputs and public module entries.
  Route fixed, bounded Git calls through `app/server/programs/`. Validate
  complete NUL-delimited porcelain output. The dashboard's 32-row display
  limit, shortened identifiers and dirty flag are unsuitable for removal.
- Inspect registered roots and direct children of exact, repository-specific
  worktree parents supplied explicitly for inspection. Use fixture roots
  in tests. No checkpoint or cleanup record is needed. Expose a read-only
  `worktrees capabilities` query advertising only the supported operations.
  List plausible `*.removing-*` siblings as unverified. Never crawl a home
  directory, another repository or a network share. Bound traversal by
  entries and time. Use metadata only, skip links, junctions and mount
  crossings, and report inaccessible or truncated results. Account for
  hard links when possible.
- Keep the default offline and read-only, including Git optional writes,
  hooks, filters and lazy fetching. No ledger creation, process operations,
  age-based verdicts or raw paths in published observations.

**Verify** Compare before and after snapshots in disposable repositories
with more than 32 trees, whitespace in paths, a locked tree, a prunable
entry, an unrelated sibling and an orphan containing both artifact types.
Test malformed output, partial reads, linked stores and bounded scans.
Assert no writes, external requests or changes to dashboard behavior.

### Slice 3: Remove one verified tree and recover interruptions

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** The sweep can retry one known removal without trusting stale
state or deleting someone else's files (Decision 1).

**Changes for members** `upshot worktrees sweep --apply <id>` targets one
inspected candidate. A blocked or incomplete attempt reports what remains
and returns a nonzero result. There is no bulk or force mode.

Extend Slice 2's inventory, capabilities and CLI. Check caller observations
with fixtures independently of the skills.

**Record outputs.** Own a versioned local journal and its sole schema
under `<git-common-dir>/upshot/`, outside the tree. Add `worktrees record`
to register a fresh run before setup, seal outputs after production and
record release before handoff to a host that might remove the tree.

- Bind repository, task, attempt, owner, branch, full head, canonical parent,
  tree and output paths to stable filesystem identities. Use only new,
  explicitly disposable roots under exclusive task control. Protect
  pre-existing contents, operator files and shared caches. Names such as
  `target` and `node_modules` prove nothing. Only this slice adds recorded
  parents to the inventory.
- Stream a manifest of relative paths, types, identities, metadata, link
  targets and content digests after writers finish. Publish it atomically.
  A controlled rebuild requires checking the preceding seal, reopening
  only its owned roots and sealing again. Unexpected writes, an incomplete
  capture or a crash before sealing leave those outputs protected.
- Apply runs a complete scan of one candidate even if the dry run hit its
  display budget. Stream comparisons with bounded memory and progress,
  hash each distinct file once per pass and share the digest for hard links.
  Verify all contents before deleting any. Under exclusive use, recheck
  identities and metadata just before unlinking instead of hashing the
  entire tree again. Stop on drift, interrupted scans or unreliable identity.

**Verify authority.** Require fresh caller observations on standard input
bound to this candidate, run, revision and action. The owner checks original
authority, idle state, process release and the merged PR on its actual host.
The helper checks the schema and corresponding local facts.

- Match the last confirmed pushed head and merged PR head exactly to local
  HEAD and branch tip. Verify the merge commit on the freshly fetched
  base. This works for a squash merge after upstream branch deletion.
  Ahead-of-base counts cannot diagnose unpushed work here. Any extra local
  commit or uncertain push history blocks apply.
- Serialize cooperating writers with a stable lock outside the tree using
  the SQLite lock pattern in `app/server/lock/index.ts`. A crash releases
  the OS lock. Under that lock reread the journal and reconcile any previous
  routed owner through [ownership recovery](../../references/ownership-recovery.md).
  Without a routed assignment require observed session exit or verified
  termination of the original PID and start-time pair, plus exit of its
  children including Git. Record the successor and a new attempt atomically.
  A free lock, timeout or missing session alone cannot transfer ownership.
- Run the helper from another verified checkout. Reject primary, detached,
  locked, nested or reused trees, unresolved Git operations, submodules,
  hidden index changes and any staged, unstaged, untracked or ignored
  contents outside sealed outputs. Require release of everything targeted.
  If a shell still occupies the checkout after merge, a separate coordinator
  session in the primary checkout may request `--outputs-only`. Require
  the same owner's direct control of those roots since creation, the lock,
  completed jobs and fresh process checks. Leave registration and branch
  intact. If a host still controls the tree or writers are unclear, defer.

**Remove and reconcile.** Atomically record intent before mutation.
Recheck ownership and containment, reject substitutions and escapes, and
unlink verified package links only as leaves. Never follow them or change
shared file permissions. Delete sealed outputs, then for a fully released
Git-managed tree recheck and run ordinary `git worktree remove`. Branch
deletion stays with the delivery owner. Verify disk and registration
separately and preserve the journal on failure.

- If a lock or crash interrupted output removal, retry only an unchanged
  subset of the approved manifest under the recorded intent. A surviving
  valid checkout must pass all Git checks again. Partial tracked deletion,
  a missing `.git` with stale registration or conflicting metadata stops
  automatic recovery. Report the exact paths, remaining contents and Git
  entry for owner review. Never force removal or prune the repository.
- For an unregistered remnant at the original path or a renamed sibling,
  work from the surviving checkout. Require the local removal intent or
  completed release record, same parent and directory identities, no
  registration or reuse at either path, no embedded repository and only
  unchanged disposable entries. Check the recorded pushed head against
  the merged PR and any surviving branch, verify merge ancestry and repeat
  idle and process checks at both paths. Record recovery intent before
  deleting those entries and empty directories. This also covers a host
  rename before apply without any host rename API. Missing proof stops
  removal. Retire detailed manifests once absence is confirmed and keep
  a completion record for idempotent retries.

**Verify** On Windows and Ubuntu remove a clean squash-merged fixture with
a deleted upstream. Measure bytes, time, memory and hashing passes on a
many-file pnpm layout and a disposable 11.5 GB local fixture. Interrupt
capture and each removal phase, test a real Windows open handle and crash
an unrouted claimant. Race two successors. Use an actual directory rename
and removal of the fixture's Git pointer, with and without a sealed release
record. Check original-path failures, output-only removal, repeated recovery,
a new ignored file, extra commit, swapped directory, forged record,
junction escape and a newer run at the same path. Verify unrelated
processes, branches, stores and operator data survive.

### Slice 4: Carry cleanup through merge, Finish and settlement

- **Status:** proposed
- **Depends on:** Slice 1, Slice 3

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/266 (a0ada960286b7b1a97020dd8e559638f3a9081b0) on 2026-12-19.

**Outcome** Projects can reduce duplicate compilation and disk usage
without coupling simultaneous previews (Decision 1).

**Changes for members** A guide under `docs/`, linked from the worktree
setup guidance, explains opt-in choices. Preserve existing project settings.

Compare the options using [Cargo's build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html)
and [configuration](https://doc.rust-lang.org/cargo/reference/config.html).

- Prefer one reusable in-tree preview path per worktree, such as
  `target/preview`, when the project supports it. Stop the previous instance
  before rebuilding there. Isolate concurrent runs in separate recorded
  paths and retire each when released. Never adopt a pre-existing directory
  as disposable just because a new run reused it.
- A project can use `CARGO_TARGET_DIR` or `--target-dir` outside the
  checkout. A single shared directory risks lock contention and overwriting a concurrent run's
  executable. Prefer a bounded set of project-owned directories with one
  active run per slot and a separate retention policy. Upshot leaves
  external outputs and processes alone. Keep preview executables in-tree
  by using a separate preview target or the project's supported staging
  step. If the project requires an external service, verify its independent
  lifecycle owner and stop procedure before launch or report the blocker.
- [Cargo stabilized](https://doc.rust-lang.org/cargo/CHANGELOG.html#cargo-191-2025-10-30)
  `build.build-dir` for intermediates. In a Windows probe with Cargo 1.97.1, `deps`,
  `incremental` and `build` moved while the executable remained under
  `target-dir`. This alone cannot release an image lock. A project already
  using `sccache` can reuse compiler results with isolated outputs. It still
  needs to stop previews and manage final artifacts.

**Verify** Walk the guide against a disposable offline Rust project with
default, split and external paths. Run two independent builds and identify
each executable and cache owner. Confirm the guide needs no project edit,
new Upshot dependency or shared-cache deletion.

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
