# Receiver dashboard and companion

**Status:** complete
**Area:** Several machines
**Follows:** [Cross-machine activity](cross-machine-activity.md)

Requested Dec 20, 2026, after reviewing receiver workspace R2. All 12 build
slices have merged. Live host, shortcut and device checks remain in
[separate operator acceptance](#separate-operator-acceptance).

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
9. Keep private aliases owner-restricted and redirect-only. Use the certified
   receiver origin for pairing and sender identity. Verify the exact
   standalone landing after relaunch and offer direct canonical bookmarks
   ([#322](https://github.com/octadecimal/upshot/pull/322)).
10. Show exact activity totals only with complete, current coverage.
    Deliver private snapshots through viewer-scoped responses, clear visible
    state before verifying a reconnect, and keep receiver data out of
    persistent browser storage. Use the same guarded viewer contract in
    Companion and in isolated receiver examples selected by the demo
    command ([#325](https://github.com/octadecimal/upshot/pull/325),
    [#328](https://github.com/octadecimal/upshot/pull/328),
    [#334](https://github.com/octadecimal/upshot/pull/334)).
11. Authenticate approval decisions on the compatible pinned workspace
    channel. Recheck the binding and audience at dispatch, acceptance and
    viewer delivery. Rotate generation and audience identifiers on scope
    changes. Only a strict audience reduction within the approved scope
    carries confirmation forward, and only remaining viewers retain the
    earlier copy. Keep pending withdrawals until exact peer acknowledgment,
    and retain retirement markers for the relationship
    ([#325](https://github.com/octadecimal/upshot/pull/325),
    [#330](https://github.com/octadecimal/upshot/pull/330),
    [#335](https://github.com/octadecimal/upshot/pull/335)).
12. Serialize publications that share a receiver session, including
    retained plans and the ordinary short-summary exchange. Coalesce
    refreshes per scope without retaining queued payloads. Recheck the
    local binding at dispatch and preserve original deadlines across
    retries and failed reads
    ([#325](https://github.com/octadecimal/upshot/pull/325),
    [#327](https://github.com/octadecimal/upshot/pull/327),
    [#331](https://github.com/octadecimal/upshot/pull/331),
    [#335](https://github.com/octadecimal/upshot/pull/335)).
13. Approve questions separately by reporting grant. Read only the bound
    local project when the send begins, on inbox changes and periodically.
    Share scope-local IDs, bounded inert text and detail, and the approved
    time, revision, plan and slice fields. Send complete replacements,
    including empty ones, and keep the original deadline after a failed or
    oversized read. In compact Running, show an eligible last-reported
    question once before saved plans when neither source is current
    ([#330](https://github.com/octadecimal/upshot/pull/330),
    [#332](https://github.com/octadecimal/upshot/pull/332),
    [#334](https://github.com/octadecimal/upshot/pull/334)).
14. Publish only approved quota windows from existing local observations.
    Retire the old source in the same write that selects its replacement.
    A changed or unavailable reader, pool or window requires fresh approval
    before publishing resumes. Keep received quota out of routing
    ([#330](https://github.com/octadecimal/upshot/pull/330),
    [#331](https://github.com/octadecimal/upshot/pull/331),
    [#335](https://github.com/octadecimal/upshot/pull/335)).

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

- **Status:** merged in #325
- **Merge:** on green

The receiver distinguishes complete, partial and unknown activity, with
separate contact and read times. It negotiates independently authorized
last-known snapshots and serves them through a viewer-scoped read channel.
The browser hides receiver rows during reconnect and clears older saved data.

Rules:

- Show exact activity totals only with complete and current coverage. Keep
  verified rows during partial checkout discovery and preserve the T3 read
  status.
- Deny each workspace feed by default. Check current approval on export,
  acceptance and viewer delivery. A scope change requires a fresh generation
  and a successful source read.
- Keep each snapshot's original deadline and reject replays. Withdraw affected
  data on expiry, permission or source changes. A failed read never renews
  a copy.
- Serve private snapshot payloads only on the viewer read channel. Never
  persist receiver workspace data in the browser. Clear visible state before
  verifying a reconnect and after sign-out or viewer removal.

### Slice 1a: Approve and withdraw snapshot sharing

- **Status:** merged in #330
- **Depends on:** Slice 1
- **Merge:** on green

The source's Machines settings and the SSH-backed receiver owner page show
snapshot permissions, approved audiences and retention. Either owner can
withdraw a permission in the page or terminal. Live feeds stay disabled
until Slice 1e connects negotiation.

Rules:

- Start each feed off. Persist the source offer, receiver selection and
  source confirmation in the versioned machine settings. Require the
  reviewed revision and disclosure version before saving an approval.
- Rotate the generation and audience when scope changes. For a strict audience
  reduction on the same confirmed scope, the pinned source validates the
  reduction automatically. The receiver blocks old publications and keeps
  the existing copy for remaining approved browsers until a fresh read or its
  original deadline. Expansion and changed bindings require source confirmation.
- Keep question approvals independent per reporting grant. Keep one authorized
  plan source per project and one quota source per allowance and window. Compare
  the previous generation and retire its permission alongside its replacement.
- Invalidate affected permissions on withdrawal or source replacement. Keep
  offline withdrawals across restart until the pinned peer acknowledges them.

### Slice 1b: Retain approved plan summaries

- **Status:** merged in #327
- **Depends on:** Slice 1
- **Merge:** on green

The selected source can publish a fresh, separately approved plan tree.
The receiver keeps it for approved viewers after the short summary expires.

**Changes for members** An approved project can keep showing its last
successful plan read after the short-lived summary disappears.

Rules:

- Publish only complete keys and states from a fresh, verified default-branch
  read after separate retention approval and current short-summary consent.
- Replace the entire saved tree on success, including an empty result. Keep
  the original 72-hour deadline after a failed refresh.
- Clear saved plans when the selected source changes or base consent is
  withdrawn. Retention withdrawal preserves the permitted short summary.
- Serialize publication on the shared sender workspace channel.

### Slice 1c: Share outstanding questions

- **Status:** merged in #332
- **Depends on:** Slice 1
- **Merge:** on green

The source publishes a bounded read-only projection of the project inbox
through the shared workspace channel.

**Changes for members** Authorized viewers can read a question as it stood
at the last report and see which PC to return to for the conversation.

Rules:

- Read only the active grant's exact local project after separate approval.
  Keep the question's identity local to its approved scope.
- Share bounded inert question text and detail, asked time, supported plan
  and slice keys, and revision. Keep local replies, options and chat metadata
  on the source PC.
- Replace the entire open set per source and project on every successful
  read, including empty results. Failed or oversized reads keep the
  original 24-hour deadline.
- Slice 1e calls the publisher on inbox changes and periodically while the
  feed is enabled. Read the inbox and stamp the message when the publisher
  reaches the front of the shared queue.

### Slice 1d: Share individual quota windows

- **Status:** merged in #331
- **Depends on:** Slice 1
- **Merge:** on green

The quota publisher sends independently approved windows from an enabled
reader's existing observations over the shared workspace channel.

**Changes for members** The receiver can show remaining percentages with
their observation times, source and reported reset.

Rules:

- Map each approved opaque allowance and window to exactly one local reader
  scope, pool and window. Recheck that binding and the observation before
  dispatch. Retire the affected approval on reader disable or source removal.
- Export only the safe provider label, opaque pool reference, window,
  percentage, original observation time and reported reset. Snapshot sharing
  never starts a provider read or supplies quota evidence to routing.
- Expire each copy at its original reset or 24 hours, whichever comes first.
  Keep a missing reset unknown and reject malformed or contradictory resets.
  A repeated or failed read cannot extend the successful observation's age.

### Slice 1e: Connect owner approval to the live feeds

- **Status:** merged in #335
- **Depends on:** Slice 1a, Slice 1b, Slice 1c, Slice 1d
- **Merge:** on green

Both owners can approve saved plans, open questions, and individual quota
windows through the paired workspace channel. Sources refresh with browsers
closed. The receiver clears withdrawn copies and notifies affected viewers.

**Changes for members** Compatible peers offer the three opt-ins. Existing
installations continue sharing exactly what they already allowed until
owners make those choices.

Rules:

- Negotiate decisions only on the compatible, pinned workspace channel.
  Persist withdrawals and keep retirement markers for that relationship.
- Recheck the current binding and audience on dispatch, acceptance, and
  viewer delivery. Notify affected viewer streams of changed visibility.
- Read near dispatch without replaying historical payloads. Share the
  per-grant summary exchange without letting retention withdrawal cancel
  an ordinary summary.
- Retire a quota approval when its enabled local reader or selected window
  changes or disappears. Require fresh approval before resuming.

### Slice 2: Open the full dashboard from desktop shortcuts

- **Status:** merged in #329
- **Depends on:** Slice 1
- **Merge:** on green

The receiver serves the familiar desktop bar with reader views backed by
shared plan summaries, read-only questions and quota, and a Timeline coverage
explanation. Viewer routes work at narrow widths and preserve direct bookmarks.

Rules:

- Use `/plans`, `/timeline` and `/running` as direct receiver destinations.
  Keep explicit paths and valid project filters through pairing, reload,
  Back and rotation. Match project IDs exactly and show missing selections.
- Bind receiver routes to viewer screens and the existing read channel.
  Keep owner actions on their own listener. Point viewers to `/open-on-pc`
  for capabilities beyond the shared data.
- Show saved data only while the viewer channel supplies an unexpired copy.
  Keep its source and read time and show “Reset unknown” for unreported resets.
- Keep the companion route family available for Slice 4. Offer the full
  dashboard at those addresses until the companion screen ships.

### Slice 2a: Add a synthetic receiver demo

- **Status:** merged in #328
- **Depends on:** Slice 1
- **Merge:** on green

The existing demo command serves six synthetic R2 cases through the viewer
workspace and activity stream. The combined PC demo remains the default.

Rules:

- Select receiver examples with the demo command, using isolated synthetic
  data and the read-only receiver rendering mode.
- Use a fixed fixture clock and the receiver's feed deadlines. Distinguish
  a saved empty question list from an expired snapshot.
- Exercise stream loss after the viewer reads verified data. Clear visible
  activity and workspace data through the receiver's reconnect behavior.

### Slice 3: Show supported work on receiver Timeline

- **Status:** merged in #333
- **Depends on:** Slice 2
- **Merge:** on green

Receiver Timeline shows verified current work and explicit waits. The
local dashboard link leads to recorded history and Git milestones.

Rules:

- Match current reports by exact project, plan and slice keys. Keep
  unmatched reports at project level and concurrent workers in separate rows.
- Draw spans only for currently started work with verified starts. Mark
  explicit waits at their reported transitions. Leave queued and untimed
  reports unplaced.
- Clear expired reports and their selections. Use existing report
  reconciliation and keep no receiver Timeline history.

### Slice 4: Offer the responsive companion

- **Status:** merged in #334
- **Depends on:** Slice 2, Slice 2a
- **Merge:** on green

The guarded receiver companion opens on Running and has responsive Plans,
Needs you, Quota and Receiver views. Read-only bookmarks and project
selection work across the companion and the full dashboard.

Rules:

- Count running tasks exactly only with complete coverage. Show verified
  activity and explicit waits separately from shared open questions.
- With no current source reports, put an authorized open question before
  saved plans on compact Running. Show it once and label it open at last
  report. Distinguish an empty snapshot, unavailable data and sharing off.
- Keep source and read times and the original deadline. Label a quota window
  with no reported reset “Reset unknown.” Clear cards, counts and source
  status whenever the viewer channel cannot verify access.
- Keep Receiver health read-only and point to the verified SSH owner
  procedure for administration.

### Slice 5: Define private shortcuts and optional standalone launch

- **Status:** merged in #322
- **Merge:** on green

Added a standalone NGINX template, offline configuration check, and
[operator walkthrough](../receiver-shortcuts.md) for dashboard and companion
aliases. The walkthrough covers verification, pairing, Chrome launch,
bookmarks and rollback. Live alias setup remains part of operator acceptance.

Rules:

- Use separate private, owner-restricted HTTPS aliases that redirect the
  raw root request to the fixed canonical `/plans` or `/companion` destination.
- Keep receiver identity and browser pairing at the verified receiver origin.
- Verify the actual standalone landing and retain canonical bookmarks.

### Slice 6: Prove the combined experience and document operation

- **Status:** merged in #336
- **Depends on:** Slice 1e, Slice 3, Slice 4, Slice 5
- **Merge:** on green

The combined browser journey verifies two synthetic senders, two viewers
and five projects across desktop and phone layouts. It covers exact
project selection, concurrent Timeline work, independent snapshot feeds
and recovery after expiry, withdrawal and receiver restart. The six
receiver demo cases run through the built command at both widths.

**Changes for members** The [operator guide](../receiver-systemd.md) explains
how to check the shortcuts, opt in and withdraw, what survives PC
shutdown and when to open a source dashboard.

Rules:

- Verify combined receiver behavior with disposable identities and data,
  including a separately paired viewer outside the snapshot audience.
- Check viewer workspace reads and activity streams for excluded fields,
  and verify that private snapshots stay out of browser and receiver disk
  storage.
- Switching projects from a receiver slice opens List. Show plan choices
  where they affect the view. Distinguish plans that are unavailable from
  plans that are unshared. Show a current source read failure even without saved
  sharing, and identify missing projects alongside available summaries.
- Keep actual shortcut cutover, private network and capacity checks, and
  deployment in separate operator acceptance.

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
