# Work dashboard repair

**Status:** proposed

Follow-up to the [Upshot 3.0 dashboard](upshot-routing.md#slice-12-connect-the-read-only-dashboard).
See the [planning index](../plans.md).

**Goal** Give each project one dashboard page and show verified build activity
and subscription capacity on an ordinary refresh.

## Why

The project view embeds the standalone slice browser in a fixed-height frame.
That repeats the Upshot header and establishes a second scroll area. The same
snapshot can report valid plan progress while showing zero active tasks and no
capacity readings because refresh lacks assignment and capacity evidence.

## Decisions

1. The reported repair scope includes the nested project layout, incorrect
   zero active counts, and missing shared capacity (Dec 15, 2026).

## Slices

### Slice 1: Integrate slices into the project page

- **Status:** proposed
- **Depends on:** upshot-routing/12

**Outcome** The dashboard has one project header and one page scroll. The
project slice section spans the page below the work and capacity panels.
Mount the same root-scoped renderer in the dashboard and the standalone
slices command. Preserve List, Board, and Graph, including filters, selection,
keyboard access, and the task link to its slice. Let wide graphs scroll within
their own region when needed.

Verify desktop and phone layouts with synthetic data, including a project
with enough slices to scroll and a task that links to a slice.

### Slice 2: Distinguish missing assignments from idle work

- **Status:** proposed
- **Depends on:** upshot-routing/12

**Outcome** Show a verified zero only when a fresh assignment source confirms
it. Mark incomplete counts and filters visibly when evidence is missing,
partial, or stale. Keep plan completion and the count of slices marked in
progress visible even without assignment evidence. Default to All when
missing evidence would leave the Active view empty. Show the same distinction
in chat and in the browser, including the model and timeline views.

Verify fresh empty, missing, partial, stale, and mixed-project snapshots.
Include an in-progress plan with absent assignment evidence and a project
with several active attempts across different models.

### Slice 3: Supply dashboard observations on ordinary refresh

- **Status:** proposed
- **Depends on:** upshot-routing/12

**Outcome** The dashboard refresh uses verified coordinator assignment and
provider capacity observations for registered projects without asking the user
to assemble a file. Keep explicit observation files usable. Match assignments
to registered roots and stable attempt IDs. Treat plan status as plan evidence
and use supported coordinator or host records for actual attempt state.

Have Build and Review publish sanitized assignment lifecycle updates to a
private, versioned store outside repositories. Use atomic writes and scope
records to registered project IDs. Read the store by default on refresh and
let explicit observation files override it. Reconcile already-running work
only when host evidence establishes assignment ownership, and count an
attempt once across its coordinator and workers.

T3's exposed tools report dispatch capabilities and thread activity. They
provide no subscription balance or reset readings. Use provider observations
where supported, preserving the observed time, reset, units, scope, and
canonical pool identity. Keep a known subscription visible with an unknown
balance when readings are absent. Preserve stale readings as dated evidence.
Limit the snapshot to display-safe fields and registered projects.

Verify a normal refresh with active and completed attempts, two projects
sharing one subscription, missing readings, and stale observations. Check
that the same verified data reaches chat and the browser. Use synthetic data
for a shared preview and keep actual observations in a local session.
