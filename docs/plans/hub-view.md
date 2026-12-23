# Hub view

**Status:** proposed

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
- **"Open" counts the wrong slices.** The plan picker and `planProgress` in
  `app/client/plans/slices.ts` count every slice that is not merged. That includes
  `not kept` and `superseded` ones, which nobody will build.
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
data. Slices 4 to 6 add to it independently.

### Where it lives

- The Hub is a page of the existing app at `/hub?project=<id>`, with a **Hub** tab, behind
  the existing sign-in. The landing page, the Timeline and the setting for a project's first
  view stay as they are.
- It is always about one project. Without one it asks which, and never picks for the person.
- It opens only on the PC's own page at first. `RECEIVER_PARENTS` and `RECEIVER_SCREENS`
  copy every local screen, so a new address reaches the receiver unless it is left out on
  purpose. Slice 2 leaves it out and tests that.
- `plan=<name>` in the address opens that plan, so a link and the Back button work.

### One source for plans, states and dates

The Hub reads the project section that the app already sends, and parses no plan itself. The
server fills that section from one plan parser and one history reader. When
[upshot-5/12](upshot-5.md#slice-12-merged-slices-and-plan-dates-from-git) and
[upshot-5/13](upshot-5.md#slice-13-the-dashboard-shows-the-same-states) replace those readers,
the Hub follows without a change. If they merge first, Slice 1 takes its date from them.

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

### Outdated plans

Only an explicit, valid statement says that a plan was replaced or retired (Decision 10). The
Hub shows the statement and links to its source. Everything else is "No replacement
recorded", which means neither current nor obsolete.

| Signal | How it is used |
| --- | --- |
| Plan state `superseded`; a slice `superseded by` a link that resolves | Evidence of replacement |
| Every slice `not kept` or `superseded` | Evidence that nothing was built from the plan |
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
so that color never carries the meaning alone. Types start as Plan and Unlinked activity.
One-off joins them once something records one.

### Actions on T3 threads

Today the server may run two fixed commands against the local T3 installation: a thread list,
and one thread with no messages (`app/server/programs/t3.ts`). The tools an agent has in its own
session give the Dashboard no authority. Reading, replying, starting, stopping and merging are
therefore separate slices. Each waits for a narrow command that T3 supports in production and
for the owner's decision on that action alone. Permission requests stay in T3.

### Order of the builds

| Can start | Slices |
| --- | --- |
| At once, together | 1, 9 |
| After one round | 2 (after 1) |
| After two rounds, together | 3, 4, 5, 6 (each after 2) |
| After 5.0's areas | 8 (2, upshot-5/5), 7 (5, 6, upshot-5/5) |
| Gated | 10, 11, 12 (11), 13 (11), 14, 15 (14), 16, 17, 18, 19, 20 |

**Shared files.** The others add to these in modules of their own.

- `app/client/frame/links.ts` and `app/client/shell/`: Slice 2 owns the new address and tab.
- `app/client/hub/`: Slice 2 creates it. Slices 3 to 6 each add a module.
- `app/shared/project.ts`: 1, then 5, then 7.
- `app/server/library/plan-history.ts`: Slice 1, until upshot-5/13 moves the reader.
- `app/server/plan-tools/plan-status.ts`: 5, then 7. Slices 5, 10 and 22 of 5.0 also change it.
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
| A phone layout, and what may leave the PC | Slices 19 and 20 |

## Slices

### Slice 1: Plan start dates that last

- **Status:** proposed

**Outcome** The project section says when each plan first appeared on the default branch, or
that this is unknown.

The slice covers:

- A nullable `firstSeenAt` on each plan, from the first-parent history that
  `plan-history.ts` reads. It is the time the plan landed. `startedAt` keeps its meaning, and
  existing views do not change.
- Finding the first appearance from added paths, without needing the plan's text, so the text
  limit no longer costs the oldest plans their dates. Listing every added and removed plan
  here took 0.06 seconds. The search keeps a limit and a deadline of its own.
- A renamed plan keeps its date where the reader recognizes the rename today. When a rename is
  possible but cannot be checked, the date is unknown. A plan that was deleted and added again
  dates from its return, as now.
- A shallow clone, a missing default branch, a passed limit or a failed read gives null.
- No feed to the receiver or another machine carries the field. A saved browser copy without
  it still opens.

**Verify** Tests cover squash and merge commits, a rename with and without readable text, a
plan added again, a malformed first version, a shallow clone, each limit, and an authorization
older than a known first appearance. A history larger than the text limit keeps its oldest
date. The existing `startedAt` tests pass unchanged.

### Slice 2: Open a project's Hub

- **Status:** proposed
- **Depends on:** Slice 1

Mockup: [Hub study, revision 9](mockups/hub-view/2.html)

**Outcome** A person opens the Hub of one registered project on the PC and sees all its plans
in one timeline, newest first (Decisions 1, 4, 6, 7 and 9).

**Changes for members** The PC's Dashboard gets a **Hub** tab. Everything else stays where it
is.

It needs Slice 1's field to place a plan. The slice covers:

- The address, tab and project choice under [Where it lives](#where-it-lives). An unknown or
  removed project gives the existing message, never another project's data.
- One row for each default-branch plan: type, title, first appearance, state, how many slices
  merged and how many are [still open](#what-still-open-means). A version in another worktree
  opens in Plan.
- Order by `firstSeenAt`, then name. A live update changes a row in place and never moves it,
  unless its first appearance itself changed. Undated plans follow the rule
  [above](#where-an-item-sits).
- Links to the plan, always with the project in the address. The page has no control that
  changes anything and sends no request of its own.
- The existing notices for saved, stale, partial, unavailable and missing plans, and for a
  checkout behind its default branch. The page never calls data fresh by its own judgment.
- A receiver page and its demo show no tab, and `/hub` there is an unknown address. A paired
  device shows no tab either, whatever its width. There, and in a PC window at phone width,
  the address says that the Hub opens on the PC in a wider window, and links to Plans.
- An invented project in the demo with a long plan, a finished, a replaced and an undated
  plan, one with no slices and one that contradicts itself.

**Verify** Unit tests cover order, ties, undated plans, every state in the table and an update
that moves nothing. Journeys cover the tab, a link to one project, a switch of project, a
removed project, each notice and Back, by keyboard and in both themes. Separate receiver and
paired-device journeys prove that neither a tab nor a typed address opens the Hub. The landing
page and Timeline journeys pass unchanged. The pull request shows the page and the mockup at
728 px, and the page at 1280 and 1920 px.

### Slice 3: Expand a plan into waves

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** A plan opens in place to a grid of its slices in waves, with their pull requests
(Decision 5).

It needs the row that Slice 2 draws. Slice 2's mockup shows both. The slice covers:

- [Waves](#waves) from the existing `dependencyGraph`, exported through its area's entry file.
  The Hub adds no third way to compute depth.
- Each slice with its id, title and state. It links to the slice in its plan, and to each pull
  request that the plan records. Without one it says that the plan names no pull request.
- Prerequisites outside the plan, in plain text or not found stay on the slice as "Also waits
  for". They never change its wave. A prerequisite that was `superseded` or `not kept` still
  counts as unmet, as in the plan commands.
- Slices that wait on each other share a wave with a warning that names them.
- A notice when the plan check could not read every slice, because the grid is then
  incomplete.

**Verify** Tests cover a chain, a diamond, independent slices, a cycle, a dependency on
itself, free text, another plan's slice, a missing one, a superseded one and a malformed
slice. The waves match the columns in Graph for the same plan. A plan with 33 slices fits at
728 px without scrolling sideways.

### Slice 4: Recent unlinked activity

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** Recent work that belongs to no plan appears in the same timeline, and a filter
shows one type at a time (Decisions 2 and 4).

It needs the timeline of Slice 2. The slice covers:

- Sessions and tasks in the project section that name no known slice, shown as **Unlinked
  activity** at their earliest recorded start. Without one they join the undated group.
- Honest limits. These are observations, not kept records: Upshot keeps at most 200 finished
  sessions for each run file, and one not seen for seven days counts as ended. The page says
  that older activity may be missing. It never calls an item a one-off, because nobody has
  said that it is one.
- A planning or review task without a slice keeps its role as its label.
- The filter in the address, with a count for each type and a clear way back to all.

**Verify** Tests cover an unknown slice, a missing start, two attempts of one session, a
planning task, partial coverage and an item that ages out. Nothing is written.

### Slice 5: Show what was replaced or dropped

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** A person sees which plans were explicitly replaced or never built, and where the
work went (Decisions 8 and 10).

It needs the row of Slice 2. The slice covers:

- The target of a slice's `superseded by`, which the parser drops today. It resolves by the
  rules of `Depends on`. A target that is missing, plain text or part of a loop shows as
  "Replacement unclear", with the text as written.
- For a plan: "Replaced" when its state is `superseded`, with the plans that its slices name.
  "Nothing built" when every slice is `not kept` or `superseded`. "2 of 7 slices replaced"
  when only some are. The first two can apply together. Otherwise the details say "No
  replacement recorded".
- No reading of prose. A `superseded` plan whose slices name nothing links to its own text,
  until Slice 7 gives it a line.
- Replaced plans stay in place and are quieter, not hidden.

**Verify** Tests cover every row of the table under [Outdated plans](#outdated-plans) that
exists today, a chain of replacements, a loop, a missing file and plain text. An old plan
without evidence never reads as current or outdated. In this repository,
`timeline-redesign` shows `dashboard-4` as its replacement.

### Slice 6: Show what relies on a plan

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** A person sees which other plans depend on a plan before changing or retiring it
(Decisions 8 and 10).

It needs the row of Slice 2. The slice covers:

- "Relied on by 4 slices in 2 plans, 1 still open", with links to them. Only direct
  dependencies count, so a long chain does not inflate the number.
- "No other plan depends on this" when every plan was read. When some slices could not be
  read, the count says "at least". The details say that dependencies in plain text are not
  counted.

**Verify** Tests cover no dependents, several slices of one plan, closed dependents, a
dependency inside the plan, an unreadable plan and plain text.

### Slice 7: Plans state replacement and reach

- **Status:** proposed
- **Depends on:** Slice 5, Slice 6, and upshot-5/5

**Outcome** A plan can name its successor, say that it was retired and list the areas it
affects. The check validates each statement and the Hub shows it (Decision 10).

**Changes for members** Plans accept three more optional header lines. Existing plans still
pass.

It adds to the header format and the area list that upshot-5/5 introduces, and shows its
result where Slices 5 and 6 draw theirs. The slice covers:

- `**Replaced by:** <links>` on a `superseded` plan. Each link must resolve to another plan or
  its slice, and a loop fails the check. A `superseded` plan without the line still passes.
- `**Retired:** <reason>` on a `complete` plan whose result was removed with no successor.
- `**Affects:** <areas>`, each one from the index's `## Areas`. A name that is not there fails
  the check, so a typing error cannot become a new area.
- One question in planning: whether the new plan replaces an earlier one. If so, the plan
  names the edit to the older file, as upshot-5/5 allows.
- An explicit line wins over what Slice 5 derived. A disagreement shows both.

**Verify** Tests cover each line in each plan state, a loop, a missing plan, an unknown area,
an index without areas and older plans. The pinned command still passes here. A planning
scenario covers a plan that replaces another.

### Slice 8: Color by area

- **Status:** proposed
- **Depends on:** Slice 2 and upshot-5/5

**Outcome** A person can switch the timeline's color from type to area, and see which plan
another one follows (Decision 6).

It needs the areas and `Follows` that upshot-5/5 adds. The slice covers:

- A toggle, off by default and remembered in the browser. Each area also shows its name. A
  plan without one says "No area" in a neutral color. A project without areas has no toggle.
- "Follows" and "Followed by" links in a plan's details, worded as ancestry.

**Verify** Tests cover no areas, one plan without an area, more areas than colors and a
followed plan that is still open, which does not read as replaced. Color is never the only
cue.

### Slice 9: Count only open work as open

- **Status:** proposed

**Outcome** The plan picker, Graph and plan progress count only slices that somebody may still
build.

**Changes for members** "Open" counts go down where slices were dropped or replaced. A plan
with nothing left to build no longer counts as open.

The slice covers:

- The [same rule](#what-still-open-means) in the local and receiver plan pickers and in
  `planProgress`, through the existing `isClosed`. The Hub shows its count below that picker,
  so the two should agree. Neither has to wait for the other.
- "Merged" totals and the setting that hides merged slices keep their meaning.

**Verify** Tests cover each state, a plan with only merged and superseded slices, one with only
dropped slices, and Graph across all plans.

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
to its plan, and the plan links back. Recent unlinked activity is offered as a suggestion with
the evidence for it. Every choice can be undone, and nothing is attached automatically.

**Verify** Tests cover a renamed, replaced or removed plan, a repeated suggestion after a
dismissal, undo, and the same choice made in two windows.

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
- **Gates:** the owner approves a phone layout

**Outcome** A paired phone opens the Hub of a project on its PC.

It lays out the rows and grids of Slices 2 and 3. It replaces the message that Slice 2 shows on
a paired device, and adds no data that the device cannot read today.

**Verify** Journeys cover 320, 390 and 430 px, large text, Back, and the PC away.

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
- **Finding one-offs in commit messages.** upshot-5/12 is to be the one reader of delivery
  history. A commit also does not show when work started or that it was a one-off.
- **A page across all projects.** The entry point is one for each project (Decision 1). It can
  be planned once several Hubs are in use.
- **Dependency lines in the grid.** Decision 5 leaves them out. Graph still draws them.

## Risks

- **An address could expose the Hub on another device.** The receiver copies every local screen
  by default. Slice 2 excludes the Hub by name and tests both listeners.
- **A history read could time out and every plan lose its date.** The page then says so and
  shows one undated group. It does not put other dates in their place.
- **Explicit evidence is sparse at first.** Most old plans will say "No replacement recorded".
  Slice 7 asks when a plan is written, which is when somebody knows the answer.
- **Unlinked activity could pass for a full history.** Slice 4 gives it another name and states
  its limits. Only Slice 11 keeps one.
- **Two records of one session could drift apart.** Slice 11 stays gated until 5.0 names one
  owner.
- **Built files are near their size limit.** `dist/library.mjs` is 255,865 of 262,144 bytes. A
  slice that adds to the server library reports the size of a fresh build, so that a release is
  not the first to find out.
- **The gated slices could go stale.** They cannot start, and a plan pull request updates each
  one before it removes the gate.
