# Activity freshness

**Status:** proposed

Requested Dec 20, 2026. Both slices can start independently once authorized.

[Planning index](../plans.md)

**Goal** Members see independent local T3 work while the dashboard runs and
can tell why the Running list may omit tasks.

## Why

The current clone was registered locally, the previous clone's registration
and history were preserved, and activity hooks were enabled.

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/286 (96bd0d47fa310ffaf3cf712589953cd5831e7218) on 2026-12-20.

**Outcome** The live server discovers active local sessions without a chat
refresh (Decision 1).

**Changes for members** A local `dashboard t3-sync enable|disable|status`
command controls sampling. Explain what the reader accesses before opt-in.
Default to off. Persist consent privately on this machine and apply changes
to the running server. Status distinguishes disabled, server stopped,
last success and sanitized poll failures. No command starts the server.

The slice covers these boundaries.

- The main server process owns one non-overlapping poll at startup or enable
  and every 30 seconds thereafter, independent of tabs. Bound runtime, output,
  work and retries. Prioritize active samples due to expire while reserving
  discovery capacity for fair rotation across registered roots and threads.
  Cancel on disable or shutdown, discard late results and skip demo entirely.
- Launch only through `app/server/programs/index.ts`. On Windows verify
  `T3 Code (Beta).exe` and `resources/server.asar` as regular files under
  the trusted `%LOCALAPPDATA%/Programs/t3code` install. Pass the fixed
  `resources/server.asar/apps/server/dist/bin.mjs` entry as an argument.
  Only Electron resolves that archive member. Allowlist the minimum system
  environment plus `ELECTRON_RUN_AS_NODE=1`, `T3CODE_DESKTOP_CLI_LAUNCHER=1`
  and validated local `T3CODE_HOME`. Reject reparse points, UNC paths,
  option-like IDs and unknown installations. Use fixed argument arrays,
  no shell, project scripts or executable search from a checkout.
- Validate `t3 thread list --project PATH --json` candidates and
  `t3 thread show --messages 0 --json ID` results with Zod. Require a proven
  local T3 target, matching environment, project and thread identities,
  and unique registered Git identity including linked checkouts. If an
  environment ID is absent, require independent proof that the CLI target
  is local or skip the result. Never start a stopped T3
  server or fall through to a linked machine.
- The observed CLI supplies thread status, worktree and active/latest run
  IDs, without `recentRuns` or `requestedAt`. Require affirmative active
  status and an active run ID. Pass sanitized in-memory samples through the
  validated project request in `server/protocol`. Invalidate the affected
  snapshot fingerprint on change, removal or expiry. Ignore superseded
  worker replies and resend current samples after worker restart.
- Apply samples only to the live projection. Derive `ActivityLog` reports
  from stored evidence alone so sampling neither inserts nor prunes history.
  Keep stored project and attempt ages independent of polling. Never infer
  start times, end times or outcomes.
- Reuse the opaque identities, safe labels and suppression rules in
  `t3-reconciliation.ts` and `snapshot.ts`. Prefer exact bound evidence,
  suppress duplicate sessions and represented waiting parents. Omit uncertain
  waiting parents when a group is incomplete. A terminal record wins for the
  same attempt even over a later poll. Preserve distinct later runs.
  Primary checkout hooks and T3 sessions may lack a shared identifier.
  Document possible duplicates and never collapse them by path alone.
  Withdraw samples on confirmed inactivity, deregistration or disable.
  Failed or truncated reads cannot
  establish completion. Expire unconfirmed samples within two poll intervals
  and keep coverage incomplete.
- Discard raw output. Exclude titles, messages, paths and raw IDs from logs,
  storage and client data. Update `AGENTS.md`, dated `PRIVACY.md` and
  [dashboard instructions](../work-dashboard.md).

**Verify** Use an injected clock and fake CLI, including a Windows launcher
fixture in CI that checks archive handling, arguments, environment and unsafe
paths without a T3 install. Check `tests/built_files.py` program allowlists
against a fresh build, including the spaced executable name. Exercise all
three commands across restart, stopped servers, revocation mid-read and
demo isolation. Test active rotation, incomplete groups, foreign targets,
bound work, hooks, repeat polls, stop, another turn, worker restart, expiry,
oversized or malformed output, timeout and recovery. Assert live counts,
redaction, unchanged reports and unchanged ages using test data.

### Slice 2: Explain gaps in Running

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/286 (96bd0d47fa310ffaf3cf712589953cd5831e7218) on 2026-12-20.

**Outcome** The full screen and desktop panel describe the evidence available
for each selected project (Decision 1).

**Changes for members** A clean partial read says “Only reported tasks are
shown.” Missing reports, old reports and actual read errors have distinct
explanations in the same space.

The slice covers these cases.

- Carry a safe read-error indicator from `observations.ts` through snapshot,
  builder projection and shared schema, even when no run survives. An absent
  or empty observation directory means no reports. Directory access or
  enumeration errors, unsafe entries and rejected reports mean a read failed.
  Isolate these errors so plans and good tasks remain available. Preserve
  both stale age and error information on mixed reads. Keep T3 poll failures
  separate from stored report errors. Expose no filenames or error text.
  Update the dashboard guide and dated privacy notice.
- Replace the `isRead` shortcut in `client/running/tasks.ts` and `Missing`
  with reasons based on project availability, the indicator and
  `sources.assignments`. Show the last report time for stale evidence using
  `assignmentsObservedAt`. Explain absent reports without alleging failure.
  Keep cached project age and disconnected views distinct from report age.
- Preserve verified counts, the one-hour evidence cutoff, unconfirmed tasks
  and waiting rows. Reserve “Nothing is running” for complete current data.
  Change wording only within existing slots.

**Verify** Test clean partial, absent, directory failure, all rejected,
mixed stale and unreadable, stale at the hour boundary, unavailable, cached
and complete projects. Render both Running views with demo fixtures and
check phone filtering, empty lists and recovery. Disconnect both views and
verify the desktop panel and full screen qualify cached counts and empty
states consistently. Confirm no false error or zero claim.
