# Finish, report, and settle a build

The run is finished when every slice has merged or was dropped. A slice waiting
for the user's testing keeps it open.

**The Finish pull request.** Open one, on the coordinator's branch from the fresh
default branch, only when it has something to change, holding only:

- For each merged slice whose
  [summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice),
  this run's or an earlier stopped one's: what that section says, from the saved
  record only.
- "Promote" rules of merged slices, moved into the plan's Decisions with their
  source, or into the repository's docs when they apply beyond the plan. Where the
  summary waits for Finish, take them only from its saved record (with none they
  wait for the user with its other text); where the slice edited its own section,
  from its PR description, checked against the merged commit.
- The plan's status, when it changed state.
- Each slice this run picked and did not build: one the status PR marked
  `in progress` goes back to its earlier state, a dropped one to `proposed`, each
  with a sentence why, and
  [its claim released](../../../references/ci-completion.md#shared-claims-and-releasing-a-claim).
  Leave another build's slices.

Run `plans check`. When the whole diff is those four things it is the third
[merge exception](../../../references/ci-completion.md#merge-exceptions): merge it
once required checks pass, without asking. A follow-up slice, an unconfirmed
decision or any other plan edit never goes in it.

**Follow-ups.** When the run found work it did not build, a real review finding on
a merged slice or a reported gap, read
[the follow-ups pull request](follow-ups.md).

**Cleanup.** Reconcile every slice checkpoint and the coordinator's own tree, even
without a Finish PR, by the
[shared cleanup procedure](../../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup),
each tree against its own matching merged PR (without a Finish PR, any matching
merged PR for the coordinator's; with none, preserve it and report). Keep trees
still needed for a review, follow-up, notification or handoff.

**The report.** Send it once, standing alone:

- each slice by reference: how it ran, its PR URL, and its merge commit or state
  and what that waits on;
- each merged slice's "Changes for members";
- slices refused, held or excluded, at the pick or in later checks, and why;
- decisions made along the way and where each is recorded;
- the Finish PR and its merge commit, or that none was needed;
- cleanup results, deferred paths, blockers and retry owners;
- follow-ups, each `proposed`, and the PR holding them;
- the cross-provider answer, or that it was not offered; on yes,
  [the counts](../../../references/cross-provider-review.md#counts-to-report),
  zeros included, the reviewing model's id and each late or unrun review with why;
- each thread notified, or whose notification is held;
- that nothing was deployed or released.

**Notify the threads that wait.** Send each recorded thread the same report once,
as [completion notifications](../../../references/threads.md#completion-notifications)
says, only after confirming each merge on the freshly fetched default branch; the
receiver checks again. It reports, authorizes nothing and asks nothing. Read the
thread first and hold the message while it is asking the user something
([one voice](../../../references/threads.md#one-voice)), naming the held
notification in your report, and send it once the user says that thread has its
answer. Do not read it
afterwards or set up checks on it. Without a way to send, name the waiting thread
in the report
([the fallback](../../../references/threads.md#fallback-when-thread-tools-are-absent)).

**Settle** as [threads](../../../references/threads.md#settling) says, never while
a notification is held, the follow-ups PR waits for the user, or any review is
still running: receive a late result by the
[review delivery path](review-during-a-build.md#review-the-draft-in-the-slice-session)
and apply its [deadline rule](review-during-a-build.md#a-review-that-does-not-answer).
