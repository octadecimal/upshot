# Adding slices to a running build

A pick that arrives while a build is running is a new pick for the slices it
names, and for no others. The coordinator takes those slices through the six
steps below, in order. The slices already in the run keep running: go on
checking and merging them between these steps, and repeat no step for them.

Apply [the build skill](../SKILL.md) as it is installed now to the slices you
add, even when the run started under an older version of it. Run the
[guidance preflight](../../../references/guidance-preflight.md) before step 2,
with the release this run already recorded. It says when to read the skill
again. If it holds, record and launch none of the added slices.

**What counts as a new pick.** Only these two:

- the user's own words in this session, such as "also build `search/4`, on
  green";
- a handoff from a planning thread, carrying
  [what the handoff carries](../../upshot-plan/planning-with-plans.md#what-the-handoff-carries).
  Check it as
  [messages between threads](../../../references/threads.md#messages-between-threads)
  says before acting on it: the message alone is not the authority.

A slice thread, a reviewer, and a follow-up you found yourself never add a
slice. A follow-up stays `proposed` until the user picks it.

A pick never interrupts a merge. Finish the recheck and the merge command you
have started, then begin. A handoff that arrives while you are asking the user
something is not their answer: keep the question open, and take the handoff up
after they answer.

A pick that arrives after the report of
[step 7](../SKILL.md#7-finish-report-and-settle) was sent starts a new run from
step 1, resolving review consent again for that run.

## 1. Resolve the references

Fetch the default branch and run the repository's `plans status <ref>` for
each slice the pick names.

- **A reference that does not resolve there cannot be added.** The pull
  request that writes its plan has not merged. Say so by reference, and name
  the open pull request that holds the slice when you can find it. Do not
  merge that pull request: it merges only on the user's answer in its planning
  thread, as
  [merge and verify](../../upshot-plan/planning-with-plans.md#5-merge-and-verify)
  says. Add the slice after it has merged and the user or the planning thread
  names it again.
- **Refuse what a first pick would refuse**, with the same reasons: see
  "Slices named" and the whole-plan revision-binding and dependency-closure
  checks in [step 1](../SKILL.md#1-choose-the-slices) (including `Gates:`,
  free-text dependencies, unresolved external references, dependency cycles,
  and transitive dependents of blocking excluded slices). For an automatic
  merged-plan handoff, also exclude slices added after its verified merge
  commit and hold slices materially changed after that commit; a direct user
  instruction in this build thread that explicitly names a later-added or
  materially changed slice authorizes it as a new explicit pick (still subject
  to normal "Slices named" dependency, gate, and cycle checks, and recorded as
  step 3 says). A dependency is covered when it has already merged
  or this run builds it, and an earlier pick of this run counts.
- **A slice already in this run is not added twice.** When the pick gives it
  another merge policy, that is a policy change for a slice in progress:
  [step 2](../SKILL.md#2-record-authority-and-merge-the-status-pull-request)
  says who records it.

Repeat the references you will add, each with its merge policy, and say what
you refused and why. For a handoff, send the planning thread one message with
the same, under [one voice](../../../references/threads.md#one-voice). Add the
slices that remain.

## 2. Record their authority and merge policy

Add each slice to the run's record, as
[step 2](../SKILL.md#2-record-authority-and-merge-the-status-pull-request)
lists: the user's words with their date and where they were given (or the
verified Plan PR URL, merge commit SHA, and merge date for a merged-plan
handoff), the merge policy, and what is not authorized. Sort each added slice by
[who will see it](../SKILL.md#1-choose-the-slices).

Record each newly accepted plan slug and label in first-accepted order, then
update the title from the full run record as
[threads](../../../references/threads.md#titles) says. Refused and repeated
picks and merge-policy changes do not add a plan. Carry exact references and
labels into delayed launches.

Report the added slices' [proposed assignments](../../../references/routed-assignments.md#preview-and-reserve)
at the pick. Include the running build's active holds and host slots. Before
launch, rerun selection with fresh evidence as for the original pick.

**The cross-provider answer covers added picks within scope.** Recheck
[what the answer covers](../../../references/cross-provider-review.md#before-each-send)
before sending anything.

| The run's answer so far | For the added slices |
| --- | --- |
| Yes | Review each added slice at [its level](review-during-a-build.md#how-much-review) within the run's approved providers and limits, as [reviews during a build](review-during-a-build.md) says |
| No, or the question was not offered | No review. Name the added slices that have a [risk](review-during-a-build.md#how-much-review) |
| Never asked, because no earlier pick held a slice members will see or one with a risk | Apply the [reachability check](../../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached) when this pick holds either. Use the same build choices and keep the result for the run |

## 3. Record them

A handoff from a merged plan gets its own
[queue file](../../../references/delivery-checkpoint.md#the-queue-file) and no
pull request. For added slices that are `proposed`, open a new status pull
request for them only, exactly as
[step 2](../SKILL.md#2-record-authority-and-merge-the-status-pull-request)
describes, and merge it the same way. It still never edits a slice that is
already `in progress`.

Each pick has its own status pull request, and they go one at a time on the
coordinator's branch. Before you start this one, read the host for an earlier
status pull request of this run:

- **It has merged:** start the coordinator's branch again from the freshly
  fetched default branch.
- **It is still open**, waiting on its checks: leave its branch alone, and add
  nothing to it. Do steps 1 and 2 for the new pick now, so that it is
  recorded, and plan step 4. Open the new pick's status pull request once the
  earlier one has merged and the default branch is fetched again.

Launch none of the added slices before their own status pull request, where
they have one, has merged and the default branch is fetched again. A slice from an earlier pick
launches on that pick's status pull request and does not wait for this one.

## 4. Fit them into the merge order

For each added slice, name the files it shares:

- with every slice in the run that has not merged;
- with open pull requests outside the run: a slice of another plan, or
  another build's work. List the open pull requests and the files each
  changes.

Place each added slice with the rules of
[step 4](../SKILL.md#4-plan-the-merge-order), and give the reason for its
place:

- **Keep the order the running slices already have.** An added slice goes
  behind the slices it shares files with, unless a running slice builds on it.
- **Heavy overlap with a running slice** is settled one of two ways: hold the
  added slice, or the overlapping part of it, until the running slice merges;
  or have the running slice leave the shared part to the new slice. Choose the
  one that throws away less finished work, and say which.
- **Overlap outside the run** is not yours to order. Tell the user which pull
  request overlaps and in which files, and hold an added slice that would
  rewrite the same code. Tell the other build's coordinator, never its slices.
- **A slice that shares nothing** is in no order and waits for none.

Show the user the new order. A merge policy still follows it: an added slice
whose policy is `on green` waits behind an earlier slice in its order that
needs the user's testing.

## 5. Tell the affected slices

Send one message to each running slice whose place, shared files, or work
changes because of the addition:

- which slices were added, by reference;
- which files it shares with which of them;
- what it must leave to the new slice, or what the new slice will reuse from
  it;
- its place in the order now.

Write it as
[messages between threads](../../../references/threads.md#messages-between-threads)
says, and hold it while an escalated slice thread is asking the user something.
A running worktree subagent gets it as a follow-up/continuation where mid-run
messaging is supported; on a completion-only host, deliver any resulting order
or rebase note only if a follow-up pass is needed after the subagent finishes.
A slice the addition does not touch gets no message.

## 6. Launch them

Launch each added slice as steps [3](../SKILL.md#3-find-existing-work) and
[5](../SKILL.md#5-launch-each-slice) say: look for existing work first, recheck
immediately before the launch, and build the prompt with the new order and
with every other slice of the run, old and new, as out of scope. A slice that
waits on another slice of the run launches only after that slice has merged.
