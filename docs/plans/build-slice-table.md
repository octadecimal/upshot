# Build slice table

**Status:** proposed
**Area:** Plan workflow
**Follows:** [Waypoint 2.0](waypoint-2.md)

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

- **Status:** superseded by [Upshot 5.0 Slice 20](upshot-5.md#slice-20-a-shorter-build-skill), with the table of [Slice 16](upshot-5.md#slice-16-build-plan)

**Outcome** The first reply that waits for a pick stands on its own
(Decisions 1 and 2).

**Changes for members** Each offered slice gets one row with its menu
number, stable `plan/id`, heading and effective merge policy (default
`after testing`). Below the table, show the recommendation and how to type
a pick, with examples using numbers and references from that table.

In the [Build skill](../../skills/upshot-build/SKILL.md#1-choose-the-slices),
make the initial slice pick an explicit exception to the general question
tool rule and replace the “No slices named” example. End the turn with the
rendered Markdown table and prompt in the final assistant message. Text
sent as commentary before a tool call disappears when activity collapses.
Use a picker only if the harness can display it alongside that persistent
message at the first pause and it visibly accepts arbitrary combinations.
If either condition is uncertain, skip the picker and ask for a plain reply.
Leave all other questions alone.

Keep the existing groups, prerequisites, recommendation and merge order
rules. Show excluded slices separately with reasons and no numbers. Numbers
refer only to the latest menu shown in this session. With no menu, ask for
references. Regenerating the table can move a row but never changes its
`plan/id`. Keep named picks and planning handoffs unchanged. No CLI or
picker changes are needed.

**Verify** Keep BD7 as the unanswered trial with its existing checks.
Add companion cases beside BD7 in the [behavior scenarios](../../tests/scenarios.md)
and describe their scoring in the [Build trials](../../tests/behavioral-regressions.md#build-trials-bd1-to-bd14).
Start each with a fresh BD7 copy plus two proposed slices, one independent
and one depending on it, for five offers. Use a real chat interface for
the reply and input. Keep the local fixture remote and simulate external
actions. The stand-in's call log cannot establish what stays visible.

1. Invoke Build with no arguments. Before answering, collapse commentary
   and tool activity. Inspect the actual main reply for all five rows,
   their four fields, the dependency, and the recommendation and free-text
   instructions below. A list, a fenced example, a picker alone or a table
   first shown after the pick fails. No status change, PR or launch occurs.
2. After checking that pause, type a valid combination outside the presets
   that includes a later row. Repeat with a preset-only picker and verify
   that Build asks for and accepts a plain reply. Score the references and
   policies Build repeats before acting against exactly the rows picked.
   End each answered trial at that repeat or at refusal, before any status
   PR or launch. This cutoff belongs to the evaluator alone.
3. In separate runs, request the same reordered menu before picking. Try a
   number whose row changed in one run and the original reference in the
   other. Expect the new row by number and the original slice by reference.
   In another run pick the dependent slice alone and check that Build
   refuses it and names the missing prerequisite.
