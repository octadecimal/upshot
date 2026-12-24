# The slice prompt

The prompt that starts one slice must stand alone.
[`build prompt`](../../../references/build-command.md#draft-a-prompt) writes the
assignment, branch, merge policy, order and shared paths, delivery and reading
rules, review steps and ready handoff. Fill its context from the plan on the
fetched default branch, the run record and the repository's `AGENTS.md`, never
from memory or another repository. Write skills and Upshot files in the prompt as
[skills in a handoff](../../../references/threads.md#skills-in-a-handoff) says,
and read the rendered prompt before sending: no path into your installation.

## Parts, in order

1. **`authority`.** Who picked the slice and when, or the Plan PR URL, merge
   commit SHA and date for a whole-plan auto-build; the merge policy; and that
   deployment, a release, other repositories and other slices are not authorized.
2. **`coordinator`.** Its title, id and the host's notification path, as the late
   review destination with event delivery; where the slice cannot ensure delivery,
   it passes the verified draft for
   [coordinator fallback](review-during-a-build.md#coordinator-fallback) (on
   completion-only hosts, by the run result, or the ready handoff when direct
   review can relay). Name how the host resumes the owner for a disposition or CI
   failure.
3. **`repositoryRules`.** From `AGENTS.md`: commands, any pinned command exactly,
   fast checks, slice tests, a draft opt-out (also `drafts: false`), where
   [the summary of a merged slice](../../../references/ci-completion.md#the-summary-of-a-merged-slice)
   goes, and the checkpoint's cleanup handoff in the slice report.
4. **`priorSliceRules`.** Summaries and `Rules:` of merged dependencies (from
   [saved records](../../../references/delivery-checkpoint.md#the-summary-record)
   where the plan lacks them; a lost record: quote the PR's, checked against the
   diff, and say so), cited decisions, and the mockup. For an adopted feasibility
   recommendation, point to the decision, baseline evidence and acceptance checks,
   and have the owner apply `upshot-deliver`'s Validated design defaults first.
5. **`limits`.** Known limits.
6. **Review.** Each slice's
   [review level and reason](review-during-a-build.md#how-much-review) in
   `levels`, and the consent in `review`. When source or scope cannot be
   confirmed, the slice sends nothing to a reviewer and uses coordinator
   fallback, with
   [a fresh check before each send](../../../references/cross-provider-review.md#before-each-send).
7. **Thread and merge.** `thread.title`, the exact expected
   [title](../../../references/threads.md#titles), and `handedMerge` only as
   [who merges](launch.md#the-prompt) allows. Add by hand the shared plan label,
   and `#runnable-testing-preparation` of `references/ci-completion.md` for a
   slice with a preview, or `#merging-through-a-merge-queue` for a handed merge
   there.

For `Touches`, check the prompt asks for `plans touches`, and for
[CI repairs](monitor-cases.md#when-ready-ci-fails) that it keeps them with the
owner. For a shared PR cover every member's authority, policy, specification,
mockup and verification, give the one branch, PR scope and merge order, and use
the recorded owner title with every reference; the owner reports one PR and head
with evidence per slice.

## After the launch

Messages to a slice thread follow
[messages between threads](../../../references/threads.md#messages-between-threads).
For a subagent, send fixes, findings and requested changes by continuation, or one
replacement resuming the same branch and PR once the prior run confirmed
completion. Each, and a replacement's prompt, names skills as the first did. A
relayed user decision quotes their words with date and place.
