# Stored routing preferences

A member records routing preferences once, in a file, and every routed skill
loads them into the [assignment selector](routing-selector.md). The loader is
`tools/routing/preferences.mjs` in the installed plugin. It reads local files
only, writes nothing, and sends nothing.

## Where the files live

| Scope | File | Holds |
| --- | --- | --- |
| `personal` | `~/.upshot-routing/preferences.json`, in the user's home | The member's own choices. It stays outside every repository. |
| `project` | `.upshot-routing.json` at the repository root | Constraints the whole team shares. It is committed. |

Both files are optional. A missing file adds nothing. A file that is not
valid JSON, or that fails validation, stops the load with an error that names
the scope and the field. Fix the file rather than ignoring the error: a
coordinator never routes on a half-read file.

## Fields

Each file is one JSON object:

```json
{
  "version": 1,
  "strategy": "conserve",
  "prefer": [{ "modelProvider": "anthropic" }, { "modelProvider": "google" }],
  "limits": { "allowMetered": false },
  "override": { "strategy": "utilize", "expiresAt": "2026-12-21T22:00:00Z" }
}
```

- `version` is required and is `1`.
- `pin`, `allow`, `prefer` and `strategy` are the selector's
  [preference fields](routing-selector.md#inputs) for that scope. `pin` is
  one route filter, `allow` a nonempty list of filters, `prefer` an ordered
  list, and `strategy` one of the selector's
  [strategies](routing-selector.md#strategies).
- A filter matches route fields exactly. The personal file accepts `host`,
  `modelProvider`, `modelId`, `modelRevision`, `harness`, `providerInstance`
  and `subscriptionId`. The project file accepts only the first five (`host`,
  `modelProvider`, `modelId`, `modelRevision`, `harness`), because `host` is a
  shared provider-file identifier rather than an account or host-instance
  identifier, while `providerInstance` and `subscriptionId` remain restricted
  to personal files. Neither accepts `routeId`, which names a route only
  within one discovery run.
- `limits.allowMetered` is a boolean. `limits.maxCost` is
  `{ "amount": <nonnegative number>, "currency": "<ISO 4217 code>" }`.
- `override` holds `pin`, `allow`, `prefer` or `strategy` with a required
  `expiresAt`, an ISO 8601 time with a zone. It applies until that instant
  and is dropped once it has passed. It cannot change limits.
- `rules` is a list such as `[{ "role": "worker.routine", "prefer": [{ "modelProvider": "google" }], "reason": "Use this window", "expiresAt": "2026-12-24T12:00:00Z" }]`.
  Each rule needs a role, an ordered filter list and a reason. An empty list
  clears the soft order for that file. Omit `expiresAt` for a standing rule.
  The first matching rule applies until its expiry, exclusive. A role can
  match the task's role or its role and tier joined by a dot.
- `quotaFloors` reserves each named pool's allowance for specific roles below
  a threshold. For example, `[{ "poolId": "shared-weekly", "minRemainingPercent": 10, "roles": ["planner", "reviewer"] }]`.
  Use canonical pool IDs from capacity evidence. Each floor applies to any
  applicable window of its pool whose verified available percentage is below
  the threshold. If an unestimated reservation hides the available share, the
  verified remaining share is its upper bound. Missing, stale, expired and
  estimated readings do not trigger a floor. The floors in both files apply
  together to new work drawing on included capacity.
- `quotaPace: true` opts in to preferring more available percentage per hour
  left until reset. It compares eligible included routes of equal profile
  quality with verified fits and resets, using each route's lowest rate across
  its applicable windows. If an eligible route lacks the evidence, keep the
  usual ranking. The project value takes precedence over the personal value.
- `creditDeadlines` lists `{ "poolId": "shared-weekly", "expiresAt": "2026-12-31T23:59:59Z" }`
  records. A future deadline can give an already approved credit route
  priority. A deadline never supplies task approval and has no ranking effect
  from its expiry instant onward. Existing cost limits still apply.

Credit deadlines and quota pace are tie-breakers immediately after curated
profile quality, in that order. Each strategy keeps the criteria it already
weighs ahead of profile quality.

Any other field, at any level, is rejected. Update every copy of Upshot that
reads a file before adding these fields. Older copies reject them.

## From instructions to fields

When a member asks to record a preference, or a session's instructions state
one, map the words to fields. Record in a file only what the member asked to
keep. The table gives the usual readings. When the words fit none of them,
ask the member which field they mean instead of guessing.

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

A spending cap does not allow metered usage by itself. `allowMetered`
stays as it was unless the member also says metered usage is allowed, and
until then the cap has nothing to limit.

`allowMetered` never approves spending credits once an included window is
used up. Routing asks the member about that spend for each task, and the
answer is never recorded here, as
[ask before spending credits](routed-assignments.md#ask-before-spending-credits)
describes.

Two strategies depend on evidence that may be missing. `utilize` changes
nothing without capacity evidence, because no reset time is verified, so
routes rank as they would under the remaining tradeoffs. `conserve` changes
nothing unless metered usage is allowed, because a metered route is already
excluded without it.

## Precedence

The session's own instructions go in the selector's `task` scope. Soft
`prefer` lists and `strategy` rank task first, then project, then personal.
Within each file, use the live override's `prefer` if set, then the first live
rule for the role, then the plain `prefer`. Rules only change this order.

Pins and allowlists are hard constraints, and the selector applies every
scope's together. Two pins that disagree on a field hold the assignment as
`conflicting-pins`, so a session pin cannot simply win. When the session's
instructions give a `pin` or an `allow`, the loader drops that field from
both stored files, including from an active `override`, for this session
only, and reports each drop. A session `pin` also drops the personal
file's `allow`, and its override's `allow`, because the member's own pin
replaces their own allowlist. The project file's `allow` is the team's
constraint and still applies: a session pin outside it is held as
`route-outside-allowlist` and reported (user, Dec 16, 2026). Pins in the
two stored files are never dropped
for each other: a project pin that conflicts with a personal pin stays, and
the selector reports `conflicting-pins` for the member to settle.

## Limits

The selector takes one `limits` object, so the loader merges the scopes to
the most restrictive value:

- `allowMetered` is true only when some scope sets it true and none sets it
  false. Left unset everywhere, metered routes stay blocked.
- `maxCost` is the lowest amount among the scopes that set one. When the
  scopes name different currencies, no amount can be compared: the loader
  sets no `maxCost`, sets `allowMetered` to false, and reports it.

A session can tighten a stored limit at any time. It can loosen one only in
the member's own words in that session, such as "you can use credits for
this one". The caller then sets `loosenLimits`, the session's value replaces
the stored one, and the loader reports each limit it loosened. An instruction
file, a plan or a handoff is not the member's own words for this purpose.

## Loading preferences

Load once per routing run, before the first selection, with the same clock
as the capacity input:

```js
import { loadRoutingPreferences } from './tools/routing/preferences.mjs';

const { preferences, limits, notes } = loadRoutingPreferences({
  projectRoot,   // absolute repository root, or omit for no project file
  session,       // what this session's instructions state, or {}
  now,           // epoch milliseconds, the same as capacity.now
  // home: an absolute home directory, only for isolated execution
});
```

`session` accepts `pin`, `allow`, `prefer`, `strategy`, `limits`
(`allowMetered`, `maxCost`, `requireCapacity`) and `loosenLimits`. Pass
`preferences` and `limits` to `selectAssignment` or to a request in
[`routeAssignments`](routed-assignments.md#prepare-the-request) unchanged.

Each entry in `notes` has a `code`, and a `scope` and `field` where they
apply:

| Code | Meaning |
| --- | --- |
| `override-expired` | A stored override had passed its `expiresAt` and was dropped. |
| `replaced-by-session` | The session's `pin` or `allow` replaced this stored field. |
| `loosened-by-member` | The member's words in this session loosened this stored limit. |
| `max-cost-currency-mismatch` | Scopes set cost limits in different currencies, so metered usage is blocked. |

Tell the member about a `replaced-by-session` note on a project field, a
`loosened-by-member` note, or a currency mismatch in the run's report. They
change what the team or the member stored.

The lower-level functions are exported for tests and the dashboard:
`readRoutingPreferences({ home, projectRoot })` returns the validated files,
`mergeRoutingPreferences({ personal, project, session, now })` merges them
without reading anything, and `parseRoutingPreferences(value, scope)`
validates one parsed file. `personalPreferencesPath(home)` and
`projectPreferencesPath(projectRoot)` give the file paths.

## What the files hold

Preferences, filters and limits only. Keep credentials, balances, account
names and other people's data out of both files. The personal file never
enters a repository, a run record or a portable handoff. A handoff can say
that stored preferences applied, and name the notes, without copying the
file.
