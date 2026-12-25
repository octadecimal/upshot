# Hub view

**Status:** active
**Area:** Dashboard
**Follows:** [Restore Dashboard and enrich Companion](dashboard-restore.md)

Proposed on Dec 23, 2026 from a design study of one page for each project. Slices 1 to 9 built
the page, and Slices 14 to 16 and 21 to 23 added starting, reading and answering threads. All of
them are in the 5.2.0 release. The revision of Dec 25, 2026 authorizes Slices 10, 11, 13, 24 and
25: keys, kept one-offs, archiving, and a project that keeps its records when its folder moves.
With their mockups approved the same day (Decision 28), Slices 12, 19, 26 and 27 are authorized
too. Only Slice 20 stays gated. This is the Dashboard screen that
[Upshot 5.0](upshot-5.md#considered-and-set-aside) left to a plan of its own. Of
[the 5.0 hub](upshot-5.md#the-hub) it settles only the entry point (Decision 21). Its scheduling
is settled there, not here.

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
    owner said "It should be" (Dec 24, 2026). Its scheduling is a matter for that plan.

Decisions 22 to 27 answer what the open slices still asked. Each was a recommendation that the
owner accepted, so the words are not the owner's own.

22. `J` and `K` move, `Enter` opens, `Esc` closes and `/` filters (Dec 25, 2026).
23. A kept item holds only its title, type, project, start time and the link to its session. It
    stays on this PC until the person removes it, and holds no message or prompt. A project gets
    an identity that lasts first (Dec 25, 2026).
24. The person chooses each time where a one-off belongs, and can undo it. Nothing is attached
    automatically (Dec 25, 2026).
25. Archiving only hides. It never deletes (Dec 25, 2026).
26. A paired phone may read the Hub. It changes nothing there, and gets nothing that comes from
    T3 threads: no titles, messages, states or counts of threads (Dec 25, 2026).
27. The Hub does not go to the private receiver yet. The owner decides after using it on a phone
    (Dec 25, 2026).
28. "ok, approve both mockups" (user, Dec 25, 2026): attaching a one-off, and the Hub on a phone.
    Both are approved in dark colors only, because the app has no light theme. With them the owner
    was told of the two differences in Slice 25: **Remove**, and a menu on a thread's row.

## Proposed design

Everything from here to the slices was proposed. Only the numbered decisions are the owner's.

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
adds Threads, and Slice 25 adds One-offs.

### Work without a recorded plan

A missing slice does not make a session an orphan. A planning task can name its plan in
`planKey`, which the projection to the project section drops for stored tasks
(`app/server/builder/projection.ts`). A review of a plan has no field to name it at all. So the
Hub keeps every stated link, and shows the absence of one as "No plan recorded", never as
"orphan". It suggests nothing for reconciling while the evidence about links is partial, which
it is as long as a session record of the project cannot be read.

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

Slices 1 to 9, 14 to 16 and 21 to 23 are merged and released. The rest goes in this order:

| Can start | Slices |
| --- | --- |
| At once | 10, 19, 24 |
| After Slice 19 | 27 |
| After Slice 24 | 11 |
| After Slice 11 | 25 |
| After Slice 25 | 13, 12 |
| After Slice 12 | 26 |
| Gated | 20 (after 27) |
| Not built | 17, 18 |

**Shared files.** The table goes by dependencies alone. Slices that share a file merge one after
another, and the later one rebases:

- `app/client/hub/`: 10, then 24, 25, 13, 12 and 26, with 27 at any point. Slice 25 owns the row menu, the line under a
  title and Undo, and the later ones add their choices to it.
- `app/server/library/cli.ts` and `registry.ts`: 24, then
  [upshot-5/6](upshot-5.md#slice-6-session-ledger), then 11.
- `app/cli/index.ts` and `tools/upshot.mjs`: upshot-5/6, then 11 and
  [upshot-5/7](upshot-5.md#slice-7-slots).
- `docs/work-dashboard.md` and `PRIVACY.md`: each slice adds lines of its own.

**Sizes.** A module must stay under 262,144 bytes, and `dist/` already holds its 40 files. At
5.2.0 `listener.mjs`, where the routes are registered, has 18,765 bytes left. The T3 actions have
the file `t3.mjs`, with about 200 KB left, so new server code for the Hub goes there: Slice 11 adds
its folder to that group in `app/build/node.ts`. Each slice that changes the server reports the
sizes of a fresh build. If one would pass the limit, it
regroups in `app/build/node.ts` and never raises a limit, which only the owner can do.

A slice that changes the server also updates `PRIVACY.md`, and one that adds a T3 command updates
the rule about them in `AGENTS.md`. Members get each change with the next release.

### Still to be settled

| Question | Needed by |
| --- | --- |
| Whether anything of the Hub may leave the PC for the receiver, and what | Slice 20 |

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

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 3
- **Merge:** on green
- **Touches:** `app/client/hub/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`

**Outcome** A person moves through the Hub without a mouse (Decision 22).

**Changes for members** In the Hub, `J` and `K` move, `Enter` opens, `Esc` closes, `/` goes to the
filters and `N` goes to the box.

No risk is named: the slice changes only the page. It covers:

- `J` and `K` move the focus to the next and the previous row, and through the slices of an open
  plan on the way. A row that opens nothing can still take the focus.
- On a slice the focus goes to its link to the plan. Tab still reaches **Build this slice** and
  the other links in it.
- `Enter` does what a click on the focused title or link does. `Esc` closes the open plan or
  thread, and the focus returns to its row. Text that was typed is kept, as it is today.
- `/` moves the focus to the type filter, or to **Still open** while that hides the filter.
- `N` puts the focus in the box (proposed). It was reserved until Slice 16 built the box, and
  **Build this slice** already moves the focus there. It sends nothing, and does nothing where no
  box is shown.
- A line at the end of the page names the keys (proposed).
- No key acts while the person types, with a modifier held, while a question is open over the
  page, or against a screen reader's own keys. Every action also stays reachable by Tab.

**Verify** Journeys cover typing in a field, an open plan, an open thread with a draft, a modifier
key, an undated group, each filter, a page without the box, and focus after closing and after a
live update.

### Slice 11: Records for kept and archived items

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 24
- **Merge:** after testing
- **Risk:** data, migration
- **Touches:** `app/server/hub-items/`, `app/server/database/`, `app/server/t3-threads/`, `app/server/listener/`, `app/build/node.ts`, `app/server/library/cli.ts`, `app/cli/`, `tools/upshot.mjs`, `app/shared/hub-items.ts`, `app/tests/unit/hub*`, `docs/work-dashboard.md`, `PRIVACY.md`, `tests/`

**Outcome** The server can keep a piece of work after its session record is gone, and remember
what a person archived (Decisions 1 to 3, 23 and 25). Slices 25 and 13 put both on the page.

About 1,000 changed lines. Nothing on the page changes yet. The slice covers:

- **A database area of its own,** `hub-items`, with two tables. The records of threads that the
  Hub started stay as they are, with their own limit of 500. They say that a press started a
  thread, and this record says that the work existed. Neither copies the other.
- **A kept item** holds its title, type, project, start time if there is one, and the link to its
  session: the ID and session hashes of the recent activity that it came from, and T3's address
  if known. It has no branch, message or prompt. The project and that ID are unique together, so
  two windows that keep the same work make one record.
- **T3's address** is added by the server when it next reads T3's thread list for the page and
  exactly one thread matches the item. No T3 command is added.
- **An archived row** names a project and either a plan or a kept item. Forgetting an item deletes
  its archived row in the same write.
- **The routes** list, keep, forget, archive and bring back. Only a signed-in page on this PC may
  use them. To keep an item the page sends its ID, and the server takes the rest from the Hub
  section it has built. They work with the T3 switch off.
- **Removing a project** deletes these records, and the Hub's records of starts and codes, also
  while the server is stopped. `dashboard remove` moves to `app/cli/`, where it can open the
  database. It deletes the records first and then the registration. If the first step fails, it
  removes nothing and says why.
- **The database module** gets a way to write to a database that exists, without creating or
  upgrading it. Today it can only read that way. The removal uses it.
- **The committed build** does not have the new `remove` until a release rebuilds `dist/`. The
  slice adds it to the list of moved commands that
  [upshot-5/6](upshot-5.md#slice-6-session-ledger) makes, or makes that list if it merges first.
  While the committed build has no list, or `remove` is not in it,
  `tools/upshot.mjs` runs the old `remove`, which stays until that release.
- **Nothing expires.** An item stays until the person removes it or its project.

**Verify** Tests cover a restart, a database from 5.2.0, a moved project, two windows, an item
without a start, one whose session record is gone, and the switch off. They remove and register a
project again with the server stopped and running, and with a database that is missing, newer or
locked. Route and stream tests prove that no phone, receiver, feed, snapshot or log gets an item
or a count.

### Slice 12: Attach a one-off to a plan

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 25
- **Merge:** after testing
- **Risk:** data, migration
- **Touches:** `app/server/hub-items/`, `app/server/database/`, `app/shared/hub-items.ts`, `app/client/hub/`, `app/demo/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`, `PRIVACY.md`

Mockup: [Attach a one-off](mockups/hub-view/26.html)

**Outcome** A person says which plan a one-off belongs to, and can take it back (Decisions 3 and
24).

**Changes for members** The row menu of a one-off or of recent activity gets **Attach to a
plan…**.

About 1,000 changed lines. The slice covers:

- **Attach to a plan…** opens a field in the row that finds a plan by words of its name. Each plan
  shows its state and start date, and an archived one says so. Replaced plans come last. `Enter`
  attaches the item to the marked plan, and `Esc` or **Cancel** closes the field. Attaching recent
  activity also keeps it.
- The item stays at its place and says "Attached to" with a link to the plan. The plan's row says
  how many one-offs are attached, and lists them with links back. An archived one-off is left out.
- The menu of an attached item has **Attach to another plan…** and **Detach**. Each choice has
  **Undo**, which gives back what was there before.
- A kept item gets one more stored fact, the name of its plan. A plan that the Hub's commit no
  longer has, for example after a rename, is named as not found, and the item can be attached
  again. An attached item changes no plan, count of slices or "Relied on by".

**Verify** Tests cover attach, move, detach and undo, a replaced, archived, renamed and removed
plan, the same choice in two windows, a save that fails, and a database from before this slice.
One journey uses only the keyboard.

### Slice 13: Archive on the page

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 25
- **Merge:** after testing
- **Touches:** `app/client/hub/`, `app/client/frame/links.ts`, `app/demo/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`

Mockup: [Attach a one-off](mockups/hub-view/26.html)

**Outcome** A person can put an item out of the way and bring it back (Decision 25).

**Changes for members** The row menu of a plan or a one-off gets **Archive**. Beside "plans still
open" the Hub says how many items are archived, and a press shows only those.

About 700 changed lines. The records are those of Slice 11. No risk is named, because the slice
changes only the page. Archiving deletes nothing, edits no plan and says nothing about whether a
plan is outdated. The slice covers:

- **Archive** is offered for plans and one-offs, with the words "Hides it here. Deletes nothing."
  Where the row was, a line says what happened, with **Undo**, until the view changes.
- **What is never hidden:** threads and recent activity have no **Archive**. So a thread that
  waits for the person always shows in its own row, also when a one-off of the same work is
  archived.
- **The archived view** shows only what is archived, each with **Bring back**, and **Show
  everything** leaves it. It is held in the address, and a link to an archived item opens it.
- **What still counts:** the project's totals and "Relied on by" count archived plans. The filters
  and "plans still open" count only what they show.
- A plan is remembered by its file name, so a renamed plan shows again.

**Verify** Tests and journeys cover archive, undo and bring back, a restart, two windows, an
archived plan that others rely on, a link to an archived item, a renamed plan, a waiting thread
whose one-off is archived, each filter, a save that fails, and an empty archive.

### Slice 14: Read the end of a thread

- **Status:** merged in #424
- **Depends on:** Slice 4
- **Merge:** after testing

A person can turn on T3 actions in the Hub. The timeline then shows the project's T3 threads, the 50 newest and any older one that works or waits, and an opened thread shows its last six messages as plain text with a link to T3 Code. The build joins the `uri` and `pino` modules, so the T3 code has a file of its own within the 40 files.

Rules:

- The consent is the private file `t3-actions`, separate from local T3 sync and off when it cannot be read. Every route in `app/server/t3-threads/` that asks T3 reads it on each request, again before a second command, and again before it answers. Turning it off calls `giveUpReads`, which ends and forgets the shared reads and answers their requests with `off`. No request asks T3 a second time.
- The routes under `/api/hub-threads` have the audience `pc`. No phone, receiver, feed, section, database, log or browser storage gets a title, a message or a T3 id. The page names a thread only by `t3SessionKey`.
- `listProject` is the only way to a thread. It refuses a list with another environment or with two projects, and a thread outside the list is `gone`. A later action takes its T3 id from a `ListedThread`.
- `Cli` is the one interface to T3. The demo always gets `InventedT3`, whatever is passed in, and starts no program.
- A read answers with a state (`off`, `closed`, `unsupported`, `unreadable`, and `gone` for messages) and ends within 8 seconds. Reads end before the server's streams stop.
- A state that T3 does not give clearly is `unknown`. A row with a pending request says "waiting on you". Only `lastMessages` tells a question from a permission request, and `waiting` is null when T3 is not clear.
- `Waiting.questions` holds the ids of the pending questions on the server, for a check before a send. The page gets only the numbers of questions and permission requests.
- `desktopCli` checks the installation before the running server, so `unsupported` wins over `closed`.
- Only a link that starts with `https://app.t3.codes/` reaches the page.
- `dist_files` in `tests/size_budgets.json` is the one limit on built files. The T3 code is built into `t3.mjs`.

### Slice 15: Reply in a thread

- **Status:** merged in #429
- **Depends on:** Slice 14 and Slice 16
- **Merge:** after testing

An opened thread takes a reply or the answer to its one question. The server looks at the thread again, sends once and records the result in memory. The page can lose the answer, reload or close meanwhile.

Rules:

- A press has one ID, and the server never sends twice for it. Nothing in the server or the page sends, or sends again, without a press.
- A press counts only for its own thread and project, and only in the server run that the page knew.
- The page sends back a digest of what waited when it read the thread. If something else waits just before the send, nothing is sent.
- The page keeps what the person last saw waiting, also after a press that kept its text. Any other change costs one Enter that sends nothing and says so. Only words that send the person to the thread, like "changed" or "may not have arrived", let the next read count as seen.
- A text that was begun before the page could read the thread is never the first Enter's answer to a question.
- "Your answer was not taken" needs the same question in a later read and a server that itself saw that very press end. An earlier press or a restart leaves "may not have arrived". The words hold only while the page shows that question. Any newer read without it takes them back, and the next Enter then sends nothing.
- A permission request is never answered. With several questions, or when T3 is not clear about what waits, nothing is sent.
- Before T3's program runs, every failure, a switch-off and a stop are "not sent" for good. Afterwards only T3's own confirmation for that thread counts, and anything else, 30 seconds and a stop are "may not have arrived".
- After a restart nobody knows an earlier press, so the page treats it as unclear and does not send it again.
- The thread comes from T3's list for the registered folder. The page never gets or sends an ID of T3.
- The text travels only on stdin. It is in no file, log or database, and the server's memory of a press has none of it.
- A thread takes one reply at a time.
- A read that began before a reply ended is not used after it, and only the read that the page shows says what became of an answer.
- The page keeps the text until T3 confirms it, the person clears it, a reload, or a sign-out in any tab.
- A thread with a draft, or a reply that did not end well, stays visible under every filter and when T3 is closed. If it is open when that ends, it stays, with the focus, until the person closes it or changes the filter.
- A row that is shown stands for its session, also when T3's list leaves that thread out.

### Slice 16: Start work from the Hub

- **Status:** merged in #428
- **Depends on:** Slice 14
- **Merge:** after testing

The Hub's box starts a T3 thread from an idea, a fix or a question. The server writes a record, checks the switch and T3, launches once and records the result. The page can lose the answer, reload or close meanwhile.

Rules:

- A press has one ID, and the server never launches twice for it, also after its record was removed in the same run.
- A press counts only in its own project, and only in the server run that the page knew. A foreign press ID is refused without a word about it.
- Before T3's program runs, every failure, a switch-off and a stop are "not started" for good. Afterwards only T3's answer with a thread ID is "started". Anything else, and a stop, is "may have started".
- The page says that T3 does not list a thread only from a list that was asked for after the start (`unlisted`).
- A start without a thread stays visible under every filter.
- Only a failure of the class `NotLaunched` proves that T3's program was not run.
- Nothing in the server or the page starts, or starts again, without a press.
- One thread starts at a time for each project. The database enforces it too.
- The page sends the project, the press, the server run, the kind and the text. The server chooses the folder, the title, the branch and every option.
- The title is one `--title=` argument, and the message travels only on stdin. Only the title is stored. The log says only how a start ended.
- A fix without the verified default branch does not start, and never uses the project folder.
- The activity sync gets `Cli`, a type that only reads. Only the T3 actions get `T3Cli`.
- The page keeps typed text only in memory. It goes once the page sees that the thread has started or that the record is gone, and at a sign-out in any tab. A restart of the server does not drop it, and neither does a list from before the start.
- The ID of a press that never arrived belongs to the place it was sent from, the box or one failed start, and stays until its outcome is known.
- A kind that a version does not know is shown as a plain thread.

### Slice 17: Stop a run

- **Status:** not kept

Dropped on Dec 24, 2026 (Decisions 15 and 20). T3 has no command that stops a run. The opened
thread of Slice 14 links to T3 Code, where the person can stop it. A new slice can add this once
T3 has a command that stops one exact run.

### Slice 18: Merge a pull request

- **Status:** superseded by [Slice 23](#slice-23-build-this-slice-and-tested-merge)

The Hub merges nothing itself (Decisions 14 and 20). It sends the person's words to the thread
that owns the pull request, which already follows the merge rules.

### Slice 19: What a phone may read of the Hub

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 3
- **Merge:** after testing
- **Risk:** security
- **Touches:** `app/shared/hub.ts`, `app/shared/sections.ts`, `app/server/builder/`, `app/server/snapshots/`, `app/server/sections/`, `app/tests/unit/hub*`, `docs/work-dashboard.md`, `PRIVACY.md`

Mockup: [The Hub on a phone](mockups/hub-view/27.html)

**Outcome** The PC sends a paired phone the part of the Hub that it may read, and nothing else
(Decision 26). Slice 27 shows it.

About 500 changed lines. Phones cannot read the PC's Hub section, and that stays so. They get a
section of their own (proposed), so no fact depends on the page to hide it. The slice covers:

- **What it holds:** the branch and commit, and the plans with their slices, start dates, pull
  requests, replacement, reach and areas. It also has recent activity whose title the phone's
  project section carries already.
- **What it leaves out:** every item of recent activity with a record that came from T3, all
  session hashes, and everything about threads: titles, messages, states and counts. Kept items,
  attached plans and what is archived stay on the PC too.
- The section says that older recent activity may be missing. It never says how much was left out.
- It is not saved in the phone's browser. No receiver or feed carries it.

**Verify** Stream tests prove what a phone gets, in the first set and after each kind of change,
with T3 sync and the T3 switch on and off, for work that both T3 and a hook recorded, and after a
phone's pairing ends.

### Slice 20: The Hub on the private receiver

- **Status:** proposed
- **Depends on:** Slice 27
- **Gates:** the owner has used the Hub on a phone, decides which Hub facts may leave the PC, and approves the disclosure
- **Merge:** after testing
- **Risk:** security, shared protocol

**Outcome** A paired viewer opens the Hub through the receiver.

Not yet: the owner decides after using the Hub on a phone (Decision 27). It would reuse the phone
layout of Slice 27. Dates, pull requests, replacement and reach are not in
today's feeds, so each needs a negotiated field, a permission and a stated lifetime. A receiver
without them says what is missing and never shows a guess.

**Verify** Tests cover an older source and receiver, a withdrawn permission, expiry and two
sources that disagree.

### Slice 21: Small accuracy fixes found in review

- **Status:** merged in #432
- **Merge:** after testing
- **Depends on:** Slice 6, Slice 7, and Slice 9

Fixed three readings in the Hub: a slice naming its own active plan no longer makes other links into that plan unclear, "Relied on by" marks replaced plans, and the still-open count says when it is not certain.

Rules:

- A slice that names its own whole plan loops on itself; that loop reaches the plan only when the plan has moved on.
- A replacement that is in a loop or leads into one is unclear, for slices and headers alike.
- In the "Relied on by" details, a dependent plan that is `superseded` carries the **Replaced** mark.
- The still-open choice counts only plans with a readable open slice and says "at least" when it also shows a plan whose openness cannot be read.

### Slice 22: Find and recover threads

- **Status:** merged in #430
- **Depends on:** Slice 16
- **Merge:** on green

The box shows what already exists, and a start with an unclear result can be settled. No T3 command is new, and only the box and **Start another anyway** start a thread.

Rules:

- **Look for it** reads T3's thread list and never starts anything. It looks for the record's title among threads created at or after the press that no record has yet.
- One fitting thread is linked to the record. With several, or with another unclear or running start of the same title that could have made it, the person chooses. The server links only a thread from a list it has just read, and checks all of this again in the write that links it.
- One thread has one record. When T3 answers that a start made a thread, a record that was given that thread by hand goes back to "may have started".
- A look that finds no record lets go of that start's kept text at once.
- "None" says that no such thread was found, never that nothing started. A switch-off or a stop during a look writes nothing.
- **Start another anyway** is a new press with its own ID and row, and takes no row's place. One press never starts two threads.
- **Already here** runs in the page over the plans and thread rows, stores and sends nothing, and never holds back Enter. Its links drop the filters.
- An activity item carries its session hashes in the PC-only Hub section. In the timeline of everything, the thread row stands for an item only when exactly one listed thread matches it and that thread has a row. The **Recent activity** filter shows every item.
- The thread list names the hashes of the threads it does not show (`moreThreads`), so that a match with one of them still counts.

### Slice 23: Build this slice, and Tested, merge

- **Status:** merged in #433
- **Depends on:** Slice 15 and Slice 22
- **Merge:** after testing

A person asks for a build of one slice, or approves a tested pull request, from the Hub. The server adds a code that the receiving thread can check with `dashboard hub-sent`, and `references/hub-code.md` says what a code counts for.

Rules:

- **Build this slice** shows only on a proposed or authorized slice of a plan that is not superseded. It writes one sentence into the box and sends nothing. It asks before it replaces other text, and the question goes with any change of the box.
- A start is a build only when its text is exactly that sentence for a slice that the Hub's verified commit still shows as proposed or authorized. The page and the server each check this. Any other text is an ordinary message without a code.
- A build runs in a worktree of its own, from the verified default branch, and never in the project folder.
- The server makes a code only after every check of the press has passed, and writes its record before T3's program runs. A refused press has no code.
- The slice is checked again after T3's list. If it changed, or the record cannot be written, nothing starts.
- A code is 32 random bytes. The database keeps its SHA-256 hash and never the code. The code is in no log, no file and no answer to a page. In a thread's messages the page gets "(not shown here)" in its place, in whatever form or case the thread quotes it. A run of such characters that is too long to look up is hidden whole.
- The record has the action, the project, the slice or pull request number, the repository, the time and ID of the press, and the thread once it is known. The time of an approval is when the press arrived. A build's repository is the `origin` address without a user name, a password or a query, and only in a form that is known to hold no secret.
- If T3's program could not be run, the record is deleted. If the result is unclear, it stays.
- A build's record follows its start: "Look for it" fills in the thread, and a thread taken from the start is taken from the code.
- A record counts for 30 days. It is deleted then, and when its project is removed.
- The page never writes an approval's text. It names one pull request, and the server writes the text and adds the code.
- An approval is refused while a question or a permission request waits, and when something else waits than the page showed.
- An approval counts for the last six messages that the page showed. The server reads them again after the press, and sends nothing if they differ.
- The pull request must be listed as open for that thread in a list that T3 gives after the press. The Hub asks GitHub nothing.
- An approval is a reply, so a press sends once, only in its own thread, project and server run, and never again by itself.
- An approval that T3 Code took as the answer to a question is no approval: its record is deleted, and the page says so.
- The page says "Sent", and never that anything merged, passed or is ready. It says that the Hub looked at no commit and no check.
- `dashboard hub-sent` never creates, migrates or upgrades the database, and makes no file beside it. It takes a code only in its exact lowercase form. No database, an older one, an unknown code, a project that is not registered and a time that has not come are "no record". A newer database, an unreadable one and one whose log a server left open are refused. All end with a failure.
- A code counts as the person's words only when its record names the same repository and the same slice or pull request. Otherwise the session asks the person.
- A merge code approves only the revision that the person was given for testing before the press. A later head, hold or withdrawal wins. If two threads handed off different heads, the session asks which one was tested.
- A build code counts as the same pick typed in the chat would, no more and no less. It changes no gate, merge policy or limit.

### Slice 24: A project keeps its records when its folder moves

- **Status:** authorized on Dec 25, 2026
- **Merge:** after testing
- **Risk:** data
- **Touches:** `app/server/library/`, `app/server/builder/`, `app/server/t3-sync/`, `app/shared/hub.ts`, `app/client/hub/`, `app/tests/unit/library*`, `app/tests/unit/hub*`, `docs/work-dashboard.md`, `PRIVACY.md`, `tests/`

**Outcome** A project has an identity that lasts (Decision 23). Moving or renaming its folder no
longer loses its Hub records, inbox, Timeline and sharing.

**Changes for members** A new command, `dashboard move <project> <new folder>`, tells the
Dashboard where a registered project went.

A project's id is the hash of its folder's path today, and three places rely on that. The slice
covers this design (proposed):

- **The id is given once,** at registration, and stays. The two readers that refuse a registration
  whose id does not match its path check only its form instead.
- **T3 sync** names the checkout of a run by the hash of its folder, and the Dashboard and Timeline
  take a run for the project's own when that hash is the id. T3 sync now gives a run in the
  project's main folder the project's id, in the one place where it reads the run.
- **A linked worktree in the folder that a moved project left** has a hash that is the project's
  id. Whether a run is in the main folder is decided by the folder and Git, never by that hash
  alone, so such a worktree never passes as the main folder.
- **The Git facts that the server remembers** for a project depend on its registered path too. Today
  they go by the id and by file times, so a move could show the old path for up to a minute.
- **Nothing is migrated.** The database, run files, inbox, sharing and Hub records all use the id,
  and it does not change.
- **`dashboard move`** changes only the path in the registration, under the lock that registering
  uses. It takes the project's id or its old folder. A running server follows without a restart.
- **It refuses an old folder that still holds a Git repository,** because that is a copy. An old
  and a new path that lead to the same folder are fine, so changing only the case of a name on
  Windows works.
- **It refuses a new folder** that is not the root of a repository, that is a linked worktree, that
  is registered already, or that shares its Git folder with another registered project. For the
  last two it says to remove that registration first.
- A separate clone cannot be told from a moved folder once the old one is gone. The command prints
  both folders and the `origin` of the new one.
- **A folder that a moved project left can be registered again.** `dashboard register` gives the
  hash of the path as id, as today. Only when another registration has that id does it give a
  random one of the same form.
- Sharing with other devices goes on only while the repository's `origin` is the same, as today.
- When a registered folder is missing, the Hub says so and names the command. Nothing guesses
  where the folder went.
- **An older installed Upshot stops reading every project after a move.** Its Dashboard commands,
  activity hooks, inbox and sharing all stop until it is updated. The command says this first, and
  moves nothing without `--confirm`.
- The guide says that T3 Code needs the new folder as its project too, that `git worktree repair`
  mends linked worktrees after a move, and that a build code from before the move makes the thread
  ask the person.

**Verify** Tests move a project that has a record of each kind and find them all. A run in the main
folder of a moved project still shows as running and joins its Timeline history. They cover a copy,
a change of case on Windows, a linked worktree as the new folder and one in the old folder, a second
registration of one repository, a folder that is not a repository, a new clone in the old folder, a
move back, a running server that shows the new path at its next look, two commands at once, a
crash, a registration from 5.2.0, and sharing before and after.

### Slice 25: Keep a one-off

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 11
- **Merge:** on green
- **Touches:** `app/client/hub/`, `app/client/frame/links.ts`, `app/demo/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`

Mockup: [Attach a one-off](mockups/hub-view/26.html)

**Outcome** Work that never became a plan keeps its place in the Hub (Decisions 1 to 3 and 23).

**Changes for members** Recent activity gets **Keep**, also from the row of its
thread. A kept item is a **One-off** with a filter of its own, and stays in the timeline when its
session record is gone.

About 900 changed lines. It was split from Slice 11 for its size, and the owner's authorization
covers both. No risk is named, because the slice changes only the page. It covers:

- **Keep** on a row of recent activity, and **Keep as one-off** in its row menu. The row becomes a
  one-off at the same place, and says "Kept. It stays here when its session record is gone."
- **The row menu** of a one-off has **Back to recent activity** while its session record exists.
  After that it has **Remove**, which asks first (proposed). Both delete only this record. The
  mockup does not show **Remove**.
- **Undo** follows each other choice in the line under the title, until the view changes. A choice
  that was not saved says so there, with **Try again**. A row that leaves the chosen filter stays
  until then too.
- **A thread's row** gets a row menu with **Keep as one-off** when it stands for recent activity that
  can be kept, because it hides that activity in the view of everything. It keeps the activity,
  not the thread. After that the row still stands for the one-off, and its menu has **Back to
  recent activity**. The **One-offs** filter always shows the item. The mockup shows no menu there.
- A one-off links to T3 Code when the record has T3's address. Otherwise it links nowhere.
- A long list is cut in the page, with a count, and never in the records.

**Verify** Tests and journeys cover keep, undo, back and remove, each filter, a one-off without a
start, one whose session record or thread is gone, a thread's row with and without activity to
keep, two windows, a save that fails, the T3 switch
off, and a page without recent activity. The demo uses invented items and starts no thread.

### Slice 26: Suggest a plan for a one-off

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 12
- **Merge:** after testing
- **Risk:** data, migration
- **Touches:** `app/server/hub-items/`, `app/server/database/`, `app/server/builder/hub-activity.ts`, `app/shared/hub.ts`, `app/shared/hub-items.ts`, `app/client/hub/`, `app/demo/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`, `PRIVACY.md`

Mockup: [Attach a one-off](mockups/hub-view/26.html)

**Outcome** The Hub points out the plan that a one-off seems to belong to, and says why
(Decisions 2 and 24).

**Changes for members** A one-off can show "Part of this plan?" with the reasons and the choices
**Attach**, **Keep as one-off** and **Not this plan**.

About 800 changed lines. It is a slice of its own, because attaching by hand is useful without
it. The slice covers:

- **What counts as evidence:** the work ran on a branch named after a slice, or its pull request
  is one that a slice names. A title never counts. Evidence for two plans gives no suggestion
  (proposed).
- **Where it comes from:** the branch of a session's worktree, as long as that worktree exists. The
  PC-only Hub section then carries it. The pull request comes from T3's list, for the one thread
  that matches the item. Neither is stored.
- Nothing is suggested when a session record of the project cannot be read, when the work names a
  plan or slice, or for recent activity that is not kept. In the first case the page says why.
- **Attach** does what it does in Slice 12. **Not this plan** stops that suggestion. **Keep as
  one-off** and **Detach** stop all of them for the item. The row menu then has **Suggest a plan
  again**. Each has **Undo**. The answer is one more stored fact of the item.
- Nothing is attached without a press.

**Verify** Tests cover each kind of evidence, a title that alone fits, two plans, a session record
that cannot be read, a removed worktree, stated plans, each answer and its undo, a refused
suggestion after a restart, and the same answer in two windows.

### Slice 27: The Hub on a phone

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 19
- **Merge:** after testing
- **Touches:** `app/client/hub/`, `app/client/plans/phone-plans.tsx`, `app/client/frame/links.ts`, `app/client/data/`, `app/demo/`, `app/tests/unit/hub*`, `app/tests/journeys/hub*`, `docs/work-dashboard.md`

Mockup: [The Hub on a phone](mockups/hub-view/27.html)

**Outcome** A paired phone opens the Hub of a project on its PC, to read only (Decision 26).

**Changes for members** On a phone, each project under Plans gets a link to its Hub.

About 1,000 changed lines. No risk is named, because Slice 19 decides what a phone gets. The slice
replaces the message that Slice 2 shows on a paired device. It covers:

- **The way in** is the **Hub** link beside **Slices** in Plans. The four tabs stay as they are.
- **The timeline** has the filter **All**, **Plans** and **Recent activity**, each with its count.
  A plan opens in place and shows its waves, what it follows, what replaced it and what relies on
  it.
- **A slice** opens a sheet with its wave, pull request, merge policy, gates, what it depends on
  and what needs it. **Read it in the plan** opens the plan reader that the phone has.
- **Back** closes the sheet, then the plan, then the Hub.
- A line says that T3 threads show only on the PC, so none are listed or counted here.
- When the PC goes away, the page keeps what it has and says from when it is. If the phone has
  nothing yet, it says that the Hub is not kept on this phone.
- There is no box, switch, reply, **Keep**, **Archive** or other control. The app stays dark only.
  A narrow window on the PC keeps today's message.

**Verify** Journeys cover 320, 390 and 430 px, text at 200%, Back through each step, a link straight
to an open plan, the PC away from the start and later, a plan with a slice that could not be read,
and an unknown start date.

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
- **Recent activity could pass for a full history.** Slice 4 states its limits. Slice 11
  stores only what a person chose to keep.
- **Records of one piece of work could drift apart.** Slice 16's record says that the Hub started
  a thread, and Slice 11's that the work existed. The 5.0 ledger owns what a session is doing.
  None copies another.
- **An older Upshot beside a newer one stops reading every project after a move,** its hooks,
  inbox and sharing included. `dashboard move` says so first. Only a moved project causes it, or a
  new one in the folder that it left (Slice 24).
- **A thread without any session record cannot be kept,** because it has no recent activity
  (Slice 25). It stays in T3 Code.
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
