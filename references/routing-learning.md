# Routing learning

The learning store keeps one local outcome for each routed task, and the
[assignment selector](routing-selector.md) compares model revisions from
those outcomes. It runs only for a member who chose to keep outcomes. The
store is `openLearningStore` in `tools/routing/learning.mjs`, in the installed
plugin. [PRIVACY.md](../PRIVACY.md) says what it holds.

## The setting

The setting has three values: `on`, `off` and `not-chosen`. Nothing is
recorded or compared unless it is `on`. An `off` choice is saved, so a member
who declined is not asked again.

From the plugin root, the member or the coordinator runs:

```sh
node tools/upshot.mjs learning inspect
node tools/upshot.mjs learning on
node tools/upshot.mjs learning off
node tools/upshot.mjs learning reset
node tools/upshot.mjs learning forget <project-id>
```

`inspect` prints the setting and every saved outcome as JSON. `off` keeps
saved outcomes and stops using them. `reset` deletes every outcome, and
`forget` deletes one project's. Neither changes the setting. A member can
correct a saved outcome through the store's `correct` function, with the
whole corrected outcome.

## The question

At the start of a routed run, run `learning inspect`. When the setting is
`not-chosen`, ask the member this once, with the run's first question to them
rather than as a stop of its own:

> Keep a local record of how each routed task turned out, so Upshot can
> prefer the model that does better on similar work? It stays on this
> machine, holds no prompts or code, and you can inspect or delete it.
> (yes / no)

Run `learning on` for yes and `learning off` for no. Any other answer, or no
answer, leaves the setting `not-chosen`: record nothing and ask again in a
later run. Never choose for the member. With `on` or `off`, ask nothing.

## Model revisions

`modelRevision({ modelProvider, modelId })` gives a route's revision: the
verified model provider and the catalog model ID that is dispatched, as
`<provider>:<model ID>`. Use it when you build candidates at discovery, and
the store uses it again when it records. It returns `null` when either part
is unknown or the result is not an opaque identifier. Leave that
candidate's `modelRevision` absent then. The selector compares revisions only
when every eligible candidate has one.

The host's reported model is the attempt's `actualModelId`. It matches the
dispatched model when the two are equal, or differ only by one trailing
effort suffix: `-minimal`, `-low`, `-medium`, `-high`, `-xhigh` or `-max`
(`sameDispatchedModel`). Any other difference, or no reported model, means
the outcome is not recorded.

## Record an outcome

Record once per task, when the task settles:

- **accepted** or **rejected**, after the coordinator's review of the last
  attempt's result;
- **cancelled**, when the task is stopped for good.

A failed attempt that is retried is not an outcome. Wait for the retry to
settle.

Call `settle` with the run's whole assignment ledger:

```js
openLearningStore().settle({
  projectId, taskId, role, taskClass, difficulty,
  result, rework, elapsedMs, usage, assignments,
})
```

`taskId` is the ledger's task `id`, and `projectId` is an opaque ID for the
project. Both are opaque identifiers, never a path or a title. `role`,
`taskClass` and `difficulty` are the selector task's values. `rework` counts
the review rounds that sent the work back to its owner. `elapsedMs` and
`usage` are optional and only measured values. `settle` counts every attempt
the ledger holds for the task. It attributes the outcome to the last
attempt's route, and throws while an attempt is still reserved, pending or
started.

It returns `{ status }`:

| Status | Meaning |
| --- | --- |
| `recorded` | The outcome was saved |
| `duplicate` | The task already has an outcome; nothing changed |
| `disabled` | The setting is not `on`; nothing was saved |
| `skipped` | Nothing was saved, for `reason`: `no-attempt`, `model-revision-unknown`, `executed-model-unknown` or `executed-model-differs` |

Recording failures never change the task's result or delivery. Report a
skip in the run record, not to the member.

## Comparison

`compare` needs at least ten accepted or rejected outcomes for each revision,
in the same role, task class and difficulty, and 95% intervals of their
first-pass acceptance that do not overlap. Only then does the selector rank
the better revision first on `comparable-history`. Otherwise every candidate
ranks the same there, as [the selector](routing-selector.md#strategies)
describes.
