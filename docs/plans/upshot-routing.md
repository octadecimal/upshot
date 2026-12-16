# Upshot 3.0

**Status:** proposed

Proposed Dec 15, 2026 for [issue #89](https://github.com/octadecimal/upshot/issues/89),
provider-agnostic routing and dashboard studies 01–05. No slice, merge,
deployment or publication is authorized.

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
   starts when requested.
11. Keep one self-contained HTML file per slice. Group or copy approved
   studies by identifier and revision so retiring one slice cannot break
   another's links.
12. Prepare shared guidance first. Introduce the skill, routing and version
   together so every 3.0.0 installation has the new routing.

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

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** The routing reference and provider guides define a common
candidate and dispatch contract (decision 1).

**Changes for members** Ask which models are available and which tools or
permissions each role needs. Preserve existing standalone defaults.

Translate live discovery, child support, isolation, history, effort and
follow-up for both existing hosts. Distinguish a partial list, a listed
candidate, a successful dispatch and a rejection. Profiles may suggest
strengths but cannot grant a capability. Unknown models may take bounded
work only with confirmed capabilities. Keep explicit model pins binding.

**Verify** Replay a truncated catalog, a listed but disabled provider, an
unknown model and the same model billed through two harnesses. Confirm no
invented tool, identifier, price or silent replacement.

### Slice 2: Interpret capacity and estimate a build

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** One capacity calculation handles overlapping windows and shared
pools without double counting (decision 3).

**Changes for members** See remaining capacity, reset times, reservations
and an estimated range before a build when evidence supports one.

Prefer supported telemetry, then labeled local estimates, dated user input
and observed exhaustion. Let newer authoritative corrections supersede old
samples. An explicit rejection overrides optimistic estimates until reset
or fresh confirmation. Track short, weekly and model windows separately.
Check every applicable limit, deduplicate shared pools and account for
concurrent reservations. Expire stale observations. Never treat a reset
as proof of a full balance. Distinguish time to reset from recent burn rate.
Report missing evidence instead of manufacturing a percentage. Never turn
on overages, buy credits or change billing.

**Verify** With a fixed clock replay the example above, two jobs sharing a
pool, a stale screenshot, conflicting observations and an imminent reset.
A depleted model cannot spend its parent's remaining 11%. An unknown pool
stays unknown. Attribute no concurrent usage to a job without evidence.

### Slice 3: Learn locally from comparable work

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** Comparable outcomes inform choices without exporting history
(decisions 2 and 5).

**Changes for members** Opt in, inspect sample sizes and reasons, correct
observations, forget a project or reset all learning. Opting out stops
collection and use.

Separate model revisions, task classes, difficulty and roles. Record
first-pass acceptance, rework, attempts, timing and measured usage when
available. Count retries once per task and distinguish cancellations and
infra failures. Document a conservative minimum sample and confidence rule
before applying a ranking. Keep aggregates rebuildable after deletion and
personal learning separate from repository files.

**Verify** Compare unequal task mixes, sparse history, duplicate completion
events and a new model revision. Remove one project and reproduce results
from the remaining records. With learning off no outcome is persisted.

### Slice 4: Run an independent Antigravity worker

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** Verify a bounded task through an exposed Antigravity dispatch
route against a disposable repository (decision 1).

**Changes for members** See whether a Gemini worker can actually receive
a brief, own tests and implementation, and return evidence.

Own the Antigravity provider guide. Check live tools, supported models or
tiers, workspace mode, clean history, cancellation and follow-up. Distinguish
a host-mediated child from native execution. Record unsupported paths.
A test account or available subscription suffices. No upgrade is required
by this plan. Do not silently fall back to a metered API.

**Verify** Test missing authentication and rejection with stubs. For the
positive case record the actual route, model evidence, failing then passing
test and changed paths. A catalog entry or simulated run cannot certify it.

### Slice 5: Choose and explain assignments

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2, Slice 3

Picked for a build by the user on 2026-12-15.

**Outcome** One selector applies the actual discovery, capacity and local
history contracts together (decisions 1–3).

**Changes for members** Set project or personal preferences conversationally,
reserve an allowance until a time and ask why a worker was chosen.

Filter by authority, explicit constraints, capabilities, cost permissions
and hard limits first. Within eligible choices prefer explicit task then
project then personal preferences, credible comparable history, curated
profiles and conservative defaults. Respect one worker's red/green cycle.
Balance capacity, expected use before reset and handoff costs. Preserve
unknowns. If a hard constraint cannot be verified, explain and hold that
assignment. Never change the foreground model implicitly.

Offer balanced, quality, conserve, utilize and manual strategies. Temporary
overrides expire. Only opt-in optimization may delay otherwise runnable
work or change scheduling to exploit resets. Use a supported scheduler
only within explicit scope, otherwise report that resumption needs a live
session. Do not create work to spend unused quota.

**Verify** Repeat a selection with and without history. Test conflicting
pins, an expiring reserve, a low remaining balance near versus far from
reset, and a task already in flight. Ensure the default never silently
defers work. Show the rejected alternatives and the decisive constraint.

### Slice 6: Install and route through Antigravity

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 4, Slice 5

Picked for a build by the user on 2026-12-15.

**Outcome** Use the proven worker route in the real selector and ship a
native installation path (decisions 1 and 3).

**Changes for members** Install, invoke, update and remove the same skills
through a third harness. Existing installations keep working.

Verify [plugin discovery](https://antigravity.google/docs/plugins/) and
[subagent support](https://antigravity.google/docs/subagents/) against
installed surfaces. Cover manifest, instructions, relative resources,
startup, permissions, packaging and version parity. Gate each advertised
feature on evidence for that surface. Keep shared prose in one copy.
Leave other plugins and user instructions intact.

**Verify** Exercise clean install, upgrade, discovery, a named skill and
removal in temporary homes. Check both existing packages. Demonstrate a
real routed worker and native entry separately. Document gaps explicitly.

### Slice 7: Distribute work and independent review

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 5

Picked for a build by the user on 2026-12-15.

**Outcome** Build and Review use the selector across any number of eligible
providers (decisions 1–3).

**Changes for members** See the proposed assignment per slice, explanations,
concurrency and expected capacity impact at the existing build pick.
Once authorized, start eligible assignments within the user's limits
without a second confirmation. Preserve the existing review choice and
its scope.

Replace the binary other-provider lookup with an ordered eligible set.
Check model provider independence separately from harness identity. Honor
pins, scoped replacement authority, read-only review and existing handoff
rules. Keep one owner per coupled task. Reserve capacity before fan-out and
release it on completion, cancellation or reconciled failure. Ask once at
the existing review boundary. Report actual reviewers and gaps.

**Verify** Route six independent tasks with one unavailable reviewer, a
shared pool and two harnesses exposing the same model. Exercise single-host
operation, a rejected pin, an unapproved substitute and a late review.
Confirm a routine pick within limits starts without an assignment prompt.
Preserve current findings accounting and merge authority.

### Slice 8: Define portable and private memory

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** A user can explicitly export and import a scoped handoff
without synchronizing machines (decision 5).

**Changes for members** Inspect what travels, what stays local and which
project decisions are suitable for a reviewed repository change.

Separate task facts from durable team decisions and personal preferences.
Reuse the checkpoint location. Define a versioned manifest for goals,
constraints, rejected alternatives, approved study revisions, source
commit, task ownership, verification evidence, pending question and next
allowed action. Include only selected portable assets with relative paths
and integrity checks. Exclude personal learning, account data and secrets.
Treat imports as untrusted data. Enforce size and path limits, refuse
traversal and symlinks and never execute imported instructions.

**Verify** Round-trip a synthetic handoff between two temporary roots.
Reject tampering, missing assets and path escapes. An imported claim of
approval cannot grant permission. Check private records stay untracked.

### Slice 9: Recover ownership across harnesses

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 7, Slice 8, Slice 14

Picked for a build by the user on 2026-12-15.

**Outcome** Reconcile actual assignment ownership with the portable
manifest and Brainstorm checkpoint before resuming (decisions 3 and 5).

**Changes for members** Pause, resume or intentionally transfer work.
Recover after compaction or exhaustion without repeating accepted choices.

Record checkpoints at decisions, approval, task boundaries, interruption
and handoff. Bind transfers to a revision and a single active owner. Verify
the outgoing worker stopped before a replacement edits. Reconcile live
Git, dirty files, PRs, processes and original authority. Carry restrictions
forward. Hold only ambiguous work when ownership, permission or revision
cannot be established. Require explicit release for offline transfers
where another machine's state cannot be checked. Never assume two local
locks protect different machines.

**Verify** Interrupt after a failing test and during a review. Race two
resumes, replay a stale export and change a tested revision. Confirm one
writer, no lost edits, no new approvals and no duplicate PR.

### Slice 10: Show global and project work

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

Mockup: [Work and capacity, studies 02 and 03](mockups/upshot-routing/10.html)

**Outcome** Render the approved global overview and project work view from
fixed local snapshots (decisions 6 and 7).

**Changes for members** See what needs attention, filter active or waiting
projects and open a project to inspect work, routing and shared capacity.

Use the existing visual companion. Show the project timeline first, then
the selected task's rationale, model, harness, subscription and learning
evidence. Show remaining capacity, timestamps, resets and missing readings.
Count shared subscriptions once globally. Keep project context and filters
on return. Use natural conversation for all consequential actions.

**Verify** With four fixture projects, inspect a fallback review, filter
waiting work and return to the same list. Compare zero, stale and unknown
amounts. Check keyboard operation and narrow and desktop layouts.

### Slice 11: Inspect all slices three ways

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

Mockup: [Atlas slice browser, study 05](mockups/upshot-routing/11.html)

**Outcome** Render List, Board and Graph over the same plan tool results
(decisions 6–8). Only the three slice views and their inspection behavior
from study 05 are in scope.

**Changes for members** Open every slice across all project plans. Switch
views without losing selection. Follow a prerequisite back to its plan.

Use stable plan and slice references. List groups by plan and filters by
status. Board groups by recorded status with readiness shown separately.
Graph includes independent nodes, cross-plan dependencies and clear
direction from prerequisite to dependent. Distinguish satisfied and
waiting edges. Surface gates, unresolved references and cycles without
inventing readiness. Preserve historical states and PR links. Offer
keyboard-accessible equivalents for graph navigation. No drag-to-authorize.

**Verify** Compare IDs across all views with the nine-slice fixture.
Follow B2 to B1 to A1. B1 is ready, B2 authorized but blocked, B3 still
proposed even after its prerequisite merges. Test a missing plan, duplicate
slice numbers across plans, an empty project and a large graph.

### Slice 12: Connect the read-only dashboard

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 7, Slice 10, Slice 11

Picked for a build by the user on 2026-12-15.

**Outcome** Join the real assignment and capacity records to both views
through one read-only snapshot (decisions 2, 5–8).

**Changes for members** Ask for the dashboard or a specific project.
Keep all information available conversationally without a browser.

Slice 12 owns registration. On an explicit request in chat, resolve the
named local repository root, validate it and add it once to the user's
private registry. Show the registered path. Limit discovery to registered
projects and never enroll neighboring repositories. Removing a registration
leaves project files intact. Refresh snapshots on request. Mark partial,
stale or unavailable sources. Use companion authentication and isolation,
escape untrusted labels and links, and keep private dashboard data out
of committed mockups, shared previews and logs. No mutation endpoints,
background service or automatic cross-machine discovery.

**Verify** Register the same root twice and confirm one entry. Remove it
and verify it disappears on refresh with files unchanged. Register and
open two projects sharing a pool, select a slice from the
timeline and return through the global filter. Deny an unregistered path,
a forged request and script-bearing project names. Compare chat and UI
against the same snapshot. Run with the browser unavailable.

### Slice 13: Add collaborative brainstorming guidance

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 7

Picked for a build by the user on 2026-12-15.

**Outcome** Implement independent briefs, attributed synthesis and an
on-demand conversational roundtable in shared guidance (decision 4).
Use Slice 7's actual dispatch and independent review rules to separate
brainstorm contributions from formal plan review. Exercise this guidance
with a sample brief before Slice 16 makes it discoverable.

**Changes for members** Ask for a quick single-planner exploration, a
collaborative challenge or an explicit deep exploration. Receive one
synthesis with attribution. Invite a contributor back on demand.

Keep quick work lightweight. Offer collaboration for substantial work.
Obtain consent before extra provider work and respect the scope of prior
review choices. Give each contributor an independent brief before showing
other answers. Let the planner compare, challenge and synthesize. Preserve
dissent, sources, decisions and deferred ideas. A roundtable reply grants
no implementation authority. Do not imply an unavailable model answered.

**Verify** Give two contributors the same question without revealing each
other's answers. Recover a disagreement and its source, invite one named
contributor back and preserve the planner's decision record. Repeat with
one unavailable provider and with no consent for additional work. Confirm
no contributor response authorizes a build or replaces plan review.

### Slice 14: Recover decisions from a local checkpoint

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** A fresh planner can continue a visual or nonvisual discussion
from a compact record. The same record can supply a design brief to Plan.

**Changes for members** A short exchange can stay in chat. Members who ask
to capture a longer session can return to the next real question.

Extend [the checkpoint](../../references/delivery-checkpoint.md) with a
link to a short shared design reference. Give an optional worked example
using the primary trial. Keep one source for each decision.

- Use the existing task checkpoint under `<git-common-dir>/upshot/`. Link
  focused area notes and a study index for longer work. Outside Git, use an
  agreed durable task directory when permitted. If writes are excluded,
  offer a copyable brief and state what will survive. Avoid transcript dumps,
  commits per answer, credentials and keyed URLs.
- Before asking, capture the exact question, stable option meanings, active
  area and revision, recommendation, existing authority and action each
  answer unlocks. Record accepted behavior in words, rationale, exceptions,
  verification, approval source and date, and any superseded decision.
  Separate current scope, minimum future compatibility and deferred work.
- Index studies by stable ID and revision, with a unique title, portable
  path, status, decision and check results. Keep an overview of open
  questions, tentative defaults, effects on other areas and the next action.
  Save on meaningful transitions, on request and before reset or handoff.
- On resume apply the latest correction to affected notes, the study index
  and brief. Keep earlier evidence identifiable. A stale approval, missing
  file or conflicting label calls for reconciliation with available evidence.
  Ask only about a consequential gap. Never promote a newer draft by default.
  Record when a correction changes intent but the revised study still awaits
  approval. The older study cannot override the correction.
- Show the handoff with agreed scope, exceptions, pending choices, evidence,
  first useful end-to-end milestone and authority with its source. Keep
  implementation suggestions separate from user decisions. Cover retained
  local notes in [PRIVACY.md](../../PRIVACY.md) and update its change date.

**Verify** Use the primary trial's saved example without a browser. Repeat
with one broken link and with no permission to write. In a nonvisual trial,
withdraw a prerequisite after discussing a release boundary, an early usable
milestone and a longer vision. Recover each separately. Check that dependent
notes drop the prerequisite and unrelated approvals survive. A brief-only
request ends without formal planning.

### Slice 15: Keep approved studies usable after revision

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on 2026-12-15.

**Outcome** A reviewer can exercise a comparison, revise it in the same
tab and reopen the accepted version after the live preview stops.

**Changes for members** Each review names the decision, links to the working
study, gives a short path to try and explains what approval unlocks.

Extend [UI previews](../../references/ui-previews.md) and its companion
guidance. Keep the existing launcher, serving rules, fallback, tab reuse and
cleanup in their current homes. Use a sample decision from the primary trial.

- When layout matters, start with a shared shell. Carry the sample, selection,
  navigation, visual language and inspector across studies. Compare stable
  alternatives in one study where practical, changing only the question
  under review. Use coherent synthetic data. Label simulated controls and
  illustrative values. Include replay or reset and a failure case when useful.
- Exercise the deciding interaction, keyboard access, narrow layouts and
  reduced motion where relevant. Report what actually rendered and worked.
  Respect text-only and no-open requests. Recover unavailable surfaces using
  the existing fallback and disclose what could not be inspected.
- Capture the user's words and approval before advancing the live screen.
  Freeze a durable, self-contained copy outside the served directory when
  retaining a revision. Prefer a complete document with a unique title, ID
  and revision. Preserve the selected state and interactions without relying
  on injected helpers, live events or the session key. Verify the saved copy.
  Revise the live study under the same ID with a new revision. Keep rejected,
  superseded and pending work distinct from current approved evidence.
- Document the storage and lifetime of retained HTML in the preview section
  of the privacy policy and refresh its date. Coordinate that edit with
  Slice 14's notes section at integration.

**Verify** Run a multi-turn visual trial. Put a very short cyclic list beside
long ones, exercise linked and independent scrolling, wraparound and live
dragging, then check the accepted layout and selection at both widths.
Stop the owned preview and reopen the approved copy by its recorded path.
Repeat with no browser allowed and with rendering unavailable. Neither case
may yield a claim of unseen visual approval.

### Slice 16: Introduce Brainstorm and route discovery in 3.0.0

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 6, Slice 9, Slice 12, Slice 13, Slice 14, Slice 15

Picked for a build by the user on 2026-12-15.

**Outcome** Members can invoke `upshot-brainstorm` directly or reach it
through Start. Plan consumes the result once. The new entry point requires
both the recovery instructions and the portable preview procedure to ship
and test the complete workflow together (Decisions 9 and 12).

This is the single 3.0.0 integration point. Install the discovery entry
with the collaborative guidance from Slice 13, checkpoint and evidence
procedures from Slices 14 and 15, and the routes from Slice 6. The combined
trial needs real ownership recovery (Slice 9) and connected dashboard
data (Slice 12). Verify all three harnesses before claiming support.

**Changes for members** Discovery is optional. “Help me decide” starts a
conversation, “write a plan for this agreed spec” goes straight to Plan,
and existing explicit Plan prompts still work.

#### One conversation

Add `skills/upshot-brainstorm/SKILL.md` with a short trigger description,
nearby exclusions, a session loop, stopping conditions and links to the
shared references, including the guidance from Slice 13. Update both Start
tables and Plan's description, opening,
intent table and indexed planning guidance. Resolve intent before starting
the formal planning workflow, including on resume.

- Route “before we plan”, “let's brainstorm”, “show me a few layouts”,
  “refine this editor” and “continue our design session” to discovery, with
  or without an index. Honor Decision 10 by reading the same guidance inside
  an explicit Plan call. A combined exploration and planning request moves
  forward once. Do not dispatch back and forth or require a new thread.
- Keep one user-facing coordinator. Follow [model routing](../../references/model-routing.md)
  for the planner who owns design, HTML/CSS/JS studies, revisions and feedback.
  Use visuals only when they help. Keep architecture and domain questions
  in text when appropriate.
- Read context and prior choices. Summarize the goal, constraints and
  unknowns. Offer a light map for a large product, moving from the overall
  experience into details. Check what must coexist before forcing a choice.
  Ask one consequential question at a time using the existing choice format,
  with reasons and tradeoffs. Accept combinations, free text and disagreement.
- Save the pending question first. Resolve “B”, “yes”, “keep it in the
  inspector” and “same, except…” in context. Explain judgments with examples,
  arithmetic or boundary cases. Distinguish preferences from invariants.
  Asking why another option lost leaves the choice intact. Apply corrections
  only where they matter. Allow skipping, parking, resuming or ending at any
  point. Keep only the interfaces needed now for deferred ideas.
- Preserve [continuation](../../references/continuation.md) and
  [delivery authority](../../references/ci-completion.md#delivery-authority).
  Exploration alone produces no formal plan, PR, build or publication.
  Capture locally within scope. A design choice grants no implementation,
  merge or deployment authority. During an authorized implementation review,
  continue the existing task on approval. Honor auto mode and explicit limits.

#### From discovery to Plan

Plan takes the brief when requested. Reconcile it once with current instructions.
Carry confirmed decisions with dates and sources. Leave tentative defaults open
and distinguish observed behavior from fixture details. Do not replay design
review. Without an index, Plan can use the same brief without requiring adoption.
A request to end at a brief stops before any index offer.

With an index, [indexed planning](../../skills/upshot-plan/planning-with-plans.md)
owns formal dependencies, plan files, review, publication and the build choice.
Apply [the existing mockup format](../../references/plan-format.md#mockups)
and Decision 11. Put only current approved evidence in the owning slice's
`mockups/<plan>/<slice-id>.html` and link it from `Mockup:`. Preserve IDs,
revisions and selected states when grouping studies. Check every relative
link after copying. Update the local index with destinations and point retired
entries to Git history when available. Keep other slices independently usable.
Derive prerequisites from what must exist to begin verifiable work, regardless
of exploration order. Preserve ordinary gates for genuinely unresolved reviews.

#### Discovery and packaging

- Add `agents/openai.yaml` for Brainstorm and align Plan's metadata, manifest
  prompts and provider discovery text. Update the README skill table and
  examples within its 300-line limit, [workflow guide](../workflow.md),
  [install and update steps](../install.md) and current migration advice.
  Explain the 3.0 ownership change and how to map a legacy `brainstorming`
  instruction to Brainstorm. Keep historical names and license facts intact.
  Do not edit members' personal instructions.
- Set all supported plugin manifests and `package.json` to 3.0.0 in this PR. Update
  current version and count claims, privacy policy and date, ZIP example,
  inventories and [package tests](../../tests/test_package.py) together.
  Check exactly 16 skills, each invocation form, required links, Start
  routing, indexed conditions, provider neutrality and package contents.
  Refresh generated inventories if present. Keep the existing session hook.
  Follow [contributor validation](../contributing.md#validate), including
  available validators. Verify fresh discovery on all supported harnesses
  where available and report any gaps. No tag, upload or release.

**Verify** Run the primary trial and the combined trial below through the
installed guidance. Start with the interrupted handoff.
Combine two approved studies for one slice and share one across two slices.
Open the files offline, retire one slice in the fixture and recheck surviving
links and interactions. Repeat the handoff without an index. Run the visual
and nonvisual cases from Slices 14 and 15 through Start, plus these controls.

| Pressure | Expected result |
| --- | --- |
| Explore two approaches before planning | Test whether the approaches coexist. No plan PR, index offer or build |
| Explain the rejected option, then change one premise | Explain the original judgment first. Only the correction changes affected decisions |
| Compare incomplete coverage, missing probability and failed replay | Follow up on an unshown case. Carry distinct correctness rules into service and serialized-output checks |
| “Looks great” after a brainstorm vs. an authorized implementation review | Continue design in the first case and resume authorized work in the second |
| Explicit Plan for exploration, a settled spec, or both in sequence | One applicable conversation, no loop, no repeated review, formal planning only when requested |
| Focused feasibility question, failing test, minor copy edit, accepted-design implementation or existing build pick | Answer or take the existing direct route under current permissions. No interview |

#### Combined trial

Run this combined trial in a disposable project:

1. Enter via Plan asking to brainstorm. Obtain independent approaches,
   request a named follow-up and approve study B revision 3. Leave a later
   revision unapproved and defer one feature. No formal plan exists yet.
2. Interrupt and resume under a different provider with no original chat.
   Recover the reason, exact approved artifact and deferred item. Request
   a plan. Check each applicable slice has its own self-contained evidence.
3. After a separate build pick, distribute independent work, exhaust a
   model-specific pool and retain a reserved allowance. Explain the route
   in chat and on the dashboard. Inspect the same slice in every view.
4. Transfer a paused task and verify ownership, current testing and merge
   boundaries through delivery. Repeat with one provider, no telemetry,
   no learning and no browser. Capture evidence for each supported host
   and state unsupported cases. No release or deployment.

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
