# Build commands

Use the active plugin's command in the target repository. While developing
Upshot, run the source entry with `node app/cli/entry.ts build …`.

## Plan a pick

```text
upshot build plan <plan | plan/id>... [--record FILE] [--merged <plan/id>@<commit>]... [--json]
```

Give a plan name to consider all its slices, or give exact slice references
from one or more plans. Open proposed slices may appear in a prospective order.
The command checks the proposal and leaves authorization and dispatch to the
coordinator. Include unmerged prerequisites in the pick. The command reports
omitted prerequisites through the full dependency chain, including their own
blockers. The command uses the same local Git evidence as `plans ready`.
Confirmed merges count as satisfied, and `--merged` names each delivery the
plan does not record yet, as [delivery history](plan-format.md#delivery-history)
says. A reverted slice, an unconfirmed merge,
or a slice from a checkout missing its latest default-branch plan change is
excluded with its reason. Unavailable history also keeps that work out of
the order. A gate, unresolved
dependency, cycle, or excluded prerequisite leaves its dependent slices out
of the order.

A slice's [`Touches`](plan-format.md#risk-and-touches) gives its paths. The
optional coordinator record is a JSON object. Both fields default to empty,
and paths it names for a slice replace the plan's.

```json
{
  "inProgress": ["example/1"],
  "touches": {
    "example/1": ["app/client/**", "tests/*.test.ts"],
    "example/2": ["app/client/navigation.ts"]
  }
}
```

List only verified members of this build under `inProgress`. A prerequisite
from that list counts as picked, from an earlier pick: one already running shows
as running, and one still authorized or queued is scheduled in its own wave.
Dependents wait for it to merge.
Prerequisites reached only through excluded slices stay out of the waves.

### Path patterns

Patterns describe repository-relative Git paths. Use `/` on every platform.
Matching ignores case to account for case-insensitive checkouts. A literal
path or a path ending in `/` covers that path and everything below it.
`*` matches zero or more characters inside one segment, and a whole segment
`**` matches zero or more segments. Use
`src/**/*.ts` for TypeScript files directly in `src` or below it. Absolute
paths, empty segments, `.`, `..`, backslashes, controls, drive prefixes,
and shell glob syntax such as `?`, `[]`, `{}` and `!` are rejected.
Patterns are limited to 4,096 characters and segments to 255.

Two patterns overlap when both can describe the same path, including paths
that do not exist yet. Missing or empty pattern lists make overlap unknown.
For known shared paths the suggested order follows dependencies first, puts
running slices first within each dependency round, then uses plan file order.
Review unknown pairs before using their waves to assign work.

### Order JSON, version 1

Consumers validate this object with `buildOrderSchema` in
`app/cli/build/order-schema.ts`.

| Field | Value |
| --- | --- |
| `version` | Integer 1 |
| `confirmed` | Only with `--merged`: each slice reference with its merge commit. `build prompt` checks them again |
| `slices` | Rows in plan file order with `id`, `ref`, `heading`, `anchor`, `path`, effective `state` and `merge`, `disposition`, `reasons`, `dependsOn`, and `touches`. Each dependency gives its original `text`, a nullable `target` reference, and `resolved` when the target is confirmed merged. `planTouches` is the plan's own `Touches`, or `null`. |
| `dependencyWaves` | Arrays of slice references grouped by dependency round |
| `waves` | Arrays of slice references grouped after adding known shared-path predecessors |
| `overlaps` | A row per scheduled or running pair with `first` and `second` references and `status` of `shared`, `none` or `unknown`. Shared pairs give `paths` as pairs of intersecting input patterns in the same order. |
| `mergeOrder` | Predecessor edges with `before`, `after` and a `reason` of `dependency` or `shared paths` |

The effective merge policy defaults to `after testing`. A slice's disposition
is `scheduled`, `running` or `excluded`. Excluded slices include their reasons
and appear in neither set of waves. `touches: null` records missing path data.
Wait for each listed predecessor to merge before advancing its dependents.

## Draft a prompt

```text
upshot build prompt <plan/id>... --order FILE [--context FILE] [--json]
```

Use the saved order JSON and the same plan checkout. Draft before claiming
the slice, and regenerate the order, listing it under `inProgress`, to draft
again after. Regenerate the order
if the selected slices' states, dependencies, gates, merge policies, or
`Touches` change. A revert, unconfirmed merge, or unconfirmed checkout affecting a
scheduled slice or its pending prerequisites also makes the order stale.
The command names the blocker and exits without drafting a prompt. For one shared PR give
each member's reference. The command uses the first member in plan order for
the branch name and requires each member's dependencies to be merged.

The optional context JSON supplies five nonempty text fields:
`authority`, `coordinator`, `repositoryRules`, `priorSliceRules`, and
`limits`. Give the exact PR URL as `pullRequest` when resuming an existing
PR, or set `branchOnly` to true when resuming a branch without a PR. With
neither, the owner starts from the branch on origin, or creates it. Set
`drafts` to false for a repository that opts out of drafts. Set `thread` to
`{"title": "..."}` for a slice thread, and `handedMerge` to
`{"date": "...", "words": "..."}`, with `thread`, when the user asked for the
slice to merge itself. It is invalid input while the order's `mergeOrder`, by
dependency or shared paths, has an unmerged slice outside the prompt ahead of
one in it. The title, date and words are single lines of at most 1,024
characters.

Give each selected slice's
[review level](../skills/upshot-build/references/review-during-a-build.md#how-much-review)
and its reason in `levels`, keyed by reference:
`{"levels":{"atlas/1":{"level":"two","reason":"moves stored data"}}}`. The
level is `none`, `one` or `two`. A contributor-only slice that the user names
for review is `one`. When every selected slice is `none`, the prompt says to
send nothing and asks for no review scope. A missing level is a gap unless `review` is
`"none"`. A slice whose plan names a `Risk` takes only `two`; a lower level
is invalid input. The coordinator can give `two` to a slice whose plan names
no risk.

Keep the context and prompt outside the repository. Set `review` to
`"none"` for no review, or provide the [approved build scope](../skills/upshot-build/references/slice-prompt.md#parts-in-order)
as in this example.

```json
{
  "review": {
    "source": { "thread": "build-123", "message": "reply-456" },
    "primaryCheckout": "/work/sample",
    "pushDestination": "https://forge.example/team/sample.git",
    "project": "forge.example/team/sample/123",
    "visibility": "private",
    "providers": ["north", "east"],
    "material": ["plan", "diff", "findings"],
    "limits": "included only",
    "capacity": "one recheck"
  }
}
```

Use `"remembered"` as the source for a saved build answer. Omit credentials,
queries and fragments from the destination. Keep `review.limits` exactly as
the user approved them. Put any allocated review capacity in the optional
`review.capacity` field. A missing choice or scope detail leaves a named gap.
The coordinator verifies the facts, reads the prompt and dispatches the
work separately. Neither the context nor a complete prompt grants consent.
The sender follows [Before each send](cross-provider-review.md#before-each-send).

The text form marks unfinished prompts `INCOMPLETE`. The JSON form gives
`complete`, `gaps`, and `prompt`. Exit code 1 means the rendered prompt
still has gaps, and code 2 means the supplied input is invalid.
