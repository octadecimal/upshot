# Monitor, check, and merge slices

Continue eligible work while waiting for ready handoffs, blockers, user
decisions and relevant host events. Opening a draft triggers no coordinator
step. The slice owner monitors its ready CI and repairs failures. When its
host cannot receive PR events, the coordinator watches the ready PR and
resumes that owner for failures. Use host notifications or one bounded
check watch. Never poll with periodic thread reads or repeated short waits.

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

On a draft fallback report, follow
[coordinator fallback](review-during-a-build.md#coordinator-fallback) and
return the disposition to the owner. Batch harmless host limits from
ordinary slice handoffs and carry them into later prompts.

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
  [test session](#one-test-session) in `Build: <plan>`.

When the base branch merges through a queue, the merge command only queues
the pull request: read it and act on it as
[merging through a merge queue](../../../references/ci-completion.md#merging-through-a-merge-queue)
says.

### When ready CI fails

The slice owner repairs failures on the ready PR and follows the
[ready gate](../../../references/ci-completion.md#the-ready-gate) for a new
push. Keep it ready during ordinary CI repair. Where independent review
applies, a fix that changes shipped behavior, guidance or tests needs a
recheck of the new full SHA from the same reviewer, the second one for a slice
with a risk, under the
[review procedure](review-during-a-build.md#review-the-draft-in-the-slice-session).
Use the coordinator fallback if the owner cannot run that recheck. Keep
merge held pending clearance for that head. Without a risk, a permitted
optional-review disposition also releases it. With one, a recheck that did
not run keeps the hold until the owner answers. Preserve any separate hold for a real finding.

For every repair push send the new full SHA, what changed and the review
evidence that applies to it. This replaces the original ready handoff.
The coordinator verifies it and attaches the watch to the new head. A
rerun on the same SHA keeps the existing handoff and review evidence.

### One test session

When the first PR needing the user's testing reaches its turn, take the
consecutive `after testing` PRs that can follow it now in merge order. Each
must be eligible under the current-head CI and review checks above. Respect
dependencies and holds. Treat a shared PR as one unit. Keep any PR whose
merge was handed to its slice in its own test session. Never delay the
first eligible PR to fill a group or test a later PR ahead of its turn.

For multiple compatible PRs, use a separate, unpublished local worktree.
Starting at the freshly fetched target commit, integrate their exact heads
in order using the repository's merge method. Record the base, PR URLs and
heads, ordered combination and final Git tree ID. Run the documented preview
and confirm it serves that tree with test data. Keep the original PR branches
and their CI independent. If the heads conflict, use different target branches,
or cannot share a verified preview, test PRs individually in order. Start
with the first eligible PR immediately.

Send one preview and a checklist by slice, with each PR URL, full head SHA,
any "Changes for members", and the expected test results. For docs-only
work provide a walkthrough. The question itself names each PR, its slice
or slices, its full head SHA and the exact combination. Offer tested and
merge, changes needed, or hold. Only explicit approval of
the tested combination authorizes merging it. If the user excludes a PR,
check the remaining order and dependencies, rebuild the preview for the
eligible remainder and obtain fresh testing and explicit approval before
merging any of it. The excluded change could have hidden a defect.

Before each merge, apply the recheck below and read the live head, checks
and holds of every remaining PR in the approved group. Reconstruct the
tested tree from the fresh base and the exact approved heads still to merge,
in order. Verify that any merged prefix landed as expected and the result
matches the recorded tree. If a PR is blocked, stop. An eligible subset
needs a fresh preview, testing and approval. A changed head, order or
tested tree also requires fresh testing and approval, subject to the
repository's existing approval rules. Carry approval through an unrelated
base-only update only if repository guidance permits it, the PR diffs are
unchanged, no conflict needed resolution and the base changes leave the
tested behavior intact. Record the tested and current green full SHAs.

On changes needed, send fixes to the slice owner and repeat verification and
the testing handoff on the resulting tree when tested behavior changes.
On hold, apply the [hold procedure](../../../references/ci-completion.md#merging-a-slice).
Track the preview and integration tree under the
[delivery checkpoint](../../../references/delivery-checkpoint.md#task-preview-lifetime-and-cleanup).
Release them when the session is resolved and their consumers have finished.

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
   [one test session](#one-test-session) requires.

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

### When the slice owns the merge

When the launch prompt handed the merge to the slice, do not run the merge
command yourself. The rest stays with you:

- **`on green`:** the slice runs the [same recheck](#recheck-immediately-before-every-merge)
  and merges only the cleared head. Wait for its merge report.
- **`after testing`:** bring this PR to the user in its turn for individual
  testing, with its checklist and approval question. Send the answer to the slice in a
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
5. Add the merge commit to the slice's
   [summary record](../../../references/delivery-checkpoint.md#the-summary-record),
   when it has one.
6. For each later-wave slice that was waiting on this one, run the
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
