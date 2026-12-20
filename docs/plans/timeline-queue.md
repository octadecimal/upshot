# Timeline queue

**Status:** proposed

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/288 (832aa9c97623753ea9a82ecc86ef015bc1c39fff) on Dec 20, 2026.

**Outcome** A member can distinguish a whole batch selected together from
the smaller number of slices with workers implementing them.

**Changes for members** The plan heading replaces the ambiguous active
total with a breakdown. The chart, legend and slice details explain the
current state and time spent in each phase.

The slice covers the following work.

- Extend `upshot-build` and `dashboard publish` with dated coordinator
  reports for queue entry before reservation, dependency, CI or approval
  waits, resume and cancellation. Store validated transitions by project,
  run and slice. Show the age of the last report. A queue or wait lasts
  beyond the one-hour worker freshness window until explicitly ended,
  superseded by a new owning run, cancelled, reset or settled. A verified
  start ends its queue. Ignore duplicates and late reports from older
  owners. Ordinary assignment updates preserve this history. Coordinator
  reports neither reserve capacity nor refresh worker evidence. Update
  the publishing guide and privacy notice.
- Resolve each slice once (Decision 1). Merged and closed states settle
  it. Otherwise prefer explicit waits including open inbox questions,
  then Building, Reviewing, Planning, Queued and failure in that order.
  Each working role requires a current `started` assignment. Current
  `reserved` and `pending` attempts supply queue evidence only. A failed
  attempt ends its queue and a retry clears the failure. Keep unstarted
  slices distinct. For unexplained `in progress` slices show Unknown,
  using an untimed outline even when Git supplies a date.
  Keep Git dates as milestones. Remove `gapAfter` as a source of waits
  and update affected copy and demo fixtures.
- Count each slice once by stage even when merged rows are hidden.
  Sort running slices first, including in the six collapsed preview lanes.
  Under Decision 1, revise the palette carried forward by
  [dashboard-4 Decision 9](dashboard-4.md#decisions). Use blue for
  Reviewing and a distinct silver for Planning across shared marks and
  legends. Check contrast and provide words or shapes in every color mode.
- Keep the [v1 active count](../work-dashboard.md#active-count-snapshot-contract)
  intact. Derive a separate verified running count from current started
  tasks, preserving coverage cues and existing session scope (Decision 2).
  Use it across workspace and project summaries, shell, Running, Plans,
  overview and desktop and phone Timeline, including plan filters.
  Exclude reservations and pending launches from live marks, concurrency
  and unconfirmed worker counts.
- Preserve the first pre-start report and all attempt intervals through
  publication, snapshot and reload (Decision 3). Keep history alongside
  the latest task per ID so retries retain earlier work without counting
  it as live. Split intervals at transitions and apply the same precedence
  to overlaps. Sum each phase separately, counting simultaneous builds
  once per slice and concurrent review only outside build time. Stop stale
  work at its last verified report. Leave unknown durations unavailable,
  including for legacy records without evidence.

**Verify** Start with a regression fixture of 29 slices, 11 merged and
18 marked `in progress` together with no worker or queue reports. Expect
18 Unknown and zero verified builds. Then supply reports for 12 Queued,
three Building, two Waiting and one Reviewing. Expect four running tasks
with one worker per running slice. Include reserved and pending attempts
and compare the unchanged v1 count with four running across all views.
Test a two-hour wait, ordinary publishes, cancellation, stale evidence,
late reports from a previous run, same-ID retry and merge through reload.
A ten-minute queue followed by five minutes building with concurrent
review must show ten minutes queued and five built, with two running
tasks during the overlap and one Building slice.

Check the Build reporting scenario. Smoke-test the committed demo with
`node tools/upshot.mjs dashboard serve --demo`. Run `npm run build` and
`npm run demo` in `app/` for the changed desktop and phone journeys,
including filters, hidden merges, collapsed lanes and slice details.
Leave tracked `dist/` updates to the release per [AGENTS.md](../../AGENTS.md).
