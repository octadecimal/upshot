# Upshot 5.0

**Status:** proposed

Proposed on Dec 22, 2026 from a measured critique of how Upshot plans and builds its own
work. No slice is authorized. Merging this plan approves what it proposes, including the
[choices listed below](#choices-that-merging-settles). It approves nothing about
[the hub](#the-hub), whose slices are gated while its design is brainstormed (Decision 7).

[Planning index](../plans.md)

**Goal** A person using Upshot brainstorms, approves a plan and does the testing they
choose. Upshot does the rest in less time and with fewer tokens, keeps the quality of what
it ships, and can say at any moment what every plan is for and what is running.

## Why

The numbers come from this repository in December 2026: 363 pull requests from Dec 13 to 22,
the 1,000 CI runs before 01:00 UTC on Dec 23, which begin on Dec 18, and the host's record
of one nine-slice build, [dashboard-restore](dashboard-restore.md), called the sample build
here. File sizes and counts of plans are from Dec 22.

- **CI is the largest wait.** `Validate package` on slice branches took a median of 13.9
  minutes, and 18.9 since Dec 21, with its steps one after another in one job per system. A
  slice runs all of it a median of three times: for the draft, for fixes, and for a ready
  push that edits the plan. 51 of 100 slice branches had a failed run. Of 62 failing steps
  sampled, 40 were browser journeys; how many were flaky is unknown.
- **A finished slice waited.** The sample build's last slice was green at 21:20 UTC and
  merged at 00:06, because its coordinator was notified 2 h 45 min late. The cause is
  unknown.
- **A third of pull requests are bookkeeping.** 120 of 360 merged ones were plans, status
  changes and Finish updates. One one-slice plan shipped as four pull requests.
- **The coordinator reads and relays too much.** The sample build took 14 hours and 101
  coordinator runs. A coordinator is told to read 311 KB. Every review finding passes
  through it twice, and three slices each reported one harmless problem.
- **Review earns its cost.** All three first reviews sampled found material defects, and one
  of three rechecks found a serious one only partly fixed.
- **The gates missed a regression.** [Upshot 4.0](dashboard-4.md) rebuilt the Dashboard in
  20 slices that passed review and CI. Eleven later slices restored what it had lost.
- **Plans feel like orphans.** 34 plans began in ten days, and 17 slices in six are still
  `proposed`. Eleven plan files link no other plan. The index gives no date, state or
  lineage.
- **Routing rules overflow.** Eight routing pages total 102 KB. One contributor's personal
  instructions grew to 19 KB, mostly dated exceptions. Stored preferences hold only one at a
  time.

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
7. The hub's design is not settled: "I feel like we're still in brainstorming mode." (user,
   Dec 22, 2026)

8. “Replan Slice 4 around an exact-SHA merge after CI” (user, Dec 23, 2026).
   This replaces the native auto-merge proposal in #375.

## Proposed design

Everything from here to the slices is proposed, not decided. This plan does not release 5.0,
change another repository or anyone's personal instructions, or redesign a Dashboard screen.

### The hub

**This section is provisional.** Decisions 5 and 6 give the direction, and the design below
was drafted from them. The owner then reopened it (Decision 7). So Slices 6, 7, 9, 11 and 31
carry a gate, and merging this plan settles nothing here. When the brainstorm ends, a plan
pull request rewrites this section and those slices and removes the gates. It starts from
what the owner said while brainstorming on Dec 22, 2026, which are not yet decisions:

- A project has one hub, and it is the entry point for every kind of work, such as exploring
  an idea or fixing a bug. It starts a session for each task and tracks it.
- It is durable state and a single entry point, not one chat.
- Work that enters need not become a plan.
- Sessions that belong nowhere are reconciled.

Slices 5, 8, 10 and 12 do not wait. Areas, predecessors, and plan dates and states from Git
are needed whatever shape the hub takes.

The **hub** is the one place where plans are registered, ordered and started. It is made of
state, not of a conversation that never ends, which would lose its context to compaction and
cost more each turn. It has five parts:

- the **registry**: each plan's area and predecessor, kept in Git (Slice 5);
- the **ledger**: a record on this machine of each session (Slice 6) and of the **slots**,
  the places for slices that may run at once (Slice 7);
- the **queue**: one order for ready slices across all plans, from a command (Slice 9);
- a role that any session can take by reading these (Slice 11);
- one pinned thread that plays the role, on a host that has threads (Slice 31).

**The hub decides by command, not by a model's judgment.** Any session can run the commands,
and work waits only for a slot, never for a hub thread. So there is one entry point without
one point of failure. The queue lists only slices with verified authority. It approves
nothing.

**The hub is never in the message path.** It reads what sessions write and relays nothing.
Builds run in their own coordinator sessions, which order the slices inside a plan, launch
them, choose models and merge. Otherwise it would repeat the coordinator's relay cost.

The owner makes two settings:

| Setting | Default | Where it is stored |
| --- | --- | --- |
| How many slices may run at once | 3 on each machine | The ledger folder on that machine, for all its projects |
| What goes first | The order of the areas in the index | The index, in Git. "Build this first" and "pause that" go in a queue file in the local Git folder, and win |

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
2. **A merged plan authorizes the slices it adds or changes**, without a second pull request
   and within any limit the owner states before or with the approval (Slice 15).
3. **A slice waits up to 30 minutes for its own review** (Slice 18), and one with a named
   risk waits for the owner when a required review did not run (Slice 23). Today none waits.
4. **`Risk` and `Touches` are built-in, optional fields** (Slice 22), not declared by each
   project.
5. **A slice may edit another plan** where a merged plan names the edit (Slice 5).

Merging does not settle the hub's two settings or their defaults. They are confirmed with
the pull request that removes the gates.

### Order of the builds

A 5.0 build runs under the installed 4.5 guidance. CI changes help as soon as they merge.
Guidance and commands take effect with the 5.0 release, which also rebuilds `dist/`; until
then, new commands run from source. Slices 1 to 3 delivered the CI changes. Slice 4 can
follow separately. The next proposed group is **Slices 5, 8, 10 and 12 to 20** for the
plan map, state from Git and a thinner coordinator. **Slices 21 to 29** follow. The hub's
Slices 6, 7, 9, 11 and 31 wait for its design, and Slices 30, 32 and 33 for their own gates.
The table goes by dependencies alone; shared files set the merge order.

| Can start | Slices |
| --- | --- |
| At once, together | 1, 2, 5, 12, 16, 17, 18, 19, 21, 24, 27, 29 |
| After one round | 4 (after 2), 8 and 10 (5, 12), 13 and 15 (12), 20 (16, 17, 19), 22 (16), 25 (24) |
| Later | 14 (12, 13), 23 (18, 22), 26 (19, 25), 28 (15, 22) |
| Gated, the hub | 6, 7 (6), 9 (7, 8, 15, 16), 11 (9, 10), 31 (11) |
| Gated, other | 30, 32 (2), 33 (1) |

**Shared files.** One slice owns each file's shape. The others change only the sentences
their rule contradicts, in this merge order:

- `.github/workflows/`: Slice 2 owns `validate.yml` and `receiver-systemd.yml`; then 3.
- `skills/upshot-build/SKILL.md`: Slice 20 owns it and merges last in its build. Slices 7,
  9, 14, 15 and 18 use the pages under its `references/`.
- `references/ci-completion.md`: one section each, in the order 3, 4, 5, 14, 15, 28.
- `references/plan-format.md`: Slice 5 owns the header and index, 14 the summary, 15 the
  states, 22 the fields and 28 the `Merge` section.
- `skills/upshot-plan/planning-with-plans.md`: 5, then 15, 21, 22, 28.
- `app/server/plan-tools/`: Slice 12 owns `cli.ts` and `plan-queries.ts`, and 16 the path
  patterns. Slices 5, 10 and 22 change `plan-status.ts`.
- `tests/scenarios.md` nears the size limit for a file. A slice that adds some removes those
  it retires.

### Merge policies to confirm

These follow Slice 28's rule: `on green`, except the last slice members see in an area and
any named risk. The policies of the gated hub slices (6, 7, 9, 11 and 31) are proposed again
with the pull request that removes their gates.

| Slices | Proposed policy | Reason |
| --- | --- | --- |
| 1, 2, 3, 6, 8, 10, 12, 13, 14, 16, 17, 18, 19, 21, 22, 24, 25, 28, 30, 32, 33 | on green | Contributor-only, or a later slice in the area is tested |
| 4 | after testing | It changes how the host protects the cleared commit |
| 5 | after testing | It changes a repository rule and edits every plan |
| 7, 9, 15 | after testing | Coordinators compete for a slot or slice, and work starts by itself |
| 27 | after testing | It stores consent to send work to another provider |
| 11, 20, 23, 26, 29, 31 | after testing | The last slice members see in its area |

### Slices still open in other plans

Merging this plan moves the work as shown. Slice 10 alone edits these sections, after
Slice 5 adds the rule that allows it. Both "superseded" and "absorbed" become
`superseded by`.

| Slice | Proposal |
| --- | --- |
| `antigravity-plugin-reliability/1` | Absorbed by Slice 20. The build skill is 38,821 bytes against the 24,000 that host loads |
| `build-slice-table/1` | Absorbed by Slice 20, with the table that Slice 16 prints |
| `dashboard-freshness/2` | Superseded by Slice 8, which names the source of what it read. The page files this slice names are gone since 4.0 |
| `host-aware-routing/5` | Superseded by Slice 24, which weighs measured readings instead of a dated table of estimates |
| `routing-defaults/1`, `/2` | Superseded by Slice 25. Their plan says the trial would often settle nothing |
| `antigravity-plugin-reliability/2`, `/3`; `host-aware-routing/3`, `/4`; `worktree-cleanup/6` to `/12` | Left. They are separate work outside this aim. Revisit the two routing slices after Slice 24, whose floor may meet their need |

## Slices

### Slice 1: Repeatable baseline

- **Status:** merged in #377
- **Merge:** on green

Added the offline `node app/cli/entry.ts measure` command (`app/server/measure/`), fixed the baseline metric definitions and non-GitHub metric sources in `docs/contributing.md`, documented the offline command in `PRIVACY.md`, and added unit tests in `app/tests/unit/measure.test.ts`.

Rules:

- Keep `docs/contributing.md#baseline-measurement` as the fixed definition for every GitHub baseline number so Slice 33 compares on identical rules.
- Treat `node app/cli/entry.ts measure` as strictly offline: validate exported JSON with Zod, never contact a network or start subprocesses, and distinguish observed full CI runs (with job details) from estimated counts when jobs are missing.
- Never borrow jobs across attempts or fabricate runner queue waits from `run.startedAt - run.createdAt`; match `headRefOid`/`headSha` before accepting a green run for a merged pull request.

### Slice 2: Parallel CI jobs behind the required names

- **Status:** merged in #378
- **Merge:** on green

`Validate package` runs its checks in side-by-side jobs, and the two required checks are now a
gate over all of them, `npx` and the receiver's systemd run included. A full run went from 19
minutes to 12, set by the receiver; the other jobs end within 7.
[Times and trial runs](https://github.com/octadecimal/upshot/pull/378)

Rules:

- `test (ubuntu-latest)` and `test (windows-latest)` need every other job and run with
  `always()`. A new job or matrix leg goes into their `needs` and into `tests/ci_gate.py`.
- A matrix job's result is not proof that each leg ran: the two checks also find every leg
  as a success in the run's job list.
- They pass only on a success, or a skip that a successful `changes` job explains. On `main`,
  where `changes` does not run, only the receiver is skipped.
- `changes` states each of its outputs as `true` or `false`.
- The receiver's systemd run is called by `validate.yml`, with its path filter in `changes`,
  and has no trigger of its own.

### Slice 3: Fast checks on a draft

- **Status:** merged in #385
- **Depends on:** Slice 2
- **Merge:** on green

Draft pull requests run only `changes`, lint and types, and unit tests on both systems,
skipping the slow suites until `ready_for_review`, with a concurrency group that cancels
replaced pull-request runs while isolating `main` pushes per `github.run_id`. Draft gate
jobs run as `draft (ubuntu-latest)` and `draft (windows-latest)` instead of the required
`test (...)` names, and [CI completion](../../references/ci-completion.md#fast-checks-on-a-draft),
[project setup](../../references/project-setup.md), and
[contributing](../../docs/contributing.md#ci-jobs) document the same fast-draft workflow.

Rules:

- Rename the final gate jobs on drafts (`draft (ubuntu-latest)` and `draft (windows-latest)`)
  rather than skipping or passing them under `test (...)`, so a draft pass on a commit can
  never satisfy branch protection when that commit is marked ready.
- Pass `DRAFT` into `tests/ci_gate.py` and fail closed if `DRAFT` is neither `true` nor
  `false`, if a draft run reports under a required `test (...)` name, or if a non-draft run
  uses draft skips or `draft (...)` names.
- Key pull-request concurrency by PR number (`cancel-in-progress: true` on `pull_request`
  only) and fall back to `github.run_id` for pushes so `main` pushes never cancel pending runs.
- Determine `draft` in `changes` (`false` on `ready_for_review`, otherwise live PR `.draft`
  via the GitHub API) and share `needs.changes.outputs.draft` across slow jobs and the gate so
  an out-of-order `synchronize` event after `gh pr ready` still runs full ready CI.

### Slice 4: Merge only the cleared commit

- **Status:** in progress
- **Depends on:** Slice 2
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/389 (07fbe13d4bf5a276098ec19bdbd86e28ecb1bd22) on 2026-12-23.

**Outcome** An `on green` slice merges only at the commit its merge owner
cleared. A later push by anyone needs a fresh check and clearance (Decision 8).

- Keep the full cleared head SHA in the existing build record alongside the
  pull request, merge owner and source of the merge policy. The cleared head
  is the one that passed the owner's existing scope and review checks, with
  every real finding in hand fixed. The record grants no authority.
- On the existing watch notification, or the next turn if it was missed,
  run the [merge recheck](../../skills/upshot-build/references/monitor-slices.md#recheck-immediately-before-every-merge)
  against live evidence. Confirm the same open, ready pull request, base,
  cleared head and eligible diff. Check the current policy for every included
  slice, all holds and findings, and that every predecessor has merged.
- Apply [CI completion](../../references/ci-completion.md#observe-the-current-revision)
  to every applicable check on that head. Here both required `test (...)`
  jobs must pass in the full ready run that counts. Slices 2 and 3 distinguish
  legitimate skips from missing work and draft results. A notice alone
  proves nothing.
- Submit one direct merge with the cleared SHA as a condition the host
  enforces. Here replace the `--auto` command in `AGENTS.md` with
  `gh pr merge <number> --squash --match-head-commit <sha>` or its verified
  host equivalent. In T3 Code use `expectedHeadSha` with `auto` off.
  Never bypass protection or arm native auto-merge on this path. Leave merge
  queues unchanged. If the host cannot enforce the SHA, report that limit
  and leave the merge to the owner.
- A session that hears a hold, pause or withdrawal of permission stops its
  own submission and immediately alerts the merge owner. Where supported
  and permitted, put affected ready pull requests back into draft and
  confirm the result on the host. Until confirmed, report the hold as
  unconfirmed. If submission was already in flight, reconcile and report
  which took effect. A return to ready needs the hold resolved, full ready
  CI and a fresh recheck.
- A changed head, target branch or diff, or a conflict, invalidates clearance.
  Movement of the base alone does not. Recheck applicable evidence and
  follow existing base-update and repair rules. Ignore stale and duplicate
  notices. A failure or unreplaced cancellation prevents merging. After an
  uncertain response, establish the host's result before trying again.
  Confirm the merge commit on the fetched default branch before advancing.

Change the repository's merge command, the Build merge recheck, the slice
merge exception in `references/ci-completion.md` and the behavior scenarios.
Keep existing review and approval rules. Add no workflow, watch, schedule,
credential or setting. A late notification remains Slice 30's subject.

**Verify** On an isolated test fixture, demonstrate that a writer's push
between recheck and submission causes a head mismatch, leaves auto-merge
off and merges neither revision. Verify that a confirmed draft blocks
merging. Exercise holds before and during submission, changed policy, an
earlier unmerged slice, base movement, draft and ready runs on one SHA,
legitimate and unexplained skips, a newer failed or cancelled run, duplicate
and missing notices, a lost response and an unsupported host. Any live
merge trial uses only an independently authorized, cleared revision.

### Slice 5: Plan registry and intake

- **Status:** proposed

**Outcome** Every plan says where it belongs, and new work joins the plan it belongs to.

**Changes for members** Plan shows the area's open plans and slices, then asks once whether
the work is a new plan, an addition to a plan, or a slice in an open one.

- Two optional lines below a plan's status, `**Area:** <name>` and `**Follows:** <link>`.
  The index lists its areas in `## Areas`, by priority, and groups its rows under them.
- `plans check` compares them only where areas are declared. Older commands ignore them.
- The question comes before any text is written, also when Brainstorm hands over. One or two
  follow-up slices default to an addition. It also asks which of the area's `proposed`
  slices to absorb, supersede or keep.
- A slice's pull request may edit only its own section today. This slice first changes that
  rule in `AGENTS.md` and [CI completion](../../references/ci-completion.md), to allow an
  edit to another plan that a merged plan names. Then it adds the lines to every plan here.
  The owner corrects this list there. An arrow means "is followed by".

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
- **Gates:** the owner settles the hub's design, and a plan pull request updates this slice
  to match

**Outcome** Each brainstorm, plan, build and slice session leaves one record of what it owns
and whether it waits for the owner.

- An optional record in the run files that `app/server/library/observations.ts` already
  keeps on this machine, not a second store: the kind of session, plan and slices, branch,
  pull request, state, last-seen time and what it waits for.
- `dashboard publish` writes it. A session writes for itself, and a build for its workers,
  as now. An unregistered project keeps no record, and nothing registers silently.
- The feeds to a phone or another machine do not carry it, and `PRIVACY.md` says so.

**Verify** Tests cover two sessions writing at once, an older run file, and unchanged feeds.

### Slice 7: Slots

- **Status:** proposed
- **Depends on:** Slice 6
- **Gates:** the owner settles the hub's design, and a plan pull request updates this slice
  to match

**Outcome** No more slices run on a machine than its owner allows, however builds start.

**Changes for members** You can set how many slices run at once. The default is 3, because
each ready slice starts many CI jobs and the host limits how many run together.

- `hub limit <n>`, and `hub slot take`, `refresh` and `release`, on one file for all
  projects on the machine, with Slice 6's storage and lock. A request above the limit is
  refused and waits its turn: between projects, the longest wait goes first.
- An unregistered project's entry holds a one-way key, the holder and times, not its name.
- A coordinator takes a slot before it launches a slice, and gives it back when the slice
  merges, stops, or waits for the owner. Work that comes back goes ahead of new slices.
- The slice's session refreshes its slot at each checkpoint. After two hours without a
  refresh the slot is unknown, and still counts. It is freed once the host shows that the
  session ended, or after 24 hours with no refresh and no new commit. A session that finds
  its slot gone saves its work and waits for a new one.
- When the file cannot be used, no new slice starts until the owner says so. Others go on.
- The `maxConcurrent` that
  [routed assignments](../../references/routed-assignments.md#prepare-the-request) expects
  is a total. A run passes its active assignments plus what it now starts. A review takes no
  slot, and a slice has one review at a time. If no model is eligible, the slot goes back.
- The limit holds for one machine. The private receiver shows other machines' work but
  cannot hold a lock, and the command says so.

**Verify** Tests race many claims for the last slot and expect one winner. They cover a dead
session, a live one that missed a refresh, a lowered limit, an unusable file, two projects,
one of them unregistered, and a review beside two running slices.

### Slice 8: `hub status`

- **Status:** proposed
- **Depends on:** Slice 5 and Slice 12

**Outcome** One command shows every plan by area: what it is for, what it follows, its dates
and its state. Who works on what, and what needs you, come with Slice 6.

- By the areas of Slice 5, each plan in the order they follow each other, with the dates and
  state of Slice 12, open slices and a one-line goal. This is the plan map.
- Where Slice 6's ledger exists, also each plan's sessions, one list of what waits for the
  owner, from the ledger and the inbox, and one count of running slices. A record not seen
  for an hour is shown as unknown. Slice 6 adds this part. Until then the command shows
  plans only, and says so.
- Text and JSON, without needing the Dashboard server. It names the branch it read and how
  far that is behind.

**Verify** Tests cover no areas and no ledger. Plans appear once. Slice 6 adds the tests for
a stale session and two builds.

### Slice 9: The build queue

- **Status:** proposed
- **Depends on:** Slice 7, Slice 8, Slice 15, and Slice 16
- **Gates:** the owner settles the hub's design, and a plan pull request updates this slice
  to match

**Outcome** One queue decides which slice starts next across every plan, and it moves
without a hub session while any build runs.

- `hub next` orders what Slice 16 finds ready in each plan, seen through Slice 8, into the
  slots of Slice 7. It lists only slices in Slice 15's verified handoffs. The same inputs
  give the same order within a project: the owner's "first", the area's place in the index,
  the older plan, then the plan's own order.
- Slices with shared paths do not start together. A coordinator records the paths of a slice
  that declares none in the queue file, once for all sessions. Without them it starts only
  when nothing else in the project runs.
- `hub first`, `hub pause` and `hub resume` keep the owner's words in Slice 15's queue file.
  A paused plan gets no new slot, its merges are held, and running slices finish.
- A slot is refused while another slice is ahead, unless that one was offered a slot and did
  not take it for 15 minutes. Whoever gives back a slot runs `hub next`, and launches or
  wakes the build it names. If that fails, it tries the next at once and tells the owner.
- No program waits in the background. Once every session has ended, the queue waits for the
  next Upshot session in that project, where Start says what is ready and offers to start
  it, or for the digest of Slice 31.

**Verify** Tests give the same queue for shuffled inputs, and cover a gate, a pause, a
passed-over entry, shared paths and unknown paths. In a trial with two plans and one slot,
both finish with no hub session. Scenarios cover a failed launch and a crashed last session.

### Slice 10: Retire stalled work

- **Status:** proposed
- **Depends on:** Slice 5 and Slice 12

**Outcome** Slices that nobody will build are found instead of forgotten.

- `plans stale` lists `proposed` slices in plans unchanged for 14 days, by the dates of
  Slice 12, and merged slices whose summary was never written.
- `plans check` warns, and still passes, about an area of Slice 5 where more than two plans
  have open slices, and about a finished plan that is not `complete`.
- Under the rule that Slice 5 adds, this slice alone changes the older plans: it marks the
  slices in [the table above](#slices-still-open-in-other-plans) superseded, and completes
  `t3-worktree-coverage` and `upshot-release`, which are finished.

**Verify** Tests cover each side of 14 days, unknown history, which lists nothing, and the
exit code.

### Slice 11: The hub role

- **Status:** proposed
- **Depends on:** Slice 9 and Slice 10
- **Gates:** the owner settles the hub's design, and a plan pull request updates this slice
  to match

**Outcome** The owner starts and steers all work in one place.

**Changes for members** A new skill, `upshot-hub`. Start chooses it for "what is going on",
"I have an idea", "build this", "what next", "pause that" and "tidy up".

- It reads `hub status`, the queue of Slice 9 and the list of Slice 10 again on every turn,
  never memory, and asks Slice 5's question for a new idea.
- It launches the brainstorm, plan or build session with a prompt that stands alone, and
  records it. Without thread launch it prints what to start, as
  [the fallback](../../references/threads.md#fallback-when-thread-tools-are-absent) does. A
  build started elsewhere, or by a plan's merge, uses the same queue and slots.
- It holds no approval: plans are approved on their pull request, and testing stays with the
  build. "Build this" for a slice outside a verified handoff asks for the owner's pick,
  which authorizes exactly the slices named.

**Verify** Scenarios cover each request, stale memory, "build this" for a slice that is not
authorized, an approval sent to the hub, and a host without threads.

### Slice 12: Merged slices and plan dates from Git

- **Status:** proposed

**Outcome** The plan commands know that a slice merged without an edit to the plan.

- A `Slice: <plan>/<id>` line in a commit message on the slice's branch. Squash merges here
  keep commit messages, not the description. An earlier pull request of several says
  `Slice-part:`. `AGENTS.md` asks for the line at once.
- One reader of the default branch's local history lists each slice's deliveries, with the
  commit and its pull request number, or `unknown` where the message has none, as after a
  rebase merge. It also gives each plan's first and last change.
- The line is a claim, not proof. The reader reports `merged, unconfirmed`, and ignores a
  line for a slice that was not authorized. Before anything depends on it, an agent confirms
  on the host that the commit came from a merged pull request of that slice's branch, and
  records the number.
- A final state written in the file wins, except that a later revert of the delivery makes
  the slice `reverted`: neither done nor ready until the plan says what follows. Without
  usable history the file's state is shown as unconfirmed, and nothing starts from it.
- JSON gives the source of each state, which shows that a pinned command supports this.
  `plans check` still reads files only.

**Verify** Tests cover squash, merge and rebase merges, an edited message with no line, a
line in an unrelated commit, several deliveries, a revert before and after Finish, and a
shallow clone. All recorded merged slices keep their state.

### Slice 13: The Dashboard shows the same states

- **Status:** proposed
- **Depends on:** Slice 12

**Outcome** Every Dashboard view shows a merged slice as merged before the plan does.

- The snapshot, slice browser and plan history in `app/server/library/` read states from
  plan files. They move to Slice 12's reader, or Slice 14 would leave merged slices looking
  unfinished. An unconfirmed merge shows as merged, because nothing starts from the
  Dashboard.
- The feeds to other devices keep their fields, and no layout changes.

**Verify** One plan with its states in the file, then in history, looks the same in each
view.

### Slice 14: Slices leave the plan file alone

- **Status:** proposed
- **Depends on:** Slice 12 and Slice 13

**Outcome** Marking a slice ready needs no extra commit, and slices of one plan stop sharing
a file. The commands and the Dashboard must first learn of a merge without a plan edit.

- The summary and `Rules:` stay in the pull request's description. At the merge recheck the
  coordinator checks them against the diff, as it does now, and saves that text with the
  commit in its checkpoint.
- The build's Finish pull request, or the next build's if this one stopped, writes the saved
  text into the plan once, sets `merged in #N` with the number confirmed on the host, and
  removes mockups. The third merge exception grows to cover exactly that. Text with no saved
  record waits for the owner's approval.
- The coordinator quotes a merged slice's saved `Rules:` in the prompts of slices that
  depend on it. A changed merge policy is quoted in the description, and Finish records it.
- Where the pinned command reports no states from history, slices edit their own section as
  now. `AGENTS.md` says which rule holds before the release, so this build does not switch.

**Verify** A trial build of two dependent slices edits the plan only at Finish, and the
second prompt quotes the first slice's rules. Scenarios cover a description edited after the
merge, a lost checkpoint, an older pin and an unfinished build.

### Slice 15: A merged plan is the authority

- **Status:** proposed
- **Depends on:** Slice 12

**Outcome** A build starts from the merged plan, with no status pull request.

**Changes for members** Merging a plan authorizes the slices it adds or changes, within the
limits you give, such as `plan only`, `merge only` or a list of slices.

- The plan pull request writes `authorized on <date>` for exactly those slices, which
  becomes true when it merges. Under `plan only` or `merge only`, and outside a list the
  owner gave, slices stay `proposed`.
- A limit can come after the last push, or with the approval. So nothing starts from the
  file alone. As now, a verified handoff comes first: the planning conversation is read for
  limits and merge policies, or the owner is asked if it cannot be read. The merge commit
  and exact slices are recorded in a queue file beside the
  [delivery checkpoints](../../references/delivery-checkpoint.md), which an unregistered
  project has too. Other slices go back to `proposed`.
- `in progress` comes from a pushed `<plan>-<id>` branch, shown with its last commit date,
  or from an open pull request. This extends Slice 12's reader to branches.
- A coordinator claims a slice by creating its branch on the remote with a push that fails
  if the branch exists. Git also reports success when the branch already holds the same
  commit, so only "new branch" is a claim. A claim holds across machines.
- Merged branches are deleted, so a free name does not prove that work is open. Before a
  claim the coordinator fetches full history and looks on the host for a merged pull request
  of that slice. Unless both show none, the slice is held. So is one with an abandoned
  branch, until its owner is known.
- A status pull request remains only for picking `proposed` slices later.

**Verify** Tests race two claims from one commit and expect one winner. Scenarios cover
`plan only`, `merge only` and a list of slices, each given before the push, with the
approval and before a merge made directly on the host; an addition to an old plan; an
unreadable planning conversation; and a merged slice seen from a shallow clone.

### Slice 16: `build plan`

- **Status:** proposed

**Outcome** A command works out what a pick can build and in what order.

- Everything the pick needs, what is left out and why, which slices can run together, and
  the merge order for shared files.
- One definition of path patterns and of overlap. Patterns come from a coordinator's record
  or, after Slice 22, from the plan. Without any, overlap is unknown, never none.
- JSON, and a Markdown table with each slice's number, reference, heading and merge policy.
  It runs from the installed plugin, not a project's pinned command.

**Verify** Tests cover a cycle, a gate, a free-text dependency, a slice in another build,
shared paths and missing paths. For this plan, its order by dependencies matches the table
above, with overlap unknown.

### Slice 17: `build prompt`

- **Status:** proposed

**Outcome** A command writes the fixed parts of a slice's prompt.

- The parts of [the slice prompt](../../skills/upshot-build/references/slice-prompt.md) that
  follow from the plan and the order, which is a JSON input with a fixture. The project's
  own rules, the rules of earlier slices and known limits are marked gaps, and a prompt with
  a gap left is reported as incomplete.

**Verify** Tests compare prompts for a new slice, a resumed branch and a shared pull
request.

### Slice 18: One report for each slice

- **Status:** proposed

**Outcome** Findings go straight to the session that fixes them, and a coordinator wakes
only for something it can act on.

- The slice's session requests the independent review on its draft, from a provider the
  owner approved, fixes what is real, marks the pull request ready and then reports once:
  the cleared commit, with checks still running. It then watches its checks and repairs
  failures.
- A recheck goes to the same reviewer, in T3 Code in its own thread, with its findings and
  the new changes. Where that is impossible a new reviewer gets them.
- The coordinator confirms on the host that another provider cleared that commit. In order:
  1. A real finding in hand holds the merge, whenever it came. Apply Slice 4's
     hold procedure first.
  2. A clearance that cannot be confirmed is no clearance. The coordinator routes one review
     itself, as it does now for a session that cannot start one.
  3. A review that fails, or runs past 30 minutes, is recorded as not run, with no further
     attempt. It holds nothing, unless Slice 23 requires that review.
  4. A late finding goes to the coordinator when the slice's session has ended. After the
     merge it becomes a proposed follow-up, as now. A build waits for its running reviews.
- A slice messages only when it is cleared, has failed, or needs the owner. The owner hears
  only of a merge, a need, or the end. A limit found once goes in later prompts.

**Verify** Scenarios cover a false claim of review, a push after clearance, a timeout, and a
late finding before and after the merge. Three slices that meet one harmless problem cause
no extra turn.

### Slice 19: Reading budgets

- **Status:** proposed

**Outcome** What each role must read cannot grow unnoticed.

- A list of what each role reads at the start. A package test fails when a role's total
  passes its limit, which begins at today's size.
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
  Slices 16 and 17 now do and moves steps into pages read when needed. A coordinator's
  required reading is 150 KB or less, as Slice 19 measures it.
- The table in the reply itself, under Decisions 1 and 2 of
  [Build slice table](build-slice-table.md#decisions).

**Verify** The budget test passes with no exception. The build scenarios give the same
decisions.

### Slice 21: Record what a replacement must keep

- **Status:** proposed

**Outcome** A plan that replaces something members use proves that nothing was lost.

Such a plan starts with a slice that records current behavior: journeys and captures for a
screen, output for a command. The slice that switches over depends on it, and lists each
difference as kept, changed on purpose, or dropped by the owner. The plan-review rubric
checks this.

**Verify** A planning trial for replacing a screen writes both slices, and a review of a
plan without them reports it. A trial that adds a new screen needs neither.

### Slice 22: `Risk`, `Touches` and slice size

- **Status:** proposed
- **Depends on:** Slice 16

**Outcome** A plan can say which slices are risky and which files each will change.

- `Risk` names security, data, migration, concurrency or shared protocol. `Touches` lists
  path patterns as Slice 16 defines them, and a command warns, but never fails, when a slice
  changes other files.
- In a project that already declares either name, its declaration wins. The built-in field
  is then reported as absent, and no command acts on the project's value. An absent `Risk`
  means unknown, so the coordinator judges it. Older pinned commands reject a new field, so
  the pin moves first.
- Guidance: about 800 changed lines and one boundary per slice. 3 of 14 slices under 400
  lines had a failed run, against 21 of 40 from 1,000 to 2,500. Each slice also has a fixed
  cost, which this release lowers.

**Verify** Tests cover both fields, a project that declared `Risk` with other values, an
unknown risk and a renamed file.

### Slice 23: Review by risk

- **Status:** proposed
- **Depends on:** Slice 18 and Slice 22

**Outcome** The strongest review goes where a mistake would cost most. In a run whose owner
accepted independent review, Slice 18's review follows Slice 22's `Risk`:

- none for a slice that only contributors see and that has no `Risk`;
- one for a routine slice that members see, with rechecks by the same reviewer;
- for a slice with a `Risk`, also a fresh second reviewer after the fixes, and the difficult
  worker tier. Both reviews are required: if one did not run, the slice waits for the
  owner's decision, whatever its merge policy.

A coordinator that sees an unnamed risk can raise the level, never lower it.

**Verify** Scenarios cover each level, a risk found late, a required review that timed out,
and no second provider.

### Slice 24: Stored routing rules and deadlines

- **Status:** proposed

**Outcome** A temporary exception is one record that expires by itself, and allowance about
to be lost is used first.

**Changes for members** The preferences file accepts several rules, each for a role.

- A list of rules beside today's single `override`. Each has a role, an ordered preference,
  a reason and, for an exception, an expiry. A rule only ranks. Pins, allowlists and limits
  stay outside it and keep their meaning.
- The order is fixed: the session's words, then the project's file, then the personal one,
  as today. Within one file a live `override` comes first, then the first live rule for the
  role, then the plain preference.
- A floor for a quota pool: below a given share, keep it for the roles named. Between routes
  that fit equally well, prefer the one with more unused allowance for the time left before
  its reset. Only the `utilize` strategy weighs resets today.
- An optional expiry for credits, which ranks routes already approved for that task and
  never approves spending. Older copies reject the new fields, so update every copy first.

**Verify** Tests cover two live rules, a rule beside a live `override`, rules in two files,
the exact expiry, a missing reading, which has no effect, a passed reset, credits without
approval, which stay held, and today's files unchanged.

### Slice 25: `route <role>`

- **Status:** proposed
- **Depends on:** Slice 24

**Outcome** One command says which model to use for a role and why.

- The ordered routes, the rule of Slice 24 or the evidence that decided, and what is held.
  It takes the host's live routes as input, and sends and launches nothing.
- The simplest policy on one page: three worker tiers, a reviewer from another provider, and
  a floor for each pool. A personal instruction file can then say "ask the command".

**Verify** Its answer matches the selector for each role. Without live routes it gives the
stored order and says that availability is unknown.

### Slice 26: Fewer routing pages

- **Status:** proposed
- **Depends on:** Slice 19 and Slice 25

**Outcome** An agent reads one short page to route work, and the rest only when needed.

- One page on how to route and one reference for stored fields replace the eight. They leave
  out what Slice 25's command answers and what a test enforces. Slice 19's limits come down.

**Verify** Every old rule is kept, moved into a tested command, or listed as removed with
its reason. The routing scenarios give the same decisions.

### Slice 27: Remember the review answer

- **Status:** proposed

**Outcome** The question about review by another provider is asked once for each project.

**Changes for members** Your answer is stored on your computer for one project. You can
change it, or ask to be asked each time.

- One answer for builds and one for plans, in a personal file of its own, never in a
  repository. Each names the project, the providers, the material they may read and any
  limits, as the question does now.
- Anything outside it is a new question: another project, provider or kind of material, or a
  project that moved or became private. Private notes are never covered.
- Each run says in one line what applies. The words in the current session win.

**Verify** Tests cover each answer, a second project, a copy of the project at another path,
new material, a withdrawn answer, and a damaged file, which asks again.

### Slice 28: Merge policies in the plan

- **Status:** proposed
- **Depends on:** Slice 15 and Slice 22

**Outcome** The owner settles every merge policy once, when approving the plan.

**Changes for members** A plan proposes which slices merge on green. Merging accepts it.

- The proposal is `on green`, except `after testing` for the last slice members see in each
  area of the plan and for any slice with Slice 22's `Risk`. The approval request shows the
  policies first. Merging confirms them, because Slice 15 makes the merged plan the
  authority.
- The owner's words with the approval, read in Slice 15's handoff, and later ones still win.
  A `Merge` item in an older plan keeps its meaning, and a missing item always means
  `after testing`.

**Verify** Scenarios cover a change before and after the merge, a plan merged directly on
the host, and an older plan.

### Slice 29: One test session

- **Status:** proposed

**Outcome** The owner tests everything that is ready at once, and nothing untested merges.

**Changes for members** A build brings you one checklist and one preview for several slices.

- A local, unpublished merge of the ready commits, in merge order, for one preview, with a
  checklist by slice. The question names each pull request, its commit and the combination.
- An approval covers that combination. If the owner leaves a slice out, its fixes may have
  hidden a fault in another. So the rest gets a new preview, and the owner confirms it
  before anything merges.
- Before each merge the coordinator confirms that the approved commits, merged in that
  order, still give the files that were tested. A moved base follows the existing rule.
- Slices that conflict or cannot share a preview are shown one at a time. None waits to fill
  a session.

**Verify** Scenarios cover approval of only some slices where the excluded one hides a
defect, a push after testing, a changed base and a conflict.

### Slice 30: A fallback wake

- **Status:** proposed
- **Gates:** T3 Code is confirmed to allow one scheduled check of a watched pull request

**Outcome** With T3 Code, a missed notification costs minutes, not hours.
The coordinator wakes to recheck the finished slice under Slice 4 and
start the slices that wait for its merge.

- T3 Code tells agents not to schedule checks of a pull request, and this plan cannot change
  that. Until the gate opens, a coordinator finds what was missed on its next turn, as now.
- One scheduled wake for each watched pull request, at the usual CI time plus a margin,
  cancelled when the notification comes. If the checks still run, one more, then the owner
  is told. Upshot's own rule that nothing polls gets this one exception.

**Verify** Scenarios cover a lost notification, one that arrives first, slow checks, and a
host without the capability.

### Slice 31: A pinned hub thread

- **Status:** proposed
- **Depends on:** Slice 11
- **Gates:** the owner settles the hub's design, and a plan pull request updates this slice
  to match

**Outcome** With T3 Code, each project has one place to return to, and a schedule keeps it
tidy.

**Changes for members** You can keep one `Hub: <project>` thread and receive a short digest.

- One pinned thread plays Slice 11's role. It holds no state, so it can be replaced at any
  time. An opt-in digest, at a time you choose and in a fresh session, runs `hub status`,
  `plans stale` and `hub next`, starts what is next, and says what needs you, what merged
  and what stalled. It asks at most one question and is silent when nothing changed.
- T3 Code starts scheduled work by time or by a web request, not when a thread ends or a
  pull request merges. So coordinators keep the queue moving, and the digest catches the
  rest.
- It launches plan and build threads as top-level threads. Each settles itself, as now. For
  "tidy up" the hub reads the threads that the ledger shows finished, and settles one only
  when it owes nothing and the owner agrees. Threads send the hub no messages.
- Each capability is checked first. Without one, `upshot-hub` does the same on request.

**Verify** Scenarios cover a replaced thread, a digest with no news, a thread with a
question newer than its ledger record, a missing capability, and a second hub, which
launches nothing twice.

### Slice 32: Try CI on the owner's machines

- **Status:** proposed
- **Depends on:** Slice 2
- **Gates:** the owner decides, after Slice 2's results, whether to try CI on their own machines

**Outcome** A measured answer on whether the owner's machines would make CI faster.

The trial registers no runner, because a public repository's workflows could then reach the
machine. An agent runs the commands of Slice 2's jobs by hand, for commits already on
`main`, in a throwaway virtual machine without credentials or access to the local network.
Both sides leave out the receiver's systemd run, which accepts only GitHub's machines.

**Verify** Ten paired runs of the same commits, with times, failures and setup cost. No
runner is registered, and the virtual machine is removed.

### Slice 33: Compare with the baseline

- **Status:** proposed
- **Depends on:** Slice 1
- **Gates:** Upshot 5.0 is released and one real build has finished under it

**Outcome** The plan records whether 5.0 met its targets.

- Slice 1's command, definitions and listed sources give each target before and after, with
  draft runs shown beside full runs. A missed target gets its cause and a proposed next
  step. One build is weak evidence, and the text says so.
- If T3 Code reports token use for each run, the command also takes that export, counts
  only, and gives tokens per slice and per coordinator run. Otherwise it says unknown.

**Verify** Someone else can repeat every number from the recorded commands and sources. A
total from partial data is marked a minimum.

## Considered and set aside

- **One endless conversation as the hub.** Its state would not survive compaction.
- **Dates in plan file names.** They anchor references and links. `hub status` shows dates.
- **A generated index in Git with dates and states.** It would conflict with every merge.
- **A hard limit on open plans.** A warning does the job without blocking urgent work.
- **A merge queue.** GitHub does not offer one to a repository that a user owns.
- **Dropping the independent review or its recheck.** Both found real defects.
- **Smaller slices first.** The fixed cost of each slice comes down first.
- **A program that runs the whole build with no coordinating model.** It is too large for
  this plan. It would later use the commands built here.
- **A Dashboard screen for the hub.** It needs a mockup and a plan of its own.
- **A shared, scheduled quota reading.** `quota read` already keeps one for an hour.
- **A release schedule.** It belongs with the [release skill](upshot-release.md).

## Risks

- **A state read from history could be wrong.** It is confirmed on the host before anything
  depends on it, and unknown history holds the slice (Slices 12 and 15).
- **A later push could overtake a merge.** The host refuses any head except
  the cleared commit (Slice 4). A hold racing submission needs confirmation
  on the host.
- **The queue could stop all work** (Slices 7 and 9, gated). Dead sessions lose their slots,
  and an entry that nobody takes is passed over. A broken slot file does stop new slices, by
  choice: the owner is told and decides.
- **More jobs could wait for runners.** Slice 1 measures it. Slice 7, which is gated, would
  limit running slices.
- **The hub's slices could go stale.** They cannot start, and their text is rewritten before
  the gates are removed (Decision 7).
- **One plan with 33 slices is large.** Decision 4 asks for one plan, built in three runs.
