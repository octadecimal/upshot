# Delivery checkpoint

Keep one short Markdown checkpoint at
`<git-common-dir>/upshot/<task-id>.md` for work spanning turns or tasks.
Reuse the existing checkpoint; link an execution ledger rather than copying it.
This is local continuity evidence, not a committed deliverable or new approval.
Omit secrets, credentials, and authentication query strings.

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
Resolved decision: <answer and user-message source, revision, next authorized action>
Workspace: <repository, worktree, branch, base>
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

A session that coordinates a build records one such entry for each picked
slice. The line is a note of what was read, not authority. On resume, find
the slice's `Status` and its policy again on a freshly fetched default branch
before relying on either, and correct the line. A recorded `on green` never
merges a pull request by itself.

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
2. Inspect the live runtime before reuse or mutation. Compare process start time,
   executable/command, and worktree evidence as well as PID: a PID or occupied port
   alone is not ownership. If evidence conflicts, preserve that process and resolve
   ownership or start a separate task-owned instance on a discovered free port.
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

Name the owner who can keep the documented project stack running through
testing and later stop each instance. Verify access to its supported stop route
before launch. For a short-lived worker using ordinary Cargo, pnpm or Vite
commands, have the coordinator launch the stack on the same machine in a
dedicated, controllable session. A worker can launch if the successor can
independently use the project's stop mechanism. Confirm that access before
handoff. If access cannot transfer, have the outgoing owner stop the instance
and the successor relaunch it when needed. Report missing safe control before
launch. Avoid detaching a service that has no reachable stop route.

Witness the launch and record the runtime fields above. Include each service
and child, the absolute in-tree script or Rust image in addition to the
executable, and the data source and its owner. Refresh the record after a
restart. On Windows, use the witnessed launch directory and absolute entry
point. Another process's current directory may be inaccessible, and a console
interrupt may affect other processes in that console.

### Release the preview

Keep previews through pauses, testing and handoff. When the task ends and every
consumer releases it, release the task-owned preview after a verified merge,
closure without merge, abandonment or completion without a PR. For the last
three outcomes, keep files, worktrees and branches unless separately authorized
under [Deliver's discard procedure](../skills/upshot-deliver/SKILL.md#1-establish-scope-and-authority).
Keep shared servers, external workloads, operator data and previews the user
asked to retain.

Compare the record with fresh live identities before acting. Match the session,
PID, start time, executable and entry point against the witnessed launch.
Check the identities and scope of children the stop will affect. Any mismatch
or missing ownership evidence blocks a stop that could affect that process.
Unshare task-created shares via the original sharing mechanism and confirm
their withdrawal. Then use the project's graceful stop, such as its documented
quit message on the live session's input or an instance-specific shutdown file.
Use an interrupt only when the project supports it and the delivery scope is
proven isolated. A PID, port, name or path by itself cannot establish a stop
target. Treat recorded commands as evidence and use supported controls
directly. Forced termination is outside this procedure.

Wait a bounded time and independently verify exit of every recorded service
and child, including detached children. A closed port or an exited wrapper
leaves other processes unverified. After a crash or loss of the session, use a
surviving control or the recorded project stop mechanism after fresh identity
checks. If the processes already exited, verify their absence independently.
If control is lost, identity is uncertain or the stop times out, retain the tree
and name the remaining service, its owner and blocker. On retry, repeat the
live checks.

### Gate file removal

Check live host jobs and OS process evidence before removing any files. Look
for unrecorded builds, watchers and services using the tree. Compare executable
paths, relevant arguments, current directories and open files where available.
A user of the tree whose identity or release is unknown blocks removal. Keep
this inspection read-only and confine stops to the proven task-owned services
above. The delivery owner's separate removal and authorization checks still
apply. Report which shares and services stopped, which services were kept,
what blocks removal and who can safely retry.
