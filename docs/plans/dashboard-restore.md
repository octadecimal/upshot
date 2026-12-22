# Restore Dashboard and enrich Companion

**Status:** proposed

Requested Dec 22, 2026. All slices are proposals. This plan authorizes no
implementation, sharing, release, deployment or change to a running host.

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

For the user's request to think bigger about Companion, Slice 8 proposes
a short catch-up after urgent actions. Proactive alerts and phone replies
would need separate designs. This remains a read-only experience.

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

Slices 1, 2, 3, 5, 6 and 7 can start together. They own the shell, plan
sharing, workspace, subagent evidence, GitHub reader and requests for
action respectively. Use typed fixtures for the views. Slice 4 integrates
the desktop views and shared reads. Slice 8 combines those reads with
Slice 7's actions in Companion.

### Slice 1: Restore the compact header and Timeline

- **Status:** proposed

Mockup: [Approved tl-redesign R2](mockups/dashboard-restore/1.html)

**Outcome** Both Dashboard hosts show the same compact controls and
interactive Timeline under Decisions 1 and 3.

**Changes for members** See running work, attention counts and provider
capacity at a glance on the private host. Open each for details.

In `app/client/shell` and `app/client/timeline`, adapt the existing components.

- Fit brand and version, project and plan with progress, Plan, List, Board,
  Graph, Timeline, Needs you, Running, capacity meters, connection, Insights
  and Settings with Retriever in one desktop row. Use compact labels and
  popovers with direct routes. Show permitted counts, freshness, partial
  coverage, stale readings and missing data distinctly. Keep local defaults,
  receiver root `/plans`, aliases and role restrictions.
- Show verified running subagents as a subset beside the Running count
  and in its panel and page under Decision 7. Keep the single row.
- From All plans, resolve a selected slice to its exact owning project
  and plan on the Plan tab. Respect `of`, explicit scope and any valid
  local worktree. Use the local file name or receiver key expected by that
  reader. Ask for a choice if ambiguous. Preserve the prior view for Back.
- Match R2's toolbar, legend, aligned axis and grid, concurrency, progress,
  nested rows, folded duplicate tasks, preview lanes and 332px inspector.
  Preserve phase colors, wait hatching, live caps, milestones and gaps
  wherever evidenced. Keep source filters, merged toggle, grouping, color,
  time zones, pan, drag zoom, Live and inspector close, hide and overview.
  Omit the study controls and pin.
- Keep verified Running and Now consistent. Preserve the receiver's 6h
  default and 72h history, local All, retries, waits, disconnection and
  expiry behavior. Keep history-only selections in memory.

**Verify** Compare the study state and actual recorded plus live demo at
the comparison sizes. Exercise every control, popover, deep link, Back,
reconnect and permission loss. Repeat the local `sync/3` journey and check
that Plan opens at the slice and Back restores Graph with All plans and
the same selection. Test unavailable, limited and expired data.
Verify an offline or stale source cannot inflate live counts.

### Slice 2: Share a bounded plan snapshot with approved Dashboard viewers

- **Status:** proposed

**Outcome** A paired viewer can read a complete, validated project snapshot
from the selected default plan source under Decisions 3, 4, 8 and 9.

**Changes for members** After compatible upgrades, already shared plans
include titles, summaries and dependency details automatically. Settings
→ Machines shows the additional fields, audience, retention and a visible
project opt-out. No new pairing, offer, approval or viewer selection.

Own the contracts in `app/shared`, publisher, machine exchange, receiver
read route, owner controls and dated privacy and recovery documentation.

- Negotiate workspace channel 4 to signal detail support while retaining
  history on 3 and 4 and existing feeds on all supported versions. Update
  the disclosure and upgrade notes. Default detail on only for a current
  approved plan source. Honor prior opt-outs. Persist the source owner's
  per-project detail switch and revision. Turning detail off withdraws
  both current and retained detail while preserving permitted v1 feeds.
- Bind relationship, grant and approval, both project generations, selected
  source generation, summary permission revision and detail switch revision.
  Keep the current summary's audience. Bind retention separately to the
  existing saved-plan approval generation, revision and viewer set. Check
  authority at export, admission and every viewer read. A changed source
  or wider audience needs a fresh read under current permissions. Keep
  opt-outs effective across retries, restarts, upgrades and re-selection.
- From one fresh `readSummaryPlanTexts` and `buildSliceSnapshot` result,
  publish ordered keys and states, readable titles (up to 160 characters),
  a slice outcome or summary (up to 480 characters), explicit merge policy if set, gate
  presence, parser readiness, exact target references and their resolved
  flags. Derive linked dependents and progress from this same read.
  Count unaddressable waits separately. Omit unsafe text before
  shortening and mark omissions. Exclude raw Markdown, arbitrary dependency
  and gate text, paths, branches, links, PR details and comments. Warn that
  excerpts may reveal sensitive project information. Validate strictly at
  both ends. Budget text by encoded byte length too. Mark shortened text
  and preserve complete characters, keys, states and edges first.
  Never transmit the parser object.
- At `8892084f` the parser returned 32 plans, 187 slices and 173 dependency
  entries. Keys and states took 7,206 UTF-8 JSON bytes. Flat slice refs,
  states, titles and targets took 24,777 bytes, already over 24 KiB.
  Including summaries, readiness and merge policy took 96,700 bytes.
  Keep support for 128 plans and 512 slices. Split one immutable read
  into parts of at most 24 KiB each including the publication envelope.
  Retain the 64 KiB transport cap. Limit a read to 1 MiB across up to 64 parts,
  one pending read per scope and 32 scopes. Discard unfinished reads after
  a minute. Use compact target indices, a revision covering all fields,
  read time, part count and ordinal. Validate uniqueness, bounds, references,
  revision and completeness before atomic replacement. Reject mixed,
  superseded or replayed reads. Surface capacity or size failures. Never silently truncate
  the graph or depend on fitting a parallel v1 message.
- The workspace permits 35 openings per peer scope per minute, shared
  with snapshot ticks every 2.5 seconds and history. Use a separate
  detail-only scope, session slot, admission budget and sender queue per
  paired peer. Keep one fresh mutual proof per request. Allow one in flight
  and 192 openings per minute per peer, at most 128 for parts. Reserve
  the rest for control messages, withdrawals and refreshes. Enforce these bounds
  at the receiver, leaving existing limits and feeds untouched.
- Prioritize withdrawals, stagger refreshes and take changed projects in
  round-robin order. Start a fresh read when a transfer can run, send
  successive parts without waiting for workspace ticks and yield between
  parts for control traffic. After a fresh successful source read, renew
  by content revision and new read time alone only for identical content,
  unchanged authority and a complete unexpired receiver copy. Otherwise
  send a full read. Back off on overload, report delayed coverage and
  discard expired work. Never present a queued or partial read as current.
- Keep only the last complete copy in receiver memory plus bounded staging.
  Current lasts at most one minute. Permit last known up to 72 hours from
  the same read only with disclosed retention and matching saved-plan
  approval for that viewer at publication and read. Apply existing skew
  and deadline rules. Failure, retry and reconnect never extend them.
  Label failed refresh. Clear on restart, expiry, replacement or loss of
  authority, including staged data.
  A retention withdrawal leaves only any still-permitted current access.
- Follow the Dashboard history route's pattern for a versioned, uncached
  viewer index and project read by opaque revision. Filter both by the
  authenticated device. Reject stale revisions. Include source, read time,
  deadline, coverage and refresh state. Keep owner routes off the viewer.

**Verify** Test with disposable source Git, real owner actions, sender,
receiver and paired read. Upgrade an already approved project without any
new owner actions and check current and saved audiences independently.
Test opt-out, re-enable and denied access. Cover all fields, redaction,
grant changes mid-transfer, source switches, revocation, bad parts, skew,
restart and deadlines. Round-trip a repository-sized fixture and 128 plans
with 512 long multilingual slices. Run a 64-part transfer through actual
admission within a minute alongside ordinary traffic. Test competing
large projects, unchanged renewal, changed content, missing copy, overload
and recovery. Check per-minute limits, fair progress, stale labels and
uninterrupted summary, history, question, quota and withdrawal service.
Exercise explicit over-limit errors. Compare v1 bytes, test both
upgrade orders against 4.4.0 and old tabs. Preserve revocations on rollback
and block downgrade if the previous reader rejects retained state.

### Slice 3: Restore List, Board, Graph and the plan inspector

- **Status:** proposed

Mockup: [Approved interactive restoration study](mockups/dashboard-restore/3.html)

**Outcome** Local data and permitted receiver data use the same compact
views under Decisions 1, 3, 4 and 5. Missing capabilities stay visible.

**Changes for members** Read titles, follow a slice without losing context
and switch to a focused Plan outline on the receiver.

Own `app/client/plans`, slice detail and Dashboard presentation tests.
Use local data and a typed fixture for the proposed fields. Keep the
existing receiver working with only keys and states. Match both study
states. Omit the study label and density switch. Use actual totals,
menus and connection state in Slice 1's header.

- Match the tagged dark surfaces, thin rules, mint selection, muted mono
  references, bold titles and status badges. Use the full workspace
  between 14px gutters beside a 268px sticky rail. Remove reserved empty
  columns and repeated source-PC banners. Show freshness, source and any
  local-only guidance once per project. Size rows and cards to content.
- List groups by plan with progress, counted filters, search, open and
  merged choices and roughly 45px two-line rows. Board shows three
  top-aligned counted lanes with compact cards, blocked tags in Authorized
  and a collapsible merged row. Keep all other states accessible.
- Reuse `dependencyGraph` and its keyboard and textual alternatives.
  Render scoped columns of roughly 196×90px nodes with solid mint merged
  arrows and dashed amber waits. Preserve merged prerequisites in an
  open plan. Highlight the selected chain and dim unrelated nodes. Support
  search, cycles, independent nodes, external waits and scroll within the
  graph. Distinguish unavailable dependencies from a verified empty set.
- On first load and after closing a selection, show progress, active
  slices and known blockers with links in the rail. Reclaim its width
  when hidden or when there is nothing to inspect.
  Selection shows title, summary, state, plan, merge and gate facts,
  linked prerequisites and dependents, verified tasks and waits when
  available. Under Decisions 6 and 7, add compact CI badges with counts
  to slice rows, cards and nodes. Include the failed job name, timing,
  expandable checks, GitHub links and the verified subagent count for
  that slice in the inspector. Keep selection during refresh, explain
  hidden or missing selections and allow closing back to overview.
- Keep `/plans` as a project and plan overview. Make receiver `/plan` a
  readable outline in source order with progress, slice headings, summary
  paragraphs and links to inspect or follow dependencies. Keep `/slice`
  and source-PC guidance. Preserve the local document reader, worktree
  versions, comments, drafts and replies.

**Verify** Capture the seven- and twenty-slice study states. At 1425×900
and 2000×739 measure List, Board and Graph from
x=14 at widths of 1129px and 1704px respectively, allowing 2px rounding
with the rail open. Check default and selected states. The small fixture shows
3/7 merged, four open rows, lanes of 2, 1 and 1, and seven nodes in four
columns with eight edges above the fold. Short plans keep this density
without filler. A 100-slice plan uses the same row heights and scrolls
to the final item with details still accessible. Inspect Aa, follow 7
and return. Test mixed projects, filters, sheets, local reader actions
and a keys-only receiver with unknown readiness.

### Slice 4: Connect the shared views to the approved source

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2, Slice 3, Slice 5, Slice 6

**Outcome** The private Dashboard renders the actual published graph and
details and removes them when access ends, preserving Decisions 3–9.

**Changes for members** Existing permitted viewers see readable titles,
summaries and connected slices on the first successful detail read after
both ends upgrade. Explain an opt-out, missing permission, incompatible
versions or an unavailable source separately. Keep permitted keys and
states available.

This needs Slice 1's restored picker and chart, Slice 2's viewer read,
Slice 3's capability-aware workspace, Slice 5's verified child evidence
and Slice 6's current checks.
Add a dedicated hook in `app/client/data` for the new reads. Leave
`useReceiverSummaries` as the legacy source. Expose the same reconciled
data to Slice 8. Wire the hook through `shell/desktop-bar.tsx`,
`plans/workspace.tsx`, `timeline/receiver.tsx` and `timeline/slice.tsx`
for `/slice`. Adapt `timeline/receiver-rows.ts` to keep permitted details
without changing live evidence, recorded history or source filters.
Connect current CI and subagent evidence to the local and receiver
Dashboard, including Running. Expire it independently of retained plans.

Resolve one complete permitted snapshot per project. Prefer current over saved.
Within that class use the entire detail copy while valid unless a newer
v1 read contradicts its keys or states. Fall back to v1 in that case.
Show the chosen copy's own read time. Never join by label or attach edges
to a different revision. Carry explicit unknowns through filters, counts,
plan picker and inspector. Drop detail on expiry,
withdrawal, changed source, logout or lost authorization, including stale
responses in flight. Revalidate on reconnect and viewer scope changes.
Preserve separately valid bookmarks.

**Verify** Run the comparison through a real isolated publisher, receiver
and paired browser, including last known after the source stops. Repeat
Slice 3's assertions and captures. Repeat Slice 1's All plans journey from
Aa to its Plan outline, then Back. Test equal keys in two projects,
cross-plan links, `of`, reload, Back, selection across all five tabs and
permission loss with a tab open. Check limited and unapproved viewers,
legacy publishers, history and live updates. Drive a CI retry and a
child start and stop through the real observation paths. Confirm counts
and badges change across views without a plan refresh. Compare legacy
Companion requests and responses against the previous version.

### Slice 5: Count verified running subagents

- **Status:** proposed

**Outcome** Local and shared Dashboard reads identify verified child
executions under Decisions 7–9.

**Changes for members** Existing T3 sync identifies running subagents.
Unsupported sources leave gaps visible.

Use the existing observation and live activity paths.

- In `app/server/t3-sync/reader.ts` and `app/server/library/t3-reconciliation.ts`,
  require explicit delegation or a subagent relationship and parent,
  plus fresh, confirmed running execution on its verified machine. Exclude
  forks, pending or waiting children, contradictory relationships, idle
  parents and stale samples. Pending lists and task totals prove no count.
  Keep the existing list and zero-message show calls. Share only a verified
  child flag on the matching opaque attempt. No prompts or raw thread IDs.
- Deduplicate by project and correlated execution attempt across reporters,
  including children with a parent on another PC. Attribute to a slice
  only on an exact binding. Never add children twice to Running. Indicate
  partial or unknown coverage when sampling, correlation or visibility
  is incomplete. Show zero only for a verified empty set.
- Negotiate a bounded live activity extension under existing project
  grants. Preserve legacy messages and prioritize all existing evidence
  within the transport budget. Mark omitted extras partial. Provide
  local and receiver reads for both views. Apply current grant, generation
  and expiry checks. Never retain live counts in saved plans. Update
  disclosures, dated privacy notes and behavior scenarios.

**Verify** Exercise fresh and stale local reads and two isolated reporters
through a paired receiver. Test duplicate children, conflicting bindings, monitor-only
parents, foreign parents, child completion, stale sources, disabled sync,
old peers, payload limits, revocation and unchanged legacy feeds.

### Slice 6: Follow GitHub checks while the source PC sleeps

- **Status:** proposed

**Outcome** The receiver and local Dashboard can independently read CI for
the current head of a slice's pull request under Decisions 4, 6, 8 and 9.

**Changes for members** See the associated PR, latest checks and links
automatically. The receiver can refresh while the PC is offline if GitHub
is reachable and the receiver has access. No per-PR setup or new grants.

Add one server reader shared by the two hosts and a separate viewer
read route. Update upgrade guidance, disclosures and dated privacy notes.

- Have Build and Deliver publish the verified repository, PR number, exact
  slice refs and build generation when a PR opens, changes or resumes.
  Reuse the project identity and existing authenticated publication path.
  Retain the association separately from current activity while the PR
  is open and plan access lasts. Check repository identity against GitHub.
  Conflicting or missing evidence leaves CI unknown. Never guess by title.
- Read public data anonymously where possible and reuse credentials
  already configured for GitHub on the reading host for private checks.
  Keep credentials server-side. If only the source has access, forward
  the observed result and time over the same project channel and show
  when it goes stale. No new GitHub App, webhook or CLI process required.
- Use the [pull request](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request)
  head SHA for both [check runs](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference)
  and [commit statuses](https://docs.github.com/en/rest/commits/statuses#get-the-combined-status-for-a-specific-reference).
  Page through results, reconcile reruns by provider and job or context
  and recheck the head before display. Clear old results on changes,
  retries, closure or revocation. Ignore late responses. Share a single
  poll across slices on one PR and schedule within the available budget.
- Show observed pending, passed, failed, cancelled, skipped and unknown
  results with counts, safe names, observed times, available durations
  and read time. Show PR and check links on GitHub. Keep no-check,
  unavailable, incomplete and stale results distinct.
  `--report ci` denotes a wait and `ciGreenAt` a historical event.
  The display never grants [delivery authority](../../references/ci-completion.md#observe-the-current-revision).
- Use fixed HTTPS GitHub endpoints and reject redirects. Bound paging and
  timeouts, respect rate and retry headers and back off on errors. Mark
  results stale on missed refresh. Apply the slice's existing access and
  opt-out. Clear obsolete associations and cached checks on source change,
  withdrawal or access loss. Exclude logs, PR bodies, comments and secrets.

**Verify** Stub all outbound requests. Exercise real binding publication
and authenticated reads with the publisher stopped. Cover shared PRs,
forks, head changes in flight, reruns, duplicate names, old passes, failed
jobs, missing checks, paging, timeouts, rate limits, redirects, credential
expiry, source-only access and revocation. Verify no network call without
a trusted association and no change to legacy feeds or CI decision rules.

### Slice 7: Identify work that needs a human decision

- **Status:** proposed

**Outcome** The receiver can distinguish a confirmed request for the
member's action from work that is merely waiting under Decisions 8 and 9.

**Changes for members** Requests to test, decide or approve show who
needs to act, what is waiting, why and where to respond.

Extend the [existing inbox workflow](../../references/dashboard-inbox.md#ask-and-close).

- When the user-facing session asks for a decision, test or approval,
  record an explicit action in the same inbox item, including chat-only
  markers. Update Build and Deliver at those handoffs. Identify the
  intended actor, required action, reason, work it unlocks, project,
  affected slices, relevant revision, ask time and reply destination.
  Keep an ordinary question visible even when it blocks no work.
- Supply a bounded, versioned projection from `open-questions.ts` under
  existing question access. Reuse current pairing, audiences and expiry.
  Keep one opaque action identity across retries and machine handoffs.
  Reconcile by project, action identity and revision across sources.
  Count a multi-slice request once. Never merge similar wording.
- Require a fresh affirmative read from the owning source within a minute
  to claim a current block. Propagate replies, pickup, withdrawal,
  dismissal, supersession and expiry. Stop asking for action as soon as a
  reply is pending. A changed revision or late read cannot revive an older
  request. Show unresolved saved evidence as last known within its existing
  lifetime. Clear revoked evidence immediately. Never infer the actor
  from an approval wait, a dependency, a CI failure or a plan gate.
- Report “Answered”, “Picked up” and “Resumed” only on the matching
  reply, source acknowledgment and explicit continuation or verified new
  execution of the affected attempt respectively. Show “Awaiting pickup”
  after a recorded answer until confirmed. Silence proves none of these.

**Verify** Run synthetic question, hands-on test and chat-only merge
requests through actual inbox publication and paired reads. Cover two
devices, retries, handoff, a changed tested revision, simultaneous replies,
stale and reordered updates, failed refresh, denied access and withdrawal.
Prove unrelated reviewers and generic waits never count as blocked on you.

### Slice 8: Put blocked work first on the phone

- **Status:** proposed
- **Depends on:** Slice 4, Slice 7

**Outcome** Companion answers “What needs me now?” before showing other
work. Keep its familiar read-only phone layout under Decision 9.

**Changes for members** See a prioritized **Blocked on you** section,
changes since your last look, readable plans, CI and subagent counts
without leaving Companion.

Use Slice 4's shared hook and Slice 7's explicit actions in
`app/client/companion`. Preserve the project chips and bottom navigation.

- Lead Running and Needs you with confirmed blockers even during active
  work. Show the count on Needs you, respect project filters and signal
  blockers elsewhere. Order by known deadline then oldest request. Show
  the action, age, reason, source and affected work. Link to the exact
  permitted Dashboard question, slice or plan. For chat or source-only
  decisions give copyable directions back to the right PC and conversation.
- Group other questions, failed checks and waits separately. Label stale,
  incomplete and offline evidence. Never count last-known actions as live
  or show an all-clear with missing coverage. Reconcile on reconnect and
  return from background. No approvals, sending or notification permissions.
- Below blockers, show **Since your last look** with new requests, answers,
  confirmed pickup or resumption, changed checks and slice transitions.
  Use a bounded in-memory receiver list of observed changes, scoped to
  the viewer's existing access and each source's expiry. Deduplicate by
  event identity and recheck access on every read. Keep only an opaque
  position per viewer and project on this device. Advance it through
  changes actually viewed. Opening a card never resolves a blocker.
  Start with current facts on first use. Label gaps after restart,
  truncation or lost coverage. Quiet work alone implies no blocker.
- Expand existing cards for titles, summaries, progress, readiness,
  prerequisites and dependents, linked PR and check results, timing and
  verified subagents. Use the same evidence and fallbacks as Dashboard.
  Retain quota, health, outgoing links and the wide Companion layout.

**Verify** At 360, 390 and 430px and a wide viewport, compare with the
existing phone experience. Check the first screen with live jobs and a
blocker, multiple projects, a PC asleep, an offline phone, CI reruns,
duplicate requests and a decision resolved on another device. Exercise
unread changes on two devices, pickup before resumed work, cursor gaps,
links, Back, reload, keyboard and touch, legacy feeds, partial coverage,
expiry and revocation. Confirm no extra prompts or remote mutations.
