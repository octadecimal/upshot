# The pick menu

Read this when the user names no slices or asks which are ready to build.

Run the repository's `plans ready --all` and `plans status --json`, and
one [`build plan`](../../../references/build-command.md#plan-a-pick) call that
names every plan with open slices, so dependencies across plans are seen. It gives the reasons for each slice it excludes. Sort the open
slices:

- **Ready:** authorized, and `plans ready` lists it with no gate and nothing it
  waits on.
- **Candidates:** `proposed`, scheduled by `build plan`, with every dependency
  merged, so only the user's pick is missing.
- **Ready after another slice:** authorized or `proposed`, scheduled, waiting
  only on slices offered in this menu. Show what it follows, such as "after
  `search/2`". It can be picked only together with them.
- **Not offered:** every other open slice, with the reason `build plan` gives:
  its `Gates` item, free-text dependency, or a slice it waits on that is not
  offered. A slice `in progress` goes here: it is being built, and is resumed
  only when the user names it.

A gate or a free-text dependency waits on the user. Say so beside it, and never
offer to clear it.

## The reply

End the turn with the complete Markdown table in the final reply itself, so it
stays visible when activity collapses. Text sent before a tool call disappears.
The table has one row for each offered slice: menu number, stable `plan/id`,
heading and effective merge policy (`after testing` when the slice has no
`Merge` item), with what it follows. Group the offered rows as above, and give
the slices not offered their reasons and no number.

Below the table, recommend one pick: the ready slices plus the candidates worth
doing next, with files that do not overlap, preferring what unblocks others and
what `AGENTS.md` asks. Add the merge order when the slices share files, and the
[proposed assignments](../../../references/model-routing.md#preview-and-reserve)
with capacity estimates. Then say how to type any combination, by menu number or
slice reference, including combinations outside the recommendation, with an
example of each from this table:

```text
| # | Slice | Heading | Merge |
| --- | --- | --- | --- |
| 1 | search/2 | Search box | after testing |
| 2 | billing/4 | Invoices | on green |

Recommended: 1 and 2. Reply with numbers ("1, 2") or references
("search/2 billing/4"), or any other combination.
```

Use a picker only if the harness can show it beside that message at the first
pause and it visibly accepts any combination. When either is uncertain, ask for a
plain reply. Then stop and wait.

A number means a position in the latest menu shown in this session. Without such
a menu, ask for references instead of guessing. A regenerated table may move a
row, never its `plan/id`.
