# Build slice table

**Status:** proposed

Proposed on Dec 13, 2026 after a Build menu disappeared when activity
collapsed. No slice is authorized.

[Planning index](../plans.md)

**Goal** Anyone starting Build without naming slices can see every offer
and choose any valid combination from the reply that asks for a pick.

## Why

In Folkstead, Build listed five proposals in commentary. The picker offered
1 and 2 together, either alone, or a hold. Free text worked, but the main
reply omitted the list. With activity collapsed, someone choosing 3 through
5 had to reopen the commentary to find out what those numbers meant.

## Decisions

1. At the initial pick pause, put the complete Markdown table in the main
   reply where it stays visible with activity collapsed. Put the recommended
   batch and reply instructions below it (user, Dec 13, 2026).
2. Let users type any combination by menu number or stable slice reference,
   including combinations outside the presets (user, Dec 13, 2026).

## Slices

### Slice 1: Keep the full table in the first pick reply

- **Status:** proposed

**Outcome** The first reply that waits for a pick stands on its own
(Decisions 1 and 2).

**Changes for members** Each offered slice gets one row with its menu
number, stable `plan/id`, heading and effective merge policy (default
`after testing`). Below the table, show the recommendation and how to type
a pick, with examples using numbers and references from that table.

Update the question guidance and “No slices named” example in the
[Build skill](../../skills/upshot-build/SKILL.md#1-choose-the-slices).
Use a rendered Markdown table in the main reply even when a picker is
available. A picker may supplement the reply if it visibly accepts arbitrary
combinations. If it cannot, or would pause before the table appears, ask
for a plain reply instead.

Keep the existing groups, prerequisites, recommendation and merge order
rules. Show excluded slices separately with reasons and no numbers. Numbers
refer only to the latest menu shown in this session. With no menu, ask for
references. Regenerating the table can move a row but never changes its
`plan/id`. Keep named picks and planning handoffs unchanged. No CLI or
picker changes are needed.

**Verify** Extend BD7 in the [behavior scenarios](../../tests/scenarios.md).
Keep its existing checks. In its temporary copy add two proposed slices,
one independent and one depending on it, for five offers in all.

1. Invoke Build with no arguments. Before answering, collapse commentary
   and tool activity. Inspect the actual main reply for all five rows,
   their four fields, the dependency, and the recommendation and free-text
   instructions below. A list, a fenced example, a picker alone or a table
   first shown after the pick fails. No status change, PR or launch occurs.
2. Type a valid combination outside the presets that includes a later row.
   Check that only the selected references and their policies carry forward.
   Repeat with a preset-only picker and confirm a plain reply works.
3. In a fresh run, request a reordered menu before picking. Check that a
   number selects its new row and an explicit reference still selects the
   same slice. Try the dependent slice alone and confirm Build explains
   the missing prerequisite and refuses that pick.
