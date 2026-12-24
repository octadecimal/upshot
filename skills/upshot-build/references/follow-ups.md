# The follow-ups pull request

Read this when a build found work it did not build, at
[finish](finish-build.md).

Follow-ups are work the run found and did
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
