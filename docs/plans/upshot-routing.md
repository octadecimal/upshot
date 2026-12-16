# Provider-agnostic Upshot 3.0

**Status:** proposed

Proposed Dec 15, 2026 after a discussion of Antigravity, weekly limits and
dashboard studies 01–05. No slice is authorized.

[Planning index](../plans.md)

**Goal** Keep one conversation from exploration to delivery. Pick capable
workers across available subscriptions, explain those choices and recover
work without losing decisions or spending beyond the user's instructions.

## Why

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

## How the parts fit

[Brainstorm PR #90](https://github.com/octadecimal/upshot/pull/90) owns
discovery, approved studies, the decision checkpoint and the 3.0.0 version
change. Its three slices were proposed at `622772f`. Keep its in-place
Plan entry and the single planner responsible for visual synthesis. This
plan owns assignment, capacity and recovery across providers. The final
trial requires both plans. Until that plan lands, its references below
intentionally remain unresolved. A version string alone cannot establish
that this combined scope works. When upshot-brainstorm/3 merges, it sets
3.0.0 even if routing work remains. Slice 13 reconciles version assertions
without another bump. Publication requires the final trial to pass and
separate user authorization.

**Proposed boundaries.** Start 1, 2, 3, 4, 8, 10 and 11 independently using
the examples below. In parallel, Brainstorm can start its checkpoint and
study work. Join the live sources at 5, the adapters at 6 and 7, recovery at
9 and the read-only views at 12. Slice 13 adds collaborative exploration
to Brainstorm and checks the installed combination.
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

## Slices

### Slice 1: Discover eligible candidates

- **Status:** proposed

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

- **Status:** proposed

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

- **Status:** proposed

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

- **Status:** proposed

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

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2, Slice 3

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

- **Status:** proposed
- **Depends on:** Slice 4, Slice 5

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

- **Status:** proposed
- **Depends on:** Slice 5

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

- **Status:** proposed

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

- **Status:** proposed
- **Depends on:** Slice 7, Slice 8, upshot-brainstorm/1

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

- **Status:** proposed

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

- **Status:** proposed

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

- **Status:** proposed
- **Depends on:** Slice 7, Slice 10, Slice 11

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

### Slice 13: Add collaborative brainstorming and verify the 3.0 workflow

- **Status:** proposed
- **Depends on:** Slice 6, Slice 9, Slice 12, upshot-brainstorm/3

**Outcome** Implement independent briefs, attributed synthesis and the
on-demand conversational roundtable in the Brainstorm entry (decision 4).
Verify Brainstorm, Plan, Build and Deliver use the installed routing
and recovery paths together. This requires the actual Brainstorm entry,
its approved-study handling through slice 2 and both delivery surfaces
(decisions 1–8).

**Changes for members** Ask for a quick single-planner exploration, a
collaborative challenge or an explicit deep exploration. Receive one
synthesis with attribution. Invite a contributor back on demand.

Keep quick work lightweight. Offer collaboration for substantial work.
Obtain consent before extra provider work and respect the scope of prior
review choices. Give each contributor an independent brief before showing
other answers. Let the planner compare, challenge and synthesize. Preserve
dissent, sources, decisions and deferred ideas. A roundtable reply grants
no implementation authority. Do not imply an unavailable model answered.
Keep startup, installation, version assertions, scenarios and contributor
guidance consistent with the Brainstorm integration. Update the overview
within its size limit and link deeper guidance.

**Verify** Run this combined trial in a disposable project:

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

## Risks

- Estimates can be wrong. Show provenance, ranges and confidence. Respect
  hard reservations even when that prevents an assignment.
- Each implementation PR that changes reach, hooks, helpers or servers
  updates the privacy disclosure and date. Exercise changed decisions in
  behavior scenarios alongside package checks. Keep remote tests stubbed.
- If the Brainstorm plan changes before integration, recheck its references
  and approved behavior before picking dependent work. Keep the two plan
  merges and every implementation authorization separate.
