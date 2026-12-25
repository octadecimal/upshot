# Hub view

**Status:** active
**Area:** Dashboard
**Follows:** [Restore Dashboard and enrich Companion](dashboard-restore.md)

Proposed on Dec 23, 2026 from a design study of one page for each project. Slices 1 to 9 built
the page, which only reads. Merging the revision of Dec 24, 2026 authorizes Slices 14, 15, 16, 22
and 23, which add starting, reading and answering threads. This is the Dashboard screen that
[Upshot 5.0](upshot-5.md#considered-and-set-aside) left to a plan of its own. Of
[the 5.0 hub](upshot-5.md#the-hub) it settles only the entry point (Decision 21). It removes
none of the gates on scheduling.

[Planning index](../plans.md)

**Goal** A person opens one page for a project and sees everything that was started there,
newest first: what it was, how far it came, what replaced it and what depends on it. They start
new work there and answer the threads that do it. Later, work that never became a plan is kept
there too.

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
- **The built Hub only reads.** After trying it the owner said: "Seems like we're missing some
  stuff, like starting a new thread via the hub?" and "It was in our mockups" (Dec 24, 2026).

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
   No phone layout is confirmed (user, Dec 23, 2026). Decisions 12, 14 and 15 replace its
   controls for steering, stopping and merging.
10. How to recognize outdated and far-reaching plans is delegated to the planner: "Do what
    you think is the best, least-brittle, long-term solution" (user, Dec 23, 2026).
11. Typing in the box and pressing Enter starts a thread. Threads started this way run with full
    access (user, Dec 24, 2026).
12. A person opens a thread to read its latest messages, to reply, or to answer its question
    (user, Dec 24, 2026).
13. "Build this slice" fills the box with a build request for that slice. The person presses
    Enter (user, Dec 24, 2026).
14. "Tested, merge" is sent as a reply to the thread that owns the pull request (user, Dec 24,
    2026).
15. Stopping is a link to T3 Code, because T3 has no command for it (user, Dec 24, 2026).
16. The automatic build queue of 5.0 stays out of this (user, Dec 24, 2026).
17. These actions come in one plan pull request. When the owner approves it, it merges and the
    build starts (user, Dec 24, 2026).
18. The Hub remembers only the threads it started: title, kind, time and result. That is not all
    of Slice 11 (user, Dec 24, 2026).
19. Last messages are shown on request and not stored. Permission requests stay in T3 (user,
    Dec 24, 2026).
20. The separate slices for stopping (17) and merging (18) are dropped. Stopping waits until T3
    has a command for it (user, Dec 24, 2026).
21. The 5.0 hub's entry point is settled: "durable state, a single entry point -- it doesn't
    always have to lead into a plan. But I do like the idea of orphan threads being reconciled"
    (user, Dec 22 and 23, 2026). Told that the 5.0 plan still called its design unsettled, the
    owner said "It should be" (Dec 24, 2026). Scheduling is not settled.

## Proposed design

Everything from here to the slices is proposed, not decided.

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
so that color never carries the meaning alone. Types start as Plan and Recent activity. Slice 14
adds Threads. One-off joins them once Slice 11 records one.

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
session give the Dashboard no authority.

Slices 14, 15 and 16 were gated on a supported T3 command and on the owner's decision about each
action. Both have come: Decisions 11 to 14, and the commands of T3 Code 0.1.17. The facts below
come from its documentation, its help and its installed code. No thread was started to test them.

| Command | What it does | What follows for the Hub |
| --- | --- | --- |
| `t3 thread list --project <root> --json` | Gives each thread's title, state, start, link and pull requests, but no branch | It is the source of the Hub's thread rows. It cannot tie a thread to a slice |
| `t3 thread show --messages N --json` | Gives the last messages. It counts pending requests, and by its code also gives the ids of pending questions, but no question text or choices | The page cannot draw the question's buttons |
| `t3 thread start <project> - --json` | Reads the message from stdin and prints the new thread's id. It always runs with full access, unless an administrator's policy caps it | It takes no request id, so a lost answer must never lead to a second start |
| `t3 thread send <thread> - --json` | Queues the message for the next turn. If one question is pending, the message answers it. If several are, or the answer does not fit, it sends nothing | One field replies and answers. It never interrupts and cannot approve a permission request |

Two more facts shape the slices:

- A failure gives only an exit code. The reason is in the error output, which Upshot does not
  read because it can hold anything. So a start is "not started" only when a check before the
  launch failed.
- T3 puts a line before each message that these commands send: it "came through T3 Code's tools,
  not from the user typing in this chat". Upshot's rules accept a merge approval or a pick of a
  slice only as the person's own words. A bare "Tested, merge" could therefore be refused.

#### A choice that merging settles

**A press in the Hub counts as the person's own words, when the thread can check it.** Without
this, Decisions 13 and 14 would end in the thread asking again. So for "Build this slice" and
"Tested, merge", Slice 23 has the server add a code to the message and keep a record that a command
can look up. The rules then accept that record for the slice or pull request it names, and nothing
else. This keeps an agent's message from passing as the person's. It does not stop a hostile
program that runs as the same user, and neither does anything else in Upshot today. An inbox
reply still approves no merge.

#### One switch, off at first

The actions get a switch of their own. Local T3 sync throws away titles and messages. The actions
show both, and start agents that may change anything on the PC. Agreeing to one is not agreeing
to the other, and either works alone.

- It is off by default, because other members use this plugin too. The Hub shows it where the box
  goes, and one press turns it on or off. With it off, no control for threads appears.
- Its text names everything from the first slice, so that no later slice widens it: start threads
  with full access, show the project's threads and their messages, and send replies and approvals.
- It is kept in a private file on this PC, like the one for sync. Every route reads it each time.

#### Rules for every action

- **Only the PC's own page.** The routes serve only a signed-in session of the PC listener. The
  checks in `app/server/http/checks.ts` apply unchanged. No phone, receiver or feed gets a route,
  a record, a title or a message.
- **Matched before each write.** The server checks the running T3 server and its environment as
  `app/server/t3-sync/reader.ts` does, then lists the project's threads. A thread must be in that
  list. The page names it by a hash, and never sends a command, a path or a T3 id.
- **Text travels on stdin.** No shell is used, and no text of a person or thread reaches a log.
  Only a new thread's title is an argument.
- **One press, one write.** Each press has an id that never runs twice. A project starts one
  thread at a time, and a thread takes one reply at a time. Another press meanwhile is refused at
  once, and its text stays in the page.
- **No long request.** The page gives up on a request after 10 seconds. A read ends within 8. A
  start or a reply is accepted at once, runs in the server, and the page asks for its result by the
  press's id. That also settles a lost acceptance. If the same run of the server does not know the
  id, the press never arrived. The page says "not sent", and a new press can reuse the id safely.
- **A stop leaves nothing open.** When the server stops, it ends a running start or reply and
  records the result as unclear before the database closes. If it could not, the server marks a
  start that was still running as unclear when it next opens.
- **An unclear result is shown as unclear.** Nothing is sent or started again without a press.
- **The demo pretends.** It uses an invented T3 behind the same interface, which can also be
  closed or go quiet. It cannot reach the real one.

#### The approved mockup

Revision 10 is the approved mockup for the box and an opened thread. It is saved for Slices 14,
15 and 16. [Revision 9](https://github.com/octadecimal/upshot/blob/aa600b1d/docs/plans/mockups/hub-view/3.html),
at commit aa600b1d, still shows where "Build just this slice" sits. The build differs here:

| In the mockup | Built instead | Reason |
| --- | --- | --- |
| Revision 9 steers a running thread | A message waits for the next turn | T3's command only queues |
| Revision 9 stops a run | A link opens the thread in T3 | Decision 15 |
| Revision 9 offers a merge in a slice, once checks pass | "Tested, merge" in the opened thread, with no claim about checks | Decision 14. The Hub knows neither the checks nor which thread works on an open slice |
| Revision 10 shows a question with its choices as buttons | The last messages, a field for the answer, and a link to T3 | T3's command gives neither |
| Revision 10 keeps the text of a failed start | The open page keeps it. After a reload only the title is left | The record holds no message (Decision 18) |

#### How the owner tests it

The demo shows every state but starts nothing. No slice commits `dist/`, so the installed
Dashboard does not have the change either. For a real start before the merge:

- Run a fresh build of the branch with a temporary home folder, and `T3CODE_HOME` set to the real
  T3 folder. With the real home, the new database area would make the installed release refuse
  its own data file.
- Register a throwaway repository there that is also a project in T3 Code.
- Open the page only on that PC. Never share this build over a network or through a relay,
  because whoever opens it can start agents with full access.

### Order of the builds

Slices 1 to 9 are merged. The next build is Slices 14, 15, 16, 22 and 23.

| Can start | Slices |
| --- | --- |
| At once | 14 |
| After one round | 16 (after 14) |
| After two rounds, together | 15 and 22 (each after 16) |
| Last | 23 (after 15 and 22) |
| Proposed, not authorized | 21 |
| Gated | 10, 11, 12 (11), 13 (11), 19, 20 (19) |
| Not built | 17, 18 |

**Shared files.** Slice 14 creates `app/server/t3-threads/` and `app/shared/hub-threads.ts` with
the switch, the matching and the invented T3, and owns the opened thread in `app/client/hub/`.
Slice 16 owns the box and the database area. The others add modules of their own.

**Sizes.** A module must stay under 262,144 bytes, and `dist/` already holds its 40 files.
`listener.mjs`, where the routes are registered, has 13,201 bytes left. A unit test fails a fresh
build that passes the size limit, but none counts its files. So Slice 14 regroups first: it joins
the `uri` and `pino` package modules (together 186,362 bytes) and uses the freed file for the T3
actions. Beside the size test it adds a check of the file count, with one shared limit. Each later
slice that changes the server reports the sizes of a fresh build. If one would pass the limit, it
regroups in `app/build/node.ts` and never raises a limit, which only the owner can do.

A slice that changes the server also updates `PRIVACY.md`, and one that adds a T3 command updates
the rule about them in `AGENTS.md`. Members get the actions with the next release.

### Still to be settled

| Question | Needed by |
| --- | --- |
| Which keys work, and where | Slice 10 |
| What is stored about work the Hub did not start, for how long, and which record owns a session | Slice 11 |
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

- An area in the app's existing database holds the item: a title, a kind, the project, its
  start and a reference to the session. It holds no transcript or prompt. Slice 16 keeps such a
  record, but only for threads that the Hub started. This slice extends it to other work and
  does not add a second one.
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

- **Status:** authorized on Dec 24, 2026
- **Depends on:** Slice 4
- **Merge:** after testing
- **Risk:** security, data
- **Touches:** `app/server/t3-threads/**`, `app/server/t3-sync/**`, `app/server/programs/**`,
  `app/server/listener/**`, `app/shared/hub-threads.ts`, `app/client/hub/**`,
  `app/client/frame/links.ts`, `app/demo/**`, `app/build/**`, `app/tests/**`,
  `tests/built_files.py`, `tests/size_budgets.json`, `tests/test_package.py`, `AGENTS.md`,
  `PRIVACY.md`, `docs/work-dashboard.md`

Mockup: [Hub actions, revision 10](mockups/hub-view/14.html)

**Outcome** A person turns on T3 actions, sees the project's T3 threads in the Hub, opens one and
reads its last messages (Decisions 12 and 19).

**Changes for members** The Hub offers a switch for T3 actions, off at first. With it on, the
timeline also shows the project's T3 threads.

The slice covers:

- The switch, the matching, the invented T3 and the regrouped build that the design above
  describes. The switch's text says which actions are not built yet for as long as any is missing.
- Thread rows, straight from T3's list and not from session records, which rarely name a thread.
  They are the 50 newest, and any older one that works or waits. Each has its title, its state
  (working, answered or waiting on you) and its place by start. The page says when there are more.
- The list is read when the Hub opens, when its window comes to the front, after an action, and
  every 30 seconds while it is visible. It is stored nowhere. The type filter gets **Threads**, and
  **Still open** hides them.
- The switch and the threads also appear in a project whose plans are unavailable, above that
  message.
- The opened thread: its last six messages as plain text, who wrote each, and **Open in T3 Code**.
  The link comes from the list, so it is there even if the messages cannot be read. Only an address
  on `https://app.t3.codes/` is used. While the thread works, the link says it is also the way to
  stop it (Decision 15).
- A waiting thread. If T3 gives the id of a pending question, the page says "waiting on your
  answer". Otherwise it says that a permission request waits in T3 Code. The slice checks both
  against real threads. If they cannot be told apart, it says only "waiting on you".
- Messages that are too long or too slow to read. The page cannot tell these apart, so it says "not
  readable here" and links to T3.
- Messages stay in the open page's memory, and are gone when the thread is closed.

**Verify** Tests cover the switch being off, a phone session, another origin, a foreign, removed
and very long thread, a T3 server that changed during the read, a timeout, a message with markup or
a path, a link to another host, and a project with no plans. A test proves that the demo starts no
program and that no title or message is stored or logged.

### Slice 15: Reply in a thread

- **Status:** authorized on Dec 24, 2026
- **Depends on:** Slice 14 and Slice 16
- **Merge:** after testing
- **Risk:** security, concurrency
- **Touches:** `app/server/t3-threads/**`, `app/server/programs/**`, `app/shared/hub-threads.ts`,
  `app/client/hub/**`, `app/demo/**`, `app/build/**`, `app/tests/**`, `AGENTS.md`, `PRIVACY.md`,
  `docs/work-dashboard.md`

Mockup: [Hub actions, revision 10](mockups/hub-view/15.html)

**Outcome** A person replies to an opened thread or answers its question (Decision 12).

The slice covers:

- One field below the messages. The line under it says what Enter will do: send it for the next
  turn without interrupting, start a new turn, or answer the question.
- Answering without buttons. The person reads the question in the last messages, if the thread
  wrote it there, and answers in their own words. The page says that it cannot show the choices and
  links to T3 for them.
- Limits that the page states. T3 tells the thread that the message was not typed in its chat, so
  an approval may be asked for again there. A question asked through Upshot's inbox has no link to
  its thread, so the page points to Needs you in general. A reply queues behind a permission
  request and does not answer it.
- A check just before the send. If the pending questions are not the ones the page showed, nothing
  is sent and the person reads again. Otherwise a reply could answer a question that nobody saw. If
  Slice 14 finds that questions and permission requests look alike, the same check uses the count
  of pending requests, and the line says that Enter answers a question if one waits.
- The result: sending, sent, answered, or "may not have arrived". The command gets 30 seconds. In
  the last case the draft stays, the thread is read again, and the person decides. If the same
  question still waits, the page says that the answer was not taken. The server keeps the ids of
  replies only while it runs. So after a restart a reply without a result counts as unclear, and the
  page does not send it again.

**Verify** Tests cover a double press, a lost acceptance, a timeout, a stop and a restart during a
send, a question that appears after the page was read, several questions, an answer that does
not fit, a permission request, a removed thread, text with other scripts and line breaks, and a draft after a failure. The owner sends one
real reply and one real answer.

### Slice 16: Start work from the Hub

- **Status:** authorized on Dec 24, 2026
- **Depends on:** Slice 14
- **Merge:** after testing
- **Risk:** security, data, migration, concurrency
- **Touches:** `app/server/t3-threads/**`, `app/server/programs/**`, `app/server/database/**`,
  `app/shared/hub-threads.ts`, `app/client/hub/**`, `app/demo/**`, `app/build/**`,
  `app/tests/**`, `AGENTS.md`, `PRIVACY.md`, `docs/work-dashboard.md`

Mockup: [Hub actions, revision 10](mockups/hub-view/16.html)

**Outcome** A person types an idea, a fix or a question in the project's Hub, presses Enter, and
a thread starts (Decision 11).

**Changes for members** With T3 actions on, a box stands at the top of the Hub's timeline.

The slice covers:

- The box. Enter starts the thread, and Shift with Enter adds a line. Enter does nothing while an
  input method is composing. The Hub sends the message exactly as typed. Only Slice 23 adds a
  line, to its own two texts.
- The kind: Idea, Fix or Question. The page guesses it from the words, and the person can change
  it. A fix runs in its own new worktree. An idea or a question runs in the project folder, also
  when the project's plans are unavailable. Without a verified default branch a fix cannot start,
  and the page says why. It does not use the project folder instead.
- One line that says what Enter will do: where the thread runs, with the project's default model
  and full access. No kind grants authority to build, and none means "read only".
- The command: `thread start <registered folder> - --json --title=<title>`, and for a fix also
  `--worktree=<base>`. The base is the default branch that the Hub verifies, `origin/main` for
  example, or local `main` or `master` without a remote. The equals sign keeps a title that starts
  with a dash from reading as an option. No other option is passed.
- The start, in this order: write the record as **starting**, check the switch and T3 with a
  thread list, launch. A failed check gives **not started**. After the launch only T3's answer with
  a thread id gives **started**. Anything else gives **may have started**, and so does a stop of the
  server. After a reload the page shows the record's state, so a start that still runs reads as
  starting.
- Input on stdin for a program that then runs on. Today `runProgram` ends a program two seconds
  after its input closes. A start gets 60 seconds.
- The row. A started thread is its row from Slice 14, with its kind. The other states have a row of
  their own. **Not started** offers "Try again" while the page still has the text, which is
  a new press that takes the row's place. "Remove" deletes the record and leaves the thread alone.

The record is a new area in the app's existing database (Decision 18):

- It holds the title, kind, project, time and result. To find the thread again it also holds the
  press's id, T3's thread and environment ids, and the worktree's base. The title is the first
  line, up to 80 characters. No other text is stored. The kind is open text in the database, so a
  later kind needs no migration.
- It is kept until the person removes it, up to 500 for a project, after which the oldest goes.
  When the project is removed from Upshot, its records go too. The threads stay in T3.
- It says only that the Hub started a thread. The session ledger of
  [upshot-5/6](upshot-5.md#slice-6-session-ledger) would say what a session owns and does. Neither
  copies the other.

**Verify** Tests cover a double press, the same press from two windows, T3 closed, a failed
launch, a launch that takes longer than a page request, a lost acceptance, a reload, a stop and a
restart during a launch, a project removed during a launch, an older database, a title that
starts with a dash, text with other scripts and line breaks, and a missing default branch. A test proves that nothing starts
twice by itself. The owner starts one real idea and one real fix.

### Slice 17: Stop a run

- **Status:** not kept

Dropped on Dec 24, 2026 (Decisions 15 and 20). T3 has no command that stops a run. The opened
thread of Slice 14 links to T3 Code, where the person can stop it. A new slice can add this once
T3 has a command that stops one exact run.

### Slice 18: Merge a pull request

- **Status:** superseded by [Slice 23](#slice-23-build-this-slice-and-tested-merge)

The Hub merges nothing itself (Decisions 14 and 20). It sends the person's words to the thread
that owns the pull request, which already follows the merge rules.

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

- **Status:** authorized on Dec 24, 2026
- **Merge:** after testing
- **Depends on:** Slice 6, Slice 7, and Slice 9

Picked for a build by the user on Dec 24, 2026.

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

### Slice 22: Find and recover threads

- **Status:** authorized on Dec 24, 2026
- **Depends on:** Slice 16
- **Merge:** on green
- **Touches:** `app/server/t3-threads/**`, `app/server/builder/hub-activity.ts`,
  `app/shared/hub.ts`, `app/shared/hub-threads.ts`, `app/client/hub/**`, `app/demo/**`,
  `app/build/**`, `app/tests/**`, `PRIVACY.md`, `docs/work-dashboard.md`

**Outcome** The box shows what already exists, and a start with an unclear result can be settled.

No risk is named: the slice adds no T3 command, and only the box of Slice 16 starts a thread.
[Revision 10](mockups/hub-view/16.html) shows the first three items. The slice covers:

- **Already here:** up to three plans or threads whose titles share words with the text, each a
  link. It runs in the page and never holds back Enter.
- **Look for it**, on a row that may have started. The server looks in T3's list for the record's
  title among threads created since the press. One match is linked to the row. Several are listed
  for the person to choose. None says that no such thread was found, not that nothing started.
- **Start another anyway**, on the same row, while the page still has the text. It is a new press
  with a row of its own, and the old row stays.
- One row for one session. An activity item carries the hashes of its sessions, on the PC only. If
  exactly one listed thread matches, the thread's row stands for both. Otherwise both stay.

**Verify** Tests cover no match, one, several, and an older thread with the same title, a second
press on "Look for it", and activity items with no hash, one and several.

### Slice 23: Build this slice, and Tested, merge

- **Status:** authorized on Dec 24, 2026
- **Depends on:** Slice 15 and Slice 22
- **Merge:** after testing
- **Risk:** security, data, migration
- **Touches:** `app/server/t3-threads/**`, `app/server/database/**`, `app/cli/**`,
  `tools/upshot.mjs`, `app/shared/hub-threads.ts`, `app/client/hub/**`, `app/demo/**`,
  `app/build/**`, `app/tests/**`, `references/hub-code.md`, `references/ci-completion.md`,
  `references/threads.md`, `tests/**`, `PRIVACY.md`, `docs/work-dashboard.md`

**Outcome** A person has a slice built, or approves a tested pull request, from the Hub
(Decisions 13 and 14), and the thread can check that the person did it.

**Changes for members** An open plan's slices offer **Build this slice**. An opened thread with an
open pull request offers **Tested, merge**.

**Build this slice** stands on a `proposed` or `authorized` slice of a plan that is not superseded:

- It puts one sentence in the box, such as "Use upshot-build to build hub-view/22.", and moves the
  focus there. It asks first if the box already holds text. It sends nothing.
- The person's Enter is the pick, and the build's own
  [authority rules](../../references/ci-completion.md#what-a-merged-plan-authorizes) still decide.
  The line under the box says when the slice is only proposed, has a gate or waits for another
  slice, and that the build will check this. It does not promise that work starts.
- The server adds a code only if the text is exactly the sentence for that slice. After any edit it
  is an ordinary message without a code, and the line under the box says so.
- The kind **Build** goes with the unedited sentence. It runs in its own worktree, like a fix.

**Tested, merge #N** stands below the last messages of an opened thread, so the person sees them
first:

- The pull request comes from T3's list, with the state T3 last saw. It must be open, which the
  server checks again after the press. Each open one has its own button. The Hub does not ask GitHub.
- The text it will send stands beside it: "Tested, merge #N in owner/repository. This approves the
  revision I was last given for testing, and no later one. If another thread owns the merge, pass
  this on to it with the code." The page says that a code is added. One press sends it through
  Slice 15, and it cannot be edited.
- It is refused while a question or a permission request waits in the thread, and the page says why.
  Otherwise the approval could be sent as the answer to another question.
- If other threads have the same pull request, the page names them and lets the person open them. It
  chooses none.
- It says that the Hub has not checked the commit or the checks. It never shows a green mark, a
  head commit or "ready to merge". After the press it says "Sent", never "Merged".

**The code** is long, random and made by the server for one press:

- After its checks pass, the server makes the code and writes its record. Only then does it launch or
  send. So a refused press has no code, and a thread can check its code at once. If the result of
  the launch or send is unclear, the code still counts, because only a thread that got the message
  knows it. If the program could not be run at all, the record is deleted.
- The record holds a hash of the code, the action, the repository, the slice or pull request, the
  time, and the thread's id once it is known. "Look for it" can fill that in later. The repository is
  the pull request's, or for a slice the `origin` address without credentials and the registered
  folder. No message is stored. It is kept for 30 days, or until the project is removed.
- `dashboard hub-sent <code>` prints these facts. It opens the database read-only and never creates,
  migrates or upgrades it. If the database, its area or the code is missing it says "no record". If
  it cannot read them it says so. Neither counts.

**The rules** go in a new page, `references/hub-code.md`, which a session reads only when a message
carries a code. The message names the page. `references/ci-completion.md` and
`references/threads.md` get one short line each that links it. Each role's
[reading budget](../../tests/reading_budgets.py) has no room, so the slice trims as many bytes from
the same sections, and raises no limit. The page says:

- A code counts as the person's own words only if the record names the same repository and the same
  slice or pull request. If anything does not match or cannot be established, ask the person.
- A merge approval must be pressed after the person was given that pull request's full head commit
  for testing. The head must be unchanged, and no hold or withdrawal may have come later. So an old
  code cannot approve a later revision: that one has a later handoff. The rest of
  [merging a slice](../../references/ci-completion.md#merging-a-slice) is unchanged.
- A code may be passed on, to the merge owner or to the build's coordinator, which runs the command
  itself. The thread it was sent to does not matter, because the record names the pull request or
  slice. On another machine there is no record, so that thread asks the person.
- A code approves one pull request. In a
  [test session](../../skills/upshot-build/references/monitor-cases.md#one-test-session) for several,
  the combination is approved only when each has a code pressed after that handoff. Until then the
  session's own rule for a part of the group applies.
- A build code is a pick of that one slice, for the build it started. It changes no gate, merge
  policy or limit, and a later withdrawal wins.

**Verify** Tests cover each slice state, a gate, a box that already holds text, an edited request, a
thread with no pull request or two, one that closed before the press, a pending question and
permission request, a double press, a refused press, an unclear result, a check that comes before
the thread's id is known, and a wrong and an expired code. They run the command through
`tools/upshot.mjs` with no database, an older and a newer one, and prove that it changes none. A
test proves that "Build this slice" alone sends nothing, and that the page makes no claim about
checks. [Scenarios](../../tests/scenarios.md) cover a valid code, none, one for another repository,
one pressed before the handoff, a later hold, a moved head, one passed to a coordinator, and one
code in a grouped test session. The owner tries both on a throwaway repository.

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
- **T3's prompt link as the way to start.** It only opens a draft in T3, which adds a step to
  every start.
- **T3's route for outside agents.** It can stop a run. It needs a sign-in that lasts 30 days,
  which the Dashboard would have to keep.
- **Reading T3's error text to explain a failure.** It can hold anything, and its wording can
  change with any version. The thread list before the launch settles most cases.
- **A link from an open slice to its thread.** T3's list gives no branch. Session records hold the
  hash of one run, which no longer matches after the next turn, and a thread's title can change.
  The person opens the thread from its own row, which names its pull requests.
- **A message that T3 does not mark.** T3 leaves its line out before a slash command. Using that to
  look like the person would hide where a message came from.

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
- **Two records of one session could drift apart.** Slice 16's record says only that the Hub
  started a thread. Slice 11 stays gated until 5.0 names one owner.
- **Whoever controls the signed-in page can start agents with full access.** That follows from
  Decision 11. The PC-only routes and the existing checks limit who can. The switch is a consent,
  not a second lock: a signed-in page can also turn it on.
- **A start could happen twice.** T3 takes no request id. The Hub writes its record first, never
  starts again by itself, and warns before a person does.
- **T3 could pick a parent folder's project.** It uses the project whose folder holds the path,
  and its commands do not say which folder that is. The Hub cannot notice this. The guide says to
  add the repository itself as a project in T3 Code.
- **A code proves a press, not a person.** Any program that runs as the same user could make one.
- **A long list could become unreadable.** At today's size, T3's list passes the output limit at
  roughly 600 threads in a project. The Hub then says that threads cannot be read.
- **A question could appear between the last check and the send.** The reply would then answer it,
  and T3's command offers no way to rule this out.
- **T3's commands can change.** A result that does not have the expected form counts as unclear.
  Only the Windows desktop installation is supported, as for sync, and elsewhere the page says so.
- **A fix can start from an old default branch.** Upshot does not fetch. The line under the box
  names the branch and says "as last fetched".
- **The gated slices could go stale.** They cannot start, and a plan pull request updates each
  one before it removes the gate.
