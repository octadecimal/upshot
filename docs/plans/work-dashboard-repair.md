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
2. The user approved Opus plan review and merge on green for the plan and
   every slice (Dec 15, 2026).

## Boundaries

Update [PRIVACY.md](../../PRIVACY.md) and its date with each slice that
changes a helper, server, hook, or what a skill reaches. Register new helpers
in `tests/out_of_box.py` and record changed skill decisions in
[behavior scenarios](../../tests/scenarios.md). Follow the repository's
[validation checklist](../contributing.md#validate).

The repository changes do not update installed copies. A refresh using the
new version can reconcile verified in-flight work from an older coordinator.
Publishing a release or updating another repository is separate.

## Slices

### Slice 1: Integrate slices into the project page

- **Status:** in progress
- **Depends on:** upshot-routing/12
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** The dashboard has one project header and one page scroll. The
project slice section spans the page below the work and capacity panels.
Mount the same root-scoped renderer in the dashboard and the standalone
slices command. Preserve List, Board, and Graph, including filters, selection,
keyboard access, and the task link to its slice. Allow horizontal overflow for
wide graphs while keeping vertical scrolling on the page. Scope CSS and
queries to each renderer root. Render plan strings as text with validated
link destinations. Remove the iframe message channel and preserve the
companion's existing content security policy.

Verify desktop and phone layouts with synthetic data, including a project
with enough slices to scroll and a task that links to a slice.

### Slice 2: Distinguish missing assignments from idle work

- **Status:** in progress
- **Depends on:** work-dashboard-repair/1
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** Give each project and the aggregate an explicit active-count
coverage state in the snapshot. A complete fresh ledger with no active
attempts reports zero. A missing, partial, or stale ledger makes the full
count unknown. Show verified counts with incomplete coverage when available,
and date stale activity without counting it as current. Keep plan completion
and slices marked in progress visible in project rows and details. Start on
All when no project has verified activity and at least one project lacks a
complete fresh ledger. Share these rules across chat, header totals, project
rows, model allocation, filters, and timeline.

Verify fresh empty, missing, partial, stale, and mixed-project snapshots.
Include an in-progress plan with absent assignment evidence and a project
with several active attempts across different models.

### Slice 3: Publish and load assignment observations

- **Status:** in progress
- **Depends on:** work-dashboard-repair/2
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** A normal refresh uses sanitized assignment observations published
by Build and Review. A private, versioned store outside repositories holds
one file per coordinator run, with one owning writer and atomic replacements.
Merge files on read and keep explicit observation files usable as overrides.
Publish on state transitions and refresh observation time on verified progress
or wait checks, including waiting runs with no transition. Workers do not
publish. Deduplicate by stable attempt identity and preserve terminal state
when delayed observations arrive. Use the coverage contract from Slice 2.

Scope records to registered project IDs. Allow opaque IDs, slice references,
state, display labels, model, harness, timestamps, and pool IDs. Keep prompts,
thread contents, raw handles, credentials, and account identifiers out of
the store. Document the publisher and retention in the
[dashboard guide](../work-dashboard.md) and
[assignment contract](../../references/routed-assignments.md).

Verify concurrent runs retain their own updates, a long-running attempt
stays current after a verified check, a delayed update cannot revive terminal
work, and an unregistered project stays out of the snapshot.

### Slice 4: Reconcile work underway in T3

- **Status:** in progress
- **Depends on:** work-dashboard-repair/3
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** A chat refresh can show verified assignments that started before
publishers were installed. The refresh coordinator uses supported T3 evidence
for ownership and current state, associates worktrees with registered roots
using Git common-directory identity, and emits the same sanitized records.
Treat branch names, PRs, and plan state as supporting context. When ownership
or activity coverage is incomplete, retain the unknown state and report the
verified portion. Reconcile one attempt across its coordinator and workers.

Verify a worktree associated with its registered root, an unrelated project,
ambiguous ownership, and a current run that appears in both sources.

### Slice 5: Show measured shared capacity on refresh

- **Status:** in progress
- **Depends on:** work-dashboard-repair/3
- **Merge:** on green

Picked for a build by the user on Dec 15, 2026.

**Outcome** On a Codex chat refresh, collect subscription windows through the supported
[Codex App Server rate-limit read](https://learn.chatgpt.com/docs/app-server#6-rate-limits-chatgpt).
A read-only probe against the installed Codex returned a measured window.
The refresh coordinator owns the provider call. Keep the portable dashboard
helper local and able to read the last verified observations without a
provider process. Associate a reading with assignments only when the
provider route and subscription match. Preserve the observed time, reset,
units, scope, and canonical pool identity. Keep a known subscription visible
with an unknown balance when readings are absent. Preserve stale readings
as dated evidence. Limit the snapshot to display-safe fields and registered
projects.

Verify a normal refresh with two projects sharing one subscription, multiple
windows, genuine zero, missing and stale readings, and a known subscription
without active assignments. Check that the same verified data reaches chat
and the browser. Use synthetic data for a shared preview and keep actual
observations local. Integrate after Slice 4 if both change the refresh guide.

## Considered and set aside

The per-repository ownership ledger identifies who owns a slice. It lacks
account capacity observations and a complete, timestamped routing-attempt
history. Use it as corroboration where available and keep the observation
store limited to what refresh needs.
