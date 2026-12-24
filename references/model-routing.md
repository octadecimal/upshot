# Model routing

Use the live tool schema and available-model list as authoritative. A skill cannot
switch the main conversation's model. Do not invent model identifiers, available
tools, reasoning levels, prices, or measured savings. Do not change account billing
or global model settings to make a route work.

This policy names roles, not models. Read the provider file for the current
harness: [codex.md](providers/codex.md) or [claude-code.md](providers/claude-code.md).
It maps each role and tier to models, and the dispatch header to the actual
dispatch and follow-up tools. [antigravity.md](providers/antigravity.md) maps
roles to models for a worker route through Antigravity and describes its
dispatch. Each provider file's role mapping is the source of the
[curated profiles](routing-profiles.md).

See the [routing policy](routing-policy.md) for the `route <role>` explanation command.

## Candidate discovery

Start with the task's role and the tools, permissions, checkout, history,
effort and follow-up it needs. Include the user's model pin, provider and
cost limits. Read the live schema and the relevant provider guide to find the
available dispatch paths. Reuse discovery from the current session when it
still covers the assignment. Verify any missing requirement through supported
read-only discovery when the host allows it.

Keep the following evidence with each candidate:

| Evidence | What to record |
| --- | --- |
| Route | The `host` identifier defined by the route's provider file, the harness and dispatch path, the provider instance or equivalent host identity, the exact model id or accepted alias, and the subscription or account route when the host identifies it. Record an unreported subscription as unknown. |
| Discovery | The live source and its scope, including whether the result was complete, filtered or truncated. Infer catalog absence only from a complete result that covers the requested route and model. |
| Capabilities | Supported child and cross-provider dispatch, required tools and permissions, isolation, accepted effort and history modes, and continuation. Include any host or provider restriction that applies. |
| Profile | The [curated profile](routing-profiles.md) for the route's `host`, model and the assignment's role-mapping key. A profile ranks eligible routes and never establishes a capability. A capability must come from the live schema, configuration or observed behavior on that route, within the scope of that evidence. |
| Attempt | Whether the candidate was only listed, a dispatch is pending, the child started, or the host rejected it. Record the returned child handle and actual model when reported, or the specific rejection. |

Compare candidates by route. The same model through two harnesses can have
different permissions, billing and dispatch outcomes. Keep their evidence
separate even if the model ids match. A listing establishes that the host
returned an id or alias. A queued or starting result leaves dispatch pending
until the host confirms the child began. Treat a rejection at its observed
scope, such as the model, the provider instance or the requested isolation
setting. A rejected route supplies no evidence about a separate one. An
ambiguous failure leaves its cause unknown.

A listed candidate is eligible only when the host supports the requested
dispatch, the requirements are confirmed and the route fits the user's
limits. A disabled provider remains ineligible even if its list contains a
model. A model with no curated profile may take bounded work when the
capabilities for that assignment are confirmed. Use the provider guide's
existing defaults and fallbacks where they apply. Keep an explicit model pin
binding. If the pinned model cannot run within the limits, report the missing
evidence or rejection and leave the task unassigned. Explain any permitted
substitute and record what ran. Discovery itself does not authorize a trial
dispatch or any extra spending.

Use the [assignment selector](routing-selector.md) to apply preferences,
capacity, and comparable history to the discovered routes.
For Build and Review, [route the wave](routed-assignments.md) before host
dispatch and reconcile each attempt against the live outcome. Every other
worker is chosen as [route one assignment](#route-one-assignment) describes.
Keep model provider identity distinct from the harness and the provider
instance.

## T3 Code model discovery

From either harness, use the live `orchestrator_capabilities` tool before
the first `delegate_task`, following the host's call limits. Start without a
search when checking several families or providers. For planning, include
the reviewer as well as the planner in that check. Match each model to its
provider instance, `canRunChildTask` or `canRunCrossProviderChildTask` as
applicable, the listed options and any reported constraints.

The default result can be a shortlist. An omitted-model count or search
filter limits what can be concluded from an empty or missing match, even if
provider flags remain visible. If a needed family or exact id is unresolved,
look it up only if the host permits another call. Reuse the result for
dispatch. When no eligible model can be confirmed, explain the gap and
follow the applicable role fallback within the user's limits.

## Route one assignment

TDD, Tasks, Parallel, Debug and Deliver choose each worker this way, across
every reachable provider. Build and Review route a wave with
[Build and review assignments](routed-assignments.md) instead. The
coordinator's work in one session is one routing run: one preference load,
one capacity reading for each provider until it is `maxAgeMs` old, and one
private record of attempts. Keep that record in the coordinator's working
context, or in the [delivery checkpoint](delivery-checkpoint.md) when the
work spans turns. Ordinary delegation publishes no dashboard observations.
Before the run's first selection, run the
[learning question](routing-learning.md#the-question) check.

For a new assignment:

1. **Classify.** Take the role and tier from
   [required implementation routing](#required-implementation-routing). The
   role-mapping key is `planner`, `planner.deep` or `worker.<tier>`. Use
   `planner.deep` only under [deep planning](#deep-planning). Build the selector
   `task` as [the selector inputs](routing-selector.md#inputs) describe:
   `authorized: true` only for authorized work, `bounded: true` only for
   bounded work, and the exact `requiredCapabilities`, such as `edit`, the
   effort and any checkout isolation.
2. **Discover.** List the current harness's native routes from its provider
   file and, through T3 Code, the routes of every other provider, as
   [candidate discovery](#candidate-discovery) and
   [T3 Code model discovery](#t3-code-model-discovery) describe. For the
   `planner` key, leave out a family that its provider file maps only to
   `planner.deep`, even for bounded work, unless the user pinned it. Set each
   candidate's `host` from live discovery as its provider file describes,
   keeping opaque `harness` and `providerInstance` fields unchanged, and set
   `modelRevision` as [model revisions](routing-learning.md#model-revisions)
   describes.
3. **Profile.** Pass each candidate through `attachProfile(candidate, key)`
   from `tools/routing/profiles.mjs` with the key from step 1. It assigns a
   curated profile only when the candidate's `host` provider file documents
   that model's family for `key`, leaving an absent, unknown, or non-matching
   `host` unprofiled. Never write a profile by hand.
4. **Load preferences** with `loadRoutingPreferences`, as
   [loading preferences](routing-preferences.md#loading-preferences)
   describes. Pass its `preferences` and `limits` unchanged.
5. **Collect capacity and cost** as
   [capacity and cost evidence](routed-assignments.md#capacity-and-cost-evidence)
   describes. A route without a reading keeps unknown cost.
6. **Select.** Call `routeAssignments` from `tools/routing/assignments.mjs`
   with one request, `mode: 'reserve'`, the run's earlier records as
   `assignments`, the run's slot budget as `maxConcurrent`, and an
   `expiresAt` that covers the expected work, all as
   [prepare the request](routed-assignments.md#prepare-the-request)
   defines them. Parallel passes its independent tasks as requests in one call.
7. **Dispatch** only a `reserved` decision, on its route, with the provider
   file's dispatch translation. Store the returned record first, and record
   the task, model, effort and the decisive reason as the routing reason.
   Reconcile host evidence with `reconcileAssignment`, as
   [track the attempt](routed-assignments.md#track-the-attempt) describes.
   When the task settles, record its outcome once, as
   [record an outcome](routing-learning.md#record-an-outcome) describes.

A `held` decision stops that dispatch. Report its decisive reason and each
route's reason in `alternatives`. When a route is held only for a missing
capacity reading, ask that provider file's question once and select again.
When a route is held as `credits-need-approval`, follow
[ask before spending credits](routed-assignments.md#ask-before-spending-credits).
Never substitute a route the selector did not return, and never treat a hold
as a reason to fall back. A running attempt without a demand estimate or
without an identified pool takes one of the run's slots, so Parallel
without demand estimates starts up to `maxConcurrent` such tasks on a route
whose window is not known to be exhausted. A request held because its fit
beside a running attempt's reservation cannot be verified waits until that
attempt settles, as
[track the attempt](routed-assignments.md#track-the-attempt) describes.

### Follow-ups to the same worker

A fix or next step for a task whose worker has started goes to that worker,
which keeps its complete RED/GREEN cycle. Do not call `routeAssignments`: it
holds any request with `task.active`. Call `selectAssignment` from
`tools/routing/selector.mjs` with the same task and `active: { routeId,
childHandle }` from the recorded attempt, fresh discovery, the run's
preferences and limits, and the recorded route's
`discovery.attempt: 'started'`. Pass the run's capacity input with the
reservations of its other active attempts. Leave out this attempt's own
reservation, which already covers its follow-ups. Set
`capabilities.continue: true` on that route only when its provider file or
observed behavior on that route confirms a follow-up.

A `continued` result returns the child handle. Send the follow-up through
the mechanism of the route's dispatch path: the harness's own follow-up for a
native child, or the host's continuation for a T3 child, as
[T3 dispatch](providers/codex.md#t3-dispatch-from-codex-or-claude-code)
describes. Any other result holds the task for
continuation: do not dispatch a new worker on another route, even one that
ranks first. Report the hold and its reason. Replacing the owner follows
[ownership recovery](ownership-recovery.md).

### When the selector cannot run

The selector cannot run when no catalog is reachable, that is, when no host
catalog, such as T3 Code's, lists routes beyond the current harness's native
dispatch, or when the routing helpers cannot run, for example without
Node.js or the installed plugin. Then choose from the current harness's role table in its provider
file, dispatch natively, and record why the selector did not run with the
routing reason. Try the selector again at the next new assignment.

## Roles

- **Planner**: architecture, task decomposition, material replanning, visual
  design, layout, interaction, mockup authoring and revision, interpretation of
  visual feedback, and integrated plan review.
- **Deep planner**: one bounded planning question or review that meets
  [deep planning](#deep-planning). It is the same role under its own key,
  because a provider can map it to a much costlier model.
- **Worker**: routine implementation, tests, bounded investigation, and mechanical
  checks, in three tiers: *narrow*, *routine*, and *difficult*.
- **Coordinator**: the main session. It plans, coordinates, reviews, integrates,
  runs final checks, and owns Git and external mutations.

Each branch has one Git owner. Normally that is the coordinator. In a repository
that has `docs/plans.md`, the owner of a slice's branch is whoever
runs the slice: its own thread or session, or a subagent that a build launched
in its own worktree. That owner is the coordinator for its slice. It commits,
pushes, and owns the pull request. An owner that a build launched at a worker
tier is also [the worker for its slice](#required-implementation-routing). Any
other owner routes its edits to workers as this guide requires. The build coordinator that launched it does not commit to
that branch. An edit-only worker never commits, whoever dispatched it. See
[one Git owner](ci-completion.md#one-git-owner). Without `docs/plans.md`, and
for work that is not a slice, only the main session's coordinator owns Git.

"Astra" in a request or instruction means the planner role, not a model: it
resolves to the current provider's planner model. Only an explicit model
identifier is a hard model requirement.

## Planning ownership

When available, a frontier planner model (`planner` role) with `high` effort is
the planning default. Raise it only when the user asks or a `high` result left a
named question unresolved, and record the reason. The planner
is the high-capability planner and visual designer, not the cheap exploration
worker. Visual design, layout, interaction, mockup authoring, and mockup
revision are planner work even when the artifact is HTML, CSS, or JavaScript.
Apply that classification before generic routine-code delegation.

**Formal plan authoring:** Always spawn a fresh-context frontier planner
subagent (`planner` role, `high` effort, `history: none`) inside the existing
thread using the structured
[Planner Handoff Brief](design-checkpoint.md#resume-and-hand-off) — even when
the coordinator already runs on a frontier planner model — so formal plan
drafting runs without brainstorming transcript baggage. When selecting that
planner subagent, prefer eligible quality-2 frontier planner routes across
reachable providers (within the user's preferences, pins, and limits) before
falling back to any provider-scoped or single-provider quality-1 planner
fallback defined in the provider file, and disclose any fallback used. Always
exclude credentials from every brief; whenever the selected frontier planner
runs on a different provider than the brainstorming session, also withhold
private notes and provider-restricted brainstorming material outside the user's
consent from the Planner Handoff Brief (or keep the planner on a provider
covered by that consent), and instruct the planner not to copy credentials,
private notes, or provider-restricted material outside consent into the draft
plan. Preserve single-provider fallback behavior when no other quality-2 route
is reachable or permitted. Degrade to inline plan authoring only when subagent
dispatch is
actually absent from the live tool schema, disclosing the missing capability;
temporarily full slots require waiting or reusing an eligible slot, not silent
inline drafting. A formal plan-authoring subagent may receive scoped write
access to the local draft plan, planning index row, and approved mockup files
while the coordinator retains sole Git ownership (no staging, commits, pushes,
or pull requests from the planner), and is reused via continuation (or a fresh
planner follow-up carrying the local plan snapshot and findings) for
planner-owned triage of adversary review findings.

**Interactive visual previews and short exploration:** Keep the existing
ownership rules for short in-chat exploration, visual design, and interactive
mockup previews. A coordinator running on the planner model may handle short
exploration and author those previews directly. A coordinator not running on the
planner model automatically creates one planner and reuses it for user
decisions, material replanning, visual design and feedback interpretation, and
final review; that planner is read-only except that a scoped design assignment
may grant it write access to task-owned preview files. Pass the user's actual
request, constraints, authorization boundary, and relevant evidence. Ask it to
return decisions, open questions, tasks, and acceptance checks. A planner
dispatched for design or plan authoring performs the work itself and does not
delegate.

If the current model's identity is unknown, do not claim it is the planner model.
Prefer an explicitly selected planner child when available. If no eligible
quality-2 frontier planner or permitted provider-file planner fallback is
available, explain the limitation and ask for a planning fallback or a model
switch; do not silently label another model as the planner.

### Deep planning

Ordinary planning uses the `planner` key. This includes formal plans, task
decomposition, visual design, plan review and whole-branch review. A task's
size, its importance, or a wish for extra confidence does not make it deep.

Use `planner.deep` only when one of these holds, and record which:

- The user asks for deep planning, or names the model the provider file maps
  to it.
- The decision is costly to reverse, such as a public contract, a data
  migration, a trust boundary or a concurrency design. The tests and reviews
  already planned also would not expose a wrong choice before it ships.
- A `planner` attempt with a sufficient brief left a specific material
  question unresolved, or two planner-level reviews disagree on one and
  repository evidence does not settle it.
- A plan or change sets shared policy or architecture that many later tasks
  will follow. It may get one deep review. Name the later work that depends on
  it. An ordinary feature plan or a build slice that follows an existing
  design does not qualify.

Send the deep planner that question and its evidence, not the whole plan. A
deep review gets the policy or architecture text under review, and fixes to its
findings are checked by ordinary review. It counts as cross-provider review only
when its provider is independent of the authors.
Its answer returns to the ordinary planner, which keeps ownership of the plan
and later revisions. Each further deep dispatch needs its own recorded reason.

Use the effort the provider file gives for `planner.deep`. Raise it only when
the user asks or when a result at that effort left the question unresolved.
Record the reason. If no `planner.deep` route is available, continue with the
`planner` route and disclose it.

## Required implementation routing

Minimize the cost of reaching a verified result, including context, retries, and
review. Choose capability using ambiguity, consequence of error, and strength of
acceptance checks. The following are starting candidates, conditional on the
session's actual allowlist and capability/cost information, not a price table.
The provider file maps each role and tier to models. The table gives the
role and tier that [route one assignment](#route-one-assignment) passes to
the selector.

| Work | Starting role and tier | Effort |
| --- | --- | --- |
| Narrow lookup, mechanical edit, bounded fix with a strong regression check | worker, narrow | low or medium |
| Routine implementation or investigation needing broader coding context | worker, routine | medium |
| Difficult diagnosis or consequential review | worker, difficult | high |
| Architecture, task decomposition, material replanning, integrated plan review | planner | high |
| Visual design, layout, interaction, or mockup authoring and revision | planner | high |
| One question or review that meets [deep planning](#deep-planning) | planner, with the `planner.deep` key | as the provider file gives |

Implementation, including a whole slice, and its review start no higher than the
routine tier. A whole slice starts at routine, and narrow work stays narrow. Choose the
difficult tier only with a recorded reason specific to that task: concurrency,
memory safety, a migration, a security boundary, an unclear diagnosis, or a
failed routine attempt that had a sufficient brief. The risk must be one the
planned checks could miss. In a build with independent review, a slice with a
[risk](../skills/upshot-build/references/review-during-a-build.md#how-much-review)
qualifies as it is. Size, importance and an instruction to choose
"appropriate" models are not reasons. Classify each slice separately, and start
a slice that qualifies at the difficult tier instead of failing up to it.

Do not assume relative prices among middle-tier models without session evidence.
When a preferred worker is unavailable, use an available model suited to the task
and disclose the fallback. Honor user cost limits; if none of the available choices
fits, surface the constraint.

For routine production code or test edits, every coordinator must dispatch or
reuse a cheaper capable edit-only worker. Once a visual design is accepted, its
production implementation follows this route and TDD. Cheaper workers may perform
bounded lookup or mechanical checks for the design, but must not originate the
design or interpret visual feedback. Before dispatch, record the task, model,
effort, and short routing reason; then make the actual dispatch or follow-up call.
One coupled task uses one worker for its complete RED/GREEN cycle. Sequential work
changes scheduling, not worker ownership. The coordinator plans, coordinates,
reviews, integrates, runs final checks, and owns Git and external mutations.

Routine browser investigation with an available Chrome DevTools MCP may go to a
cheaper capable worker. The planner still owns visual design, interaction
decisions, mockup revision, and interpretation of user feedback. Assign one browser
owner for the coupled investigation and repair; do not run parallel workers that
can select pages or race the same browser session.

The only exceptions are:

- the user explicitly requires inline or no-agent execution;
- dispatch or suitable-model selection is actually unavailable in the live tool
  or allowlist; temporarily full slots require reuse or waiting, not inline work;
- the session is a slice owner that a build launched at a worker tier. It is the
  worker for that slice: it writes its own private task list, edits and tests.
  It dispatches a planner only for a material replan;
- the edit is tiny: the whole change is about 20 changed lines or fewer, in
  files this session has already read, and a check that exists or is part of the
  edit covers it. Run that check, and see a new one fail first. Do not split a
  larger change to fit. This does not apply to a coordinator on a model its
  provider file maps only to `planner.deep`, to work that qualifies for the
  difficult tier, or to a fix that belongs to a worker already running;
- the change is pure non-executable prose or a comment typo, with no behavior,
  tests, configuration, dependency, schema, or contract effect.

Beyond a tiny edit, `small`, one-file, obvious, coupled, a deadline, or estimated
briefing cost are not exceptions. A fallback requires concrete live evidence such as an unavailable tool,
an allowlist mismatch, or a dispatch error; a coordinator's assertion is not
evidence. Escalate model strength or effort only when new context or observed
evidence justifies it. Consequential non-routine work may use a stronger model, but
do not assume every review requires the planner.

## Dispatch and escalation

Set the selected model and effort explicitly for routed work. Prompt
templates use a neutral header containing `task`, `role`, `tier`, `effort`,
`history`, `write_scope` and `message`. Carry the selected route, required
tools and permissions, and checkout isolation alongside the header. A brief
can request read-only work. When the assignment requires enforced read-only
access or checkout isolation, confirm the dispatch path can enforce it.

Translate the header with the provider guide and the live tool schema. If a
history mode conflicts with an explicit model or effort, send a fresh brief
with only the allowed context when that satisfies the history requirement.
If a required mode, setting or permission has no valid translation, use
another eligible path or report the limitation. Record the child handle and
use the same route's supported follow-up mechanism when continuing the
assignment.

Keep workers' context limited to their task, shared contracts, relevant paths and
evidence, acceptance checks, and constraints. A brief that names a skill or an
Upshot file follows [skills in a handoff](threads.md#skills-in-a-handoff), for a
worker on any provider. Reuse an existing worker for fixes
using the session's supported follow-up tool. Respect the session's slot limit;
avoid nested fan-out and idle duplicate agents. An edit-only worker performs its
assignment itself and never recursively delegates.

On failure, inspect the evidence first. Missing context calls for a corrected
brief; difficult reasoning calls for a stronger supported model or effort. Do not
repeat an unchanged prompt or assume every failing test is model incapability.
After a repeated failure without new evidence, stop that attempt, re-scope or
escalate. Report a genuine blocker when no authorized path remains. Do not invent
an arbitrary success claim to stay within a budget.
