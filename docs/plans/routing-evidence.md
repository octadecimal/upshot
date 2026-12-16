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

Update [PRIVACY.md](../../PRIVACY.md) and its date with each slice that adds a
reader of local files, a helper or a stored setting. Register new helpers in
`tests/out_of_box.py` and record changed skill decisions in
[behavior scenarios](../../tests/scenarios.md). Follow the
[validation checklist](../contributing.md#validate). Account identifiers,
balances and personal preferences never enter a repository or a portable
handoff. Shipped files name no project that uses Upshot.

**Starting together.** Slices 1, 2, 3, 4, 5 and 8 can start at once. Slice 6
starts after Slice 4. Slice 7 starts after Slice 1.

## Slices

### Slice 1: Neutral comparable history

- **Status:** proposed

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

- **Status:** proposed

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
- A cost rule: a reading with an exhausted applicable window and credits
  available makes the route `{ kind: 'metered' }`. A reading with remaining
  allowance makes it `included`. No reading leaves the cost unknown.
- A shared section in [routed assignments](../../references/routed-assignments.md)
  that says when to collect the reading (once per routing run, fresh within
  `maxAgeMs`), using the existing App Server collection in the
  [dashboard guide](../work-dashboard.md#collect-codex-subscription-capacity).
- The Codex provider file links that section for capacity and cost.

**Verify** Unit tests with sanitized fixtures cover an available window, an
exhausted window with credits, an exhausted window without credits, and no
reading. A selector test shows an exhausted Codex route held as
`metered-cost-not-authorized` while an included route is assigned.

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
- Values derived from the existing role tables in the Claude Code and Codex
  provider files, so the order those tables express is preserved.
- An Antigravity role mapping. Proposed: Gemini 4 Hydrogen for narrow and
  routine work, because a real bounded worker run verified it. Gemini 4 Neon
  for routine and difficult work only after a bounded trial records its
  executed model and test output (Decision 2).
- [Model routing](../../references/model-routing.md) lists the Antigravity
  provider file, and the profile reference explains that a profile ranks
  eligible routes and never establishes a capability.

**Verify** Tests check that every provider-file role entry has a profile,
that the helper leaves an unlisted model unprofiled, and that a routine
unbounded task with Hydrogen and a Codex route both included ranks by
profile, not by route ID.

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
- Instructions in the session that conflict with a stored file win for that
  session, as task-scope preferences.
- PRIVACY.md describes the personal file.

**Verify** Loader tests cover valid files, unknown fields, an expired
override and a project pin that conflicts with a personal pin, which the
selector already reports as `conflicting-pins`.

### Slice 6: Route ordinary delegation through the selector

- **Status:** proposed
- **Depends on:** Slice 4

**Outcome** TDD, Tasks, Parallel, Debug and Deliver choose each worker with
the selector across every reachable provider, as Build and Review do.

**Changes for members** Routine implementation can run on Codex or Gemini
from a Claude session, and on Claude or Gemini from Codex, when that route is
eligible and ranks first.

The slice covers:

- One procedure in [model routing](../../references/model-routing.md) for a
  single assignment, which the five skills link: discover candidates, attach
  profiles, load preferences and any capacity evidence, call `routeAssignments`,
  and dispatch the returned route.
- When the selector cannot run, for example because no catalog is
  available, the coordinator falls back to the current harness's role table
  and records why.
- The task's existing worker keeps its red/green cycle through `task.active`.
  A route that cannot confirm `continue` is held for continuation, not
  replaced.
- Update the behavior scenarios for the changed skill decisions.

This slice depends on Slice 4 because without curated profiles every
cross-provider candidate is unprofiled, and unbounded routine work could not
leave the current provider.

**Verify** Scenario tests show a routine TDD task from a Claude session
selecting an included Gemini route when Codex is metered, and a fallback to
the role table when no catalog is reachable.

### Slice 7: Feed the learning store

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** Members who opt in get a local outcome record for each routed
assignment, and the selector compares revisions once enough comparable
outcomes exist.

**Changes for members** Coordinators ask once whether to keep local routing
outcomes, and members can inspect, correct or reset them.

The slice covers:

- A `modelRevision` derived from the host-reported executed model and its
  provider, for example the provider and exact executed model ID. Leave it
  unknown when the host does not report one.
- Record one terminal outcome per task when the coordinator reconciles a
  completed, failed or cancelled assignment, with attempts and rework from
  the run record.
- A command for opting in, opting out and inspecting, through
  `tools/upshot.mjs`, and the one question a coordinator asks when the
  setting has never been chosen.

This slice depends on Slice 1 because supplying revisions without that fix
would penalize the candidates that have them.

**Verify** Tests show no file is created before opt-in, one record per task
after opt-in, a duplicate ignored, and a comparison that prefers a revision
once both have ten or more outcomes with separate intervals.

### Slice 8: Verify Antigravity continuation and cancellation

- **Status:** proposed

**Outcome** The Antigravity guide records whether a T3 Code Antigravity child
accepts a follow-up on the same child and can be cancelled, with execution
evidence.

The slice covers:

- In a disposable repository with synthetic inputs, run one bounded Gemini
  worker for a failing regression, then send a narrowed follow-up to the same
  child, and cancel a second run partway through. Use included quota with
  credit overages off (Decision 2).
- Record the executed model, child and run IDs, and the fixture's diff and
  status after each step, in the guide's trial evidence.
- Set the `continue` capability for this route in the guide only if the
  follow-up worked.

**Verify** The guide's trial evidence shows the follow-up's distinct run on
the same child, or the host's rejection, and the cancelled run's final state
and diff.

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
