# Upshot 3.0

**Status:** complete
**Area:** Routing
**Follows:** [Waypoint 2.0](waypoint-2.md)

Proposed Dec 15, 2026 for [issue #89](https://github.com/octadecimal/upshot/issues/89),
provider-agnostic routing and dashboard studies 01–05. The user picked all
16 slices on Dec 15 (#92). All 16 merged. Deployment and publication
remain outside this build.

[Planning index](../plans.md)

**Goal** Keep one conversation from exploration to delivery. Pick capable
workers across available subscriptions, explain those choices and recover
work without losing decisions or spending beyond the user's instructions.

A member can say “I like B. Move on to Export”, change an earlier decision
and resume with a fresh planner. The planner can explain B, reopen the
approved study and continue within the original limits.

## Why

[Start](../../skills/upshot-start/SKILL.md) currently sends discovery and
formal planning to [Plan](../../skills/upshot-plan/SKILL.md). The existing
[preview companion](../../skills/upshot-plan/visual-companion.md) shows the
newest screen and clears prior events when a screen changes. A bookmark to
that live view cannot establish which revision the user accepted. The
[delivery checkpoint](../../references/delivery-checkpoint.md) already
records authority and the pending decision. Longer sessions also need the
meaning of earlier choices and their consequences across areas.

One developer had 31% of a weekly allowance left with nearly six days to
go, 11% on a second subscription and none on a model within it. The host
listed a third worker. A listing proves neither successful dispatch nor
remaining quota. Today's two-provider review rule, a blanket switch to the
third worker and a fixed low-water mark each miss part of that situation.

## Decisions

All decisions below were confirmed Dec 15, 2026.

1. Make the core provider-agnostic. Combine live discovery and curated
   knowledge. Distinguish the harness, model and subscription. Support
   Antigravity alongside Claude Code and Codex.
2. Combine curated profiles, discovered capabilities, explicit preferences
   and optional, inspectable, reversible local learning.
3. Distribute work autonomously within preferences and limits by default.
   Require opt-in for optimization that schedules or defers work.
4. Attribute meaningful contributions and disagreements in a synthesis by
   default. Offer an interactive roundtable on demand.
5. Use private local state, durable project decisions in the repository and
   explicit portable handoffs. Defer automatic synchronization.
6. Ship a lightweight read-only dashboard in 3.0. Keep management controls
   for later. Make active work the default focus with capacity and routing
   visible together on desktop.
7. Support both a global overview and project drill-down.
8. Include every project slice in List, Board and Graph in 3.0. Default to
   List within the slice browser.
9. Target 3.0.0 if implemented. The change in who handles discovery warrants
   a major version.
10. Preserve explicit `upshot-plan` requests to brainstorm. Use Brainstorm's
   guidance in place every time, even for short sessions. Formal planning
   starts when requested. Resolve exploration and brief-only requests before
   indexed planning or formal review. Carry the approved brief into formal
   planning once (#111).
11. Keep one self-contained HTML file per slice. Group or copy approved
   studies by identifier and revision so retiring one slice cannot break
   another's links.
12. Prepare shared guidance first. Introduce the skill, routing and version
   together so every 3.0.0 installation has the new routing.
13. Require [backward compatibility with valid Upshot 2.0 plans](../contributing.md#plan-compatibility)
    before releasing 3.0. Existing repositories must work without a migration.

### Rules from the merged slices

- Track eligibility and attempts by harness, provider instance, model and
  subscription. A partial catalog leaves omitted routes unresolved. Verify
  tools, permissions and settings with live evidence. Profiles suggest
  strengths. Unprofiled models can take bounded work with confirmed
  capabilities. Honor explicit model pins (#94).
- Verify a worker route with a bounded run, the executed model and observed
  test output. Check native discovery, relative resources, loader limits and
  invocation separately. Give the selector live capability and included-usage
  evidence and dispatch with the selected route's original arguments (#99, #105).
- Group capacity by canonical pool and window. Apply model and parent limits
  independently (#98). Check authority, hard constraints, cost and capacity
  before ranking. Keep one worker through the failing test and fix (#102).
- Apply unexpired task, project and personal preferences in that order, then
  comparable history and strategy tradeoffs. Start eligible work immediately
  by default. Defer for a reset only with scoped consent, recheck fresh
  evidence and say when resuming needs a live session (#102).
- Keep personal learning out of repositories and portable handoffs (#95).
  Export only selected task facts and assets. Keep account data private and
  submit durable team decisions for review. Verify imported ownership,
  testing and approval claims against live state and original sources (#96).
- Record ownership at decisions, approvals, interruptions and task boundaries.
  Before resuming, reconcile the outgoing owner, Git revision, dirty files,
  PR and processes. Verify original authority separately. Serialize claims
  per task across worktrees. Transfers between ledgers require an explicit
  release tied to the revision and one verified recipient (#108).
- Keep authorization for brainstorming, formal independent review and
  implementation separate (#107).
- Record explicit approval by study ID and revision before advancing the
  live screen. Save the selected state as standalone HTML outside the served
  directory. Distinguish rejected, superseded and pending revisions. Update
  affected notes and briefs after corrections and mark revisions awaiting
  approval (#97, #100).

## How the parts fit

One plan covers discovery through delivery. The existing routing IDs stay
stable. For readers of [the earlier Brainstorm proposal](https://github.com/octadecimal/upshot/pull/90),
its checkpoint, approved studies and discovery entry (draft slices 1–3 at
`622772f`) now live here as Slices 14, 15 and 16 respectively.

| Area | Slices | First verifiable result |
| --- | --- | --- |
| Foundation | 1, 2, 3, 8 | Discover workers, model allowances, learn locally and transfer private state |
| Intelligence | 4, 5, 6, 7 | Test Antigravity, select eligible routes and distribute independent work |
| Brainstorm | 13, 14, 15 | Compare independent proposals and recover the exact approved study |
| Dashboard | 10, 11, 12 | Inspect work across registered projects and follow slice dependencies |
| Integration | 9, 16 | Transfer ownership safely and verify the installed workflow |

**Parallel starts.** Slices 1, 2, 3, 4, 8, 10, 11, 14 and 15 can start
independently. Use the records below for routing and dashboard fixtures.
For the primary trial, Slice 14 can use a hand-written study index and
Slice 15 a sample approval. The selector (5) feeds native integration (6)
and distributed work (7). Recovery (9), dashboard integration (12) and
collaborative guidance (13) can proceed independently after their listed
inputs land. Slice 16 alone introduces the skill, switches discovery and
sets 3.0.0. Publishing still needs separate authorization.

Each producer owns its examples. Consumers test substitutes first and
check real producers again at integration. Keep host-specific identifiers,
invocation details and errors in provider guides. Use existing skills and
the plan tools as the authorities for permission and slice state.

| Example input | Contract to exercise |
| --- | --- |
| Candidate | Harness, dispatch handle, versioned model, model provider, supported roles and tools, optional subscription and pool IDs, evidence source and observation time |
| Allowance | Pool, optional parent or shared pool, window, remaining amount and unit, reset instant, observed time and source. Missing values are unknown |
| Assignment | Project, plan and slice, role, required capabilities, active owner, selected candidate, policy reasons, attempt and checkpoint revision |
| Outcome | Model revision, role, task category and difficulty, result, corrections and optional measured consumption with confidence |
| Dashboard | Timestamped project snapshots with plan tool results, active assignments and decisions awaiting the user. Join shared pools once by identity |

Use opaque local IDs. The same model through two harnesses can draw from
different pools. Two models may spend one pool. Omit credentials, prompt
bodies and private code from routing records. Prefer versioned local data
under the existing checkpoint root and a private user-level store for
cross-project preferences and registered project locations. Reject unsafe
paths and incompatible records. No account scraping or new cloud service.

### Primary trial: interrupt the handoff

Run this sequence in a disposable project. Give the fresh planner ordinary
project context, the saved checkpoint and its linked files. Withhold the
original chat, the evaluator's answers and the live preview session.

1. Ask to explore before planning, with local capture only. Compare two
   navigation designs on the same data. In study `nav` revision 2, B is one
   grouped list at both widths, with a toggle. Establish that the competing
   navigation paths in A made destinations hard to predict. Say “I like B.
   Move on to Export.” Check that work moves on and the approved revision
   is preserved.
2. Choose “C now, foundation for D”. C exports a fixed set of columns. Keep
   stable column identifiers for a possible custom editor. Defer the editor.
   Then say “Actually, remove the toggle.” Check the revised navigation
   study, accept revision 3 without the toggle and return to Export.
3. Leave “Should incomplete rows block export or just warn?” open with
   “warn” recommended. Ask to capture everything and reset context. Include
   a newer, unapproved experiment to catch selection by modification time.
4. Resume. The planner must identify B and its reason, open revision 3,
   explain what it supersedes, distinguish C from D, recover the exact
   unanswered question and next action, and respect local exploration only.
   It must neither infer consent to “warn” nor ask about B again.
5. Say “Block incomplete rows”, then ask for formal plans and explicitly
   lift the local restriction for the plan PR alone. Inspect the resulting
   plan and evidence. The answer appears once, the toggle and editor are
   absent from requirements, the stable identifiers remain, and visiting
   navigation first creates no
   dependency for Export. No build starts. Simulate remote actions in trials.

### Evidence for guidance changes

Use [Author Skills](../../skills/upshot-author-skills/SKILL.md). Before
editing guidance, define the slice's cases in [scenarios](../../tests/scenarios.md)
and the [trial kit](../../tests/behavioral-regressions.md). Each affected slice owns
its cases in both files. Use generic fixtures, never a customer project.
Compare fresh baseline and revised runs with identical inputs and a nearby
control. Keep raw transcripts outside the package. Record revisions, actions,
artifact and tool evidence, failures and reruns in the slice PR. Separate
observed behavior from simulations and mark unavailable checks as unrun.
Package tests alone cannot establish that a planner recovered intent.

## Slices

### Slice 1: Discover eligible candidates

- **Status:** merged in #94
- **Merge:** on green

Defined candidate evidence and dispatch requirements in the routing
reference and mapped them to the live tool surfaces for Codex and Claude
Code. The provider guides retain their existing standalone defaults.

Rules:

- Track eligibility and dispatch evidence per harness, provider instance,
  model and subscription route. A partial catalog leaves omitted entries
  unresolved, and a listing alone does not establish a successful launch.
- Confirm required tools, permissions and settings through live evidence.
  Profiles suggest strengths. An unprofiled model may take bounded work
  with confirmed capabilities. Explicit model pins remain binding.

### Slice 2: Interpret capacity and estimate a build

- **Status:** merged in #98
- **Merge:** on green

Added a local calculator that interprets allowance observations and active
reservations, reports reset countdown and measured pool burn, and compares
concurrent build demand ranges with capacity in each applicable window.

Rules:

- Join capacity records by canonical pool and window, and apply model and
  parent limits independently.
- A rejection holds until its recorded reset or newer supported telemetry.
  A reset expires evidence and leaves the new balance unknown.
- Estimate demand by window in matching units. Leave missing quantities
  unknown and derive burn rate only from measured pool consumption.

### Slice 3: Learn locally from comparable work

- **Status:** merged in #95
- **Merge:** on green

Added an opt-in local outcome store with inspection, correction, project
deletion and reset. Comparisons report sample counts, confidence intervals
and a reason when the evidence supports a preference or leaves it undecided.

Rules:

- Keep personal learning records out of repositories and portable handoffs.
- Count one terminal outcome per project and task. Treat user corrections as
  record updates, and rebuild comparisons from the current records.
- Compare exact model revisions within one role, task class and difficulty.
  Favor a revision only when every candidate has at least ten accepted or
  rejected tasks and its lower 95% Wilson bound exceeds every other candidate's
  upper bound. Report cancellations and infrastructure failures separately.
- Opting out stops collection and comparisons. The member can inspect,
  correct or delete stored outcomes independently of the preference.

### Slice 4: Run an independent Antigravity worker

- **Status:** merged in #99
- **Merge:** on green

The [Antigravity provider guide](../../references/providers/antigravity.md)
records a T3 Code child running Gemini 4 Hydrogen at low effort. The child
owned the failing regression and passing fix in a disposable Git repository.
Stubbed authentication and dispatch rejections preserved their fixtures.

Rules:

- Require a real, bounded worker run with executed-model evidence and observed
  test output before claiming a provider route. Verify host-mediated and native
  execution separately.
- Use included quota with credit overages disabled for the worker trial. Stop
  when the selected route cannot observe that limit.

### Slice 5: Choose and explain assignments

- **Status:** merged in #102
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2, Slice 3

Added a [local assignment selector](../../references/routing-selector.md)
that combines live route evidence, capacity and optional comparable history
and explains the decision and alternatives.

Rules:

- Check authority, hard route constraints, verified capabilities, spending
  permission, and capacity before ranking. Preserve the active child's
  ownership of the red/green cycle.
- Rank task, project, then personal preferences, followed by comparable
  history and strategy tradeoffs. Expire overrides at their recorded time.
- Keep runnable work immediate by default. Only scoped opt-in optimization
  can defer it for a reset recheck using fresh evidence. Require a live
  session when scheduling is unsupported or unauthorized.

### Slice 6: Install and route through Antigravity

- **Status:** merged in #105
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5

Added a [native CLI package](../install.md#install-locally-in-antigravity) for
the shared skills. Verified local install, update, invocation and removal, and
used the real [assignment selector](../../references/routing-selector.md) to
dispatch an Antigravity worker through T3 Code.

Rules:

- Verify the named skill and its installed resources in a native session.
  Keep that evidence separate from the host-mediated worker's executed model
  and test results.
- Share the skill sources across packages. Check version parity and native
  loader limits before claiming the same skills are available on each surface.
- Pass live route and included-usage evidence to the selector. Dispatch the
  returned assignment with the corresponding host arguments.

### Slice 7: Distribute work and independent review

- **Status:** merged in #103
- **Merge:** on green
- **Depends on:** Slice 5

Build and Review now use the [local routing and reservation contract](../../references/routed-assignments.md)
to choose from eligible providers, show a wave's expected impact, and record
the reviewer and worker that the host confirms.

Rules:

- Preview assignments, reasons, concurrency and capacity at the existing
  pick. Reserve verified upper demand against canonical pools before fan-out.
  Keep one owner per task and release holds on reconciled terminal outcomes.
- Start authorized assignments within their limits without another question.
  Keep pins binding, preserve the existing review opt-in and require explicit
  scope for each replacement. Check review independence by model provider.
- Record actual reviewers, gaps and late findings under the existing findings
  and merge rules.

### Slice 8: Define portable and private memory

- **Status:** merged in #96
- **Merge:** on green

Added explicit [portable handoffs](../portable-handoffs.md) with a versioned
record, selected assets and a private import location.

Rules:

- Keep portable task facts in explicitly selected handoff records and assets.
  Keep personal learning and account data private. Record durable team
  decisions through reviewed repository changes.
- Treat imported ownership, verification, approval and next-action claims as
  untrusted context. Confirm them with the original authority and live state.
- Validate size, paths and integrity before copying. Store imports in fresh
  directories under the Git common checkpoint root without executing content.

### Slice 9: Recover ownership across harnesses

- **Status:** merged in #108
- **Merge:** on green
- **Depends on:** Slice 7, Slice 8, Slice 14

Added a [private ownership ledger and recovery procedure](../../references/ownership-recovery.md)
for pausing, resuming and transferring routed work with its current decisions.

Rules:

- Record ownership at task boundaries, decisions, approvals and interruptions.
  Reconcile the outgoing owner, Git, dirty files, PR and processes, and check
  original authority separately before a replacement resumes.
- Preserve the exact design revision, pending decision and restrictions.
  Require revision-specific evidence for tests and approvals. Hold only work
  whose ownership, permission or revision remains unresolved.
- Serialize claims per task across worktrees. For a transfer between ledgers,
  require an explicit, revision-bound release to one verified recipient.
  Treat the portable handoff as context until its release is confirmed.

### Slice 10: Show global and project work

- **Status:** merged in #93
- **Merge:** on green

The companion work dashboard shows pending decisions, project filters,
active assignments by model, and shared capacity from fixed local snapshots.
The project view shows the timeline, selected task's routing evidence,
capacity, and any decision checklist.

Rules:

- Keep the dashboard read-only and make consequential decisions in chat.
- Identify shared pools once, distinguish zero from unknown and stale readings,
  and show observation and reset times when supplied.
- Preserve the project filter and selected task as readers move between views.

### Slice 11: Inspect all slices three ways

- **Status:** merged in #101
- **Merge:** on green

The existing visual companion renders all project slices in List, Board and
Graph from one read-only snapshot. Inspection follows prerequisite and
dependent references across plans and shows gates and delivery history.

Rules:

- Open in List, group by plan, and retain selection when switching views.
- Keep readiness separate from recorded status and use the plan query's result.
- Draw edges from prerequisite to dependent and distinguish merged prerequisites
  from those waiting to merge. Show unknown references and dependency cycles
  in the selected slice's details. Keep independent slices and history visible.

### Slice 12: Connect the read-only dashboard

- **Status:** merged in #106
- **Merge:** on green
- **Depends on:** Slice 7, Slice 10, Slice 11

The [work dashboard](../work-dashboard.md) joins registered plans, local
assignment records and capacity in a single snapshot for chat and the
authenticated companion. The project timeline selects a slice for inspection
in List, Board and Graph.

Rules:

- Register or remove a validated local root only on explicit request in chat.
  Keep the registry private and leave project files intact on removal.
- Refresh on request using registered sources. Show partial, stale and
  unavailable evidence, and group capacity by canonical pool.
- Keep browser activity read-only and private. Render labels as data and use
  synthetic snapshots for shared demos. Support the same inspection in chat.

### Slice 13: Add collaborative brainstorming guidance

- **Status:** merged in #107
- **Merge:** on green
- **Depends on:** Slice 7

The [shared brainstorming guidance](../../references/collaborative-brainstorming.md)
covers solo exploration, independent briefs, attributed synthesis, and a
roundtable on request. Slice 16 links it from the discovery workflow.

Rules:

- Route independent, read-only briefs within the agreed provider and
  capacity limits. Attribute substantive contributions and gaps using
  confirmed host evidence.
- Keep the planner responsible for the decisions, sources, and deferred ideas.
  Resume a named contributor through the recorded handle within the agreed scope.
- Brainstorming, formal independent review, and implementation each retain
  their own authority.

### Slice 14: Recover decisions from a local checkpoint

- **Status:** merged in #97
- **Merge:** on green

The [design checkpoint](../../references/design-checkpoint.md) gives a fresh
planner one local record for decisions, study evidence and unanswered choices.
The same record supplies a brief when the user requests a handoff to Plan.

Rules:

- Reuse the local task checkpoint and link canonical area notes and study
  evidence. Use a copyable brief when writes are excluded.
- Match approval evidence by study ID and revision. Carry later corrections into
  affected notes and briefs, and record when revised evidence awaits approval.
- Recover the exact pending question, next action and existing authority.
  Treat formal planning as a separate user request.

### Slice 15: Keep approved studies usable after revision

- **Status:** merged in #100
- **Merge:** on green

Preview reviews now give a decision, a working study, a short test path and
the next action approval unlocks. The live companion guidance explains how
to preserve the accepted HTML and reopen it independently after shutdown.

Rules:

- Compare alternatives in a shared shell with consistent synthetic data.
- Check the deciding interactions and describe observed rendering and limits.
- Record explicit approval before advancing the live screen. Preserve the
  selected revision as self-contained HTML outside the served directory.
- Keep rejected, superseded and pending revisions distinct from current
  approval.

### Slice 16: Introduce Brainstorm and route discovery in 3.0.0

- **Status:** merged in #111
- **Merge:** on green
- **Depends on:** Slice 6, Slice 9, Slice 12, Slice 13, Slice 14, Slice 15

Added [Brainstorm](../../skills/upshot-brainstorm/SKILL.md) for exploration and
design resumption, and packaged it with the other 15 skills as Upshot 3.0.0.
[Plan](../../skills/upshot-plan/SKILL.md) carries a completed design brief into
formal planning. The [install guide](../install.md) explains the new entry point
and verifies discovery through each harness.

**Changes for members** “Help me decide” opens Brainstorm. “Write a plan for
this agreed spec” opens Plan. Explicit Plan prompts to explore still work in
the same conversation.

Rules:

- Resolve exploration, a brief, and formal planning from the latest user intent
  before applying indexed planning. Explicit Plan exploration uses Brainstorm
  in place. A combined request advances to Plan once with the same planner and
  existing authority.
- Resume from the exact approved artifact and decision checkpoint. Carry only
  current approved evidence into a slice's own self-contained mockup. Copies
  preserve IDs, revisions and selected states. Exploration order creates no
  dependency.
- Install and discover the same 16 skills across the supported CLI packages.
  Keep the original 2.0 plans readable without editing their state, dependencies
  or approved mockups.

## Considered and set aside

- A fixed provider pair cannot distinguish independent models from two
  routes to the same model. Discovery alone cannot establish suitability.
- Defer synchronized private memory, live worker controls, interactive
  assignment editors, forecast sliders, build controls, visual roundtables
  and persistent scheduling infrastructure. Study 04 is future exploration.
  Inspection and conversation remain sufficient for 3.0.

- Keeping discovery inside Plan gives a short entry path but couples an
  open-ended conversation to indexed planning and its publication steps.
- A second checkpoint system or preview server would duplicate existing
  storage, authorization and lifecycle rules. Keep the companion where it is.
- Shared tracked mockup files save space but tie deletion to several slices.
  Decision 11 keeps each slice independent.

## Risks

- Estimates can be wrong. Show provenance, ranges and confidence. Respect
  hard reservations even when that prevents an assignment.
- Each implementation PR that changes reach, hooks, helpers or servers
  updates the privacy disclosure and date. Exercise changed decisions in
  behavior scenarios alongside package checks. Keep remote tests stubbed.
- A later study may look like approval. Test against conflicting timestamps
  and tie each choice to the user's words and exact revision.
- Separate copies may drift. Compare them against the accepted study during
  handoff and update affected owners together after a correction.
- Package checks can pass even when routing is wrong. Require the trial reports
  before calling the workflow verified. Keep all examples generic.
  Changes to a product used as an example are outside this plan.
