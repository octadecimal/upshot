# One Dashboard with the Retriever module

**Status:** complete
**Area:** Dashboard
**Follows:** [T3 activity beyond the worktree display limit](t3-worktree-coverage.md)

Requested Dec 21, 2026. All eight slices are merged. Release and rollout
require separate approval.

[Planning index](../plans.md)

**Goal** Open the original desktop Dashboard at its familiar private
address. Follow current jobs across machines, inspect up to three days
of recorded work on Timeline and check sharing in Settings.

## Decisions

1. Dashboard is the original 3.x-derived application shell. Timeline, Plans,
   Running and the other sections are modules. Retriever is the Dashboard
   label for the receiver service and its sharing controls. Integrate it
   into the existing views and Settings. Keep existing protocol terms,
   commands and URLs (user, Dec 21, 2026).
2. Dashboard is for desktop. Use the original interactive desktop study as the
   acceptance target for the private host's Timeline hierarchy, phase bars,
   progress, concurrency, controls and inspector. Keep existing routes
   reachable at narrower widths without a redesign (user, Dec 21, 2026).
3. Prefer 72 hours of recorded history. A 24-hour limit is acceptable only
   if needed (user, Dec 21, 2026).
4. Companion is the separate mobile-friendly experience at its own shortcut.
   Remove the link to Companion from Dashboard navigation. Preserve both
   shortcuts, direct Companion URLs, existing outgoing links and feeds
   (user, Dec 21, 2026).

5. The VPS hosts the aggregate Dashboard and Companion. Desktop and Strix
   execute jobs and publish their permitted data to Retriever on the VPS.
   Use the VPS Dashboard from either PC. Keep existing local views available
   for diagnostics and original data. Keep their display behavior and add
   only the local sharing controls and shared data behavior needed to
   support the VPS (user, Dec 21, 2026).

6. Restore Companion's mobile presentation from the original phone mockup.
   Retriever serves both experiences from the VPS. Companion retains its
   independent shortcut, read-only access and feeds (user, Dec 21, 2026).

7. Use the trusted private setup and make the supported experience opt-out.
   Timeline history includes readable plan and slice titles by default for
   the existing paired viewers and shared projects. Reuse existing access
   and sharing. Record unrelated hardening separately
   (user, Dec 21, 2026).

8. Keep Companion independently addressable, with an outgoing Dashboard
   link and its authorized live and saved viewer feeds. Timeline history and
   replies stay on their existing Dashboard and source PC paths
   ([Slice 7 PR](https://github.com/octadecimal/upshot/pull/345)).

9. Use the existing workspace layout and address selection for shared plans
   and slices. Display readiness, dependencies, plan text and versions only
   when available to the viewer
   ([Slice 6 PR](https://github.com/octadecimal/upshot/pull/352)).

10. Show question details and quota from current permitted snapshots.
    Preserve revocations and stop rollback if a prior reader rejects retained
    state ([Slice 6 PR](https://github.com/octadecimal/upshot/pull/352)).

## Why

The [Dashboard redesign](dashboard-redesign.md) introduced the interactive
Timeline. In tag `v3.5.0`, `assets/work-dashboard/work.html` loads its styles,
`work-model.js` describes task evidence and `timeline-view.js` handles
range, grouping and selection. [Timeline v2](timeline-v2.md) and the
[approved redesign](timeline-redesign.md) explain the hierarchy and marks.
[What carries over](dashboard-4.md#what-carries-over-from-the-timeline-redesign)
keeps that design as the specification. Dashboard 4.0 Slices 8 and 9 ported
it to the typed model and React. Slice 17 retired the old launcher and page.
Use the maintained local components and their tests as the baseline.

In 4.3.1 (`8aa66a79`), the [receiver work](receiver-dashboard-companion.md)
deliberately kept only current reports and waits on Timeline. The private
host has no checkout. `app/server/receiver/view.ts` starts with empty plan,
slice and milestone collections. Its summary and active reports arrive
separately. `app/client/shell/index.tsx` routes the same paths to reduced
views and keeps the desktop bar even on a narrow viewer. Merely removing
the history warning would leave the chart without evidence.

A healthy T3 poll can coexist with a working live report and incomplete
coverage elsewhere. Diagnose each reporting project independently. Follow
[activity freshness](activity-freshness.md), [checkout verification](t3-worktree-coverage.md),
[cross-machine ownership](cross-machine-activity.md) and the
[queue rules](timeline-queue.md).

## Proposed design

### One set of views

The following are proposals. Keep `PARENTS` and the compatible paths from
`RECEIVER_PARENTS` in `app/client/frame/links.ts`. Replace the parallel
Dashboard entries in `RECEIVER_SCREENS` with the normal screen bindings.
Resolve available data and allowed actions at their existing boundaries.
Keep the backend listener, authenticated sessions and server checks distinct.
No new module framework, listener, landing page or version downgrade.

Use the original desktop Timeline study for the Dashboard shell and chart,
and the original phone study (Direction A) for Companion. The approved
R2 study shows the Retriever status, Settings roles and history states.
Reuse the existing Dashboard header and toolbar, with status within their
existing space. The session determines the actual Settings role.

| Module and current difference | Shared presentation and limit |
| --- | --- |
| Timeline uses `ReceiverTimeline` in place of `TimelineScreen` | Use the existing desktop `Chart`, inspector and selection with the shared Timeline model. Put reporting status in the existing header and inspector. |
| Running already uses `RunningScreen` | Reuse the project picker, rows and wait groups. Derive both modules' current work from one reconciliation. |
| Settings shows health alone. Machine and device administration have dedicated owner channels | Show Retriever in Settings → Machines, with Devices for paired viewers. Reuse the Settings layout and status affordance. Render only sections allowed on the current listener. |
| Plans, List, Board, Graph, Plan and Slice all map to `ReceiverPlans` | Reuse the project picker, list, board, progress, detail and graph components with available keys and states. Show missing text or edges in place. Never manufacture dependencies, plan versions or an empty graph. |
| Needs you has a read-only snapshot list. Question and Replies fall through to local guidance | Reuse question rows for authorized, dated open questions. Expose details only under their existing permission. Keep reply history, answers and comments local. |
| Quota uses snapshot cards | Reuse capacity widgets for permitted windows, retaining the source, read time, unknown reset and deadline. Exclude shared readings from routing. |
| Insights is an explanation | Use the existing module's unavailable state for private routing and learning data. No new analytics feed. |

Keep `/plans` as the private root destination and keep explicit paths through
pairing, reload, Back and resizing. Preserve existing local defaults,
`/open-on-pc` guidance, private aliases and valid project, plan, slice
and item selections, including `of` on all-project links. Missing or
unauthorized selections get a clear state. Width never switches products.

Remove the `hasCompanion` navigation entry in `app/client/shell/desktop-bar.tsx`
and its wiring in `app/client/shell/index.tsx`. Keep the `/companion`
route family, shortcut and existing links from Companion into Dashboard.
Keep the new history read exclusive to Dashboard. Restore Companion's
mobile presentation under Decision 6. Preserve its routes, outgoing
links, permissions and data requests.

Use the same Settings parts in each authorized context. A paired viewer
sees safe source labels, freshness, coverage and its own access. Local owners
can pair machines, offer sharing and withdraw it on the existing PC channel.
The private host owner selects sources, pairs viewers and chooses audiences
only in the existing verified loopback administration session over SSH.
Present those controls as Settings using that session. Keep its independent
entry and authentication. Never mount privileged panels in a viewer, even
hidden. A link or a client flag cannot grant authority. Never proxy owner
requests, probe loopback or forward a token from the private page.

### History sharing

Within existing project grants and eligible paired viewers, share Timeline
history by default. Include readable plan and slice titles with stable keys
for sync and key fallbacks for missing titles. Use one **Timeline history**
opt-out in Retriever settings. Keep an existing opt-out or revoked grant.
Pairing, the shared project scope, and the existing data controls establish
who receives data. Reuse them without a separate offer, audience selection,
confirmation flow or title toggle for history.

- Reuse existing project binding, revisions, expiry and withdrawal. On
  opt-out, withdrawal or binding loss, stop sending and clear the affected
  history, titles and selections as soon as the change is known. Apply
  the existing disconnected and expiry behavior.
- Send scoped attempt and run keys, exact project and optional plan/slice
  references, bounded plain-text titles, role, state, verified timestamps,
  transitions and coverage. Attribute execution from verified evidence.
  Derive display labels from the source and correlate attempts by key.
- Use existing local plan indexes for title lookup. Keep task prose,
  questions, prompts, transcripts, notes, raw paths and account identifiers
  in their existing data paths. The history feed carries only the fields
  described above.

### Evidence and limits

Read the bound project's validated local observation runs after the
history feed becomes available for that shared project. Include existing eligible attempts and explicit coordinator
events from the prior 72 hours, including retries, published T3 sessions
and enabled native hook turns where retained and permitted. Preserve run
ownership, reset boundaries and exact attempt matching. Never forward
received data. A failed read leaves the last good copy marked stale until
expiry. A complete empty read replaces it. Report missing and rejected
evidence separately.

Automatic T3 sync samples live in memory. `ActivityLog` forgets ended work.
They cannot reconstruct past unrecorded sessions. While approved, retain
a bounded in-memory series of first and last observations of verified local
samples per attempt, separating gaps. Use the existing T3 opt-in and checkout
proofs. Clear on disable or revocation. A missing sample establishes neither
an end nor an outcome. No database mining, new polling program or message
reads. A restart loses memory-only evidence. Refill recorded history from
the next successful source read.

Keep the live report deadline of one minute, the independent sample and
assignment clocks and current suppression rules. Only verified current
started work counts as running. A queued assignment, wait or prior started
record cannot grow a bar to Now. Preserve concurrent attempts. Use exact
correlation for the live handoff and count a match once. Distinguish a
reporting source from a known execution machine. Without verified start,
show a labeled observation or untimed row. Stop historical bars at known
ends or last confirmed observations, labeling the latter. Keep unknown
gaps blank. Never derive phase from a plan state, a contact or a receipt.

Keep separate states for collection health, activity coverage and history
availability per project and source. “Poll succeeded” describes only the
attempted checks. A bounded scan with unchecked candidates gives partial
coverage. A clean, bounded scan that verified all candidates has no error.
Distinguish a disabled collector from a failed one. Never label a source
idle on the basis of a successful connection alone.

Keep one atomic replacement per scope, coalesced on change and refreshed
periodically through the existing serialized channel. Read afresh after a
failed send. Keep the 24 KiB publication limit, 32 active scopes, 48,000
character ciphertext limit and 64 KiB transport bounds. Explain exhausted
capacity before adding a scope. Never displace other grants.

A synthetic 4.3.1 channel probe with two 64-hex keys, a short reference,
role, state and three timestamps per JSON row measured 21,725 bytes for 72
rows, 24,362 for 81 and 24,655 for 82 including the proposed envelope.
The 72-row ciphertext was 28,988 characters. These are illustrative sizes.
Time span alone imposes no 24-hour limit. Fit by serialized bytes. Carry
repeated scoped keys once per publication and validate every row reference.
Store titles once per key within the same size budget.
Keep newest complete evidence groups with necessary
boundaries, report any omissions and earliest included evidence per source.
Keep the 72h control available. Never imply complete coverage from the
oldest row. Prefer explicit truncation over multipart retries and partial
assembly. Measure a busy project with 72 hours of retries, transitions and
samples as well as sparse history. If the dense fixture truncates, show
exactly where coverage starts and what was omitted.

Expire each event at its original evidence time plus 72 hours. Clip an
overlapping span to the rolling boundary and discard older timestamps.
Also cap the snapshot at 72 hours from the source read. Apply existing
clock-skew checks and monotonic expiry on both receiver and viewer,
including after sleep. Receipt, retry and refresh cannot renew old facts.
Keep copies in bounded memory only. Drop expired contents even without a
reader. Keep the sharing settings separate. On restart wait for a new read.
Clear the browser before reconnect verification. No history in shared
project sections, event bodies, URL data, logs or persistent browser stores.

Negotiate workspace channel versions 3 and 2 with the existing signed version list.
Gate history settings and publications on channel version 3. Filter before
batching. Keep version 2 shapes and unrelated feeds intact, including
withdrawals. A 4.3.1 in-memory channel probe negotiated 2 in both directions
with a peer advertising 3 and 2. Advertising 3 alone gave no match. The
old publication validator rejected history. Test the actual candidate
against the released build in both directions before rollout.

Keep old viewer responses compatible. Request history only from the full
Dashboard using a versioned, authenticated viewer read with the same session
and no-store protections as `/api/receiver/workspace`. Return only approved
scope revisions and coverage on routine refresh, fetching changed copies
on demand. Revalidate access for unchanged revisions and drop removed rows
immediately on visibility changes. The current five-second workspace poll
must not repeatedly transfer every project's history. Preserve the existing
viewer and Companion contract. Never place private records on the common
activity stream.

Each slice that changes data collection, exposure or sharing updates
[privacy](../../PRIVACY.md) and its date in the same PR.

## Slices

### Slice 1: Keep verified live jobs visible

- **Status:** merged in #346
- **Merge:** after testing

Timeline and Running keep verified work visible during partial reads and
oversized publications. Activity reports preserve letter slice IDs and
include eligible current hook turns under the existing project grant.

Rules:

- Negotiate the activity version independently of workspace history and
  short summaries. A v1 peer receives compatible activity with partial
  coverage when evidence is omitted.
- Keep deferred roots and threads separate from failed reads. Keep samples
  at their original clocks and prove their checkout before publishing them.
- Reserve report space for current work and its bindings, resets and
  suppressions. Omit obsolete transitions first and disclose any loss of
  live coverage. With incomplete correlation evidence, keep verified
  assignments and withhold unmatched T3 samples that may have been suppressed.
- Publish only current, locally verified activity. Native turns carry opaque
  session evidence and use their existing observation deadline.

### Slice 2: Share and retain private Timeline history

- **Status:** merged in #347
- **Merge:** on green

Added a private history publication, a source-owned opt-out in Machines
settings and a versioned viewer read. A synthetic receiver demo exercises
the Dashboard read.

Rules:

- Use the existing project grant and signed workspace channel. Gate history
  and its settings messages on channel version 3 and retain version 2 for
  existing feeds.
- Send a fresh, atomic replacement through the serialized workspace lane.
  Keep complete evidence groups within 24 KiB and the shared 32-scope limit.
  Reserve existing snapshot approvals before admitting history and report
  capacity, omissions and the earliest retained evidence.
- Expire records by evidence time and the source read, with a 72-hour limit
  on both. Revalidate grants and pairing on each read. Keep records and
  titles in memory and clear them on withdrawal or reconnect.
- Use the history index on Dashboard Timeline and fetch only copies with
  changed revisions. Companion and the common stream carry no history.

### Slice 3: Publish recorded work from each approved source

- **Status:** merged in #350
- **Depends on:** Slice 1, Slice 2
- **Merge:** on green

Approved sources publish retained Timeline evidence and keep verified local
T3 sample times in memory while sharing is enabled.

Rules:

- Read only the bound local project's validated observation runs and plan
  titles. Prioritize recent run writes within the input budget and determine
  retention from the recorded clocks. Keep exact retry identities, run
  ownership and reset boundaries.
- Join stored T3 evidence to a unique assignment with the same verified
  attempt, checking any supplied session and checkout hints. Native turns use
  the same run, task and attempt identity as live activity.
- Separate sampled spans at gaps. Keep original verified clocks and disclose
  missing, rejected and omitted evidence. Discard volatile samples when the
  grant or collector is disabled or the source restarts.
- Coalesce unchanged replacements before opening a version 3 exchange. Retry
  with a new read, keep failed reads stale, and recheck permission before
  dispatch. Keep live reporting on its own lane.

### Slice 4: Integrate Retriever into Dashboard and Settings

- **Status:** merged in #349
- **Depends on:** Slice 2
- **Merge:** on green

Integrated Retriever into Dashboard navigation and the shared Settings
layout. Viewers can check reporting sources, freshness, coverage and their
shared feeds. Source owners can turn Timeline history off in Machines.
Verified host owners manage machine grants and sources in Machines and
viewer pairing and snapshot audiences in Devices.

Rules:

- Derive Settings access from the listener and verified session. Render only
  the paired viewer's read-only Machines section on the private Dashboard.
  Viewer links and hidden panels make no owner requests.
- Keep host administration in its independent verified SSH session and
  source sharing on the PC. Reuse the source-owned history switch and the
  existing pairing, project grants and snapshot permission checks.
- Keep Dashboard route state when opening Retriever and returning to
  Timeline. Keep Companion on its separate shortcut and limit history reads
  to Dashboard Timeline.

### Slice 5: Restore the desktop Timeline for live work

- **Status:** merged in #348
- **Depends on:** Slice 1
- **Merge:** on green

The receiver Dashboard uses the desktop Timeline chart, time controls and
inspector for verified current work and explicit waits. Running remains one
action away.

Rules:

- Place reports under exact known plan and slice keys. Keep unresolved
  references at project level and use only authorized summary metadata.
- Keep untimed work visible without a bar. Draw reported waits from their
  own clocks and compute concurrency from verified work intervals.
- Show verified work alongside source coverage and the reasons it is
  incomplete. Report an exact running total only with complete coverage.

### Slice 6: Complete shared views and verify the rollout

- **Status:** merged in #352
- **Depends on:** Slice 4, Slice 7, Slice 8
- **Merge:** on green

The private Dashboard uses the existing module routes. Board, List and Plan
use the available width and show the selected slice beside the workspace or
in a sheet at narrow widths. Graph explains missing dependencies. Needs you
and Quota render approved snapshots. The receiver runbook covers isolated
rollout and guarded recovery.

Rules:

- Resolve shared selections by exact project, plan and slice keys, including
  the owner in all-project bookmarks. Use keys and reported states when
  readable titles or readiness are absent.
- Show verified current work beside the selected slice. Keep plan text,
  dependency edges, worktree versions, replies and insights on their
  existing source PC paths.
- Render question detail and quota only from permitted, unexpired snapshots.
  Show read time, source and expiry from those snapshots. Keep quota
  readings out of routing.
- Verify mixed package revisions and restart with separate synthetic homes.
  Preserve revocations on rollback and use a compatible build when the prior
  reader cannot open newer permission state.

### Slice 7: Restore the original Companion phone presentation

- **Status:** merged in #345
- **Merge:** after testing

Restored compact Running and Needs you cards, verified counts on project chips
and sections, and bottom navigation on phones. Wide Companion keeps its project
groups. Dashboard leaves Companion to its own shortcut.

Rules:

- Preserve direct Companion bookmarks, its outgoing Dashboard links and separate
  feed permissions.
- Show only verified running work and authorized saved questions, with the source,
  age and last-known labels supported by their reports.
- Keep Timeline history and write actions outside Companion. Reply on the source
  computer.

### Slice 8: Add recorded history to the restored Timeline

- **Status:** merged in #351
- **Depends on:** Slice 3, Slice 5
- **Merge:** on green

The private Dashboard shows retained records alongside verified live work.
Its Timeline starts at 6h and offers a 72h window for older or limited
history. Source filters and the inspector apply to both kinds of evidence.

Rules:

- Join only an exact scoped live attempt, count its overlapping intervals
  once, and keep different retries and reporting sources separate.
- Draw sampled intervals and bounded waits with their gaps. Draw isolated
  observations as points. Only verified live work contributes to Now.
- Use authorized titles by exact project, plan and slice key. Fall back to
  keys and discard history, titles and recorded selections on withdrawal
  or expiry. Keep independently shared plan and slice selections bookmarkable
  and keep history-only selections in page memory.
- Explain empty, limited, stale, disabled and expired history separately.
  Keep the range in page memory and preserve All on the local Timeline.

## Separate rollout

1. Before any operator change, test packaged 4.3.1 and candidate endpoints
   in isolated fixtures in both upgrade orders. Confirm old feeds, old
   browser tabs, upgrade-required states and rollback with new permission
   records present. Define a safe restore or migration before downgrading
   any strict state reader. Never restore revoked access.
2. After separate release and deployment authorization, update the private
   host first. Verify the existing shortcuts, live reports and sharing
   state. Update one publisher, check history and titles in Dashboard and
   the current Companion feeds, then update the second.
3. Verify 72h, live jobs, source loss, expiry and the history opt-out on
   the existing shared projects and paired viewers. Stop on regressions
   and preserve the last working setup. No operator action is part of
   the plan.
