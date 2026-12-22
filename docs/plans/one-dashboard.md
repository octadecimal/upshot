# One Dashboard with the Retriever module

**Status:** proposed

Requested Dec 21, 2026. All slices are proposals. This draft grants no
access to a machine or viewer and authorizes no rollout.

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
2. Dashboard is for desktop. Use the original desktop screenshot as the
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

The approved desktop study `one-dashboard` R2 (Dec 21, 2026) uses
synthetic Atlas data at 14:32 and defaults to the key-only disclosure.
The demo-title switch permits comparison with the desktop reference.
The Settings role selector is a study control only. The authenticated
session determines the actual role.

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

### History and consent

Propose a fourth, default-off permission called **Timeline history** per
reporting project grant. Each PC offers separately. The receiver owner picks
specific paired viewers and the source confirms the exact audience. The
disclosure covers the retrospective window, eligible sources, fields,
expiry, operator visibility, restart loss and delayed offline withdrawal.
Existing live, short summary, saved plan, question and quota grants stand.
Pairing a new viewer never adds them. No new live session export under an
old permission.

- Bind to the pinned relationship, both registration generations, grant,
  disclosure and approval revisions, audience and receiver-issued generation.
  Recheck before reading, dispatch, acceptance and every viewer delivery.
  Allow the reporting grant independently of the selected plan source.
- On withdrawal or loss of binding, clear the affected scope as soon as
  known, including pending sends, retained evidence and visible selections.
  Commit withdrawals locally until acknowledged. Explain that an offline
  peer can retain its copy until notification or expiry. Apply the existing
  strict audience reduction rule. Expansion requires fresh confirmation
  and a new source read. Retain retirement records through restart.
- Send only scoped opaque attempt and run keys, exact project and optional
  plan/slice references, role or session category, state, explicit transitions,
  verified timestamps and bounded coverage information. Derive source labels
  from the approved binding. Attribute execution only with verified evidence.
  Resolve identities before emitting viewer-safe keys. Never group by label.
- Keep titles, task prose, notes, questions, prompts, transcripts, model and
  account identifiers, paths, branches, Git history, dependency text and raw
  IDs out of this feed. Use plan keys, slice IDs and role labels. Current
  summary states can supply progress, never a merge time. Omit unsupported
  Model coloring, milestone pins and inspector facts. Keep actual question
  text under the question permission. No remote actions.
- The design reference uses synthetic titles from `app/demo/phone-plans.ts`.
  To enable comparable names later would require separately approved,
  bounded plan and slice titles from the selected summary source. The
  proposed build works with keys and needs no title permission.

### Evidence and limits

Read only the bound project's validated local observation runs after
approval. Include existing eligible attempts and explicit coordinator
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
reader. Keep approval metadata separate. On restart wait for a new read.
Clear the browser before reconnect verification. No history in shared
project sections, event bodies, URL data, logs or persistent browser stores.

Negotiate workspace channel versions 3 and 2 with the existing signed version list.
Gate history offers, decisions and publications on 3. Filter before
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

- **Status:** proposed

**Outcome** Timeline and Running show current jobs with accurate source
coverage, even when history is off.

- Align CLI, stored observations and activity wire validation with letter
  IDs such as `A` and `Aa`, preserving `2a` and supported legacy IDs.
  Preserve case. Negotiate the extended activity contract independently of
  workspace history. With version 1 receivers, safely omit incompatible
  groups and report limited coverage without losing unrelated work. Keep
  the short summary exchange compatible.
- Keep the bounded T3 scan and the separate proof for linked checkouts.
  Report deferred candidates separately from read failures. Preserve valid
  samples at their original times. Keep confirmed monitor waits and
  uncertain supervising parents out of independent work.
- The sender currently empties a report above 35,000 bytes. Remove obsolete
  transitions first. Preserve coherent live groups with required bindings,
  resets and suppressions. If a safe subset cannot fit, report incomplete
  coverage. Never resurrect suppressed work.
- Existing independently sampled T3 activity and explicit assignments stay
  live. Stored native turns can supply history. Defer broader live hook
  sharing until separately disclosed and approved.

**Verify** Exercise a successful poll with a live assignment, deferred
roots and candidates, checkout 33, a rejected read, letter refs, an
oversized report with an active worker, two concurrent workers, a retry,
a monitor wait and a lost source. Verify both views and mixed versions.

### Slice 2: Approve and retain private Timeline history

- **Status:** proposed

**Outcome** A synthetic publisher can offer, update and revoke a history
scope for selected viewers through the authenticated channel.

Own the closed schemas, version negotiation, approval records, limits,
expiry, viewer read and invalidation described above. Use the existing
machine and owner endpoints for decisions. Keep old clients usable.

**Verify** Prove default denial, mixed decisions, replay rejection, wrong
project, older client, version downgrade, capacity, faulty clocks, expiry
of one event inside a valid copy, reconnect, restart and offline removal.
Inspect responses, streams, browser storage and receiver disk for leaks.

### Slice 3: Publish recorded work from each approved source

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

**Outcome** Eligible pre-approval history appears after a fresh authorized
read. Future sampled work leaves bounded evidence while approved.

Own local collection, filtering, deduplication, sampling gaps and bounded
publication. Distinguish missing recordings, failed reads, successful
empty reads, truncation and unconfirmed ends. Keep live sends independent.

**Verify** Use fixed clocks with records 71 and 73 hours old, a span across
the boundary, retries, duplicate hooks, resets, overlapping machines, dense
history and a source restart. Check field exclusion with synthetic private
strings, including in errors. Revoke during an in-flight read.

### Slice 4: Integrate Retriever into Dashboard and Settings

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** Dashboard uses its existing desktop navigation and Settings
for the available capabilities. Owners can manage history alongside sharing.

Use the route audit above. Own the shared navigation, Settings sections,
safe status and permission controls. Keep the existing admin transport
and permission checks. Accept independent module changes through the same
screen bindings. Remove the Dashboard link to Companion (Decision 4).
In the same PR, update journeys that use that link to open the direct
Companion route. Keep assertions about its outgoing links.
Preserve routes while later slices switch their contents.

**Verify** Compare local owner, private paired viewer and verified host
owner. Test keyboard access, deep links, Back, expired
sessions and forged requests. Verify a viewer never requests an owner
endpoint, including on a direct Settings link or a hidden tab. Verify
Dashboard has no Companion link and the separate shortcut still works.

### Slice 5: Restore the full Timeline and Running experience

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

Mockup: [Dashboard desktop Timeline](mockups/one-dashboard/5.html)

**Outcome** The desktop Timeline renders live and recorded evidence
(Decisions 1 to 3). Running remains one action away.

Start with authorized synthetic fixtures. Feed `app/shared/timeline/` and
`app/client/timeline/` through a capability-aware input. Reuse the shared
range, selection, grouping, axis, bars, phase precedence and inspector.
Handle references without plan summaries as project-level
work. Preserve exact keys and independent reporting-source filters across
Timeline and Running. Do not construct a fake local checkout.

- Keep the existing 30m, 2h, 6h and 24h choices and add 72h for shared
  history. Preserve local All. Start at 6h for shared work and remember
  the chosen range in page memory. Offer 72h directly when the current
  window is empty but earlier records exist. Support zoom, pan, follow Now, time zone,
  By plan, Flat, merged visibility, Status and Plan coloring. Use existing
  progress pips only with a known denominator. Report observed concurrency
  from verified timed intervals. Never represent unknown time as zero.
- Keep status and range controls above aligned lanes, with the selected
  work inspector on the right at the reference desktop width.
- Show exact totals or “Nothing is running” only with complete current
  coverage. Otherwise show verified work and the missing source or reason.
  Keep recorded data visible during PC downtime until expiry. Distinguish
  no matches, no history recorded, limited history, permission off, stale
  source, and an unreachable or unverified viewer channel.

**Verify** Compare the 1425 × 900 desktop result with the original Atlas
screenshot and the existing desktop journey. Test the selected `sync/3`
inspector, task expansion, Flat, 72h, zoom, keyboard access, focus
restoration, an expired selection, mixed coverage and history off.
Recheck local Dashboard behavior. At narrower widths, smoke-test existing
route access and navigation without a separate design target.

### Slice 6: Complete shared views and verify the rollout

- **Status:** proposed
- **Depends on:** Slice 3, Slice 4, Slice 5

**Outcome** Plans and the remaining modules use the same Dashboard with
the evidence and actions available to the signed-in person.

Complete the route audit, removing remaining alternate Dashboard bindings.
Use the existing Plan, Slice, List, Board, Graph, Needs you, Quota and
Insights components and supported empty states. Keep missing capabilities
local. Document the staged procedure, limits and recovery.

**Verify** Extend `receiver-combined.spec.ts` and the synthetic receiver
demo. Run two publishers, two paired viewers with different grants, and
multiple projects. Include duplicate labels, source loss, no shared plans,
failed renewal, removal, restart and recovery. Compare route behavior with
the local journeys. Verify that the same VPS Dashboard shows both sources
when opened from either PC. Open Companion on the VPS directly and exercise its existing
outgoing links. Confirm its feeds are unchanged and it never requests
Timeline history. Measure transfer,
memory, request budgets and live update latency at maximum supported load.

### Slice 7: Restore the original Companion phone presentation

- **Status:** proposed

Mockup: [Original Companion phone study](mockups/one-dashboard/7.html)

**Outcome** Companion matches the supplied original phone mockup using
the evidence available to paired viewers (Decisions 4 to 6).

**Changes for members** Running and Needs you use compact stacked cards
with project, status and age in their headers, attention badges, a dark
navy surface and sticky four-tab navigation.

- Follow the supplied phone study reference and its synthetic fixtures
  in app/demo/phone-plans.ts and app/demo/inbox.ts. Reuse existing phone
  card, filter, icon and navigation styles where practical.
- Retain Running, Plans, Needs you and Quota, the project filter, source
  context and connection indicator. Filter by source only where existing
  authorized evidence identifies it.
- Preserve partial coverage, independent expiry, last-known labels and
  the existing source-computer instructions for replies.
- Retain the current actions and permissions. A historical Timeline in
  Companion and replying there would require separate feature decisions.
  Keep existing outgoing links into Dashboard.

**Verify** Compare synthetic Running and Needs you at 390 × 844 with the
linked reference. The original is a composite image without an exact viewport. Exercise current, partial, sleeping, expired,
sharing-off and disconnected states. Check large text, 44-pixel touch
targets, sticky navigation, project filters and direct bookmarks.
Verify that Companion does not request history or viewer write access.

## Separate rollout

1. Before any operator change, test packaged 4.3.1 and candidate endpoints
   in isolated fixtures in both upgrade orders. Confirm old feeds, old
   browser tabs, upgrade-required states and rollback with new permission
   records present. Define a safe restore or migration before downgrading
   any strict state reader. Never restore revoked access.
2. After separate release and deployment authorization, update the private
   host first with history off. Verify the existing shortcuts, owner
   isolation, local Dashboard and live reports. Update one publisher,
   then the other. Stop on regressions and preserve the last working setup.
3. Only after explicit scope and audience consent, try one project and
   viewer. Check 72h, live jobs, source loss, expiry and withdrawal on
   desktop. Expand only to confirmed scopes. On failure withdraw affected
   scopes, verify clearance and preserve independent grants. No operator
   action is part of this plan draft.
