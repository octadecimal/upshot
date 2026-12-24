# Launching a slice

Read this before the first launch of a build.

## How each slice runs

Check the live tool schema, and the harness's tool search when it defers tools,
before calling a capability absent. Keep the coordinator in its own top-level
`Build: <plan>` (or `Batch: <labels>`) thread when `thread.launch` exists.

| Slice kind and live capabilities | Each slice runs as |
| --- | --- |
| **Non-interactive** (the default, member-visible or not), with isolated worktree subagent dispatch | An isolated worktree subagent under this coordinator thread, with per-slice cross-provider routing |
| **Non-interactive**, without it (including hosts with `thread.launch` and only shared-checkout subagents) | [Sequential in this session](sequential-fallback.md), unless the user explicitly asks to fan out with `thread.launch` |
| **Interactive** (needs back-and-forth with the user, or the user asks for its own thread), with worktree-isolating `thread.launch` | A separate top-level slice thread |
| **Interactive**, without `thread.launch` | [Sequential in this session](sequential-fallback.md) |

Before the first slice starts on a
[fallback](../../../references/threads.md#fallback-when-thread-tools-are-absent),
say which and why. Never run concurrent slices in shared-checkout subagents or
silently fan out non-interactive slices through `thread.launch`. Full worker
slots are not a missing capability: wait or reuse.

## Reserve

For an external launch, take
[a fresh reservation](../../../references/model-routing.md#preview-and-reserve),
use supported host settings and record the outcome. Start authorized assignments
within limits without a second question, holding and reporting blocks while other
work continues. Release reservations on confirmed completion, cancellation or
failure. For a registered project publish
[observations](../../../references/routing-fields.md#publish-dashboard-observations),
reconcile each slice's
[pull request association](../../../docs/work-dashboard.md#publish-slice-pull-requests)
when its PR opens, changes, resumes or closes, and give the owner the same run
UUID and project ID.

## The prompt

A subagent and a slice thread get the same standalone prompt, drafted with
[`build prompt`](../../../references/build-command.md#draft-a-prompt) as
[the slice prompt](slice-prompt.md) says, rebuilt, never copied, for a resumed
branch. Two parts are never left out:

- **Who merges.** The coordinator, by default: the slice reports at readiness and
  owns CI repairs. Hand a merge to a slice only when the user asked, in their own
  words, for that slice to merge itself, no unmerged slice is ahead of it in the
  merge order (by dependency, shared paths or an order you added), and it runs as
  a thread that can read this one. Then set `handedMerge` and `thread`.
- **Who brings the work to the user.** The coordinator, in merge order, in
  `Build: <plan>`. The slice sends its preview and checklist to the coordinator
  and asks the user nothing about merging.

## Start the owner

For a subagent, request worktree isolation from the freshly fetched default branch
and set model and effort explicitly
([model routing](../../../references/model-routing.md)). It creates `<plan>-<id>`
(exact, no prefix) if the host did not. Start at the routine worker tier, using
the difficult tier only for that page's slice-specific reason. The owner plans,
edits and tests itself. For a slice thread
([host tools](../../../references/threads.md#host-thread-tools)) choose and pass
model and effort the same way, the
[title](../../../references/threads.md#titles), its own worktree from the fresh
default branch and the branch `<plan>-<id>`, as
[launching a thread](../../../references/threads.md#launching-a-thread) says. It
follows the
[cleanup procedure](../../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
before setup and repair builds. Record each owner's id, form and branch.
