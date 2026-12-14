# With fresh workers and review

This page is the second way of [upshot-tasks](SKILL.md): a fresh edit-only implementer for each independent task, a task-scoped review before integration, and a whole-branch review by the planner at the end. Read that skill's [rules for both ways](SKILL.md#rules-for-both-ways) first. Mode and authority, the one Git owner, the worktree, model routing, replanning, continuation, and the handover to delivery are stated there and are not repeated here.

**Core principle:** focused worker + staged review package + coordinator-owned checkpoint + final planner review.

## Process

1. Verify the isolated worktree and a clean baseline.
2. Resolve the plan-owned artifact workspace and ledger.
3. Read the plan/spec once and perform a cross-task consistency scan.
4. For each task: create a brief, dispatch an implementer, stage only its owned paths, package the staged diff, review, fix and re-review, then let the coordinator commit the accepted task when authorized.
5. Package and dispatch a whole-branch review by the planner.
6. [Finish and hand over](SKILL.md#finish-and-hand-over) as the skill says.

## Setup

In the worktree the skill's rules require, start from a clean index and working tree. Preserve ambiguous changes instead of absorbing or deleting them.

The helpers below run on Python 3.12 or later with nothing installed. The commands are written with `python3`. Use `python3`, `python`, or `py -3`, whichever starts that Python on this machine, and use the same one every time.

Resolve this plan's artifact workspace:

```text
python3 <skill-dir>/scripts/task_workspace.py <plan-file>
```

The helper creates a plan-specific directory under `<worktree>/.upshot/tasks/` with a marker containing the exact plan and repository root. Its parent is self-ignored. It refuses to overwrite an ambiguous ignore file or reuse a workspace whose marker does not match. The helper never deletes artifacts.

The plan may live in the worktree or under `<git-common-dir>/upshot/<task-id>/plan.md`. Run helpers from the feature worktree so they bind to the correct checkout.

Create `<workspace>/progress.md` with:

```markdown
# Task ledger — plan: <absolute plan path>

Mode: <plan-only | collaborative | auto>
Authorization: <source and delivery boundary>
Worktree: <absolute path>
Branch/base: <branch> / <merge-base SHA>
```

If the ledger exists, verify its plan, worktree, branch, and live Git state. A `Task N: complete` line plus its coordinator commit proves the task finished. Resume a mid-loop task at the next recorded round. If identity or ownership is ambiguous, preserve the workspace and create no replacement over it.

The ledger survives conversation compaction. After compaction, reconcile it with `git log`, the staged diff, and live agents before dispatching work. Never infer completion from memory alone.

## Plan preflight

Read the plan and its referenced spec. Extract Global Constraints, task ownership, interfaces, checks, mode, and delivery target.

Before Task 1, write a table to the ledger:

- one row per task comparing its code steps, tests, paths, and acceptance criteria;
- one row per pair of tasks sharing a file or interface, comparing producer and consumer;
- one row for each conflict with a global constraint or known repository behavior.

Record each material decision:

```text
Ruling: <decision> — <evidence/reason> — <cost if wrong>
```

A conflict the table exposes is settled by the skill's [replanning](SKILL.md#replanning) rule: a small correction from the spec and repository evidence, a material one by the planner.

## Model selection

The skill's [model routing](SKILL.md#model-routing) rule chooses each worker. This way adds two choices:

- Task review: match model strength to the diff and consequence of error.
- Fix rounds 4-5: fresh worker at a stronger supported tier than the stuck implementer.

## Task briefs and artifacts

Extract a task without copying the whole plan through coordinator context:

```text
python3 <skill-dir>/scripts/task_brief.py <plan-file> <task-number>
```

It prepends the plan's complete `Global Constraints` section to the extracted task,
writes `<workspace>/task-N-brief.md`, and prints the path. If the section is missing,
the brief says so explicitly. Name the worker report `<workspace>/task-N-report.md`.

The dispatch contains:

1. One line describing where the task fits.
2. The brief path as the authoritative task requirements and binding Global Constraints.
3. Interfaces and rulings from earlier tasks that the brief cannot know.
4. Exact owned and excluded paths.
5. The report path and output contract.
6. The edit-only, no-subagent boundary.

Do not paste accumulated task history. Exact values remain in the brief. Carry a pointer to any relevant parked finding in the ledger.

Before dispatch, run `git rev-parse HEAD`, record the result as `TASK_BASE`, and
confirm the index and working tree contain no unexplained residue from another task.
The recorded base, not `HEAD~1`, bounds this task through review and its coordinator
checkpoint commit.

Use [implementer prompt](implementer-prompt.md). Record the worker identity so rounds 1-3 can use the provider's follow-up mechanism, described in the provider file ([codex.md](../../references/providers/codex.md) or [claude-code.md](../../references/providers/claude-code.md)), when available.

Independent workers may run concurrently only when ownership does not overlap and
tasks have no unfinished dependency. Follow
`upshot:upshot-parallel`. Serialize tasks that share files,
interfaces, mutable resources, or test infrastructure, while keeping each task with
one worker. The shared filesystem makes fake independence dangerous.

## Handle the implementer report

Read the report and advance the review and integration loop in the same turn, as
the skill's [continuing and stopping](SKILL.md#continuing-and-stopping) rule says.

The worker returns:

- `DONE`: implementation and required checks completed.
- `DONE_WITH_CONCERNS`: completed, with named correctness or scope concerns.
- `NEEDS_CONTEXT`: blocked on missing facts.
- `BLOCKED`: cannot complete with the current scope or capability.

Read the report file. For missing context, supply the missing evidence and resume. For insufficient reasoning, select a stronger supported model. For an oversized task, split it along real ownership boundaries and update the ledger. For a plan defect, obtain a planner ruling or replan.

## Stage and package the task

After a worker returns, the coordinator:

1. Inspects `git status --short` and the named changed paths.
2. Rejects ownership violations or ambiguous changes before staging.
3. Stages only explicit task-owned paths, including intended new files.
4. Inspects `git diff --cached --stat` and `git diff --cached`.
5. Records the staged snapshot with `git write-tree`; keep this tree ID as the
   prior reviewed state if a fix round is needed.
6. Generates a staged package against the `TASK_BASE` recorded before dispatch:

```text
python3 <skill-dir>/scripts/review_package.py <plan-file> <TASK_BASE> --staged
```

The package includes staged file status, stat, and binary-capable diff. The helper hashes the staged diff into the filename so fix rounds cannot overwrite prior evidence. If nothing is staged, it fails.

Pass the brief, worker report, package, task base, and exact Global Constraints to the reviewer. Use [task reviewer prompt](task-reviewer-prompt.md). The reviewer is read-only and does not rerun broad suites merely to duplicate fresh worker evidence.

Resolve every `Cannot verify` item in the coordinator. A confirmed gap enters the fix loop. A verified cross-task condition is recorded in the ledger.

## Task review gate

Task review requires both:

- requirements verdict: compliant for all verifiable task requirements;
- quality verdict: approved, with no open Critical or Important finding.

Minor findings are recorded as:

```text
Task N: minor deferred — <finding> — <reason>
```

They do not enter the task fix loop, but the final planner reviewer receives them.

A plan-mandated defect is still a defect. Route a conflict between review and plan to the existing planner, record the ruling, then fix or preserve the implementation accordingly.

## Fix loop

A task enters the loop for a requirements failure, a confirmed gap, or any Critical or Important finding. One round is one implementation fix plus one scoped re-review. Maximum: five rounds.

Rounds 1-3 resume the original implementer with the findings verbatim and the same brief/report paths. If resuming is unavailable, dispatch a fresh worker with those artifacts.

Rounds 4-5 use a fresh, stronger worker. Tell it how many attempts occurred and require it to read the report before editing.

Every fix worker:

1. edits only task-owned paths;
2. reruns the focused tests covering the amended code;
3. appends command, output, changes, and risks to the same report;
4. returns the short status contract;
5. does not stage, commit, push, publish, or dispatch workers.

For each re-review, the coordinator restages the explicit task paths and records the current index tree as the reviewed state:

```text
git write-tree
```

Use the prior reviewed tree as `FIX_BASE`, then generate only the fix diff:

```text
python3 <skill-dir>/scripts/review_package.py <plan-file> <FIX_BASE> --staged
```

Dispatch [scoped re-review prompt](re-review-prompt.md) with the open findings, brief, report, and package. Each finding receives `ADDRESSED` or `NOT ADDRESSED`; new Critical/Important breakage in the fix diff joins the open list. Out-of-scope observations become deferred ledger items and do not expand the loop.

After each round:

```text
Task N: fix round R/5 — X addressed, Y open — index <tree> — <findings>
```

At round five, stop dispatching. The coordinator adjudicates each residual finding with plan/spec evidence:

- Reviewer is wrong or the point is contestable: park it with a ruling.
- Real but nonblocking: park it with a ruling and cost.
- Real and load-bearing: obtain a planner replan/ruling for the smallest safe correction. Stop only if every path exceeds authority or is guesswork.

Every parked item stays visible to the final planner review. No silent discard.

## Accept and checkpoint a task

After task review accepts the staged diff, and the plan already authorizes local checkpoint commits, the coordinator:

1. inspects the staged diff again;
2. commits using repository conventions;
3. records the commit and review evidence in the ledger;
4. verifies the index and working tree contain no unexplained residue;
5. marks the task complete.

```text
Task N: complete — commit <sha> — review package <path> — checks <summary>
```

Task-review acceptance is the review gate; it is not a new user approval prompt. Existing plan authorization covers the checkpoint commit. If the plan explicitly forbids commits, do not use these commit-dependent task checkpoints: carry the plan out [in order](SKILL.md#in-order), or replan how it is carried out.

Never begin a dependent task while the prior task has unresolved load-bearing findings.

## Final whole-branch review

After all task commits and integrated local checks pass:

```text
python3 <skill-dir>/scripts/review_package.py <plan-file> <MERGE_BASE> <HEAD>
```

Dispatch a planner reviewer as [upshot-review](../upshot-review/SKILL.md#asking-for-a-review) describes, with its [reviewer template](../upshot-review/code-reviewer.md). Include the plan/spec, Global Constraints, full branch package, and every deferred minor and parked ruling. Confirm the head SHA has not changed before acting on the verdict.

If final review finds issues, send the complete set to one fix worker. The worker remains edit-only. The coordinator stages its explicit paths, generates a staged package, and performs one scoped re-review. Residual findings are adjudicated and recorded; a load-bearing design defect returns to the planner. Do not create one worker per finding or endless whole-branch review rounds.

Run the integrated local gate after final fixes. The coordinator creates the final authorized commit only after the scoped re-review accepts the staged change.

## Finish and preserve artifacts

Copy every ledger `Ruling:` line into the final handoff with its cost if wrong. Record the final head, checks, deferred items, and artifact workspace path in the Upshot task checkpoint.

Do not automatically delete the artifact workspace. It contains the ledger, task briefs, reports, and review packages needed across CI repair and hands-on testing. Cleanup is allowed only after integration or explicit abandonment, after verifying the marker matches the exact plan and worktree and no live task depends on it. Never delete a sibling workspace or a directory with missing, invalid, or mismatched ownership metadata.

Then [finish and hand over](SKILL.md#finish-and-hand-over) as the skill says.

## Common rationalizations

| Excuse | Reality |
| --- | --- |
| "The worker can commit its own task" | Workers are edit-only; coordinator review precedes every Git mutation. |
| "A subagent slice owns its Git, so its workers can commit too" | Only whoever runs the slice owns its branch. Workers under it stay edit-only. |
| "The report is detailed, so review is redundant" | Claims are not diff verification. Package the staged change. |
| "Use `HEAD~1`" | Multi-commit or resumed tasks break that assumption; record the real base. |
| "One more fix round" | Five rounds is the cap; adjudicate and route material defects to the planner. |
| "This plan says to do it, so the finding is invalid" | Plans can be wrong; the spec and current user decisions are authoritative. |
| "Delete the workspace now that code is committed" | It remains audit and recovery evidence through delivery and testing. |
| "Full-history fork lets the worker understand everything" | It bloats context, and model overrides do not apply to a full-history fork; write a focused brief. |
| "Green local tests mean the PR is ready" | `upshot-deliver` requires expected CI green on the current PR head SHA. |
| "The plan forbids commits, but task review is still worth it" | This way commits each accepted task. Carry that plan out in order, or replan. |
