---
name: upshot-tasks
description: Use when a written task plan should be carried out, either in order with one worker for each task or with a fresh worker and a review for each independent task.
---

# Upshot Tasks

Load a written task plan, check it against the repository as it is now, carry out every authorized task, verify the integrated result, and hand delivery to `upshot:upshot-deliver` when the plan includes a PR.

A plan is carried out in one of two ways. [Choose the way](#choose-the-way) says which. The rules in the next section hold for both and are stated only here.

| Way | What it is | Where |
| --- | --- | --- |
| In order | One edit-only worker for each task, the coordinator's check of each diff, and review at natural boundaries | [In order](#in-order), below |
| With fresh workers and review | A fresh worker for each task, a staged review package, a task review gate, a commit for each accepted task, and the planner's review of the whole branch | [fresh-workers.md](fresh-workers.md) |

**With plans.** A repository that has `docs/plans.md` keeps its plans in
`docs/plans/` and builds them in assigned slices. Check for the file once,
at the start. When it exists and the work is a slice, this skill carries out
an owned slice or assigned group, and [executing one slice](#executing-one-slice)
says what differs. Read it before loading the plan. Without `docs/plans.md`,
or for work that is not a slice, skip that section and follow the rest of
this skill unchanged, even when the repository keeps Markdown plans somewhere
else.

## Rules for both ways

### Mode and authority

The user's latest direction controls execution:

| Mode | Behavior |
| --- | --- |
| Plan-only | Do not execute. Return to `upshot:upshot-plan`. |
| Collaborative execution | One approved concrete plan authorizes execution and the standing green-PR target. Do not ask between tasks or before publication. |
| Auto / proceed autonomously / green PR | Continue through the authorized delivery target without routine or duplicate approval prompts. |

Read [delivery authority and CI completion](../../references/ci-completion.md).
Existing explicit plan-only, local-only, no-push, or no-PR decisions override the
green-PR default. Design approval alone does not authorize implementation, and
execution authority does not grant merge authority. `upshot:upshot-deliver`
still requires current-head green CI before hands-on testing and explicit
post-test approval before merge. With plans, the one difference is a pull request
that fits a [merge exception](../../references/ci-completion.md#merge-exceptions):
it needs no testing stop and no post-test approval.

### One Git owner and edit-only workers

The coordinator retains the plan, cross-task context, plan decisions, review,
integration, final checks, checkpoints, Git state, publication authority, and
the CI loop. Edit-only workers never stage, commit, push, update a PR, mutate
CI, or spawn subagents.

Each branch has one Git owner. In a repository that has `docs/plans.md`, a
slice run as its own thread, or as a subagent a build launched in its own
worktree, is that owner for its slice's branch, and it is "the coordinator"
wherever this skill says so. The build coordinator that launched it does not
commit to that branch. Its edit-only workers still never commit. See
[one Git owner](../../references/ci-completion.md#one-git-owner). Without
`docs/plans.md`, and for work that is not a slice, only the main session's
coordinator owns Git.

### The worktree

Use `upshot:upshot-worktrees` to create or verify the isolated workspace.
Never implement on the repository's primary branch unless the user explicitly
authorized that exception.

### Model routing

Read [model routing](../../references/model-routing.md) before dispatching.
Choose each worker as [route one assignment](../../references/model-routing.md#route-one-assignment)
describes, and send fixes to the same worker as its follow-ups. Record the
task, model, effort, and routing reason, then dispatch or reuse the selected
worker. Routine code and test edits go to a cheaper capable worker in
both ways, except a [tiny edit](../../references/model-routing.md#required-implementation-routing):
briefing cost, other task sizes, coupling, and sequential order are not exceptions, and sequential does not mean inline. A slice owner that a build
launched at a worker tier is that worker, and edits its slice itself. Scale up
only with evidence.

- Complete-code transcription or a single-file mechanical edit: lowest-cost capable worker.
- Routine implementation, integration, or investigation: balanced coding worker.
- Work with a recorded reason for the [difficult tier](../../references/model-routing.md#required-implementation-routing): stronger coding model.
- Planning, material replanning, and review of the whole branch: the planner.

Specify model and reasoning effort explicitly. The live dispatch tool schema is
authoritative: a full-history fork inherits the parent model and cannot take a
model override. Use the dispatch header's `history: none` or a supported small
partial history when selecting a model, as the provider file
([codex.md](../../references/providers/codex.md) or
[claude-code.md](../../references/providers/claude-code.md)) translates it.

One worker owns a coupled task's complete RED/GREEN cycle. Never force an
unchanged retry: escalate repeated failures with new evidence through the
routing guide.

### Replanning

Read the plan and its referenced spec. The spec and accepted user decisions are
binding; the plan is their executable argument, and it can be wrong.

Resolve stale paths, harmless typos, small corrections, and reversible
implementation decisions from the spec and repository evidence. Material
changes to architecture, scope, acceptance criteria, or task decomposition
belong to the planner: if the coordinator does not run on the provider's planner
model, dispatch or reuse one read-only planner with the plan, spec, evidence,
and authorization boundary, and reuse that planner for later material replans.
In auto mode, reversible implementation rulings and the planner's justified
in-scope replan continue without asking again. In collaborative mode, return only scope that exceeds the approved plan
to the user.

### Continuing and stopping

Apply [continuation](../../references/continuation.md) after every worker
handoff: read the report, inspect the evidence, and advance the next authorized
step in the same turn. A worker finishing is an internal transition, not
completion of the coordinator's task, and it needs no user acknowledgement. Do
not treat a worker's summary or test claim as review approval.

Do not pause for routine progress permission between tasks. Stop only when a
destructive or irreversible action lacks authority, a security-sensitive
decision is unresolved, material scope exceeds current authority, required
external access is unavailable, or the plan is so incomplete that every safe
path depends on missing information. A routine plan defect is a replan, not an
automatic user interruption.

Do not batch past a failed verification. Diagnose the failure, repair it, and
rerun the affected check before the next task. Never begin a dependent task
while the prior task has an unresolved load-bearing problem.

## Choose the way

The user can name either way, and that settles it. A plan that is resumed
continues in the way it was being run: a task workspace with a ledger for this
plan under `.upshot/tasks/` means fresh workers and review, and
[fresh-workers.md](fresh-workers.md) says how to recover from the ledger. Do
not move a resumed plan to the other way to save its remaining reviews.
Otherwise:

- **With fresh workers and review** when the tasks are independent and justify
  a review of each task. Read [fresh-workers.md](fresh-workers.md) and follow it
  in place of [In order](#in-order).
- **In order** when the tasks are tightly coupled or sequential, when the
  session has little room to run workers, or when the plan forbids commits.
  The second way checkpoints each accepted task with a commit, so a plan that
  forbids commits cannot use it: run that plan in order, or replan how it is
  carried out.

State the choice and its reason in one line before the first dispatch. A plan
whose tasks turn out to be coupled after all moves to the first way at a task
boundary, with what is already committed left as it is.

## In order

This way uses none of the second way's parts: no task workspace or ledger, no
helper script from `scripts/`, and none of the three prompts beside this file.
Its record is the checkpoint file of step 1.

### 1. Load and check the plan

1. Read the plan, its referenced spec, repository instructions, affected code, callers, tests, and relevant CI definitions.
2. Compare paths, symbols, commands, assumptions, and dependencies with the current checkout.
3. Create task tracking from the plan and mark already completed work only when Git state and verification evidence prove it.
4. Record a short durable checkpoint when the plan has more than one task or the work spans turns. Use the repository's established checkpoint location; otherwise use `<git-common-dir>/upshot/<safe-task-id>.md`. Include plan path, mode, authorization source, branch/worktree, current task, verification revision, and pending work. Do not store secrets or commit the checkpoint.

### 2. Carry out each task

For each task:

1. Mark it in progress and identify the task's acceptance check.
2. Give the worker the task, owned paths, RED/GREEN check, constraints, and report
   contract. The worker edits, tests, reports evidence, and does not delegate.
3. Inspect the task diff and RED/GREEN evidence against the plan. Send concrete
   fixes back to the same worker before moving on.
4. Run the relevant integration check and inspect its output.
5. Let the coordinator alone stage and create any authorized checkpoint
   commit. Use explicit paths, inspect the staged diff, and follow repository
   commit conventions. When the plan or the user forbids commits, make none:
   the checkpoint file records the task instead.
6. Mark the task complete and update the durable checkpoint in the same turn.

### 3. Review at natural boundaries

At natural boundaries, compare completed work with the plan and spec:

- Required behavior exists and unrequested behavior did not appear.
- Interfaces produced by earlier tasks match later consumers.
- Tests assert observable behavior and preserve relevant error paths.
- Workspace, permission, persistence, security, and compatibility constraints still hold.
- The working tree contains only intended changes.

Use `upshot:upshot-review` for substantial or risky changes: its first part
asks for the review, and its second part governs how the coordinator acts on
the findings. The reviewer is read-only. Material review findings that
invalidate the design return to the planner for replanning.

## Finish and hand over

Run the plan's focused checks and the repository's appropriate integrated gate on the current contents. Record exact commands, results, and the revision they cover. Do not claim success from stale output.

A limit from the user or from the plan sets where this ends, and the narrowest
one wins:

- **No commits.** Make no commit, at a task boundary or here, and so no push
  and no pull request either. Stop with the verified changes uncommitted, list
  the changed files, and say that nothing was committed. Delivery needs a
  commit, so it waits for the user to lift the limit: do not commit "just for
  the PR", and do not stash or discard the work.
- **Local-only, no-push, or no-PR.** Stop at that boundary after reporting
  the verified result and the preserved workspace.

With no such limit, approved implementation includes coordinator commit, push,
and PR delivery: invoke `upshot:upshot-deliver` and continue through CI repair
without another permission prompt. The PR is ready for hands-on testing only
when expected CI checks pass for its current head SHA. Stop for user testing at
that point: merge requires the user's post-test report and explicit approval
for that same revision. With plans, a pull request that fits a
[merge exception](../../references/ci-completion.md#merge-exceptions) does not
stop there: `upshot:upshot-deliver` says who merges it.

## Executing one slice

This section applies only when the repository has `docs/plans.md` and the
work is an owned slice or assigned group in `docs/plans/`. Without `docs/plans.md`,
nothing here applies. It applies to both ways.

"The plan" above and in [fresh-workers.md](fresh-workers.md) then means the
slice's tasks: the private task file that
[upshot-task-plan](../upshot-task-plan/SKILL.md#one-slice-into-private-tasks)
wrote, and the implementation plan in the slice's pull request description.
It never means a file in `docs/plans/`. A request to execute such a plan, or
a new pick of slices, goes to [upshot-build](../upshot-build/SKILL.md).
When Build has already assigned a [shared PR group](../../references/ci-completion.md#shared-slice-pull-requests)
to this owner, execute its private tasks here with the recorded scope.
[Slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
holds the rules. This section says where each one meets the work.

- **Before loading the plan.** Read the slice on a freshly fetched default
  branch and confirm that [it may start](../../references/ci-completion.md#before-starting).
  Use the worktree and the branch the launch gave this session. Otherwise
  look for the slice's branch and pull request before creating either.
- **The plan to load.** With the private task file, load it. Without
  it, because another session or another machine wrote it, the pull request's
  description is the record: read its implementation plan and its evidence,
  compare both with the branch's commits, and continue from the first task
  that is not done. Rebuild the task file only as far as the remaining tasks
  need. Never start the slice again, and never open a second pull request. A
  slice with no tasks and no pull request yet goes to upshot-task-plan first.
- **The checkpoint.** Record the slice reference and its merge policy
  in the line the [delivery checkpoint](../../references/delivery-checkpoint.md)
  has for them.
- **Git.** This session is the slice branch's
  [one Git owner](../../references/ci-completion.md#one-git-owner). Where this
  skill says the coordinator stages and commits, that is this session, also
  when it is a subagent that a build launched. Its workers stay edit-only.
- **Task boundaries.** The first meaningful commit opens the draft
  pull request. Every later task boundary, after the repository's fast
  checks pass, is a push. In the same step, update the description's
  implementation plan: mark the task done and add its evidence. Where the
  repository's `AGENTS.md` opts out of draft pull requests, follow
  [the order given for that case](../../references/ci-completion.md#draft-pull-request-at-the-first-commit)
  instead: commit at task boundaries, keep the implementation plan and its
  progress in the private task file, and write them into the description
  when the pull request opens, after the work is verified. Either way, write
  no progress into the plan in `docs/plans/`.
- **Finishing.** Invoke `upshot:upshot-deliver` and follow its "With plans"
  paragraphs through the ready gate. Who merges, and whether the user tests
  first, come from the slice delivery rules, not from
  [Finish and hand over](#finish-and-hand-over). A build-launched slice
  reports once at readiness with the cleared full SHA, then watches CI
  and owns repairs under the
  [Build handoff](../upshot-build/references/slice-prompt.md#parts-in-order).

## Common mistakes

| Mistake | Correction |
| --- | --- |
| Execute a plan-only request | Stop with the plan. |
| Ask for separate PR approval after implementation was approved | Continue to a green PR unless an explicit local/no-push/no-PR override applies. |
| Follow a stale plan literally | Reconcile with the checkout; send material replanning to the planner. |
| Ask the user about every reversible detail | Make a ruling, record it, and continue. |
| Treat coupled or one-file work as inline | Give its complete RED/GREEN cycle to one worker. |
| Run a plan that forbids commits with fresh workers and review | That way commits each accepted task. Run it in order, or replan. |
| Commit at the end of a plan that forbids commits, to open the PR | The limit covers delivery too. Stop with the changes uncommitted and say so. |
| Resume a plan that has a ledger by running the rest in order | It continues with fresh workers and review, from the ledger. |
| Continue after a failed acceptance check | Diagnose and restore green before the next task. |
| Let a worker stage or commit | The coordinator owns Git mutation and CI. |
| Stop owning a PR while CI is pending | A build slice reports at readiness and keeps ownership of CI repairs. Other delivery handoffs require green CI or a concrete blocker. |
