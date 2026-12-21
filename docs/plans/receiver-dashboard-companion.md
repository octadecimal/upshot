# Receiver dashboard and companion

**Status:** proposed

Requested Dec 20, 2026, after reviewing receiver workspace R2. This is a
plan only. No slice is authorized. Merging this plan starts no build and
authorizes no deployment, DNS, certificate, service or sharing changes.

[Planning index](../plans.md)

**Goal** Open the full dashboard on either computer for detailed work, or
choose a quick overview on a computer or phone. When both PCs stop reporting,
a private VPS can still answer and explain what was last known, when it was
read and what is missing.

## Why

[Cross-machine activity](cross-machine-activity.md) already combines reports.
The `app/server/receiver/view.ts` starts without a
checkout, plan versions, dependency edges or milestones. It joins current
work and waits, plus an optional summary. The `app/client/shell/index.tsx`
hides the desktop bar on this listener and redirects every route to Running.
Pointing another name at it today would still lose the route to Timeline.

The `app/shared/plan-summary.ts` permits keys and
states for one selected source. Its in-memory tree clears on a failed read
or after one minute. `app/shared/activity-report.ts` can
supply a current assignment with a start time, or a sample without one.
Neither feed supplies a historical task log, question text or quota windows.
A desktop layout alone cannot close those gaps.

## Decisions

1. Keep the full desktop experience on both desktop and laptop, including
   navigation, existing views, Timeline and local functionality. The existing
   personal HTTPS shortcut and the additional dashboard address must open
   that experience directly (user, Dec 20, 2026).
2. Offer the companion on desktop as well as phone. Give it a friendly HTTPS
   subdomain of its own. Make both destinations selectable and bookmarkable.
   Separate URLs are acceptable. Chrome standalone launch is optional
   (user, Dec 20, 2026).
3. Use receiver workspace R2 at both widths for the companion only. Its wide
   layout is the quick overview. Keep the existing full dashboard design for
   drill-down (user, Dec 20, 2026).
4. Keep the receiver reachable independently of the PCs. Show read-only
   Running and receiver health, with Plans, Needs you and Quota according to
   separate permissions. Keep administration behind verified SSH access.
   Exclude remote actions and queued replies (user, Dec 20, 2026).
5. Expire last-known plan summaries after 72 hours, outstanding questions
   after 24 hours and each quota window at its next reset or 24 hours,
   whichever comes first. Measure from the original successful source read.
   Preserve live deadlines. Clear on known revocation and never expand an
   existing permission retroactively (user, Dec 20, 2026).
6. On a phone, when neither PC reports, lead with activity unknown. Follow
   with Needs you only for an authorized, unexpired question open at the
   last report. Otherwise put available plans next. Distinguish absent
   reports, an unreachable receiver and sharing off (user, Dec 20, 2026).
7. Make the last-known workspace a real opt-in feature. Each new feed needs
   explicit permission on both the source and receiver. This planning
   request changes no live grants (user, Dec 20, 2026).
8. The friendly companion URL may redirect. The address bar may show the
   private Tailscale hostname after landing (user, Dec 20, 2026).

## Proposed design

The paths, hosting arrangement, data handling and division of work below
are proposals. Keep operator names and addresses in private configuration.
Use synthetic names here and in tests.

### Two destinations

| Entry | Proposed landing after private HTTPS verification and viewer pairing |
| --- | --- |
| Existing personal shortcut after verification and additional dashboard alias, e.g. `dashboard.example` | Full dashboard at `/plans`, with Timeline in the usual navigation |
| Configurable companion subdomain, e.g. `companion.example` | Companion at `/companion`, opening Running in its responsive layout |
| Direct bookmarks | The requested full or companion view, including `/timeline` |
| Local dashboard on either PC | Its existing authenticated experience, usable independently of the VPS |

Propose one private, redirect-only HTTPS endpoint separate from the
receiver's Tailscale Serve mapping. It maps each configured name to a fixed
path at the verified private origin. A DNS record alone cannot select a path.
Keep operator names, certificates and routing private. The endpoint's host
and configuration remain proposals. It must work while both PCs are off.
Keep the personal shortcut at its current target until the operator checks
where it goes and approves any cutover. Direct bookmarks remain useful but
cannot satisfy missing friendly addresses.

### What the full dashboard can show

| Area | Proposed receiver behavior | Where to go further |
| --- | --- | --- |
| Project and plan pickers, List, Board, slice detail | Browse approved projects, keys and states where supplied. Match live work by exact keys. | The source PC has checkout versions, titles and detailed slice text. |
| Plan and Graph | Show the available summary and explain missing document or edge data. | Open the local reader for prose, comments and the dependency graph. |
| Timeline and Running | Inspect current verified work and explicit waits, including the reporting machine where known. Keep unknown times unknown. | Open local Timeline for recorded history, past phases, Git milestones and richer inspection. |
| Needs you and capacity | Show only independently permitted evidence with its age and source. | Use the original PC for replies, private questions, reader controls and current local readings. |
| Insights and Settings | Explain coverage and where the corresponding feature lives. Show only safe viewer health. | Use local Insights and Settings on the PC. Receiver management stays on the owner channel. |

Preserve the real desktop shell and working navigation at the shortcut.
The table proposes how to handle gaps in receiver data. It does not approve
removing functionality from either PC or claiming full data parity. Provide
an explicit **Open on this PC** route with instructions to run
`upshot dashboard` on the relevant machine and select the project and view.
Use the existing local authentication flow. Never probe loopback from the
VPS page or transfer a session, sign-in link or command key. If a view
requires richer shared data to meet acceptance, record the unresolved
requirement for review. History export, full documents and additional fields
need separate source coverage and consent.

### Last-known data

Keep current activity and the existing short-lived summary unchanged.
Propose three independently negotiated snapshot feeds over the authenticated
machine channel. Start each off. As a proposed default, require per-browser
approval. The source owner offers a scope, the receiver owner selects paired
viewers and the source owner confirms the final audience before publication.
Pairing alone confers no snapshot access. Existing permissions keep their
original scope, including the one-minute summary's separate audience.

### Shared snapshot contract

Slice 1 defines the common types and deadline rules. Slice 1a alone owns
the durable approval store and generation changes. Use the same contract
for all publishers, the receiver and both views.

| Feed | Scope within a pinned machine relationship | Expiry from original successful read |
| --- | --- | --- |
| Saved plans | Active grant, both project generations and selected summary source generation | 72 hours |
| Open questions | Active grant, both project generations and reporting source | 24 hours |
| Quota | Independent machine permission, receiver-selected pool, window and authoritative source | Earlier of the next known reset and 24 hours. With no reported reset, 24 hours and a visible “Reset unknown” |

Bind the scope to the disclosure version, approval revision, audience and
receiver-issued generation. Invalidate stale permissions on a scope change.
Require a fresh generation and a new successful read for replacement or
expansion. Check the current approval before export, acceptance and each
viewer delivery. Scope withdrawal clears only affected data. A removed
viewer immediately loses access without interrupting other approved viewers.
Use the earlier of source and receiver time for the start of the deadline
within the accepted skew. Reject excessive skew. Receipt, retry, a failed
refresh and reconnect never extend a deadline.

Propose storing only the latest successful snapshot per approved scope in
bounded receiver memory. It stays available to authorized viewers when both
PCs are off, even after a page reload. A receiver restart loses all copies.
Show unknown until fresh evidence arrives. Decision 5 sets maximum ages.
Persist only the permission and withdrawal records needed to enforce those
choices across restarts. Disk-backed snapshots would need a separate design
for deletion, recovery, rollback and backups.

The implementation would let operators opt in after installation. All
verification here uses disposable identities and synthetic inputs through
the product interfaces. No build, upgrade or test should grant access to
an operator's data.

## Slices

Slices 1 and 5 can start together. After Slice 1, the approval store (1a),
publishers (1b–1d), viewer routes (2) and demo data (2a) can proceed in
parallel using the real contract with disposable inputs. Slice 1e connects
both owners to the publishers. Slice 2 owns all shared routes and navigation.
Slices 3 and 4 supply Timeline and the companion through those routes.
Slice 6 checks the integrated browser journeys. This work does not depend on
changing T3 checkout discovery. Each slice documents behavior in the
[dashboard guide](../work-dashboard.md) and updates [privacy](../../PRIVACY.md)
and its date when the data or service boundary changes. Use temporary homes,
fake clocks, synthetic identities and stubbed external calls throughout.

### Slice 1: Distinguish live coverage from last-known data

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** The sender and receiver can exchange bounded, versioned snapshots
and serve a viewer-specific description of coverage, with independent
deadlines and reasons for missing data (Decisions 4–7).

- Build on receiver sections and the client's expiry clock. Distinguish
  complete, partial and unknown activity by expected source. Only complete,
  current coverage can establish zero. Show last authenticated contact
  separately from last successful read. Silence cannot prove sleep. Map
  incomplete discovery, including pending or indeterminate checkout checks,
  to partial coverage. Keep verified rows visible and avoid exact totals.
- Check viewer access before projecting any field. Derive health only from
  permitted source labels, contact, read status and feed availability.
  Exclude topology, grants, codes, owner state and private diagnostics.
- Implement the [shared contract](#shared-snapshot-contract) with strict
  wire and view schemas, record and byte limits, one approval lookup
  interface and a common publication interface. Negotiate independently of
  activity and the existing summary. Reject unknown fields and unsupported
  peers. Default to denied until Slice 1e connects the authority checks.
- Serve private snapshots through a viewer-scoped read channel. Recheck
  access on initial load, updates and reconnect. Never put the unfiltered
  payload into the shared section stream. Invalidate visible state on
  withdrawal and update open pages even without a new source report.
- Accept only complete successful replacements within scope. A newer empty
  question set clears prior questions. A failed read marks coverage unknown
  without renewing a saved copy. Reject older generations, replays and
  implausible clocks. Apply Decision 5 even after reconnect, browser
  suspension or a clock change.
- Clear affected copies on expiry, source replacement, known withdrawal or
  project removal. A disconnected sender's withdrawal can only be known on
  contact. Enforce the original deadline meanwhile. Clear viewer state on
  sign-out or removal without deleting another viewer's authorized data.
- Enforce a receiver-specific exclusion in
  `app/client/data/saved.ts`. Its `listData` filter strips
  short summaries but otherwise permits project, inbox and quota data in
  `localStorage`. Skip both restoration and saving of receiver workspace
  data, delete legacy receiver copies of `upshot.last-data` before first
  paint and keep private payloads out of service worker caches and logs.
  Preserve the existing PC cache policy.
- On receiver loss hide all prior Running rows, counts, source details and
  snapshots in both views, even before live expiry. Show unreachable until
  the viewer and fresh state are verified. A reporting gap with a connected
  receiver still allows authorized last-known data.

**Verify** Use fake clocks just before, at and after all deadlines, including
two quota resets, stale retries, a failed read, a successful empty read,
withdrawal during disconnection, restart and delayed packets. Test mixed
permissions and partial discovery with two viewers. Seed a legacy browser
copy, disconnect mid-report, reload offline and inspect storage and rendered
content. Verify the PC cache still works. Prove older peers still
use the one-minute summary contract and an absent authority check denies
publication and reading.

### Slice 1a: Approve and withdraw snapshot sharing

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** Owners can review and withdraw each independent permission
through the existing authenticated management surfaces (Decisions 4, 5 and 7).

**Changes for members** Settings → Machines on the source PC and the
SSH-backed receiver owner page show the fields, destination, source,
eligible viewers, retention and consequences of withdrawal. Preserve the
terminal recovery path. Keep unavailable feeds disabled until connected.

- Implement Slice 1's approval interface and scope types in one durable,
  versioned, default-off store on each end. Own generation issuance,
  invalidation and withdrawal acknowledgements here. Require the source
  offer, receiver selection and source confirmation described above.
  Show pending, active, incompatible and withdrawal-pending states. Check
  the reviewed settings revision on writes. An old peer, stale selection
  or changed disclosure cannot silently inherit approval.
- Record approved viewer identities per scope. New and re-paired browsers
  start outside that audience. Explain the audience at both ends.
  Let the receiver owner map approved offers to an allowance and choose
  one authoritative source per pool and window. Compare the previous
  generation when switching. Retire the old source and clear its reading
  atomically. Never fail over to another PC without approval.
- Let either owner revoke independently. Stop local publication immediately,
  persist offline withdrawals until acknowledged and reject older revisions
  after restart. Receiver withdrawal invalidates the affected permission
  immediately. Retire approvals on relevant source, grant or machine
  replacement. Removing one viewer leaves other viewers' access intact.
  Do not allow unsupported downgrades to restore retired permissions.

**Verify** Exercise the real owner controls against disposable stores with
stub peers. Test upgrade with old grants, one-sided consent, concurrent
edits, independent toggles, changed disclosure, removal and re-pairing,
offline withdrawal and restart. Reject all owner operations by a viewer.

### Slice 1b: Retain approved plan summaries

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** The selected source can publish a separately authorized
last-known plan tree through Slice 1's authenticated snapshot interface
(Decisions 4, 5 and 7).

**Changes for members** An approved project can keep showing its last
successful plan read after the short-lived summary disappears.

- Reuse the selected source's verified default-branch read and summary
  allowlist. Require the existing summary permissions plus explicit
  retention consent. Start with a successful read after activation. Never
  promote a prior short-lived tree. Keep titles, text, paths, links,
  branches, worktrees and dependency edges local.
- Project the latest complete keys and states with source, original read
  time and expiry. Distinguish a failed refresh from a successful empty
  tree. On a source switch or withdrawal of base summary permission,
  remove the retained tree. Withdrawing only retention leaves permitted
  short summaries intact.

**Verify** Feed synthetic Git reads through the source and receiver. Check
one-minute expiry with and without retention, failure, empty replacement,
the 72-hour boundary, late messages from a replaced source and independent
activity coverage.

### Slice 1c: Share outstanding questions

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** The source can publish its current open questions for one
approved project through Slice 1's scoped replacement interface
(Decisions 4–7).

**Changes for members** Authorized viewers can read a question as it stood
at the last report and see which PC to return to for the conversation.

- Read the source inbox under the exact project identity. Disclose that
  question text and detail may contain sensitive information. Propose
  bounded plain text, optional detail, asked time, optional plan and slice
  keys and a scope-local identifier and revision. Exclude prior text,
  answers, options, comments, session IDs, links to sessions and raw chat.
  Render untrusted text inertly. Never interpret a wait as a question.
- Read after approval, refresh on changes and periodically while enabled.
  Use the time of a successful inbox read, never the send time. Replace the
  open set per source and project. An answer, dismissal or withdrawal
  removes the item on the next successful report. Explicitly publish an
  empty set when the last question closes. Do not expose reply endpoints.

**Verify** Exercise open, revised, closed, empty, oversized and failed reads
through the real inbox adapter. Check two sources, another project with the
same plan key, malicious text, expiry at 24 hours and no reply data or
actions even for questions answerable locally.

### Slice 1d: Share individual quota windows

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** A PC can publish permitted windows from its existing quota
readers through Slice 1's authenticated interface (Decisions 4, 5 and 7).

**Changes for members** The receiver can show remaining percentages with
their observation times, source and reported reset. Local reader settings
stay on the PC.

- Require independent permission for the selected source and pools. Share
  only a safe provider label, opaque pool reference, window, percentage,
  original observation time and reset. Exclude account identifiers, costs,
  credentials, reservations, raw responses and diagnostics. Never start
  a reader or trigger a provider request to populate the receiver.
- Use successful observations after approval. Re-reading stored values
  cannot refresh them. Keep a single designated source for each shared
  allowance and window. Do not merge by provider label, add duplicate
  allowances or feed received data into routing. Follow the shared deadline
  for a missing reset. Reject malformed reset times and those at or before
  the observation. Hide readings whose reset has passed. Clear contributions
  on reader disable or scope removal.

**Verify** Exercise the reader adapter with synthetic records, including
two independent windows, duplicate reports, another pool with the same
provider, a source switch, reader failure and disable. Test known, absent
and contradictory resets, the unknown-reset state and 24-hour cap.
Prove a project grant alone yields no quota.

### Slice 1e: Connect owner approval to the live feeds

- **Status:** in progress
- **Depends on:** Slice 1a, Slice 1b, Slice 1c, Slice 1d
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** Both owners can approve an individual feed in the installed
product. Either owner can withdraw it independently (Decisions 4–7).
This needs the owner records from Slice 1a and all three publishers to
verify isolation and revocation over the real channel.

**Changes for members** Compatible peers offer the three opt-ins. Existing
installations continue sharing exactly what they already allowed until
owners make those choices.

- Connect both owner surfaces to authenticated negotiation and enforce
  Slice 1a's approval decisions across the shared channel. Reject
  in-flight data after any conflicting change. Remove a withdrawn feed
  from memory and notify affected browsers. Leave unrelated scopes alone.
- Only start publication after both approvals. Refresh while PCs report
  without an open browser. After receiver restart obtain fresh reads from
  still-approved sources. No historical backfill or queued prior payloads.

**Verify** Pair disposable installations and two viewers. Enable one feed
at a time and together through normal controls. Trace synthetic source data
through publishing, receiver validation and viewer reads. Verify no payload
before both approvals, no cross-viewer leaks, immediate receiver withdrawal,
offline source withdrawal on reconnect, restart, incompatible versions,
replay rejection and continued activity. Test with no UI left open.

### Slice 2: Open the full dashboard from desktop shortcuts

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** A paired desktop viewer lands in the full dashboard and can
use its existing navigation at any width. Slice 1's viewer channel supplies
the access and coverage checks for every route (Decisions 1–3).

**Changes for members** The receiver stops forcing desktop links to Running.
The familiar top bar, project picker and view tabs return.

- Own the shared route table, typed links, page fallback and switch between
  views. Replace the blanket redirect with fixed destinations. Use `/plans`
  for the full dashboard, `/timeline` for Timeline and `/companion` for
  the overview. Keep `/running` as a direct Running link. Give companion
  tabs stable child paths. Limit any width-based default to the unqualified
  root. Preserve explicit paths through pairing, reload, Back and rotation.
- Supply the viewer-only route bindings for Slices 3 and 4. Keep Timeline
  accessible with a coverage explanation until Slice 3 adds live marks.
  Activate the two-way companion link when Slice 4 supplies its screen.
  Never direct a member to an unimplemented destination.
- Use the existing desktop components and the coverage table above. Support
  summary-backed navigation, filters and inspection without manufacturing
  local plan versions. Label missing quota resets “Reset unknown” and
  enforce the shared expiry. Keep Timeline discoverable even with no reports.
  Preserve the selected project across views where the receiver identity
  still matches. Fall back visibly if removed. Do not match PCs by label.
- Provide the local path for every capability that needs it. Keep local
  dashboard and PC-paired phone routes, permissions, controls and behavior
  intact. Enforce read-only access on the receiver server even for direct
  requests. Avoid loading owner components or calling unsupported APIs.

**Verify** Exercise shell journeys for both PC profiles, paired and unpaired,
with full, partial and absent evidence. Check every destination in the table,
keyboard navigation, filtered deep links, missing projects, unsupported
writes and receiver loss. Confirm the local reader, inbox, settings and
desktop navigation still work while the VPS is unavailable.

### Slice 2a: Add a synthetic receiver demo

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** The existing demo command can serve receiver cases through
Slice 1's viewer contract with synthetic sources and a controlled clock
(Decisions 3–6).

**Changes for members** Run `node tools/upshot.mjs dashboard serve --demo`
and choose a receiver example from the demo. Keep the existing combined
PC example available.

- Extend `app/demo/index.ts` and the
  `app/server/data/demo.ts` with a demo-only selector.
  Supply a synthetic paired viewer and the same read-only rendering mode,
  stream states and expiry semantics as the private receiver. Never select
  this mode from an untrusted URL on a live server.
- Reproduce R2's six cases with deterministic inputs. Show both PCs live,
  both silent with one open question, none open or expired questions,
  receiver unreachable and sharing off. Simulate loss after verified data
  was visible. Keep scenario controls outside the production screens.

**Verify** Start the freshly built demo in a temporary home. Select each case
through the demo entry and assert the viewer responses, deadlines and
connection state. Confirm no real registry, reader, pairing, Serve rule or
network access. Slice 6 verifies navigation through the finished views.

### Slice 3: Show supported work on receiver Timeline

- **Status:** in progress
- **Depends on:** Slice 2
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** Timeline uses Slice 2's guarded route and selection context to
show current reports and their time coverage (Decisions 1, 4 and 5).

**Changes for members** Open Timeline from the dashboard to inspect current
reported work. The page identifies missing history and points to the
appropriate PC for fuller records.

- Use `app/server/snapshots/sharing.ts` and the
  existing Timeline selection, time window and inspector components. Group by
  exact project, plan and slice where possible. Keep unmatched work visible
  at project level. Preserve concurrent workers and separate explicit waits.
- Draw a current span only with a verified start and current started evidence.
  Show untimed samples as such. Pending work, a plan state, a last-known
  question or a missing report supplies no start, finish or duration.
  Never infer a merge timestamp from a merged state.
- Place an explicit CI, approval or dependency wait at its reported
  transition time only while both the report and wait remain valid.
  Respect resets for the owning source and run. Other transitions inform
  reconciliation only. A current report lacks a complete event sequence
  from which to reconstruct historical phases or milestones.
- Remove expired contributions and stale selections. Do not accumulate
  reports into history. Keep the path to local Timeline visible even when
  every source is silent.

**Verify** Test two workers on one slice, a sample without a start, a timed
wait, reset, partial discovery, missing summary and staggered expiry.
Compare Running and Timeline against the same clock. Run existing local
desktop and phone Timeline journeys for selection, zoom, filters, inspection,
milestones and history. In the receiver, verify the missing-history explanation
and the link to local Timeline. Missing history must never appear as zero work.

### Slice 4: Offer the responsive companion

- **Status:** in progress
- **Depends on:** Slice 2, Slice 2a
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

Mockup: [Receiver workspace R2, wide and compact](mockups/receiver-dashboard-companion/4.html)

**Outcome** Both widths use Slice 2's companion route and viewer channel.
Slice 2a supplies the reproducible states for R2 comparisons (Decisions 2–6).

**Changes for members** Choose Companion for a quick overview. Open its
receiver indicator for connection, source and sharing status. Choose the
full dashboard for deeper inspection.

- Follow R2's wide navigation and overview rail, compact bottom tabs,
  project filtering, machine labels, separate waits, plan progress and
  expandable states. Keep source and read times visible. Never turn a wait
  into an inbox question or a plan state into running activity.
- Implement Decision 6 on compact Running. Show an open question once,
  labeled open at last report, without a live badge or reply control.
  Distinguish a valid empty snapshot from expired or unshared questions.
  Skip unavailable plans and explain missing permissions. Show no stale
  counts, private cards or source details when access cannot be checked.
- Use the full dashboard's “Reset unknown” label and expiry for a valid
  quota observation with no reported reset.
- Keep Receiver read-only. Point to the separate owner procedure without
  offering administration. Do not ship the study controls, sample identities,
  simulated clock or setup text. The mockup uses synthetic aliases and a
  generic laptop label. Its two-address note predates the dedicated companion
  shortcut. Decision 2 governs entry and switching outside the study.

**Verify** Compare the result with R2 at matching wide and phone widths,
including the 390-pixel frame, and test around 700 pixels. Exercise both
online, asleep with one open, none open and expired, receiver unreachable
and sharing off. Toggle each synthetic permission independently. Check
focus, keyboard and touch access, text zoom, long labels, filter changes
and the absence of action or queue controls. Include paired captures and
explain any necessary differences.

### Slice 5: Define private shortcuts and optional standalone launch

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** An operator gets a deployable redirect-only HTTPS configuration,
an offline validator and an acceptance and rollback procedure. The fixed
paths in the destination table allow independent testing (Decisions 1, 2,
4 and 8).

**Changes for members** Bookmark either destination or optionally launch
from Chrome where supported. Opening a link or installing the app grants
no access.

- Propose a private, operator-managed web server with a separate listener,
  private name resolution, valid certificates for each alias and owner-only
  access. Supply a concrete configuration template with reserved names and
  test its rendered output in isolation. Leave the receiver's certified
  Tailscale name, exact Serve target, origin checks and runtime probe intact.
- Accept only matching configured TLS and HTTP names and GET or HEAD at
  the root. Return a temporary, non-cacheable redirect to the configured
  canonical origin plus exactly `/plans` or `/companion`. Suppress referrers
  and fragment inheritance. Reject query strings, other paths and arbitrary
  targets. Never derive a destination from request headers. The endpoint
  serves no app or API, proxies nothing and never receives viewer sessions
  or pairing codes from the app. Keep credentials and request data out of
  logs. Never accept an alias as receiver identity or a sender target.
- Validate exact host and path mappings, TLS names, private binding, access
  policy and absence of proxy or catch-all rules before use. Report any
  aspect requiring real host verification as pending. Keep private values
  outside the repository.
- Pair each browser at the final verified origin. Keep viewer, publisher,
  command and SSH-backed owner sessions separate. Never forward authentication
  across origins. Document sign-out, viewer removal and shortcut rollback.
- Check the existing manifest's root start URL, scope and worker behavior.
  Propose a destination-specific launch shortcut where supported. Confirm
  the actual landing after relaunch. If the browser cannot preserve it,
  document the direct bookmark fallback. Never cache private responses for
  standalone use or require installation for ordinary navigation.

**Verify** Exercise the rendered configuration on disposable loopback HTTPS
origins and stub external mapping, probe and launch calls. Reject wrong
hosts, paths, public binds, untrusted forwarding, redirect loops, open
redirects and changed targets. Check the exact Location for each name,
lost trust, unpaired and revoked viewers, normal tabs and standalone launch.
Do not edit real DNS, Serve rules, certificates or services.

### Slice 6: Prove the combined experience and document operation

- **Status:** in progress
- **Depends on:** Slice 1e, Slice 3, Slice 4, Slice 5
- **Merge:** on green

Picked for a build by the user on 2026-12-20.

**Outcome** A repeatable two-PC and phone journey verifies the actual routes,
coverage, Timeline and companion together. It needs the working opt-ins
from Slice 1e and the destinations from Slices 2–5 to exercise authorized
and unauthorized browser sessions end to end (Decisions 1–7).

**Changes for members** The guide explains what works by default, how to
opt in and withdraw, what survives PC shutdown and what needs a running PC.

- Use five fictitious projects across two synthetic computers. Include a
  shared slice with simultaneous workers, a project on one PC only, an
  unresolved plan, a silent source and a project with sharing disabled.
  Check exact project isolation, counts and selection in each destination.
  R2's two-project illustration remains unchanged in scope.
- Run all six receiver demo cases through the normal demo entry at both
  widths. Separately, on each synthetic PC, open both dashboard shortcuts,
  drill into Timeline, switch to the wide companion and back, then open
  the companion subdomain directly.
  Repeat on a phone. Confirm that local dashboards retain the original
  screens and actions. Check that direct viewer requests cannot administer,
  reply, enqueue, start work or change sharing.
- Stop one sender and then both while keeping the receiver running. Reload
  a paired browser after live expiry. First prove the default outcome with
  no saved workspace. Bring the sources back, approve each feed at both
  ends for one test viewer and let real publishers read synthetic data.
  Stop both PCs again. Open a fresh page in that authorized browser and
  check Decision 6 and each deadline. A second paired viewer outside the
  approved audience sees none of those copies.
- Repeat with an unanswered question, a successful empty read and expired
  questions. Lose receiver connectivity, restore it, revoke one viewer and
  restart the receiver while both PCs are off. Confirm unknown coverage
  after restart. Reconnect the sources and verify recovery from fresh
  reads without resurrecting old data or permissions.
- Reconcile the [operator guide](../receiver-systemd.md), dashboard guide
  and privacy disclosures. Include alias prerequisites, capacity checks,
  pairing, trust failure, independent withdrawal, local fallback and rollback.
  Record any unverified hosting or desktop parity gaps before release.
  Keep actual setup, deployment and live grant changes outside this plan.

**Verify** Run the receiver unit tests and affected shell, Timeline, pairing
and companion journeys with temporary state. Check network and storage
traces for excluded data and stale snapshots. Walk through setup and
withdrawal against disposable fixtures. Report simulated coverage separately
from any future operator verification.

## Separate operator acceptance

Passing release checks proves only the packaged behavior and synthetic
configuration. Mark each friendly address unverified until a separately
authorized operator checks it on the actual network.

1. Before changing anything, identify and record the personal shortcut's
   current destination, purpose and restore procedure privately. Check
   control of the names, certificate provisioning, private access, listener
   isolation and capacity. If any prerequisite fails, preserve existing
   routing, report the missing entry and keep direct bookmarks available.
2. Obtain separate approval for the exact endpoint, DNS, certificates and
   service changes. Verify the new names from both computers and the phone,
   the final private origin and path, denial outside the approved audience
   and companion availability with the PCs off. Confirm the full dashboard
   opens with a visible Timeline. Change the personal shortcut only after
   verifying its target and receiving explicit cutover approval.
3. Record each result privately. On failure restore the previous target,
   withdraw only newly applied mappings and configuration, and recheck the
   original shortcut and receiver. Leave missing or failed aliases open.

## Considered and set aside

- Using window width to choose the product breaks explicit bookmarks and
  prevents a desktop user from keeping both views open.
- Mirroring repositories and private histories on the VPS would add access
  and retention far beyond the approved reports. Keep the richer local path.
- Extending the live report timer would make sleeping machines look busy.
  Independent snapshot deadlines preserve the distinction.

## Risks

- A reachable alias can still land on the wrong surface. Require evidence
  of the final destination and visible Timeline on both computers before
  calling the desktop entry complete.
- Revocation cannot cross a disconnected link immediately. Show source age,
  keep deadlines absolute and remove access as soon as the change is known.
- The mockup shows all three optional feeds. Test the default-off experience
  and each partial combination so a missing permission never looks like an
  empty project, a resolved question or an exhausted allowance.
- In-memory retention protects against PC downtime only. Explain that a
  receiver restart or upgrade while both PCs are off leaves the workspace
  without snapshots until the sources report again.
