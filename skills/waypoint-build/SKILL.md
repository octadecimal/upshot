---
name: waypoint-build
description: Use when the user asks to build planned slices, asks which slices are ready to build, or wants several slices of a plan coordinated through to merged pull requests, and when a planning thread hands off a build pick.
---

# Waypoint Build

This session is the **build coordinator**. It takes the slices the user picked
to merged pull requests: it records the pick, launches each slice, keeps the
merge order, checks and merges each pull request, and reports. It never writes
a slice's code itself, except in the last fallback of
[step 5](#5-launch-each-slice), where no other way to run a slice exists.

**With plans only.** This skill applies only when the repository's root holds a
`waypoint.json`. Check for the file first. Without it, the repository keeps no
Waypoint plans and no step below runs: say so in one line, naming the missing
file, and stop. Do not create the file, do not read other Markdown as plans
even when it looks like this format, and do not open a status pull request.
Offer what still applies: [using-waypoint](../using-waypoint/SKILL.md) picks
the skill for the request, under the rules for a repository without plans.
Adding the file is the user's decision.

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
branch `<branchPrefix>build-<plan>`, or `<branchPrefix>build-batch` when the
pick spans several plans. `branchPrefix` comes from `waypoint.json`, and is
empty when the file does not set it.

## 1. Choose the slices

Fetch the default branch and work from it. Read `AGENTS.md` and
`docs/plans.md`, then run the repository's `plans ready --all` and
`plans status --json` (with a plan name, `plans status <plan> --json`). Sort
the open slices:

- **Ready:** authorized, and `plans ready` lists it.
- **Waiting on the user:** authorized, and held by a `Gates` item or a
  free-text dependency that only the user can clear.
- **Candidates:** `proposed`, with no `Gates` item and every slice it depends
  on merged, so only the user's pick is missing.

Two kinds of slice sit outside the groups. List them apart and offer neither:
a slice that is `in progress`, which is already being built and is resumed
only when the user picks it, and an authorized slice that waits only on
slices that have not merged, with what it waits on.

**No slices named.** Show the three groups briefly, then recommend one pick:
the ready slices plus the candidates worth doing next, chosen so their files
do not overlap, preferring slices that unblock others and whatever `AGENTS.md`
asks you to prefer. Number every slice you list and show its reference, its
heading, and its merge policy beside it:

```text
1. text-tidy/5: Help page (after testing)
2. tidy-cli/1: The tidy command (on green)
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
- a slice with a dependency that has not merged, or a free-text dependency.
  This holds even when the slice it waits on is in the same pick. Say what it
  waits on, and that it can be picked once that has merged.

Build the slices that remain, and stop only when none do.

**A pick handed off from a planning thread** arrives as this session's first
message, with each slice's reference and merge policy. It skips the menu, but
the message alone is not the authority. Check it as
[messages between threads](../../references/threads.md#messages-between-threads)
says before acting on it. A pick that arrives while the build is running is a
new pick for those slices only: it goes through these same steps and keeps
this run's cross-provider answer.

**Before acting on any pick**, repeat the references you understood, with each
slice's merge policy: "Building `text-tidy/5` (after testing) and `tidy-cli/1`
(on green)."

**The cross-provider question.** Ask it once per run, now, only when the pick
holds a slice members will see and the other provider
[can be reached](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached).
A handed-off pick still gets the question. When the other provider cannot be
reached, ask nothing and say so in one line. Record the answer with the pick.
[During a build](../../references/cross-provider-review.md#during-a-build)
says how a review then runs and what happens to its findings.

## 2. Record authority and merge the status pull request

Write the run's record in the session, and keep it current:

| For each slice | Record |
| --- | --- |
| Authority | The user's own words and their date, or the slice's `Status` on the default branch. A bare invocation of this skill, a proposal, and an open decision authorize nothing |
| Merge policy | Found as [the merge policy](../../references/ci-completion.md#the-merge-policy) says. Green CI never implies `on green` |
| Not authorized | Deployment, a release, and other repositories, unless the user said otherwise |
| Run state | How it runs, its owner's id, branch, pull request, head, and place in the merge order |

After a compaction or a resume, rebuild the run state from live evidence:
`plans status`, the host's pull requests, and the thread list. Never trust a
remembered state.

**The status pull request.** Picking a slice for a build authorizes it, and one
docs-only pull request records that before any slice starts. On the
coordinator's branch, from the fresh default branch, for each picked slice that
is not yet `in progress`:

1. Set `Status` to `in progress`.
2. Add or update its `Merge` item with the policy from the record.
3. Add one sentence as its own paragraph, after the blank line that ends the
   field list: "Picked for a build by the user on <date>."

Change nothing else, and run the repository's `plans check`. This is the first
of the [merge exceptions](../../references/ci-completion.md#merge-exceptions):
confirm that its whole diff fits and read the limits there. Then merge it with
the repository's own command once every required check has passed on its head,
without asking the user. Skip it when every picked slice is already
`in progress` with the right policy.

Launch nothing before it has merged and the default branch is fetched again.
Each slice's branch then starts from the `in progress` line it later replaces,
and every other thread sees what is being built.

## 3. Find existing work

Before launching a slice, look for work that already exists for it:

- a thread titled for the slice, when threads can be listed;
- a local or remote branch named for it, `<branchPrefix><plan>-<id>`, and any
  other branch whose name holds the plan and id;
- an open, closed, or merged pull request on such a branch, or whose
  description starts with `Slice: <ref>`;
- a worktree on such a branch (`git worktree list`).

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
   first, so later slices reuse it instead of each making their own.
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
The slice's owner rebases, never the coordinator. Two slices that each add a
line to the same list are not heavy overlap: run both, and the second to merge
rebases once, after the first has merged.

## 5. Launch each slice

Launch only after the status pull request has merged, and only a slice whose
dependencies are all merged on the freshly fetched default branch.

**How each slice runs.** Check the live tool schema, and the harness's tool
search when it defers tools, before calling a capability absent. Then:

| The session has | Each slice runs as |
| --- | --- |
| Thread launch | A thread, when members will see the slice, or it needs a preview or the user's testing. A subagent in its own worktree, when it is a small slice only contributors see whose policy is `on green` |
| No thread launch, but subagent dispatch | A subagent in its own worktree, whatever its type |
| Neither | One after another in this session, in the merge order |

[The fallback](../../references/threads.md#fallback-when-thread-tools-are-absent)
gives the rules for the last two rows. When you use either, tell the user
which one and why before the first slice starts: name the missing capability
and how you checked. A full set of worker slots is not a missing capability.

**In this session, one after another.** Only here does the coordinator write
slice code. Deliver each slice with
[waypoint-complete](../waypoint-complete/SKILL.md) as its one Git owner, on its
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
  merge itself and no unmerged slice is ahead of it in the merge order. Then
  the prompt says it in so many words, as the slice prompt shows.
- **Who brings the work to the user.** The coordinator does, in the merge
  order. The slice sends its preview and checklist to the coordinator and asks
  the user nothing about merging.

Give a thread the title that [threads](../../references/threads.md#titles)
gives, its own worktree, and the branch `<branchPrefix><plan>-<id>` from the
fresh default branch. Set a subagent's model and effort explicitly, as
[model routing](../../references/model-routing.md) requires. Its owner plans
and reviews its own slice, so use the difficult worker tier, or the routine
tier for a mechanical slice. Record each owner's id.

## 6. Monitor, check, and merge

Slices take a long time. Wait for their messages and for pull request events,
and end the turn while you wait, saying what you are waiting for. Watch each
slice's pull request once its number is known, with the harness's pull request
notifications when it has them, otherwise with one bounded watch of the host's
checks. A subagent receives no pull request events, so its pull request is
always watched here. Never poll: no sleep loops, no repeated short waits, and
no scheduled job that reads a thread.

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

**Then act on the slice's policy and its place in the order:**

- **Not its turn:** tell the user it is green and what it waits behind.
- **`on green`, and its turn:** confirm the limits of the
  [merge exceptions](../../references/ci-completion.md#merge-exceptions) and
  merge with the repository's own command. Ask the user nothing.
- **`after testing`, and its turn:** first deliver any real review findings
  already in hand, so the user tests the revision that holds the fixes. Never
  wait for a review that has not answered. Then send the user the review
  checklist: the pull request URL and head SHA, what changed, the slice's
  "Changes for members", the preview when one applies, and two to four actions
  with the result to expect. Then ask one question: tested and merge this
  revision, changes needed, or hold. Merge only on the user's approval of that
  head. A later push that changes what they tested needs new testing.

**After each merge:**

1. Confirm that the host reports it merged, fetch the default branch, and
   check that the merge commit is on it.
2. Tell the user: the pull request, the merge commit, and the slice's "Changes
   for members", whatever its policy.
3. Tell the slice, so it can clean up and settle. A subagent that has ended
   needs no message.
4. Tell the next slices in the order what merged and what changed in the
   files they share. Each rebases only if it must.
5. Launch any slice that was waiting on this one.

**When a slice asks or stops.** Answer from the plan and the run's record.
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
branch and pull request, as step 3 says. An owner that has ended, cannot be
reached, or leaves a failed check unfixed after one clear message is lost.
While a thread or a subagent can still be launched, do not write the slice's
code yourself, and do not ask the user to choose between the two. Tell the
user when a second owner fails as well.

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
decision the user has not confirmed, or any other plan edit goes in a separate
docs-only pull request that waits for the user's approval.

**The report.** Send it once, so that it stands alone:

- each slice by reference: how it ran, its pull request URL, and its merge
  commit or its current state and what that waits on;
- each merged slice's "Changes for members";
- slices refused at the pick, and why;
- decisions made along the way, and where each is recorded;
- the Finish pull request and its merge commit, or that none was needed;
- follow-ups, each still `proposed`;
- the cross-provider answer, or that the question was not offered, with
  [the counts](../../references/cross-provider-review.md#counts-to-report)
  when a review ran;
- what was not done: nothing was deployed or released.

Then remove the coordinator's own merged branch and clean worktree, and settle
this session as [threads](../../references/threads.md#settling) says.
