# Monitor, check, and merge slices

Continue eligible work while waiting for ready handoffs, blockers, user
decisions and relevant host events. Opening a draft triggers no coordinator
step. The slice owner monitors its ready CI and repairs failures. When its
host cannot receive PR events, the coordinator watches the ready PR and
resumes that owner for failures. Use host notifications or one bounded
check watch. Never poll with periodic thread reads or repeated short waits.

Apply host events to
[the assignment attempt](../../../references/model-routing.md#track-the-attempt).
A terminal child outcome releases its reservation; a draft or PR status alone
does not establish that the child has stopped. For registered projects
[publish verified updates](../../../references/routing-fields.md#publish-dashboard-observations),
with each terminal state as soon as the host confirms the run ended (at a ready
PR waiting for testing too), not at merge. Use released slots with fresh
capacity evidence when selecting the next authorized wave.

On a draft fallback report, follow
[coordinator fallback](review-during-a-build.md#coordinator-fallback) and
return the disposition to the owner. Batch harmless host limits from
ordinary slice handoffs and carry them into later prompts.

When ready CI fails, a pull request needs the user's testing, a slice owns its
merge, or a slice asks, stops or is lost, read that section of
[particular cases](monitor-cases.md).

**Verify the ready handoff.** Read the host on the report and relevant
events. First apply any hold for a real finding already in hand. Then check:

1. The PR is open and ready on the reported full SHA. Verify the review
   evidence and handle any gap under
   [coordinator fallback](review-during-a-build.md#coordinator-fallback).
2. Use the host's PR events or attach the CI watch while checks are pending.
   Then verify
   [the slice CI checks](../../../references/ci-completion.md#merging-a-slice)
   before testing or merging. A watch wake on the current head takes the
   place of a second ordinary report from the owner.
3. Its description starts with `Slice: <ref>` and has a "Promote" heading,
   and a "Summary" where
   [the summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice).
4. The diff delivers the slice's outcome and meets the
   [ready gate's plan edit limits](../../../references/ci-completion.md#the-ready-gate).
   For an adopted feasibility decision, check that the diff delivers the
   required mechanism or that a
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
check the leading slice lines against the recorded group and apply items 3
and 4 to each member's evidence. Use the shared PR's combined merge
requirements below and at the immediate recheck. Check every covered
slice's review disposition, then watch and merge the PR once. Confirm the merged
result against every member's summary and update each member's build status.

**Then act on the slice's policy and its place in the order.** Find the policy
again each time, as
[the merge policy](../../../references/ci-completion.md#the-merge-policy) says:

- **Not its turn:** record that it is green and what it waits behind in the
  build record. Repeat the checks when its turn comes. Bring the user in for
  a merge, a decision or testing they owe, or the build report.
- **`on green`, and its turn:** confirm the limits of the
  [merge exceptions](../../../references/ci-completion.md#merge-exceptions),
  [recheck](#recheck-immediately-before-every-merge), and follow
  [merging a slice](../../../references/ci-completion.md#merging-a-slice).
  No further approval is needed.
- **`after testing`, and its turn:** bring the eligible work to one
  [test session](monitor-cases.md#one-test-session) in `Build: <plan>`.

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
   revision. For grouped testing, verify the approved combination as
   [one test session](monitor-cases.md#one-test-session) requires.

Stop on any failure or missing evidence. A changed head, target branch or diff, or a
conflict, voids clearance. Read what changed, repeat the report and review
checks above and clear the revision anew. Base movement alone preserves
clearance. Recheck applicable evidence and
[rebase only when needed](../../../references/ci-completion.md#rebase-only-when-needed).

Where [the summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice),
check it against the diff and save it with the cleared head, and give the merge
a message that keeps the `Slice:` lines.

When all five hold, follow [merging a slice](../../../references/ci-completion.md#merging-a-slice)
with the cleared SHA. Follow its hold and uncertain-result procedures even
if another session owns the merge.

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
5. Add the merge commit to the slice's
   [summary record](../../../references/delivery-checkpoint.md#the-summary-record),
   when it has one.
6. For each later-wave slice that was waiting on this one, run the
   [recheck before a launch](../SKILL.md#5-launch-each-slice), and launch it when
   everything it depends on has now merged.
