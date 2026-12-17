# Host-aware routing

**Status:** proposed

Proposed on Dec 16, 2026. Nothing is authorized yet.

[Planning index](../plans.md)

**Goal** Routing distinguishes which host serves a model, accounts for each
host's actual quota pools and burn rates, blocks undocumented cross-hosted pairs
by default, and lets members reserve fallback routes for independent
cross-provider reviews when primary routes are exhausted.

## Why

Antigravity's live catalog also lists Anthropic's `claude-opus-5-5` (and
`claude-sonnet-5-5`). An inspection of the current routing code shows three
live gaps:

- **Profiles ignore the host.** `profileFor` and `modelFamily` in
  `tools/routing/profiles.mjs` look only at `modelId`. Through Antigravity,
  `claude-opus-5-5` therefore receives Anthropic's `opus` rows: `planner`
  (quality `1`) and `worker.difficult` (quality `2`, default).
  [Antigravity worker dispatch](../../references/providers/antigravity.md) maps
  only `Hydrogen` and `Neon`.
- **Quota pools and demand rates conflate hosts.** With credit overages off,
  Antigravity routes get `cost: { kind: 'included' }`, while
  `references/providers/antigravity.md` documents only the `gemini` quota
  group. Observed `/usage` output on Dec 16, 2026 shows Antigravity splits
  quotas into `Gemini Models` and `Claude and GPT models` (each with 5-hour
  and weekly limits), and members observe faster quota drain on Antigravity
  Opus than on native Claude. Once native Claude hits `capacity-shortfall`, an
  Antigravity Opus route currently has unknown capacity and can automatically
  win difficult or planner work. Likewise, the superseded
  [routing-evidence/12](routing-evidence.md#slice-12-default-demand-rates-for-routed-work)
  table keyed weekly burn rates by `model` alone (`claude-opus-5-5` at
  `0.86%`/hr), which does not hold across different hosts' quota pools.
- **Preferences have no fallback-only scope.**
  `tools/routing/preferences.mjs` and `tools/routing/selector.mjs` only express
  unconditional `pin`, `allow`, `prefer`, `strategy`, `limits`, and
  time-bounded `override`. Members who often hit 0% across primary providers
  have no way to block an expensive hosted model for general work while still
  allowing it as a last-resort fallback for independent cross-provider reviews.

## Decisions

1. **Host-undocumented default block ships in Upshot.** A route on a known
   `host` whose model is outside that host's native provider and documented
   families is held as `host-model-undocumented` for every member unless a
   host- or route-specific `pin` or a covering `fallback` entry admits it
   (user, Dec 16, 2026).
2. **Model-provider independence stays intact.** Antigravity-hosted Claude
   models remain `anthropic` for `same-model-provider` checks and never review
   work authored by an Anthropic model (user, Dec 16, 2026).
3. **Fallback triggers on verified exhaustion only.** A `fallback` entry
   becomes eligible only when every route-eligible primary candidate is held as
   `capacity-shortfall` or `credits-need-approval`, at least one primary was
   held that way, and none is held for an unverified capacity or cost reading
   (user, Dec 16, 2026).
4. **Included fallback precedes credit prompts.** An eligible included
   `fallback` route is selected before asking the member to approve spending
   credits on an exhausted primary route; the credit question fires only when
   the fallback is also unavailable or exhausted (user, Dec 16, 2026).
5. **Keep preferences schema at `version: 1`.** Add `fallback` without bumping
   the version number and document updating Upshot installations before
   recording `fallback` in a personal preferences file (user, Dec 16, 2026).
6. **Antigravity has two separate quota groups.** Antigravity tracks
   `Gemini Models` (`gemini`) and `Claude and GPT models` (`claude_gpt`) in
   separate pools, each with 5-hour and weekly limits (user screenshot,
   Dec 16, 2026).
7. **Ship the default weekly demand-rate table keyed by host and model.** Carry
   forward the member choice to ship the table in Upshot (`user, Dec 17, 2026`
   in `routing-evidence/12`), seeded from the ChatGPT-estimated reference
   chart attributed to each model's own host (`antigravity`, `codex`,
   `claude-code`), and leave `antigravity`-hosted Claude unseeded until a
   measured or dated rate exists (confirmed Dec 16, 2026).

## Boundaries

- Any slice that adds a file under `tools/` registers it in `HELPERS` in
  `tests/out_of_box.py`, imports only `node:` built-ins, and makes no network
  requests.
- Any slice that changes a helper's stored schema, profile lookup, or capacity
  question updates `PRIVACY.md` and its "Last changed" date in the same pull
  request.
- Any slice that changes a routing decision updates `tests/scenarios.md`
  alongside its package tests.
- `tools/routing/selector.mjs` remains a pure function of its inputs and reads
  no preference, profile, or provider files itself.

## Slices

Slices 1 and 2 have no prerequisites and can start together. Slice 3 waits on
Slice 1 so `host` is a shared filter field in both personal and project
preferences. Slice 4 integrates Slices 1 and 3. Slice 5 waits on Slice 1's
`host` candidate field.

### Slice 1: Host-aware curated profiles

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 16, 2026.

**Outcome** `attachProfile` and `profileFor` assign a curated profile only
when the candidate's `host` provider file documents that model's family, and
preference filters accept `host`. Antigravity-hosted Claude routes become
unprofiled.

**Changes for members** Claude models reached through Antigravity no longer
take unbounded planner or difficult work automatically, and project or
personal routing rules can filter on `host`.

The slice covers:

- Add an optional `host` field (`claude-code`, `codex`, or `antigravity`) to
  candidates, and add `host` to `ROUTE_FIELDS` in `tools/routing/selector.mjs`
  and `SHARED_FIELDS` in `tools/routing/preferences.mjs` while keeping opaque
  `harness` and `providerInstance` fields unchanged.
- Add a `host` column to `PROFILES` and update `profileFor(modelId, key, host)`
  and `attachProfile(candidate, key)` in `tools/routing/profiles.mjs`; an
  absent or unknown host leaves the candidate unprofiled.
- Document how each provider file (`claude-code.md`, `codex.md`,
  `antigravity.md`) identifies its `host` from live discovery, and update steps
  2 and 3 of `references/model-routing.md`, `references/routing-profiles.md`,
  `references/routing-preferences.md`, `tests/scenarios.md`, and `PRIVACY.md`
  (with its "Last changed" date, updating the profile description from model ID
  alone to host and model ID).

**Verify** `tests/routing-profiles.test.mjs` checks profile rows per host file in
both directions, confirms `claude-opus-5-5` gets the `opus` profile on
`claude-code` and `null` on `antigravity` or with no `host`, confirms Gemini on
`antigravity` keeps its profile, `tests/routing-preferences.test.mjs` checks
`host` in personal and project filters, and `tests/routing-delegation.test.mjs`
shows an exhausted native Claude route no longer routes an unbounded difficult
task to Antigravity Opus.

### Slice 2: Antigravity quota groups for Claude and GPT models

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 16, 2026.

**Outcome** Antigravity capacity collection and evidence distinguish the
`gemini` (`Gemini Models`) and `claude_gpt` (`Claude and GPT models`) quota
groups from `agy usage` or `/usage`, assigning each route the pool for its
model family while asking only for groups with held routes (Decision 6).

**Changes for members** When an Antigravity route is held for missing capacity
or cost, Upshot asks only for the quota group(s) whose routes depend on that
reading (`Gemini Models`, `Claude and GPT models`, or both) and tracks them in
separate pools.

The slice covers:

- Document the `claude_gpt` group alias alongside `gemini` in
  `references/providers/antigravity.md`, noting both carry 5-hour and weekly
  windows and that `claude_gpt` is shared across Antigravity's Claude and GPT
  models while staying separate from `gemini`.
- Export a pure helper (such as `antigravityGroupFor(modelId)`) in
  `tools/routing/antigravity-evidence.mjs` so routes map to `gemini` or
  `claude_gpt` without changing `antigravityRoutingEvidence`'s input contract.
- Extend the Antigravity capacity question in
  `references/providers/antigravity.md` so it asks for `Gemini Models` only
  when a `gemini`-group route is held as `capacity-unverified` or
  `cost-unverified`, asks for `Claude and GPT models` only when a
  `claude_gpt`-group route is held that way (never for routes already held as
  `host-model-undocumented` or `fallback-only`), and asks for both when both
  groups have such holds; update `PRIVACY.md` and its "Last changed" date.

**Verify** Tests show a reading with both `gemini` and `claude_gpt` groups
produces two distinct pools (`antigravity:<account>:gemini` and
`antigravity:<account>:claude_gpt`), an exhausted `claude_gpt` pool holds
Antigravity Opus as `capacity-shortfall` while leaving Gemini eligible, an
absent `claude_gpt` group leaves Antigravity Opus capacity unknown, and an
ordinary Gemini hold does not ask about `Claude and GPT models` when
Antigravity Opus is held as `fallback-only` or `host-model-undocumented`.

### Slice 3: Fallback-only routes

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** A `fallback` preference lets members designate routes that are
held as `fallback-only` for ordinary work and unlocked automatically only for
covered independent reviews after verified primary exhaustion (Decisions 2, 3,
4, and 5).

**Changes for members** A member can configure a route such as Antigravity Opus
to stay excluded from normal routing and automatically serve as a last-resort
cross-provider reviewer when primary providers are at 0%.

The slice covers:

- Parse, validate, and merge `fallback` (`[{ route, for }]`, with closed enum
  `for: ["independent-review"]`) across `personal`, `project` (restricted to
  `SHARED_FIELDS` including `host`), and `session` scopes in
  `tools/routing/preferences.mjs`, keeping `version: 1` (Decision 5).
  Merging combines entries across scopes in order (`task`, `project`,
  `personal`) without dropping stored entries; `override` rejects `fallback`.
- Match `for: ["independent-review"]` in `tools/routing/selector.mjs` when
  `task.taskClass === 'review'`, `task.independentOf?.length > 0`, and
  `task.requiredCapabilities` includes `'read-only'` (covering `planner`,
  `worker`, and `reviewer` review requests while excluding non-review tasks
  such as brainstorming).
- Run a two-pass eligibility check in `tools/routing/selector.mjs`: pass 1
  holds `fallback`-matched routes as `fallback-only` unless overridden by an
  active route continuation (`task.active?.routeId === candidate.routeId`) or
  an explicit host/route-specific `pin` (naming `host`, `providerInstance`,
  `harness`, `subscriptionId`, or `routeId`); pass 2 unlocks covered `fallback`
  routes only under verified primary exhaustion (Decision 3, or when
  `routeAssignments` supplies `replacementExhausted: true` after a qualifying
  quota/availability failure on the primary attempt so review replacement still
  unlocks when primaries were filtered out), exempts unlocked `fallback`
  entries (and explicit host/route pins) from `unprofiled-unbounded-work` so
  unbounded plan and consequential reviews can run, and enforces all other
  hard rules including `same-model-provider` (Decision 2).
- Update `unavailableReason` in `tools/routing/selector.mjs` to skip
  `pin-mismatch`, `same-model-provider`, `host-model-undocumented`, and
  `fallback-only` when reporting uniform primary capacity/credit holds, and
  to return `fallback-only` when every remaining route-eligible candidate was
  held as `fallback-only`.
- Update `references/routed-assignments.md#ask-before-spending-credits` so
  included fallback routes are used before prompting for spendable credits
  (Decision 4), and update `references/cross-provider-review.md` to announce a
  fallback reviewer once per run.
- Update `references/routing-preferences.md`, `references/routing-selector.md`,
  `tests/scenarios.md`, and `PRIVACY.md` (with its "Last changed" date).

**Verify** Tests cover `fallback` parsing, `override` rejection, multi-scope
merging, `host` filters in project scope, compatibility of existing v1
preference files, `fallback-only` holds on ordinary and non-review independent
tasks, active-child and host-pin precedence over `fallback-only`, unbounded
`independent-review` selection with `fallback-after-exhaustion` across
`planner`/`worker`/`reviewer` roles when primaries hit `capacity-shortfall` or
`credits-need-approval` (and via `routeAssignments` replacement when a primary
failed on quota), blocking when a primary is only `capacity-unverified`,
`same-model-provider` enforcement, included-fallback-before-credits ordering,
and `unavailableReason` reporting `capacity-shortfall` when `same-model-provider`
and `host-model-undocumented` routes coexist beside exhausted primaries and
exhausted fallbacks.

### Slice 4: Shipped default for undocumented hosted models

- **Status:** proposed
- **Depends on:** Slice 1, Slice 3

**Outcome** Cross-hosted routes whose model is outside their `host`'s native
provider and documented families are marked `hostModel: 'undocumented'` during
profile attachment and held by the selector as `host-model-undocumented` unless
admitted by an explicit host/route-specific `pin` or a covering `fallback`
entry (Decision 1).

**Changes for members** Models exposed through another provider's host (such
as Claude or GPT models on Antigravity) no longer run even bounded work by
default unless the member explicitly pins that host/route or enables it as a
`fallback`, while unlisted new models on their own native host still take
bounded work.

The slice covers:

- In `tools/routing/profiles.mjs`, record each host's native `modelProvider`
  alongside its curated rows; when `candidate.host` is a known host (`claude-code`,
  `codex`, or `antigravity`) and the candidate's model has no profile on that
  host AND its `modelProvider` differs from that host's native provider (or is
  unknown while matching another host's curated family), mark
  `hostModel: 'undocumented'`. Leave routes with no `host` and unprofiled
  models of the host's own native `modelProvider` unchanged so bounded lookup
  scenarios stay intact.
- Hold `hostModel: 'undocumented'` candidates in `tools/routing/selector.mjs`
  with `host-model-undocumented` unless matched by an explicit host- or
  route-scoped `pin` (a `pin` naming `host`, `providerInstance`, `harness`,
  `subscriptionId`, or `routeId` — never a bare `modelProvider` or `modelId`
  pin) or an unlocked `fallback` entry.
- Document `host-model-undocumented` in `references/routing-profiles.md`,
  `references/routing-selector.md`, `tests/scenarios.md`, and `PRIVACY.md`
  (with its "Last changed" date).

**Verify** Tests confirm bounded work on Antigravity Opus and Antigravity GPT is
held as `host-model-undocumented` with no preferences and with a bare
`{ modelProvider: 'anthropic' }` pin, admitted (including unbounded work) when
pinned by `host`/`providerInstance`/`routeId`, admitted for unbounded
`independent-review` after exhaustion when configured in `fallback`, while an
unlisted native model on its own host (such as a new `openai` model on `codex`)
still takes bounded work and a route with no `host` is unchanged.

### Slice 5: Default demand rates by host and model

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** A dated default weekly demand-rate table keyed by `(host, model)`
gives listed routes an initial weekly demand range instead of `unknown`, while
leaving unmeasured cross-hosted pairs such as `antigravity` + `claude-opus-5-5`
unknown (Decision 7).

The slice covers:

- Ship the dated table in `tools/routing/` keyed by `(host, model)`, registered
  in `HELPERS` in `tests/out_of_box.py`, seeded from the Dec 17, 2026 reference
  estimate on each model's primary host (`antigravity` for `gemini-4-hydrogen`
  at `0.70` and `gemini-4-neon` at `1.12`; `codex` for `gpt-6.2-sol` at `0.84`
  and `gpt-6.3-astra` at `1.34`; `claude-code` for `claude-opus-5-5` at `0.86`
  and `claude-fable-5-2` at `6.17`), leaving `antigravity` + `claude-opus-5-5`
  unseeded (Decision 7).
- Map each host's weekly window name (`weekly` on Antigravity, `seven_day` on
  Claude Code, and the `10080`-minute window on Codex) when converting a rate
  into an estimate range using tier duration and a margin, keeping five-hour
  windows unknown without a reading.
- Extend `tools/routing/learning.mjs` with optional `host` / `poolId` /
  `window` fields on recorded outcomes (and update `PRIVACY.md` with its "Last
  changed" date) so measured readings and host/pool-scoped learned usage take
  precedence over the default table without conflating native Opus and
  Antigravity Opus; keep account data and member usage out of the shipped table.

**Verify** Tests confirm listed `(host, model)` pairs produce weekly-window
estimate ranges mapped to `weekly`, `seven_day`, and `10080`-min windows,
measured readings and host-scoped learned outcomes replace defaults without
crossing between `claude-code` and `antigravity` for `claude-opus-5-5`,
five-hour windows stay unknown without a reading, `claude-opus-5-5` gets a
range on `claude-code` while staying unknown on `antigravity`, and
`out_of_box.py` covers the shipped table helper.

## Considered and set aside

- **Normalizing `harness` to provider-file IDs.** Breaks existing fixtures and
  changes the meaning of existing user filters on `harness`. Adding `host` keeps
  opaque route identifiers intact.
- **Keep model-only profiles plus a host-family blocklist.** Duplicates the same
  host-to-family mapping in two places.
- **Explicit `when: { exhausted: [...] }` conditions naming primary providers.**
  Brittle when providers or subscriptions change and duplicates eligibility
  checks the selector already performs.
- **Bumping `preferences.json` to `version: 2`.** Forces every existing
  preference file to migrate when a version-1 optional field with documented
  upgrade guidance suffices (Decision 5).

## Risks

- **Shared `claude_gpt` pool on Antigravity.** Antigravity shares one weekly and
  five-hour pool across Claude and GPT models, so heavy fallback review usage
  there consumes Antigravity's GPT allowance as well (Decision 6).
- **Older installs reading `fallback`.** Because `parseRoutingPreferences`
  rejects unknown keys and `version` stays `1`, writing `fallback` into the
  shared personal file breaks older or pinned Upshot versions until upgraded
  (Decision 5).
- **Review replacement scope.** A `fallback` route can replace a rejected review
  only when the original cross-provider review approval included it in
  `allowedRouteIds`.
