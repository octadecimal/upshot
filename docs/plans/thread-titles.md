# Thread titles

**Status:** complete
**Area:** Plan workflow
**Follows:** [Waypoint 2.0](waypoint-2.md)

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

- **Status:** merged in #70
- **Merge:** on green

Upshot threads now carry the same label from a plan's heading through
planning, single-plan builds, multi-plan batches, and slice launches.
Builds keep accepted plan order across additions and resumes. Planning
handoffs and slice discovery check exact references and thread ids, so an
old or manually changed title can still lead to the right owner. Both T3
provider mappings use explicit launch titles and disable automatic title
generation when the live schema supports it. TT1–TT4 cover the workflow
and capability fallbacks.

Rules:

- The common title rules live in `references/threads.md`. Provider launch
  options live in the provider mappings.
- The coordinator uses accepted plan slugs, labels, and first-accepted order
  from its run record. A batch shows up to three labels and an omitted count.
- Each workflow renames its current thread. Slice owners check their title
  once authorized. Use title matches as leads and verify ownership by stable
  thread ids and exact slice references.
- Keep branch names and pull request slice markers based on exact refs.
