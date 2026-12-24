# Activity freshness

**Status:** complete
**Area:** Dashboard
**Follows:** [Timeline queue](timeline-queue.md)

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

- **Status:** merged in #296
- **Merge:** on green

Added opt-in Windows T3 session sampling to the live dashboard. The
`dashboard t3-sync` commands control local consent and report poll health.

Rules:

- Only the live server polls. Verify the desktop installation, running local
  target and unique Git checkout before showing activity.
- Keep samples in memory, separate from published reports and their ages.
  Prefer exact stored attempts and omit uncertain waiting parents.
- Cancel on disable or shutdown. Withdraw inactive or deregistered work and
  expire unconfirmed samples within a minute without inferring outcomes.

### Slice 2: Explain gaps in Running

- **Status:** merged in #294
- **Merge:** on green

Both Running views explain missing, partial, stale and unreadable task reports
in their existing layout. They date the cached view after a disconnect.

Rules:

- An absent or empty observation directory means no reports. An unsafe
  directory or rejected read supplies a boolean without disclosing local
  paths or errors. Valid reports and plan data stay available.
- Report age and stored read failure can appear together. Cached project age
  and disconnected snapshot age describe separate evidence.
- Keep verified counts, unconfirmed tasks and waiting rows. Only complete
  current data supports “Nothing is running”.
