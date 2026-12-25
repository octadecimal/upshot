# Upshot 5.0

**Status:** active
**Area:** Plan workflow
**Follows:** [Automated plan and build workflow](automated-plan-build.md)

Proposed on Dec 22, 2026 from a measured critique of how Upshot plans and builds its own
work. Slices 1 to 5, 8, 10 and 12 to 29 are merged and released. On Dec 25, 2026 the owner
settled what was left (Decision 10): Slices 6, 7 and 33 are authorized, Slices 30 and 32 are
not kept, and Slices 9, 11 and 31 wait until the owner has used the Hub page and asks for them.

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
   Dec 22, 2026) Decision 9 has since settled its entry point, and Decision 10 its session
   ledger and slots. The queue, the hub role and the pinned thread wait.

8. “Replan Slice 4 around an exact-SHA merge after CI” (user, Dec 23, 2026).
   This replaces the native auto-merge proposal in #375.
9. The hub's entry point is settled: "durable state, a single entry point -- it doesn't always
   have to lead into a plan. But I do like the idea of orphan threads being reconciled" (user,
   Dec 22 and 23, 2026). Told that this plan still called the design unsettled, the owner said
   "It should be" (Dec 24, 2026).
10. The slices still open are settled as this list says. The owner accepted the recommendation
    for each (Dec 25, 2026):
    - Build the session ledger and the slots (Slices 6 and 7), with a default limit of 3
      running slices on each PC.
    - The queue, the hub role and the pinned thread (Slices 9, 11 and 31) wait. The owner
      first uses the released Hub page for a while, and then asks for them or does not.
    - Close Slice 30, the fallback wake, and Slice 32, the trial of CI on the owner's PCs.
    - Compare with the baseline (Slice 33), because its gate has passed.
    - `host-aware-routing/3` and `/4` stay proposed.

## Proposed design

Everything from here to the slices was proposed, and only the numbered decisions are the
owner's. This plan does not release 5.0, change another repository or anyone's personal
instructions, or redesign a Dashboard screen.

### The hub

**The entry point is settled (Decision 9).** A project has one hub, which is durable state and
not one chat. Work that enters need not become a plan, and sessions that belong nowhere are
reconciled. A person starts a thread by hand from the Dashboard's Hub page, which
[Hub view](hub-view.md#actions-on-t3-threads) plans and builds.

**The ledger and the slots are settled (Decision 10).** Slices 6 and 7 build them. The queue,
the hub role and the pinned thread below are still provisional: Decisions 5 and 6 give the
direction, and Slices 9, 11 and 31 carry a gate until the owner asks for them. The plan pull
request that removes a gate first checks that slice against the code of that day.

The **hub** is the one place where plans are registered, ordered and started. It is made of
state, not of a conversation that never ends, which would lose its context to compaction and
cost more each turn. It has five parts:

- the **registry**: each plan's area and predecessor, kept in Git (Slice 5);
- the **ledger**: a record on this machine of each session (Slice 6), and beside it the
  **slots**, the places for slices that may run at once (Slice 7);
- the **queue**: one order for ready slices across all plans, from a command (Slice 9);
- a role that any session can take by reading these (Slice 11);
- one pinned thread that plays the role, on a host that has threads (Slice 31).

**Each fact has one owner.** The ledger and the Hub's own records sound alike, and none copies
another:

| Record | What it says |
| --- | --- |
| The ledger (Slice 6) | What a session is doing now: its plan or slices, state, and what it waits for |
| The Hub's record of a start ([hub-view/16](hub-view.md#slice-16-start-work-from-the-hub)) | That a person started a thread from the Hub, and whether that worked |
| The Hub's kept items ([hub-view/11](hub-view.md#slice-11-records-for-kept-and-archived-items)) | That a piece of work without a plan existed, after its session is gone |

**A start from the Hub takes no slot** (proposed). A slot is for a running slice, and a started
thread is not one: it may be a question, a brainstorm or a plan. A build started with **Build
this slice** follows Slice 7 like any other build, so it takes a slot before it launches the
slice, and says so and waits when none is free. The Hub never refuses a start for want of a slot.

**The hub decides by command, not by a model's judgment.** Any session can run the commands,
and work waits only for a slot, never for a hub thread. So there is one entry point without
one point of failure. The queue lists only slices with verified authority. It approves
nothing.

**The hub is never in the message path.** It reads what sessions write and relays nothing.
Builds run in their own coordinator sessions, which order the slices inside a plan, launch
them, choose models and merge. Otherwise it would repeat the coordinator's relay cost.

The owner makes two settings. The first is settled, and the second waits with Slice 9:

| Setting | Default | Where it is stored |
| --- | --- | --- |
| How many slices may run at once | 3 on each machine | One private file on that machine, for all its projects |
| What goes first | The order of the areas in the index | The index, in Git. "Build this first" and "pause that" go in a queue file in the local Git folder, and win |

### Targets

Slice 33 measures these for the first large build under the released 5.x, and adds a
**Measured** column here:

| Measure | Now | Target | Measured |
| --- | --- | --- | --- |
| Full CI runs per slice, median | 3 | 2 or fewer | 1, met. Draft runs beside them: a median of 7 |
| `Validate package` on a ready slice, median | 18.9 min | 10 min or less | 10.4 min, missed by 0.4 |
| Coordinator runs per slice | about 11 | 4 or fewer | 7, missed: 84 runs for 12 slices |
| Bookkeeping share of pull requests | 33% | 15% or less | 17%, missed: 2 of 12, which include one fix outside the build, [#425](https://github.com/octadecimal/upshot/pull/425). It is 25% with a plan pull request that the definition does not count |
| What a coordinator must read | 311 KB | 150 KB or less | 155,485 bytes, missed by 5,485 |
| Longest wait of an `on green` slice after its checks pass | 2 h 45 min | 10 min | 2.4 min, met |

**Measured (Slice 33, Dec 25, 2026).** One build of 12 slices in 8 slice pull requests, run
under 5.1.0, from the merge of
[#423](https://github.com/octadecimal/upshot/pull/423) to the merge of
[#434](https://github.com/octadecimal/upshot/pull/434). One build is weak evidence: it
shows what happened once, not what 5.0 does in general. The CI, wait and bookkeeping
numbers follow the [fixed definitions](../contributing.md#fixed-github-metric-definitions).
A pull request that five slices shared counts for each of them: by pull request, the medians
are 1 full run and 4 draft runs. The owner's words during the build had its slices merge once reviews and CI
passed and the coordinator had tested them. The coordinator runs are the runs that T3 Code lists for the
build's coordinator thread, started between the two merges. Only someone with that machine's
record can repeat that count. Token use is unknown, because that run list holds none.

The causes below are readings of the run records and the build's local notes, not measured
effects. Each next step is proposed, and authorizes nothing.

- **`Validate package`, 10.4 min.** The receiver's systemd run was the longest job or close
  to it, up to 11.9 minutes. It runs when anything under `app/` changes, so it ran on each of
  these pull requests. A Windows unit shard came next, up to 9.3 minutes. Next step: run the
  receiver only when code that the receiver uses changes.
- **Coordinator runs, 7 per slice.** The coordinator sent every review, recheck and fix
  round itself, tested each pull request by hand, and took seven more slices into the running build.
  Next step: in the next build, count the runs by what started each one, and then decide
  which of them a slice can do alone.
- **Bookkeeping, 17%.** The two are a status pull request that authorized the added slices,
  and the build's Finish. The definition misses
  [#423](https://github.com/octadecimal/upshot/pull/423), the plan pull request, because its
  branch does not start with `plan-`. Next step: keep the `plan-` branch name that the
  repository's rules ask for, also on a branch that a host creates, and authorize slices in
  the plan pull request where possible.
- **Required reading, 155,485 bytes.** The target was a planning target, and the owner took
  note of the gap when [Slice 20](#slice-20-a-shorter-build-skill) merged. A build in a
  registered project, as this one was, reads more: 11,423 bytes by that slice's count. Next
  step: none. The test keeps the size from growing.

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

Merging did not settle the hub's two settings. Decision 10 has since settled the slot limit.
What goes first is confirmed with the pull request that removes Slice 9's gate.

### Order of the builds

Slices 1 to 5, 8, 10 and 12 to 29 are merged. New commands run from source until a release
rebuilds `dist/`, and guidance takes effect with that release. The rest goes by dependencies
alone:

| Can start | Slices |
| --- | --- |
| At once, together | 6, 33 |
| After Slice 6 | 7 |
| When the owner asks | 9 (after 7), 11 (after 9), 31 (after 11) |
| Not kept | 30, 32 |

**Shared files.** [Hub view](hub-view.md#order-of-the-builds) states the merge order of the files
that Slices 6 and 7 share with its slices. `tests/scenarios.md` nears the size limit for a file, so
a slice that adds some scenarios removes those it retires.

### Merge policies to confirm

These follow Slice 28's rule: `on green`, except the last slice members see in an area and
any named risk. The policies of the slices that wait (9, 11 and 31) are proposed again with the
pull request that removes their gates.

| Slices | Proposed policy | Reason |
| --- | --- | --- |
| 1, 2, 3, 6, 8, 10, 12, 13, 14, 16, 17, 18, 19, 21, 22, 24, 25, 28, 33 | on green | Contributor-only, or a later slice in the area is tested |
| 4 | after testing | It changes how the host protects the cleared commit |
| 5 | after testing | It changes a repository rule and edits every plan |
| 7, 15 | after testing | Coordinators compete for a slot or slice, and work starts by itself |
| 27 | after testing | It stores consent to send work to another provider |
| 20, 23, 26, 29 | after testing | The last slice members see in its area |

### Slices still open in other plans

Merging this plan moves the work as shown. Slice 10 alone edits these sections, after
Slice 5 adds the rule that allows it. Both "superseded" and "absorbed" become
`superseded by`. `dashboard-freshness/2` waited for Slice 8 and was closed on Dec 25, 2026.
The warning that it planned for the Dashboard's own pages was dropped, not replaced.

| Slice | Proposal |
| --- | --- |
| `antigravity-plugin-reliability/1` | Absorbed by Slice 20. The build skill is 38,821 bytes against the 24,000 that host loads |
| `build-slice-table/1` | Absorbed by Slice 20, with the table that Slice 16 prints |
| `dashboard-freshness/2` | Superseded by Slice 8, which names the source of what it read. The page files this slice names are gone since 4.0 |
| `host-aware-routing/5` | Superseded by Slice 24, which weighs measured readings instead of a dated table of estimates |
| `routing-defaults/1`, `/2` | Superseded by Slice 25. Their plan says the trial would often settle nothing |
| `antigravity-plugin-reliability/2`, `/3`; `host-aware-routing/3`, `/4`; `worktree-cleanup/6` to `/12` | Left. They are separate work outside this aim. The two routing slices were looked at again after Slice 24: its quota floors do not cover hosted models that no document describes, so both stay proposed (Decision 10) |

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

- **Status:** merged in #391
- **Depends on:** Slice 2
- **Merge:** after testing

Direct slice merges now require the host to match the commit the merge
owner cleared. A later push needs fresh clearance, even when CI passes.

Rules:

- Record the cleared SHA and recheck the diff, review findings, merge order,
  policy, holds and all applicable ready checks before submission.
- Follow [merging a slice](../../references/ci-completion.md#merging-a-slice).
  Never enable native auto-merge for a direct merge. Keep the queue path separate.
- On a hold, alert the merge owner and confirm draft status where permitted.
  Reconcile any in-flight merge on the host before reporting the outcome.

### Slice 5: Plan registry and intake

- **Status:** merged in #403
- **Merge:** on green

Added the plan registry and migrated the index and plan headers. Planning
uses the area registry to route new work before drafting.

Rules:

- An index declares areas in priority order under `## Areas` and groups
  each plan row under its area heading. Every registered plan gives its
  matching Area immediately after Status.
- Follows is optional. It links an existing plan in any area and must not
  form a cycle. Indexes without declared areas keep the legacy checks.
- Intake shows open plans and slices and asks once where to put the work
  and which proposed slices to absorb, supersede, or keep. One or two
  follow-up slices default to an addition.
- A merged plan can name other plan edits for a slice, limited to the
  named scope.
- A build may share a PR across related slices of one plan when they are
  verified and reverted together. Split groups well past about 1,000
  changed lines at a slice boundary.

### Slice 6: Session ledger

- **Status:** authorized on Dec 25, 2026
- **Merge:** on green
- **Touches:** `app/server/library/`, `app/server/plan-tools/`, `app/cli/`, `tools/upshot.mjs`, `app/tests/unit/library*`, `app/tests/unit/command*`, `references/routing-fields.md`, `skills/upshot-plan/planning-with-plans.md`, `skills/upshot-brainstorm/SKILL.md`, `docs/work-dashboard.md`, `docs/adopting.md`, `PRIVACY.md`, `tests/`

**Outcome** Each brainstorm, plan, build and slice session says what it is doing and whether it
waits for the owner, and `hub status` shows it.

**Changes for members** `hub status` lists each plan's sessions, everything that waits for you
in one list, and how many slices are running.

No risk is named: the slice adds one small private file that nothing else depends on. It covers:

- **One file for each project,** beside the one that holds its pull requests and under the same
  lock, which a crash releases (proposed). The run files stay as they are. They are never cleaned
  up, and an older installed version would drop a new field from them.
- **One record for each live session:** its kind, its plan or slices, branch, pull request, state
  (`working` or `waiting`), when it began and was last seen, and what it waits for as one fixed
  word: `answer`, `testing`, `approval`, `checks`, `merge` or `slot`. It holds no title, free text
  or thread id.
- **`dashboard session`** writes it with one line, when a session publishes to the Dashboard
  anyway. A session that ends removes its record. One not seen for seven days goes at the next
  write.
- A build writes one record for itself and none for its slices. `hub status` reads those from the
  build's run file and from the file of pull requests.
- An unregistered project keeps no record, and nothing registers silently.
- `hub status` also reads the inbox, without creating or upgrading its database. A record not seen
  for an hour is unknown, and so is a list that cannot be read. Neither is ever shown as none.
- **Where the command lives:** `hub` moves from `app/cli/entry.ts` to the commands of
  `app/cli/index.ts`. So `dist/command.mjs`, which has 47 KB left, stays free of Dashboard and
  database code. `dist/command.mjs` exports a list of the commands that moved this way.
  `tools/upshot.mjs` reads that list, never an exit code. When the committed build has no list, or
  `hub` is not in it, the old `hub status` runs. The old one stays until a release rebuilds `dist/`.
- **Reading budgets do not rise.** The instruction goes into
  [publishing observations](../../references/routing-fields.md#publish-dashboard-observations),
  `docs/work-dashboard.md` and the planning and brainstorming pages, which no role's budget counts.
  The slice owner's and coordinator's budgets have one byte left, so their pages are not edited.
- No feed to a phone or another machine carries the record, and neither does the Hub page.
  `PRIVACY.md` says so.

**Verify** Tests cover two sessions writing at once, an ended, a stale and a damaged record, two
builds at once, a missing file, an inbox that is missing or cannot be read, a committed build
without the new command, and unchanged feeds. A fresh build reports the size of `command.mjs`. A
scenario covers a planning session that waits for an answer.

### Slice 7: Slots

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 6
- **Merge:** after testing
- **Risk:** concurrency
- **Touches:** `app/server/slots/`, `app/server/lock/`, `app/cli/`, `app/tests/unit/slots*`, `app/tests/unit/command*`, `skills/upshot-build/SKILL.md`, `skills/upshot-build/references/monitor-slices.md`, `skills/upshot-build/references/sequential-fallback.md`, `docs/work-dashboard.md`, `docs/adopting.md`, `PRIVACY.md`, `tests/`

**Outcome** The builds on one machine together run no more slices than its owner allows.

**Changes for members** You can set how many slices run at once. The default is 3, because
each ready slice starts many CI jobs and the host limits how many run together. `hub status`
shows who holds a slot.

One owner runs one or two builds at a time, so the rules are few. They are proposed, apart from
the limit and its default:

- **The coordinator holds the slots of its build.** It takes one before it claims a slice, also
  when it builds slices one after another. A slice's own session does nothing about slots. A slice
  delivered outside a build, a review and [a start from the Hub](#the-hub) take none.
- **A slot is held only while its slice is worked on,** its own checks included. The coordinator
  gives it back when the checks are green, or when the slice stops or waits for anything else: the
  owner, another slice, or its turn to merge. Bringing a green slice up to date for its merge takes
  none. So no holder ever waits for another.
- **A slice that goes back to work** needs a slot again, like any other. If more come back at once
  than there are free slots, the rest wait. Nothing that runs is stopped, and a coordinator asks
  for the slices it already started before new ones.
- **A slot that is not refreshed for four hours is free.** Taking a slot again for the same slice
  refreshes that slot and no other, so a forgotten slot ends too. The coordinator does it when it
  hears from the slice. A crashed build blocks others for four hours at most, and the owner can
  release a slot by hand. A slice that works longer without a word can lose its slot. One more may
  then run than the limit, and the next command says so.
- **A refusal** says who holds the slots and since when, and notes that the build waits. **Every
  release** names all builds that wait. A build is named until it takes a slot, or until four hours
  after it last asked. The coordinator that releases sends them a message where the host can. That
  is a courtesy: a coordinator that was not woken asks again on its next turn. Nothing polls, and
  those who wait have no order.
- **The commands** are `hub limit [n]`, `hub slot take <plan>/<id> --run <id> [--thread <id>]` and
  `hub slot release <plan>/<id> --run <id>`. Each prints what to do next. The thread is where a
  message reaches the coordinator. It is stored only while that build waits. A lowered limit stops
  only new slots.
- **One private file** serves all projects on the machine, changed under a lock that a crash
  releases. It holds slices, runs and times, a waiting build's thread, and the name of a registered
  project. For any other it says "an unregistered project". If the file cannot be used, no slot is
  given, and the command says which file to delete.
- **Reading budgets do not rise.** The build coordinator's has one byte left. One line goes into
  Step 5 of `skills/upshot-build/SKILL.md` and one into `monitor-slices.md`, and each replaces at
  least as many bytes in the same page. `sequential-fallback.md` is not counted. No page of the
  slice owner changes.
- The commands are built with those of Slice 6, not into `dist/command.mjs`. The limit holds for
  one machine, and the command says so.

**Verify** Tests race many claims for the last slot and expect one winner. They cover a repeated
take that refreshes only its own slot, an expired slot, a release by hand, two waiting builds that
each release names until they take a slot, a thread that is forgotten with the wait, more slices
coming back than there are slots, a lowered limit, an unusable file, and two projects, one
of them unregistered. Scenarios cover three green slices behind one that needs changes, and a
refused slot with and without thread messages.

### Slice 8: `hub status`

- **Status:** merged in #421
- **Depends on:** Slice 5 and Slice 12
- **Merge:** on green

Added `hub status`, the plan map, as text and JSON and without the Dashboard
server. It shows each plan once, by area, in the order the plans follow each
other, with its goal, dates, state and open slices, and names the branch it
read and how far behind that is.

Slice 6 adds what needs its session ledger: each plan's sessions, one list of
what waits for the owner, from the ledger and the inbox, and one count of
running slices. A record not seen for an hour is shown as unknown. Slice 6
also adds the tests for a stale session and two builds.

Rules:

- What the command cannot tell it calls unknown, never zero or none.
- It shows plans only, and says so, until Slice 6 adds sessions.
- Every plan stays on the map, also one that is broken or cannot be read.
- A plan outside a `Follows` loop comes after the one it follows in its area.
- It only reads. Text output from plan files carries no control characters.

### Slice 9: The build queue

- **Status:** proposed
- **Depends on:** Slice 7, Slice 8, Slice 15, and Slice 16
- **Gates:** the owner has used the released Hub for a while and asks for this slice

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

- **Status:** merged in #414
- **Depends on:** Slice 5 and Slice 12
- **Merge:** on green

Added `plans stale`, which lists long-unchanged proposed slices and merged slices with no
summary, and two `plans check` warnings for crowded areas and unclosed plans. Marked the
older slices in [the table above](#slices-still-open-in-other-plans) superseded, apart
from those it leaves, and completed `t3-worktree-coverage` and `upshot-release`.

Rules:

- Warnings never change an exit code, and an index without declared areas gets none.
- Unknown or unconfirmed history lists nothing and names the plan as not checked.
- A superseded plan is neither listed as stale nor warned about.

### Slice 11: The hub role

- **Status:** proposed
- **Depends on:** Slice 9 and Slice 10
- **Gates:** the owner has used the released Hub for a while and asks for this slice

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

- **Status:** merged in #408
- **Merge:** on green

Plan and build commands use local default-branch history to report deliveries,
reverts, each plan's first and last change, and the source of each slice state.

Rules:

- Use `Slice: <plan>/<id>` for a full delivery and `Slice-part:` for an earlier
  partial delivery. Keep those lines in the squash commit message.
- Hold dependent work until the plan records a confirmed delivery. A revert or
  unusable history also holds work. When the plan resolves a revert, earlier
  deliveries remain in JSON and only later deliveries affect the new state.
- Keep `plans check` file-based.

### Slice 13: The Dashboard shows the same states

- **Status:** merged in #408
- **Depends on:** Slice 12
- **Merge:** on green

Dashboard snapshots, the Hub, the slice browser, and shared plan feeds use
the same delivery history. Until Finish, the Plan Reader shows the state
written in the file.

Rules:

- Show Git-only deliveries as merged in Dashboard projections. Represent a
  reverted slice with the existing proposed state in shared views.
- Keep the fields in feeds to other devices.

### Slice 14: Slices leave the plan file alone

- **Status:** merged in #417
- **Depends on:** Slice 12 and Slice 13
- **Merge:** on green

Slice pull requests can leave the plan file alone. Their summary waits in the description,
and a build's Finish pull request writes it once. `--merged` lets `plans status`,
`plans ready` and `build plan` count a delivery the plan does not record yet.

Rules:

- `--merged <plan/id>@<commit>` must name the last full delivery that still stands in
  confirmed history, whatever the plan says. Anything else, or an unknown slice, is an error.
- The merge recheck saves the summary, `Rules:` and "Promote" text with the checked head.
  Finish writes only saved text, "Promote" rules included. Anything without a saved record
  waits for the owner.
- A pinned command without `--merged`, or a delivery outside a build, keeps the old rule:
  the slice writes its own section.

### Slice 15: A merged plan is the authority

- **Status:** merged in #417
- **Depends on:** Slice 12
- **Merge:** on green

Merging a plan from planning authorizes the slices it adds or changes, within the limits
the owner gave, with no status pull request. A build records them in a queue file and claims
each slice by creating its branch on the remote. A pushed `<plan>-<id>` branch shows as in
progress.

Rules:

- Nothing starts from the plan file alone. It takes the owner's pick, or a verified handoff
  whose planning conversation was read for limits; if it cannot be read, ask the owner.
- A claim is only Git's `[new branch]` result for a create-only push. "Up to date" is not
  one, even with exit code 0.
- Before a claim, confirmed history shows the slice authorized or picked in this thread, no
  branch is pushed under any prefix, and the host shows no open or merged pull request for
  it. When that cannot be checked, hold the slice.
- A status pull request only records a pick of `proposed` slices or narrows to a limit.

### Slice 16: `build plan`

- **Status:** merged in #407
- **Merge:** on green

`build plan` reports a pick's dependency waves, exclusions, and shared-path
merge order as a Markdown table or versioned JSON.

Rules:

- Use the active plugin's command. Earlier work joins the waves only when a
  viable pick needs it.
- Use the shared repository-relative path grammar. Matching ignores case and
  literal paths cover descendants. Missing path evidence makes overlap unknown.

### Slice 17: `build prompt`

- **Status:** merged in #407
- **Merge:** on green

`build prompt` uses the saved order and local plan to draft prompts for new,
resumed, and shared assignments.

Rules:

- Validate the order against the current plan and regenerate stale orders.
- Mark missing repository rules, prior slice rules, limits, or other required
  coordinator context as gaps. A prompt with any gap is incomplete.
- Use the slice delivery workflow and honor the repository's draft policy.

### Slice 18: One report for each slice

- **Status:** merged in #406
- **Merge:** on green

Slice owners now resolve independent review and fixes on a verified draft,
report the cleared head at readiness, and own current-head CI repairs.
Coordinator fallback covers hosts that cannot deliver review results.

Rules:

- Complete review and any recheck on the draft. Verify clearance against
  the live head and actual independent provider before merging.
- Bound the slice's review wait to 30 minutes and send late findings to
  the coordinator. A real finding holds the merge until resolved.
- Report once at readiness while CI runs. A repair push replaces that
  handoff with the new SHA and applicable review evidence.

### Slice 19: Reading budgets

- **Status:** merged in #418
- **Merge:** on green

A test now fails when what a role reads at the start, or a skill's body,
passes its limit. A fresh build's files are held to the size limits of
tracked files.

Rules:

- "At the start" is every page that each session of a role is told to read,
  at any step, with the sections a slice owner's launch prompt names. A page
  read only in a particular case does not count.
- `tests/reading_budgets.py` holds the one list and its limits. A limit only
  comes down, and raising one needs the owner's review.
- A skill's body is at most 24,000 bytes with CRLF line endings. The build
  skill's own limit of 39,814 lasts until Slice 20.
- A slice owner that delegates nothing reads no routing page.
- `tests/size_budgets.json` holds the file size limits for both the package
  test and the app's check of a fresh build.

### Slice 20: A shorter Build skill

- **Status:** merged in #419
- **Depends on:** Slice 16, Slice 17, and Slice 19
- **Merge:** on green

The build skill is within 20,000 bytes, asking what can be built shows one
table in the reply, and a build coordinator's required reading is 155,485
bytes, down from 306,973. The target of 150,000 bytes was not fully met, by
5,485 bytes: on Dec 24, 2026 the owner was told it is a planning target and not
a technical limit, and answered "Let's take note of it, I'm not worried about
any non-technical limits at the moment". A build in a registered project reads
11,423 bytes more.

Rules:

- A reading limit only comes down without the user's review.
- Every page that an ordinary build is told to read is counted.
- A section leaves the reading list only with a condition stated at the step
  where it arises.

### Slice 21: Record what a replacement must keep

- **Status:** merged in #404
- **Merge:** on green

Added planning and review guidance for replacements of things members use.
A scenario walkthrough covers later discoveries, incomplete drafts, and additive work.

Rules:

- List known behavior and owner decisions in the draft. Start with a slice that records
  current behavior and make the switch-over depend on its finished record.
- Classify each recorded behavior as kept, changed on purpose, or dropped by the owner,
  including behaviors discovered after drafting. Get the owner's decision before dropping
  any behavior and verify the outcomes against the record.
- Plan review checks the baseline, dependency, and switch-over duties for replacements of
  things members use.

### Slice 22: `Risk`, `Touches` and slice size

- **Status:** merged in #414
- **Depends on:** Slice 16
- **Merge:** on green

Slices can name `Risk` and `Touches`. `plans touches` warns about changed files outside
`Touches`, and `build plan` uses `Touches` where the coordinator's record names no paths.
The [plan format](../../references/plan-format.md#risk-and-touches) defines both.

Rules:

- A project's own `Risk` or `Touches` replaces the built-in field, and no command acts on it.
- An absent field means unknown, never "no risk" or "no overlap".
- `plans touches` never fails for what it finds. From the user's and system's Git config it
  reads only `core.autocrlf`, `core.eol` and `core.excludesFile`.

### Slice 23: Review by risk

- **Status:** merged in #414
- **Depends on:** Slice 18 and Slice 22
- **Merge:** on green

A build that accepted independent review now
[reviews each slice by its level](../../skills/upshot-build/references/review-during-a-build.md#how-much-review):
none, one, or two for a slice with a risk. The launch prompt carries each level and reason.

Rules:

- A required review or recheck that did not run holds the slice for the owner, whatever its
  merge policy.
- A refusal to send never releases a hold. Only the choice to go on without that review, or
  the missing review coming back clean on the current head, does.
- A build answer records the coverage it was given for. An older build approval asks again;
  a saved refusal still applies.
- A level can be raised, never lowered. A prompt whose slices are all at level none sends
  nothing.

### Slice 24: Stored routing rules and deadlines

- **Status:** merged in #405
- **Merge:** on green

Stored routing preferences support expiring role rules, quota floors, opt-in
quota pace and credit deadlines. Files with valid existing fields keep their
behavior. Update every installation before using the new fields.

Rules:

- Read session, project and personal preferences in that order. Within a file,
  use a live override’s preference, then the first live matching rule, then the
  plain preference. An expiry ends the rule at that instant.
- Pins, allowlists, limits and task credit approval keep their existing gates.
  A credit deadline ranks only a route that already has approval for the task.
- Apply quota floors to new work drawing on included capacity when a verified
  share is below the floor. Use verified remaining share as an upper bound
  when a reservation hides availability.
- Compare credit deadlines and quota pace immediately after profile quality
  in each strategy’s existing order. Quota pace needs verified fits and resets.

### Slice 25: `route <role>`

- **Status:** merged in #405
- **Depends on:** Slice 24
- **Merge:** on green

`route <role>` explains the selector’s order and holds from supplied evidence.
The routing policy page covers worker tiers, independent review and quota floors.

Rules:

- Use the selector for live evidence, including blocked routes and their reasons.
  An assignment hold leaves the ordered route list empty.
- Without a live catalog, show stored preferences with availability marked unknown.
- Keep the command read-only. Require the author’s provider for live review input
  and leave credit approval to the normal assignment workflow.

### Slice 26: Fewer routing pages

- **Status:** merged in #418
- **Depends on:** Slice 19 and Slice 25
- **Merge:** on green

One page says how to route and one holds the stored fields, in place of the
eight routing pages.

Rules:

- `references/model-routing.md` holds how to route: roles, implementation and
  planning ownership, discovery, one assignment or a wave, review requests,
  capacity and cost, credit consent, the learning question and escalation.
- `references/routing-fields.md` holds the stored fields and records:
  evidence, selector inputs, decisions, capacity records, preferences,
  curated profiles, requests, the learning store, observations and
  explaining a route.
- Publishing slice pull requests is in `docs/work-dashboard.md`, because every
  slice owner reads it and it is not routing.
- A slice owner reads a routing page only to run a review step its prompt
  names or a planner for a material replan.

### Slice 27: Remember the review answer

- **Status:** merged in #409
- **Merge:** on green

Upshot remembers separate plan and build review answers for each primary
checkout in personal files outside the repository. Users can change or
withdraw an answer, choose once or ask to be asked each time.

Rules:

- State the effective choice and its source each run. The user's current
  reply takes precedence. Private notes are never covered.
- Before each send, verify the destination, host project and visibility.
  Ask again on a move, a changed limit, a new provider or material kind,
  a damaged answer or any uncertainty. Send nothing until confirmed.
- A narrower offer can reuse a saved answer. Only an independent approach
  choice covers approach inputs. Keep allocated capacity separate from
  the user's limits.

### Slice 28: Merge policies in the plan

- **Status:** merged in #417
- **Depends on:** Slice 15 and Slice 22
- **Merge:** on green

A plan proposes a `Merge` item for each slice it adds or changes, and merging the plan
confirms it. The approval request shows the policies first.

Rules:

- Propose `on green`, except `after testing` for the last slice members see in each area of
  the plan and for any slice with a `Risk`. An absent `Risk` means unknown, so judge it.
- A missing `Merge` item always means `after testing`.
- The owner's words with the approval, and later ones, win over the item.

### Slice 29: One test session

- **Status:** merged in #406
- **Merge:** on green

Compatible PRs that need hands-on testing now share an unpublished local
preview and one checklist covering the exact heads in merge order.

Rules:

- The approval question identifies every PR, slice and full SHA, plus
  the tested combination. Rebuild and retest when a slice is left out.
- Before each merge, verify the live heads and reconstruct the tested
  tree. Follow existing approval rules for unrelated base-only updates.
- Test individually when PRs cannot share a preview or a slice owns its
  merge. Start the first eligible session without waiting to fill it.

### Slice 30: A fallback wake

- **Status:** not kept

The gate never opened. T3 Code still tells agents not to schedule checks of a pull request, and
this plan cannot change that. A coordinator finds a missed notification on its next turn, as now.
So nothing holds a lost one to the 10 minutes in the [Targets](#targets).

### Slice 31: A pinned hub thread

- **Status:** proposed
- **Depends on:** Slice 11
- **Gates:** the owner has used the released Hub for a while and asks for this slice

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

- **Status:** not kept
- **Depends on:** Slice 2

The user picked this trial on Dec 23, 2026: "I'm open to trying it." It never ran. A full CI run
now takes about 10 minutes, so a faster one is not worth setting up virtual machines.

### Slice 33: Compare with the baseline

- **Status:** authorized on Dec 25, 2026
- **Depends on:** Slice 1
- **Merge:** on green
- **Touches:** `docs/plans/upshot-5.md`, `docs/contributing.md`, `app/server/measure/`, `app/tests/unit/measure.test.ts`

**Outcome** The plan records whether 5.0 met its targets.

Upshot 5.0 is released, and a build of 12 slices in 8 slice pull requests has finished under
5.1. No risk is named: the slice reads exports and writes numbers. It covers:

- **What is measured:** each row of the [Targets](#targets) table. "Before" is the baseline of
  [Why](#why). "After" is that build (proposed): from the merge of
  [#423](https://github.com/octadecimal/upshot/pull/423) to the merge of
  [#434](https://github.com/octadecimal/upshot/pull/434).
- **How:** Slice 1's command and definitions give the CI, waiting and bookkeeping numbers from
  an export that holds job details, with draft runs shown beside full runs.
  `tests/reading_budgets.py` gives the required reading. The host's record of the build gives
  the number of coordinator runs, as a count only.
- **Where it is written:** a **Measured** column in the Targets table, which this slice may
  edit, with the cause and a proposed next step below it for each missed target. The pull
  request holds the exact commands and times. The raw exports are not committed.
- One build is weak evidence, and the text says so.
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
- **A Dashboard screen for the hub.** It has a plan of its own, [Hub view](hub-view.md).
- **A shared, scheduled quota reading.** `quota read` already keeps one for an hour.
- **A release schedule.** It belongs with the [release skill](upshot-release.md).

## Risks

- **A state read from history could be wrong.** It is confirmed on the host before anything
  depends on it, and unknown history holds the slice (Slices 12 and 15).
- **A later push could overtake a merge.** The host refuses any head except
  the cleared commit (Slice 4). A hold racing submission needs confirmation
  on the host.
- **Slots could stop all work** (Slice 7). A slot is held only while its slice is worked on, and
  one that is not refreshed is free after four hours. A broken slot file does stop new slices, by
  choice: the command says which file to delete.
- **More jobs could wait for runners.** Slice 1 measures it, and Slice 7 limits running slices.
- **The slices that wait could go stale.** They cannot start, and their text is checked against
  the code before a gate is removed (Decision 10).
- **One plan with 33 slices is large.** Decision 4 asks for one plan. Three slices are
  left to build, and three wait.
