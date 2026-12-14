# Build thread titles

**Status:** proposed

Proposed on Dec 13, 2026, from the user's request for shorter, related
planning, build, and slice titles. No slice is authorized.

[Planning index](../plans.md)

**Goal** A reader can see which plan each build and slice belongs to in the
thread list.

## Why

[The 2.0 plan](waypoint-2.md) introduced separate threads for planning,
coordinating a build, and delivering slices. The current naming rule gives
every cross-plan coordinator the same `Build: batch` title and gives slice
threads no prefix. Readers have to open threads to tell their roles or see
which work a batch includes.

## Decisions

1. **Prefer concise titles with a visible lineage** (user, Dec 13, 2026).
   Give slice threads a `Slice:` prefix and use a `Batch:` title that names
   the plans in a cross-plan build.

## Slices

### Slice 1: Concise titles for plan and build threads

- **Status:** proposed

Use a short plan label across the planning thread, the build coordinator,
and the slice threads (Decision 1). A planning thread chooses its label
from the plan heading when known, or from the subject while drafting. Keep
recognizable words from the heading and cut generic wording. Use the full
heading when shortening it would obscure the subject. If the final plan's
subject changes, update the planning title before handoff. Each handoff
carries the label alongside the exact plan and slice references, including
additions, delayed launches, and pasted handoffs.

The build records one label per plan slug when it accepts that plan's first
slice. Use the handoff label when present. For a direct build or older
handoff, choose a short label from the plan heading by the same rule. Keep
that label for the run, including across later picks and resumption. If a
new plan's short label collides with one already in the run, use its full
heading, adding its plan slug in parentheses if the full heading still
collides. Recover established labels from the run record on resume.

| Thread | Example |
| --- | --- |
| Planning | `Plan: Breadcrumbs` |
| Build for one plan | `Build: Breadcrumbs` |
| Build across plans | `Batch: Breadcrumbs, Meetup Timezones` |
| Slice thread | `Slice: Breadcrumbs · Sticky header navigation` |

**Changes for members:** The same plan label appears in the titles of its
planning thread, coordinator, and slice threads. A batch lists one label per
accepted plan in the order the plans joined the run. For over three plans,
show the first three labels followed by `+N`, the count of omitted plans.
The build keeps
`Build: choosing slices` while waiting for its first pick. It updates its
title after accepting the initial pick and whenever an accepted addition
introduces another plan, using the whole run record. Completed slices still
count in that run. Several slices from one plan still use `Build:`.

Use the new `Slice:` title for every new slice thread, including a new owner
resuming an existing branch or pull request. Use a short version of the
parsed slice heading, removing only the heading marker, slice identifier,
and separator before shortening. Keep meaningful numbers and the words
that distinguish the work from other slices. For a T3 build or slice launch,
pass the explicit title and set `generateTitle: false` when the live launch
schema supports it. Leave explicit title regeneration to the operator. When
a thread cannot be renamed, continue the workflow with its current title.

Keep titles in the shared thread reference and put T3 options in both
provider mappings. The planning handoff looks for live coordinators titled
`Build:` or `Batch:`, including the old `Build: batch`. Slice discovery
recognizes both the new and old formats. A title is a lead: confirm the
coordinator and its run or the slice owner and its exact slice reference from
the thread and linked work before reusing it. Use known thread ids and check
other ownership leads even when a title is stale or manually regenerated.
Open no duplicate owner when a possible match remains unresolved. Send
handoffs by thread id and preserve the existing authority, branch, and pull
request rules.

Verify with the sample repository's behavior scenarios. Check a planning
handoff, a direct build with two plans, a single-plan build that adds a new
plan, and a subsequent addition from a plan already in the run. Check name
collisions, a refused addition, handoff to a live `Batch:` or legacy
coordinator, reuse of a live owner with either title style, and a new owner
resuming a branch. Compare the full launch title and verify that a disposable
T3 slice thread retains it after its first turn. Exercise capability fallbacks
with rename or automatic-title control absent. Run the contributor checks.
