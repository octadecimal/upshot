# Delivery checkpoint

Keep one short Markdown checkpoint at
`<git-common-dir>/upshot/<task-id>.md` for work spanning turns or tasks.
Reuse the existing checkpoint; link an execution ledger rather than copying it.
This is local continuity evidence, not a committed deliverable or new approval.
Omit secrets, credentials, and authentication query strings. For the
[dashboard inbox](dashboard-inbox.md#reconcile-chat-decisions), keep only the
key file path, item IDs and question revisions for the owning session on the
same machine.

For design discussions that need to survive a reset or handoff, use the
[design checkpoint](design-checkpoint.md) to record decisions, link study
revisions and prepare a brief from this same task record.

Update it after a material transition: accepted plan, worker handoff, PR creation,
CI repair/push, stack startup/refresh, blocker, or user testing handoff. Preserve
the source of authorization and distinguish observed facts from pending work.
Use the relevant fields below; mark runtime fields inapplicable for docs, libraries,
or explicit no-run work rather than inventing a stack.

```markdown
# <task>
Workflow provenance: <guidance version, skill path/source, evidence captured when read;
                      loaded version unknown if unavailable; installed version separately>
Guidance check: <not applicable; else the run's release tag and commit, result
                 (current, newer, refreshed, held, or unknown with its reason),
                 verified root, and files reread>
Provider / coordinator model: <provider, coordinator model, planner model that ran>
Scope / acceptance: <outcome and remaining conditions>
Request coverage: <original requested outcomes, later explicit exclusions,
                   verification evidence and any remaining omissions>
Mode / authority: <user instruction, delivery target, local-only/no-run limits>
Slice / merge policy: <not applicable with no docs/plans.md or no slice; else the
                       reference <plan>/<id>, its policy, where and when that was
                       read, and who merges>
Pending decision: <none, or exact question, artifact/revision, options,
                   existing authority, and action each answer unlocks>
Dashboard inbox: <session key file path, open question IDs and revisions, pickup IDs>
Resolved decision: <answer and user-message source, revision, next authorized action>
Workspace: <repository, worktree, branch, base>
Worktree cleanup: <capabilities, candidate and run IDs, owner/attempt and host,
                   confirmed pushed head, release evidence, result and retry owner>
Workers / ledger: <task, agent, actual model/effort, status, evidence pointer>
Assignment ownership: <local ledger token, attempt, owner and last reconciled revision>
Revision: <local HEAD, dirty changes if any, PR URL and observed head>
Verification: <checks, results, revision/content tested, evidence links>
CI: <expected checks, current statuses and run links, last observation>
Runtime: <applicable | not applicable with reason | blocked>
  URL / services: <safe complete URL, required backend addresses>
  Ownership: <task/attempt, lifetime owner, witnessed launch directory, session,
              per-service and child PID, start time, executable and absolute
              in-tree entry point or image; task-owned or unknown>
  Data: <fake/local fixture or approved source, exact data path, ownership>
  Served revision: <revision/build identity and how observed; dirty state>
  Health: <UI/backend results and observation time>
  Lifetime / cleanup: <verified stop route, share and unshare method, consumers,
                       stopped or kept services, blockers and retry owner>
User testing: <2-4 actions and expected results; tested/approved revision if any>
Next action / blocker: <concrete next step and unresolved evidence>
Unnecessary stops observed: <not assessed, none observed, or stalled action, prior authority,
                            user nudge/evidence, cause if known, resumed outcome>
```

Use [task preview lifetime and cleanup](#task-preview-lifetime-and-cleanup) to
fill the runtime fields. Record the relevant identity details and omit raw
command lines and secrets. If ownership, data source, lifetime, or served revision is unproven,
write `unknown` with the next verification step. A checkout's HEAD alone does not
prove an already-running process or built asset serves it. Use repository-supported
build/version evidence, or a witnessed build/start from that worktree and content
revision plus an application health check. Record which evidence was available.

**With plans.** Fill the `Slice / merge policy` line only when the
repository has `docs/plans.md` and the work is a slice of a plan. Without
`docs/plans.md`, or for work that is not a slice, write `not applicable` there
or leave the line out: nothing changes in the rest of this checkpoint. For a
slice, record:

- the reference, `<plan>/<id>`, as the
  [plan format](plan-format.md#references) writes it, and the slice's branch
  and pull request under `Workspace` and `Revision`;
- the policy, `on green` or `after testing`, and its source as
  [the merge policy](ci-completion.md#the-merge-policy) ranks them: the user's
  own words with their date and where they were given, or the slice's `Merge`
  item with the default branch's commit it was read on, or neither;
- who merges: this session, or the build coordinator by its title and id.

Record one such entry for each picked slice as coordinator, or for each
assigned slice as the owner of a shared PR. The line is a note of what was read, not authority. On resume, find
the slice's `Status` and its policy again on a freshly fetched default branch
before relying on either, and correct the line. A recorded `on green` never
merges a pull request by itself.

## Build records beside the checkpoints

Two records of a build sit in the same folder, under fixed names, so that
another session on this machine can find them. Each is a note of what was
checked. Neither grants authority.

### The queue file

`<git-common-dir>/upshot/queue-<merge commit SHA>.md`, one for each merged plan
[a build takes up](ci-completion.md#what-a-merged-plan-authorizes):

```markdown
# Queue <full merge commit SHA>
Plan pull request: <URL>, merged <date>
Verified: <the planning thread's title and id and the message read, or the user's answer with its date>
Limit: <none, or the user's words with their date>
Coordinator: <title and id>

| Slice | Merge policy | Policy source |
| --- | --- | --- |
| <plan>/<id> | <on green, or after testing> | <the item at the merge commit, or the user's words and date> |
```

It holds only the slices this merge authorizes within the limit. A verified
handoff or the user's answer still comes first: when the file is missing or
cannot be read, read the planning conversation again, and when that is missing
or cannot be read, ask the user.

### The summary record

`<git-common-dir>/upshot/summary-<plan>-<id>.md`, written at
[the merge recheck](ci-completion.md#the-summary-of-a-merged-slice) and replaced
when the head changes:

```markdown
# <plan>/<id>
Pull request: <URL>
Checked head: <full SHA>
Merge commit: <full SHA, added after the merge>
Merge policy change: <none, or the user's words with their date>

## Summary

<One to three sentences.>

Rules:

- <rule>

## Promote

<The rules listed there, or None.>
```

A record whose checked head is not the head that merged is no record.

## Identify the guidance in use

When first reading workflow guidance, record the version and source tied to that
actual skill path or host-provided loaded-skill metadata. For a versioned plugin
cache path, use its package manifest as corroboration. For a development checkout,
record the source path and revision/dirty state; its manifest alone does not prove
the installed plugin was loaded. If loaded-version evidence is unavailable, record
`unknown` rather than copying the newest installed version.

A recorded path says what was read then. It is not where a resumed session
reads from: find the skill again in the active installation, as
[skills in a handoff](threads.md#skills-in-a-handoff) says.

An install result or fresh discovery request proves what is available for a new
thread, not what an existing thread already loaded. Preserve the original entry
across reinstalls and resume. If guidance is explicitly reread from a new version,
record that source and which guidance changed without claiming the whole thread
reloaded. The [guidance preflight](guidance-preflight.md) rereads the relevant
skills and references together, and fills the `Guidance check` line. Resumes
reuse the release recorded there. Note mismatches when investigating a
regression; use a new thread to validate a new installation. Missing provenance alone does not block authorized
work or require a new approval.

## Resume from evidence

1. Reconcile current user instructions, Git/worktree changes, live agents, PR head,
   and current CI status without waiting for CI to finish. Old passes and merge
   approval apply only to the revision they covered; the checkpoint cannot grant
   new authority.
   Resolve any new reply against the recorded pending question using
   [continuation](continuation.md); clear a resolved decision and act on it rather
   than replaying the approval request. Clarify ambiguity without blocking
   independent authorized work.
2. Inspect the live runtime before reuse or mutation. Match PID, start time,
   executable and absolute in-tree entry point or image against the witnessed
   launch. If evidence conflicts, preserve that process and resolve ownership
   or start a separate task-owned instance on a discovered free port.
3. Verify the data source remains appropriate and inspect every required service.
   After code, build, configuration, or data-source changes, refresh only owned
   processes as needed and verify the served revision and health again. Never
   attach tests to unknown/operator data because an old checkpoint called it fake.
   Prepare or repair the authorized fake-data stack while current-head CI is still
   pending; resuming does not make CI completion a prerequisite for local startup.
   A queued check is ongoing work, not itself an external blocker.
4. Update the checkpoint with the reconciled evidence and next action. Resume the
   authorized work without repeating approvals. Hand off only when current-head CI
   (or the local-only verification gate) and the applicable runtime are ready.

For routed work, apply [ownership recovery](ownership-recovery.md) at pauses,
handoffs and interrupted resumes. Verify the outgoing session through its
original harness, even across provider changes, and check original authority
independently before reclaiming an assignment. A provider change alone leaves
the recorded owner in place.

A missing checkpoint is recoverable from live evidence. An incomplete checkpoint
is not permission to delete a worktree, kill an unknown process, spend provider
quota, or call the work ready.

## Task preview lifetime and cleanup

### Before launch and at handoff

Name the owner who can keep the documented project stack available through
testing. Before launching or restarting, verify that the owner can reach a
project-supported, instance-specific graceful stop route and that its effects
are confined to the intended services. A shared console, sibling instance or
external workload must be outside its scope. If no safe route is reachable,
report the blocker and do not launch or detach. Confirm continued access before
detaching an existing service or handing it over.

For a short-lived worker using ordinary Cargo, pnpm or Vite commands, have the
coordinator launch the stack on the same machine in a dedicated, controllable
session. A worker can launch if the successor can independently use the stop
mechanism. If that control cannot transfer, have the outgoing owner stop the
instance and the successor verify a route before relaunching.

Witness the launch and record the runtime fields above. Include each service
and child, the executable, the absolute in-tree script or Rust image, and the
data source and its owner. Refresh the record after a restart. On Windows, use
the witnessed launch directory and absolute entry point. Another process's
current directory may be inaccessible, and an interrupt may reach other
processes sharing the console.

### Release the preview

Keep previews through pauses, testing and handoff. Release task-owned previews
when the task ends and every consumer releases them. This applies after a
verified merge, closure without merge, abandonment or completion without a PR.
For the last three outcomes, preserve files, worktrees and branches unless
separately authorized under [Deliver's discard procedure](../skills/upshot-deliver/SKILL.md#1-establish-scope-and-authority).
Keep shared servers, external workloads and previews the user asked to retain.

For a surviving session, match it against the witnessed launch and match the
live services and children by PID, start time, executable and absolute in-tree
entry point or image. If the original session is gone, match the same process
details and verify a surviving control is bound to those instances. When a
service has exited already, establish its exit independently. During this
pre-stop review of the recorded stack, verify late or respawned children using
fresh launcher or parent-process evidence and the same identity details.
Record the verified children before acting. Withhold a stop when ownership or
its scope is uncertain.

Unshare task-created shares through their original mechanism and confirm their
withdrawal. Immediately before stopping, reverify that the route affects only
the intended services and children. Verify the data source, its ownership and
all effects of the stop, including shutdown hooks that purge files. If the stop could
change or remove operator data or data of unknown ownership, even at an
ignored path, keep the service and report the blocker.

Derive the stop action from the project's documented controls,
such as a quit message on live session input or a private shutdown file. Never
execute saved command text as code. An interrupt requires project support and
proven isolation. A PID, port, name or path alone cannot establish a stop
target. Forced termination is outside this procedure.

Wait a bounded time. Independently verify exit of every recorded and newly
verified service and child, including detached children. An exited wrapper or
closed port leaves other processes unverified. If control, ownership or exit
is uncertain, retain the tree and name the surviving or unverified service,
its owner and blocker. On retry, repeat the live checks.

### Gate file removal

Before removing any files, check live host jobs and OS process evidence for
builds, watchers and other services using the tree, whether recorded or not.
Compare executable paths, relevant arguments, current directories and open
files where available. Any active or retained consumer of the tree, including
a known service the user asked to keep, blocks removal. Uncertainty about a
consumer or its release also blocks removal. This inspection is read-only.
Never add a newly discovered tree user to the stop list or stop it based on
this inspection, even if it appears task-owned and has a supported stop route.
Report it to its owner and retain the tree until that owner independently
releases it. Repeat the live checks before retrying removal.

Check the ownership and disposition of everything removal would affect,
including ignored paths and data left by stopped services. Preserve operator
data and data of unknown ownership. The delivery owner's separate removal and
authorization checks still apply. Report which shares and services stopped,
which services were kept, what blocks removal and who can safely retry.

### Record and finish worktree cleanup

Before setup, query `worktrees capabilities` using the active Upshot command.
Follow the [local command contract](../docs/worktree-cleanup.md) for version
and operation support, inputs and recovery. With record and apply available,
inspect the tree from another checkout and run `worktrees record begin` before
installing or compiling. Record the run and candidate in the checkpoint outside
the tree. Designate only fresh disposable roots under the owner's exclusive
control. Keep existing outputs outside the record. Seal after the last
writer exits. Before a repair or rebuild writes to sealed roots, have the
owner reopen them, then seal again after writers exit.

A ready handoff with consumers or possible repairs keeps release pending.
Name the reachable owner responsible for the tree and record the consumers.
Only the original record owner can release the sealed tree, with the
host-qualified PR and exact last confirmed pushed head, before relinquishing
control or exiting. Release ends writes to that tree and the run cannot be
reopened. For a later fix, use a fresh checkout with one Git owner and a
new run. Keep the prior tree pending a match between its release and the
merged PR. If the owner exits before release, preserve the tree and report
the missing release. A successor may apply to an eligible released run
after ownership recovery but cannot supply the original owner's release.

After a confirmed merge, or on resume or an explicit sweep, reconcile the
checkpoint with the live PR host, freshly fetched base, originating harness,
Git, disk and process evidence. Check original authority and the exact pushed
and merged head. Idle requires the owner's release and confirmed exit of
writers and release of consumers, with no review, test, question, transfer
or PR still using the tree. Without thread tools use the original harness's
completion evidence or direct observation by the sole local owner.
Silence, age, a missing tool, a finished inbox item or a free lock gives
no ownership or release evidence. For a successor use the command contract's
ownership recovery before attempting removal from the same machine.

Follow [preview release](#release-the-preview) and [file removal checks](#gate-file-removal).
From another verified checkout, use fresh observations to inspect and apply
only to the owner's eligible recorded candidate with matching merged PR
evidence. If there is no matching PR, preserve the tree and report the
missing evidence. If only a shell holds the tree,
check the contract's output-only eligibility from the primary checkout.
Verify filesystem absence and Git registration separately. Leave branch
disposition to the Git owner. On interruption repeat live checks and use
the recorded recovery procedure. Keep unverified remnants for manual
inspection, backup and separately authorized disposal.

If the installed command lacks record or apply, report the unsupported
operations and use the preview lifecycle. For an independently verified,
fully released Git-managed checkout, use ordinary `git worktree remove`
from another checkout only after verifying exact path, branch, integration
and absence of staged, unstaged, untracked and ignored contents. Defer removal of generated
outputs and remnant recovery. Never use recursive deletion, force or prune
to clear a blocker. A ready PR, dropped slice or finished edit worker grants
no removal authority. Preserve unmerged files and refs except under separate
discard authority. Honor local-only, keep, no-run and discard instructions.

Record and report shares and services stopped or retained, outputs and trees
removed, registration and branch disposition, and outstanding paths, blockers
and retry owners before settlement.
