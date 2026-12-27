# Projects in one repository

**Status:** active
**Area:** Dashboard
**Follows:** [Hub view](hub-view.md)

Proposed on Dec 26, 2026, after the owner asked whether the Dashboard can follow several projects
that share one repository. The owner answered its open questions the same day.
Slices 1 to 3 are merged. Slices 4 to 8 stay proposed, and nothing in them is authorized.

[Planning index](../plans.md)

**Goal** A repository that holds several products lists them once in its planning index. The
Dashboard then shows each as a project of its own, with its own plans, counts, Timeline and Hub.
The whole repository stays one entry too. A repository that lists nothing looks and works as today.

## Why

- **One repository can hold several products.** The owner's slotbench repository holds Emotiona,
  Mechanaria and Scenaria, with 67 plans. Upshot shows all of it as one project.
- **The name fits none of them.** The owner asked: "Shouldn't it be called slotbench? Or are you
  able to track all 3 projects in the repo independently?" (Dec 26, 2026)
- **Areas alone don't answer it.** An index can already declare areas, but an area can also be a
  topic. This repository's own areas are topics, and nobody wants "Routing" as a project.
- **Most of the apps' threads are missing.** In slotbench each app folder is a T3 project of its
  own. The Hub and the live T3 sync ask T3 only for the registered folder, so they never see them.

## Decisions

1. "If possible, I'd love to track/display the projects independently in the upshot dashboard even
   though they're in the same repo" (user, Dec 26, 2026).
2. The answer to a first outline, in which each plan names an area, each area appears as its own
   project with its own counts, Shared is an entry too, and a mockup is approved before building:
   "and then plan it" (user, Dec 26, 2026). This sets the direction and confirms no design detail.
3. Revision 2 of the mockup is approved, with the projects grouped under their repository:
   "Grouped" (user, Dec 26, 2026).
4. Only the areas in a separate `## Projects` list become projects. The owner answered "I think so,
   you make the final call" (user, Dec 26, 2026). The coordinator made that call: yes.
5. Work with no known project shows under **Not in a project**: "Yes" (user, Dec 26, 2026).
6. The T3 threads of the app folders are included: "Yes" (user, Dec 26, 2026).
7. A paired phone may learn which project a running T3 task belongs to: "Yes" (user, Dec 26, 2026).
   This narrows [Hub view, Decision 26](hub-view.md#decisions) only for the project's name on a
   running T3 task. A phone still gets no titles, messages, counts or states of threads, and no
   folder.
8. The private receiver keeps one entry for each repository for now: "Yes" (user, Dec 26, 2026).
9. The [slotbench table](#follow-up-in-slotbench) is right, and a separate thread may apply it:
   "Whatever you recommend and think is best" (user, Dec 26, 2026). The coordinator made that call:
   the table as written, once this plan is merged.

These answers settle the design. None of them authorizes a build.

## Proposed design

From here to the slices, what cites a decision is decided and the rest is proposed. The examples use
an invented repository, Lantern, with the projects Beacon, Tidewater, Quarry and Shared.

A **repository** is what is registered today, with one ID. A **project** is one product inside it
that the planning index lists. An **entry** is a line in the project picker: a repository, a
project, or **Not in a project** (Decision 5).

### How a repository lists its projects

The planning index gets an optional section beside `## Areas` (Decision 4):

```markdown
## Areas

- Beacon
- Shared

## Projects

- **Beacon:** `apps/beacon`
- **Shared**
```

- Each name is a declared area. A plan belongs to the project that its `Area` line names. An area
  that isn't listed is still only an area.
- The list order is the order in the Dashboard.
- The folder is optional and says only where T3 Code has that project. It decides nothing about
  plans. It is relative, uses `/`, and names one folder below the repository's top.
- If the list has any error, the Dashboard reads none of it. The repository looks as today, and its
  plan problems name the error.
- The list, and every plan's project, come from the verified default branch, the commit that the
  Hub reads already. An edit in a checkout counts once it is merged and fetched.
- An older Upshot accepts the section: `plans check` of the current version passes such an index.
- A heading `## Projects` that isn't such a list keeps its meaning. The section is read only when
  the index declares areas, none of them is named "Projects", and at least one of its list items
  starts with a bold name.

### A project is a view, not a registration

Everything stays stored under the repository's ID: registration, history, kept and archived items,
starts and codes. A project only narrows what a page shows. So a repository can add, rename or
drop a project and lose nothing.

The address is `project=<id>&area=<name>`. An empty `area=` means **Not in a project**, which no
area name can collide with.

| Address | Shows |
| --- | --- |
| No `area`, as in every link from before | The whole repository |
| A listed project | That project |
| A name that isn't listed now, as after a rename | The whole repository, with a line that names the missing project |
| Any `area`, with a plan or slice of another project | That plan or slice, in its own project. The address is corrected |
| Any `area`, opened in an older version | The whole repository. It ignores the word |

### One place decides what belongs where

The server labels each plan and plan version with its project, and each worktree and recent
activity where it knows one. A question, a task or a machine's wait that names a plan or slice has
that plan's label. So another machine's task needs no label of its own. A task gets one only for
what its section doesn't show, such as its branch, and loses it with its slice when its evidence
conflicts. [Slice 7](#slice-7-live-t3-activity-of-the-project-folders) adds one for running T3
tasks. Without listed projects there are no labels, and the data is as today. The labels come
from what a build reads already, so they need no further Git command.

Pages filter by the label. Only the Hub also joins: a thread, its recent activity and its one-offs
can be one row. It joins them over the whole repository first and narrows afterwards. It places the
row once, by the evidence for everything the row stands for, and each part shares that place, also
where a filter shows it alone.

The first line below that names exactly one project decides. If a line names two, as with two
one-offs of one thread in different projects, the next decides. Two plans of one project still name
one project.

| Order | Evidence | Applies to |
| --- | --- | --- |
| 1 | The person's own choice: a one-off's plan or project, or where they started a thread | One-offs, threads and running T3 tasks |
| 2 | The plans and slices that its records name, or that the question names | Everything |
| 3 | A pull request of the repository that a slice names | Threads and running T3 tasks |
| 4 | A checked worktree whose branch is exactly a slice's branch | Tasks, recent activity and worktrees |
| 5 | The T3 project that has the thread, when it belongs to one listed folder | Threads, on the PC only. Running T3 tasks, also on a phone (Decision 7) |

- A plan takes its project from its version on the default branch, in every place. A changed
  `Area` line in a worktree moves nothing before it is merged.
- A task that names a plan or slice is always where that plan is, even in **Not in a project**. So
  no task stands apart from its plan.
- A plan that isn't on the default branch takes the `Area` of its first version in the list. All
  its versions stay together, so it is never counted twice.
- A plan without an area, or in an area that isn't listed, is not in a project. `Affects` never
  places a plan.
- A one-off's plan that the commit no longer has names no project. Its chosen project counts then.
- With no evidence, a thing is **Not in a project**. It is never guessed to be Shared.
- Placing only decides which list shows a thing. It attaches nothing to a plan
  ([Hub view, Decision 24](hub-view.md#decisions)).

### Counts that add up

Each thing has exactly one place. The projects plus **Not in a project** therefore equal the whole
repository, for plans, slices, running tasks, questions and worktrees. A total over everything
counts a repository once.

- **Not in a project** is an entry when it holds something. Each project's Hub says how many other
  things are there, with a link.
- The bar's "need you" and running numbers stay global, so nothing hides behind a chosen project.
- A project says "Nothing running" or an exact number only when that is known: the repository's own
  count is complete, and none of its running tasks is in **Not in a project**. Otherwise it says "At
  least 1 running" or "Running tasks not known".
- While local T3 sync is on, a repository's count isn't complete unless every listed folder was
  read. So a repository that lists a folder has no complete count before Slice 7.
- A slice that waits for one of another project shows that project's name. "Relied on by",
  replacement and lineage are always worked out over the whole repository.
- A decision that waits in a chat names no plan. It shows on the whole repository, on
  **Not in a project** and on All projects.
- Settings, Insights, Quota, machines, plan problems and gaps in the data stay per repository.

### T3 threads of the project folders

The threads of the listed folders are included (Decision 6). With T3 actions on, the server lists
the registered folder's threads and those of each listed folder. The commands that Upshot may run
don't name the T3 project of a folder, but each listed thread does. A **complete read** is one in
which every one of these lists succeeded. Only a complete read says what a folder means:

| T3's answer for a folder | Meaning |
| --- | --- |
| Another T3 project than the registered folder's | Its threads belong to this project |
| The same T3 project as the registered folder's | T3 has no project there. The folder says nothing |
| The same T3 project as another listed folder's | One T3 project covers both. The folder says nothing |
| No thread | T3's project isn't known yet |
| An error, or too slow | The read is partial. The Hub says whose threads may be missing |

- The server keeps these meanings in memory while the index's list is the same. A partial read uses
  one only if the folder still has the same T3 project. Before the first complete read a folder
  says nothing.
- After a partial read nothing is said to be missing. **Look for it**, reading, replying and
  **Tested, merge** answer "couldn't read T3's list" for a thread they don't find, never "none" or
  "gone". Otherwise a person could start the same work twice.
- Threads are merged by T3's IDs, so each shows once. The limit of 50 newest applies to each T3
  project, or a busy one would hide the others.
- A folder comes from the repository, so it isn't trusted. One function gives the folder for every
  list and every start, and checks it each time: the Hub's current commit lists it, it lies inside
  the registered checkout, and there is no link, junction or Git repository of its own on the way.
  The checks in `localWindowsPath` still apply. A folder that fails isn't asked, and counts as a
  list that failed. A page never sends or chooses a folder.

A start in a project's Hub runs `thread start` in that project's folder, with today's checks. The
line under the box says only what is known: "Starts in Beacon's T3 project", "Starts in
apps/beacon", or "T3 Code has no project for apps/beacon, so this starts in Lantern's". A project
without a folder starts in the main folder, and so does the whole repository's Hub.
**Not in a project** has no box.

The box has one text for each repository. A sent text remembers the project it was sent from, and
its thread stays there. **Try again** and **Start another anyway** use that project in whichever Hub
they are pressed. If it isn't listed any more, nothing starts.

### Other devices

- **A paired phone** gets the project names and labels, and the same entries. A running T3 task has
  its project's name there too (Decision 7), so its running counts are those of the PC. It gets
  nothing else from T3 threads and never learns the folders or a person's choices. It places recent
  activity by that work's own records and branch, so its Hub can differ from the PC's.
- **The receiver and the companion** stay as they are: one approval and one entry for each
  repository (Decision 8). The feeds hold no project name.
- **Another PC's tasks** come through those feeds. One that names no plan is in **Not in a
  project**.

### The mockup

[Revision 2](mockups/repository-projects/2.html) is approved with the grouped list (Decision 3). It
shows the words for running tasks, the wording under the box, and **Not in a project** on a phone.
One thing isn't drawn: until Slice 5 a project's Hub has a link to the repository's Hub in place of
the box.

Slices 2 to 6 share that one file. A slice that writes its summary drops only its own `Mockup:`
line. Whoever writes the last of the five summaries deletes the file.

### Order of the builds

Each slice needs what an earlier one adds: the labels (1), the address and picker (2), a project's
Hub (3), remembered starts (5) and the folder checks (6). Slices 4 and 5 don't need each other.
Slice 7 needs the phone's entries (4) and the folder checks (6).
Slices 1 to 3 are the first useful release.

## Slices

No slice commits `dist/`. Each one passes the app's build test, which checks the size of every
built file. If one grows past its limit, the slice moves code between the groups in `app/build/`
and never raises a limit.

### Slice 1: List projects in the index

- **Status:** merged in #461
- **Merge:** on green
- **Touches:** `app/server/plan-tools/**`, `app/server/builder/**`, `app/server/plans/**`, `app/server/snapshots/**`, `app/shared/plan.ts`, `app/shared/project.ts`, `app/shared/hub.ts`, `app/demo/**`, `app/tests/**`, `references/plan-format.md`, `docs/adopting.md`, `PRIVACY.md`

The planning index can list projects. A new owner module, `app/shared/repository-projects.ts`, holds the one placing rule. The server labels the PC's project section (plans, versions, worktrees, tasks) and Hub section (plans, recent activity) from what a build reads already. The folders are only in the Hub section. The demo has Lantern, with four projects, a plan without an area and one that only a worktree has.

Rules:

- The list and each plan's project come from the Hub's verified default-branch commit, never from the checkout. When the Hub section is unavailable there are no names and no labels.
- A plan's project is that of its default-branch version, in every version. A plan that is not there takes the `Area` of its first version in the list. No area, or an area that is not listed, is not in a project.
- With evidence, the first line that names exactly one project decides. A line that names two leaves it to the next, and two plans of one project name one.
- Work that names only plans in no project stays there; its branch moves nothing. A plan that the section does not know decides nothing, also when sharing is on.
- A task that names a slice the section shows has no label of its own: `projectIn` reads the plan's. A label exists only for what the section does not show, such as a branch or a planning task's plan. When the combined evidence of a task conflicts, it has no place.
- A branch is a slice's when its last `/` part is `<plan>-<id>`. For work, it also counts only if the worktree was on it no later than the record's last report or end (hub-view/26). A worktree row takes its current branch.
- The records of one session, seen by a hook and by T3, give its task and its activity one place.
- A task's own records decide its place. A session that goes on after its tasks is placed by all of them together, so tasks in two projects leave it to the branch.
- With any problem in the list, the Dashboard reads none of it.

### Slice 2: Projects in the picker and the views

- **Status:** merged in #463
- **Merge:** after testing
- **Depends on:** Slice 1
- **Touches:** `app/client/frame/**`, `app/client/shell/**`, `app/client/plans/**`, `app/client/plan-reader/**`, `app/client/timeline/**`, `app/client/running/**`, `app/client/needs-you/**`, `app/server/builder/**`, `app/server/protocol/**`, `app/server/snapshots/**`, `app/shared/**`, `app/tests/**`, `docs/work-dashboard.md`

The dashboard uses the repository's existing project labels to narrow each entry. It preserves the chosen entry in links and resolves cross-project plan and slice destinations against the whole repository.

Rules:

- An absent `area` selects the whole repository. An empty `area=` selects Not in a project. An unavailable name falls back to the whole repository with a notice.
- Plans, slices, worktrees, tasks, questions, reports and milestones follow their existing placement. Cross-project dependencies and cycles use the whole repository, and slice subagent evidence uses repository coverage.
- The global Needs you and Running controls open their global views. The picker keeps the current Running or Needs you view when selecting a listed repository entry. Links from another repository or a global view keep their whole-repository destination unless they explicitly name an entry.
- Corrected addresses preserve Back and same-project plan filters. When a slice or Timeline item determines the project, a plan filter belonging to a different project is cleared with its worktree. Question links preserve their plan and worktree parameters.
- The dashboard counts each repository once in its global totals. Each overview filter checks each entry's work.
- Named projects qualify their counts when repository coverage is incomplete or a running task is unplaced. Not in a project gives an exact running count when repository coverage is complete. The picker counts each unplaced thing once, and Active reflects uncertainty at the entry level.
- When local T3 sync is enabled, a repository with listed folders has incomplete running coverage locally and in its activity feed. Enabling or disabling sync and root health changes refresh published coverage, including an empty successful poll. Hub pages receive project names without folder paths.
- Phone-width views and the Hub show the whole repository with an explanation when a project is named.

### Slice 3: A project's Hub

- **Status:** merged in #465
- **Merge:** after testing
- **Depends on:** Slice 2
- **Touches:** `app/client/hub/**`, `app/server/builder/hub-activity.ts`, `app/server/t3-threads/**`, `app/shared/hub.ts`, `app/shared/hub-threads.ts`, `app/demo/**`, `app/tests/**`, `docs/work-dashboard.md`, `PRIVACY.md`

The Hub places joined rows on the PC using plan, pull request and existing activity evidence. Project views narrow the timeline, filters, open plans and archive. The repository remains the owner of kept items and archive choices.

Rules:

- Attachments and session plans distinguish a known unplaced plan from a missing plan. Repository pull requests and checked worktree branches supply separate lines of evidence. A conflicting line leaves placement to the next line. Standalone activity keeps its server placement, while joined rows use session plans and server placement for records without sessions. A record only supplies separate branch evidence when it has a session.
- Attachments, suggestions, replacement, lineage and dependency reach use all relevant plans and work in the repository.
- The PC-only Hub receives plan names linked to existing session hashes. Phone and machine projections keep their current fields.
- A thread joins active work only. An archived one-off keeps its own place. Every part of a joined row shares its place across filters.
- Drafts, menus, confirmations and attachment fields keep their joined row in view while its project still exists. A renamed project drops its old hold.
- Cross-project attachment links make a regular history entry. An attached item links back to the Hub currently holding its row. Project Hubs link to the repository start box while it is available. The unplaced link waits for a known nonzero count.
- The repository Hub labels each placed row. Slice cards name the project of a cross-project dependency.
- On the desktop the Hub shows the named project. This replaces Slice 2's rule for the Hub. Phone-width views still show the whole repository.
- The top bar sizes itself from its contents. Long project and plan names shorten first, and the right side takes a second row only when they cannot shorten further. The width where that begins depends on the system's font. Nothing overlaps or scrolls sideways from 1100 px up.

### Slice 4: Projects on a paired phone

- **Status:** proposed
- **Merge:** after testing
- **Depends on:** Slice 3
- **Touches:** `app/client/frame/**`, `app/client/shell/**`, `app/client/plans/**`, `app/client/hub/phone-*.tsx`, `app/client/timeline/**`, `app/client/needs-you/**`, `app/client/running/**`, `app/server/builder/hub-activity.ts`, `app/server/builder/index.ts`, `app/server/builder/phone-hub.ts`, `app/shared/hub.ts`, `app/tests/**`, `docs/work-dashboard.md`, `PRIVACY.md`

Mockup: [Projects, revision 2](mockups/repository-projects/2.html), shared by Slices 2 to 6

**Outcome** A paired phone has the same entries, and the Hub of each project to read.

**Changes for members** The row of chips on a phone also holds the listed projects.

The slice covers:

- The chips and their counts in Plans, Running, Timeline and Needs you, and the phone's Hub. A
  narrow window on the PC gets the same, apart from the Hub. Slice 2's message for phone width goes.
- The project names and the label of each recent activity as new named fields of the strict phone
  Hub section. `phoneActivity` gets the checked worktrees for this and passes on only the label. No
  branch, folder or thread's place goes there. The running T3 tasks get their label in Slice 7.

**Verify** A test places a phone's activity by its branch and finds no branch in the section.
Another adds a folder and T3 threads to the PC's Hub section, and the phone's sections don't change.
A page from an earlier version offers a reload and never shows a partial Hub. A journey at 390 px
reads Beacon's plans, Hub and questions, and checks that a long row of chips scrolls with touch and
keyboard.

### Slice 5: Remember the project a person chose

- **Status:** proposed
- **Merge:** after testing
- **Depends on:** Slice 3
- **Risk:** migration, data
- **Touches:** `app/server/database/migrations/hub-items.ts`, `app/server/database/migrations/hub-starts.ts`, `app/server/hub-items/**`, `app/server/t3-threads/**`, `app/shared/hub-items.ts`, `app/shared/hub-threads.ts`, `app/client/hub/**`, `app/tests/**`, `docs/work-dashboard.md`, `PRIVACY.md`

Mockup: [Projects, revision 2](mockups/repository-projects/2.html), shared by Slices 2 to 6

**Outcome** A person can put a one-off into a project without a plan, and a thread they start from
a project's Hub stays in that project.

**Changes for members** A one-off's menu has **Choose its project**. The box is back in a
project's Hub. Its threads still start in the main folder, and the line under it says so.

The slice covers:

- New nullable columns, each table's as a new step, by the rules of
  [hub-view/12](hub-view.md#slice-12-attach-a-one-off-to-a-plan) for a new stored fact. `hub_items`
  gets the chosen project. `hub_starts` gets the project and the folder of the start. No folder
  means the registered one, which is every start before Slice 6.
- A choice compares what the page showed, can be undone, and names a project that the Hub's commit
  lists. A plan wins over a chosen project, which stays stored for a later detach.
- Keeping recent activity stores nothing about its project. Once its records and thread are gone it
  is in **Not in a project**, and the person can choose.
- A start from a project's Hub names that project. A build start from any Hub gets its slice's
  project from the server, or none if its plan has none. If the page names a project that isn't
  listed, nothing starts.
- The box as [described above](#t3-threads-of-the-project-folders). After a press that seemed lost,
  the page also compares the project before it says which text started.
- A stored name that is no longer listed counts as no choice. The row says "Chosen: Beacon, which
  is not a project now", and the choice works again when the name returns.

**Verify** Tests upgrade a database of the current release with items and starts, and lose nothing.
They cover two windows that choose at once, an Undo after another change, an unreadable value, a
rename and its return, an attached plan that left the default branch, and `dashboard remove`. A
start from Shared keeps its row in Shared before and after its thread appears. **Try again** in
Beacon's Hub, or in the repository's, starts Shared's text for Shared. A build start keeps its place
after its code is deleted.

### Slice 6: Threads and starts in the project folders

- **Status:** proposed
- **Merge:** after testing
- **Depends on:** Slice 5
- **Risk:** security, concurrency
- **Touches:** `app/server/t3-threads/**`, `app/server/programs/t3.ts`, `app/shared/hub-threads.ts`, `app/client/hub/**`, `app/demo/**`, `app/tests/**`, `docs/work-dashboard.md`, `AGENTS.md`, `PRIVACY.md`

Mockup: [Projects, revision 2](mockups/repository-projects/2.html), shared by Slices 2 to 6

**Outcome** The Hub shows the T3 threads of each listed folder (Decision 6), and a start from a
project's Hub runs in that folder.

**Changes for members** A folder in `## Projects` that is a T3 project of its own brings its
threads into the Hub. The existing T3 switch covers this, and its text says so.

The slice covers:

- The lists, their merging and the safety checks under
  [T3 threads of the project folders](#t3-threads-of-the-project-folders).
- The first step measures how many lists can run at once and still end within the limit of 8
  seconds. That sets the most folders that Upshot supports. In a repository with more, no listed
  folder is asked, and its Hub says so. If the owner's repositories don't fit, the slice stops there
  and brings the numbers to the owner.
- Reading, replying, **Tested, merge** and **Look for it** ask first the folder that last had the
  thread, or that the start used, after the same checks. That memory is only a hint. They ask the
  other lists when the thread isn't there. A thread must be in a list that was just read.
- **Look for it** links an only match, and says that there is none, only after a complete read that
  includes the folder of the start. If that folder isn't listed any more, it says that it can't
  tell.
- A start stores its folder, and checks it again after T3's list. If the check fails then, nothing
  starts. It never falls back to another folder unasked.
- One start at a time for each repository, as today. The code of a build keeps naming the
  registered folder, as `references/hub-code.md` says.
- The edit of `AGENTS.md`: the fixed list, and the one `thread start` for a press, may also name a
  folder that the default branch's index lists and that passes the checks.

**Verify** Tests cover each row of the table of T3's answers, a thread in two lists, the switch
turned off between two lists, and a stop of the server. With one list failed, and with the
registered folder's list failed, no folder gets a new meaning, a started thread isn't called
missing, no only match is linked, and a reply says "couldn't read". For the folder they cover a
link, a junction, `..`, a nested Git repository, and a folder that left the index or became a link
after a thread was found in it. The owner then tests with a throwaway repository that has two T3
projects, as [the Hub view describes](hub-view.md#how-the-owner-tests-it). This includes a fix,
because it isn't confirmed that T3 makes its worktree from a T3 project in a subfolder. If it can't,
a fix and a build start in the main folder, and the box says so.

### Slice 7: Live T3 activity of the project folders

- **Status:** proposed
- **Merge:** after testing
- **Depends on:** Slice 4 and Slice 6
- **Risk:** concurrency, security
- **Touches:** `app/server/t3-sync/**`, `app/server/t3-threads/**`, `app/server/snapshots/**`, `app/server/data/**`, `app/server/builder/**`, `app/server/protocol/**`, `app/server/hub-items/**`, `app/client/running/**`, `app/tests/**`, `docs/work-dashboard.md`, `AGENTS.md`, `PRIVACY.md`

**Outcome** Running includes the live T3 threads of the listed folders, each in its project, on the
PC and on a paired phone (Decisions 6 and 7).

**Changes for members** With local T3 sync on, tasks in a listed folder's T3 project show in Running
and count for that project. A paired phone shows the project's name for them.

The slice covers:

- **One turn for each repository.** The sync's rotation stays as it is. In its turn a repository's
  lists are read at once, with the function, folder checks and rules for a complete read of Slice 6.
  So the lists that are compared are always from one moment. The sync keeps its own meanings,
  because T3 actions can be off.
- **A partial read** counts as a failed one for the repository's running count. Before the first
  complete read a folder places nothing: its tasks are in **Not in a project**, and each project
  says "At least" or "not known".
- **The sample carries what may place it:** the project of its folder, and the thread's pull
  requests, which T3's list has. The server adds the plans and projects that the person chose for
  that thread. A new choice counts with the next sample.
- **The build places the task** with the same function and order as the Hub, so evidence 1 to 4 come
  before the folder. The name goes into the task's label of Slice 1, in the live tasks of
  `project:<id>`. That section is published when a sample arrives or expires, so the label goes with
  its task. Nothing reads `hub:<id>` for it.
- **A changed list of projects** drops the meanings and is used from the next turn. Today `follow`
  keeps an old target while its folder is the same.
- A thread without a worktree counts as in the registered checkout. A thread in two lists is one
  task.
- Reports and history for other machines and the receiver copy a sample's fields by name into strict
  schemas. They name none of the new ones.
- The first step measures a turn with the owner's repositories. A poll has 24 seconds for at most
  four repositories, reads four threads' details for each, and a sample lasts 60 seconds. If an
  existing repository's samples would expire, the slice stops there and brings the numbers to the
  owner. With more running threads than the details keep fresh, the count stays "At least".
- The edit of `AGENTS.md` names the folders that the sync may list.

**Verify** Tests with an invented T3 cover:

- A task placed by its folder, with the same place and counts on the PC and the phone. "Nothing
  running" shows for Beacon once every list was read and nothing runs, and never before.
- Evidence 1, 2, 3 and 4 that each name another project than the folder does.
- A failed list, before and after the first complete read, a slow folder, one that leaves the index,
  a removed T3 project, the switch turned off, and a thread in two lists.
- A label that ends when its sample does, without a new Hub section.
- Reports and history that are byte-identical with and without the new fields.
- A page from the version before, on a phone. It ignores the label and still shows every task.

### Slice 8: Projects on the private receiver

- **Status:** proposed
- **Merge:** after testing
- **Depends on:** Slice 4
- **Gates:** the owner has used Slices 2 to 4, wants projects on the receiver after all (Decision 8), and approves that their names leave the PC
- **Risk:** security, shared protocol

**Outcome** A paired viewer sees the listed projects of a shared repository.

One approval still covers the whole repository. The names and labels need a negotiated field, so
an older source or receiver keeps one entry. A plan pull request adds the detail first.

**Verify** Tests cover an older source, an older receiver, two sources with different lists, and a
withdrawn approval.

## Follow-up in slotbench

Approved (Decision 9). A separate thread applies it once this plan is merged. It is no slice of this
plan. One plan pull request there adds `## Areas`, `## Projects` and an `Area` line to each of the
67 plans. The Upshot version it pins, 5.3.0, accepts all of it, and color by area works at once. The
projects show when a release with Slices 2 and 3 is installed.

| Project | Folder | Plans |
| --- | --- | --- |
| Emotiona | `apps/emotiona` | The other 52, with `guided-tour` |
| Mechanaria | `apps/mechanaria` | `mechanaria-engine`, `mechanaria-studio` |
| Scenaria | `apps/scenaria` | `workspace`, `generation-fidelity`, `concept-layers`, `prompted-redesign`, `ui-revision-v2`, `guided-tours`, `scenaria-rename`, `scenaria-move` |
| Shared | None | `slotbench-monorepo`, `slotbench-shared-ui`, and with `Affects: Emotiona`: `ci-performance`, `ci-reliability`, `frontend-rust-isolation` |

## Considered and set aside

- **One registration for each project.** Two registrations of one Git folder make it unclear whose
  a session is, live T3 sync drops both, and Git would be read once for each.
- **A section for each project, built by the server.** It would send the same plans several times
  and need a new kind of stored ID.
- **Projects side by side in the list,** each with its repository's name. Grouping shows what adds
  up (Decision 3).
- **Every area is a project.** Areas are topics in many repositories, this one included.
- **A setting on each PC.** Two PCs and a phone could then disagree. The index is shared and
  reviewed.
- **Hooks that store a session's folder.** They would record more, and a session started at the
  repository's top would still say nothing.

## Risks

- **Much may land in "Not in a project" at first.** That is honest, and Slices 5 to 7 shrink it.
  Until Slice 7 no project of a repository with folders has an exact running count while T3 sync is
  on. After it, another PC's task without a plan still leaves "At least".
- **A dropped `area` in one of many links shows the whole repository.** Nothing breaks, but it
  confuses. The journey in Slice 2 checks the links of every view.
- **The thread list doesn't say which folder a T3 project has.** So a T3 project without threads
  isn't recognized before its first one.
- **More lists take longer.** One took 0.6 to 2.5 seconds, so Slices 6 and 7 measure first.
- **A contributor could list a misleading folder.** The checks keep it inside the checkout, and a
  start still needs the owner's press beside a line that names the folder.
