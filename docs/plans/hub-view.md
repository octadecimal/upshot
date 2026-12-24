# Hub view

**Status:** proposed
**Area:** Dashboard
**Follows:** [Restore Dashboard and enrich Companion](dashboard-restore.md)

Proposed on Dec 23, 2026 from a design study of one page for each project. No slice is
authorized. This is the Dashboard screen that [Upshot 5.0](upshot-5.md#considered-and-set-aside)
left to a plan of its own. It settles nothing about
[the 5.0 hub](upshot-5.md#the-hub) and removes none of its gates.

[Planning index](../plans.md)

**Goal** A person opens one page for a project and sees everything that was started there,
newest first: what it was, how far it came, what replaced it and what depends on it. Later,
work that never became a plan is kept there too.

## Why

- **There is no single place to return to.** The Dashboard answers separate questions: what
  is running, what a plan says, which slices wait. None shows the project's work as one
  history. Decision 5 of [Upshot 5.0](upshot-5.md#decisions) calls the missing piece "a
  central trunk or hub".
- **Old plans look like live ones.** This repository has 35 plan files. A replaced plan and
  a finished one read much the same in a list, and nothing shows which plans others rely on.
- **Work outside a plan disappears.** The Dashboard sees unlinked sessions only for as long
  as their records last. Nothing keeps the work itself.
- **Nothing says what is still open.** The Dashboard's plan counts treat every slice that is
  not merged as open, including `not kept` and `superseded` ones, which nobody will build.
- **Start dates are about to go missing.** On Dec 23, 2026 the plan history reader needed 317
  of its 500 commits and 11.1 of its 16 MiB of plan text for ten days of work. At that rate
  it passes its text limit within a week, and the oldest plans then lose their dates first.

## Decisions

1. Each project has one durable entry point. It is not a single chat (user, Dec 23, 2026).
2. A one-off can stay a one-off. Work that belongs nowhere is found and reconciled (user,
   Dec 23, 2026).
3. Capture work first and associate it later (user, Dec 23, 2026).
4. Plans and one-offs share one vertical timeline, newest first, with a filter by type. Each
   item stays where it started (user, Dec 23, 2026).
5. A plan expands to a grid of its slices, in waves stacked from top to bottom, with their
   pull requests and no dependency lines (user, Dec 23, 2026).
6. Color shows the type by default. Color by area is an optional toggle (user, Dec 23, 2026).
7. The Hub sits beside the existing Dashboard and does not replace it (user, Dec 23, 2026).
8. The Hub helps a person recognize old or outdated plans and far-reaching ones (user,
   Dec 23, 2026).
9. Revision 9 of the Hub study is the selected direction, as reviewed at about 728 px wide.
   No phone layout is confirmed (user, Dec 23, 2026).
10. How to recognize outdated and far-reaching plans is delegated to the planner: "Do what
    you think is the best, least-brittle, long-term solution" (user, Dec 23, 2026).

## Proposed design

Everything from here to the slices is proposed, not decided.

### The first milestone

Slices 1 to 3 give one registered project a read-only Hub with its real plans, and the demo
an invented one. They add no sign-in, server route, outside program, network call or stored
data. Slices 4, 5, 6 and 9 add to it independently.

### Where it lives

- The Hub is a page of the existing app at `/hub?project=<id>`, with a **Hub** tab, behind
  the existing sign-in. The landing page, the Timeline and the setting for a project's first
  view stay as they are.
- It is always about one project. Without one it asks which, and never picks for the person.
- It opens only on the PC's own page at first. `RECEIVER_PARENTS` and `RECEIVER_SCREENS`
  copy every local screen, so a new address reaches the receiver unless it is left out on
  purpose. Slice 2 leaves it out and tests that.
- `plan=<name>` in the address opens that plan, so a link and the Back button work.

### One verified source, kept on the PC

The Hub cannot use the project section that the app already sends, for two reasons:

- `loadProjectPlans` in `app/server/library/plan-source.ts` often reads the working tree, even
  when it also returns a verified commit for history. A changed or diverged checkout would
  then show local titles and states beside dates from the default branch.
- Paired phones receive that section too, when a stream opens and with each change.

So the server builds one **Hub section** for each project. Titles, states, dependencies and
dates all come from **one commit**, chosen once: the verified default branch as last fetched,
or local `main` or `master` when the repository has no remote. The section names the branch
and commit. Without such a commit, or when it cannot be read, the section says that plans are
unavailable and why. It never falls back to the working tree.

Only a PC session may see it. The `devices` section is limited in the same way today: one
check, `maySee` in `app/shared/sections.ts`, covers both the first set of sections and live
changes. This needs no new permission, route or connection. Every fact that Slices 1 to 8
add goes into this section, and the project section stays as it is.

The section uses the existing plan parser and history reader. When
[upshot-5/12](upshot-5.md#slice-12-merged-slices-and-plan-dates-from-git) and
[upshot-5/13](upshot-5.md#slice-13-the-dashboard-shows-the-same-states) replace those readers,
the Hub's builder follows them. If they merge first, Slice 1 uses them. No second parser is
added.

### Where an item sits

A plan sits at its **first appearance on the default branch**. The existing `startedAt` cannot
serve. The snapshot also derives it from authorizations and recorded attempts, so it can move,
or stand for something else when the first appearance is unknown.

A plan whose first appearance cannot be read goes into a **Start date unknown** group after
the dated items, ordered by name. No other date stands in for it.

### What "still open" means

| Slice state | Counts as |
| --- | --- |
| `proposed`, `authorized`, `in progress` | Open |
| `merged` | Done |
| `not kept`, `superseded` | Closed without being built |

- A plan is still open when it has an open slice. The count says "3 still open", never
  "3 unmerged".
- Open slices in a `superseded` plan are shown as "2 left open in a replaced plan" and stay
  out of the project's total.
- If a `complete` plan has open slices, the Hub shows both facts.
- A delivery that upshot-5/12 reports as `reverted` counts as open.
- When some of a plan's slices could not be read, the count says "at least".

This definition belongs to the Hub. The counts in the existing Dashboard keep their meaning
(Decision 7), so the Hub always writes "still open" in full.

### Outdated plans

Only an explicit, valid statement says that a plan was replaced or retired (Decision 10). The
Hub shows the statement and links to its source. Everything else is "No replacement
recorded", which means neither current nor obsolete.

| Signal | How it is used |
| --- | --- |
| Plan state `superseded`; a slice `superseded by` a slice or a whole plan that resolves | Evidence of replacement |
| At least one slice, all of them read, and each `not kept` or `superseded` | Evidence that nothing was built from the plan |
| `Replaced by` and `Retired` lines in the plan's header (Slice 7) | Evidence that names the successor or the reason |
| `Follows`, from [upshot-5/5](upshot-5.md#slice-5-plan-registry-and-intake) | Ancestry only. A plan can follow another that is still valid |
| Age, or time since the last change | A date to show, never a verdict |
| `complete` | The plan finished. It does not say whether its result still stands |

### Far-reaching plans

Two facts from different sources are shown side by side, and never added into a score:

- **Relied on by:** slices of other plans that name this plan's slices in `Depends on`. The
  parser already resolves these.
- **Affects:** the areas that the plan itself declares (Slice 7). A plan's own `Area` is where
  it belongs, not how far it reaches.

No threshold turns these into a label, because any number would be a guess. Without a declared
area the Hub says "Affected areas not recorded".

### Waves

A wave is a slice's dependency depth inside its plan. Wave 1 holds slices that wait for no
other slice of the plan, and each later slice sits one wave below its deepest prerequisite.
`dependencyGraph` in `app/client/plans/graph.ts` computes this already. A wave does not say
what is authorized, running or next. The build decides that, and later
[upshot-5/16](upshot-5.md#slice-16-build-plan). The page says so once.

### Type and area

A type always has its name and color. A distinct shape for each type is a proposed extra cue,
so that color never carries the meaning alone. Types start as Plan and Recent activity.
One-off joins them once something records one.

### Work without a recorded plan

A missing slice does not make a session an orphan. A planning task can name its plan in
`planKey`, which the projection to the project section drops for stored tasks
(`app/server/builder/projection.ts`). A review of a plan has no field to name it at all. So the
Hub keeps every stated link, and shows the absence of one as "No plan recorded", never as
"orphan". It suggests nothing for reconciling while the evidence about links is partial.
Today that is always so once a project has a session record.

### Actions on T3 threads

Today the server may run two fixed commands against the local T3 installation: a thread list,
and one thread with no messages (`app/server/programs/t3.ts`). The tools an agent has in its own
session give the Dashboard no authority. Reading, replying, starting, stopping and merging are
therefore separate slices. Each waits for a narrow command that T3 supports in production and
for the owner's decision on that action alone. Permission requests stay in T3.

### Order of the builds

| Can start | Slices |
| --- | --- |
| At once | 1 |
| After one round | 2 (after 1) |
| After two rounds, together | 3, 4, 5, 6, 9 (each after 2) |
| After 5.0's areas | 8 (2, upshot-5/5), 7 (5, 6, upshot-5/5) |
| Gated | 10, 11, 12 (11), 13 (11), 14, 15 (14), 16, 17, 18, 19, 20 |

**Shared files.** The others add to these in modules of their own.

- `app/client/frame/links.ts` and `app/client/shell/`: Slice 2 owns the new address and tab.
- `app/client/hub/`: Slice 2 creates it. Slices 3 to 6 and 9 each add a module.
- `app/shared/hub.ts`: Slice 1 creates the section's contract. Slices 4, 5, 7 and 8 add fields.
- `app/shared/sections.ts`: Slice 1 alone.
- `app/server/library/plan-source.ts` and `plan-history.ts`: Slice 1, until upshot-5/13 moves
  the readers.
- `app/server/plan-tools/plan-status.ts`: 1, then 5, then 7. Slices 5, 10 and 22 of 5.0 also
  change it.
- `references/plan-format.md`: upshot-5/5 owns the header. Slice 7 adds to it afterwards.

A slice that changes the server also updates `PRIVACY.md`. No slice commits `dist/`, so
members get the Hub with the next release.

### Still to be settled

| Question | Needed by |
| --- | --- |
| How the page uses a wide window. Proposed: one centered column at the reviewed width | Slice 2, shown in its pull request |
| How much history the first view shows once it covers many months. Proposed: all of it | Slice 2; revisit with real use |
| Which keys work, and where | Slice 10 |
| What is stored about a one-off, for how long, and which record owns a session | Slice 11 |
| Which controls appear, and which thread details may be shown | Slices 14 to 18, each on its own |
| A phone layout, and whether a paired phone may read the Hub section | Slice 19 |
| What may leave the PC for the receiver | Slice 20 |

## Slices

### Slice 1: A verified plan snapshot for the PC

- **Status:** merged in #395
- **Merge:** on green

Added the PC-only `hub:<projectId>` section (`app/shared/hub.ts`, `app/shared/sections.ts`), single verified commit reader (`loadVerifiedHubPlans`), bounded path-based `firstSeenAt` reader (`readPlanFirstSeen`), parser `unreadableSlices` count, and builder/snapshot wiring while leaving existing `project:<id>` sections, browser storage, phone streams, and cross-machine feeds unchanged.

Rules:

- `hub:<projectId>` uses `status: "available" | "unavailable"` and reads plans, states, dependencies, and `firstSeenAt` from one verified default-branch commit chosen independently of worktree state (a valid `refs/remotes/origin/HEAD` symbolic ref when remotes exist, or local `main`/`master` without a remote), never falling back to the working tree; a verified commit with tracked `docs/plans/*.md` and no `docs/plans.md` reports `unavailable` (`unreadable`) rather than empty.
- `maySee` restricts `hub:*` sections to `"pc"` sessions only; `SavedData` never persists them in browser storage, and no cross-machine or receiver feed reads them.
- `firstSeenAt` is derived strictly from bounded offline first-parent `--diff-filter=ADT` path history (reading blobs only for possible non-exact renames) and fails closed to `null` on uncheckable renames, shallow clones, passed limits, or history read errors while keeping plans visible.
- `parsePlans` exposes `unreadableSlices` for every omitted slice so downstream Hub views can tell whether all slices of a plan were read.

### Slice 2: Open a project's Hub

- **Status:** merged in #396
- **Depends on:** Slice 1
- **Merge:** on green

Added the PC-only `/hub?project=<id>` route and **Hub** tab (`app/client/hub/`, `app/client/frame/links.ts`, `app/client/shell/`), `useHub` store selector (`app/client/data/`), and synthetic `hub` demo fixture (`app/demo/hub.ts`, `app/demo/index.ts`) while leaving the landing page, Timeline, existing Dashboard views, receiver routes, and paired-device views unchanged.

Rules:

- `/hub` and the **Hub** tab are excluded from `RECEIVER_PARENTS`, `RECEIVER_SCREENS`, paired devices (`PAGE.isPhoneListener`), and narrow PC windows (`useIsPhone`), showing "The Hub opens on the PC in a wider window." with a link to Plans on paired or narrow PC sessions and "There is nothing at this address" on the receiver.
- Plans are read exclusively from Slice 1's `hub:<id>` section, ordered newest-first by `firstSeenAt` then `name`, with undated plans placed in a **Start date unknown** group ordered by `name`; live updates that leave `firstSeenAt` unchanged keep row order fixed.
- Open counts follow the Hub definition (`proposed`, `authorized`, `in progress` as `still open`, `at least` when `unreadableSlices > 0`), showing `left open in a replaced plan` for `superseded` plans and excluding those slices from the project open total.
- The page is strictly read-only, displays the verified `branch` and `commit` (`as last fetched`), links every plan (and any worktree version) to `/plan` with `project=<id>`, highlights `plan=<name>` in the URL, and surfaces explicit notices for stale reads, lost connection, incomplete history, unavailable plans, and empty projects.

### Slice 3: Expand a plan into waves

- **Status:** merged in #398
- **Depends on:** Slice 2
- **Merge:** on green

Added the open plan in the Hub (`app/client/hub/plan-waves.tsx`, `waves.ts`): a grid of its slices in waves with their pull requests, and exported `dependencyGraph` and `gitHubLink` from the Plans area. It reads only the Hub section, so the server, contracts and other views are unchanged.

Rules:

- A plan's title in the Hub opens and closes it in place and holds the choice in `plan=<name>`; opening from the closed Hub adds one history entry, moving to another open plan replaces it, and closing goes back. The link to the whole plan is **Read the plan** inside the open plan, and worktree links stay on the row.
- Waves are `dependencyGraph`'s columns for the plan, with its slices without a link in the first; slices that wait on each other share a wave with a warning.
- "Also waits for" lists only unmet prerequisites that the grid does not draw (another plan's slice, plain text or not found), and only on a `proposed`, `authorized` or `in progress` slice.
- A pull request number is a link only when the section holds an `https://github.com` address for it. The Hub builder passes no repository today, so numbers from the live section are plain text.

### Slice 4: Recent activity

- **Status:** merged in #399
- **Depends on:** Slice 2
- **Merge:** on green

Added recent activity from stored sessions and tasks to the Hub section (`app/shared/hub.ts`, `app/server/builder/hub-activity.ts`), a type filter held in the address (`type=plan|activity`, `app/client/frame/links.ts`), activity rows and their limits (`app/client/hub/activity-model.ts`, `activity.tsx`), and invented activity for Harbor's Hub (`app/demo/hub-activity.ts`).

Rules:

- `activity` is optional in the available Hub section and is built for every answer from the stored records, apart from the plans, which are read once for each state of Git; it writes nothing, and only the PC's Hub section carries it.
- A record that names a slice or plan of the commit is not activity, and neither is one that names a slice of a plan with unreadable slices; any other name shows as "Plan not found", and no name shows as "No plan recorded".
- A session that shares its session or run with a stored task is that task, so either one's link counts; the other sessions are grouped by session, and an item sits at its earliest recorded `startedAt` or in **Start date unknown**.
- The page calls these records incomplete history, never a one-off or an orphan, and suggests no plan.

### Slice 5: Show what was replaced or dropped

- **Status:** merged in #410
- **Depends on:** Slice 2
- **Merge:** on green

Added replacement statements to the Hub: the parser keeps the text after `superseded by`, the server resolves it from the Hub's commit (`app/server/builder/hub-replacements.ts`, the optional `replacements` list in `app/shared/hub.ts`), and the page marks plan rows, open plans and superseded slices (`app/client/hub/replacement-model.ts`, `replacement.tsx`).

Rules:

- A target resolves from a link with an anchor that names a slice, a link to a plan file without an anchor (the whole plan), `<plan>/<id>`, or `Slice <id>` of the same plan; several targets must all resolve, or none is used.
- A missing, ambiguous, outside or plain-text target, or one that is part of a loop, shows **Replacement unclear** with the text as written. In the loop check a plan leads on, to the targets and their plans, only when it is `superseded` or nothing was built from it, and a target in another plan that loops is unclear too.
- **Replaced** follows the plan's `superseded` state, **Nothing built** needs at least one slice, all read and each `not kept` or `superseded`, and **N of M slices replaced** counts only replacements that resolve.
- **No replacement recorded** appears in the open plan when no mark applies; nothing is read from prose, and `unreadable` or missing slices are never evidence.

### Slice 6: Show what relies on a plan

- **Status:** merged in #397
- **Depends on:** Slice 2
- **Merge:** on green

Added client-derived direct cross-plan dependency reach (`app/client/hub/dependency-reach.ts`, `app/client/hub/plan-reach.tsx`) to each Hub plan row from the existing PC-only `hub:<projectId>` section, showing dependent slice/plan/open counts, expandable links to dependent plans and slices, honest `"at least"` phrasing when any plan has unreadable slices, and an explicit plain-text exclusion note.

Rules:

- Direct cross-plan dependency reach is derived in the client (`computeHubDependencyReach`) from resolved `Depends on` targets in `hub:<projectId>` without extra requests or server changes, normalizing `<plan>/<id>` refs to `<plan>.md`, counting each dependent slice in another plan at most once, excluding open slices of `superseded` plans from `openCount`, and excluding same-plan dependencies, transitive chains, and plain-text items.
- Rows display `"No other plan depends on this"` only when every plan in the snapshot has `unreadableSlices === 0`; when any plan has unreadable slices, counts use `"at least"` wording, slice links show id, title, and state pointing to `/plan` (`defaultOnly`), and details note that only resolved links to a slice are counted.

### Slice 7: Plans state replacement and reach

- **Status:** merged in #413
- **Depends on:** Slice 5, Slice 6, and upshot-5/5
- **Merge:** on green

Added three optional plan header lines, `Replaced by`, `Retired` and `Affects`: the parser and `plans check` read and validate them (`app/server/plan-tools/plan-status.ts`, which also resolves slice replacements now), the PC-only Hub section carries them (`app/shared/hub.ts`, `app/server/builder/hub.ts`), and the Hub shows them on plan rows and open plans (`app/client/hub/`). Planning guidance asks whether a new plan replaces an earlier one.

Rules:

- `Replaced by` holds only links to other plans or their slices, on a `superseded` plan; `Retired` gives a reason on a `complete` plan; a loop, through these lines and the replaced slices of superseded or nothing-built plans, fails the check.
- One graph in `planReplacements` resolves header lines and superseded slices for both the check and the Hub.
- `Affects` names are split at commas and must be under the index's `## Areas`; an index without areas fails the line.
- The new lines count only among the header lines under Status; below the first level-two heading they are prose.
- In the Hub the header line names the successor first; a plan that only its slices name is shown beside it. Without a declared area a row says "Affected areas not recorded".

### Slice 8: Color by area

- **Status:** merged in #412
- **Depends on:** Slice 2 and upshot-5/5
- **Merge:** on green

Added a **Color by: Type | Area** choice to the Hub and each open plan's ancestry (`app/client/hub/area-model.ts`, `area.tsx`). The Hub section now also carries the areas the index declares and each plan's `area` and `follows` (`app/shared/hub.ts`, `app/server/builder/hub.ts`, `declaredAreas` in the plan tools), with invented values for Harbor (`app/demo/hub-areas.ts`).

Rules:

- The choice starts at type, is kept in the browser (`upshot.hub-color`, removed at sign-out) and is offered only when the commit's index declares areas; without it color stands for type, whatever the browser remembers.
- In area mode each plan row shows its area's name beside the color, and a plan with no declared area says **No area** in a neutral color. Colors follow the index's order and repeat after six (`--color-area-1` to `6`); recent activity stays neutral.
- **Follows** and **Followed by** appear in the open plan, whether or not areas are declared. They are ancestry only and never mark a plan replaced; a predecessor the commit lacks is named as such.

### Slice 9: Show only what is still open

- **Status:** merged in #400
- **Depends on:** Slice 2
- **Merge:** on green

Added a **Still open** choice to the Hub (`app/client/hub/still-open.tsx`, `still-open-model.ts`), held in the address as `still=open` and off at first, with a line that says what it hides. The existing `show` parameter, the plan pickers, Graph, List and Board are unchanged.

Rules:

- **Still open** keeps a plan with a `proposed`, `authorized` or `in progress` slice, or with a slice that could not be read, in the timeline's order with its undated group. A replaced (`superseded`) plan is always hidden, as are plans with no slices.
- While the choice is on, recent activity, its limits and the type filter are hidden whatever `type` names. The address keeps `type` for when the choice is turned off, and **Show everything** clears both.
- Opening or closing a plan's waves keeps the choice. The header totals and dependency reach still count every plan.

### Slice 10: Keyboard shortcuts

- **Status:** proposed
- **Depends on:** Slice 3
- **Gates:** the owner confirms the keys, where they work and how they are found

**Outcome** A person moves through the Hub without a mouse.

It moves through the rows and grids of Slices 2 and 3. Proposed: `J` and `K` to move, `Enter`
to open, `Esc` to close, and `/` to filter. `N` is reserved for starting work and does nothing
before Slice 16. No key acts while the person types, with a modifier held, or against a screen
reader's own keys. Every action also stays reachable by Tab.

**Verify** Journeys cover typing in a field, an open panel, a modifier key, and focus after
closing.

### Slice 11: Keep one-offs

- **Status:** proposed
- **Depends on:** Slice 4
- **Gates:** the owner settles what is stored, for how long, how a project keeps its identity
  when its folder moves, and what stays private; the 5.0 hub design names the one owner of
  session records

**Outcome** Work that enters the Hub leaves a durable record, whether or not it becomes a plan
(Decisions 1 to 3).

It adds a type to the timeline and filter of Slice 4. Proposed, for the gate to confirm:

- A new area in the app's existing database holds the item: a title, a kind, the project, its
  start and a reference to the session. It holds no transcript or prompt.
- [upshot-5/6](upshot-5.md#slice-6-session-ledger) proposes a session ledger in the run files.
  That ledger owns what a session is doing. This record owns that the work existed and where it
  belongs. Neither copies the other.
- A project's id today is a hash of its folder path, so moving the folder would orphan its
  records. A durable id comes first.
- Capture asks for no plan and no type beyond the default. Existing observations can suggest
  items, but are never turned into records without the person.

**Verify** Tests cover a restart, a moved project, removal of a project, retention, two writers
and an older database. A capture survives after its session record is gone.

### Slice 12: Associate and reconcile

- **Status:** proposed
- **Depends on:** Slice 11
- **Gates:** the owner approves the layout and the wording of each choice

**Outcome** A person can attach a one-off to a plan, keep it as a one-off or dismiss a
suggestion (Decisions 2 and 3).

It changes the records of Slice 11. An attached item keeps its place in the timeline and links
to its plan, and the plan links back. The person can always pick an item from recent activity.
The Hub suggests one only when the evidence about its links is complete, and shows that
evidence. While it is partial, as the rule [above](#work-without-a-recorded-plan) says, there
is no suggestion. Every choice can be undone, and nothing is attached automatically.

**Verify** Tests cover partial evidence, which suggests nothing, a stated plan or slice, which
is never offered as an orphan, a renamed, replaced or removed plan, a repeated suggestion after
a dismissal, undo, and the same choice made in two windows.

### Slice 13: Archive

- **Status:** proposed
- **Depends on:** Slice 11
- **Gates:** the owner confirms what archiving hides and that it deletes nothing

**Outcome** A person can put an item out of the way and bring it back.

The choice needs the storage of Slice 11. It changes only what the Hub shows. It edits no plan
and says nothing about whether the plan is outdated.

**Verify** Tests cover archive, return, an archived plan that others rely on, and a link to an
archived item.

### Slice 14: Read the end of a thread

- **Status:** proposed
- **Depends on:** Slice 2
- **Gates:** T3 offers a supported production command that reads a bounded end of one local
  thread; the owner decides that the Dashboard may show it and which details it includes

**Outcome** A person sees a thread's last messages beside the work it belongs to.

It opens from a row of Slice 2. It reads one thread at a time, on request, after matching the
environment, project and thread as local T3 sync does. Messages are not stored or shared with
another device. `AGENTS.md` and `PRIVACY.md` name the new command.

**Verify** Tests cover a foreign, removed and very long thread, a changed server, a timeout and
a message that contains a path or markup.

### Slice 15: Reply in a thread

- **Status:** proposed
- **Depends on:** Slice 14
- **Gates:** T3 offers a supported production command that sends one message to one local
  thread; the owner decides separately that the Dashboard may write

**Outcome** A person answers a thread from the Hub.

It needs the messages of Slice 14, so that the person sees what they answer. A question asked
through the inbox keeps its existing path in Needs you, and the Hub links to it. A permission
request is never answered here: the Hub links to T3. A message is sent once, and an uncertain
result is shown as uncertain.

**Verify** Tests cover a double press, a lost response, a thread that moved on, a permission
request and a draft after a failure.

### Slice 16: Start work from the Hub

- **Status:** proposed
- **Depends on:** Slice 11
- **Gates:** T3 offers a supported production command that starts one thread in one project; the
  5.0 hub design settles who may start work; the owner approves the control

**Outcome** A person starts an exploration, a fix or a plan from the project's Hub.

It records the item with Slice 11 before it launches, so a failed start leaves a record and not
an orphan. It grants no authority to build. Starting an authorized slice stays with the build
and the queue that 5.0 settles.

**Verify** Tests cover a double press, a failed launch, a launch with an unknown result, and a
request for a slice that is not authorized.

### Slice 17: Stop a run

- **Status:** proposed
- **Depends on:** Slice 2
- **Gates:** T3 offers a supported production command that stops one exact run; the owner
  approves the control

**Outcome** A person stops one run from the Hub, and sees whether it stopped.

It acts from a row of Slice 2. It names the thread and run before it acts, and refuses when the
run changed. Stopping deletes nothing and closes no pull request.

**Verify** Tests cover a run that ended first, a new run in the same thread, and no answer.

### Slice 18: Merge a pull request

- **Status:** proposed
- **Depends on:** Slice 3 and upshot-5/4
- **Gates:** a supported host capability merges only at an exact commit; the owner decides that
  the Dashboard may merge and which approval it needs

**Outcome** A person merges an approved pull request from its slice.

It acts from a slice of Slice 3 and follows the rules of
[upshot-5/4](upshot-5.md#slice-4-merge-only-the-cleared-commit): only the cleared commit, with
every check and hold read again. The button is not an approval of anything the person did not
see named. If this repeats what the merge owner already does well, the slice is dropped.

**Verify** Tests cover a push after clearance, a hold, a failed check, a lost response and a
host that cannot enforce the commit.

### Slice 19: The Hub on a phone

- **Status:** proposed
- **Depends on:** Slice 3
- **Gates:** the owner approves a phone layout; the owner decides whether a paired phone may read
  the Hub section, all of it or named facts only

**Outcome** A paired phone opens the Hub of a project on its PC.

It lays out the rows and grids of Slices 2 and 3. It replaces the message that Slice 2 shows on
a paired device. Phones cannot read the Hub section before this slice. A fact that the decision
withholds is shown as unknown: without the first appearance a plan is undated, and `startedAt`
does not stand in for it.

**Verify** Journeys cover 320, 390 and 430 px, large text, Back, and the PC away. Stream tests
prove that a phone gets only what the decision allows, in the first set and after a change.

### Slice 20: The Hub on the private receiver

- **Status:** proposed
- **Depends on:** Slice 19
- **Gates:** the owner decides which Hub facts may leave the PC, and approves the disclosure

**Outcome** A paired viewer opens the Hub through the receiver.

It reuses the phone layout of Slice 19. Dates, pull requests, replacement and reach are not in
today's feeds, so each needs a negotiated field, a permission and a stated lifetime. A receiver
without them says what is missing and never shows a guess.

**Verify** Tests cover an older source and receiver, a withdrawn permission, expiry and two
sources that disagree.

### Slice 21: Small accuracy fixes found in review

- **Status:** proposed
- **Depends on:** Slice 6, Slice 7, and Slice 9

**Outcome** Three rare cases in the Hub read correctly. Each was found by review of a merged
slice and left unfixed.

- A slice of an active plan that wrongly names its own plan as its replacement makes other
  plans' valid links into that plan read "Replacement unclear". Found in the review of
  [#410](https://github.com/octadecimal/upshot/pull/410).
- The details under "Relied on by" list slices of a replaced plan without saying that the plan
  was replaced, beside a count that leaves them out. Found in the review of
  [#397](https://github.com/octadecimal/upshot/pull/397).
- **Still open** counts a plan whose readable slices are all done, but which has a slice that
  could not be read, as "still open" without saying the count is not certain. Found in the
  review of [#400](https://github.com/octadecimal/upshot/pull/400).

**Verify** A test covers each case, and replacements between active plans still resolve.

## Considered and set aside

- **Replacing the Dashboard with the Hub.** Decision 7 keeps both.
- **Marking plans outdated from Git.** How much of a plan's change survives in today's files is
  only a research candidate. Survival for each file misses a rewrite inside it, some pull
  requests cannot be tied to a slice, and counting areas needed a map made by hand. It may
  return as an optional description beside the explicit evidence, once it can state which pull
  requests it attributed, how much it covered and what it cannot see. It would never decide
  that a plan is current or outdated.
- **A reach score or a "far-reaching" label.** Any threshold would be a guess. The facts behind
  it are clearer.
- **Placing items by last activity.** Rows would move, against Decision 4.
- **Adding the Hub's facts to the project section.** Phones read that section, and its plans can
  come from the working tree.
- **Correcting "open" in the existing Dashboard.** It would change views that Decision 7 keeps.
- **Finding one-offs in commit messages.** upshot-5/12 is to be the one reader of delivery
  history. A commit also does not show when work started or that it was a one-off.
- **A page across all projects.** The entry point is one for each project (Decision 1). It can
  be planned once several Hubs are in use.
- **Dependency lines in the grid.** Decision 5 leaves them out. Graph still draws them.

## Risks

- **An address or a stream could expose the Hub on another device.** The receiver copies every
  local screen by default, and Slice 2 excludes the Hub by name. Hiding the page alone would
  not protect the data, so Slice 1 also keeps the section from every phone session.
- **The Hub and the Dashboard can show different plans.** A checkout with local changes differs
  from the default branch. The Hub names the commit it read.
- **A history read could time out and every plan lose its date.** The page then says so and
  shows one undated group. It does not put other dates in their place.
- **Explicit evidence is sparse at first.** Most old plans will say "No replacement recorded".
  Slice 7 asks when a plan is written, which is when somebody knows the answer.
- **Recent activity could pass for a full history.** Slice 4 states its limits. Only Slice 11
  keeps one.
- **Two records of one session could drift apart.** Slice 11 stays gated until 5.0 names one
  owner.
- **Built files are near their size limit.** `dist/library.mjs` is 255,865 of 262,144 bytes. A
  slice that adds to the server library reports the size of a fresh build, so that a release is
  not the first to find out.
- **The gated slices could go stale.** They cannot start, and a plan pull request updates each
  one before it removes the gate.
