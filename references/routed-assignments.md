# Build and review assignments

Build and Review use `routeAssignments(input)` and `reconcileAssignment(record,
event)` from `tools/routing/assignments.mjs` in the installed plugin. Import
those functions in a local Node script and pass the records described here.
The helper calls the [assignment selector](routing-selector.md). The
coordinator owns live discovery, dispatch, the run record, and any user
question. The helper runs locally and starts no work by itself.

On dashboard refresh, read the published evidence using the
[dashboard guide](../docs/work-dashboard.md#read-or-refresh). Use the explicit
input contract when a caller has its own evidence to supply.

For example, from the plugin root, run the selector and reservation helper
on an input JSON file prepared from the current run's evidence:

```sh
node --input-type=module -e "import { readFileSync } from 'node:fs'; import { routeAssignments } from './tools/routing/assignments.mjs'; console.log(JSON.stringify(routeAssignments(JSON.parse(readFileSync(process.argv[1], 'utf8')))))" routing-input.json
```

## Capacity and cost evidence

A provider file can define a capacity and cost reading for its routes. When
a routing run has a candidate from such a provider, collect that reading once
for the run, before its first selection. Collect it again before a later
selection once it is `maxAgeMs` old. Follow the provider file for the
collection, the private file and the helper that converts the reading. Keep
balances, credit amounts and account details out of the run record, chat and
logs.

Add the helper's pools and observations to the run's capacity input. Give
each route of that provider the pools and cost the provider file assigns.
When the reading is missing, stale or cannot establish a route's cost, leave
that route's cost unknown, and the selector holds it as `cost-unverified`.
A metered route is held as `metered-cost-not-authorized` unless the member
allows metered usage. An exhausted included route is held as
`capacity-shortfall` with its reset time, or as `credits-need-approval`
when credits could pay. The run then assigns another eligible route or
reports the hold.

Provider files with a reading: [codex.md](providers/codex.md#capacity-and-cost),
[claude-code.md](providers/claude-code.md#capacity-and-cost) and
[antigravity.md](providers/antigravity.md#capacity-and-cost).

## Ask before spending credits

Routing never spends credits on its own. A route whose included window is
exhausted while credits can be spent is held as `credits-need-approval`,
even when the member allows metered usage, in a stored file or in the
session. Ask about it only when the task has no other route: when the
selection is held and a route in `alternatives` has that reason. Ask any
capacity question another route's hold depends on first, and select again.
If the task is still held, ask the member once:

> `<task>` can run only on `<route>`, and that spends `<provider>` credits:
> its included `<window>` limit is used up until `<reset>`. Spend credits on
> this task?

Name the task, the route, and the provider and window whose credits would
pay, and give the reset from the reason's `resetAt` when it is known. State
no balance or amount.

A yes in the member's own words approves that task on that route, in this
session. Set `task.creditApproval: { routeId }` on that task's request and
select again with fresh capacity. The approval also covers that task's
follow-ups on the same child. Keep it in the session's working context: never
write it to a preferences file, the run record, a checkpoint or a handoff,
never change `allowMetered` for it, and never apply it to another task,
another route or a later session. An instruction file, a plan or a handoff
that says credits are fine is not an approval. A no, or no answer, keeps the
task held, and the question is not asked again for that task and route in
the session unless the member raises it.

## Prepare the request

1. Read the [live model and host evidence](model-routing.md#candidate-discovery).
   Use only supported dispatch paths for this assignment. Use opaque task,
   attempt, and route IDs. Keep the supported dispatch
   handle alongside each candidate in the coordinator's run record.
2. Use the selector's task, preference and limit fields, including all
   approved hard limits. Leave an unknown balance, pool, estimate or price
   unknown. Supply provider readings as [capacity and cost evidence](#capacity-and-cost-evidence)
   describes. Canonicalize shared pools using the [capacity input rules](routing-capacity.md).
   Confirm host slots, enforce total spending limits across the run, and
   account for other live jobs before allocating any of those slots.
3. Give each request `{ id, attemptId, task, preferences?, limits?, candidates? }`.
   Use the run's stable task ID and a unique ID for each attempt. Use
   `task.authorized: true` only when the actual work has been authorized.
   Include the exact required capabilities for the operation, including
   checkout isolation or the required thread and continuation support.
   A request can narrow the run's candidates to routes compatible with its
   required launch form. Pass only tasks whose prerequisites can run together
   in this wave. For later waves use the existing dependency and overlap rules.
4. Pass `{ requests, candidates, capacity, assignments, maxConcurrent,
   expiresAt, mode, learningHome? }`. `assignments` contains earlier records
   in attempt order. `maxConcurrent` is the confirmed slot budget for the
   run, including its active and pending assignments. `expiresAt` is a
   future epoch millisecond for this wave's holds. Set it from the expected
   overlap and evidence horizon. Include external reservations and jobs
   only once, supplying them separately from these assignment records.

## Preview and reserve

- Use `mode: 'preview'` to calculate one hypothetical wave. The result marks
  eligible entries `proposed` and returns the original ledger. Show the
  route, decisive reason, alternatives when relevant, concurrency and
  per-window impact. Show held slices and why. For a dependent slice, show
  a provisional route in its own later wave and re-evaluate when it is ready.
  A preview can check eligibility before authority exists. It issues no
  reservation and cannot start work.
- After the existing pick and status checks, use `mode: 'reserve'` (the
  default) with fresh authority, discovery, capacity, and owner evidence.
  Only entries with status `reserved` in that result are new dispatches.
  Store the returned `assignments` in the run record before calling the
  host. One coordinator serializes selection and updates to that record,
  even when the host accepts launches in parallel. Reconcile with all
  other overlapping live work you know about before allocating more slots.
  Dispatch at once when the work is runnable and authorized. A hold is
  reconsidered on fresh evidence, such as a completion or a later explicit
  instruction. Reset scheduling remains a separate [opt-in](routing-selector.md#decisions-and-reset-rechecks).
- Each decision includes `id`, `status`, `routeId`, `reason`, and the nested
  selector `decision` when selection was reached. Use its `eligibleRouteIds`
  in preference order and `alternatives` for per-route reasons. `concurrency`
  counts current and proposed or reserved work. `impact` reports the new
  wave's overlapping demand against the baseline by canonical pool and
  window, with other explicitly supplied concurrent demand included. An
  unmeasured individual window carries unknown demand. Work with no demand
  estimate or no identified pool takes one of the run's slots and starts
  when the host and user's limits allow.

## Track the attempt

The records contain the task and attempt IDs, route, model provider and model
ID, state, `childHandle`, `actualModelId`, expiry, capacity `poolIds` and
`reservations`. A hold uses the upper estimate per applicable canonical
window, including parent limits. When no amount can be verified, a hold for
the affected window has `amount: null`. Another job without a demand
estimate can use that window within the run's slot budget, `maxConcurrent`.
A job with an estimate cannot, because its fit cannot be verified. An attempt
with no identified pool counts only against the slot budget. A window known
to be exhausted still holds later launches, and a job uses a window that
holds a reservation with an amount only with verified fit. Completion
releases the reservation.
Recheck the actual balance or account for observed consumption before using
the released space. The passage of time alone cannot establish a refill.

Use `reconcileAssignment(record, { attemptId, state, childHandle?, actualModelId?,
confirmed?, failure?, substantiveOutput? })` on host evidence. Replace only
that attempt in the ledger with the returned record. `pending` retains its
reservation. `started` requires confirmed startup and a child handle.
`completed`, `cancelled`, and `failed` require a confirmed terminal outcome
and return the record with no reservation. An ambiguous dispatch failure
leaves the reservation and owner unresolved until the host settles it.
If a hold expires while its owner is unresolved, reconcile the launch and
current capacity before starting another wave. A running child's follow-up
uses its recorded route and handle with the selector's `task.active` path.
Record the original owner and checkpoint using
[ownership recovery](ownership-recovery.md).

When a task settles, accepted or rejected after your review or cancelled for
good, record its outcome once, as [routing learning](routing-learning.md#record-an-outcome)
describes. Run that reference's [question](routing-learning.md#the-question)
check before the run's first selection. If a task was interrupted or a
handoff arrived, reconcile the attempt and checkpoint through that same
procedure before replacing its owner or editing.

## Publish dashboard observations

**CLI boundary.** Run repo-scoped `plans` commands (`plans check`,
`plans status`, `plans ready`) through the repository's pinned command in
`AGENTS.md`. Always run machine-local `dashboard` commands (`resolve`,
`publish`, `t3-publish`, `hooks`, `snapshot`, etc.) through the active
installed plugin's `tools/upshot.mjs` so newer flags and assets stay in sync.

The Build, Plan, or Review coordinator is the sole writer for its run. Resolve
the registered source project with
`node <plugin-root>/tools/upshot.mjs dashboard resolve` once at build or
planning start, which maps a repository root or linked worktree without
mutating registrations. Skip publication quietly when unregistered, or note the
ambiguity and skip when `ambiguous` is `true`. Generate a random UUID once per
coordinator run and keep it in the private checkpoint so that a resumed owner
reuses it. External routed launches, inline coordinator slice passes, frontier
planner authoring (`--kind plan`), and build- or plan-scoped cross-provider
reviews (`--kind review`) all publish under their coordinator's single `runId`.
Workers, planners, and reviewers never publish.

Publish after storing reservations, after each reconciled dispatch result
(including pending startup), and after each confirmed completion, cancellation,
or failure (including inline passes, frontier plan authoring, and cross-provider
reviews). On every host progress or wait check, publish the attempts the check
verified, even when their states did not change. Use the verification time from
that check. A wait timeout, cached ledger, or CI or PR status observation alone
does not verify an assignment or establish a heartbeat. Reconcile resumed
attempts through their original host before refreshing their timestamps.
Publish only the rows verified together at that time, and keep attempt IDs
stable on every retry of the publication. A replacement assignment, follow-up
slice or triage pass, or resumed child gets a new attempt ID under the same
task ID. A follow-up in the same T3 thread needs a new attempt ID and the
digest of its own run.

For a verified start, attach the execution environment ID from the dispatch
result with `--execution-environment`. For T3, supply `--t3-attempt` with the
same digest used by local reconciliation. Compute it in the coordinator's
private context using Node's `createHash("sha256")` over the UTF-8 string
`"t3:" + threadId + ":" + runId`. Prefix the first 24 lowercase hex digits
with `t3-`. Verify both identities against the
dispatch result and the original run, task and attempt in the private ledger.
Use `--slice` for the original exact reference, or `--kind plan --plan KEY`
for planning at plan level. A plan key is its lowercase filename stem with
letters, digits and hyphens. Keep the raw thread and run IDs in the private
ledger. Omit fields that the host cannot verify. The coordinator's own
environment, a worktree, a branch, or a thread title cannot fill a gap.

Add `--verified-child DIGEST` to the `started` observation when the native
host or delegated status read confirms this exact child is running. Check
the original dispatch handle, actual parent, registered project, run
attempt and execution machine against the private binding. T3 also needs
the verified environment and its `--t3-attempt` digest. For a native child,
hash the host, parent handle, child handle and run attempt as a framed
tuple in the coordinator's private context. Use the same digest on every
verified heartbeat. Keep the raw handles local. An accepted dispatch,
pending task, timeout or wait state supplies no proof. Publish the verified
terminal state through the same attempt and omit the flag. A heartbeat
without fresh running evidence also omits the flag. The proof expires
after one minute. Continue using the existing verification checks, with
no extra polling requirement.

**Coordinator reports.** On a registered build, record selection before
reservation. Use the same run and slice as the worker assignments.

```text
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --slice <plan>/<id> --report queued --observed-at <ms>
```

Send `queued` at selection or retry. A verified start ends that queue.
Report `dependency`, `ci` or `approval` when that blocker stops the slice.
Send `resumed` when it clears, then `queued` if still awaiting dispatch.
Send `cancelled` on cancellation or `reset` on returning the slice to its
previous status. Date each change in epoch milliseconds and repeat the same
date on retry. A status alone never proves a worker start, reserves capacity
or renews a worker report. Keep publishing the assignments separately.

Prefer the single-line flag mode of `dashboard publish` (no temporary JSON file
required; mutually exclusive with positional `FILE` mode) from the
[publication format](../docs/work-dashboard.md#publish-assignment-observations):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <taskId> --attempt <attemptId> --state <reserved|pending|started|completed|cancelled|failed> [--kind plan|review] [--slice <plan>/<id> | --plan <plan>] [--execution-environment <id>] [--t3-attempt <digest>] [--title '<title>'] [--model <model>] [--actual-model <model>] [--harness <harness>] [--worktree <path>] [--started-at <ms>] [--ended-at <ms>] [--observed-at <ms>] [--rationale '<text>'] [--subscription '<text>'] [--pool <poolId>]...
```

Single-quote `--title` (and other free-text flags) in shell invocations so
backticks and `$` in slice or plan titles are never expanded by the shell.
Omit `--kind` for implementation slices; use `--kind plan` (`role: "Planning"`)
for frontier plan authoring and `--kind review` (`role: "Review"`) for
cross-provider reviews. Set the kind on the first publication, including a
reservation. An omitted kind on the first publication means implementation.
Later heartbeats can omit the original kind, and changing roles requires a
new attempt. Session publishers always state their session kind.
Single-line mode validates every supplied flag loudly
before writing (exiting `2` with an error naming the invalid flag), defaults
`--observed-at` to `now`, `startedAt` to `observedAt` on initial `started`, and
`endedAt` to `observedAt` on terminal states. Follow-up updates for an existing
`attemptId` automatically carry forward omitted descriptive and correlation
fields (`startedAt`, `kind`, `source`, `sessionKey`, `worktreeKey`, `sliceRef`,
`title`, `modelId`, `actualModelId`, `harness`, `subscription`, `rationale`,
`learning`, `poolIds`, `sequence`), so concise heartbeat and completion updates
need not repeat unchanged metadata. The original reference, attempt digest and
verified execution environment cannot be replaced. Other supplied descriptive
fields can change, and terminal states remain sticky. When an assignment executes inside a linked Git worktree for
that registered project, pass `--worktree PATH` explicitly (never relying on
the coordinator's own working directory, which is never auto-attached as a
`worktreeKey`) so the dashboard attaches the opaque linked-worktree SHA-256
digest only for true linked worktrees without persisting any filesystem path.
Use positional `FILE` mode when batch-publishing multiple assignments or
supplying structured `learning` summaries.

Select display-safe fields explicitly. Publish the exact canonical `poolIds`
returned by the provider's evidence helper rather than hand-crafted aliases,
and include optional display-safe `subscription`, `rationale`, and `learning`
summaries when available. Preserve opaque task and attempt IDs across repeat
observations and keep them unique within the project for distinct work. Use the
confirmed harness and model. Keep host dispatch handles, route payloads,
account and subscription identifiers, credentials, prompts, private notes, and
thread content in the coordinator's private working context. If publication
fails, keep the coordinator ledger and retry with the original evidence time.
Publication does not change assignment authority or the host reservation.

### Publish slice pull requests

For a registered project, Build and Deliver use the same run UUID. When a
slice PR opens, changes or resumes, verify its open state, base repository,
number, branch and complete set of leading slice references against the
build assignment and the host. Publish once for the entire PR using the
active plugin on the source PC. Keep the argument containing `#` quoted.

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --slice <plan>/<id>,<plan>/<other> --pull-request 'OWNER/REPO#NUMBER'
```

Use one ref for a single slice. Reconcile superseded bindings first. On
closure, replacement, cancellation or a conflict, repeat the last verified
command with `--withdraw`. If identity or assignment is unknown, leave
checks unknown. Never derive a number from titles, waits or milestones.
Publication trouble is advisory. Continue the normal
[current revision check](ci-completion.md#observe-the-current-revision).

## Review scope

For independent review, add `review: { approved, independentOf, scopeId }`
to the request. `independentOf` lists the verified model providers the
review must be independent of. Cover the plan or work authors in scope. For
a build offer made before implementation, check against the proposed worker
and coordinator and repeat against the actual author providers when the
review starts. Review requires `read-only` capability and verified model
provider evidence. The same model provider remains ineligible through any
harness or subscription. A provider whose models can only be listed is
ineligible until dispatch is supported. Ordinary code review uses the same
selector and explicitly requires `read-only` without an independence filter.

Preview when offering the existing review choice. For cross-provider review,
[verify consent before each send](cross-provider-review.md#before-each-send)
even with an existing reservation. Reserve only after approval
and only for the covered review. Use an opaque `scopeId` for the exact approved
read-only brief, inputs, revision, and reporting destination. Hold that scope
fixed through a permitted replacement. Pass `replacement: { previous,
allowedRouteIds }` with the latest failed attempt and the routes the original
approval permits as substitutes. Record a confirmed model-specific startup
rejection as `failure: 'model-availability'` or `failure: 'model-quota'` and
`substantiveOutput: false` only with evidence. An observed substantive result
cannot qualify for replacement. The helper accepts at most one replacement
under the same approval, pins, lists and limits. The coordinator follows
[the review procedure](cross-provider-review.md#replacement-after-a-rejection)
for run-wide evidence, reporting and late findings. Keep these records
private and use the host-reported actual model in the report.
