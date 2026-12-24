# The slice prompt

What a build coordinator sends to start one slice, as an isolated worktree
subagent (the default) or a slice thread. The receiver has read nothing else, so
the prompt stands alone. Draft it with
[`build prompt`](../../../references/build-command.md#draft-a-prompt): it writes
the assignment and branch, each slice's merge policy, the order and shared paths,
the delivery and reading rules, the review steps and the ready handoff. This page
says what to put in its context and what to add by hand.

Fill everything from the plan on the freshly fetched default branch, the run's
record and the repository's `AGENTS.md`. Quote its commands and rules, never from
memory or another repository. The links here are for you: in the prompt, write
each skill and Upshot file as a name, with the text
[skills in a handoff](../../../references/threads.md#skills-in-a-handoff) gives.
Read the rendered prompt before you send it: it holds no path into your
installation.

## Parts, in order

1. **`authority`.** Who picked the slice and when, or the verified Plan PR URL,
   merge commit SHA and merge date for a whole-plan auto-build; the merge policy;
   and that deployment, a release, other repositories and other slices are not
   authorized.
2. **`coordinator`.** Its title and id and the host's notification path. Name the
   coordinator as the late review destination and specify event delivery; where
   the slice cannot ensure delivery, pass the verified draft for
   [coordinator fallback](review-during-a-build.md#coordinator-fallback) before
   dispatch. On completion-only hosts use the run result for that fallback, or
   the ordinary ready handoff when direct review can finish or relay its late
   result. Name how the host resumes the owner for a disposition or CI failure.
3. **`repositoryRules`.** From `AGENTS.md`: the commands, any pinned command
   exactly as written, the fast checks, the tests a slice needs, and whether
   draft pull requests are opted out (also set `drafts` to false). Say whether
   the slice leaves its summary in the description or writes its plan section,
   as
   [the summary of a merged slice](../../../references/ci-completion.md#the-summary-of-a-merged-slice)
   decides. Ask for the checkpoint's cleanup handoff in the slice report.
4. **`priorSliceRules`.** The summaries and `Rules:` of the merged slices it
   depends on, from their
   [saved records](../../../references/delivery-checkpoint.md#the-summary-record)
   where the plan does not hold them yet (a lost record: quote the pull
   request's, checked against the merged diff, and say it was not saved), the
   decisions the slice cites, quoted or named by number, and its mockup when it
   has one. For an adopted feasibility recommendation, point to the decision,
   the baseline evidence and the acceptance checks, and tell the owner to apply
   `upshot-deliver`'s Validated design defaults before changing that path.
5. **`limits`.** Known limits, so later slices do not repeat a failure.
6. **Review.** Put each slice's
   [review level and reason](review-during-a-build.md#how-much-review) in
   `levels` and the consent in `review`: the source (the user's reply with its
   thread and message, or the remembered build answer), verified primary
   checkout, push destination without credentials, host project name and ID,
   visibility, providers, material kinds, limits and any review capacity. If the
   source or scope cannot be confirmed, the slice sends nothing to a reviewer and
   uses coordinator fallback, with
   [a fresh check before each send](../../../references/cross-provider-review.md#before-each-send).
7. **The slice's thread and merge.** Set `thread.title` for a slice thread, to
   its exact expected [title](../../../references/threads.md#titles), and
   `handedMerge`, the user's date and words, only as
   [who merges](launch.md#the-prompt) allows. The command then prints who merges,
   with the policy, and who talks to the user. Add the shared plan label by
   hand, and `#runnable-testing-preparation` of `references/ci-completion.md`
   when the slice has a preview, or `#merging-through-a-merge-queue` when it was
   handed a merge there.

For a slice with `Touches`, check that the prompt asks for `plans touches`, and
for [CI repairs](monitor-cases.md#when-ready-ci-fails) that it keeps them with
the owner. For a shared slice pull request, cover every member's authority,
merge policy, specification, mockup and verification, give the one assigned
branch, PR scope and merge order, and use the recorded owner title with every
reference. The owner delivers the whole group and reports one PR and head with
evidence for each slice.

## After the launch

Later messages to a slice thread follow
[messages between threads](../../../references/threads.md#messages-between-threads):
they open with the coordinator's title and id, name slices by reference and give
pull request URLs and SHAs in full. For a worktree subagent, send follow-up
fixes, review findings or user-requested changes by continuation where supported,
or launch one replacement resuming the same branch and pull request once the
prior run has confirmed completion. Each, and a replacement's prompt, names
skills as the first did. A message passing on the user's decision quotes their
words with the date and says where they were given.
