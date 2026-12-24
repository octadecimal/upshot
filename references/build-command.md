# Build commands

Use the active plugin's command in the target repository. While developing
Upshot, run the source entry with `node app/cli/entry.ts build …`.

## Plan a pick

```text
upshot build plan <plan | plan/id>... [--record FILE] [--merged <plan/id>@<commit>]... [--json]
```

A plan name considers all its slices; exact references may span plans, open
proposed slices included. The command checks the proposal and leaves
authorization and dispatch to the coordinator. Include unmerged prerequisites in
the pick: it reports omitted ones through the whole chain. It uses the same local
Git evidence as `plans ready`, with `--merged` naming each delivery the plan does
not record ([delivery history](plan-format.md#delivery-history)). A gate,
unresolved dependency, cycle, reverted or unconfirmed merge, unavailable history,
stale checkout or excluded prerequisite excludes a slice and its dependents, with
the reason.

The optional coordinator record is JSON, and its paths for a slice replace the
plan's [`Touches`](plan-format.md#risk-and-touches):

```json
{
  "inProgress": ["example/1"],
  "touches": {
    "example/1": ["app/client/**", "tests/*.test.ts"],
    "example/2": ["app/client/navigation.ts"]
  }
}
```

List only verified members of this build under `inProgress`: a prerequisite there
counts as picked, running or still queued, and dependents wait for it to merge.

### Path patterns

Patterns are repository-relative Git paths with `/`, matched ignoring case. A
literal path or one ending in `/` covers it and everything below; `*` matches
within a segment and a whole segment `**` any number of segments. Absolute paths,
empty segments, `.`, `..`, backslashes, controls, drive prefixes and `?`, `[]`,
`{}`, `!` are rejected; patterns are at most 4,096 characters, segments 255.

Missing or empty lists make overlap unknown: review unknown pairs before
assigning their waves.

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

Use the saved order JSON and the same checkout. Draft before claiming the slice,
and regenerate the order, listing it under `inProgress`, to draft again after the
claim. Regenerate it also when states, dependencies, gates, policies or `Touches`
change. A shared PR takes each member's reference.

The context JSON has five nonempty text fields, `authority`, `coordinator`,
`repositoryRules`, `priorSliceRules` and `limits`, plus `pullRequest` (URL) or
`branchOnly: true` for a resume, `drafts: false` for an opt-out,
`thread: {"title": "..."}` for a slice thread and
`handedMerge: {"date": "...", "words": "..."}` with `thread`. `handedMerge` is
invalid input while the order's `mergeOrder`, by dependency or shared paths, has
an unmerged slice outside the prompt ahead of one in it. The title, date and
words are single lines of at most 1,024 characters.

`levels` gives each slice's
[review level](../skills/upshot-build/references/review-during-a-build.md#how-much-review)
and reason: `{"levels":{"atlas/1":{"level":"two","reason":"moves stored data"}}}`,
`none`, `one` or `two` (a contributor-only slice the user names for review is
`one`; a slice with a `Risk` takes only `two`, and a lower level is invalid). A
missing level is a gap unless `review` is `"none"`; all `none` sends nothing.

Keep context and prompt outside the repository. `review` is `"none"` or the
[approved build scope](../skills/upshot-build/references/slice-prompt.md#parts-in-order):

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

`source` is `"remembered"` for a saved answer. Omit credentials, queries and
fragments from the destination, keep `limits` as the user approved them, and
`capacity` is optional. Neither the context nor a complete prompt grants consent:
verify the facts, read the prompt, and follow
[Before each send](cross-provider-review.md#before-each-send).
