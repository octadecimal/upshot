# Monitoring: particular cases

Read the section whose case arises while
[monitoring slices](monitor-slices.md): ready CI fails, a pull request needs
the user's testing, a slice owns its merge, or a slice asks, stops or is lost.

## When ready CI fails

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

## One test session

When the first PR needing the user's testing reaches its turn, take the
consecutive `after testing` PRs that can follow it now in merge order. Each
must be eligible under the current-head CI and review checks of
[the ready handoff](monitor-slices.md). Respect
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

Before each merge, apply
[the merge recheck](monitor-slices.md#recheck-immediately-before-every-merge) and read the live head, checks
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

## When the slice owns the merge

When the launch prompt handed the merge to the slice, do not run the merge
command yourself. The rest stays with you:

- **`on green`:** the slice runs the [same recheck](monitor-slices.md#recheck-immediately-before-every-merge)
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
[after each merge](monitor-slices.md#after-each-merge). Until the report arrives, the slice is unmerged for
the merge order and for any slice that waits on it. When the base branch
merges through a queue, a report that the slice is queued is not a merge
report, as [queued is not merged](../../../references/ci-completion.md#queued-is-not-merged)
says.

## When a slice asks, stops, or is lost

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
