# Thread titles

**Status:** proposed

Proposed on Dec 13, 2026, from the user's request for shorter, related
planning, build, and slice titles. No slice is authorized.

[Planning index](../plans.md)

**Goal** A reader can see which plan each build and slice belongs to in the
thread list.

## Why

[The 2.0 plan](waypoint-2.md) introduced separate threads for planning,
coordinating a build, and delivering slices. The current naming rule gives
every cross-plan coordinator the same `Build: batch` title and gives slice
threads no prefix. Readers have to open threads to tell their roles or see
which work a batch includes.

## Decisions

1. **Prefer concise titles with a visible lineage** (user, Dec 13, 2026).
   Give slice threads a `Slice:` prefix and use a `Batch:` title that names
   the plans in a cross-plan build.

## Slices

### Slice 1: Concise titles for plan and build threads

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 13, 2026.

**Outcome** A reader can follow a plan through its build or batch to its
slice threads (Decision 1).

**Changes for members** Related threads share a plan label. A batch names
the plans it coordinates, and slice threads have an explicit role prefix.

**Shared labels**

Use the plan's H1 as the label in plain text. Choose a concise heading for
a new plan. For an existing plan, use its heading as written so a later
direct build gets the same label as a build started by a handoff. Use the
plan slug if the heading is empty. When indexed plans have identical
display headings, qualify each with its plan slug in parentheses. Carry
the label and the exact plan and slice references
in handoffs, including additions, delayed launches, and pasted handoffs.
For a legacy handoff without a label, read the plan heading.

Use `Plan: <subject>` while a new plan takes shape, then align the title to
`Plan: <plan label>` before handoff or settlement. A planning thread adding
to an existing plan uses `Plan: <plan label> · <short subject>`, with just
the plan label if the subject repeats it.

| Thread | Example |
| --- | --- |
| Planning | `Plan: Sticky breadcrumbs` |
| Build for one plan | `Build: Sticky breadcrumbs` |
| Build across plans | `Batch: Sticky breadcrumbs, Meetup Timezones` |
| Slice thread | `Slice: Sticky breadcrumbs · Parent navigation in the sticky header` |

A plan headed `Breadcrumbs` gives `Batch: Breadcrumbs, Meetup Timezones`
with the same second plan.

**Build and slice titles**

Keep `Build: choosing slices` until the first pick is accepted when no plan
is known. Record the label and first-accepted order per plan slug in the
run's session messages, and read that record on resume. Once a pick has
been accepted and recorded, update the coordinator title from the full run
record. Use `Build:` for one plan even if it has multiple slices. For two
or more, use `Batch:` and join the labels with comma and space in the order
the plans first joined the run. Enclose labels containing commas in curly
double quotes. For more than three plans, append `, +N` after the first
three labels, where `N` is the number omitted. Refused additions, repeat
picks, and merge-policy changes add no label. The title describes the
run's accepted work, so completed or later-held slices still count. Rename
only when the expected title differs and the rename capability is available.

Use `Slice: <plan label> · <slice name>` for every new slice thread,
including an owner resuming a branch or pull request. Use the parsed
heading's name as written, preserving meaningful words and numbers.
For a nameless heading, use `Slice <id>` as its name. Where names repeat
within the plan, append ` (Slice <id>)` to each repeated name.

**Launches and discovery**

Keep the title rules in the shared thread reference. Map the T3 launch
option in both provider files. For a T3 build or slice launch, pass the
explicit title and set `generateTitle: false` when the live schema supports
it. Manual regeneration remains an operator action. With rename or the
optional launch field absent, use the capabilities available and keep the
existing no-launch fallback.

Update planning handoff, build start, and build additions to use the shared
rules. Look for both `Build:` and `Batch:` coordinators, including the old
`Build: batch` title. In build discovery and the plan format, treat both old
and new slice titles as leads. Verify the live coordinator or slice owner
from the thread record, exact slice reference, and linked work where
available. Use a known thread id or a branch or PR lead even if its title
changed. A known id still refers to the same thread after a rename. Where a
possible owner remains unresolved, hold that slice instead of starting a
second owner. Existing branch naming, PR `Slice: <ref>` markers, and
authorization rules still apply.

**Verify** Update the behavior scenarios and their regression criteria for
the new titles and handoffs.

- In the sample repo, check `Plan: Text tidy` → `Build: Text tidy` →
  `Slice: Text tidy · Help page`, with the same plan reference and label
  through the handoff. A planning addition uses
  `Plan: Text tidy · Help page`. A later direct build of the same plan uses
  the same build and slice labels.
- Check a direct pick in Text tidy then Tidy command line order and an
  addition that turns the same single-plan build into
  `Batch: Text tidy, Tidy command line`. Resume that run and verify the order
  and labels. Cover a repeat pick, a refused pick, and a fourth plan. Test
  an empty plan heading, a heading with commas, and colliding labels.
- Check nameless and duplicate slice headings, a live owner before its
  first PR, a legacy or regenerated title, and a new owner resuming a branch.
  Verify exact references, no duplicate launch, and handoff to a live batch
  by id after its title changes. Exercise missing rename and launch options
  with the scenario stand-in.
- When T3 is available, use a disposable sample project and harmless test
  prompts to inspect the exact title before and after a first turn. Compare
  an explicit launch with `generateTitle: false` to the same launch without
  the flag, and check first-turn self-rename in a manually started thread.
  Settle the test threads afterwards. Record the observed results or the
  unavailable capability in the slice PR. Run the contributor checks.
