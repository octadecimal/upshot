# Capacity and build estimates

`tools/routing/capacity.mjs` takes records supplied by the caller and calculates
against a fixed clock. It runs in memory with no account access. Use opaque IDs
for pools and reservations. Times are UTC epoch milliseconds. The caller sets
`now` and the positive `maxAgeMs` based on how recent its evidence needs to be.

## Applicable limits

Pass `pools` with `{ id, windows, parentPoolId?, sharedPoolId? }` records.
Each `windows` array names the distinct limits on that pool, such as `short`,
`weekly`, or `model`. Use `sharedPoolId` to point an alias at a pool whose
windows it shares. Each parent is an additional limit. For example, a model
with a depleted allowance stays exhausted even if its parent has capacity.
`interpretCapacity` accepts `poolIds` and returns each applicable `(poolId,
window)` once. A missing pool or one with no known windows has an unknown
limit. The result is `exhausted` if any limit has zero available, `unknown`
if evidence is missing for a limit, and `available` otherwise.

## Evidence and reservations

- `observations` carry `{ poolId, window, source, observedAt, resetAt?,
  expiresAt?, remaining?, unit? }`. The first usable source wins in this
  order: `telemetry` (supported balance), `estimate` (local calculation),
  `user` (dated user report). The newest record from that source wins.
  Newer supported balances supersede earlier balance evidence even when
  the newer reading later expires.
  Equal-time conflicting readings at the same rank leave the balance unknown.
  A `rejection` is an explicit exhaustion report for that limit. It persists
  until its recorded reset or subsequent supported telemetry for that limit.
  A reset expires old evidence. Supply a new observation to establish a
  balance after reset.
- `reservations` carry `{ id, poolId, window, amount, unit, expiresAt }`.
  Supply active reservations that overlap the proposed work; include each
  record once, or pass identical copies with the same ID. Copies through an
  alias resolve to the same pool. Reservations reduce available capacity in
  matching units and cease to apply at their expiration. A reservation in
  incompatible units leaves availability unknown unless the balance is zero.
- `usage` optionally carries measured pool consumption as `{ poolId, window,
  unit, amount, startedAt, endedAt, source }`. The most recent interval in
  matching units within the freshness bound yields `burnRate.perHour`, with
  its interval and source. No burn rate is inferred from changes in the
  balance or assigned to a job. `timeToResetMs` is the separate countdown from
  the clock to the reported reset instant.

Amounts are finite nonnegative numbers in their stated units. The calculator
keeps units verbatim and uses `null` when it cannot establish a quantity.

## Build demand

`estimateBuild` accepts the same evidence plus `jobs`. Each job has `poolIds`
and optional `estimates`, one `{ poolId, window, min, max, unit }` range per
applicable limit, based on evidence from the caller. The calculator adds the
ranges of jobs sharing each limit. A missing or incompatible range leaves
that limit's demand unknown. An estimate may be available for demand even
when a current balance is missing. Review the demand, balance, reservations
and fit for each window. Fit is `fits`, `shortfall` (minimum exceeds usable
capacity, or the applicable capacity is exhausted), `uncertain` (only the
upper estimate exceeds usable capacity), or `unknown`. The most restrictive
fit is returned for the build in the order `shortfall`, `unknown`, `uncertain`,
`fits`. The result describes concurrent demand against current evidence.
Work scheduling and any optimization that defers otherwise runnable jobs
remain caller decisions under the user's preferences and limits.
