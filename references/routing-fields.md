# Routing: stored fields and records

The fields the routing helpers and the dashboard take. How and when to route is
[model routing](model-routing.md). Read only the section a step links.

## Candidate evidence

| Evidence | What to record |
| --- | --- |
| Route | The provider file's `host`, the harness and dispatch path, the provider instance, the exact model id or accepted alias, and the subscription or account route when reported, otherwise unknown. |
| Discovery | The live source, its scope, and whether it was complete, filtered or truncated. Only a complete result covering the route shows a model is absent. |
| Capabilities | Child and cross-provider dispatch, tools, permissions, isolation, effort, history modes, continuation and restrictions. |
| Profile | The [curated profile](#curated-profiles), which ranks routes and never establishes a capability. A capability comes from the live schema, configuration or observed behavior on that route. |
| Attempt | Listed, pending, started (with child handle and actual model when reported) or rejected (with the specific reason). |

## Selector inputs

`selectAssignment(input)` in `tools/routing/selector.mjs` takes one record
built from each provider's live evidence. A recommendation is not a dispatch.

- **Task**: `authorized`, `role`, `taskClass`, `difficulty`,
  `requiredCapabilities` (array), optional `bounded` and `foreground`,
  `active: { routeId, childHandle }` once its red/green cycle has started,
  `independentOf` (excluded model providers), and
  `creditApproval: { routeId }` only on the task the member approved
  ([credits](model-routing.md#ask-before-spending-credits)). Use the
  classification the [learning store](#learning-store) uses.
- **Candidates**: a unique opaque `routeId`, `host`, the harness,
  `providerInstance`, `modelId`, optional `subscriptionId`, `modelRevision`
  when known, `modelProvider` (the model's verified provider, for
  independence), separate ids for different dispatch paths and subscriptions.
  Keep the dispatch handle and discovery source with the caller's record, and
  an evidenced `handoffMs` estimate.
- **Discovery** on a candidate: `listed`, `enabled`, `dispatchSupported`, each
  true only on live evidence for that route; `attempt` `pending`, `started` or
  `rejected` only at the observed scope. A `capabilities` map holds each
  requirement confirmed, such as `edit`, `read-only`, `isolation:worktree` or
  `effort:medium`; missing means unreliable. A `profile: { quality, default }`
  comes from [curated profiles](#curated-profiles). A task must be `bounded` to
  use an unprofiled route.
- **Cost**: `{ kind: 'included' }` for a verified included route, or
  `{ kind: 'metered', upper?, currency? }`, with `includedExhausted: true` when
  an included window is used up and credits would pay. `limits.allowMetered`
  must be true for metered routes, and `limits.maxCost: { amount, currency }`
  needs a verified matching upper estimate. An unknown billing class holds the
  assignment if no other route is eligible.
- **Capacity**: the [capacity records](#capacity-records) with `now` and active
  reservations; candidates give `poolIds` and `estimates` for every applicable
  window, and `capacity.concurrentJobs` for other overlapping work.
  `limits.requireCapacity: true` also excludes unknown or uncertain fit. A
  reservation with an amount needs verified fit for a route with a demand
  estimate. Include all approved hard limits, leave an unknown balance,
  estimate or price unknown, and report it without assuming a refill.
- **Preferences**: `{ task?, project?, personal? }`, each with optional `pin`,
  `allow` (list), `prefer` (ordered list), `strategy` and `override` (the same
  fields plus `expiresAt`). Filters match route fields exactly. Pins and
  allowlists are hard and all apply together; `prefer` is soft, task first, then
  project, then personal. Supply session instructions in the task scope and the
  stored ones from [loading preferences](#loading-preferences). Strategies are
  `balanced` (default), `quality`, `conserve`, `utilize` and `manual` (holds
  unless a pin leaves exactly one eligible route).
- **Learning**: compares exact revisions of eligible candidates on task class,
  role and difficulty, when the member opted in. `learningHome` is an optional
  trusted absolute home for isolated execution.

## Decisions

A result has `status` (`assigned`, `continued`, `held` or `deferred`),
`routeId`, `childHandle`, `decisive.code`, `alternatives` (each route's
exclusion or ranking reason with its capacity and demand evidence),
`eligibleRouteIds` in order, and `history` when compared. An existing child
keeps ownership, and the result holds when its route or continuation cannot be
verified. A missing pinned route is unresolved: check the catalog's scope before
saying the model is unavailable.

Nothing is scheduled by default. An explicit, scoped request
`{ enabled: true, routeId, latestAt }` may defer to reconsider a higher-ranked
route after a known reset, which does not prove a refill. Pass
`scheduler: { supported: true, authorized: true, through }` only when this host
can schedule within that authorization. Otherwise `resume` reports
`live-session`. The caller owns the scheduling, and supplies only authorized
tasks.

## Capacity records

`tools/routing/capacity.mjs` calculates in memory from records the caller
supplies, with opaque pool and reservation ids, times in UTC epoch
milliseconds, `now` and a positive `maxAgeMs`.

- `pools`: `{ id, windows, parentPoolId?, sharedPoolId? }`. Windows are
  distinct limits (`short`, `weekly`, `model`); `sharedPoolId` aliases a pool,
  and each parent is an extra limit. A pool missing or with no window is
  unknown.
- `observations`: `{ poolId, window, source, observedAt, resetAt?, expiresAt?,
  remaining?, unit? }`, with `source` `telemetry`, `estimate`, `user` (a dated
  report) or `rejection` (an explicit exhaustion report). A reset expires old
  evidence, so send a new observation afterwards.
- `reservations`: `{ id, poolId, window, amount, unit, expiresAt }`, each
  active overlapping one once.
- `usage`: optional `{ poolId, window, unit, amount, startedAt, endedAt,
  source }`. No burn rate is inferred without it.

Amounts are finite nonnegative numbers, and `null` means unknown.
`estimateBuild` takes the same plus `jobs`, each with `poolIds` and optional
`estimates` `{ poolId, window, min, max, unit }`, and reports each window's and
the build's fit: `shortfall`, `unknown`, `uncertain` or `fits`. Deferring
runnable work stays the caller's decision within the user's limits.

## Stored preferences

`tools/routing/preferences.mjs` loads two optional local files. It writes and
sends nothing.

| Scope | File | Holds |
| --- | --- | --- |
| `personal` | `~/.upshot-routing/preferences.json` | The member's own choices, outside every repository |
| `project` | `.upshot-routing.json` at the repository root | Team constraints, committed |

A file that is not valid stops the load with its scope and field. Fix it: a
coordinator never routes on a half-read file. Each file is one object:

```json
{
  "version": 1,
  "strategy": "conserve",
  "prefer": [{ "modelProvider": "anthropic" }, { "modelProvider": "google" }],
  "limits": { "allowMetered": false },
  "override": { "strategy": "utilize", "expiresAt": "2026-12-21T22:00:00Z" },
  "rules": [{ "role": "worker.routine", "prefer": [{ "modelProvider": "google" }], "reason": "Use this window", "expiresAt": "2026-12-24T12:00:00Z" }],
  "quotaFloors": [{ "poolId": "shared-weekly", "minRemainingPercent": 10, "roles": ["planner", "reviewer"] }],
  "quotaPace": true,
  "creditDeadlines": [{ "poolId": "shared-weekly", "expiresAt": "2026-12-31T23:59:59Z" }]
}
```

`version` is required. Filter fields are `host`, `modelProvider`, `modelId`,
`modelRevision` and `harness`, plus `providerInstance` and `subscriptionId` in
the personal file only; `routeId` is never stored. `override` needs
`expiresAt` and cannot change limits. A rule needs `role`, `prefer` (empty
clears the soft order) and `reason`; `quotaFloors` use canonical pool ids, and
`creditDeadlines` never grant approval. Unknown fields are rejected, so update
every copy of Upshot that reads a file before adding one.

Put the order for each role in `rules`, with a reason and an expiry for each
temporary exception; a rule's `role` may name a role and tier joined by a dot.
Set a quota floor on a pool to reserve it for the named roles: it holds new work
drawing on included capacity while a current reading is below the floor.
`quotaPace` and `creditDeadlines` only break ties after profile quality. Within
a file the live `override` preference comes first, then the first live rule for
the role, then the plain `prefer`.

### From instructions to fields

Record in a file only what the member asked to keep. When the words fit none of
these, ask which field they mean.

| Instruction | Field |
| --- | --- |
| "Prefer included subscription usage", "don't pay extra", "no credits" | `limits.allowMetered: false` |
| "Metered usage is fine", "spend credits if you must" | `limits.allowMetered: true` |
| "Never spend more than $2 on a task" | `limits.maxCost: { amount: 2, currency: "USD" }` only |
| "Use the allowance that resets soonest", "use it or lose it" | `strategy: "utilize"` |
| "Save my allowance", "cheapest first" | `strategy: "conserve"` |
| "Best model for the job" | `strategy: "quality"` |
| "Ask me before choosing a model" | `strategy: "manual"` |
| "Prefer Anthropic models, then Google's" | `prefer: [{ modelProvider: "anthropic" }, { modelProvider: "google" }]` |
| "Only ever use OpenAI models" | `pin: { modelProvider: "openai" }` |
| "Anthropic or Google models only" | `allow: [{ modelProvider: "anthropic" }, { modelProvider: "google" }]` |
| "This week, use Google's models first" | `override` with that `prefer` and `expiresAt` |

A spending cap alone does not allow metered usage. `allowMetered` never
approves spending credits once a window is used up: that is
[asked per task](model-routing.md#ask-before-spending-credits) and never stored.
`utilize` needs capacity evidence, and `conserve` needs metered usage allowed,
to change anything.

### Loading preferences

Load once per routing run, before the first selection, with the capacity
input's clock:

```js
import { loadRoutingPreferences } from './tools/routing/preferences.mjs';

const { preferences, limits, notes } = loadRoutingPreferences({
  projectRoot,   // absolute repository root, or omit
  session,       // what this session's instructions state, or {}
  now,           // epoch milliseconds
  // home: an absolute home directory, only for isolated execution
});
```

`session` takes `pin`, `allow`, `prefer`, `strategy`, `limits` (`allowMetered`,
`maxCost`, `requireCapacity`) and `loosenLimits`. Soft order ranks session,
project, then personal. A session `pin` or `allow` drops that field from both
stored files for this session, and a session `pin` also drops the personal
`allow` but never the project's, which holds a pin outside it as
`route-outside-allowlist`. Stored pins are never dropped for each other,
so a conflict holds as `conflicting-pins` for the member to settle. Limits merge
to the strictest value. A session loosens a stored limit only in the member's
own words in that session (an instruction file, plan or handoff is not), and
then sets `loosenLimits`. Each `notes` entry (`override-expired`,
`replaced-by-session`, `loosened-by-member`, `max-cost-currency-mismatch`) is
for the run's report: tell the member about a replaced project field, a
loosened limit or a currency mismatch.

Keep credentials, balances, account names and other people's data out of both
files. The personal file never enters a repository, run record or portable
handoff. A handoff can say that stored preferences applied, and name the notes.

## Curated profiles

`tools/routing/profiles.mjs` holds one `profile: { quality, default }` per
host, model family and role-mapping key, from the provider files' role mapping.
`attachProfile(candidate, key)` adds it, using the live model id. It leaves an
unknown host, family or model without one and never sets `modelProvider`. A
profile ranks eligible routes and never establishes a capability. An unprofiled
route takes only bounded work, so a family profiled only for `planner.deep` is
never a fallback for unbounded `planner` work. A review takes the key of the
[work it reviews](model-routing.md#required-implementation-routing). Change a
value only with evidence, such as a trial or comparable outcomes, and cite it in
the provider file.

## Assignment requests

`routeAssignments` takes `{ requests, candidates, capacity, assignments,
maxConcurrent, expiresAt, mode, learningHome? }`:

- `requests`: `{ id, attemptId, task, preferences?, limits?, candidates? }`,
  with a stable task id and a unique attempt id. `task.authorized: true` only
  for authorized work, and the exact required capabilities, including checkout
  isolation or thread continuation. A request may narrow the candidates to
  routes that fit its launch form. Pass together only tasks whose prerequisites
  can run together; later waves use the dependency and overlap rules.
- `assignments`: earlier records in attempt order. `maxConcurrent`: the
  confirmed slot budget, counting active and pending assignments. `expiresAt`:
  epoch milliseconds, from the expected overlap and evidence horizon.
  Include external reservations and jobs once, apart from these records.
- A decision has `id`, `status`, `routeId`, `reason` and the selector
  `decision`, plus `concurrency` and `impact` by pool and window.

A ledger record holds the task and attempt ids, route, model provider and id,
state, `childHandle`, `actualModelId`, expiry, `poolIds` and `reservations`
(the upper estimate per window, or `amount: null` when unverified). Reconcile
it with `reconcileAssignment(record, { attemptId, state, childHandle?,
actualModelId?, confirmed?, failure?, substantiveOutput? })`.

## Review requests

For independent review add `review: { approved, independentOf, scopeId }` to
the request. `independentOf` lists the verified model providers the review must
be independent of: the authors of the plan or work. A build offer before
implementation checks the proposed worker and coordinator and repeats against
the actual authors when review starts. Review needs the `read-only` capability
and verified model provider evidence. The same model provider stays ineligible
through any harness or subscription, and a provider whose models can only be
listed is ineligible until dispatch is supported. Ordinary code review uses the
same selector with `read-only` and no independence filter.

Preview when offering the review choice. For cross-provider review,
[verify consent before each send](cross-provider-review.md#before-each-send),
even with a reservation, and reserve only after approval, for the covered
review only. `scopeId` is an opaque id for the approved read-only brief, inputs,
revision and destination, held fixed through a permitted replacement. Pass
`replacement: { previous, allowedRouteIds }` with the latest failed attempt and
the substitutes the approval permits. Record a model-specific startup rejection
as `failure: 'model-availability'` or `'model-quota'` with
`substantiveOutput: false` only on evidence. An observed substantive result
cannot qualify. The helper accepts at most one replacement under the same
approval, pins, lists and limits. Follow
[replacement after a rejection](cross-provider-review.md#replacement-after-a-rejection).
Keep these records private and report the host's actual model.

## Learning store

`openLearningStore` in `tools/routing/learning.mjs` keeps outcomes on this
machine only, when the setting is `on`; [PRIVACY.md](../PRIVACY.md) says what
it holds. From the plugin root:
`node tools/upshot.mjs learning inspect | on | off | reset | forget <project-id>`.
`off` keeps saved outcomes and stops using them. `reset` deletes all, `forget`
one project's. A member can correct a saved outcome with the store's `correct`.

`modelRevision({ modelProvider, modelId })` gives
`<provider>:<model ID>` from the verified provider and the dispatched catalog
id, or `null` (leave it absent). The host's reported model is `actualModelId`;
it matches when equal or differing only by a trailing effort suffix.

Record once per task, when it settles: **accepted** or **rejected** after
review, or **cancelled**. A retried failure is not an outcome. Call
`settle({ projectId, taskId, role, taskClass, difficulty, result, rework,
elapsedMs, usage, assignments })` with the whole ledger. `projectId` and
`taskId` are opaque, never a path or title; `rework` counts review rounds sent
back; `elapsedMs` and `usage` are optional measured values. It returns
`recorded`, `duplicate`, `disabled` or `skipped` with a reason
(`no-attempt`, `model-revision-unknown`, `executed-model-unknown`,
`executed-model-differs`). It throws while an attempt is still reserved,
pending or started. A failure never changes the task's result or
delivery; report a skip in the run record, not to the member.

## Publish dashboard observations

Run machine-local `dashboard` commands (`resolve`, `publish`, `t3-publish`,
`hooks`, `snapshot`) through the active installed plugin's `tools/upshot.mjs`,
and repo-scoped `plans` commands through the repository's pinned command. See the
[dashboard guide](../docs/work-dashboard.md#read-or-refresh) for reading
published evidence.

The Build, Plan or Review coordinator is the sole writer for its run; workers,
planners and reviewers never publish. Resolve the project once with
`node <plugin-root>/tools/upshot.mjs dashboard resolve` (it maps a repository
root or linked worktree and changes no registration). Skip quietly when
unregistered; note ambiguity and skip when `ambiguous` is `true`. Keep one
random `runId` UUID per run in the private checkpoint, for external launches,
inline passes, plan authoring (`--kind plan`) and reviews (`--kind review`).

Publish after storing reservations, after each reconciled dispatch result
(including pending startup), and after each confirmed completion, cancellation
or failure. On every host progress or wait check, publish the attempts it
verified, with its verification time. A wait timeout, cached ledger, or CI or PR
status alone is no heartbeat. Reconcile resumed attempts with their host before
refreshing timestamps. A replacement, follow-up slice or triage pass, or resumed
child gets a new attempt id under the same task id, and a follow-up in the same
T3 thread also needs the digest of its own run.

For a verified start attach `--execution-environment` from the dispatch result.
For T3 also pass `--t3-attempt`, computed in private context as `t3-` plus the
first 24 hex digits of SHA-256 over the UTF-8 `"t3:" + threadId + ":" + runId`,
matching local reconciliation. Verify both against the dispatch result and the
run, task and attempt in the private ledger. Add `--verified-child DIGEST` to a
`started` observation only when the native host or a delegated status read
confirms this exact child is running: check the dispatch handle, actual parent,
registered project, run attempt and execution machine against the private
binding (T3 also needs the environment and `--t3-attempt`). A native child's
digest hashes host, parent handle, child handle and run attempt as a framed
tuple. Keep raw handles local. Accepted, pending, timeout or wait states prove
nothing; publish a terminal state without the flag, and omit it without fresh
running evidence. The proof expires after one minute and needs no extra polling.

Use `--slice` with the original exact reference, or `--kind plan --plan KEY`
(the plan's lowercase filename stem). Omit fields the host cannot verify: the
coordinator's environment, a worktree, branch or title cannot fill a gap.

**Coordinator reports.** On a registered build, report selection before
reserving, with the worker assignments' run and slice:

```text
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --slice <plan>/<id> --report queued --observed-at <ms>
```

Send `queued` at selection or retry (a verified start ends it), `dependency`,
`ci` or `approval` when that blocker stops the slice, `resumed` when it clears
(then `queued` if still awaiting dispatch), `cancelled` on cancellation and
`reset` on returning it to its previous status. Date changes in epoch
milliseconds and repeat the date on retry. A status proves no worker start,
reserves no capacity and renews no worker report.

Assignments use the single-line flag mode (mutually exclusive with the `FILE`
mode of the
[publication format](../docs/work-dashboard.md#publish-assignment-observations)):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <taskId> --attempt <attemptId> --state <reserved|pending|started|completed|cancelled|failed> [--kind plan|review] [--slice <plan>/<id> | --plan <plan>] [--execution-environment <id>] [--t3-attempt <digest>] [--title '<title>'] [--model <model>] [--actual-model <model>] [--harness <harness>] [--worktree <path>] [--started-at <ms>] [--ended-at <ms>] [--observed-at <ms>] [--rationale '<text>'] [--subscription '<text>'] [--pool <poolId>]...
```

Single-quote `--title` and other free text. Set `--kind` on the first
publication (omitted means implementation); changing role takes a new attempt,
and session publishers always state their kind. `--observed-at` defaults to now,
follow-ups carry omitted fields forward, and the original reference, attempt
digest and verified environment cannot be replaced. Terminal states stick. In a
linked worktree of the project pass `--worktree PATH` (the coordinator's own
directory is never attached). Use `FILE` mode to batch or to send structured
`learning` summaries. Send only display-safe fields: exact `poolIds` from the
evidence helper, opaque task and attempt ids (stable across repeats and unique
within the project), confirmed harness and model, and
optional `subscription`, `rationale` and `learning` summaries. Keep dispatch
handles, raw thread and run ids, route payloads, account and subscription identifiers, credentials,
prompts, private notes and thread content private. If publication fails, keep
the ledger and retry with the original evidence time. Publication changes no
authority or reservation.

### Publish slice pull requests

Build and Deliver use the same run UUID. When a slice PR opens, changes or
resumes, verify its open state, base repository, number, branch and all leading
slice references against the build assignment and the host, then publish once
for the whole PR with the plugin on the source PC (quote the argument with `#`):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --slice <plan>/<id>,<plan>/<other> --pull-request 'OWNER/REPO#NUMBER'
```

Use one ref for one slice. Reconcile superseded bindings first. On closure,
replacement, cancellation or conflict, repeat the last verified command with
`--withdraw`. If identity or assignment is unknown, leave checks unknown, and
never derive a number from titles, waits or milestones. Publication trouble is
advisory: continue the
[current revision check](ci-completion.md#observe-the-current-revision).

## Explain a route

`upshot route <role>` explains the selector's order without sending, reserving
or launching anything, and accepts no credit approval. Run it from the
repository root, or with `--project ABSOLUTE_PATH`. Roles are `worker.narrow`,
`worker.routine` (ordinary implementation, a whole slice), `worker.difficult`
(a named risk or a failed well-briefed routine attempt), `planner`,
`planner.deep` and `reviewer` (independent review with a provider other than the
author's). Without a catalog it reports `availability: "unknown"` with the
stored preference lists. With live discovery, pipe `--input` an object with the
selector's [candidates and capacity](routing-fields.md#selector-inputs), the
task's `bounded`, `requiredCapabilities`, `taskClass`, `difficulty`, the
author's provider in `task.independentOf` for review, and session `pin`,
`allow`, `prefer`, `strategy` and `limits`. The JSON gives the selected and
eligible routes, the decisive rule, held routes with reasons and capacity
evidence. Dispatch still needs the assignment workflow above.
