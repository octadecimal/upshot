# Monitor, check, and merge slices

Slices take a long time. Wait for their messages, subagent completions, and
pull request events, and end the turn while you wait, saying what you are
waiting for. Watch each slice's pull request once its number is known, with the
harness's pull request notifications when it has them, otherwise with one
bounded watch of the host's checks. A subagent receives no pull request events,
so its pull request is always watched here:

- **Messaging-capable subagent host (or escalated slice thread):** the slice
  notifies the coordinator with its draft pull request URL and full head SHA as
  soon as the draft opens, enabling immediate PR watching and parallel opted-in
  cross-provider review.
- **Completion-only subagent host:** the worktree subagent delivers through a
  ready, green pull request and reports its PR URL and full head SHA in its
  final report; the coordinator immediately verifies the PR on the host,
  watches any pending checks or follow-up pushes, and starts any opted-in
  cross-provider review that has not yet run (still obeying "a review that has
  not answered holds nothing").

Never poll: no sleep loops, no repeated short waits, and no scheduled job that
reads a thread or checks a subagent.

Apply host events to [the assignment attempt](../../../references/routed-assignments.md#track-the-attempt)
and [publish verified updates](../../../references/routed-assignments.md#publish-dashboard-observations)
for registered projects through the active installed plugin's `tools/upshot.mjs`
(never the repository's pinned `plans` command). A terminal child outcome
releases its reservation. Publish heartbeats (`--state started`) only on
verified host or thread run checks (never from CI or pull request status alone),
and publish terminal states (`completed`, `cancelled`, `failed`) as soon as the
host confirms a child run has ended (for example at a ready pull request waiting
for testing, or on stop or failure), not delayed until merge. Omitted
descriptive and correlation fields carry forward automatically on the same
`attemptId`:

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <taskId> --attempt <attemptId> --state <completed|cancelled|failed>
```

When follow-up fixes resume or relaunch a child for that slice, publish a new
`attemptId` under the same task `id`. A draft or PR status by itself cannot
establish that the child has stopped. Use the released slots with fresh
capacity evidence when selecting the next authorized wave.

**When a slice's draft pull request opens** (reported early by a
messaging-capable subagent or slice thread, or observed on the host) and the
run's cross-provider answer is yes, start that slice's review, as
[reviews during a build](review-during-a-build.md#starting-a-review)
says. On a completion-only host where the first report is the ready pull
request, start any opted-in review that has not yet run once you verify the PR
on the host. Then carry on. Nothing in this step waits for a review that has
not answered.

**A report is evidence to check.** When a slice says its pull request is ready
and green, look yourself:

1. The pull request is ready, not a draft, and its head is the SHA reported.
2. The head passes [the slice CI checks](../../../references/ci-completion.md#merging-a-slice).
3. Its description starts with `Slice: <ref>` and has a "Promote" heading.
4. The diff delivers the slice's outcome and stays inside its scope. In the
   plan it changes only the slice's own section: the summary, `Rules:`, and
   `merged in #N` with this pull request's number. For an adopted feasibility
   decision, check that the diff delivers the required mechanism or that a
   replacement has the comparison and decision required by
   [validated design defaults](../../upshot-deliver/SKILL.md#validated-design-defaults).

Send anything that fails back to the slice owner in one message (via
continuation/follow-up to the same worktree subagent where supported, a single
replacement worktree subagent resuming the same branch and PR once the prior
run has confirmed completion, or `thread.send` for an escalated slice thread).
A CI failure on a draft belongs to its slice.

**Review findings in hand come first.** When a review has reported on this
slice, weigh its findings before you go on, and send the real ones to the
slice in that same message, as
[when a report arrives](review-during-a-build.md#when-a-report-arrives)
says. A real finding the slice has not fixed is a fix it owes: wait for its
next report, and merge no head that lacks the fix.

For a [shared slice pull request](../../../references/ci-completion.md#shared-slice-pull-requests),
check the leading slice lines against the recorded group, allow summaries
and mockup retirement for exactly those members, and verify each member's
evidence instead of the single-slice checks in items 3 and 4. Use the shared
PR's combined merge requirements below and at the immediate recheck. Review,
watch, and merge the PR once. Confirm the merged result
against every member's summary and update each member's build status.

**Then act on the slice's policy and its place in the order.** Find the policy
again each time, as
[the merge policy](../../../references/ci-completion.md#the-merge-policy) says:

- **Not its turn:** tell the user it is green and what it waits behind. When
  its turn comes, start again from the check above. What you saw before the
  wait no longer counts.
- **`on green`, and its turn:** confirm the limits of the
  [merge exceptions](../../../references/ci-completion.md#merge-exceptions),
  [recheck](#recheck-immediately-before-every-merge), and follow
  [merging a slice](../../../references/ci-completion.md#merging-a-slice).
  No further approval is needed.
- **`after testing`, and its turn:** the user tests the revision that holds
  the fixes for every real review finding in hand, so those come first, as
  above. Never wait for a review that has not answered. The coordinator
  conducts the review checklist and merge approval directly in `Build: <plan>`
  (whether the slice ran as a worktree subagent, a sequential pass, or an
  escalated slice thread): send the user the pull request URL and full head
  SHA, what changed, the slice's "Changes for members", the preview when one
  applies, and two to four actions with the result to expect. Then ask one
  question that names every slice the PR delivers and that head: tested and
  merge this revision,
  changes needed, or hold. Only "tested and merge" is approval, and only of the
  head the question named. On "changes needed", route the fixes to the slice
  owner (via subagent continuation, a single replacement worktree subagent
  resuming the same branch and PR after the prior run ended, or `thread.send`
  for a slice thread) and wait for its new report. On "hold", apply the
  [hold procedure](../../../references/ci-completion.md#merging-a-slice) and
  ask nothing more until the user returns to it. After approval,
  [recheck](#recheck-immediately-before-every-merge) and merge.

When the base branch merges through a queue, the merge command only queues
the pull request: read it and act on it as
[merging through a merge queue](../../../references/ci-completion.md#merging-through-a-merge-queue)
says.

### Recheck immediately before every merge

Once the merge owner has checked scope and review above and every real
finding in hand is fixed, record the full cleared head SHA with the PR,
target branch, reviewed diff, merge owner and each member's policy source
in the [build record](../SKILL.md#2-record-authority-and-merge-the-status-pull-request).
The record grants no authority.

On the existing watch notification, or the next turn if it was missed,
read live state. Ignore stale and duplicate notices. Immediately before
each submission the merge owner checks all five again:

1. Fetch the default branch. Confirm the same open, ready PR, repository,
   target branch, cleared head and eligible diff, with no conflict.
2. Verify [all applicable CI](../../../references/ci-completion.md#merging-a-slice)
   on that head.
3. Check for holds, pauses, withdrawn permission and unresolved findings.
   Confirm every predecessor in the merge order has merged.
4. Read [the merge policy](../../../references/ci-completion.md#the-merge-policy)
   again for every included slice. A change to `after testing` stops an
   `on green` merge.
5. For `after testing`, confirm the user's testing and approval cover this
   revision. A head they did not test needs a new checklist and a new
   question, unless the push changed nothing they tested.

Stop on any failure or missing evidence. A changed head, target branch or diff, or a
conflict, voids clearance. Read what changed, repeat the report and review
checks above and clear the revision anew. Base movement alone preserves
clearance. Recheck applicable evidence and
[rebase only when needed](../../../references/ci-completion.md#rebase-only-when-needed).

When all five hold, follow [merging a slice](../../../references/ci-completion.md#merging-a-slice)
with the cleared SHA. Follow its hold and uncertain-result procedures even
if another session owns the merge.

### When the slice owns the merge

When the launch prompt handed the merge to the slice, do not run the merge
command yourself. The rest stays with you:

- **`on green`:** the slice runs the [same recheck](#recheck-immediately-before-every-merge)
  and merges only the cleared head. Wait for its merge report.
- **`after testing`:** you still bring the slice to the user, in its turn,
  with the checklist and the one question. Send the answer to the slice in a
  form it can check, as
  [messages between threads](../../../references/threads.md#messages-between-threads)
  says: the user's words, quoted, with their date, the full head SHA they
  approved, and this thread's title and id as the place to read them. The
  message carries the approval and does not make it. The slice reads the
  answer here, then merges that head and no other.

Then wait for the merge report, and treat it as a claim: do everything under
"After each merge" below. Until the report arrives, the slice is unmerged for
the merge order and for any slice that waits on it. When the base branch
merges through a queue, a report that the slice is queued is not a merge
report, as [queued is not merged](../../../references/ci-completion.md#queued-is-not-merged)
says.

### After each merge

1. Confirm that the host reports it merged, fetch the default branch, and
   check that the merge commit is on it. When the base branch merges through
   a queue, follow [queued is not merged](../../../references/ci-completion.md#queued-is-not-merged),
   and [when the queue removes a pull request](../../../references/ci-completion.md#when-the-queue-removes-a-pull-request)
   if it leaves the queue unmerged.
2. Tell the user: the pull request, the merge commit, and the slice's "Changes
   for members", whatever its policy. For a slice members will see that has
   no such callout, say in one line what members can now see or use.
3. Give the verified merge evidence to the escalated slice thread or live
   delegated owner. That owner runs the
   [shared cleanup procedure](../../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
   and reports back before any settlement. For an ended subagent, verify
   terminal status through the originating harness and reconcile a transfer
   to the coordinator on the same machine under the ownership rules there.
   Defer when transfer or release cannot be verified. For a sequential slice,
   the coordinator runs the same procedure as its existing owner.
4. Tell the next active slices in the order what merged and what changed in the
   files they share (via `thread.send` or mid-run subagent follow-up where
   supported; on a completion-only host, deliver any rebase note only if a
   follow-up pass is needed after the subagent finishes). Each rebases only if
   it must.
5. For each later-wave slice that was waiting on this one, run the
   [recheck before a launch](../SKILL.md#5-launch-each-slice), and launch it when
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

Follow [one voice](../../../references/threads.md#one-voice) for every message
into a slice. Route decisions, policy changes, and drops via `thread.send` for
an escalated slice thread, via continuation for a worktree subagent where
supported, or via a single replacement worktree subagent resuming the same
branch and PR once the prior run has ended. When the user changes a policy or
drops a slice, update the record, tell the slice owner, and note a dropped
slice for the Finish pull request.

**When a slice's owner is lost,** launch one new owner that resumes the same
branch and pull request, as step 3 says. Replace an owner only on evidence
that it has stopped or given up the branch:

- its run has ended: the subagent returned its final report, or the thread
  list shows the thread ended or gone;
- it said that it has stopped or hands the branch back;
- the user said it is gone, or told you to replace it.

Silence, a slow slice, and a failed check left unfixed are not evidence. Such
an owner may still be working and may still push, and a second owner on its
branch would break [one Git owner](../../../references/ci-completion.md#one-git-owner).
Send it one clear message that names the failure and the head it is on, and
wait. When nothing follows, tell the user what is failing and since when, and
ask whether to keep waiting or to have that owner stopped so that a new one
can take the branch. Do not launch a new owner before the user answers.

While a thread or a subagent can still be launched, do not write the slice's
code yourself, and do not ask the user to choose between those two. Tell the
user when a second owner is lost as well.
