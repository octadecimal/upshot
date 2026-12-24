# Build commands

Use the active plugin's command in the target repository. While developing
Upshot, run the source entry with `node app/cli/entry.ts build …`.

## Plan a pick

```text
upshot build plan <plan | plan/id>... [--record FILE] [--json]
```

Give a plan name to consider all its slices, or give exact slice references
from one or more plans. Open proposed slices may appear in a prospective order.
The command checks the proposal and leaves authorization and dispatch to the
coordinator. Include unmerged prerequisites in the pick. The command reports
omitted prerequisites through the full dependency chain, including their own
blockers. The command uses the same local Git evidence as `plans ready`.
Confirmed merges count as satisfied. A reverted slice, an unconfirmed merge,
or a slice from a checkout missing its latest default-branch plan change is
excluded with its reason. Unavailable history also keeps that work out of
the order. A gate, unresolved
dependency, cycle, or excluded prerequisite leaves its dependent slices out
of the order.

The optional coordinator record is a JSON object. Both fields default to empty.

```json
{
  "inProgress": ["example/1"],
  "touches": {
    "example/1": ["app/client/**", "tests/*.test.ts"],
    "example/2": ["app/client/navigation.ts"]
  }
}
```

List only verified members of this build under `inProgress`. An in-progress
prerequisite from that list can be included from an earlier pick. Its row shows
that it is already running and dependents still wait for it to merge.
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
| `slices` | Rows in plan file order with `id`, `ref`, `heading`, `anchor`, `path`, effective `state` and `merge`, `disposition`, `reasons`, `dependsOn`, and `touches`. Each dependency gives its original `text`, a nullable `target` reference, and `resolved` when the target is confirmed merged. |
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

Use the saved order JSON and the same plan checkout. Regenerate the order
if the selected slices' states, dependencies, gates, or merge policies
change. A revert, unconfirmed merge, or unconfirmed checkout affecting a
scheduled slice or its pending prerequisites also makes the order stale.
The command names the blocker and exits without drafting a prompt. For one shared PR give
each member's reference. The command uses the first member in plan order for
the branch name and requires each member's dependencies to be merged.

The optional context JSON supplies five nonempty text fields:
`authority`, `coordinator`, `repositoryRules`, `priorSliceRules`, and
`limits`. Give the exact PR URL as `pullRequest` when resuming an existing
PR, or set `branchOnly` to true when resuming a branch without a PR. Set
`drafts` to false for a repository that opts out of drafts. The
coordinator verifies these facts, reads the rendered prompt, and dispatches
the work separately. Before dispatch, add the [review choice, source and
scope](../skills/upshot-build/references/slice-prompt.md#parts-in-order)
to the handoff outside the repository. Neither a context file nor a
`complete` prompt grants review consent. The sender still performs the
[fresh check](cross-provider-review.md#before-each-send).

The text form marks unfinished prompts `INCOMPLETE`. The JSON form gives
`complete`, `gaps`, and `prompt`. Exit code 1 means the rendered prompt
still has gaps, and code 2 means the supplied input is invalid.
