---
name: upshot-build
description: Use when the user asks to build planned slices, asks which slices are ready to build, or wants several slices of a plan coordinated through to merged pull requests, and when a planning thread hands off a merged plan or build pick.
---

# Upshot Build

The **build coordinator** takes the slices authorized for this build to merged
pull requests: it records authority, launches each slice, keeps the merge order,
checks and merges each pull request, and reports. It runs in its own top-level
thread when the harness supports thread launch. It never writes a slice's code
itself, except in the
[sequential fallback](references/sequential-fallback.md) of
[step 5](#5-launch-each-slice).

**With plans only.** This skill applies only when the repository has
`docs/plans.md`, the
[planning index](../../references/plan-format.md#when-the-plan-workflow-applies).
Check for the file first. Without it, no step below runs: say in one line
that the repository keeps no plans and that
[upshot-plan](../upshot-plan/SKILL.md) can start them, and stop. Do not
create the file, do not read other Markdown as plans even when it looks like
this format, and do not open a status pull request. Before step 1 confirm the
file is an index. When it links no plan as `plans/<plan>.md`, when the tools
find no plans, or when `plans check` reports a problem in the index itself,
say in one line what you found, show the file or the problem, ask whether it is
the planning index, and stop. Build nothing from a file the tools do not read as
a plan.

**Check which thread this is.** Settle this before recording a pick, opening a
status pull request or launching a slice. Judge from the session's first
messages, its title and its recorded checkpoint, not from a compaction summary
that calls it the coordinator. Take the first row that applies:

| This session | Do this |
| --- | --- |
| The user asked, in so many words, for the build to run in this thread | Continue here |
| Already coordinates this run: its checkpoint records an accepted pick | Continue here. Move a running build only when the user asks |
| Began with the build: launched as a `Build:` or `Batch:` thread, or its first request was to build slices or see which are ready | Continue here |
| Did other work first, such as a brainstorm, writing or merging the plan, or a fix | Stop this skill here and [hand off to a build](../upshot-plan/planning-with-plans.md#6-hand-off-to-a-build), which also covers a host without `thread.launch`. With no plan pull request from this session, hand off the pick as an explicit slice pick |

Approval to build, to merge on green or to work autonomously says what may be
built, not which thread builds it, and already covers the launch, so do not ask
again. This session's earlier "I will build it" does not choose the thread. A
question about which slices are ready needs no handoff until a pick follows.

**Check the installed guidance.** Once the index is confirmed, run the
[guidance preflight](../../references/guidance-preflight.md) before recording a
pick or launching work: for named slices, a menu pick, a handoff, added slices
and a resumed coordinator. Skip it for a bare inquiry and run it when a pick
follows. Only a failed refresh that leaves the installation confirmed stale
holds new recording and launches. Slices already running continue.

## What to read

**Every build** reads these, then the pages each step names. In prompts and
messages, name Upshot files as
[skills in a handoff](../../references/threads.md#skills-in-a-handoff) says.

- [The plan format](../../references/plan-format.md): Slice states and Merge.
- [CI completion](../../references/ci-completion.md): Delivery authority; Observe
  the current revision with Which run counts; Completion evidence; and in slice
  delivery, Before starting, Claim a slice through One Git owner, The ready gate,
  and The summary of a merged slice through Merging a slice.
- [Threads](../../references/threads.md): Titles,
  [Skills in a handoff](../../references/threads.md#skills-in-a-handoff) and
  Settling.
- [Model routing](../../references/model-routing.md) (its planning ownership
  and credits sections when their case arises), with Selector
  inputs and Assignment requests in
  [routing fields](../../references/routing-fields.md).
- [The inbox](../../references/dashboard-inbox.md): Ask and close, and Record an
  action request through Pick up at checkpoints.

Read the rest of a page only when its case arises:
[skipped checks](../../references/ci-completion.md#skipped-required-checks) when a
required check is skipped;
[delivery history](../../references/plan-format.md#delivery-history) when a
revert or unconfirmed merge shows or a delivery needs `--merged`;
[branch names](../../references/plan-format.md#branch-names) when a branch you
find does not fit `<plan>-<id>`.

**The repository's own rules come from its `AGENTS.md`**, read at run time: the
pinned `plans` command, fast checks, slice tests, merge command, branch
protection, shared files and any opt-out. Quote them into prompts. Run
repo-scoped `plans` commands through the pinned command and machine-local
`dashboard` commands through the active installed plugin's `tools/upshot.mjs`.
When `AGENTS.md` names no `plans` command, find the one scripts or CI use, or
ask. Read the default branch from the remote and never carry rules across
repositories.

**Ask the user through the harness's question tool** when the live tool schema
has one, and in plain text otherwise: one multi-choice question with the
recommended choice first and what each choice leads to. Reports, checklists and
menus are not questions: send them as text first, then ask. The first slice pick
is an exception: the [pick menu](references/pick-menu.md) says how to ask it.

Title this session as [threads](../../references/threads.md#titles) says. Its
status and Finish pull requests use the coordinator's branch: the one its
launcher or host made for its worktree, otherwise `build-<plan>`, or
`build-batch` when the pick spans plans. No name it creates or passes carries a
prefix. Before setup in the coordinator's linked worktree, follow
[worktree cleanup setup](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).
If you talk directly with the member, run `upshot inbox ask` before asking in
chat,
[record the action](../../references/dashboard-inbox.md#record-an-action-request)
when asking them to decide, test or approve a revision, run `upshot inbox take`
when you continue, and reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume and before a handoff, cancellation or finish. Read
the inbox pages above before your first question.

## 1. Choose the slices

Take slice picks and merge policy in chat. Post a chat-only inbox marker.
Fetch the default branch and work from it, with `AGENTS.md` and
`docs/plans.md`. Then take the case that applies:

| Case | Do this |
| --- | --- |
| A planning thread's message hands off a merged plan or a pick | Read [handoffs](references/handoffs.md): the message is not the authority |
| A pick arrives while the build is running | Read [adding slices to a running build](references/adding-slices.md) |
| No slices named, or the user asks which are ready | Read [pick menu](references/pick-menu.md), show it and stop for the answer |
| Slices named | Run `build plan` on them and apply the rules below |

[`build plan`](../../references/build-command.md#plan-a-pick) (`node
<plugin-root>/tools/upshot.mjs build plan <plan/id>... --record FILE`, the record
naming verified members `inProgress` and known `touches`) excludes gated, merged,
`not kept`, superseded and cyclic slices, unresolved dependencies, unpicked
prerequisites, unconfirmed history, another build's running slices and whatever
depends on them. Read its
[path patterns](../../references/build-command.md#path-patterns) before you write
`touches`. Refuse each excluded slice by reference with its reason. Say a slice
whose prerequisite is not picked can be picked together with it, or once it has
merged. Never clear a gate, not even in a status pull request: the user clears it
in a reviewed pull request. Resume an in-progress slice only when the user names
it and you have verified, as step 3 does, that it has no other owner; then list
it under `inProgress`. Build the slices that remain, and
stop only when none do.

**Before acting on any pick**, repeat the references you understood with each
slice's merge policy: "Building `search/2` (after testing) and `billing/4` (on
green)." A slice with no `Merge` item is `after testing`.

**Proposed assignments.** Use
[the wave preview](../../references/model-routing.md#preview-and-reserve) to show
each slice's proposed route and reason, concurrency and expected capacity impact,
unknowns included, reflecting dependencies and file overlap. With a named or
handed-off pick, give the report with your acknowledgement and carry on.

**Who will see each slice.** Sort and record every picked slice. Members see it
when they can see or use its result: a screen, command, output, message, a
document they read, or a function they call when the project is a library,
whether or not it has a "Changes for members" callout. Contributors only means
code, tests, tooling or contributors' docs that no member sees. When you cannot
tell, members see it.

**The cross-provider question**, only when the pick holds a slice members will
see or one with a
[risk](references/review-during-a-build.md#how-much-review): first
[check for eligible reviewers](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached),
and do what that section says when none can be reached, even when the user asked
for a review. A handed-off pick follows the same rule. For a reachable route,
apply
[Remember the answer](../../references/cross-provider-review.md#remember-the-answer)
for builds, including its check before each send, and record the answer, source
and exact scope with the pick. On yes, read
[reviews during a build](references/review-during-a-build.md) now. With any other
answer, no review runs.

**The learning question.** Run `learning inspect` as
[the learning question](../../references/model-routing.md#the-learning-question)
says, ask with the pick's other questions when `not-chosen`, and record each
slice's outcome when its task settles.

## 2. Record authority and merge the status pull request

Keep the run's record in the session, and current:

| For each slice | Record |
| --- | --- |
| Authority | The user's own words and date; or the verified Plan PR URL, merge commit SHA and date (whole-plan auto-build with no `plan only` or `merge only` limit); or, for a slice already `in progress`, the [resume rule](../../references/ci-completion.md#before-starting). The `Status` line alone [starts nothing](../../references/ci-completion.md#what-a-merged-plan-authorizes), nor does a bare invocation, a proposal or an open decision |
| Merge policy | The policy and its [source](../../references/ci-completion.md#the-merge-policy). Green CI never implies `on green` |
| Not authorized | Deployment, a release and other repositories, unless the user said otherwise |
| Run state | How it runs, owner id, branch, pull request, head, merge owner, [cleared head SHA](references/monitor-slices.md#recheck-immediately-before-every-merge) and place in the merge order |
| Assignment | Route, reasons, reservation and host attempt, as [track the attempt](../../references/model-routing.md#track-the-attempt) describes |
| Review | On yes: task, state and findings, as [the record](references/review-during-a-build.md#the-record-and-the-counts) lists |

For the run record the cross-provider answer, each thread to notify, the
guidance preflight's release and result, and accepted plan slugs and labels in
first-accepted order ([titles](../../references/threads.md#titles)). Run `node
<plugin-root>/tools/upshot.mjs dashboard resolve` once: record `projectId` and
one `runId` UUID when `registered`, skip quietly when unregistered, and note
ambiguity and skip publishing when `ambiguous`. For a registered project, read
[publishing observations](../../references/routing-fields.md#publish-dashboard-observations)
now: report `queued` for each scheduled slice once the pick is recorded and
before any reservation, then `dependency` if blocked, and keep the run and dates
on resume. A new owner reports the state it takes over.

**A thread to notify** waits to hear the run finished, asked in the handoff,
later or through the user. Record its title and id. It asks only for the
[step 7](#7-finish-report-and-settle) report, is not a pick, authorizes nothing
and changes no order.

After a compaction or resume, rebuild the state from live evidence: `plans
status`, pull requests and the thread list, never memory. Run the
[guidance preflight](../../references/guidance-preflight.md) again before the next
launch with the recorded release. Recover the answers, findings,
threads, plan labels and slice groups from this session's messages and build
record before looking for existing work. Once a pick is accepted, update the
title.

**A merged plan needs no status pull request.** Write the
[queue file](../../references/delivery-checkpoint.md#the-queue-file) for every
newly scheduled slice that passed step 1's checks, later waves included. A slice
the user put outside a limit goes back to `proposed`.

**The status pull request** records a pick of `proposed` slices, never an
excluded or held one. On the coordinator's branch from the fresh default branch,
for each: set `Status` to `authorized on <date>` (or `in progress` where
`AGENTS.md` says so), add or update its `Merge` item from the record, and add the
paragraph "Picked for a build by the user on `<date>`." after the field list.
Change nothing else and run `plans check`. This is the first
[merge exception](../../references/ci-completion.md#merge-exceptions): confirm
the whole diff fits, then merge with the repository's command once every required
check passes on its head, without asking. It never edits a slice already `in
progress`: its owner records a changed policy, from the user's words, date and
place, as [the merge policy](../../references/ci-completion.md#the-merge-policy)
says. Skip it when nothing needs marking. Launch nothing until it has merged and
the default branch is fetched again.

## 3. Find existing work

Before launching a slice, resolve recorded group membership to its shared owner
and branch, even before a PR exists. Look for: threads with old or new slice
titles (also known thread ids and branch or PR leads after a rename); open, closed
or merged pull requests whose leading `Slice: <ref>` lines include it or whose
branch is one of these; local or remote branches ending `<plan>-<id>` or holding
the plan and id, with or without a prefix; and worktrees on them (`git worktree
list`). Titles and branch names are leads, not identifiers: verify an owner from
its thread record, the exact reference and linked work. Hold the slice while a
possible owner is unresolved.

Never start a duplicate. A branch has
[one Git owner](../../references/ci-completion.md#one-git-owner):

| Found | Do |
| --- | --- |
| A live thread working on it | Read it and send what it lacks: this coordinator's title and id, its place in the order, who merges. Hold the message while it is asking the user something |
| A pull request with no live owner, or a branch whose known owner is not live | Launch one owner that resumes that branch and pull request. Its prompt names them and tells it to continue, not to start again |
| A merged pull request, with the slice still open in the plan | Do not relaunch. Where its [summary waits for Finish](../../references/ci-completion.md#the-summary-of-a-merged-slice), note it for Finish. Otherwise tell the user what differs |
| A branch with no pull request and no known owner | Hold the slice and ask the user whose it is |
| A worktree with uncommitted changes and no known owner | Leave it untouched and ask the user whose it is |

## 4. Plan the merge order

`build plan` gives the waves and the shared-path order. Add what it cannot see:
files both slices change that `AGENTS.md` lists as shared, and registries, test
lists, generated files and migrations. Where `AGENTS.md` allows shared slice
pull requests, read [shared slice pull requests](references/shared-slices.md)
before grouping.

1. **Foundations first:** code or data others build on merges first. A slice
   another picked slice depends on merges before it, and the dependent is not
   launched until then.
2. **Then the smallest or least shared**, so each rebase stays small.
3. **Hold back heavy overlap:** when two slices rewrite the same code rather
   than both add to it, start the later one, or that part, after the earlier
   merges.
4. **Slices that share nothing** run in parallel and merge when ready.
5. **An investigation merges when ready.** A slice whose cause is unknown, such
   as a flaky test, never holds others back, and another waits for it only if it
   fails on what that slice fixes.

Show the order with reasons and tell each slice its place: what it waits for,
what files it shares and what to reuse. The order governs merges and testing for
its slices: an `on green` slice still waits behind an earlier one that needs the
user's testing. Record its wait and bring it to the user when its turn comes. A
slice that shares nothing waits for none. The user may change the order.
[Rebase only when needed](../../references/ci-completion.md#rebase-only-when-needed):
the slice's owner rebases, never the coordinator, only for a host-reported
conflict or code it needs.

## 5. Launch each slice

Before the first launch, read [launching](references/launch.md): how each slice
runs, the prompt, who merges and the reservation.

Launch only after any status pull request for the slice has merged. **Recheck
immediately before every launch**: fetch the default branch and read the slice.
Launch only when its `Status` is still `authorized on <date>` or `in progress` and
it is in this run's pick or queue; it has no `Gates` item and no free-text
dependency; and every slice it depends on has merged, as the plan records or
[the summary of a merged slice](../../references/ci-completion.md#the-summary-of-a-merged-slice)
confirms. Otherwise do not launch: keep waiting when only a merge this run is
working on is missing, else hold the slice, tell the user what changed, and keep
the others moving. Then, with its prompt drafted,
[claim the slice](../../references/ci-completion.md#claim-a-slice) and dispatch
only on a claim (a resumed known branch needs none). Record the claimed commit
and list it under `inProgress` in the next record.

## 6. Monitor, check, and merge

Follow [monitor, check, and merge](references/monitor-slices.md) once a slice
runs. Publish waits for a registered project as
[observations](../../references/routing-fields.md#publish-dashboard-observations)
says.

### Recheck immediately before every merge

Run [the merge recheck](references/monitor-slices.md#recheck-immediately-before-every-merge)
on the current head before each merge command.

## 7. Finish, report, and settle

When every slice has merged or was dropped, follow
[finish, report, and settle](references/finish-build.md).
