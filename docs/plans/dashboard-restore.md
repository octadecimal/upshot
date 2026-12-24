# Restore Dashboard and enrich Companion

**Status:** complete
**Area:** Dashboard
**Follows:** [One Dashboard with the Retriever module](one-dashboard.md)

Requested Dec 22, 2026. All nine slices were picked in [#358](https://github.com/octadecimal/upshot/pull/358) and have merged.

[Planning index](../plans.md)

**Goal** At the same Dashboard address, see how far a plan has come, read
what each slice does, follow the chain holding up a build and inspect the
work happening now, with the density and interactions of the original.
On a phone, see immediately which work needs you, what to do and where,
then catch up on what changed since the last visit.

## Why

A comparison at `8892084f` used the actual `v3.5.0` page in
`assets/work-dashboard/` and the 4.4.0 Dashboard in receiver demo mode.
With the same seven slice keys and states, the original Graph displayed
eight arrows. The receiver displayed a notice and seven rows of keys.
Its Plan tab also rendered List. At 1425px and 2000px wide the 4.4 Board
measured 1018px and 1593px beside a 352px inspector. Both widths grew
with the viewport. The original gave the board 111px more at each size,
and still left space below a short plan. The comparison shows lost width
and missing content, without establishing a fixed width cap as the cause.

`app/server/machines/summary-source.ts` reduces the parsed project to keys
and states. Both the current summary and saved plans omit the other fields
by design. `summaryPlanRows` fills in placeholders and `GraphScreen` always
returns a list on the receiver. Timeline titles cover recorded work only.
CSS alone cannot recover the graph. Copying the retired page would lose
the 4.x data, permissions and navigation.

The local 4.4.0 demo also lost context. With All plans selected, opening
`sync/3` in Timeline and switching through Board, List and Graph kept the
slice. Choosing Plan then showed “No plan is open”.

## Decisions

1. Retain the 3.x look for the 4.x Dashboard (user, Dec 22, 2026).
2. Leave Companion alone (user, Dec 22, 2026). Superseded by Decision 9.
3. Use the approved [Timeline and shell study](timeline-redesign.md#decisions)
   R2 with the [4.x amendments](dashboard-4.md#what-carries-over-from-the-timeline-redesign)
   (user, Dec 19, 2026). Keep the desktop Dashboard, Retriever, shared
   history and local access in [One Dashboard](one-dashboard.md#decisions)
   (user, Dec 21, 2026).
4. Show rich plan and slice information by default for approved projects,
   their selected source and existing permitted viewers. Keep an opt-out.
   Full documents, paths, PR details and comments stay out of the plan
   feed. Decisions 6 and 8 add the associated PR and checks separately
   (user, Dec 22, 2026).
5. Use the approved interactive restoration study, including its seven-
   and twenty-slice states and Plan outline (user, Dec 22, 2026).
6. Show CI status for slices using GitHub's API, including when a build
   coordinator stops reporting (user, Dec 22, 2026).
7. Show how many subagents are running (user, Dec 22, 2026).
8. Treat the private network as trusted. Use existing access and reliable
   project information automatically. Avoid repeated setup and approvals
   (user, Dec 22, 2026).
9. Bring the same rich information to Companion. Give priority to work
   that cannot continue until the user acts (user, Dec 22, 2026).
10. Offer phone notifications for confirmed blockers as soon as they
    arise. Start quiet hours off and never repeat an alert after the user
    acts (user, Dec 22, 2026).

11. Qualify saved, partial and unavailable activity and plan evidence. Keep
    a dated binding quota visible until verified expiry. Resolve slices by
    exact scope and the reader's plan key, preserve the previous view and
    selection through Back, and use the measured sticky header inset for
    scrolling and panel positioning ([#362](https://github.com/octadecimal/upshot/pull/362)).
12. Negotiate each publication independently by feature and version on
    workspace channel 4 and preserve earlier payloads. Use a device-filtered
    detail index and one opaque project revision for progress and graph
    edges. Current details follow summary permission, and saved details also
    require the saved-plan audience ([#364](https://github.com/octadecimal/upshot/pull/364)).
13. Use one complete, permitted plan revision per project. Withdraw details
    and reject late reads when the exact scope or permission changes. Expire
    check and child proofs independently of retained plans. Qualify totals
    when a verified child cannot be attached to an exact running row
    ([#370](https://github.com/octadecimal/upshot/pull/370)).
14. Treat verified counts as lower bounds when coverage is incomplete. Show
    a definite zero only with verified complete coverage
    ([#361](https://github.com/octadecimal/upshot/pull/361)).
15. Show current-head GitHub checks only for explicit slice bindings.
    Keep check results, CI waits and historical green milestones distinct.
    Dashboard results grant no delivery authority. Keep the PR capability
    independent and retain only approved bindings and audiences across
    receiver restarts, subject to current source, access and the 24-hour
    open-confirmation deadline ([#367](https://github.com/octadecimal/upshot/pull/367)).
16. Count a human blocker only when its current owner confirmed the exact
    unresolved member action within one minute. Keep action evidence
    distinct from review, CI and dependency waits. Transfer within existing
    question access and require the matching owner and revision for pickup
    and continuation ([#366](https://github.com/octadecimal/upshot/pull/366)).
17. Distinguish interrupted coverage from stale but comparable observations
    and keep authorized CI history after a live binding ends. Preserve the
    original catch-up audience and check current grants on every read.
    Signal confirmed blockers across filters and label a stale request as
    last known without asking for a reply ([#372](https://github.com/octadecimal/upshot/pull/372)).

## Proposed design

Keep the typed application and one set of Dashboard views. Match the
user's 4.1.0 screenshot and Decision 3 for the single header and Timeline.
Keep Plan as the fifth view alongside the four in R2. Use the tagged
runtime below the header for List, Board, Graph and their sticky details,
with Decision 5 for the restored views and shared Plan outline.

Extend the [existing snapshot exchange](receiver-dashboard-companion.md#shared-snapshot-contract)
with one versioned plan detail publication for both views. This
narrowly revises [One Dashboard Slice 6](one-dashboard.md#slice-6-complete-shared-views-and-verify-the-rollout)
for permitted fields. Leave the short summary and saved plans v1 intact.
Do not copy documents to Retriever, infer edges from activity or broaden
the independent history permission. Keep Companion's phone layout,
read-only behavior, links, shortcuts and routes. Preserve legacy feed
shapes and bytes for identical inputs. Use the new reads alongside them.

Decision 4 extends the trusted opt-out approach in
[One Dashboard Decision 7](one-dashboard.md#decisions) to structured plan
details. Reuse plan permissions independently of history. An upgrade of
both ends will expose additional content to already permitted viewers.
Explain that change and the opt-out before rollout.

Decision 6 adds a separate GitHub reader. Only Slice 6 uses a repository
and pull request number for lookup. They stay out of the plan publication.
CI and subagent counts are independent of plan refresh and history.

Slice 8 proposes a short catch-up after urgent actions. Slice 9 lets each
paired device opt into alerts. Companion remains read-only for work.
Phone replies and approvals stay out of scope.

### Comparison fixture

Use a disposable Atlas project with one plan, Offline maps (`offline-maps`).
The order is 1, 2, 3 (merged), Aa and 5 (in progress), 6 (proposed) and
7 (authorized, blocked). Give each a readable title and outcome. Aa is
“Cache the walking route” with merge after testing. Draw prerequisites
toward their dependents. The eight edges are 1→2, 1→3, 2→Aa, 3→Aa, 3→5,
5→6, Aa→7 and 5→7. These are test facts only.

For each changed desktop view, put paired reference and implementation captures in
the slice PR at 1280×800, 1425×900 and 2000×739 with matching data, scope
and selection. Include local and receiver results and explain differences.
Check long labels, dense projects, empty results, zoom, keyboard focus,
screen reader names, contrast and reduced motion. Verify routes and sheets
at 390px with 44px touch targets. No page-wide horizontal overflow.

## Slices

Slices 1, 2, 3 and 5 can start together. They own the shell, plan
sharing, workspace and subagent evidence respectively. Slice 2 supplies
the negotiated channel for GitHub associations and action updates in
Slices 6 and 7. Use typed fixtures for the views. Slice 4 integrates
the desktop views and shared reads. Slice 8 combines those reads with
Slice 7's actions in Companion. Slice 9 can start alongside Slice 8 once
Slice 7 supplies confirmed action transitions.

### Slice 1: Restore the compact header and Timeline

- **Status:** merged in #362
- **Merge:** on green

Both hosts use the compact header and the existing interactive Timeline with
the approved phase colors. Running shows verified subagents as a subset when
that evidence is available. The Plan tab opens a selected slice in its own
project and plan. [Comparison captures and verification](https://github.com/octadecimal/upshot/pull/362)

Rules:

- Show shared activity and plan counts only from permitted evidence.
  Qualify cached, incomplete and unavailable coverage.
- Resolve the selected slice to its exact owner and the reader's plan key.
  Keep the previous view and selection available through Back.

### Slice 2: Share a bounded plan snapshot with approved Dashboard viewers

- **Status:** merged in #364
- **Merge:** on green

Approved Dashboard viewers can read plan and slice titles, short summaries
and dependency details from one complete default-branch read. Settings →
Machines explains who can see the excerpts and lets the source owner turn
them off for each project without changing other feeds.

Rules:

- Negotiate each new feature independently on workspace channel 4. Keep
  history on channels 3 and 4 and leave older messages unchanged.
- Use the device-filtered plan detail index and fetch the project by its
  opaque revision. Resolve progress and graph edges within that one read.
- Current access follows summary permission and expires within a minute.
  Retained access also requires the saved-plan audience and ends within
  72 hours of that read. Honor the source project's opt-out for both.

### Slice 3: Restore List, Board, Graph and the plan inspector

- **Status:** merged in #363
- **Merge:** on green

Restored compact List, Board and Graph views and a 268px inspector for
plan progress, verified waits, and selected slice details. The receiver
has a project overview and a source-ordered Plan outline. The synthetic
seven- and twenty-slice examples exercise the rich receiver presentation
while the existing receiver feeds still carry keys and states.

**Changes for members** Read titles where plan details are available,
follow a slice across views and inspect an outline of its shared plan.

Rules:

- Keep the graph's arrow directions, keyboard traversal and textual
  dependencies in sync. Preserve merged prerequisites in a scoped plan.
- Show known blockers before plan progress in the inspector overview.
  Keep selection across views and expose controls to close the selection
  or hide the inspector.
- Treat readiness, dependencies, checks and subagents as separate
  evidence. Show unavailable facts explicitly for keys-only feeds.

### Slice 4: Connect the shared views to the approved source

- **Status:** merged in #370
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2, Slice 3, Slice 5, Slice 6

The private Dashboard reads approved plan titles, excerpts and dependencies
in the picker and workspace. Current check outcomes and verified child
attempts update independently. [Captures and verification](https://github.com/octadecimal/upshot/pull/370)

**Changes for members** Open shared plans and follow their real dependencies.
When details are withdrawn or unavailable, the Dashboard explains why and
keeps the keys and states it can still read.

Rules:

- Use one complete, permitted plan revision per project. Prefer current
  over retained reads and fall back to a newer contradictory summary within
  the same class. Use the chosen read time and resolve edges within that copy.
- Discard details on expiry, source or access changes, and logout. Revalidate
  on reconnect and discard late reads from superseded scopes.
- Keep GitHub checks, generic waits, and child proof independent of plan
  retention. Attach a child only to its exact running row and qualify the
  project count when coverage is incomplete.

### Slice 5: Count verified running subagents

- **Status:** merged in #361
- **Merge:** on green

Added live child execution evidence to the local Dashboard and paired
receiver reads. Coordinators can attest to an exact running child even
when T3 discovery filters it out.
Verified the installed Windows CLI's field projection and exercised synthetic
list and show responses. Live disposable child JSON remains unverified.

Rules:

- Count distinct, verified execution attempts while their proof is fresh.
  Pending, waiting, stale and contradictory evidence cannot confirm a child.
- Use the project count and coverage for badges. Attach a task flag only
  when the exact active work row matches. Zero needs complete evidence.
- Keep child evidence within existing project grants and give existing live
  activity priority. Older peers keep their original feed.

### Slice 6: Follow GitHub checks while the source PC sleeps

- **Status:** merged in #367
- **Merge:** on green
- **Depends on:** Slice 2

Build and Deliver associate registered slices with verified GitHub pull
requests. Dashboard and the private receiver read the current head, show
check runs and commit statuses, and distinguish stale source readings
from direct observations.

Rules:

- Display current-head GitHub checks only for an explicit slice binding.
  Treat checks, CI waits and historical green milestones as separate
  evidence. Dashboard results never authorize delivery.
- Keep the PR capability independent of legacy feeds. Retain only the
  approved binding and audience across receiver restarts, subject to the
  selected source, current access and the 24-hour open-confirmation deadline.
- Honor the source's plan detail opt-out. Keep credentials on the reading
  host, reject redirects and discard results after head or access changes.

### Slice 7: Identify work that needs a human decision

- **Status:** merged in #366
- **Merge:** on green
- **Depends on:** Slice 2

The original inbox item now carries an explicit action request and its
reply lifecycle. The receiver reads these requests over a separate
negotiated lane with bounded updates and fresh confirmations. The
Dashboard and Companion show the request, its owner and its exact
revision under the existing question grants.

**Changes for members** Requests to test, decide or approve show who
needs to act, what is waiting, why and where to respond.

Rules:

- Count a request once by project and action handle, even if it covers
  several slices, appears in the legacy feed or moves between sources.
- A current blocker requires an explicit member action and a successful
  confirmation less than a minute old. Keep last-known evidence within
  its original lifetime when a source read fails or skips it under load.
- Keep the legacy question stream and approval rules. An explicit
  transfer needs an approved destination and its adoption before the
  current source closes its question. Reject superseded epochs and revisions.
- Separate answer, pickup and continuation. A pending answer stops
  asking for action. A matching source event confirms pickup or resumption.

### Slice 8: Put blocked work first on the phone

- **Status:** merged in #372
- **Merge:** on green
- **Depends on:** Slice 4, Slice 7

Companion leads Running and Needs you with confirmed member blockers.
It uses permitted plan details for titles, summaries and dependencies, and
keeps CI, waiting work and verified subagent evidence separate. The receiver
adds a bounded read-only catch-up list. [Captures and verification](https://github.com/octadecimal/upshot/pull/372)

**Changes for members** See what needs you before other work. Catch up on
shared changes and open permitted plans, dependencies and check details
from the phone.

Rules:

- Count a blocker once by project and action handle. Only a fresh,
  explicitly blocking member request belongs in the urgent count. Keep
  generic questions, waits, failed checks and stale reports separate.
- Reuse the Dashboard’s permission checks and reconciled plan revision.
  Link to exact permitted work or give directions to the source conversation.
- Keep up to 24 hours of scoped change observations in receiver memory.
  Recheck the original audience and current grants on every read. Retain
  authorized check changes across PR closure and purge entries on
  revocation. Disclose gaps when observations are lost. Store only an
  opaque position per viewer and project in the browser. Viewing changes
  leaves work records intact.

### Slice 9: Alert a phone when work is blocked on you

- **Status:** merged in #371
- **Merge:** on green
- **Depends on:** Slice 7

Paired viewers can enable alerts under Companion’s Receiver screen.
The private receiver checks current grants and confirmed requests before
delivery and again when a notification opens Needs you.

**Changes for members** Turn on alerts once per device in Companion.
Quiet hours are optional and off by default. Before opting in, see that
delivery uses the browser's external push service. Upshot stays private.
Delivery may be delayed or missed and a sent alert cannot be recalled
reliably.

Rules:

- Only Enable alerts starts a subscription. Keep delivery off in demos.
- Keep existing blockers in Needs you without sending alerts on opt-in.
  A push endpoint belongs to one pairing at a time.
- Send a generic alert with a random reference. Never include work
  details, log subscription secrets or follow push service redirects.
- Claim each device’s delivery before dispatch. An edit or transfer alone
  never repeats an alert. Never retry an uncertain delivery.
- Check quiet hours in the selected time zone. Recheck that the request
  still blocks this viewer after deferral. Opening an alert never answers it.
  Label a stale but authorized request as open at last report.
