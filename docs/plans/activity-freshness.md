# Activity freshness

**Status:** proposed

Requested Dec 20, 2026. Both product slices
are proposed and can start independently once authorized.

[Planning index](../plans.md)

**Goal** Members see independent local T3 work while the dashboard runs and
can tell why the Running list may omit tasks.

## Why

Verify registration with the active plugin's `dashboard list` and
`dashboard resolve` for the root and a linked checkout. Both should resolve
to the current clone. Keep a separate registration for a previous clone
with history. Check `dashboard hooks status`, complete any required host
trust step and verify that a new turn reports its start and end. Keep
machine settings and private evidence out of the repository.

Hooks alone cannot cover independent T3 threads. Today's `t3-publish` requires
explicit evidence. Separately, `readObservations` sets `assignmentsComplete`
to false even for clean reads. Running treats every such gap as a read error.

## Decisions

1. Keep independent T3 work current automatically and explain incomplete
   activity in the existing Running layout (user request, Dec 20, 2026).

The proposed local reader avoids recurring model calls and access to private
T3 databases. Manual publication and hook consent stay independent.

## Slices

### Slice 1: Follow independent T3 sessions

- **Status:** proposed

**Outcome** The live server discovers active local sessions without a chat
refresh (Decision 1).

**Changes for members** A local `dashboard t3-sync enable|disable|status`
command controls sampling. Explain what the reader accesses before opt-in.
Default to off. Report last success and sanitized failures locally.

The slice covers these boundaries.

- Run one non-overlapping poll at startup and periodically while enabled,
  every 30 seconds, independent of open tabs. Bound runtime, output, work per pass and retries,
  rotating through registered roots fairly. Cancel on disable or shutdown,
  discard late results, and never run in demo mode.
- Launch only through `app/server/programs/index.ts` with a trusted local
  executable, fixed argument arrays and no shell. Validate JSON with Zod.
  On Windows support the desktop installation by invoking its verified
  executable with its bundled CLI entry point directly. Test this path
  against the installed launcher. Never execute or parse a command script
  supplied by a project. Fail closed on unknown installations.
  Use `t3 thread list --project PATH --json` to find candidates and
  `t3 thread show --messages 0 --json ID` to verify them. Require a unique
  local project and Git identity, including linked checkouts. Skip ambiguous,
  foreign or unverified records.
- The observed CLI supplies thread status, worktree and active/latest run
  IDs, without `recentRuns` or `requestedAt`. Require affirmative active
  status and an active run ID. Feed a separate in-memory sample into project
  builds, refreshing the live view on changes and expiry. Use observation
  time only for freshness. Never infer lifecycle timestamps or outcomes,
  alter stored reports, or renew unrelated attempts.
- Reuse the opaque identities, safe labels and suppression rules in
  `t3-reconciliation.ts` and `snapshot.ts`. Prefer exact bound evidence,
  suppress duplicate sessions and represented waiting parents, and preserve
  terminal attempts and distinct later turns. Withdraw samples on confirmed
  inactivity, deregistration or disable. Failed or truncated reads cannot
  establish completion. Expire unconfirmed samples within two poll intervals
  and keep coverage incomplete.
- Discard raw output. Exclude titles, messages, paths and raw IDs from logs,
  storage and client data. Update program allowlists and tests, `AGENTS.md`,
  dated `PRIVACY.md` and [dashboard instructions](../work-dashboard.md).

**Verify** With a fake clock and CLI, follow a session through start, repeat,
stop and another turn. Exercise bound work, hooks, two independent sessions,
ambiguous paths, malformed and oversized output, timeout, recovery and
revocation mid-read. Assert counts, expiry, redaction, unchanged history and
zero launches while disabled or in demo. Check live updates with test data.

### Slice 2: Explain gaps in Running

- **Status:** proposed

**Outcome** The full screen and desktop panel describe the evidence available
for each selected project (Decision 1).

**Changes for members** A clean partial read says “Only reported tasks are
shown.” Missing reports, old reports and actual read errors have distinct
explanations in the same space.

The slice covers these cases.

- Retain a safe read-error indicator from `observations.ts` through snapshot,
  builder projection and shared schema. Distinguish absent reports from
  rejected or unreadable files, including mixed good and bad reads. Keep
  valid tasks and expose no filenames or error text. Update the dashboard
  guide and dated privacy notice.
- Replace the `isRead` shortcut in `client/running/tasks.ts` and `Missing`
  with reasons based on project availability, the indicator and
  `sources.assignments`. Show the last report time for stale evidence using
  `assignmentsObservedAt`. Explain absent reports without alleging failure.
  Keep cached project age and disconnected views distinct from report age.
- Preserve verified counts, the one-hour evidence cutoff, unconfirmed tasks
  and waiting rows. Reserve “Nothing is running” for complete current data.
  Change wording only within existing slots.

**Verify** Test clean partial, missing, stale at the hour boundary, unreadable,
mixed, unavailable, cached, disconnected and complete projects. Check both
Running views and phone filtering with demo fixtures, including empty lists
and recovery after a valid report. Confirm no false error or zero claim.
