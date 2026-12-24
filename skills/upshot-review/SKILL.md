---
name: upshot-review
description: Use when completed work needs an independent review against its requirements before integration, PR handoff, or merge, and when review feedback must be checked against the code and acted on, especially when comments are ambiguous, conflict with prior decisions, or may be wrong.
---

# Upshot Review

This skill has two parts. [Asking for a review](#asking-for-a-review) dispatches a read-only reviewer with a precise requirements package and a fixed diff range. [Acting on a review](#acting-on-a-review) checks each finding against the request, current code, tests, and prior user decisions before anything changes: correct feedback becomes a focused fix, and incorrect feedback gets evidence-based pushback.

Review that nobody asked for enters at the second part: a person's comments on a pull request, a finding another session forwards, or feedback from the user. Do not dispatch a reviewer first.

**Core principles:** review the actual change at a named revision against the actual requirements. Verify first, then implement. Technical correctness outranks social agreement.

If you talk directly with the member, run `upshot inbox ask` for each question
before you ask it in chat, and `upshot inbox take` when you continue. Reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume, and before a handoff, cancellation or finish.
The first ask reports when the dashboard is unavailable. Read the
[dashboard inbox guidance](../../references/dashboard-inbox.md)
before your first question.

## Asking for a review

Keep review evidence out of the coordinator's context when a file can carry it.

Read [model routing](../../references/model-routing.md) before dispatch. Use a lower-cost reviewer for a small mechanical diff, the routine tier for ordinary cross-file changes, the difficult tier only with the recorded reason that guide requires, and the planner for consequential architecture, final whole-branch review, or material plan assessment. The live dispatch tool schema is authoritative.

Select and reserve the reviewer with
[Build and review assignments](../../references/model-routing.md#route-a-wave), using
the fixed brief and read-only capability. For an opted-in cross-provider
review also apply [independence and replacement scope](../../references/routing-fields.md#review-requests).
Record the host-confirmed reviewer and settle the reservation on the observed
terminal outcome. A held or unstarted review supplies no findings.
For a registered project, the coordinator
[publishes assignment observations](../../references/routing-fields.md#publish-dashboard-observations)
when reserving, reconciling a dispatch response, or confirming a terminal
outcome. Publish again on host-verified progress or wait checks, even when
the state stays the same. Reviewers do not publish.

### When a review is expected

- after a task that `upshot:upshot-tasks` carries out with fresh workers and review;
- after a major feature or cross-component change;
- before a branch is handed to `upshot:upshot-deliver`;
- before merge when new code has appeared since the last relevant review.

A tiny, low-risk change with strong automated proof may be reviewed directly by the coordinator. Avoid ritual reviewers that add no independent judgment.

### The fixed base and head

Record immutable bounds:

```bash
git rev-parse <base>
git rev-parse HEAD
git diff --stat <base>..<head>
git diff -U10 <base>..<head>
```

For uncommitted task work under `upshot:upshot-tasks` with fresh workers and review, the coordinator stages only the task-owned paths and uses that skill's `review_package.py --staged` helper. Workers never stage their own work.

### The reviewer's package and prompt

The reviewer receives:

- what changed and why;
- the authoritative requirements or plan path;
- base and head SHAs, or a staged review-package path;
- relevant global constraints and known deferred findings;
- exact review scope and output contract.

Use [code reviewer prompt](code-reviewer.md). Keep the worker isolated: use the dispatch header's `history: none` or a supported small partial history when choosing a model, as the provider file ([codex.md](../../references/providers/codex.md) or [claude-code.md](../../references/providers/claude-code.md)) translates it. A full-history fork inherits the parent model and cannot use a model override.

The reviewer is read-only. It does not edit files, move HEAD, stage, commit, push, update PRs, run CI mutations, or spawn another reviewer. The main coordinator owns every Git mutation and CI decision.

When the findings arrive, continue at [Acting on a review](#acting-on-a-review).

### Approval covers only the reviewed revision

Review approval applies only to the reviewed content. A later edit, rebase, merge, generated artifact, or dependency change may invalidate it. Before PR handoff, confirm the final review's head still matches the branch. `upshot:upshot-deliver` separately verifies expected CI on the PR's current head SHA before manual testing.

Review does not authorize a push, PR, merge, or deployment. Carry the user's existing delivery authorization forward, and never treat reviewer approval as post-test merge approval.

## Acting on a review

### Process

1. Read the complete review and group related findings.
2. Restate each finding as a concrete technical requirement.
3. Verify the cited code and surrounding behavior. Check callers when a shared contract or behavior may be affected.
4. Decide whether the finding is correct for this repository and the approved scope.
5. Apply accepted findings one at a time, with the smallest relevant check after each related group.
6. Re-run the affected integrated check and report what changed, what was rejected, and why.

Existing user decisions and authorization are binding. A reviewer cannot silently expand scope, reverse an explicit product decision, authorize publication, or grant merge approval. If feedback exposes a material architecture or scope change, use `upshot:upshot-plan`; a coordinator not running on the planner model uses the shared [model routing](../../references/model-routing.md) to dispatch or reuse a planner.

### Understand before editing

If a finding is unclear, identify the missing fact and inspect available code or tests first. Ask only when the ambiguity cannot be resolved safely and materially changes the result. Do not implement the understood half of a coupled set while the other half remains ambiguous.

For each external-review finding, check:

- Does the cited behavior exist at the current revision?
- Would the suggestion break supported behavior, compatibility, or a prior decision?
- Is the proposed feature actually used or required?
- Does the reviewer have the full platform, lifecycle, and error-path context?
- Is there a smaller fix at the shared root cause?

Feedback from the user is authoritative about intent, but still translate it into codebase reality. Clarify contradictory requirements; do not performatively agree and guess.

### How each severity is handled

- Fix Critical findings before proceeding.
- Fix Important findings before integration unless an evidence-backed ruling rejects them.
- Record Minor findings that are deliberately deferred.
- Resolve `cannot verify` items in the coordinator, which holds the broader task context.
- Push back on incorrect findings with code or test evidence.

Do not ignore valid Critical or Important findings. If evidence is unavailable, state the limit and the exact check needed instead of guessing.

### Apply accepted feedback

Before an accepted finding causes code or test edits, read
[model routing](../../references/model-routing.md), record the route, and dispatch
or reuse one edit-only worker for the related fix set, unless its tiny-edit
exception applies to the whole set. Keep its follow-up fixes with
that same worker; it owns the complete RED/GREEN cycle and does not delegate.

Order multi-item feedback by dependency:

1. Security, data loss, or broken behavior.
2. Shared contracts and root causes.
3. Local correctness and tests.
4. Clear cleanup or documentation.
5. Optional polish that remains in scope.

For behavior fixes, reproduce the defect with a focused failing test before implementation, then make the smallest passing change. A review comment is not proof; the failing test or direct evidence is. Run the affected checks after each related group and an integration check before completion.

Workers edit only assigned paths and return their evidence. They do not stage,
commit, push, update PRs, or spawn more workers. The main coordinator owns Git
mutation, publication, and CI.

For a fix round after a review this skill asked for, give a scoped re-reviewer the original findings and only the fix diff. Do not pay for a fresh broad review after every correction. `upshot:upshot-tasks` provides a dedicated re-review template for its task reviews.

### Push back when warranted

Push back with code, tests, compatibility data, or the approved requirement when a suggestion:

- breaks existing supported behavior;
- adds unused or speculative features;
- conflicts with repository constraints or a user decision;
- misreads the implementation or platform;
- treats an unverified preference as a defect.

### Respond technically

Use concise outcomes:

- `Fixed. The parser now rejects an empty header in src/parser.ts:42; the focused test passes.`
- `Verified the compatibility target is macOS 10.15, while the suggested API requires 13.0. Should support be raised, or should the fallback remain?`
- `This endpoint has no callers and is outside the approved scope. I recommend removing it instead of adding storage and export behavior.`

Avoid praise, gratitude, or agreement that substitutes for verification. If an earlier pushback was wrong, correct it factually: `Verified the caller does pass null here; my earlier reading missed the adapter. Fixing the guard.`

When replying to inline GitHub review comments, reply in the original thread through the supported GitHub surface. Do not convert inline discussion into unrelated top-level comments. Sending external replies requires the user's existing authorization for that PR workflow.

## Common mistakes

| Mistake | Correction |
| --- | --- |
| Give the reviewer the whole conversation | Give requirements, constraints, and a fixed diff package. |
| Use `HEAD~1` for a multi-commit task | Record the task base before implementation. |
| Reviewer edits while reviewing | Keep review read-only; coordinator routes fixes. |
| Omit model selection | Follow the routing guide and live schema. |
| Full-history fork with a model override | Use `history: none` or a supported partial history. |
| Treat an earlier review as approval of later code | Re-review the changed range. |
| Equate review with green CI or merge authority | Verify current-SHA CI; require post-test merge approval. |
| Dispatch a reviewer because comments arrived | Comments nobody asked for start at the second part. |
| Immediate agreement | Inspect the cited behavior first. |
| Blindly apply every external suggestion | Test it against requirements, callers, and supported platforms. |
| Dismiss a finding because the plan required the code | The spec is authoritative; plans and implementations can both be wrong. |
| Add a "professional" subsystem with no caller | Apply YAGNI; remove or defer it unless required. |
| Batch unrelated fixes without checks | Apply dependency groups and verify each. |
| Let a worker publish its fix | Coordinator reviews, stages, commits, pushes, and owns CI. |
