# Reviews during a build

What the build coordinator does when the run's cross-provider answer is yes.
With any other answer, nothing here runs.

[Cross-provider review](../../../references/cross-provider-review.md) holds
the rules: how a review runs, the reviewer's brief, what a reviewer may
report, how to weigh a finding, and the counts. This page says when the
coordinator does each thing.

**A review that has not answered holds nothing.** No launch, merge, question
to the user, or report waits for it. What can hold a merge is a real finding
already in hand: it is a fix the slice owes, like any other the coordinator
sends back.

## Which slices

Every slice in the run that
[members will see](../SKILL.md#1-choose-the-slices), including a slice added
later. A slice only contributors see gets a review only when the user asked
for one by reference.

## Starting a review

Start one review for each of those slices, at the first of these:

- **Messaging-capable subagent host or escalated slice thread:** the slice
  notifies the coordinator that its draft pull request opened (giving the draft
  PR URL and head SHA);
- you observe its pull request on the host;
- **Completion-only subagent host** (or when draft pull requests are opted out,
  or nothing was observed earlier): the subagent's final report provides the
  ready pull request URL and head SHA and you verify the PR on the host.

In every case—including a review started at the ready report on a
completion-only host—a review that has not answered holds nothing and never
triggers polling.

Reserve it through [Build and review assignments](../../../references/routed-assignments.md#review-scope)
using the run's review approval. Check independence against the verified
providers of the work it will review, including the actual worker model
provider. Account for the running assignments' slots and reservations.
Dispatch the selected route through the supported host tool. Build its brief as
[the reviewer's brief](../../../references/cross-provider-review.md#the-reviewers-brief)
lists, with these filled in:

- the slice's reference, the plan's path, and the pull request's URL;
- where the slice's original text is: its section on the default branch,
  which holds that text until the pull request merges;
- that the task is read-only and reports only to this session.

Send no opinion of the work, and nothing the slice told you about it. Apply the [replacement procedure](../../../references/cross-provider-review.md#replacement-after-a-rejection) when a launch fails. Record
the task's id, the model id that ran, and the head it was given. When
publishing for a registered project under
[dashboard observations](../../../references/routed-assignments.md#publish-dashboard-observations),
always invoke the active installed plugin's `tools/upshot.mjs` (never the
repository's pinned `plans` command) with `--kind review` on reservation/start
(passing `--worktree <path>` only when running inside a linked worktree,
single-quoting `--title` to avoid shell expansion of backticks/`$`, and using
a new `attemptId` under the same review task `id` on a qualifying replacement):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <reviewTaskId> --attempt <attemptId> --kind review --state <reserved|started> --slice <plan>/<id> --title '<title>' --model <model> --harness <harness>
```

Then go on with the build. Do not poll the task: its report arrives when it ends.

**One review per slice.** A permitted replacement is another attempt at the
same review, not a second review. Start a second review only when the first answered that
the draft held no finished work to read. Start that one when the pull request
is marked ready.

When no approved independent route can start a review, record it as "not run"
with the reason, as
[the reachability check](../../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
says, and go on.

## When a report arrives

Publish `completed`, `failed`, or `cancelled` under
[dashboard observations](../../../references/routed-assignments.md#publish-dashboard-observations)
for the review's current `attemptId` via the active installed plugin's
`tools/upshot.mjs` when its report arrives or its task terminates (omitted
metadata carries forward automatically):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <reviewTaskId> --attempt <attemptId> --kind review --state <completed|failed|cancelled>
```

1. **Classify the arrival first.** A terminal first-turn, model-specific
   availability or quota rejection without substantive output follows the
   [replacement procedure](../../../references/cross-provider-review.md#replacement-after-a-rejection),
   even when the task already returned an ID. Record each attempt and its
   model separately, then record the model that actually runs the review.
   Do not treat the failed attempt as a finding or an additional review.
   Apply the run record, pending-startup, and already-running attempt rules
   there before dispatching anything else.
2. **Record every finding** before weighing any, so the count is of what the
   reviewer reported.
3. **Weigh each one** as
   [weighing findings](../../../references/cross-provider-review.md#weighing-findings)
   says, against the pull request's current head, which may be later than the
   head the reviewer read. Give each a verdict: real; not real, with the
   reason in a few words; or a question for the user.
4. **Read the slice's merge state now**, on the host, and act on that state.
   What decides the path is whether the slice has merged when the finding can
   be delivered, not when the report arrived.

### The slice has not merged

Send the real findings to the slice owner in one message (via subagent
continuation/follow-up where supported, a single replacement worktree subagent
resuming the same branch and pull request once the prior subagent run has
confirmed completion, or `thread.send` for an escalated slice thread), each as
a fix to make: its source, where it is, what goes wrong, and the check that
shows it. Follow [one voice](../../../references/threads.md#one-voice): while
an escalated slice thread is asking the user something, hold the message, and
read the merge state again before you deliver it. When resuming or relaunching
a child for that slice in a registered dashboard project, publish a new
`attemptId` under the same task `id`.

Then the slice owes a fix:

- **Do not merge the head that lacks it.** Wait for the slice's next report
  and check it as [step 6](../SKILL.md#6-monitor-check-and-merge) says,
  looking for each fix in the diff. A finding counts as fixed before merge
  only when you saw its fix in the head that merged.
- **`after testing`:** the user tests the head that holds the fixes. When a
  question about an earlier head is already with the user, tell them that a
  fix is on its way and that a new question will name the new head. An
  approval of the earlier head does not cover the new one, as
  [the recheck before every merge](../SKILL.md#recheck-immediately-before-every-merge)
  says.
- **A question for the user** goes to them as one multi-choice question, with
  the finding, the plan text that is silent, and your recommendation. Ask it
  before that slice's merge question. A slice whose policy is `on green` does
  not wait for the answer: if it has merged by then and the answer makes the
  finding real, treat the finding as below.

### The slice has merged

Only a real finding takes this path. A question for the user still goes to
the user first, as one multi-choice question, and becomes a follow-up only
when their answer makes it real.

1. Fetch the default branch and check that the finding is still true there:
   run the check it names, or read the code. A finding that is no longer true
   is not real, "already handled".
2. A real finding that is still true becomes a follow-up. Record it, and tell
   the user in one line which slice it is about and what goes wrong.
3. Write it up as a `proposed` slice in the follow-ups pull request of
   [step 7](../SKILL.md#7-finish-report-and-settle). When that pull request
   is already open, the new slice is a new push to it: any question about its
   earlier head no longer stands, and step 7 says to ask again.

Do not send it to the slice as a fix: its pull request has merged, and its
owner may have settled. Do not fix it yourself, and never add it to the run:
nothing builds a follow-up until the user picks it.

## A review that does not answer

- **At a merge, a question, or the report:** go on without it. Never wait.
- **In the report:** list it as "late" while its task is still running, and as
  "not run" with the reason when it failed, timed out, or could not start.
  Neither is a count of zero.
- **After the report:** a review that is still running keeps this session
  open. End the turn and wait for its report. Do not settle until every
  review you started has answered or ended, or the user says to stop waiting.
  When a late report arrives, weigh it and take the "has merged" path above.
  Then send the user one short addition to the report: the new counts and the
  follow-ups pull request.

## The record and the counts

Keep one row for each finding in the run's record:

| Column | Holds |
| --- | --- |
| Slice | Its reference |
| Kind | Ambiguity, adversarial case, or boundary breach |
| Verdict | Real; not real, with the reason; or a question for the user, with their answer |
| Outcome | Fixed before merge, with the head that holds the fix; a follow-up, with the new slice's reference; or still open, with what it waits on |

The run's report gives the counts from these rows, as
[counts to report](../../../references/cross-provider-review.md#counts-to-report)
lists them, with the id of the model that ran. At the end every real finding
is either fixed before merge or a follow-up. Name any that is neither, with
what it waits on.
