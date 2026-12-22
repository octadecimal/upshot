# Restore the desktop Dashboard

**Status:** proposed

Requested Dec 22, 2026. All slices are proposals. This plan authorizes no
implementation, sharing, release, deployment or change to a running host.

[Planning index](../plans.md)

**Goal** At the same Dashboard address, see how far a plan has come, read
what each slice does, follow the chain holding up a build and inspect the
work happening now, with the density and interactions of the original.

## Why

A comparison at `8892084f` used the actual `v3.5.0` page in
`assets/work-dashboard/` and the 4.4.0 Dashboard in receiver demo mode.
With the same seven slice keys and states, the original Graph displayed
eight arrows. The receiver displayed a notice and seven rows of keys.
Its Plan tab also rendered List. The original left space below a short
plan too. The missing information and relationships explain the difference.

`app/server/machines/summary-source.ts` reduces the parsed project to keys
and states. Both the current summary and saved plans omit the other fields
by design. `summaryPlanRows` fills in placeholders and `GraphScreen` always
returns a list on the receiver. Timeline titles cover recorded work only.
CSS alone cannot recover the graph. Copying the retired page would lose
the 4.x data, permissions and navigation.

## Decisions

1. Retain the 3.x look for the 4.x Dashboard (user, Dec 22, 2026).
2. Leave Companion alone (user, Dec 22, 2026).
3. Use the approved [Timeline and shell study](timeline-redesign.md#decisions)
   R2 with the [4.x amendments](dashboard-4.md#what-carries-over-from-the-timeline-redesign)
   (user, Dec 19, 2026). Keep the desktop Dashboard, Retriever, shared
   history and local access in [One Dashboard](one-dashboard.md#decisions)
   (user, Dec 21, 2026).

## Proposed design

Keep the typed application and one set of Dashboard views. Match the
user's 4.1.0 screenshot and Decision 3 for the single header and Timeline.
Keep Plan as the fifth view alongside the four in R2. Use the tagged
runtime below the header for List, Board, Graph and their sticky details.
The shared Plan outline and the following data extension are proposals.

Extend the [existing snapshot exchange](receiver-dashboard-companion.md#shared-snapshot-contract)
with one optional, versioned Dashboard plan detail publication. This
narrowly revises [One Dashboard Slice 6](one-dashboard.md#slice-6-complete-shared-views-and-verify-the-rollout)
for permitted fields. Leave the short summary and saved plans v1 intact.
Do not copy documents to Retriever, infer edges from activity or broaden
the independent history permission. Preserve Companion's rendering, links,
shortcuts, routes, requests and feed bytes for identical inputs. Dashboard
alone requests detail. Use scoped styles and keep shared stores free of
the new fields.

### Comparison fixture

Use a disposable Atlas project with one plan, Offline maps (`offline-maps`).
The order is 1, 2, 3 (merged), Aa and 5 (in progress), 6 (proposed) and
7 (authorized, blocked). Give each a readable title and outcome. Aa is
“Cache the walking route” with merge after testing. Draw prerequisites
toward their dependents. The eight edges are 1→2, 1→3, 2→Aa, 3→Aa, 3→5,
5→6, Aa→7 and 5→7. These are test facts only.

For each changed view, put paired reference and implementation captures in
the slice PR at 1280×800, 1425×900 and 2000×739 with matching data, scope
and selection. Include local and receiver results and explain differences.
Check long labels, dense projects, empty results, zoom, keyboard focus,
screen reader names, contrast and reduced motion. Verify routes and sheets
at 390px with 44px touch targets. No page-wide horizontal overflow.

## Slices

Slices 1, 2 and 3 can start together. Slice 1 owns the shell and chart,
2 the authorized data path and Settings, 3 the workspace and detail views.
Slice 4 connects the new data to those views and owns the receiver journey.
Keep the current Dashboard summary hook usable throughout. Run the combined
journey again on the integrated result, whichever slice lands last.

### Slice 1: Restore the compact header and Timeline

- **Status:** proposed

Mockup: [Approved tl-redesign R2](mockups/dashboard-restore/1.html)

**Outcome** Both Dashboard hosts show the same compact controls and
interactive Timeline under Decisions 1–3.

**Changes for members** See running work, attention counts and provider
capacity at a glance on the private host. Open each for details.

In `app/client/shell` and `app/client/timeline`, adapt the existing components.

- Fit brand and version, project and plan with progress, Plan, List, Board,
  Graph, Timeline, Needs you, Running, capacity meters, connection, Insights
  and Settings with Retriever in one desktop row. Use compact labels and
  popovers with direct routes. Show permitted counts, freshness, partial
  coverage, stale readings and missing data distinctly. Keep local defaults,
  receiver root `/plans`, aliases and role restrictions.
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
reconnect and permission loss. Test unavailable, limited and expired data.
Verify an offline or stale source cannot inflate live counts.

### Slice 2: Share a bounded plan snapshot with approved Dashboard viewers

- **Status:** proposed

**Outcome** A paired viewer can read a complete, validated project snapshot
from the selected default plan source under Decisions 2 and 3.

**Changes for members** Settings → Machines explains exactly which new
fields, viewers and retention a project owner can approve or withdraw.
Existing grants alone continue to share only their original fields.

Own the contracts in `app/shared`, publisher, machine exchange, receiver
read route, owner controls and dated privacy and recovery documentation.

- Negotiate workspace channel 4 for detail while retaining history on 3
  and 4 and existing feeds on all supported versions. Use the existing
  project grant and owner channels. Start detail off. Require a new
  versioned disclosure, source offer,
  receiver viewer selection and source confirmation. No new pairing.
  Bind relationship, grant and approval, both project generations, selected
  source generation, summary permission revision, disclosure, audience and
  detail approval generation and revision. Check at export, admission and
  each authenticated viewer read. A change or expansion requires fresh
  authority and a fresh read. Prioritize withdrawals over transfers. Do
  not consume an existing feed's reserved capacity or change its audience.
- From one fresh `readSummaryPlanTexts` and `buildSliceSnapshot` result,
  publish ordered keys and states, plain titles (160 characters), a short
  slice outcome or summary (240), explicit merge policy if set, gate
  presence, parser readiness, exact target references and their resolved
  flags. Count unaddressable waits separately. Omit unsafe text before
  shortening and mark omissions. Exclude raw Markdown, arbitrary dependency
  and gate text, paths, branches, links, PR details and comments. Warn that
  excerpts may reveal sensitive project information. Validate strictly at
  both ends. Never transmit the parser object.
- At `8892084f` the parser returned 32 plans, 187 slices and 173 dependency
  entries. Keys and states took 7,206 UTF-8 JSON bytes. Flat slice refs,
  states, titles and targets took 24,777 bytes, already over 24 KiB.
  Including summaries, readiness and merge policy took 96,700 bytes.
  Keep support for 128 plans and 512 slices. Split one immutable read
  into bounded parts of at most 24 KiB each including the
  publication envelope. Limit a read to 1 MiB total across up to 64 parts,
  one pending read per scope and 32 scopes. Discard unfinished reads after
  a minute. Use compact target indices, a revision covering all fields,
  read time, part count and ordinal. Validate uniqueness, bounds, references,
  revision and completeness before atomic replacement. Reject mixed, superseded or
  replayed reads. Surface capacity or size failures. Never silently truncate
  the graph or depend on fitting a parallel v1 message.
- Keep only the last complete copy in receiver memory plus bounded staging.
  Current lasts at most one minute. Permit last known up to 72 hours from
  the same read only with disclosed retention and matching saved-plan
  approval for that viewer at publication and read. Apply existing skew
  and deadline rules. Failure, retry and reconnect never extend them.
  Label failed refresh. Clear on
  restart, expiry, replacement or loss of authority, including staged data.
  A retention withdrawal leaves only any still-permitted current access.
- Follow the Dashboard history route's pattern for a versioned, uncached
  viewer index and project read by opaque revision. Filter both by the
  authenticated device. Reject stale revisions. Include source, read time,
  deadline, coverage and refresh state. Keep owner routes off the viewer.

**Verify** Test with disposable source Git, real owner actions, sender,
receiver and paired read. Cover all fields, redaction, audience isolation,
grant changes mid-transfer, source switches, revocation, bad parts, skew,
restart and deadlines. Round-trip a repository-sized fixture and 128 plans
with 512 long multilingual slices over many parts without starving other
feeds. Exercise explicit over-limit errors. Compare v1 bytes, test both
upgrade orders against 4.4.0 and old tabs. Preserve revocations on rollback
and block downgrade if the previous reader rejects retained state.

### Slice 3: Restore List, Board, Graph and the plan inspector

- **Status:** proposed

**Outcome** Local data and permitted receiver data use the same compact
views under Decisions 1–3. Missing capabilities stay visible.

**Changes for members** Read titles, follow a slice without losing context
and switch to a focused Plan outline on the receiver.

Own `app/client/plans`, slice detail and Dashboard presentation tests.
Use local data and a typed fixture for the proposed fields. Keep the
existing receiver working with only keys and states.

- Match the tagged dark surfaces, thin rules, mint selection, muted mono
  references, bold titles, status badges, 14px gutters and 268px sticky
  rail. Keep natural content height. Leave the area below short projects
  free. Show compact source and freshness information once per project.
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
- Show a useful progress overview with links when nothing is selected.
  Selection shows title, summary, state, plan, merge and gate facts,
  linked prerequisites and dependents, verified tasks and waits when
  available. Keep selection during refresh, explain hidden or missing
  selections and allow closing back to overview.
- Keep `/plans` as a project and plan overview. Make receiver `/plan` a
  readable outline in source order with progress, slice headings, summary
  paragraphs and links to inspect or follow dependencies. Keep `/slice`
  and source-PC guidance. Preserve the local document reader, worktree
  versions, comments, drafts and replies.

**Verify** With the comparison fixture, show 3/7 merged, four open rows,
lanes of 2, 1 and 1, and seven nodes in four columns with eight edges.
Inspect Aa, follow 7 and return. Test mixed projects, filters, sheets,
local reader actions and a keys-only receiver with unknown readiness.

### Slice 4: Connect the shared views to the approved source

- **Status:** proposed
- **Depends on:** Slice 2, Slice 3

**Outcome** The private Dashboard renders the actual published graph and
details and removes them when access ends, preserving Decisions 1–3.

**Changes for members** Approved projects show readable plans and connected
slices. Other projects explain what is available and where to find more.

This needs Slice 2's viewer read and Slice 3's capability-aware workspace.
Wire them through `app/client/data` for Dashboard only. Resolve one complete
permitted snapshot per project on the receiver. Prefer current over saved.
Within that class use the entire detail copy while valid unless a newer
v1 read contradicts its keys or states. Fall back to v1 in that case.
Show the chosen copy's own read time. Never join by label or attach edges
to a different revision. Carry explicit unknowns
through filters, counts, plan picker and inspector. Drop detail on expiry,
withdrawal, changed source, logout or lost authorization, including stale
responses in flight. Revalidate on reconnect and viewer scope changes.
Preserve separately valid bookmarks.

**Verify** Run the comparison through a real isolated publisher, receiver
and paired browser, including last known after the source stops. Repeat
Slice 3's assertions and captures. Test equal keys in two projects,
cross-plan links, `of`, reload, Back, selection across all five tabs and
permission loss with a tab open. Check limited and unapproved viewers,
legacy publishers, history and live updates. Compare Companion routes,
requests, responses and screenshots with the unchanged baseline.
