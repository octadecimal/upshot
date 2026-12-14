---
name: upshot-build
description: Use when the user asks to build planned slices, asks which slices are ready to build, or wants several slices of a plan coordinated through to merged pull requests, and when a planning thread hands off a build pick.
---

# Upshot Build

This session is the **build coordinator**. It takes the slices the user picked
to merged pull requests: it records the pick, launches each slice, keeps the
merge order, checks and merges each pull request, and reports. It never writes
a slice's code itself, except in the last fallback of
[step 5](#5-launch-each-slice), where no other way to run a slice exists.

**With plans only.** This skill applies only when the repository has
`docs/plans.md`, the
[planning index](../../references/plan-format.md#when-the-plan-workflow-applies).
Check for the file first. Without it, no step below runs: say in one line
that the repository keeps no plans and that
[upshot-plan](../upshot-plan/SKILL.md) can start them, and stop. Do not
create the file, do not read other Markdown as plans even when it looks like
this format, and do not open a status pull request.

The file's presence is the only condition, so before step 1 confirm that it
is an index. When it links no plan as `plans/<plan>.md`, when the tools find
no plans, or when the repository's `plans check` reports a problem in the
index itself, nothing here can be built yet. Say in one line what you found,
show the user the file or the problem, ask whether it is the planning index,
as [the plan format](../../references/plan-format.md#when-the-plan-workflow-applies)
describes, and stop. Build nothing from a file the tools do not read as a
plan.

These references hold the rules. Link to them in prompts and messages, and read
each where a step names it:

- [The plan format](../../references/plan-format.md): slices, references,
  states, fields, the summary, and "Promote".
- [Slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans):
  what each slice does, who owns its branch, and who merges.
- [Threads](../../references/threads.md): titles, prompts, messages, the
  one-voice rule, settling, and the fallback.
- [Cross-provider review](../../references/cross-provider-review.md) and
  [model routing](../../references/model-routing.md).

**The repository's own rules come from its `AGENTS.md`**, read at run time:
the `plans` commands, which checks are fast, the tests a slice needs, the merge
command, branch protection, shared files that often conflict, and any opt-out.
Quote them into prompts. When it names no `plans` command, find the one the
repository's scripts or CI use, or ask. Read the default branch from the
remote. Never carry a command, a branch name, or a project rule over from
another repository.

**Ask the user through the harness's question tool** when the live tool schema
has one, and in plain text otherwise. Every question is one multi-choice
question with the recommended choice first and what each choice leads to.
Reports, checklists, and menus are not questions: send them as text first, then
ask.

Title this session as [threads](../../references/threads.md#titles) says. Its
own pull requests, the status pull request and the Finish pull request, use the
coordinator's branch, as
[branch names](../../references/plan-format.md#branch-names) says: the branch
this session's worktree is on when its launcher or the host made one for it,
otherwise `build-<plan>`, or `build-batch` when the pick spans several plans.
No name it creates or passes carries a prefix.

## 1. Choose the slices

Fetch the default branch and work from it. Read `AGENTS.md` and
`docs/plans.md`, then run the repository's `plans ready --all` and
`plans status --json` (with a plan name, `plans status <plan> --json`). Sort
the open slices:

- **Ready:** authorized, and `plans ready` lists it with no gate and nothing
  it waits on. Without `--all`, that command lists only these.
- **Candidates:** `proposed`, with no `Gates` item and no free-text
  dependency, and every slice it depends on merged, so only the user's pick is
  missing.
- **Ready after another slice:** authorized or `proposed`, with no `Gates`
  item and no free-text dependency, and each unmerged slice it depends on is
  itself offered in this menu. Show what it follows, such as "after
  `search/2`". It can be picked only together with those slices.
- **Not offered:** every other open slice, authorized or `proposed`, each with
  its reason: its `Gates` item, its free-text dependency, or the slice it
  waits on that is not offered. A slice that is `in progress` goes here too.
  It is already being built, and is resumed only when the user names it.

A gate or a free-text dependency waits on the user. Say so beside it, and
never offer to clear it.

**No slices named.** Show the groups briefly, then recommend one pick:
the ready slices plus the candidates worth doing next, chosen so their files
do not overlap, preferring slices that unblock others and whatever `AGENTS.md`
asks you to prefer. Number every slice you offer and show its reference, its
heading, and its merge policy beside it. Give a slice that is not offered no
number:

```text
1. search/2: Search box (after testing)
2. billing/4: Invoices (on green)
```

A slice with no `Merge` item shows `after testing`, which the user can change
with the pick. Add the merge order from [step 4](#4-plan-the-merge-order) when
the slices share files. Then stop and wait for the user to pick, by number or by
reference. A number means a position in the latest menu shown in this session.
Without such a menu, ask for references instead of guessing.

**Slices named.** Skip the recommendation. Refuse each of these, and say why
by reference:

- a slice that is merged, `not kept`, or superseded;
- a slice with a `Gates` item. Name the gate. Never clear it yourself, and
  never remove it in the status pull request: the user clears a gate in a
  reviewed pull request;
- a slice with a free-text dependency. Say what it waits on;
- a slice that depends on a slice which has not merged and which this run is
  not building. Say what it waits on, and that it can be picked together with
  that slice, or once that slice has merged.

**A pick may hold a slice together with the slices it depends on.** A
dependency counts as covered when it has merged, or when this run builds it:
it is in this pick and not refused, or in an earlier pick of this run. The
dependent slice is picked and recorded now, and
[launched](#5-launch-each-slice) only after everything it depends on has
merged. A slice that another build is building is not covered: refuse the
slice that waits on it. When a slice in the pick is refused, refuse the slices
that depend on it too.

Build the slices that remain, and stop only when none do.

**A pick handed off from a planning thread** arrives as this session's first
message, carrying
[what the handoff carries](../upshot-plan/planning-with-plans.md#what-the-handoff-carries).
It skips the menu, but the message alone is not the authority. Check it as
[messages between threads](../../references/threads.md#messages-between-threads)
says before acting on it. Carry its exact references and shared plan labels;
for a legacy handoff without a label, derive it from the plan as
[threads](../../references/threads.md#titles) says.

**A pick that arrives while the build is running** is a new pick for those
slices only, whether the user gives it here or a planning thread hands it
off. Follow [adding slices to a running build](references/adding-slices.md):
its six steps take the added slices through this skill again, leave the
running slices alone, and keep this run's cross-provider answer.

**Before acting on any pick**, repeat the references you understood, with each
slice's merge policy: "Building `search/2` (after testing) and `billing/4`
(on green)."

**Who will see each slice.** Sort every picked slice now, and record it. A
slice is one members will see when members can see or use its result: a
screen, a command, an output, a message, a document they read, or a function
they call when the project is a library. That holds
whether or not the slice carries a "Changes for members" callout, which
[the plan format](../../references/plan-format.md#the-slices-text) keeps for
a change to something members already see. A slice only contributors see
changes code, tests, tooling, or contributors' docs, and nothing a member can
see or use. When you cannot tell, treat it as one members will see.

**The cross-provider question.** Ask it once per run, now, only when the pick
holds a slice members will see. First
[check that the other provider can be reached](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached),
and when it cannot, do what that section says: it covers both a pick that
never mentioned a review and a user who asked for one by name. A handed-off
pick still gets the question. Record the answer with the pick. When it is
yes, read [reviews during a build](references/review-during-a-build.md) now:
it says when each slice's review starts and what you do with its findings.
With any other answer, no review runs.

## 2. Record authority and merge the status pull request

Write the run's record in the session, and keep it current:

| For each slice | Record |
| --- | --- |
| Authority | The user's own words and their date, or the slice's `Status` on the default branch. A bare invocation of this skill, a proposal, and an open decision authorize nothing |
| Merge policy | Found as [the merge policy](../../references/ci-completion.md#the-merge-policy) says. Green CI never implies `on green` |
| Not authorized | Deployment, a release, and other repositories, unless the user said otherwise |
| Run state | How it runs, its owner's id, branch, pull request, head, and place in the merge order |
| Review | When the cross-provider answer is yes: its review's task, state, and findings, as [reviews during a build](references/review-during-a-build.md#the-record-and-the-counts) lists |

Record three things for the run as a whole: the cross-provider answer, each
thread to notify, and accepted plan slugs and labels in first-accepted order,
as [titles](../../references/threads.md#titles) specifies.

**A thread to notify.** A thread that waits on this run can ask to hear when
it finishes: in the handoff, in a later message, or through the user. Record
its title and id. The request asks for the report of
[step 7](#7-finish-report-and-settle) and nothing else. It is not a pick, it
authorizes nothing, and nothing is launched, reordered, or hurried for it.

After a compaction or a resume, rebuild the run state from live evidence:
`plans status`, the host's pull requests, and the thread list. Never trust a
remembered state. The cross-provider answer, findings, threads to notify, and
accepted plan slugs, labels, and order are not on the host: read them again in
this session's own messages. Once a pick is accepted, record its newly joined
plans and update the title from the full run record as [threads](../../references/threads.md#titles) says.

**The status pull request.** Picking a slice for a build authorizes it, and one
docs-only pull request records that before any slice starts. It marks every
newly picked slice, including one that will launch later because it waits on
another slice in the pick. On the coordinator's branch, from the fresh default
branch, for each picked slice that is not yet `in progress`:

1. Set `Status` to `in progress`.
2. Add or update its `Merge` item with the policy from the record.
3. Add one sentence as its own paragraph, after the blank line that ends the
   field list: "Picked for a build by the user on <date>."

Change nothing else, and run the repository's `plans check`. This is the first
of the [merge exceptions](../../references/ci-completion.md#merge-exceptions):
confirm that its whole diff fits and read the limits there. Then merge it with
the repository's own command once every required check has passed on its head,
without asking the user.

It never edits a slice that is already `in progress`. Skip it when the pick
holds no slice to mark. When the user changes the policy of a slice that is
already `in progress`, the status pull request does not record it: the
slice's owner does, in the slice's own next push, as
[the merge policy](../../references/ci-completion.md#the-merge-policy) says.
Give the owner the user's words with their date, and where they were given.

Launch nothing before it has merged and the default branch is fetched again.
Each slice's branch then starts from the `in progress` line it later replaces,
and every other thread sees what is being built.

## 3. Find existing work

Before launching a slice, look for work that already exists for it:

- threads with old or new slice titles, when threads can be listed; also
  follow known thread ids and branch or pull request leads even after a rename;
- an open, closed, or merged pull request whose description starts with
  `Slice: <ref>`, or whose branch is one of those below;
- a local or remote branch whose name ends with `<plan>-<id>` or holds the
  plan and id, with or without a prefix before them;
- a worktree on such a branch (`git worktree list`).

Titles and branch names are leads, not identifiers. Verify a possible owner
from its thread record, the exact slice reference, and linked work where
available. A known id still names the same thread after a rename. If a possible
owner remains unresolved, hold that slice instead of launching another. A
branch can carry a prefix or another shape; the pull request's first line
identifies its slice.

Never start a duplicate. A branch has
[one Git owner](../../references/ci-completion.md#one-git-owner), so decide
who that is:

| Found | Do |
| --- | --- |
| A live thread working on it | Read it and send what it lacks: this coordinator's title and id, its place in the order, and who merges. Hold the message while it is asking the user something |
| A branch or pull request with no live owner | Launch one owner that resumes that branch and pull request. Its prompt names them and tells it to continue, not to start again |
| A merged pull request, with the slice still `in progress` | Do not relaunch. Compare the plan with that pull request and tell the user what differs |
| A worktree with uncommitted changes and no known owner | Leave it untouched and ask the user whose it is |

## 4. Plan the merge order

Start slices that share nothing in parallel. For each pair of slices in the
run, name the files both will change: the ones `AGENTS.md` lists as shared, and
registries, test lists, generated files, and migrations. When slices share
files, set a merge order and keep it:

1. **Foundations first.** A slice whose code or data others build on merges
   first, so later slices reuse it instead of each making their own. A slice
   that another picked slice depends on always merges before it, and the
   dependent slice is not launched until then.
2. **Then the smallest or least shared**, so each rebase stays small.
3. **Hold back heavy overlap.** When two slices would rewrite the same code,
   rather than both add to it, start the later one, or that part of it, only
   after the earlier one merges.
4. **Slices that share nothing** merge whenever they are ready.
5. **An investigation merges when it is ready.** A slice whose cause is still
   unknown, such as a flaky-test fix, never holds the others back, even when
   the plan puts it first. Another slice waits for it only if it fails on what
   that slice fixes.

Show the order with its reasons, and tell each slice its place: which slices
it waits for, which files it shares, and what it must reuse. The order governs
merges and the user's testing, for the slices in it. There, a slice whose
policy is `on green` still waits behind an earlier slice that needs the user's
testing, and when a later slice is green first, say that it is waiting; do not
ask for testing early. A slice that shares nothing with the others is in no
order and waits for none of them. The user may change the order.

[Rebase only when needed](../../references/ci-completion.md#rebase-only-when-needed).
The slice's owner rebases, never the coordinator, and only for a conflict the
host reports or for code the slice needs from one that merged ahead of it. Two
slices that each add a line to the same list are not heavy overlap: run both.
After the first merges, the second rebases only if the host then reports a
conflict.

## 5. Launch each slice

Launch only after the status pull request has merged.

**Recheck immediately before every launch.** Time passes between the pick and
a launch, and much more for a slice that waited on another slice or was held
back for overlap. Fetch the default branch, then read the slice there. Launch
it only when all of these hold:

- its `Status` is still `in progress`;
- it has no `Gates` item and no free-text dependency;
- every slice it depends on has merged.

When one does not hold, do not launch. Keep waiting when the only thing
missing is a merge that this run is still working on. Otherwise hold the
slice, tell the user what changed since the pick, and keep the other slices
moving.

**How each slice runs.** Check the live tool schema, and the harness's tool
search when it defers tools, before calling a capability absent. Then:

| The session has | Each slice runs as |
| --- | --- |
| Thread launch | A thread, when [members will see the slice](#1-choose-the-slices), or it needs a preview or the user's testing. A subagent in its own worktree, when it is a small slice only contributors see whose policy is `on green` |
| No thread launch, but subagent dispatch | A subagent in its own worktree, whatever its type |
| Neither | One after another in this session, in the merge order |

[The fallback](../../references/threads.md#fallback-when-thread-tools-are-absent)
gives the rules for the last two rows. When you use either, tell the user
which one and why before the first slice starts: name the missing capability
and how you checked. A full set of worker slots is not a missing capability.

**In this session, one after another.** Only here does the coordinator write
slice code. Deliver each slice with
[upshot-deliver](../upshot-deliver/SKILL.md) as its one Git owner, on its
own branch with its own pull request, and route edits to workers as
[model routing](../../references/model-routing.md) requires when any worker
exists. Finish a slice, or park it at a green, ready pull request that waits
for the user, before starting the next.

**The prompt.** A thread and a subagent get the same prompt, and it stands
alone. Build it from the plan and `AGENTS.md` with
[the slice prompt](references/slice-prompt.md), which lists what it carries.
Two parts are never left out:

- **Who merges.** By default the coordinator merges, and the prompt says so:
  the slice stops at a green, ready pull request and reports. Hand the merge
  to a slice only when the user asked, in their own words, for that slice to
  merge itself, no unmerged slice is ahead of it in the merge order, and it
  runs as a thread that can read this one. Then the prompt says it in so many
  words, as the slice prompt shows.
- **Who brings the work to the user.** The coordinator does, in the merge
  order. The slice sends its preview and checklist to the coordinator and asks
  the user nothing about merging.

Give a thread the title that [threads](../../references/threads.md#titles)
gives, its own worktree from the fresh default branch, and the branch
`<plan>-<id>`, passed to the host exactly, with no prefix, as
[launching a thread](../../references/threads.md#launching-a-thread) says. A
subagent, and this session in the last fallback, creates that branch itself. Set a subagent's model and effort explicitly, as
[model routing](../../references/model-routing.md) requires. Its owner plans
and reviews its own slice, so use the difficult worker tier, or the routine
tier for a mechanical slice. Record each owner's id and branch.

## 6. Monitor, check, and merge

Slices take a long time. Wait for their messages and for pull request events,
and end the turn while you wait, saying what you are waiting for. Watch each
slice's pull request once its number is known, with the harness's pull request
notifications when it has them, otherwise with one bounded watch of the host's
checks. A subagent receives no pull request events, so its pull request is
always watched here. Never poll: no sleep loops, no repeated short waits, and
no scheduled job that reads a thread.

**When a slice's draft pull request opens** and the run's cross-provider
answer is yes, start that slice's review, as
[reviews during a build](references/review-during-a-build.md#starting-a-review)
says. Then carry on. Nothing in this step waits for a review that has not
answered.

**A report is evidence to check.** When a slice says its pull request is ready
and green, look yourself:

1. The pull request is ready, not a draft, and its head is the SHA reported.
2. Every required check has passed on that head.
3. Its description starts with `Slice: <ref>` and has a "Promote" heading.
4. The diff delivers the slice's outcome and stays inside its scope. In the
   plan it changes only the slice's own section: the summary, `Rules:`, and
   `merged in #N` with this pull request's number.

Send anything that fails back to the slice as one message. A CI failure on a
draft belongs to its slice.

**Review findings in hand come first.** When a review has reported on this
slice, weigh its findings before you go on, and send the real ones to the
slice in that same message, as
[when a report arrives](references/review-during-a-build.md#when-a-report-arrives)
says. A real finding the slice has not fixed is a fix it owes: wait for its
next report, and merge no head that lacks the fix.

**Then act on the slice's policy and its place in the order.** Find the policy
again each time, as
[the merge policy](../../references/ci-completion.md#the-merge-policy) says:

- **Not its turn:** tell the user it is green and what it waits behind. When
  its turn comes, start again from the check above. What you saw before the
  wait no longer counts.
- **`on green`, and its turn:** confirm the limits of the
  [merge exceptions](../../references/ci-completion.md#merge-exceptions),
  [recheck](#recheck-immediately-before-every-merge), and merge with the
  repository's own command. Ask the user nothing.
- **`after testing`, and its turn:** the user tests the revision that holds
  the fixes for every real review finding in hand, so those come first, as
  above. Never wait for a review that has not answered. Then send the user
  the review checklist: the pull request URL and full head SHA, what changed, the slice's
  "Changes for members", the preview when one applies, and two to four actions
  with the result to expect. Then ask one question that names the slice and
  that head: tested and merge this revision, changes needed, or hold. Only
  "tested and merge" is approval, and only of the head the question named.
  On "changes needed", send them to the slice and wait for its new report. On
  "hold", merge nothing and ask nothing more until the user returns to it.
  After approval, [recheck](#recheck-immediately-before-every-merge) and
  merge.

When the base branch merges through a queue, the merge command only queues
the pull request: read it and act on it as
[merging through a merge queue](../../references/ci-completion.md#merging-through-a-merge-queue)
says.

### Recheck immediately before every merge

A check made when the slice reported is old by the time it merges: the slice
may have waited for its turn, for the user, or for another merge. Immediately
before the merge command, every time:

1. Fetch the default branch and read the pull request again.
2. Compare its head with the SHA you checked. When it differs, read what
   changed since and run the four checks above on the new head.
3. Confirm that every required check has passed on that head. When a check
   has several runs on the head, or a required job was skipped, judge it by
   [which run counts](../../references/ci-completion.md#which-run-counts)
   and [skipped required checks](../../references/ci-completion.md#skipped-required-checks).
4. Find the merge policy again. A policy that became `after testing` while
   the slice waited stops an `on green` merge.
5. For `after testing`, confirm that the user's approval names this head. A
   head they did not test needs a new checklist and a new question, unless
   the push changed nothing they tested.

Merge only when all five hold. Otherwise go back to the step that failed.

### When the slice owns the merge

When the launch prompt handed the merge to the slice, do not run the merge
command yourself. The rest stays with you:

- **`on green`:** the slice merges once its required checks pass on its
  current head. Wait for its merge report.
- **`after testing`:** you still bring the slice to the user, in its turn,
  with the checklist and the one question. Send the answer to the slice in a
  form it can check, as
  [messages between threads](../../references/threads.md#messages-between-threads)
  says: the user's words, quoted, with their date, the full head SHA they
  approved, and this thread's title and id as the place to read them. The
  message carries the approval and does not make it. The slice reads the
  answer here, then merges that head and no other.

Then wait for the merge report, and treat it as a claim: do everything under
"After each merge" below. Until the report arrives, the slice is unmerged for
the merge order and for any slice that waits on it. When the base branch
merges through a queue, a report that the slice is queued is not a merge
report, as [queued is not merged](../../references/ci-completion.md#queued-is-not-merged)
says.

### After each merge

1. Confirm that the host reports it merged, fetch the default branch, and
   check that the merge commit is on it. When the base branch merges through
   a queue, follow [queued is not merged](../../references/ci-completion.md#queued-is-not-merged),
   and [when the queue removes a pull request](../../references/ci-completion.md#when-the-queue-removes-a-pull-request)
   if it leaves the queue unmerged.
2. Tell the user: the pull request, the merge commit, and the slice's "Changes
   for members", whatever its policy. For a slice members will see that has
   no such callout, say in one line what members can now see or use.
3. Tell the slice, so it can clean up and settle. A subagent that has ended
   needs no message.
4. Tell the next slices in the order what merged and what changed in the
   files they share. Each rebases only if it must.
5. For each slice that was waiting on this one, run the
   [recheck before a launch](#5-launch-each-slice), and launch it when
   everything it depends on has now merged.

### When a slice asks, stops, or is lost

Answer from the plan and the run's record.
Take to the user only what the record does not settle: a product decision, a
security or privacy tradeoff, missing authority, or a failure outside the
slice on a pull request marked ready. Put it as one multi-choice question,
with the slice, the plan text that is silent or in conflict, and your
recommendation. Do not decide it yourself, and do not write the slice's code
to get past it. Keep the other slices moving. Send the answer to the slice
with the user's words and their date, and have it list the decision under
"Promote".

Follow [one voice](../../references/threads.md#one-voice) for every message
into a slice. When the user changes a policy or drops a slice, update the
record, tell the slice, and note a dropped slice for the Finish pull request.

**When a slice's owner is lost,** launch one new owner that resumes the same
branch and pull request, as step 3 says. Replace an owner only on evidence
that it has stopped or given up the branch:

- its run has ended: the subagent returned its final report, or the thread
  list shows the thread ended or gone;
- it said that it has stopped or hands the branch back;
- the user said it is gone, or told you to replace it.

Silence, a slow slice, and a failed check left unfixed are not evidence. Such
an owner may still be working and may still push, and a second owner on its
branch would break [one Git owner](../../references/ci-completion.md#one-git-owner).
Send it one clear message that names the failure and the head it is on, and
wait. When nothing follows, tell the user what is failing and since when, and
ask whether to keep waiting or to have that owner stopped so that a new one
can take the branch. Do not launch a new owner before the user answers.

While a thread or a subagent can still be launched, do not write the slice's
code yourself, and do not ask the user to choose between those two. Tell the
user when a second owner is lost as well.

## 7. Finish, report, and settle

The run is finished when every slice has merged or was dropped. A slice that
waits for the user's testing keeps the run open.

**The Finish pull request.** Open one, on the coordinator's branch from the
fresh default branch, only when it has something to change. It may hold these
three things:

- Rules listed under "Promote" in the merged slice pull requests, moved into
  the plan's Decisions section with their source, or into the repository's own
  docs when they apply beyond the plan.
- The plan's own status, when the plan as a whole changed state.
- Each slice this run picked that is still `in progress` and was not built,
  set back to its earlier state with a sentence on why. Leave alone a slice
  that another build marked.

Run `plans check`. When its whole diff is those three things, it is the third
of the [merge exceptions](../../references/ci-completion.md#merge-exceptions):
merge it once its required checks pass, without asking. A follow-up slice, a
decision the user has not confirmed, or any other plan edit never goes in it.

**The follow-ups pull request.** Follow-ups are work the run found and did
not build: a real review finding on a slice that had already merged, or a gap
a slice reported. Each becomes a `proposed` slice, in one separate docs-only
pull request that waits for the user's approval:

1. Fetch the default branch, and list the open pull requests that change the
   same plan, as planning does for
   [work in flight](../upshot-plan/planning-with-plans.md#2-before-writing-work-in-flight).
   Edit no section that one of them edits.
2. On a branch named `plan-<plan>-follow-ups`, add each
   follow-up to the plan of the slice it came from, with the next unused id,
   in [the plan format](../../references/plan-format.md). Its `Status` is
   `proposed`, and it gets a `Merge` item only when the user gave one. Its
   text says what goes wrong, cites the pull request it was found in, and for
   a review finding quotes the finding's source.
3. Run `plans check`, open the pull request, and get its checks passing.
4. Name it in the report, with its URL and full head SHA. Then ask the user
   one question that names that head: merge this revision, change it, or
   close it.
5. Merge it only on their answer, and only the head the question named. Read
   the head again immediately before the merge. Any later push, such as a
   late review finding that adds another slice, needs a new question that
   names the new head: an answer about an earlier head approves nothing.

Nothing in it is authorized, and this run builds none of it.

**The report.** Send it once, so that it stands alone:

- each slice by reference: how it ran, its pull request URL, and its merge
  commit or its current state and what that waits on;
- each merged slice's "Changes for members";
- slices refused at the pick, and why;
- decisions made along the way, and where each is recorded;
- the Finish pull request and its merge commit, or that none was needed;
- follow-ups, each still `proposed`, and the pull request that holds them;
- the cross-provider answer, or that the question was not offered. When the
  answer was yes, give
  [the counts](../../references/cross-provider-review.md#counts-to-report),
  each number even when it is zero, the id of the model that reviewed, and
  each review that is late or did not run, with the reason;
- each thread notified, or the one whose notification is held;
- what was not done: nothing was deployed or released.

**Notify the threads that wait.** Send each recorded thread the same report,
once, as
[completion notifications](../../references/threads.md#completion-notifications)
says: every slice by reference, with its pull request URL and its merge
commit, or its current state. Send it only after you have confirmed each
merge on the freshly fetched default branch, so that every claim in it is one
you checked. The receiver checks them again. The message reports: it
authorizes nothing, and it tells the receiver to do nothing.

- Read the thread first. While it is asking the user something, hold the
  message, as [one voice](../../references/threads.md#one-voice) says. Name
  the held notification in the report to the user, and send it once they say
  that thread has its answer.
- Send it once. Do not read that thread afterwards to see what it did, and
  set up nothing that checks on it.
- Without a way to send to a thread, the report to the user names the thread
  that was waiting, as
  [the fallback](../../references/threads.md#fallback-when-thread-tools-are-absent)
  says.

**Settle.** Remove the coordinator's own merged branch and clean worktree,
and settle this session as [threads](../../references/threads.md#settling)
says. Do not settle while a notification is held, while the follow-ups pull
request waits for the user's answer, or while a review this run started is
still running:
[a review that does not answer](references/review-during-a-build.md#a-review-that-does-not-answer)
says what to do then.
