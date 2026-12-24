# Monitor, check, and merge slices

Continue eligible work while waiting for ready handoffs, blockers, user decisions
and host events; a draft opening triggers nothing. The slice owner monitors its
ready CI and repairs failures; when its host cannot receive PR events, watch the
ready PR and resume the owner for failures. Use host notifications or one bounded
check watch, never periodic thread reads or repeated short waits.

Apply host events to
[the assignment attempt](../../../references/model-routing.md#track-the-attempt):
a terminal child outcome releases its reservation, while a draft or PR status
does not show the child stopped. For registered projects
[publish verified updates](../../../references/routing-fields.md#publish-dashboard-observations),
each terminal state as soon as the host confirms the run ended, not at merge.
Select the next authorized wave for released slots with fresh capacity evidence.

On a draft fallback report, follow
[coordinator fallback](review-during-a-build.md#coordinator-fallback) and return
the disposition. Batch harmless host limits in ordinary handoffs and carry them
into later prompts.

When ready CI fails, a pull request needs the user's testing, a slice owns its
merge, or a slice asks, stops or is lost, read that section of
[particular cases](monitor-cases.md).

**Verify the ready handoff** on the report and relevant events, after applying any
hold for a real finding in hand:

1. The PR is open and ready on the reported full SHA. Verify review evidence and
   handle any gap under
   [coordinator fallback](review-during-a-build.md#coordinator-fallback).
2. Use PR events or a CI watch while checks are pending, then verify
   [the slice CI checks](../../../references/ci-completion.md#merging-a-slice)
   before testing or merging. A watch wake on the current head replaces a second
   owner report.
3. Its description starts with `Slice: <ref>` and has a "Promote" heading, and a
   "Summary" where
   [the summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice).
4. The diff delivers the slice's outcome within the
   [ready gate's plan edit limits](../../../references/ci-completion.md#the-ready-gate).
   For an adopted feasibility decision, it delivers the required mechanism, or a
   replacement has the comparison and decision
   [validated design defaults](../../upshot-deliver/SKILL.md#validated-design-defaults)
   require.

Send anything that fails to the owner in one message (by follow-up to the same
subagent, one replacement resuming the branch and PR once the prior run has
confirmed completion, or `thread.send`). A draft CI failure belongs to its slice.

**Review findings in hand come first.** Weigh a review's findings before going on
and send the real ones in that same message
([when a report arrives](review-during-a-build.md#when-a-report-arrives)). A real
finding not yet fixed is owed: wait for the next report and merge no head that
lacks the fix.

For a [shared slice pull
request](../../../references/ci-completion.md#shared-slice-pull-requests), check
the slice lines against the recorded group, apply items 3 and 4 and the review
disposition to every member, use the combined merge requirements, watch and
merge once, and confirm the result against every member's summary and each
member's build status.

**Then act on the policy and place in the order**, finding
[the merge policy](../../../references/ci-completion.md#the-merge-policy) again
each time:

- **Not its turn:** record that it is green and what it waits behind, and repeat
  the checks at its turn. Bring the user in for a merge, decision or testing they
  owe, or the build report.
- **`on green`, and its turn:** confirm the
  [merge exception](../../../references/ci-completion.md#merge-exceptions) limits,
  [recheck](#recheck-immediately-before-every-merge), and follow
  [merging a slice](../../../references/ci-completion.md#merging-a-slice), with no
  further approval.
- **`after testing`, and its turn:** bring the eligible work to one
  [test session](monitor-cases.md#one-test-session) in `Build: <plan>`.

When the base branch merges through a queue, the merge command only queues the
pull request: follow
[merging through a merge queue](../../../references/ci-completion.md#merging-through-a-merge-queue).

### Recheck immediately before every merge

Once scope and review are checked and every real finding is fixed, record the full
cleared head SHA with the PR, target branch, reviewed diff, merge owner and each
member's policy source in the
[build record](../SKILL.md#2-record-authority-and-merge-the-status-pull-request).
It grants no authority.

On the watch notification, or the next turn if missed, read live state, ignoring
stale and duplicate notices. Immediately before each submission the merge owner
checks all five again:

1. Fetch the default branch. Confirm the same open, ready PR, repository, target
   branch, cleared head and eligible diff, with no conflict.
2. Verify [all applicable CI](../../../references/ci-completion.md#merging-a-slice)
   on that head.
3. Check for holds, pauses, withdrawn permission and unresolved findings. Every
   predecessor in the merge order has merged.
4. Read [the merge policy](../../../references/ci-completion.md#the-merge-policy)
   again for every included slice; a change to `after testing` stops an
   `on green` merge.
5. For `after testing`, the user's testing and approval cover this revision, for
   grouped testing as [one test session](monitor-cases.md#one-test-session)
   requires.

Stop on any failure or missing evidence. A changed head, target branch or diff, or
a conflict, voids clearance: read what changed, repeat the checks above and clear
anew. Base movement alone preserves clearance: recheck applicable evidence, and
[rebase only when needed](../../../references/ci-completion.md#rebase-only-when-needed).
Where [the summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice),
check it against the diff, save it with the cleared head, and give the merge a
message that keeps the `Slice:` lines. When all five hold, follow
[merging a slice](../../../references/ci-completion.md#merging-a-slice) with the
cleared SHA, including its hold and uncertain-result procedures, even if another
session owns the merge.

### After each merge

1. Confirm the host reports it merged, fetch the default branch and check the merge
   commit is on it. With a queue, follow
   [queued is not merged](../../../references/ci-completion.md#queued-is-not-merged)
   and, if it leaves unmerged,
   [when the queue removes a pull request](../../../references/ci-completion.md#when-the-queue-removes-a-pull-request).
2. Tell the user the pull request, merge commit and "Changes for members",
   whatever its policy; for a member-visible slice without the callout, one line
   on what members can now see or use.
3. Give the merge evidence to the slice thread or live owner, which runs the
   [shared cleanup procedure](../../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
   and reports back before settlement. For an ended subagent, verify terminal
   status through its harness and reconcile a transfer to the coordinator on the
   same machine under those ownership rules, deferring when transfer or release
   cannot be verified. For a sequential slice the coordinator runs it as owner.
4. Tell the next active slices what merged and what changed in shared files (by
   `thread.send` or follow-up; on a completion-only host, a follow-up pass only
   if needed). Each rebases only if it must.
5. Add the merge commit to any
   [summary record](../../../references/delivery-checkpoint.md#the-summary-record).
6. For each waiting later-wave slice, run the
   [recheck before a launch](../SKILL.md#5-launch-each-slice), and launch it when
   all it depends on has merged.
