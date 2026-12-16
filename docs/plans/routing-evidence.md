# Routing evidence

**Status:** proposed

Proposed on Dec 16, 2026, after an audit of 3.0 cross-provider selection in a
live T3 Code session. No slice is authorized.

[Planning index](../plans.md)

**Goal** Coordinators choose a worker or reviewer across Claude, Codex and
Antigravity from real evidence: remaining allowance, billing class, curated
role fit, stated preferences and comparable history. Ordinary delegation, not
only Build and Review, goes through that choice.

## Why

The [3.0 routing plan](upshot-routing.md) shipped a selector, a capacity
calculator and a learning store. A dry run of `selectAssignment` against a
live catalog with three providers showed that, in practice, none of the
evidence that should drive a choice reaches it:

- **No capacity or cost evidence.** The calculator takes caller-supplied
  observations, and nothing tells a coordinator how to obtain them. The T3
  catalog reports no usage, billing or reset fields. The coordinator marked
  every route `included`, but local Codex records showed the weekly window at
  100% with credits being spent. Codex was metered and should have been held.
  The dashboard can read Codex rate limits since
  [work-dashboard-repair/5](work-dashboard-repair.md#slice-5-show-measured-shared-capacity-on-refresh),
  but the selector cannot use them.
- **No curated profiles.** The selector ranks by `profile.quality`, but no
  file defines a number. Callers make them up. Antigravity has no role
  mapping, so Gemini is always unprofiled and limited to bounded work.
  [Model routing](../../references/model-routing.md) names only the Claude Code
  and Codex provider files.
- **Ties decided by route ID.** With invented equal quality and no capacity
  evidence, the last tie-breaker, `stable-route-order`, picks by alphabetical
  route ID.
- **A ranking defect.** When history is absent, a candidate without a
  `modelRevision` ranks ahead of one that has a revision on
  `comparable-history`.
- **Learning is never fed.** Nothing calls `setEnabled` or `record`, and
  nothing derives `modelRevision`, so `compare` never runs.
- **No stored preferences.** Preferences exist only as selector input.
  Nothing defines where a member records them, or how instruction prose such
  as "prefer included subscription usage" becomes `strategy`, `prefer` or
  `limits`.
- **Ordinary delegation skips the selector.** Only Build, Review,
  collaborative brainstorming and cross-provider review route through it.
  TDD, Tasks, Parallel, Debug and Deliver use the current harness's role
  table, so routine work never crosses providers.
- **Antigravity continuation is unproven.** Follow-up and cancellation have
  not run in execution, so a Gemini worker cannot own a multi-round fix cycle.

## Decisions

1. Plan every fix here, including the selector defect, before building any of
   them (user, Dec 16, 2026).
2. Metered usage stays blocked unless the member allows it. While Codex's
   included allowance is exhausted, route to Gemini through Antigravity
   instead. Upshot chooses between Gemini 4 Neon and Gemini 4 Hydrogen
   (user, Dec 16, 2026).
3. A Gemini model reviews this plan's draft as the cross-provider review
   (user, Dec 16, 2026).

## Boundaries

Update [PRIVACY.md](../../PRIVACY.md) and its "Last changed" date with each
slice that changes a hook, a helper, a server, a stored setting or what a
skill reaches, as [AGENTS.md](../../AGENTS.md) requires. Register new helpers in
`tests/out_of_box.py` and record changed skill decisions in
[behavior scenarios](../../tests/scenarios.md). Follow the
[validation checklist](../contributing.md#validate). Account identifiers,
balances and personal preferences never enter a repository or a portable
handoff. Shipped files name no project that uses Upshot.

**Starting together.** Slices 1, 2, 3, 4, 5 and 8 can start at once. Slice 6
starts after Slices 4 and 5. Slice 7 starts after Slice 1. Slice 9 starts
after Slices 4 and 8.

## Slices

### Slice 1: Neutral comparable history

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 16, 2026.

**Outcome** `comparable-history` ranks candidates equally unless the learning
store returned a preferred revision.

The slice covers:

- In `tools/routing/selector.mjs`, give the rank 0 to the preferred revision
  and 1 to every other candidate only when `history.preferredModelRevision`
  is a string. Otherwise give every candidate the same value.
- A regression test with two otherwise equal candidates, one with a
  `modelRevision` and one without, where the decisive reason is no longer
  `comparable-history`.
- Note the rule in [the selector reference](../../references/routing-selector.md).

**Verify** The new test fails on `main` and passes with the fix. Existing
selector and assignment suites pass.

### Slice 2: Codex capacity and cost for the selector

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 16, 2026.

**Outcome** A coordinator turns a Codex rate-limit reading into selector
capacity and cost evidence, and a Codex route whose included allowance is
exhausted is held as metered (Decision 2).

**Changes for members** When Codex's included allowance runs out, Build,
Review and the other routed skills stop choosing Codex. They choose another
eligible route or report the hold, instead of spending credits.

The slice covers:

- A routing helper that reuses `tools/dashboard/codex-capacity.mjs` to
  produce `pools` and `observations` in the
  [capacity input](../../references/routing-capacity.md) form, with the
  same pool IDs the dashboard uses.
- One extra field the routing evidence keeps from the same App Server
  response: whether credits can be spent, as a boolean. The balance and
  other credit data stay out, as the dashboard collection already requires.
- A cost rule for each reading:
  - Remaining allowance in every applicable window: `{ kind: 'included' }`.
  - An exhausted window and spendable credits: `{ kind: 'metered' }`.
  - An exhausted window and no spendable credits: `{ kind: 'included' }`
    with the exhausted observation, so the selector reports
    `capacity-shortfall` and the reset time.
  - No reading, or a credit field that cannot be read: cost unknown.
- A shared section in [routed assignments](../../references/routed-assignments.md)
  that says when to collect the reading (once per routing run, fresh within
  `maxAgeMs`), using the existing App Server collection in the
  [dashboard guide](../work-dashboard.md#collect-codex-subscription-capacity).
- The Codex provider file links that section for capacity and cost.

**Verify** Unit tests with sanitized fixtures cover each case of the cost
rule and show that no balance reaches the output. Selector tests show an
exhausted Codex route with credits held as `metered-cost-not-authorized`,
and one without credits held as `capacity-shortfall` with its reset time,
while an included route is assigned.

### Slice 3: Claude and Antigravity capacity evidence

- **Status:** proposed

**Outcome** Claude Code and Antigravity routes carry the best capacity and
cost evidence each harness supports, and unknown when none exists.

The slice covers:

- Find a supported, non-interactive source of remaining allowance and reset
  time for each harness, from vendor documentation and observed behavior.
  Use a source only if its output is documented. Otherwise record that none
  exists.
- For a harness without one, define a dated `user` observation the member can
  supply, with the expiry the capacity calculator already applies, and the
  one question a coordinator asks when an assignment is held on unknown
  capacity.
- Antigravity cost is `included` only with evidence that credit overages are
  off for the route. Otherwise it is unknown, as the
  [Antigravity guide](../../references/providers/antigravity.md) already requires.
- Update both provider files and PRIVACY.md for any new local read.

**Verify** Provider files name each source or its absence with the evidence
used. Tests convert each supported or user-supplied reading into capacity
input and keep stale or missing readings unknown.

### Slice 4: Curated profiles for every provider

- **Status:** proposed

**Outcome** Upshot ships the `profile` values the selector ranks by, for
each provider's role and tier, including Gemini. Antigravity is a provider
file that model routing names alongside the other two.

**Changes for members** Gemini can take routine unbounded work when it is the
best eligible route, instead of only bounded tasks.

The slice covers:

- One machine-readable profile table under `tools/routing/`, keyed by model
  provider, model family and role tier, with `quality` and `default`, and a
  helper that attaches the profile to a candidate by its live model ID.
  The selector does not read it directly. Unknown models stay unprofiled.
- One scale across providers. Within a provider, values preserve the order
  that the Claude Code and Codex role tables express. Across providers, a
  model gets the same value as another provider's model for the same tier
  unless evidence ranks them. No such evidence exists today, so equal
  values are proposed. Remaining ties go to capacity pressure, stored
  preferences (Slice 5) and, once enough outcomes exist, comparable history
  (Slice 7). The profile reference states this rule.
- An Antigravity role mapping. Proposed: Gemini 4 Hydrogen for narrow and
  routine work, because a real bounded worker run verified it. Gemini 4 Neon
  stays unprofiled here. Slice 9 profiles it after a trial (Decision 2).
- [Model routing](../../references/model-routing.md) lists the Antigravity
  provider file, and the profile reference explains that a profile ranks
  eligible routes and never establishes a capability.

**Verify** Tests check that every provider-file role entry has a profile,
that the helper leaves an unlisted model unprofiled, and that a routine
unbounded task with Hydrogen and Codex Terra, both included, is assigned
instead of held. With equal profiles and a capacity reading on one route,
the decisive reason is `capacity-pressure`, not `stable-route-order`.

### Slice 5: Stored routing preferences

- **Status:** proposed

**Outcome** Members record routing preferences once, and coordinators load
them into the selector's `personal` and `project` scopes.

**Changes for members** Members can state a strategy, a preferred provider
order and a metered-usage limit that every routed skill follows.

The slice covers:

- A personal file under the user's home, outside any repository, and an
  optional project file in the repository for team-wide constraints, each
  with a version and the selector's existing `pin`, `allow`, `prefer` and
  `strategy` fields, plus `limits.allowMetered` and `limits.maxCost`.
  A loader validates both and rejects unknown fields.
- A reference section that maps common instruction prose to those fields.
  For example, "prefer included subscription usage" maps to
  `allowMetered: false`, and "use the allowance that resets soonest" maps to
  `utilize`. It also states that `utilize` and `conserve` change nothing
  without capacity evidence and allowed metered usage, respectively.
- Precedence when the session's instructions conflict with a stored file.
  The selector applies every scope's pins and allowlists together, so a
  task pin cannot simply win. Before calling it, the loader drops a stored
  `pin` or `allow` field that the session's instructions replace, for that
  session only. Soft `prefer` and `strategy` already rank task first.
- Limits merge to the most restrictive value: `allowMetered` is true only
  when no scope sets it false, and the lowest `maxCost` in a matching
  currency applies. The session can loosen a stored limit only in the
  member's own words.
- PRIVACY.md describes the personal file.

**Verify** Loader tests cover valid files, unknown fields, an expired
override, a stored personal pin that a session pin replaces without
`conflicting-pins`, a project pin that conflicts with a personal pin and is
still reported, and limits merged from two scopes.

### Slice 6: Route ordinary delegation through the selector

- **Status:** proposed
- **Depends on:** Slice 4, Slice 5

**Outcome** TDD, Tasks, Parallel, Debug and Deliver choose each worker with
the selector across every reachable provider, as Build and Review do.

**Changes for members** Routine implementation can run on Codex or Gemini
from a Claude session, and on Claude or Gemini from Codex, when that route is
eligible and ranks first.

The slice covers:

- One procedure in [model routing](../../references/model-routing.md) for a
  single assignment, which the five skills link: discover candidates, attach
  profiles, load stored preferences and any capacity evidence, call
  `routeAssignments` for a new assignment, and dispatch the returned route.
- A follow-up to a task's existing worker does not go through
  `routeAssignments`, which holds any request with `task.active`. It calls
  `selectAssignment` with `task.active`, as
  [routed assignments](../../references/routed-assignments.md#track-the-attempt)
  already describes. A route that cannot confirm `continue` is held for
  continuation, not replaced.
- When the selector cannot run, for example because no catalog is
  available, the coordinator falls back to the current harness's role table
  and records why.
- Update the behavior scenarios for the changed skill decisions, and
  PRIVACY.md for what these five skills now reach: other providers' routes,
  stored preferences and capacity readings.

This slice depends on Slice 4 because without curated profiles every
cross-provider candidate is unprofiled, and unbounded routine work could not
leave the current provider. It depends on Slice 5 because the procedure
loads stored preferences. Capacity and cost evidence is optional input, so
its tests use fixtures in the capacity input form and do not wait for
Slices 2 and 3.

**Verify** Scenario tests with fixture evidence show a routine TDD task from
a Claude session selecting an included Gemini route when Codex is metered,
a follow-up continuing on the same child, and a fallback to the role table
when no catalog is reachable.

### Slice 7: Feed the learning store

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** Members who opt in get a local outcome record for each routed
assignment, and the selector compares revisions once enough comparable
outcomes exist.

**Changes for members** Coordinators ask once whether to keep local routing
outcomes, and members can inspect, correct or reset them.

The slice covers:

- One `modelRevision` derivation used both at discovery and when recording:
  the model provider and the catalog model ID that was dispatched. The
  executed model the host reports is kept with the attempt. If it differs
  from the dispatched model by more than a documented effort suffix, such as
  `-low`, the outcome is not recorded.
- Record one outcome per task, once, when the task settles: accepted or
  rejected after the coordinator's review, or cancelled for good. Attempts
  and rework count every attempt in the run record. A failed attempt that is
  retried is not an outcome.
- Persist an explicit opt-out, so that a member who declines is not asked
  again. The store records the choice without outcomes. This changes
  `tools/routing/learning.mjs`, which today creates no file when learning is
  turned off.
- A command for opting in, opting out and inspecting, through
  `tools/upshot.mjs`, and the one question a coordinator asks when the
  setting has never been chosen.

This slice depends on Slice 1 because supplying revisions without that fix
would penalize the candidates that have them.

**Verify** Tests show no outcome is stored before opt-in, a persisted
opt-out that `inspect` distinguishes from never chosen, one record per task
when a failed attempt is retried and then accepted, a skipped record when
the executed model differs, and a comparison that prefers a revision once
both have ten or more outcomes with separate intervals.

### Slice 8: Verify Antigravity continuation, cancellation and Neon

- **Status:** proposed

**Outcome** The Antigravity guide records whether a T3 Code Antigravity child
accepts a follow-up on the same child and can be cancelled, and whether
Gemini 4 Neon completes a bounded worker run, with execution evidence.

The slice covers:

- In a disposable repository with synthetic inputs, run one bounded Gemini
  worker for a failing regression, then send a narrowed follow-up to the same
  child, and cancel a second run partway through. Use included quota with
  credit overages off (Decision 2).
- Run the same bounded regression-and-fix trial on Gemini 4 Neon.
- Record the executed model, child and run IDs, and the fixture's diff and
  status after each step, in the guide's trial evidence.
- Set the `continue` capability for this route in the guide only if the
  follow-up worked.

**Verify** The guide's trial evidence shows the follow-up's distinct run on
the same child, or the host's rejection, the cancelled run's final state and
diff, and Neon's executed model with its failing and passing test output.

### Slice 9: Profile Gemini 4 Neon

- **Status:** proposed
- **Depends on:** Slice 4, Slice 8

**Outcome** Gemini 4 Neon has a curated profile when Slice 8's trial
verified it, so Antigravity can take routine and difficult unbounded work
on the model Decision 2 lets Upshot choose.

The slice covers:

- Add Neon to the profile table for routine and difficult work, on the same
  cross-provider scale as Slice 4. Neon gets a higher value than Hydrogen
  only where the trial's evidence supports it.
- If Slice 8's trial did not complete, record that and leave Neon
  unprofiled.

This slice depends on Slice 4 for the profile table and on Slice 8 for the
trial evidence.

**Verify** Tests show a difficult unbounded task assigned to Neon instead of
held with `unprofiled-unbounded-work`, and the profile reference cites the
trial.

## Considered and set aside

- **Reading Codex session logs for capacity.** They carry the same rate-limit
  fields, but their format is undocumented. The App Server request is the
  supported source, and the dashboard already uses it.
- **Letting the selector read profiles and preferences itself.** The selector
  stays a pure function of its inputs, so tests and the dashboard can supply
  fixed evidence.
- **One fixed provider order instead of profiles.** It cannot express that a
  provider is better at one tier than another, and it ignores capacity.

## Risks

- **Vendor readings change shape.** Readers validate fields and treat
  anything unexpected as unknown, which holds metered routes rather than
  spending.
- **Profiles go stale as models change.** The helper matches families and
  leaves unknown models unprofiled, so a new model takes bounded work until
  its profile is added.
- **More routes mean more briefing cost.** The role table remains the
  fallback, and a member can pin a provider in stored preferences.
