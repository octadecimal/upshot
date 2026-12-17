# Assignment selection

Use [live candidate discovery](model-routing.md#candidate-discovery) before
calling `selectAssignment(input)` in `tools/routing/selector.mjs`. Translate
each provider's live evidence into the same local record. A recommendation
selects a route for the caller to dispatch. A queued request is still pending,
and a child starts only when the host confirms it.

## Inputs

- **Task** carries `authorized`, `role`, `taskClass`, `difficulty`,
  `requiredCapabilities` (an array), and optional `bounded` and `foreground`
  flags. Set `active: { routeId, childHandle }` from a task's existing child
  when its red/green cycle has started. Use the same work classification as
  the learning store. Set `creditApproval: { routeId }` only on the task the
  member approved, as [ask before spending credits](routed-assignments.md#ask-before-spending-credits)
  describes.
- **Candidates** carry a unique opaque `routeId`, optional `host` (from the
  route's provider file), the harness, `providerInstance`, `modelId`, optional
  `subscriptionId`, and the `modelRevision` that
  [routing learning](routing-learning.md#model-revisions) derives, when it is
  known. Preserve separate IDs for
  different dispatch paths and subscriptions. Keep the original dispatch
  handle and discovery source with the caller's route record.
  For independence, set `modelProvider` to the verified provider of the
  model and pass the excluded providers in `task.independentOf`. The
  selector holds a route with missing provider evidence for that filter.
- **Discovery** on each candidate carries `listed`, `enabled` and
  `dispatchSupported`. Set each to true only when live evidence covers that
  route. Use `attempt` values `pending`, `started` or `rejected` only at the
  scope of the observed attempt. Confirm the required settings, permissions,
  tools and continuation in the candidate's `capabilities` map. A capability
  key means the corresponding assignment requirement, for example
  `isolation:worktree` or `effort:medium`. Missing or false means the
  selector cannot rely on it. Curated guidance goes in
  `profile: { quality, default }`, where higher nonnegative quality indicates
  a better role fit. Attach it from the [curated profiles](routing-profiles.md).
  A task must be bounded to use an unprofiled route.
- **Cost** on the candidate is `{ kind: 'included' }` for a verified included
  route, or `{ kind: 'metered', upper?, currency? }` for a metered route.
  `limits.allowMetered` must be true to use metered routes.
  `includedExhausted: true` on a metered cost means an included window is
  used up and credits would pay. The selector holds that route as
  `credits-need-approval`, with the window's `resetAt` when known, whatever
  `allowMetered` says. Only a matching `task.creditApproval` makes it usable,
  and then none of its windows hold it on capacity, because credits pay
  once any limit is reached.
  `limits.maxCost: { amount, currency }` requires a verified, matching upper
  estimate. An unknown billing class leaves the assignment held if there
  is no other eligible route.
- **Capacity** uses the [calculator inputs](routing-capacity.md), including
  `now` and active reservations. Candidates supply `poolIds` and `estimates`.
  Provide before-reset demand ranges for every applicable pool window, and
  `capacity.concurrentJobs` for other overlapping work not already covered
  by reservations. A confirmed shortfall excludes a route. Set
  `limits.requireCapacity` to true when unknown or uncertain fit must also
  exclude it. Active reservations require verified fit in their window for
  a route with a demand estimate. A route without an estimate is held only
  by a reservation that has an amount; one with `amount: null` leaves it to
  the caller's slot budget. Report unknown evidence without assuming a refill.
- **Preferences** are passed as `{ task?, project?, personal? }`. At each
  scope supply an optional `pin`, an `allow` list, an ordered `prefer` list,
  and a `strategy`. A filter is a nonempty record matching route fields
  exactly. All pins and allowlists apply together. Prefer entries are soft
  and rank task first, then project, then personal. An `override` may supply
  the same fields with `expiresAt`. Within its lifetime it can replace soft
  preferences or strategy at that scope, and add hard constraints. It
  expires at that instant. Use the session's authoritative instructions
  to populate the task scope. The
  [stored preferences loader](routing-preferences.md) supplies the project
  and personal scopes and the merged `limits`.
- **Learning** compares exact revisions of eligible candidates on the given
  task class, role, and difficulty. It uses the current user's opt-in
  setting in the local learning store, and the outcomes that
  [routing learning](routing-learning.md) records. `learningHome` is an
  optional trusted absolute home directory for isolated execution.

## Strategies

An existing child keeps ownership. If its route or continuation cannot be
verified, the result holds. For new assignments, all strategies honor hard
constraints first. Automatic strategies then consider each preference scope,
comparable history, and the following tradeoffs.

| Strategy | Tradeoffs after preferences and comparable history |
| --- | --- |
| `balanced` (default) | Curated role fit, capacity pressure, included allowance |
| `quality` | Curated role fit, estimated handoff time, capacity pressure, included allowance |
| `conserve` | Included allowance, capacity pressure, curated role fit |
| `utilize` | Earliest reset among routes with verified fit, capacity pressure, curated role fit, included allowance |
| `manual` | Hold unless an explicit pin resolves to exactly one eligible route |

Capacity pressure uses the most constrained window. It compares the upper
demand estimate plus projected measured burn through reset against available
capacity. Use comparable measurements for other consumption and avoid
counting the same demand twice. Unknown pressure ranks after known pressure.
Use `handoffMs` for an evidenced handoff estimate. Comparable history ranks the learner's preferred revision first. It ranks
candidates equally, with or without a `modelRevision`, unless the learner
returned a preferred revision. Provider defaults,
estimated handoff time and stable route IDs break remaining ties.

## Decisions and reset rechecks

Read `status` (`assigned`, `continued`, `held`, or `deferred`), `routeId`,
`childHandle`, and `decisive.code`. `alternatives` gives the exclusion or
ranking reason by route with the capacity and demand evidence evaluated.
`eligibleRouteIds` lists matching routes in selection order when ranked.
`history` carries the learner's confidence and sample evidence when compared.
A missing pinned route is unresolved. Check the live catalog's scope before
saying the model is unavailable.

The default has no scheduling side effect. Explicit, scoped optimization
can request `{ enabled: true, routeId, latestAt }` to reconsider a
higher-ranked route with a known reset after a capacity shortfall. The
result can defer an otherwise runnable assignment to re-evaluate that route,
with fresh discovery, authority and capacity. A reset does not prove a refill.
Pass `scheduler: { supported: true, authorized: true, through }` only when
the current host can schedule the recheck within that authorization window.
`resume` then reports the time and scheduler mode. Otherwise it reports
`live-session`: resumption needs a live session. The caller owns any
authorized scheduling operation. Supply only real authorized tasks.

Use [Build and review assignments](routed-assignments.md) for a preview,
capacity reservations and lifecycle records around the selector.
