# Slices one after another in this session

Read this when isolated worktree subagent dispatch is absent, or `thread.launch`
is absent for an interactive slice. Only then does the coordinator write slice
code.

Deliver each slice with [upshot-deliver](../../upshot-deliver/SKILL.md) as its
one Git owner, on its assigned branch and pull request, and route edits to workers
as [model routing](../../../references/model-routing.md) requires when a worker
exists. Apply the
[validated design defaults](../../upshot-deliver/SKILL.md#validated-design-defaults)
before starting. The session creates `<plan>-<id>` itself. Finish or park the
assigned PR at review, CI or user testing before starting the next.

Take a [slot](../../../docs/work-dashboard.md#slots) with `hub slot take` before
you claim a slice and before you go back to a parked one, and give it back with
`hub slot release` when its checks are green or you park it at review or user
testing. While its own checks run, it keeps the slot. Message the builds that a
release names. Refused, start nothing new.

For a registered project, publish each pass with the one-line
[dashboard command](../../../references/routing-fields.md#publish-dashboard-observations),
using one stable task id (e.g. `<plan>-<slice-id>`) and a run-scoped
`attemptId` (`<task-id>-<run-id-prefix>-inline-N`, incrementing for each pass or
rework): `started` when the pass starts (with `--slice`, `--title`, confirmed
`--model` and `--harness`, and `--worktree` when linked), verified heartbeats
only while actively coding, and `completed` (or `cancelled` or `failed`) when
finished or parked at a ready PR, before switching slices or ending the turn.
