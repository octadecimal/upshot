# Finish, report, and settle a build

The run is finished when every slice has merged or was dropped. A slice that
waits for the user's testing keeps the run open.

**The Finish pull request.** Open one, on the coordinator's branch from the
fresh default branch, only when it has something to change. It may hold these
four things:

- For each merged slice whose
  [summary waits for Finish](../../../references/ci-completion.md#the-summary-of-a-merged-slice),
  from this run or from an earlier one that stopped: what that section says,
  from the saved record only.
- Rules listed under "Promote" for merged slices, moved into the plan's
  Decisions section with their source, or into the repository's own docs when
  they apply beyond the plan. Where a slice's summary waits for Finish, take
  them only from its saved record. With no record, they wait for the user with
  its other text. Where the slice edited its own plan section, take them from
  the merged pull request's description, checked against the merged commit.
- The plan's own status, when the plan as a whole changed state.
- Each slice this run picked that was not built: one that the status pull
  request marked `in progress` goes back to its earlier state, and one the
  user dropped to `proposed`, each with a sentence on why. Release the claim of
  each. Leave alone a slice that another build marked.

Run `plans check`. When its whole diff is those four things, it is the third
of the [merge exceptions](../../../references/ci-completion.md#merge-exceptions):
merge it once its required checks pass, without asking. A follow-up slice, a
decision the user has not confirmed, or any other plan edit never goes in it.

**The follow-ups pull request.** Follow-ups are work the run found and did
not build: a real review finding on a slice that had already merged, or a gap
a slice reported. Each becomes a `proposed` slice, in one separate docs-only
pull request that waits for the user's approval:

1. Fetch the default branch, and list the open pull requests that change the
   same plan, as planning does for
   [work in flight](../../upshot-plan/planning-with-plans.md#2-before-writing-work-in-flight).
   Edit no section that one of them edits.
2. On a branch named `plan-<plan>-follow-ups`, add each
   follow-up to the plan of the slice it came from, with the next unused id,
   in [the plan format](../../../references/plan-format.md). Its `Status` is
   `proposed`, since this is no
   [plan pull request from planning](../../../references/ci-completion.md#what-a-merged-plan-authorizes),
   and it gets a `Merge` item only when the user gave one. Its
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

**Cleanup.** Reconcile every slice checkpoint and the coordinator's own tree,
even when no Finish pull request was needed. Use the
[shared cleanup procedure](../../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).
Check each tree against its own matching merged PR evidence. When no Finish
PR exists, use any matching merged PR for the coordinator's tree. If none
matches, preserve the tree and report the deferral.
Keep trees still needed for a review, follow-up, notification or build handoff.

**The report.** Send it once, so that it stands alone:

- each slice by reference: how it ran (isolated worktree subagent, escalated
  slice thread, or sequential coordinator pass), its pull request URL, and its
  merge commit or its current state and what that waits on;
- each merged slice's "Changes for members";
- slices refused, held, or excluded at the pick or during revision-binding and
  dependency-closure checks, and why;
- decisions made along the way, and where each is recorded;
- the Finish pull request and its merge commit, or that none was needed;
- the cleanup results and any deferred paths, blockers and retry owners;
- follow-ups, each still `proposed`, and the pull request that holds them;
- the cross-provider answer, or that the question was not offered. When the
  answer was yes, give
  [the counts](../../../references/cross-provider-review.md#counts-to-report),
  each number even when it is zero, the id of the model that reviewed, and
  each review that is late or did not run, with the reason;
- each thread notified, or the one whose notification is held;
- what was not done: nothing was deployed or released.

**Notify the threads that wait.** Send each recorded thread the same report,
once, as
[completion notifications](../../../references/threads.md#completion-notifications)
says: every slice by reference, with its pull request URL and its merge
commit, or its current state. Send it only after you have confirmed each
merge on the freshly fetched default branch, so that every claim in it is one
you checked. The receiver checks them again. The message reports: it
authorizes nothing, and it tells the receiver to do nothing.

- Read the thread first. While it is asking the user something, hold the
  message, as [one voice](../../../references/threads.md#one-voice) says. Name
  the held notification in the report to the user, and send it once they say
  that thread has its answer.
- Send it once. Do not read that thread afterwards to see what it did, and
  set up nothing that checks on it.
- Without a way to send to a thread, the report to the user names the thread
  that was waiting, as
  [the fallback](../../../references/threads.md#fallback-when-thread-tools-are-absent)
  says.

**Settle.** Settle this session as [threads](../../../references/threads.md#settling)
says. Do not settle while a notification is held, while the follow-ups pull
request waits for the user's answer, or while a review started by any slice
or the coordinator is still running. Receive its late result at the
coordinator via the [review delivery path](review-during-a-build.md#review-the-draft-in-the-slice-session)
and apply the [deadline and settlement rule](review-during-a-build.md#a-review-that-does-not-answer).
