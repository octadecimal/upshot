# Curated profiles

A curated profile is the `profile: { quality, default }` value that the
[assignment selector](routing-selector.md) ranks eligible routes by. Upshot
ships one table of them in `tools/routing/profiles.mjs`. The selector does not
read the table. The caller attaches a profile to each candidate before calling
it.

## What a profile does

A profile ranks routes that are already eligible. It never establishes a
capability. Dispatch support, tools, permissions, effort, isolation and
continuation still come from the live schema, the catalog and observed
behavior on that route, as [candidate discovery](model-routing.md#candidate-discovery)
requires. A profile also lets a route take unbounded work: the selector holds
an unprofiled route for anything but a bounded task.

## The table

Each row names a `host` (the host identifier from
[claude-code.md](providers/claude-code.md), [codex.md](providers/codex.md) or
[antigravity.md](providers/antigravity.md)), a model provider (`anthropic`,
`openai` or `google`), a model family, a role-mapping key (`planner`,
`planner.deep`, `worker.narrow`, `worker.routine` or `worker.difficult`), a `quality` and a
`default`. The rows come from the role mapping in each provider file. Every
family a role mapping names for a key has a row for that `host` and key, and a
family documented on one host gets no row on another host whose role mapping
does not name it.

One scale applies across providers:

- `quality` is 2 for a family the role mapping names for the key, and 1 for a
  fallback it names only for when the first choice is unavailable.
- When a key names two families as alternatives, both get the same `quality`
  and the first named is the provider's `default` for that key. A family named
  alone is the `default`.
- A family gets the same value as another provider's family for the same key,
  unless evidence ranks them. No such evidence exists today, so the values
  are equal.

Gemini 4 Neon is profiled for `planner` (`quality: 2, default: true`, equal to
the other providers' default `planner` families across providers, ranking all
three quality-2 frontier planners ahead of a quality-1 planner fallback under
the default `balanced` (or `quality`) strategy when no stored preference or
comparable history overrides it) alongside `worker.routine`
and `worker.difficult`. Its worker entries rest on one bounded
regression-and-fix trial run at the `low` thought level and recorded in the
[Antigravity guide](providers/antigravity.md#follow-up-cancellation-and-neon-trials);
that trial verified Neon as a worker without ranking it above Hydrogen, so the
two have equal values for `worker.routine` and Hydrogen stays the default. For
`planner`, Neon uses `thought_level` `high` by default for 3-way frontier planning and independent cross-provider plan
review, while Hydrogen and non-Gemini models on Antigravity remain unprofiled
for `planner`.

`planner.deep` ranks routes for [deep planning](model-routing.md#deep-planning).
A family can be profiled for it and not for `planner`, as the costliest one is.
The selector then holds that family for an unbounded `planner` task instead of
using it as a fallback. Attach `planner.deep` only when that section's
conditions hold.

Equal profiles leave the choice to the selector's later reasons: capacity
pressure, included allowance, stored preferences and, once enough outcomes
exist, comparable history. Change a value only with evidence, such as a trial
or comparable outcomes, and cite it in the provider file.

## Attach a profile

`attachProfile(candidate, key)` returns a copy of the candidate with the
profile for its `host`, `modelId` and the given role-mapping key. Pass the key
for the assignment: `worker.<tier>` for a worker, `planner`, or
`planner.deep`. A review takes the key [model routing](model-routing.md#required-implementation-routing) gives
its work. The helper finds the family in the live model ID, whatever its
version: the ID is the provider's model prefix, version numbers and the
family, or a bare family alias where a provider file lists one. Any other word
in the ID, an unknown family, an absent or unknown `host`, or a model whose
family is undocumented on that `host` leaves the candidate without a profile,
replacing any profile the caller supplied. An unknown key is an error.

`profileFor(modelId, key, host)` returns the `{ quality, default }` value for a
matching `host` or `null` when `host` is absent, unknown, or does not document
that family for `key`, and `modelFamily(modelId)` returns
`{ modelProvider, family }` or `null`. `PROFILES` is the table itself. The
helper does not set `modelProvider` on the candidate: independence still needs
verified provider evidence.
