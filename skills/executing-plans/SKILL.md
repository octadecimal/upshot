---
name: executing-plans
description: Use when a written implementation plan should be executed through a lightweight sequential worker path without the heavier task-review packaging workflow.
---

# Executing Plans

Load the plan, check it against current repository reality, execute every authorized task, verify the integrated result, and hand delivery to `waypoint:waypoint-complete` when the plan includes a PR.

Use `waypoint:subagent-driven-development` instead when independent tasks
justify its task-review packaging. Use this skill for tightly coupled or sequential
tasks and limited collaboration capacity. It still dispatches or reuses one
edit-only worker for each routine code/test task; sequential does not mean inline.

**With plans.** A repository that has `docs/plans.md` keeps its plans in
`docs/plans/` and builds them one slice at a time. Check for the file once,
at the start. When it exists and the work is a slice, this skill executes the
tasks of that one slice, and [executing one slice](#executing-one-slice) says
what differs in each step. Read it before step 1. Without `docs/plans.md`, or
for work that is not a slice, skip that section and follow the rest of this
skill unchanged, even when the repository keeps Markdown plans somewhere
else.

## Preserve the task mode

The user's latest direction controls execution:

| Mode | Behavior |
| --- | --- |
| Plan-only | Do not execute. Return to `waypoint:waypoint-plan`. |
| Collaborative execution | Execute after the concrete plan has been approved, then continue through the standing green-PR target without another approval prompt. |
| Auto / proceed autonomously / green PR | Continue through the authorized delivery target without routine re-prompts. |

Read [delivery authority and CI completion](../../references/ci-completion.md).
Existing explicit plan-only, local-only, no-push, or no-PR decisions override the
green-PR default. Do not treat design approval as implementation approval or
implementation approval as merge approval.

## 1. Load and review the plan

1. Use `waypoint:using-git-worktrees` to create or verify the isolated workspace. Never implement on the repository's primary branch unless the user explicitly authorized that exception.
2. Read the plan, its referenced spec, repository instructions, affected code, callers, tests, and relevant CI definitions.
3. Compare paths, symbols, commands, assumptions, and dependencies with the current checkout.
4. Create task tracking from the plan and mark already completed work only when Git state and verification evidence prove it.
5. Record a short durable checkpoint when work spans tasks or turns. Use the repository's established checkpoint location; otherwise use `<git-common-dir>/waypoint/<safe-task-id>.md`. Include plan path, mode, authorization source, branch/worktree, current task, verification revision, and pending work. Do not store secrets or commit the checkpoint.

Resolve stale paths, harmless typos, and reversible implementation decisions during
plan review. Material changes to architecture, scope, acceptance criteria, or task
decomposition require the planner. Read
[model routing](../../references/model-routing.md); if the coordinator does not run
on the provider's planner model, dispatch or reuse one read-only planner with the plan, spec, evidence,
and authorization boundary. In auto mode, apply its justified replan without asking
again unless the new scope exceeds the user's authorization. In collaborative mode,
return a materially expanded scope to the user.

Stop only when every safe path depends on missing information, a destructive or irreversible action lacks authority, a security-sensitive decision is unresolved, or required external access is unavailable. A routine plan defect is a replan, not an automatic user interruption.

## 2. Execute each task

Read [model routing](../../references/model-routing.md), record the task/model/effort
and routing reason, then dispatch or reuse the selected worker. One worker owns a
coupled task's complete RED/GREEN cycle. The coordinator retains plan decisions,
review, integration, final checks, checkpoints, and Git operations.

For each task:

1. Mark it in progress and identify the task's acceptance check.
2. Give the worker the task, owned paths, RED/GREEN check, constraints, and report
   contract. The worker edits, tests, reports evidence, and does not delegate.
3. Inspect the task diff and RED/GREEN evidence against the plan. Send concrete
   fixes back to the same worker before moving on.
4. Run the relevant integration check and inspect its output.
5. Let the main coordinator alone stage and create any authorized checkpoint
   commit. Use explicit paths, inspect the staged diff, and follow repository
   commit conventions.
6. Mark the task complete and update the durable checkpoint in the same turn.

Apply [continuation](../../references/continuation.md) after every worker handoff:
review the evidence and advance the next authorized task without a user
acknowledgement. A worker finishing is an internal transition, not completion of
the coordinator's task.

Do not batch past a failed verification. Diagnose the failure, repair it, and rerun the affected check. Escalate repeated failures with new evidence through the model-routing guide rather than repeating the same attempt.

## 3. Review checkpoints

At natural boundaries, compare completed work with the plan and spec:

- Required behavior exists and unrequested behavior did not appear.
- Interfaces produced by earlier tasks match later consumers.
- Tests assert observable behavior and preserve relevant error paths.
- Workspace, permission, persistence, security, and compatibility constraints still hold.
- The working tree contains only intended changes.

Use `waypoint:requesting-code-review` for substantial or risky changes. The reviewer is read-only; the coordinator applies accepted feedback using `waypoint:receiving-code-review`. Material review findings that invalidate the design return to the planner for replanning.

## 4. Complete the plan

Run the plan's focused checks and the repository's appropriate integrated gate on the current contents. Record exact commands, results, and the revision they cover. Do not claim success from stale output.

If an explicit local-only, no-push, or no-PR instruction applies, stop at that
boundary after reporting the verified result and preserved workspace. Otherwise,
approved implementation includes coordinator commit, push, and PR delivery: invoke
`waypoint:waypoint-complete` and continue through CI repair without another
permission prompt. The PR is ready for hands-on testing only when expected CI
checks pass for its current head SHA. Merge still requires the user's post-test
report and explicit approval for that same revision.

## Executing one slice

This section applies only when the repository has `docs/plans.md` and the
work is one slice of a plan in `docs/plans/`. Without `docs/plans.md`,
nothing here applies.

"The plan" in the steps above then means the slice's tasks: the private task
file that [writing-plans](../writing-plans/SKILL.md#one-slice-into-private-tasks)
wrote, and the implementation plan in the slice's pull request description.
It never means a file in `docs/plans/`. A request to execute such a plan, or
several of its slices, is a build: use
[waypoint-build](../waypoint-build/SKILL.md) and execute nothing here.
[Slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
holds the rules. This section says where each one meets a step.

- **Before step 1.** Read the slice on a freshly fetched default branch and
  confirm that [it may start](../../references/ci-completion.md#before-starting).
  Use the worktree and the branch the launch gave this session. Otherwise
  look for the slice's branch and pull request before creating either.
- **Step 1, the plan to load.** With the private task file, load it. Without
  it, because another session or another machine wrote it, the pull request's
  description is the record: read its implementation plan and its evidence,
  compare both with the branch's commits, and continue from the first task
  that is not done. Rebuild the task file only as far as the remaining tasks
  need. Never start the slice again, and never open a second pull request. A
  slice with no tasks and no pull request yet goes to writing-plans first.
- **Step 1, the checkpoint.** Record the slice reference and its merge policy
  in the line the [delivery checkpoint](../../references/delivery-checkpoint.md)
  has for them.
- **Step 2, Git.** This session is the slice branch's
  [one Git owner](../../references/ci-completion.md#one-git-owner). Where the
  steps say the coordinator stages and commits, that is this session, also
  when it is a subagent that a build launched. Its workers stay edit-only.
- **Step 2, task boundaries.** The first meaningful commit opens the draft
  pull request. Every later task boundary, after the repository's fast
  checks pass, is a push. In the same step, update the description's
  implementation plan: mark the task done and add its evidence. Where the
  repository's `AGENTS.md` opts out of draft pull requests, follow
  [the order given for that case](../../references/ci-completion.md#draft-pull-request-at-the-first-commit)
  instead: commit at task boundaries, keep the implementation plan and its
  progress in the private task file, and write them into the description
  when the pull request opens, after the work is verified. Either way, write
  no progress into the plan in `docs/plans/`.
- **Step 4.** Invoke `waypoint:waypoint-complete` and follow its "With plans"
  paragraphs through the ready gate. Who merges, and whether the user tests
  first, come from the slice delivery rules, not from this skill's last
  paragraph. A slice that a build launched stops at its ready, green pull
  request and reports to the build coordinator, unless the launch message
  handed it the merge in so many words.

## Common mistakes

| Mistake | Correction |
| --- | --- |
| Execute a plan-only request | Stop with the plan. |
| Ask for separate PR approval after implementation was approved | Continue to a green PR unless an explicit local/no-push/no-PR override applies. |
| Follow a stale plan literally | Reconcile with the checkout; send material replanning to the planner. |
| Ask the user about every reversible detail | Make a ruling, record it, and continue. |
| Treat coupled or one-file work as inline | Give its complete RED/GREEN cycle to one worker. |
| Continue after a failed acceptance check | Diagnose and restore green before the next task. |
| Let a worker stage or commit | The main coordinator owns Git mutation and CI. |
| Hand off while current-SHA CI is pending | Continue through `waypoint-complete` until green or concretely blocked. |
