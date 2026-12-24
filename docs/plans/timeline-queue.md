# Timeline queue

**Status:** complete
**Area:** Dashboard
**Follows:** [Upshot 4.0 dashboard](dashboard-4.md)

The user requested this change on Dec 20, 2026. One slice owns the reports,
Timeline and dashboard running counts. It has no prerequisites.

[Planning index](../plans.md)

**Goal** See which slices are being built now and how long each spent in the queue.

## Why

The reported Timeline showed 18 active slices out of 29, with 11 merged.
Several bars began together. Those figures do not establish how many workers
were running.

Build marks the whole pick `in progress` before dispatch. In
`app/server/library/plan-history.ts`, that first change supplies `startedAt`.
In `app/shared/timeline/`, `activeSlices` includes every unfinished stage
except unstarted and closed slices, and `isRunning` includes current
reservations and pending launches. A plan change, a reservation and a worker
start answer three different questions.

## Decisions

1. Show Building in solid green for current implementation and Queued with
   a muted dashed bar for selected work awaiting dispatch. Use amber for
   Waiting on a known blocker, blue for Reviewing, purple for Merged and a
   muted outline for Unknown when evidence is missing (user, Dec 20, 2026).
2. Break down the plan totals by stage and use the same meanings for desktop
   and phone summaries and running counts (user, Dec 20, 2026).
3. Keep the queue segment when building begins and show queue and build
   durations separately (user, Dec 20, 2026).

## Slices

### Slice 1: Show what is running and what is queued

- **Status:** merged in #295
- **Merge:** on green

Build reports when each slice enters the queue or waits for a blocker.
Timeline shows the stage breakdown and separate queue and build durations
on desktop and phone.

Rules:

- Only current started assignments count as running. Keep the v1 active
  count and its coverage contract intact.
- A plan date is a milestone. Without evidence, an in-progress slice is
  Unknown. Reservations and pending launches indicate a queue.
- Coordinator reports never refresh worker evidence. Preserve reports and
  earlier attempts through retries without counting old attempts as live.
  A reset retires earlier activity. A retry can use a different task ID.
- Count overlapping time once per slice. Explicit waits take precedence
  over building, then review, planning, queue and failure.
