# Routing evidence

**Status:** complete
**Area:** Routing
**Follows:** [Upshot 3.0](upshot-routing.md)

Proposed on Dec 16, 2026, after an audit of 3.0 cross-provider selection in a
live T3 Code session. Slices 1 to 9 merged on Dec 16, 2026. Slices 10 and
11, follow-ups that Slice 6 reported, merged after the user's testing.
Slice 12 was superseded by [host-aware-routing/5](host-aware-routing.md#slice-5-default-demand-rates-by-host-and-model).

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
4. Collect a provider's capacity and cost reading once per routing run, and
   again once it is `maxAgeMs` old. The provider file defines the reading,
   and the shared
   [capacity and cost evidence](../../references/routed-assignments.md#capacity-and-cost-evidence)
   section stays provider-neutral. This applies to Slice 3 as well (promoted
   from Slice 2, #135).
5. Routed skills load stored preferences through `loadRoutingPreferences`
   and never pass a stored file's pins or limits to the selector directly
   (promoted from Slice 5, #139).
6. A session pin drops the personal allowlist for that session. A project
   allowlist still applies, and a pin outside it is held and reported
   (user, Dec 16, 2026; promoted from Slice 5, #139).
7. A follow-up's `selectAssignment` capacity input leaves out the attempt's
   own reservation, which already covers its follow-ups. This applies to
   Build follow-ups as well (promoted from Slice 6, #144).
8. Routing never spends metered credits on its own. When an included window
   is exhausted, it asks the member first, and only an explicit approval in
   the session, for that specific spend, makes a metered route usable.
   `allowMetered: false` stays the default (user, Dec 16, 2026).
9. Decision 8's question covers only an included window that is used up.
   A route that is metered for another reason, such as an API key, follows
   `allowMetered` without asking (user, Dec 17, 2026, at Slice 10's testing,
   #149).
10. A launch without a demand estimate, beside a hold with `amount: null` or
    an attempt without an identified pool, counts only against the run's
    slot budget. A launch with a demand estimate still needs a verified fit,
    and a known exhausted window still holds every later launch (promoted
    from Slice 11, #150).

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

- **Status:** merged in #134
- **Merge:** after testing

`comparable-history` ranks candidates equally unless the learning store
returned a preferred revision. A candidate without a `modelRevision` no longer
outranks one that has a revision when history is absent. The
[selector reference](../../references/routing-selector.md) states the rule.

Rules:

- Give rank 0 to the preferred revision and 1 to every other candidate only
  when `history.preferredModelRevision` is a string. Otherwise every candidate
  ranks the same on `comparable-history`.

### Slice 2: Codex capacity and cost for the selector

- **Status:** merged in #135
- **Merge:** after testing

`codexRoutingEvidence` in `tools/routing/codex-evidence.mjs` turns the
dashboard's sanitized Codex App Server reading, plus one `creditsSpendable`
boolean for each bucket, into selector capacity input and a cost for each
pool. A Codex route whose included allowance is exhausted is held as metered
when credits can be spent, and as a capacity shortfall with its reset time
when they cannot.

Rules:

- Collect a provider's reading once per routing run, again once it is
  `maxAgeMs` old, as
  [capacity and cost evidence](../../references/routed-assignments.md#capacity-and-cost-evidence)
  describes. The provider file defines the reading, and the shared reference
  stays provider-neutral.
- Codex evidence reuses `tools/dashboard/codex-capacity.mjs` and its pool IDs.
  The balance and other credit data never enter the file or the output, only
  `creditsSpendable`.
- A missing, stale or partial reading, or an exhausted window without
  `creditsSpendable`, leaves the cost unknown. The selector then holds the
  route instead of spending.

### Slice 3: Claude and Antigravity capacity evidence

- **Status:** merged in #141
- **Merge:** after testing

`claudeRoutingEvidence` in `tools/routing/claude-evidence.mjs` and
`antigravityRoutingEvidence` in `tools/routing/antigravity-evidence.mjs` turn
a dated reading into selector capacity input and cost. Claude Code documents
one reading, the status line's `rate_limits`, which only a status line command
receives. A coordinator uses it when the member's instructions name a file
their status line saves. Antigravity's `agy usage --json` has no documented
fields, so its capacity comes only from the member. Its overage evidence is
the `useG1Credits` key of the CLI's `settings.json`. Each provider file
defines the one question a coordinator asks when a hold depends on a missing
reading.

Rules:

- Use a provider's quota output only when its fields are documented.
  Otherwise the reading is a dated `user` report from the member, which lapses
  after `maxAgeMs` or at its reset.
- Upshot installs and changes no status line or provider setting. It reads
  only a file the member names and the single `useG1Credits` key.
- Antigravity cost is `included` only when overages are verified off. Claude
  and Codex share one cost rule, `allowanceCost`: an exhausted window without
  a spendable-credit boolean leaves the cost unknown.

### Slice 4: Curated profiles for every provider

- **Status:** merged in #138
- **Merge:** after testing

`tools/routing/profiles.mjs` holds the curated profile table and
`attachProfile`, which attaches a candidate's `profile` by its live model ID
and role-mapping key. The
[curated profiles](../../references/routing-profiles.md) reference states the
scale. The Antigravity guide has a role mapping that profiles Gemini 4
Hydrogen for narrow and routine work, and
[model routing](../../references/model-routing.md) lists that guide. An
unbounded routine task can go to Gemini when it ranks first.

Rules:

- Every family a provider file's role mapping names for a key has one row
  for that key, and the table has no other rows. A test reads the three
  provider files to check both directions.
- `quality` is 2 for a role-mapping entry and 1 for a named fallback. The
  first of two alternatives is the `default`. Values are equal across
  providers for the same key until evidence ranks them, and the provider
  file cites that evidence.
- A model ID matches only as the provider prefix, version numbers and one
  known family, or as a bare alias where the provider allows one. Anything
  else stays unprofiled, and the helper drops a profile the caller supplied.
- A profile ranks eligible routes and never establishes a capability.

### Slice 5: Stored routing preferences

- **Status:** merged in #139
- **Merge:** on green

`loadRoutingPreferences` in `tools/routing/preferences.mjs` reads
`~/.upshot-routing/preferences.json` and an optional committed
`.upshot-routing.json`, validates them, and merges them with the session's
instructions into the selector's `preferences` and `limits`, with notes on
what it dropped or loosened.
[Stored routing preferences](../../references/routing-preferences.md) maps
instruction prose to the fields and states the precedence.

Rules:

- Routed skills load stored preferences through `loadRoutingPreferences`
  and never pass a stored file's pins or limits to the selector directly.
- A session `pin` or `allow` replaces that field in both stored files for
  the session only. A session pin also drops the personal allowlist for
  that session, while a project allowlist still applies (user, Dec 16,
  2026). Stored pins never replace each other, so a project pin that
  conflicts with a personal pin holds as `conflicting-pins`.
- Limits merge to the most restrictive value. A session loosens a stored
  limit only through `loosenLimits`, set from the member's own words.
- The project file accepts only `modelProvider`, `modelId`, `modelRevision`
  and `harness` filters. Neither file accepts `routeId` or an unknown field.

### Slice 6: Route ordinary delegation through the selector

- **Status:** merged in #144
- **Depends on:** Slice 4, Slice 5
- **Merge:** on green

TDD, Tasks, Parallel, Debug and Deliver choose each worker with
[route one assignment](../../references/model-routing.md#route-one-assignment):
discover routes across providers, attach curated profiles, load stored
preferences and capacity readings, and dispatch only the route that
`routeAssignments` reserves. A follow-up stays with the task's worker
through `selectAssignment` with `task.active`. Without a catalog, the
harness's role table chooses. `tests/routing-delegation.test.mjs` replays a
routine task that goes to an included Gemini route while Codex is metered,
and a follow-up that continues on the same child.

Rules:

- A new assignment goes through `routeAssignments` with one request; Parallel
  sends its independent tasks as requests in one call. Ordinary delegation
  publishes no dashboard observations.
- A follow-up calls `selectAssignment` with `task.active` and the run's
  capacity without the attempt's own reservation, which already covers its
  follow-ups. Any result but `continued` holds the task for continuation, and
  no other route replaces the worker outside ownership recovery.
- A hold is never a reason to fall back. The role table chooses only when no
  host catalog lists routes beyond native dispatch, or when the helpers
  cannot run, and the routing reason records why.
- Ask a provider file's capacity question only when a route is held for that
  provider's missing reading.

### Slice 7: Feed the learning store

- **Status:** merged in #140
- **Depends on:** Slice 1
- **Merge:** on green

`modelRevision` in `tools/routing/learning.mjs` derives a route's revision
from its model provider and dispatched catalog model ID, for discovery and
recording alike. The store's `settle` records one outcome per task from the
run's assignment ledger, and skips it when the host reported another model
or none. An opt-out is saved, and `node tools/upshot.mjs learning` turns
learning on or off, inspects it, forgets a project or resets it. The
[routing learning](../../references/routing-learning.md) reference holds the
one question and when to record, and Build asks that question at the pick.

Rules:

- A revision is `<model provider>:<dispatched model ID>`. An executed model
  that differs by more than one trailing effort suffix, or is not reported,
  records nothing.
- Record once, when a task settles: accepted or rejected after review, or
  cancelled for good. Every attempt in the ledger counts; a retried failure
  is not an outcome.
- Ask the learning question only while the setting is `not-chosen`, with the
  run's first question, and save either answer.

### Slice 8: Verify Antigravity continuation, cancellation and Neon

- **Status:** merged in #142
- **Merge:** on green

The [Antigravity guide](../../references/providers/antigravity.md#follow-up-cancellation-and-neon-trials)
records live trials on the T3 personal OAuth route with credit overages off.
A follow-up sent to a completed child started a distinct run on the same
child and worked, so this route sets `continue`. A cancelled run ended
`interrupted` with a partial diff in its fixture. Gemini 4 Neon completed a
bounded regression-and-fix run and stays unprofiled until Slice 9.

Rules:

- A route's `continue` capability is true only after a follow-up ran as a
  distinct run on the same child.
- A cancelled run's fixture is inspected before reuse, because it can hold a
  partial diff.
- A model's profile cites a trial that reports the executed model with its
  failing and passing output.

### Slice 9: Profile Gemini 4 Neon

- **Status:** merged in #143
- **Depends on:** Slice 4, Slice 8
- **Merge:** on green

The [profile reference](../../references/routing-profiles.md) and the
[Antigravity role mapping](../../references/providers/antigravity.md#role-mapping)
now name Gemini 4 Neon for `worker.routine` and `worker.difficult`, citing
Slice 8's bounded `gemini-4-neon-low` trial. Neon's value equals Hydrogen's
for routine, because one low-thought trial does not rank them, and Hydrogen
stays the routine default. A difficult unbounded task goes to Neon instead of
being held with `unprofiled-unbounded-work`.

Rules:

- A model's profile row, its role-mapping entry and a cited trial change in
  the same pull request.
- A model without evidence that ranks it above another has an equal value.

### Slice 10: Ask before spending credits when an included window is exhausted

- **Status:** merged in #149
- **Depends on:** None
- **Merge:** after testing

`allowanceCost` marks an exhausted Codex or Claude window with spendable
credits as `{ kind: 'metered', includedExhausted: true }`. The selector holds
that route as `credits-need-approval`, with the window's reset, before any
capacity check and whatever `allowMetered` says. Only
`task.creditApproval: { routeId }` makes it usable, and then none of its
windows hold it on capacity, because credits pay once any limit is reached.
[Ask before spending credits](../../references/routed-assignments.md#ask-before-spending-credits)
holds the one question and keeps the approval in the session.

Rules:

- Ask about credits only when the task has no other route, after any
  capacity question another route's hold depends on, and once for each
  task and route in a session.
- An approval covers one task, including its follow-ups on the same child,
  in one session. It is never stored, written to a checkpoint or handoff, or
  turned into `allowMetered`.
- A metered cost without `includedExhausted` keeps the `allowMetered` rule.
- Never ask for an approval that cannot run: with it, the route's windows
  are paid by credits and do not hold it on capacity.

### Slice 11: Parallel launches without demand estimates

- **Status:** merged in #150
- **Depends on:** None
- **Merge:** after testing

A reservation without an amount, and an attempt without an identified pool,
take one of the run's slots. The selector holds a route without a demand
estimate as `capacity-unverified` only for a reservation that has an
amount, and `routeAssignments` no longer holds every launch behind an
attempt with no pool. A route with an estimate still needs verified fit, so
it holds beside a reservation without an amount. Parallel and Build start
up to `maxConcurrent` workers on a route without demand estimates. OD7 in
`tests/routing-delegation.test.mjs` reserves two estimate-less requests
within a slot budget of 2, and a window at `remaining: 0` still holds as
`capacity-shortfall`.

Rules:

- A launch without a demand estimate beside a hold with `amount: null`, or
  beside an attempt without an identified pool, counts only against the
  run's slot budget, `maxConcurrent`.
- A launch with a demand estimate needs verified fit, so a hold with
  `amount: null` in its window holds it as `capacity-unverified`. A window
  known to be exhausted, by `remaining: 0` or a live rejection, holds every
  later launch.
- A follow-up still leaves out its own reservation (Decision 7). A sized own
  reservation would hold it as `capacity-unverified`.

### Slice 12: Default demand rates for routed work

- **Status:** superseded by [host-aware-routing/5](host-aware-routing.md#slice-5-default-demand-rates-by-host-and-model)
- **Depends on:** None

**Outcome** Routing starts from a dated default demand rate for each model,
so a task gets a demand range instead of `unknown`. Real readings and
learned outcomes replace a default once they exist.

The slice covers:

- Ship a dated table in the plugin, like the curated profiles of Slice 4,
  that gives each model's share of its weekly allowance per active hour.
  The user chose to ship it in Upshot on Dec 17, 2026. Its first values come
  from a usage chart the user shared that day as a rough reference: the
  share of a weekly allowance used by 40 active coding hours, with one model
  used exclusively.

  | Model | % of weekly allowance per active hour |
  | --- | --- |
  | gemini-4-hydrogen | 0.70 |
  | gpt-6.2-sol | 0.84 |
  | claude-opus-5-5 | 0.86 |
  | gemini-4-neon | 1.12 |
  | gpt-6.3-astra | 1.34 |
  | claude-fable-5-2 | 6.17 |

- Turn a rate into an estimate range by multiplying it by a typical
  duration for the task's tier (narrow, routine, difficult), with a margin.
  The table and the durations apply to weekly windows only. The chart
  excludes five-hour caps, so a five-hour window stays unknown without a
  reading.
- A measured reading, and later a learned outcome for the same model,
  takes precedence over a default. A model the table does not list keeps
  an unknown estimate.
- The table holds no account data and no member's own usage.

**Verify** Tests show a routine task on a listed model getting an estimate
range from the table, a reading or learned outcome replacing it, an
unlisted model staying unknown, and a five-hour window staying unknown.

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
