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

Slices 1, 2 and 5 can start together. Slice 3 extends the inventory from
Slice 2. Slice 4 connects the teardown and removal paths and owns the
end-to-end trials. Each slice owns its tests and any corresponding
[privacy disclosure](../../PRIVACY.md) and date change. Build coordinates
shared-file merges. Keep helpers within the existing standard-library and
process rules, cover each in `tests/out_of_box.py` and run the
[contributor checks](../contributing.md#validate). No new daemon, provider
integration, dashboard action or command allowlist exception is proposed.

## Slices

### Slice 1: Release task previews before removal

- **Status:** proposed

**Outcome** A delivery owner can stop a proven task stack or name the
specific reason to keep the tree (Decision 1).

**Changes for members** Testing previews stay available through testing and
handoff. At completion the report distinguishes stopped services, kept
services and blocked cleanup.

Add one shared cleanup reference linked by Worktrees, Deliver and the
[delivery checkpoint](../../references/delivery-checkpoint.md).

- Before setup, record who created the linked tree, its canonical root,
  common Git directory, branch, task and attempt. At startup record each
  service, its launcher session, PID and start time, executable, task-local
  script or image, working directory, output roots, data ownership and
  supported stop operation. Refresh on restart and pass the record through
  handoffs. Keep secrets and raw command lines out.
- On Windows and POSIX prefer the original live terminal or job handle.
  Match its launch record to the current service identities and the exact
  tree. A system Node executable needs the in-tree entry point and working
  directory. A Rust executable needs its actual in-tree build path. Check
  every child before stopping a group. Preserve shared servers, external
  workloads, operator data and any preview the user asked to keep.
- Release a task-owned preview once the task has ended and all consumers
  have released it. This can happen after merge, on closure without merge,
  on abandonment or at completion without a PR. In the last three cases
  keep all files, worktrees and branches unless the separate discard
  procedure applies. A pause or handoff keeps the preview available.
  Unshare any task-created preview through its original mechanism. Request
  graceful shutdown through the verified dedicated session (for example, send an
  interrupt to its foreground job) or a documented instance-specific stop.
  Wait a bounded time and verify exit of all recorded services and children.
  A wrapper exit or closed port is insufficient. Never target a PID, port,
  name or path alone. Never run a saved command as code.
- Before removing files, the caller also checks live host jobs and OS
  process information for unrecorded builds, watchers and services using
  the tree. Match executable, arguments, working directory and open files
  where available. An unknown user of the tree blocks removal. Never
  extend the stop list from this inspection.
- If the handle was lost, reconnect through the original launcher and
  recheck identity. If proof, stop support or exit confirmation is missing,
  preserve the tree, record the blocker and say how to retry. No process
  sweep, forced kill or assumption that a clean Git status makes removal safe.

**Verify** Extend [behavior scenarios](../../tests/scenarios.md) for a Rust
child and Node server, a detached child, PID reuse, an unrelated listener,
a lost handle, a held test, an unrecorded watcher and a failed stop.
Exercise a dedicated test session on both platforms with an unrelated
session left running. Verify
only the dedicated services exit and no removal starts before confirmation.
Repeat for a closed PR and an abandoned task without a PR. Verify the
services stop and every file and branch remains.

### Slice 2: Inventory a repository without changing it

- **Status:** proposed

**Outcome** A member can find registered worktrees and possible remnants
from one repository, including old runs without records (Decision 1).

**Changes for members** `upshot worktrees sweep` defaults to a dry run.
Show a local candidate ID, path, Git state, output directories, estimated
logical bytes, missing evidence and next action. Label incomplete estimates.

Own the command dispatch in `tools/upshot.mjs` and the inventory under
`tools/worktrees/`.

- Use the active plugin from a verified local checkout. Reuse the offline
  Git safeguards in `tools/dashboard/plan-source.mjs` and the porcelain
  parser in `tools/dashboard/worktrees.mjs`. Validate complete NUL-delimited
  input before trusting it. The dashboard's 32-row display limit, shortened
  identifiers and dirty flag are unsuitable for removal.
- Inspect registered roots and direct children of exact, repository-specific
  worktree parents recorded at setup or supplied explicitly for inspection.
  List plausible `*.removing-*` siblings as unverified. Never crawl a home
  directory, another repository or a network share. Bound traversal by
  entries and time, skip links, junctions and mount crossings, and report
  inaccessible or truncated results. Account for hard links when possible.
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

Extend Slice 2's candidate identities, traversal and CLI. Use fixture
observations to test the caller contract independently of the skills.

- Add a local recording operation for the owner to use before setup and
  after producing outputs. Store versioned records under
  `<git-common-dir>/upshot/`, outside the tree, with a fresh run ID,
  repository, task, owner, branch, revision, canonical paths and filesystem
  identities. Refresh the final head and output manifest before handing
  the tree back to any host that could rename it.
  Grant disposable status only to newly created, exclusively task-owned
  output roots declared for this purpose. Capture their entries and
  fingerprints after production. Reject pre-existing contents, changes
  since capture, operator files, shared caches and uncertain provenance.
  A name such as `target` or `node_modules` never grants this status.
- Require fresh caller evidence on standard input for that ID, attempt,
  revision and action. The caller checks original authority, host ownership,
  idle state, service release, PR identity, exact merged head and merge
  commit on the freshly fetched base. The helper validates the fields,
  rechecks local identities, the live tree's exact branch tip and merge
  commit ancestry, and rejects discrepancies. This supports squash merges. A missing remote
  branch alone proves nothing. Keep abandoned or unmerged work under
  Deliver's separate discard procedure.
- Serialize cooperating callers with a per-tree exclusive claim outside
  the tree. Reconcile any routed assignment through
  [ownership recovery](../../references/ownership-recovery.md). Never steal
  a claim on timeout. Run from outside the candidate. Protect primary,
  detached, locked, nested and reused trees. Reject
  incomplete scans, unresolved operations, submodules, hidden index changes,
  staged, unstaged, untracked or ignored contents beyond the verified
  outputs, and unpushed commits.
- Before mutation persist the exact removal intent atomically, including
  directory identity and verified manifest. Recheck ownership, contents
  and containment immediately before each destructive step. Reject path
  escapes and substitutions. Unlink verified package links as leaves only
  where safe. Never follow them or change a shared file's permissions.
  For a current or host-reserved checkout, defer tree removal. Allow an
  explicit `--outputs-only` action after merge if the host grants exclusive
  access to those exact outputs, the checkout is retained only for placement
  and all other checks pass. Leave registration and branch intact and report
  the pending tree separately. For a fully released tree, remove approved
  outputs, check again, then use ordinary `git worktree remove` for a
  Git-managed tree. Defer host-managed removal
  to its verified owner under equivalent guards. Leave branch deletion to
  the existing delivery owner. Never force, globally prune or recursively
  erase an arbitrary path.
- Verify registration and disk separately. Preserve pending intent on a
  lock, crash or partial result. Reconcile a stopped claimant before retry.
  For a renamed remnant missing `.git`, operate from the surviving checkout.
  Bind fresh host confirmation of the completed rename and release to the
  external record's run, old path, new path, same parent and stable directory
  identity. A host rename before apply requires the pre-handoff record and
  the host's own removal evidence in place of helper intent. Check the
  recorded final head against the merged PR and any surviving branch,
  and verify the merge commit on the fetched base in the common repository.
  Require no registration at either path, no replacement or embedded
  checkout, fresh process checks at both paths and only an unchanged
  subset of the disposable manifest. Record recovery intent, remove those
  entries and empty directories only. Missing proof leaves a report.
  A missing tree with a stale registration needs Git repair.
  Confirmed absence of both is success on
  repeat. Retire detailed manifests after success.

**Verify** On Windows and Ubuntu remove a clean merged fixture with owned
Rust and dependency outputs. Interrupt each removal phase, including a
rename that loses `.git`, retry and check idempotence. Repeat with a host
rename before apply, with and without a verified handoff. Exercise output
removal from a retained checkout and a host refusal. Simulate a lock and
test a real Windows open handle. Reject concurrent claims, changed HEAD,
new ignored data, an extra commit, a swapped parent, a junction escape,
a forged or missing record and a newer run at the same path. Assert the
primary checkout, foreign files, stores and unrelated branches survive.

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

- Record creation before dependency installation or compilation. Carry
  the ID through startup, refresh, handoff and resume. After confirmed
  merge run teardown, inspect, then apply only to this owner's tree.
  Respect local-only, keep, no-run and discard instructions. If the host
  retains the tree, check for output-only eligibility and leave a pending
  record for an outside owner.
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
Repeat without thread tools and with conflicting ownership evidence.

### Slice 5: Document Rust output choices

- **Status:** proposed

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
  checkout. A single shared
  directory risks lock contention and overwriting a concurrent run's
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
