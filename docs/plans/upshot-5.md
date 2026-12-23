# Upshot 5.0

**Status:** proposed

Proposed on Dec 22, 2026 from a measured critique of how Upshot plans and builds its own
work. No slice is authorized. Merging this plan approves what it proposes, including the
[choices listed below](#choices-that-merging-settles).

[Planning index](../plans.md)

**Goal** A person using Upshot brainstorms, approves a plan and does the testing they
choose. Upshot does the rest in less time and with fewer tokens, keeps the quality of what
it ships, and can say at any moment what every plan is for and what is running.

## Why

The numbers cover this repository from Dec 13 to 22, 2026. They come from GitHub's records
of 363 pull requests and the last 1,000 CI runs, and from the record of one nine-slice
build, [dashboard-restore](dashboard-restore.md), called the sample build here.

- **CI is the largest wait.** `Validate package` on slice branches took a median of 13.9
  minutes, and 18.9 since Dec 21. Its steps run one after another in one job per system. A
  slice runs all of it a median of three times, because the workflow asks for a draft push,
  fix pushes, and a ready push that edits the plan. 51 of 100 slice branches had a failed
  run. Of 62 failing steps sampled, 40 were browser journeys; how many were flaky is
  unknown.
- **A finished slice waited.** The sample build's last slice was green at 21:20 UTC and
  merged at 00:06, because the notification for its coordinator came 2 h 45 min late. The
  cause is not known.
- **A third of pull requests are bookkeeping.** 120 of 360 merged ones were plans, status
  changes and Finish updates. One one-slice plan shipped as four pull requests.
- **The coordinator reads and relays too much.** The sample build took 14 hours and 101
  coordinator runs. The build skill has a coordinator read files that total 311 KB. Every
  review finding passes through it twice, and three slices each reported one harmless
  problem.
- **Review earns its cost.** All three first reviews sampled found material defects, and one
  of three rechecks found a serious one only partly fixed.
- **The gates missed a regression.** [Upshot 4.0](dashboard-4.md) rebuilt the Dashboard in
  20 slices that passed review and CI. Eleven later slices restored what it had lost.
- **Plans feel like orphans.** 34 plans began within ten days. 17 slices in six of them are
  still `proposed`. Eleven plan files link no other plan, and the index gives no date, state
  or lineage.
- **Routing rules overflow.** Eight routing pages total 102 KB. One contributor's personal
  instructions grew to 19 KB, mostly dated exceptions that override each other. The likely
  reason is that stored preferences hold one exception at a time.

## Decisions

1. "I want to make Upshot great and amazing that results in quality software, pretty
   automatic with minimal human intervention outside of brainstorming, but also not a slow
   moving token hog either." (user, Dec 22, 2026)
2. Improvements come in two groups. Those independent of T3 Code work in every harness
   Upshot supports. The others use T3 Code's integration (user, Dec 22, 2026).
3. How plans, slices and reviews work is itself in scope: parallel work, conflicts, token
   use and slice size. "CI is a big time-cost." (user, Dec 22, 2026)
4. Capture the whole critique in one plan for Upshot 5.0 (user, Dec 22, 2026).
5. 5.0 includes a hub. "Consider a fan out approach where there's a persistent durable
   orchestrator, who is responsible for registering and managing plans. I think that's the
   missing piece for me, a central trunk or hub that is making plans feel disjointed."
   (user, Dec 22, 2026)
6. The hub also decides what builds next across plans and enforces one limit on running
   work, instead of only registering and showing plans: "I kind of prefer the latter. A
   single entry point." (user, Dec 22, 2026)

## Proposed design

Everything from here to the slices is proposed, not decided. This plan changes Upshot's
guidance, plan tools and CI. It does not release 5.0, change another repository or anyone's
personal instructions, or redesign a Dashboard screen.

### The hub

The **hub** is the one place where plans are registered, ordered and started. It is made of
state, not of a conversation that never ends: a session that runs for days loses its context
to compaction and costs more each turn. It has five parts:

- the **registry**: each plan's area and predecessor, kept in Git (Slice 5);
- the **ledger**: a record on this machine of each brainstorm, plan, build and slice session
  (Slice 6), and of the **slots**, the places for slices that may run at once (Slice 7);
- the **queue**: one order for ready slices across all plans, worked out by a command (Slice
  9);
- a role that any session can take by reading these (Slice 11);
- one pinned thread that plays the role, on a host that has threads (Slice 31).

**The hub decides by command, not by a model's judgment.** The limit is a lock in the
ledger. So there is one entry point without one point of failure: any session can run the
commands, and work waits only for a slot, never for a hub thread.

**The hub is never in the message path.** Sessions write their state to the ledger, and the
hub reads it when asked or on a schedule. It relays nothing. Builds still run in their own
coordinator sessions, which order the slices inside a plan, launch them, choose models and
merge. Otherwise the hub would repeat the coordinator's relay cost one level up.

The owner makes two settings:

| Setting | Default | Where it is stored |
| --- | --- | --- |
| How many slices may run at once | 3 on each machine | The ledger folder on that machine, for all its projects |
| What goes first | The order of the areas in the index | The index, in Git. "Build this first" and "pause that" go in the project's ledger, and win |

### Targets

Slice 33 measures these after one real build under 5.0:

| Measure | Now | Target |
| --- | --- | --- |
| Full CI runs per slice, median | 3 | 2 or fewer |
| `Validate package` on a ready slice, median | 18.9 min | 10 min or less |
| Coordinator runs per slice | about 11 | 4 or fewer |
| Bookkeeping share of pull requests | 33% | 15% or less |
| What a coordinator must read | 311 KB | 150 KB or less |
| Longest wait of an `on green` slice after its checks pass | 2 h 45 min | 10 min |

### Choices that merging settles

1. **The planner proposes merge policies.** Today a `Merge` item records only the owner's
   own words. Slice 28 reverses that: merging the plan confirms the policies it proposes.
2. **A merged plan authorizes its slices** without a second pull request, unless the owner
   said `plan only` (Slice 15).
3. **A ready slice waits for its own review**, within a limit. Today none does (Slice 18).
4. **`Risk` and `Touches` are built-in, optional fields** (Slice 22), not fields that each
   repository declares.
5. **The two defaults above** for the hub's settings.

### Order of the builds

A 5.0 build runs under the installed 4.5 guidance. CI changes help as soon as they merge.
Guidance and commands take effect with the 5.0 release, which also rebuilds `dist/`; until
then, new commands run from source. The proposed order is three builds, and the owner can
name the first when merging: **Slices 1 to 4** for CI, **Slices 5 to 20** for the hub, state
from Git and a thinner coordinator, then **Slices 21 to 31**. Slices 32 and 33 wait for
gates.

| Can start | Slices |
| --- | --- |
| At once, together | 1, 2, 5, 6, 12, 16, 17, 18, 19, 21, 22, 24, 27, 29, 30 |
| After one round | 3 and 4 (after 2), 7 (6), 8 (5, 6, 12), 10 (5, 12), 13 and 15 (12), 20 (16, 17, 19), 23 (18, 22), 25 (24) |
| Later | 9 (7, 8, 16), 11 (9, 10), 14 (12, 13), 26 (19, 25), 28 (15, 22), 31 (11) |

**Shared files.** One slice owns each file's shape. The others change only the sentences
their rule contradicts, in this merge order:

- `.github/workflows/validate.yml`: Slice 2 owns it, then 3.
- `skills/upshot-build/SKILL.md`: Slice 20 owns it and merges last in its build. Slices 7,
  9, 14, 15 and 18 put their rules in the pages under its `references/`.
- `references/ci-completion.md`: one section each, in the order 3, 4, 14, 15, 28.
- `references/plan-format.md`: Slice 5 owns the header and index, 14 the summary, 15 the
  states, 22 the fields and 28 the `Merge` section.
- `skills/upshot-plan/planning-with-plans.md`: 5, then 15, 21, 22, 28.
- `app/server/plan-tools/`: Slice 12 owns `cli.ts` and `plan-queries.ts`. Slices 5 and 22
  change `plan-status.ts`. Other commands are modules of their own.
- `tests/scenarios.md` is 211 KB of the 256 KiB a file may have. A slice that adds scenarios
  removes those for the rules it retires.

### Merge policies to confirm

These follow Slice 28's rule: `on green`, except the last slice members see in each area and
any slice with a named risk.

| Slices | Proposed policy | Reason |
| --- | --- | --- |
| 1, 2, 3, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 19, 21, 22, 24, 25, 28, 30, 32, 33 | on green | Contributor-only, or a later slice in the area is tested |
| 4 | after testing | Merges happen with no session present |
| 7, 15 | after testing | Two coordinators compete for one slot or slice |
| 27 | after testing | It stores consent to send work to another provider |
| 11, 20, 23, 26, 29, 31 | after testing | The last slice members see in its area |

### Slices still open in other plans

The slice that absorbs or supersedes one edits that slice's section in its own pull request.
This is an exception to editing only its own section.

| Slice | Proposal |
| --- | --- |
| `antigravity-plugin-reliability/1` | Absorbed by Slices 19 and 20. The build skill is 38,821 bytes against the 24,000 that host loads |
| `antigravity-plugin-reliability/2`, `/3` | Left. Refresh and install guidance for one host is separate work |
| `build-slice-table/1` | Absorbed by Slice 20, with the table that Slice 16 prints |
| `dashboard-freshness/2` | Superseded by Slice 8, which names the source of what it read. The page files this slice names are gone since 4.0 |
| `host-aware-routing/3`, `/4` | Left. Revisit after Slice 24, whose floor may meet the same need |
| `host-aware-routing/5` | Superseded by Slice 24, which weighs measured readings instead of a dated table of estimates |
| `routing-defaults/1`, `/2` | Superseded by Slice 25. Their plan says the trial would often settle nothing |
| `worktree-cleanup/6` to `/12` | Left, as one later build. They are real defects outside this aim |

## Slices

### Slice 1: Repeatable baseline

- **Status:** proposed

**Outcome** One command turns exported GitHub records into the numbers in Why.

- `node app/cli/entry.ts measure` reads JSON that an agent exported with `gh`, contacts
  nothing, and prints text or JSON. `docs/contributing.md` gives the exports and
  definitions.
- For each slice: full CI runs, failed runs by step, time to merge and changed lines. For
  the repository: the bookkeeping share, the longest wait after green, the wait for runners.
- A pull request that matches no slice, by its `Slice:` lines or branch name, is listed.

**Verify** Tests cover a rerun, a cancelled run, a shared pull request and missing data. The
Dec 13 to 22 export gives the numbers in Why, or differences are explained.

### Slice 2: Parallel CI jobs behind the required names

- **Status:** proposed

**Outcome** Checks run side by side, and the two required checks pass only when every
expected job has passed.

- Separate jobs for lint and types, unit tests, the out-of-the-box and Python tests, the
  installed-runtime tests and the journeys. Linux journeys and Windows unit tests are split
  further: each took about ten minutes on Dec 22.
- `test (ubuntu-latest)` and `test (windows-latest)` become small jobs that need the others.
  They fail when one failed, was cancelled, or was skipped for a reason that the `changes`
  job did not give. They also cover the `npx` jobs and the receiver's systemd run, a
  separate workflow that no required check waits for today. `AGENTS.md` says that they cover
  all.
- The journeys upload one merged report that marks a test which passed only on a retry.

**Verify** Trial pull requests with a failing journey, a failing `npx` job and a docs-only
change each give the right required result. The pull request gives times before and after.

### Slice 3: Fast checks on a draft

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** A draft runs only lint, types and unit tests on both systems. The slow jobs,
which Slice 2 separates, run once the pull request is ready.

- The `ready_for_review` event, and a concurrency group that stops a run a newer one
  replaces.
- A draft's final jobs report other names, such as `draft (ubuntu-latest)`. A draft and its
  ready run share one commit, so a fast pass under the required names could let it merge
  before the full run ends. A draft cannot merge, so a missing check does no harm.
- [CI completion](../../references/ci-completion.md) and [project
  setup](../../references/project-setup.md) recommend the same to projects that adopt plans:
  finish review, fixes and the affected journeys on the draft, then mark it ready once.

**Verify** On a trial with auto-merge turned on right after the pull request was marked
ready, nothing merges before the full run passes. A draft push starts no journey.

### Slice 4: Auto-merge for `on green`

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** A reviewed `on green` slice merges when its checks pass, even with no session
awake.

- When a slice is reported ready and reviewed, the coordinator runs the merge recheck and
  turns on the host's auto-merge for that exact commit, if no unmerged slice is ahead of it.
- GitHub keeps auto-merge on after a push, so whoever pushes turns it off first and reports
  again. A hold or a changed policy turns it off too.
- Auto-merge waits only for required checks. So it is used only where `AGENTS.md` says that
  they cover every check, as they do here after Slice 2. Elsewhere merging works as today.

**Verify** Scenarios cover a later push, a policy change, an earlier unmerged slice and a
host without auto-merge. One real slice merges this way while its coordinator is idle.

### Slice 5: Plan registry and intake

- **Status:** proposed

**Outcome** Every plan says where it belongs, and new work joins the plan it belongs to.

**Changes for members** Plan shows the area's open plans and slices, then asks once whether
the work is a new plan, an addition to a plan, or a slice in an open one.

- Two optional lines below a plan's status, `**Area:** <name>` and `**Follows:** <link>`.
  The index lists its areas in `## Areas`, in order of priority, and groups its rows under
  them.
- `plans check` requires the lines to agree with the index only where areas are declared.
  Older pinned commands ignore them, so both versions pass.
- The question comes before any text is written, also when Brainstorm hands over. A
  follow-up of one or two slices defaults to an addition. It also asks which of the area's
  `proposed` slices to absorb, supersede or keep.
- As one exception to leaving complete plans alone, this slice adds the lines to every plan
  here. The owner corrects this list in its pull request. An arrow means "is followed by".

| Area | Plans |
| --- | --- |
| Plan workflow | `waypoint-2` → `adoption-guide` → `upshot-init`; `waypoint-2` → `thread-titles` → `thread-title-stages`; `waypoint-2` → `build-slice-table`; `waypoint-2` → `planning-and-review` → `automated-plan-build` → `worktree-cleanup`; `automated-plan-build` → `upshot-5` |
| Routing | `waypoint-2` → `upshot-routing` → `routing-evidence` → `host-aware-routing` → `routing-defaults` |
| Install and release | `waypoint-2` → `upshot-update` → `upshot-release` → `plugin-freshness` → `antigravity-plugin-reliability`; `upshot-routing` → `readme-3` |
| Dashboard | `upshot-routing` → `work-dashboard-repair` → `dashboard-redesign` → `dashboard-freshness` → `ad-hoc-activity` → `dashboard-hooks-reliability` → `timeline-v2` → `timeline-redesign` → `dashboard-4` → `timeline-queue` → `activity-freshness` → `t3-worktree-coverage` → `one-dashboard` → `dashboard-restore` |
| Several machines | `activity-freshness` → `cross-machine-activity` → `receiver-dashboard-companion` → `receiver-reliability` |

**Verify** Tests cover an index with and without areas, a plan under the wrong heading and a
loop of predecessors. The 4.5 command still passes here. Scenarios cover each answer.

### Slice 6: Session ledger

- **Status:** proposed

**Outcome** Each brainstorm, plan, build and slice session leaves one record of what it owns
and whether it waits for the owner.

- An optional record in the run files that `app/server/library/observations.ts` already
  keeps on this machine, not a second store: the kind of session, plan and slices, branch,
  pull request, state, last-seen time and what it waits for.
- `dashboard publish` writes it. The session that talks to the owner writes for itself, and
  a build for its workers, as now. An unregistered project keeps no record, and nothing
  registers silently.
- The feeds to a phone or another machine do not carry it, and `PRIVACY.md` says so.

**Verify** Tests cover two sessions writing at once, an older run file, and unchanged feeds.

### Slice 7: Slots

- **Status:** proposed
- **Depends on:** Slice 6

**Outcome** No more slices run on a machine than its owner allows, however each build
started.

**Changes for members** You can set how many slices run at once. The default is 3, because
each ready slice starts many CI jobs and the host limits how many run together.

- `hub limit <n>`, and `hub slot take`, `refresh` and `release`, on one file for all
  projects on the machine, with Slice 6's storage and lock. Taking a slot above the limit is
  refused.
- A coordinator takes a slot before it launches a slice, and gives it back when the slice
  merges, stops, or waits for the owner. Work that comes back goes ahead of new slices.
- Free slots become the `maxConcurrent` of [routed
  assignments](../../references/routed-assignments.md#preview-and-reserve), whose
  reservations still track provider allowance. If no model is eligible, the slot goes back.
- The slice's session refreshes its slot at each checkpoint and through session hooks. After
  two hours without a refresh it expires. Running work is never stopped: it takes a slot
  again, even above the limit, and new slices wait.
- The limit holds for one machine. The private receiver shows other machines' work but
  cannot hold a lock, so each machine has its own limit, and the command says so. A
  coordinator that cannot use the slot file runs one slice at a time.

**Verify** Tests race many claims for the last slot and expect one winner. They cover a
crashed session, a late refresh, a lowered limit, two projects and a build started without
the hub.

### Slice 8: `hub status`

- **Status:** proposed
- **Depends on:** Slice 5, Slice 6, and Slice 12

**Outcome** One command shows every plan by area, who works on what, and what needs the
owner.

- It joins the areas of Slice 5, the ledger of Slice 6, and the dates and states of Slice
  12. This is also the plan map: each area's plans in the order they follow each other, with
  dates, state, open slices, a one-line goal and the sessions at work.
- One list of what waits for the owner, from the ledger and the inbox, and one count of
  running slices. A record not seen for an hour is shown as unknown.
- Text and JSON, without needing the Dashboard server. It names the branch it read and how
  far the checkout is behind.

**Verify** Tests cover no areas, no ledger, a stale session and two builds. Every plan
appears once.

### Slice 9: The build queue

- **Status:** proposed
- **Depends on:** Slice 7, Slice 8, and Slice 16

**Outcome** One queue decides which slice starts next across every plan, and it keeps moving
when no hub session is open.

- `hub next` orders what Slice 16 finds ready in each plan, seen through Slice 8, into the
  slots of Slice 7. It lists only authorized slices, and being listed authorizes nothing.
- The same inputs give the same order: the owner's "first", the area's place in the index,
  the older plan, then the plan's own order. Slices that change the same files do not start
  together.
- `hub first`, `hub pause` and `hub resume` keep the owner's words in the project's ledger.
  A paused plan gets no new slot, and its running slices finish.
- A slot is refused while another slice is ahead. One that was offered and not taken for 15
  minutes is passed over until it asks, so it blocks nothing.
- A coordinator that gives back a slot runs `hub next`. If the next slice's build is not
  running, or waits for a slot, it launches or wakes that build. Where it cannot, it names
  it to the owner.

**Verify** Tests give the same queue for shuffled inputs, and cover a gate, a pause, a
passed-over entry and shared files. In a trial with two plans and one slot, both finish with
no hub session.

### Slice 10: Retire stalled work

- **Status:** proposed
- **Depends on:** Slice 5 and Slice 12

**Outcome** Slices that nobody will build are found instead of forgotten.

- `plans stale` lists `proposed` slices in plans unchanged for 14 days, by the dates of
  Slice 12, and merged slices whose summary was never written.
- `plans check` warns, and still passes, about an area of Slice 5 where more than two plans
  have open slices, and about a finished plan that is not `complete`. This slice completes
  the two plans in that state, `t3-worktree-coverage` and `upshot-release`.

**Verify** Tests cover each side of 14 days, unknown history, which lists nothing, and the
exit code.

### Slice 11: The hub role

- **Status:** proposed
- **Depends on:** Slice 9 and Slice 10

**Outcome** The owner starts and steers all work in one place.

**Changes for members** A new skill, `upshot-hub`. Start chooses it for "what is going on",
"I have an idea", "build this", "what next", "pause that" and "tidy up".

- It uses `hub status`, the intake question, the queue of Slice 9 and the list of Slice 10.
  It reads them again on every turn and never answers from memory.
- It launches the brainstorm, plan or build session with a prompt that stands alone, and
  records it. Without thread launch it prints what to start, as [the
  fallback](../../references/threads.md#fallback-when-thread-tools-are-absent) does. A build
  started elsewhere, or by a plan's merge, uses the same queue and slots.
- It holds no approval: plans are approved on their pull request, and testing stays with the
  build.

**Verify** Scenarios cover each request, stale memory, "build this" for a slice that is not
authorized, an approval sent to the hub, and a host without threads.

### Slice 12: Merged slices and plan dates from Git

- **Status:** proposed

**Outcome** The plan commands know that a slice merged without anyone writing it in the
plan.

- A `Slice: <plan>/<id>` line in a commit message on the slice's branch. Squash merges here
  keep commit messages, not the description. An earlier pull request of a slice that needs
  several says `Slice-part:`. `AGENTS.md` asks for the line at once, so that this build
  records it too.
- One reader of the default branch's local history returns merged slices with pull request
  numbers, and each plan's first and last change. A revert of the merge cancels it.
- A final state written in the file wins. Without usable history the file's state is given,
  and history is called unknown. JSON gives the source of each state, so that guidance can
  tell whether a project's pinned command supports this. `plans check` still reads files
  only.

**Verify** Tests cover squash, merge and rebase merges, a revert and its revert, a partial
delivery and a shallow clone. All recorded merged slices keep their state.

### Slice 13: The Dashboard shows the same states

- **Status:** proposed
- **Depends on:** Slice 12

**Outcome** Every Dashboard view shows a merged slice as merged before the plan file says
so.

- The snapshot, slice browser and plan history in `app/server/library/` read states from
  plan files. They move to Slice 12's reader. Without this, Slice 14 would leave merged
  slices looking unfinished.
- The feeds to other devices keep their fields, and no layout changes.

**Verify** One plan with its states in the file, then in history, gives the same result in
each view.

### Slice 14: Slices leave the plan file alone

- **Status:** proposed
- **Depends on:** Slice 12 and Slice 13

**Outcome** Marking a slice ready needs no extra commit, and slices of one plan stop sharing
a file. This is safe once the commands and the Dashboard both learn of a merge without a
plan edit.

- The summary and `Rules:` stay in the pull request's description. The build's Finish pull
  request, or the next build's if this one stopped, writes them into the plan once, sets
  `merged in #N` and removes mockups. The third merge exception grows to cover exactly that.
- The coordinator quotes a merged slice's `Rules:` in the prompts of slices that depend on
  it. A changed merge policy is quoted in the description, and Finish records it.
- Where the pinned command reports no states from history, slices edit their own section as
  now. `AGENTS.md` says which rule holds before and after the release, so this build does
  not switch.

**Verify** A trial build of two dependent slices edits the plan only at Finish, and the
second prompt quotes the first slice's rules. Scenarios cover an older pin and an unfinished
build.

### Slice 15: A merged plan is the authority

- **Status:** proposed
- **Depends on:** Slice 12

**Outcome** A build starts from the merged plan, with no status pull request.

**Changes for members** Merging a plan authorizes its slices, unless you said `plan only`.

- The plan pull request writes `authorized on <date>`, which becomes true when it merges.
  Under `plan only` the slices stay `proposed`. A status pull request remains only for
  picking those later.
- `in progress` comes from a pushed `<plan>-<id>` branch, shown with its last commit date,
  or from an open pull request. This extends Slice 12's reader to branches.
- A coordinator claims a slice by creating its branch on the remote with a push that fails
  if the branch exists. Git also reports success when the branch already holds the same
  commit, so only "new branch" is a claim. Unlike a slot, a claim holds across machines.
- An abandoned branch holds its slice until its owner is known, then is resumed or deleted.

**Verify** Tests race two claims from one commit and expect one winner. Scenarios cover a
late `plan only`, an addition to an old plan, a gated slice and an abandoned branch.

### Slice 16: `build plan`

- **Status:** proposed

**Outcome** A command works out what a pick can build and in what order.

- Everything the pick needs, what is left out and why, which slices can run together, and
  the merge order for shared files. Those come from `Touches` where a slice has it.
  Otherwise the coordinator judges the overlap.
- JSON, and a Markdown table with each slice's number, reference, heading and merge policy.
  It runs from the installed plugin, not a project's pinned command.

**Verify** Tests cover a cycle, a gate, a free-text dependency and a slice in another build.
Its answer for this plan matches the table above.

### Slice 17: `build prompt`

- **Status:** proposed

**Outcome** A command writes the fixed parts of a slice's prompt.

- The parts of [the slice prompt](../../skills/upshot-build/references/slice-prompt.md) that
  follow from the plan and the order. The order is a JSON input with a fixture, so this can
  start together with Slice 16.
- Marked gaps for the project's own rules, the rules of earlier slices and known limits. A
  prompt with a gap left is reported as incomplete.

**Verify** Tests compare prompts for a new slice, a resumed branch and a shared pull
request.

### Slice 18: One report for each slice

- **Status:** proposed

**Outcome** Findings go straight to the session that fixes them, and a coordinator wakes
only for something it can act on.

- The slice's session requests the independent review on its draft, from a provider the
  owner approved. It weighs and fixes the findings, and reports once with the cleared
  commit.
- A recheck goes to the same reviewer, in T3 Code in the reviewer's own thread, with its
  findings and the new changes. Where that is impossible a new reviewer gets the same
  material.
- The slice waits up to 30 minutes for a running review. One that fails or runs over is
  recorded as not run and holds nothing.
- The coordinator checks in the host's record that another provider cleared the commit that
  will merge. If it cannot, or the session cannot start a reviewer, it routes the review as
  now.
- A slice messages only when it is ready, has failed, or needs the owner. The coordinator
  writes to the owner only for a merge, a need, or the end. A limit found once goes in later
  prompts.

**Verify** Scenarios cover a false claim of review, a push after clearance and a late
review. Three slices that meet one harmless problem cause no extra turn.

### Slice 19: Reading budgets

- **Status:** proposed

**Outcome** What each role must read cannot grow unnoticed.

- A list of what a coordinator, slice owner, planner and reviewer read at the start. A
  package test fails when a role's total passes its limit. Limits begin at today's sizes.
- A limit of 24,000 bytes for each skill's body, with Windows line endings, because one host
  drops the rest silently. The build skill is the one exception until Slice 20.
- A slice owner that delegates nothing stops reading the routing pages.

**Verify** Tests fail one byte over each limit and give the same result on both systems.

### Slice 20: A shorter Build skill

- **Status:** proposed
- **Depends on:** Slice 16, Slice 17, and Slice 19

**Outcome** The build skill loads whole in every host and keeps only what needs judgment.

**Changes for members** Asking what can be built shows one table that stays visible, and any
combination can be typed as the answer.

- `skills/upshot-build/SKILL.md` at 20,000 bytes or less. It drops what the commands of
  Slices 16 and 17 now do and moves steps into pages read when needed. Linked headings stay.
- A coordinator's required reading at 150 KB or less, as Slice 19 measures it.
- The table in the reply itself, under Decisions 1 and 2 of [Build slice
  table](build-slice-table.md#decisions).

**Verify** The budget test passes with no exception. The build scenarios give the same
decisions.

### Slice 21: Record what a replacement must keep

- **Status:** proposed

**Outcome** A plan that replaces something members use proves that nothing was lost.

- Such a plan starts with a slice that records current behavior: journeys and captures for a
  screen, output for a command. The slice that switches over depends on it, and lists each
  difference as kept, changed on purpose, or dropped by the owner. The plan-review rubric
  flags a replacement without one.

**Verify** A planning trial for replacing a screen writes both slices, and a review of a
plan without them reports it. A trial that adds a new screen needs neither.

### Slice 22: `Risk`, `Touches` and slice size

- **Status:** proposed

**Outcome** A plan can say which slices are risky and which files each will change.

- `Risk` names security, data, migration, concurrency or shared protocol. `Touches` lists
  path patterns, and a command warns, but never fails, when a slice changes other files.
- A project that already declares either name keeps its own meaning. Older pinned commands
  reject a new field, so the guide says to move the pin first. Plans here wait for the
  release.
- Guidance: about 800 changed lines and one boundary per slice. 3 of 14 slices under 400
  lines had a failed run, against 21 of 40 from 1,000 to 2,500. Each slice also has a fixed
  cost, so this advice ships in the release that lowers it.

**Verify** Tests cover both fields, a project that declared `Risk` earlier, an unknown risk
and a renamed file.

### Slice 23: Review by risk

- **Status:** proposed
- **Depends on:** Slice 18 and Slice 22

**Outcome** The strongest review goes where a mistake would cost most. In a run whose owner
accepted independent review, Slice 18's review follows Slice 22's `Risk`:

- none for a slice that only contributors see and that has no `Risk`;
- one for a routine slice that members see, with rechecks by the same reviewer;
- for a slice with a `Risk`, also a fresh second reviewer after the fixes, and the difficult
  worker tier. A coordinator that sees an unnamed risk can raise the level, never lower it.

**Verify** Scenarios cover each level, a risk found late, and no second provider.

### Slice 24: Stored routing rules and deadlines

- **Status:** proposed

**Outcome** A temporary exception is one record that expires by itself, and allowance about
to be lost is used first.

**Changes for members** The preferences file accepts several rules, each for a role.

- A list of rules beside today's single `override`, which keeps working. Each has a role, an
  ordered preference, a reason and, for an exception, an expiry. The first live rule for a
  role wins.
- A floor for a quota pool: below a given share, keep it for the roles named.
- Between routes that fit equally well, prefer the one with more unused allowance for the
  time left before its reset. Only the `utilize` strategy weighs resets today.
- An optional expiry for credits, which ranks routes already approved for that task and
  never approves spending.
- Older copies reject the new fields with a clear error, so the guide says to update every
  copy first.

**Verify** Tests cover two live rules, the exact expiry, a missing reading, which has no
effect, a passed reset, credits without approval, which stay held, and today's files
unchanged.

### Slice 25: `route <role>`

- **Status:** proposed
- **Depends on:** Slice 24

**Outcome** One command says which model to use for a role and why.

- The ordered routes, the rule of Slice 24 or the evidence that decided, and what is held.
  It takes the host's live routes as input, and sends and launches nothing.
- The simplest policy on one page: three worker tiers, a reviewer from another provider, and
  a floor for each pool. It shows how a personal instruction file can say "ask the command".

**Verify** Its answer matches the selector for each role. Without live routes it gives the
stored order and says that availability is unknown.

### Slice 26: Fewer routing pages

- **Status:** proposed
- **Depends on:** Slice 19 and Slice 25

**Outcome** An agent reads one short page to route work, and the rest only when needed.

- One page on how to route and one reference for stored fields replace the eight. They leave
  out what Slice 25's command answers and what a test enforces. Slice 19's limits come down
  to match.

**Verify** Every old rule is kept, moved into a tested command, or listed as removed with
its reason. The routing scenarios give the same decisions.

### Slice 27: Remember the review answer

- **Status:** proposed

**Outcome** The question about review by another provider is asked once, not in every run.

**Changes for members** Your answer is stored on your computer. You can change it, or ask to
be asked each time.

- One answer for builds and one for plans, each with the providers it names, in a personal
  file of its own, never in a repository. A provider it does not name is a new question.
- Each run says in one line what applies. The words in the current session win.

**Verify** Tests cover each answer, a withdrawn one, and a damaged file, which asks again.

### Slice 28: Merge policies in the plan

- **Status:** proposed
- **Depends on:** Slice 15 and Slice 22

**Outcome** The owner settles every merge policy once, when approving the plan.

**Changes for members** A plan proposes which slices merge on green. Merging it accepts
that.

- The proposal is `on green`, except `after testing` for the last slice members see in each
  area of the plan and for any slice with Slice 22's `Risk`. The approval request shows the
  policies first. Merging confirms them because Slice 15 makes the merged plan the
  authority.
- The owner's later words still win. A `Merge` item in an older plan keeps its meaning, and
  a missing item always means `after testing`.

**Verify** Scenarios cover a change before and after the merge, a plan merged directly on
the host, and an older plan.

### Slice 29: One test session

- **Status:** proposed

**Outcome** The owner tests everything that is ready at once.

**Changes for members** A build brings you one checklist and one preview for several slices.

- A local, unpublished merge of the ready commits for one preview, with a checklist by
  slice. The question names each pull request and its exact commit, and an approval holds
  only for that commit.
- A problem in one slice holds only those that follow it in the merge order. Slices that
  conflict or cannot share a preview are shown one at a time. None is held back to fill a
  session.

**Verify** Scenarios cover approval of only some slices, a push after testing and a
conflict.

### Slice 30: A fallback wake

- **Status:** proposed

**Outcome** With T3 Code, a missed notification costs minutes, not hours. Slice 4 lets the
finished slice merge; this starts the slices that wait for it.

- One scheduled wake for each watched pull request, at the usual CI time plus a margin. It
  reads the checks directly and is cancelled when the notification comes. If they still run,
  one more, then the owner is told.
- A narrow exception to the rule that nothing polls. A host without scheduled wakes works as
  now and says so once.

**Verify** Scenarios cover a lost notification, one that arrives first, and slow checks.

### Slice 31: A pinned hub thread

- **Status:** proposed
- **Depends on:** Slice 11

**Outcome** With T3 Code, each project has one place to return to, and it moves the queue by
itself.

**Changes for members** You can keep one `Hub: <project>` thread and receive a short digest.

- One pinned thread plays Slice 11's role. It holds no state, so it can be replaced at any
  time. Without threads or schedules, `upshot-hub` in any session does the same on request.
- A merge or a finished thread wakes it with fresh context to run `hub next` and start what
  is next. If a wake is lost, the next coordinator that gives back a slot does it, as in
  Slice 9.
- An opt-in scheduled digest of what needs the owner, what merged and what stalled. It asks
  at most one question and is silent when nothing changed.
- It launches plan and build threads as top-level threads, and settles those once the ledger
  shows them finished. It reads another thread only when asked, and threads send it no
  messages.

**Verify** Scenarios cover a replaced thread, a digest with no news, a thread that waits for
an answer and is not settled, a lost wake, and a second hub, which launches nothing twice.

### Slice 32: Try CI on the owner's machines

- **Status:** proposed
- **Depends on:** Slice 2
- **Gates:** the owner decides, after Slice 2's results, whether to run CI on their own machines

**Outcome** A measured answer on whether linked machines make CI faster, with the required
checks unchanged.

The full suite runs on self-hosted runners beside Slice 2's hosted jobs. The repository is
public, so only its own branches may use them, never a fork. They hold no credentials or
personal data and are removed after.

**Verify** Ten paired runs with times, failures and setup cost, and proof that a fork cannot
start one.

### Slice 33: Compare with the baseline

- **Status:** proposed
- **Depends on:** Slice 1
- **Gates:** Upshot 5.0 is released and one real build has finished under it

**Outcome** The plan records whether 5.0 met its targets.

- Slice 1's command and the host's record of coordinator runs give each target before and
  after. A missed target gets its cause and a proposed next step. One build is weak
  evidence, and the text says so.
- If T3 Code reports token use for each run, the command also takes that export, counts
  only, and gives tokens per slice and per coordinator run. Otherwise token use is reported
  as unknown.

**Verify** Someone else can repeat every number from the recorded commands. A total from
partial data is marked a minimum.

## Considered and set aside

- **One endless conversation as the hub.** Its state would not survive compaction, and each
  turn would cost more than the last.
- **Dates in plan file names.** File names anchor slice references, branches and links. `hub
  status` shows dates.
- **A generated index in Git with dates and states.** It would change and conflict with
  every merge.
- **A hard limit on open plans.** A warning does the job without blocking urgent work.
- **A merge queue.** GitHub does not offer one to a repository that a user owns.
- **Dropping the independent review or its recheck.** Both found real defects.
- **Smaller slices first.** The fixed cost of each slice comes down first.
- **A program that runs the whole build with no coordinating model.** It is too large for
  this plan and needs host features still being explored. It would later use the commands
  built here.
- **A Dashboard screen for the hub.** It needs a mockup and a plan of its own.
- **A shared, scheduled quota reading.** `quota read` already keeps one for an hour.
- **A release schedule.** Publication needs its own authorization and belongs with the
  [release skill](upshot-release.md).

## Risks

- **A state read from history could be wrong.** The file wins where it says more, unknown
  history is never shown as a state, and Slice 13 comes before anything relies on it.
- **Auto-merge could merge too early.** Slice 2 makes the required checks cover everything,
  and Slice 3 keeps a draft's fast pass from counting.
- **The queue could stop all work.** Slots expire, an entry that nobody takes is passed
  over, and a slot file that cannot be read means one slice at a time, not none.
- **The hub could become a second coordinator.** It relays nothing, approves nothing and
  orders by command.
- **More jobs could wait for runners.** Slice 1 measures the wait, and Slice 7 limits
  running slices.
- **One plan with 33 slices is large.** Decision 4 asks for one plan. Three builds keep each
  run small, and Finish shortens the file after each.
