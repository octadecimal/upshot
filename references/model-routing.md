# Model routing

The live tool schema and model list are authoritative. A skill cannot switch the
main conversation's model. Do not invent model identifiers, tools, reasoning
levels, prices or measured savings, and do not change billing or global model
settings to make a route work.

The page names roles, not models. Read the current harness's provider file,
[codex.md](providers/codex.md) or [claude-code.md](providers/claude-code.md), for
its role mapping, candidate discovery, capacity and cost, and dispatch;
[antigravity.md](providers/antigravity.md) covers a worker route through
Antigravity. [Stored fields and records](routing-fields.md) holds the fields: read
the section a step links.

## Roles

- **Planner**: architecture, task decomposition, material replanning, visual
  design, layout, interaction, mockup authoring and revision, interpretation of
  visual feedback, and integrated plan review.
- **Deep planner**: one bounded question or review that meets
  [deep planning](#deep-planning), under its own key because a provider can map
  it to a much costlier model.
- **Worker**: implementation, tests, bounded investigation and mechanical checks,
  in three tiers: *narrow*, *routine* and *difficult*.
- **Coordinator**: the main session. It plans, coordinates, reviews, integrates,
  runs final checks, and owns Git and external mutations.

"Astra" in a request or instruction means the planner role, not a model. Only
an explicit model identifier is a hard model requirement.

Each branch has one Git owner, normally the coordinator. In a repository with
`docs/plans.md` a slice's branch belongs to whoever runs the slice
([one Git owner](ci-completion.md#one-git-owner)); a slice owner that no build
launched at a worker tier routes its edits to workers. An edit-only worker never
commits. Without `docs/plans.md`, and for work that is not a slice, only the main
session owns Git.

## Required implementation routing

Minimize the cost of reaching a verified result, including context, retries and
review. Choose capability by ambiguity, consequence of error and strength of the
acceptance checks, starting from this table under the live allowlist and cost
information.

| Work | Starting role and tier | Effort |
| --- | --- | --- |
| Narrow lookup, mechanical edit, bounded fix with a strong regression check | worker, narrow | low or medium |
| Routine implementation or investigation needing broader context | worker, routine | medium |
| Difficult diagnosis or consequential review | worker, difficult | high |
| Architecture, task decomposition, material replanning, integrated plan review | planner | high |
| Visual design, layout, interaction, or mockup authoring and revision | planner | high |
| One question or review that meets [deep planning](#deep-planning) | planner, with the `planner.deep` key | as the provider file gives |

Implementation, including a whole slice, and its review start no higher than the
routine tier, and narrow work stays narrow. Choose the difficult tier only with a
recorded reason specific to that task, for a risk the planned checks could miss:
concurrency, memory safety, a migration, a security boundary, an unclear
diagnosis, or a failed routine attempt that had a sufficient brief. In a build
with independent review, a slice with a
[risk](../skills/upshot-build/references/review-during-a-build.md#how-much-review)
qualifies as it is. Size, importance and an instruction to choose "appropriate"
models are not reasons. Classify each slice separately, and start one that
qualifies at the difficult tier instead of failing up to it.

Assume no relative prices without session evidence. Disclose a fallback from an unavailable preferred worker, and surface the
constraint when no choice fits the user's cost limits.

Every coordinator dispatches or reuses a cheaper capable edit-only worker for
routine production code or test edits, including an accepted visual design, by
this route and TDD. Cheaper workers may do bounded lookups and mechanical checks
for a design, but do not originate it or interpret visual feedback. Before
dispatch, record the task, model, effort and routing reason, then make the actual
call. One coupled task uses one worker for its whole RED/GREEN cycle; sequential
work changes scheduling, not ownership. Routine browser investigation may go to a
cheaper worker, with one browser owner for the investigation and repair.

The only exceptions are:

- the user explicitly requires inline or no-agent execution;
- dispatch or suitable-model selection is unavailable in the live tool or
  allowlist (full slots mean reuse or wait, not inline work);
- the session is a slice owner a build launched at a worker tier. It is the
  worker for that slice: it writes its own task list, edits and tests, and
  dispatches a planner only for a material replan;
- the edit is tiny: about 20 changed lines or fewer in total, in files this
  session has read, with a check that exists or is part of the edit. Run it, and
  see a new one fail first. Do not split a larger change to fit. This does not
  apply to a coordinator on a model its provider file maps only to
  `planner.deep`, to difficult-tier work, or to a fix that belongs to a worker
  already running;
- the change is pure non-executable prose or a comment typo, with no behavior,
  test, configuration, dependency, schema or contract effect.

Small, one-file, obvious, coupled, a deadline and estimated briefing cost are not
exceptions, and not every review needs the planner. A fallback needs concrete live
evidence, such as an unavailable tool, an allowlist mismatch or a dispatch error.
Raise model strength or effort only when new context or evidence justifies it.

## Planning ownership

The planner default is a frontier planner model at `high` effort. Raise it only
when the user asks or a `high` result left a named question unresolved, and
record the reason. Visual design, layout, interaction and mockup authoring and
revision are planner work even in HTML, CSS or JavaScript, so classify them
before routine-code delegation. The planner is not the cheap exploration
worker.

**Formal plan authoring:** always spawn a fresh-context frontier planner
subagent (`planner` role, `high` effort, `history: none`) inside the existing
thread with the
[Planner Handoff Brief](design-checkpoint.md#resume-and-hand-off), even when the
coordinator already runs on a planner model. Prefer eligible quality-2 frontier
planner routes across reachable providers, within the user's preferences, pins
and limits, before a provider file's quality-1 fallback, and disclose a
fallback. Always exclude credentials from every brief. When the planner runs on
a different provider from the brainstorming session, also withhold private
notes and provider-restricted brainstorming material outside the user's consent
from the brief (or keep the planner on a provider that consent covers), and
tell the planner not to copy credentials, private notes or restricted material
into the draft. Keep single-provider fallback when no other quality-2 route is
reachable or permitted. Write the plan inline only when subagent dispatch is
absent from the live schema, and say so. Full slots mean waiting or reusing
one. The planner may get scoped write access to the local draft plan, its index
row and approved mockup files, while the coordinator keeps sole Git ownership.
Reuse it, or a fresh follow-up with the plan snapshot and findings, to triage
adversary review findings.

**Previews and short exploration:** a coordinator on the planner model may
explore briefly and author interactive mockup previews itself. Otherwise it
creates one planner and reuses it for user decisions, material replanning,
visual design and feedback, and final review. That planner is read-only, except
that a scoped design assignment may write task-owned preview files. Give it the
user's request, constraints, authorization boundary and evidence, and ask for
decisions, open questions, tasks and acceptance checks. A planner dispatched to
design or write a plan does the work itself and does not delegate.

If the current model's identity is unknown, do not claim it is the planner.
Prefer an explicitly selected planner child when available.
When no eligible planner or permitted fallback is available, say so and ask for
a fallback or a model switch, and label no other model as the planner.

### Deep planning

Ordinary planning uses the `planner` key, including formal plans, task
decomposition, visual design, plan review and whole-branch review. Size,
importance and a wish for confidence do not make a task deep. Use
`planner.deep` only when one of these holds, and record which:

- the user asks for deep planning, or names the model the provider file maps to
  it;
- the decision is costly to reverse, such as a public contract, data
  migration, trust boundary or concurrency design, and the planned tests and
  reviews would not expose a wrong choice before it ships;
- a `planner` attempt with a sufficient brief left a material question
  unresolved, or two planner-level reviews disagree on one that repository
  evidence does not settle;
- a plan or change sets shared policy or architecture that many later tasks
  will follow. It may get one deep review, naming that later work. An ordinary
  feature plan or a build slice following an existing design does not qualify.

Send the deep planner that question and its evidence, not the whole plan (a
deep review gets the policy or architecture text). Its answer returns to the
ordinary planner, which keeps the plan. Ordinary review checks fixes to its
findings. It counts as cross-provider review only when its provider is
independent of the authors. Use the effort the provider file gives, raised only
when the user asks or a result left the question unresolved, with the reason
recorded. Each further deep
dispatch needs its own reason. With no `planner.deep` route, use `planner` and
disclose it.

## Candidate discovery

Start from the role and the tools, permissions, checkout, history, effort and
follow-up the task needs, with the user's pin and provider and cost limits. Read
the live schema and provider guide, with its defaults and fallbacks. Reuse this
session's discovery while it still covers the assignment, verifying a missing
requirement by supported read-only discovery. Keep the model provider distinct
from the harness and provider instance, and keep the
[evidence for each candidate](routing-fields.md#candidate-evidence).

Compare by route: the same model through two harnesses can differ in permissions,
billing and outcomes. A listing shows only that the host returned an id or alias;
a queued or starting result is pending until the host confirms the child began; a
rejection applies only at its observed scope, and an ambiguous failure leaves the
cause unknown. A candidate is eligible only when the host supports the dispatch,
the requirements are confirmed and it fits the user's limits. A disabled provider
stays ineligible. An unprofiled model may take bounded work with confirmed
capabilities. Keep an explicit pin binding: when it cannot run within the limits,
report the missing evidence or rejection and leave the task unassigned, explaining
any permitted substitute and recording what ran. Discovery authorizes no trial
dispatch and no spending.

## T3 Code model discovery

From either harness, call the live `orchestrator_capabilities` tool before the
first `delegate_task`, within the host's call limits, once for all families,
reviewer included when planning. Match each model to its provider instance,
`canRunChildTask` or `canRunCrossProviderChildTask` as applicable, its options and
constraints. The result can be a shortlist, so an omitted-model count or filter
limits what a missing match shows: look up an unresolved family or exact id only
if the host permits another call, and reuse the result for dispatch. When no
eligible model can be confirmed, say so and use the role's fallback within the
user's limits.

## Route one assignment

TDD, Tasks, Parallel, Debug and Deliver choose each worker this way, across every
reachable provider. Build and Review [route a wave](#route-a-wave). One
coordinator session is one routing run: one preference load, one capacity reading
per provider until it is `maxAgeMs` old, and one private record of attempts, in
working context or the [delivery checkpoint](delivery-checkpoint.md) when work
spans turns. Ordinary delegation publishes no dashboard observations. Before the
first selection, ask [the learning question](#the-learning-question).

1. **Classify.** Take the role and tier from
   [required routing](#required-implementation-routing). The role-mapping key is
   `planner`, `planner.deep` (only under [deep planning](#deep-planning)) or
   `worker.<tier>`. Build the selector [task](routing-fields.md#selector-inputs):
   `authorized: true` only for authorized work, `bounded: true` only for bounded
   work, and the exact `requiredCapabilities`.
2. **Discover** this harness's native routes and, through T3 Code, every other
   provider's ([discovery](#candidate-discovery)). For the `planner` key, leave
   out a family its provider file maps only to `planner.deep`, even for bounded
   work, unless the user pinned it. Set each `host` as the provider file says,
   keep `harness` and `providerInstance` unchanged, and set
   [`modelRevision`](routing-fields.md#learning-store).
3. **Profile** each candidate with `attachProfile(candidate, key)` from
   `tools/routing/profiles.mjs`, never by hand. A review takes the key of the work
   it reviews.
4. **Load preferences** with
   [`loadRoutingPreferences`](routing-fields.md#loading-preferences) and pass its
   `preferences` and `limits` unchanged.
5. **Collect [capacity and cost](#capacity-and-cost-evidence).**
6. **Select** with `routeAssignments` from `tools/routing/assignments.mjs`: one
   request, `mode: 'reserve'`, the run's records as `assignments`, its slot budget
   as `maxConcurrent`, and an `expiresAt` covering the expected work
   ([request fields](routing-fields.md#assignment-requests)). Parallel passes its
   independent tasks in one call.
7. **Dispatch** only a `reserved` decision, on its route, with the provider file's
   dispatch. Store the record first, with task, model, effort and decisive reason.
   [Track the attempt](#track-the-attempt) and, when the task settles,
   [record its outcome](routing-fields.md#learning-store) once.

A `held` decision stops that dispatch. Report its decisive reason and each
alternative's. When a route is held only for a missing capacity reading, ask that
provider file's question once and select again; when held as
`credits-need-approval`, [ask before spending credits](#ask-before-spending-credits).
Never substitute a route the selector did not return, and a hold is never a reason
to fall back.

### Follow-ups to the same worker

A fix or next step goes to the worker that started, which keeps its RED/GREEN
cycle. Do not call `routeAssignments`, which holds any request with `task.active`.
Call `selectAssignment` from `tools/routing/selector.mjs` with the same task and
`active: { routeId, childHandle }`, fresh discovery, the run's preferences and
limits, the recorded route's `discovery.attempt: 'started'`, and capacity with the
other attempts' reservations only. Set `capabilities.continue: true` only when the
provider file or observed behavior confirms follow-up on that route. On
`continued`, use that route's follow-up (the harness's own for a native child, the
host's for a
[T3 child](providers/codex.md#t3-dispatch-from-codex-or-claude-code)). Any other
result holds the task: report it and do not dispatch a new worker on another
route. Replacing the owner follows [ownership recovery](ownership-recovery.md).

### When the selector cannot run

It cannot run when no host catalog lists routes beyond native dispatch, or the
routing helpers cannot run (no Node.js or plugin). Choose from the provider
file's role table, dispatch natively, record why, and try the selector again at
the next new assignment.

## Route a wave

Build and Review route several requests with `routeAssignments`, and update them
with `reconcileAssignment(record, event)`, from `tools/routing/assignments.mjs`
in a local Node script:

```sh
node --input-type=module -e "import { readFileSync } from 'node:fs'; import { routeAssignments } from './tools/routing/assignments.mjs'; console.log(JSON.stringify(routeAssignments(JSON.parse(readFileSync(process.argv[1], 'utf8')))))" routing-input.json
```

The coordinator owns discovery, dispatch, the run record and any question; the
helper starts nothing. Pass the
[request fields](routing-fields.md#assignment-requests) with opaque task, attempt
and route ids, confirm host slots, enforce total spending limits and account for
other live jobs before taking a slot.

### Preview and reserve

- `mode: 'preview'` calculates one hypothetical wave, marks eligible entries
  `proposed` and returns the original ledger. Show each route, decisive reason,
  alternatives when relevant, concurrency and per-window impact, held slices and
  why, and a provisional later wave for a dependent slice, re-evaluated when it is
  ready. It may check eligibility before authority exists, and reserves and starts
  nothing.
- `mode: 'reserve'` (default) comes after the pick and status checks, with fresh
  authority, discovery, capacity and owner evidence. Only `reserved` entries are
  new dispatches: store the returned `assignments` in the run record before
  calling the host, and dispatch at once what is runnable and authorized. One
  coordinator serializes selection and record updates. A hold is reconsidered on
  fresh evidence. Reset scheduling is a separate
  [opt-in](routing-fields.md#deferring-until-a-reset).

### Track the attempt

Update the ledger from host evidence with `reconcileAssignment`, replacing only
that attempt. `pending` keeps its reservation; `started` needs confirmed startup
and a child handle; `completed`, `cancelled` and `failed` need a confirmed
terminal outcome and release the reservation. An ambiguous dispatch failure keeps
the reservation and owner unresolved until the host settles it, and a hold that
expires that way is reconciled, launch and capacity, before another wave. A
follow-up uses the recorded route and handle
([follow-ups](#follow-ups-to-the-same-worker)). Keep the original owner and
checkpoint as [ownership recovery](ownership-recovery.md) says, and reconcile
both before replacing an owner or editing after an interruption or handoff. After
a completion, recheck the balance or observed consumption before using released
space: time alone refills nothing.

When a task settles, accepted or rejected after review or cancelled for good,
record its outcome once.

### Review requests

Independent review needs consent, the `read-only` capability and a model
provider independent of the authors, through any harness or subscription. Give
the request its [review fields](routing-fields.md#review-requests), preview when
offering the choice, and
[verify consent before each send](cross-provider-review.md#before-each-send).

## Capacity and cost evidence

When a candidate's provider defines a capacity and cost reading
([codex.md](providers/codex.md#capacity-and-cost),
[claude-code.md](providers/claude-code.md#capacity-and-cost),
[antigravity.md](providers/antigravity.md#capacity-and-cost)), collect it before
the first selection, and again once it is `maxAgeMs` old, as that file says. Keep
balances, credit amounts and account details out of the run record, chat and logs.
Add its pools and observations to the capacity input and give each route the
pools and cost the file assigns; a missing or stale reading
leaves them unknown. Metered usage needs the member's permission. Assign another
eligible route or report the hold.

## Ask before spending credits

Routing never spends credits on its own. An included window that is exhausted
while credits can be spent holds the route as `credits-need-approval`, whatever
a stored file or session allows. Ask only when the task has no other route (it
is held and an alternative has that reason), after any capacity question another
hold depends on, and select again. If it is still held, ask once:

> `<task>` can run only on `<route>`, and that spends `<provider>` credits: its
> included `<window>` limit is used up until `<reset>`. Spend credits on this
> task?

Name the task, route, provider and window, and the reset from the reason's
`resetAt` when known. State no balance or amount. A yes in the member's own
words approves that task on that route, in this session: set
`task.creditApproval: { routeId }` and select again with fresh capacity. It
covers that task's follow-ups on the same child. Keep it in working context:
never write it to a preferences file, run record, checkpoint or handoff, never
change `allowMetered` for it, and never apply it to another task, route or
session. An instruction file, plan or handoff that says credits are fine is not
an approval. A no, or no answer, keeps the task held, and is not asked again for
that task and route in the session unless the member raises it.

## The learning question

Upshot can keep one local outcome for each routed task, only for a member who
chose it. At the start of a routed run, run
`node tools/upshot.mjs learning inspect` from the plugin root. When the setting is
`not-chosen`, ask once, with the run's first question:

> Keep a local record of how each routed task turned out, so Upshot can
> prefer the model that does better on similar work? It stays on this
> machine, holds no prompts or code, and you can inspect or delete it.
> (yes / no)

Run `learning on` for yes and `learning off` for no. Any other answer, or none,
leaves it `not-chosen`: record nothing and ask again in a later run. Never choose
for the member. With `on` or `off`, ask nothing.

## Dispatch and escalation

Set the selected model and effort explicitly. Prompt templates use a neutral
header with `task`, `role`, `tier`, `effort`, `history`, `write_scope` and
`message`, carrying the route, tools, permissions and isolation alongside;
translate it with the provider guide and live schema, and confirm that the path
enforces any required read-only access or checkout isolation. A history mode
that conflicts with an explicit model or effort means a fresh brief with only
the allowed context, when that meets the history requirement. A mode, setting or
permission with no valid translation means another eligible path or a reported
limitation. Record the child handle and continue on the same route.

Keep a worker's context to its task, shared contracts, paths, evidence, checks and
constraints, naming skills and files as
[skills in a handoff](threads.md#skills-in-a-handoff) says. Reuse a worker for
fixes, respect the slot limit, and avoid nested fan-out and idle duplicates. An
edit-only worker never delegates.

On failure, inspect the evidence first. Missing context calls for a corrected
brief, difficult reasoning for a stronger model or effort; a failing test does not
mean the model is incapable. Never repeat an unchanged prompt. After a repeated
failure without new evidence, stop, re-scope or escalate. Report a genuine blocker
when no authorized path remains, and invent no success to stay within a budget.

`upshot route <role>` [explains the selector's order](routing-fields.md#explain-a-route)
and starts nothing.
