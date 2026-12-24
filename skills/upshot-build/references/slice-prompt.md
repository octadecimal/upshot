# The slice prompt

What a build coordinator sends to start one slice, as an isolated worktree
subagent (the default) or as an escalated slice thread. The receiver has read
nothing else, so the prompt stands alone.
[Threads](../../../references/threads.md#launching-a-thread) lists the six
things every launch prompt carries. This page says where the coordinator gets
each one and what a slice prompt adds.

Fill every part from the plan on the freshly fetched default branch, the run's
record, and the repository's `AGENTS.md`. Quote the repository's commands and
rules; never write one from memory or from another repository. Leave out a
part only when the slice has nothing for it.

The links on this page are for you. In the prompt, write each skill and each
Upshot file as a name, and carry the text that
[skills in a handoff](../../../references/threads.md#skills-in-a-handoff)
gives. Read the rendered prompt before you send it: it holds no path into your
installation.

## Parts, in order

1. **What it owns.** The slice reference, the plan's path, the slice's
   heading, shared plan label, and its branch, exactly `<plan>-<id>` with no
   prefix. For an isolated worktree subagent, note that it works in its
   isolated worktree, and starts `<plan>-<id>` from the coordinator's claim on
   the remote, or creates it from the freshly fetched default branch when there
   is none, if the host did not already check out that branch. For an escalated
   slice thread, include its exact expected title from
   [titles](../../../references/threads.md#titles). The receiver is the
   branch's only Git owner. For existing work, name the branch and the pull
   request to continue.
2. **Authority.** Who picked the slice and when—or, for a whole-plan auto-build
   from a merged Plan PR, the verified Plan PR URL, merge commit SHA, and merge
   date—its merge policy, and what is not authorized: deployment, a release,
   other repositories, and other slices.
3. **Who merges.** One of the two sentences below, in so many words.
4. **What to read.** The repository's `AGENTS.md`, the plan and the slice's
   section in it, the decisions the slice cites, quoted or named by number,
   the summaries and `Rules:` lists of the merged slices it depends on, quoted
   from their
   [saved records](../../../references/delivery-checkpoint.md#the-summary-record)
   where the plan does not hold them yet (a lost record: quote the pull
   request's, checked against the merged diff, and say it was not saved), and
   its mockup when it has one. Say whether the slice leaves its summary in the
   description or writes its plan section, as
   [the summary of a merged slice](../../../references/ci-completion.md#the-summary-of-a-merged-slice)
   decides. Name
   [slice delivery in a repository with plans](../../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
   as the delivery rules, written as
   `references/ci-completion.md#slice-delivery-in-a-repository-with-plans`, and
   the Upshot skills to use: `upshot-start` throughout and `upshot-deliver` for
   delivery. Say that the owner is the worker for this slice, and edits and tests
   it itself. For an adopted feasibility recommendation, point to the decision,
   the baseline evidence and the applicable acceptance checks. Tell the owner to
   apply `upshot-deliver`'s Validated design defaults section before changing that
   path. For an owner at a worker tier, say that it delegates only a review the
   prompt names or a planner for a material replan, and reads a routing page
   only to do that. Name the sections it reads:
   - always, in `references/ci-completion.md`, `#delivery-authority`,
     everything from `#observe-the-current-revision` through
     `#completion-evidence`, and `#slice-delivery-in-a-repository-with-plans`;
   - `#runnable-testing-preparation` when the slice has a preview;
   - `#merging-through-a-merge-queue` when it was handed a merge there;
   - the rest of that file only when its work reaches that case.
5. **Out of scope.** The other slices in this run by reference, shared
   sections of the plan, and anything the plan sets aside.
6. **The repository's rules.** From `AGENTS.md`: the commands, with any pinned
   command exactly as written, which checks are fast, the tests a slice needs,
   and whether draft pull requests are opted out.
   Include the shared `references/delivery-checkpoint.md#record-and-finish-worktree-cleanup`
   procedure before setup and ask for the checkpoint's cleanup handoff in the
   slice report. Use it for sequential slices too.
7. **Its place in the merge order.** Which slices it waits for, which files it
   shares with which slice, what it must reuse, and that it rebases only for a
   conflict or for code it needs.
8. **The ready handoff.** Give the slice's
   [review level and its reason](review-during-a-build.md#how-much-review),
   the review choice and its source (the user's
   reply in this session with the source thread and message to verify, or
   the remembered build answer). Include the verified primary checkout,
   push destination without credentials, host project name and ID, visibility,
   providers, material kinds, limits and any allocated review capacity.
   Require [a fresh check before each send](../../../references/cross-provider-review.md#before-each-send).
   If the source or scope cannot be confirmed, send nothing to a reviewer
   and use coordinator fallback. Follow [reviews during a build](review-during-a-build.md)
   to review, fix and recheck the verified draft head before marking
   ready once. Report when cleared for full CI, when blocked or when an
   owner decision is needed. Give the PR URL, full head SHA, review evidence,
   current checks, "Promote", any "Changes for members", and a preview when
   applicable with two to four test actions and expected results. Own
   [CI repairs](monitor-slices.md#when-ready-ci-fails) and replace the handoff
   when a repair changes the head.
9. **The coordinator.** Give its title and id and the host's notification
   path. Name the coordinator as the late review destination and specify
   event delivery. If the slice cannot ensure delivery, pass the verified
   draft for [coordinator fallback](review-during-a-build.md#coordinator-fallback)
   before dispatch. On completion-only hosts use the run result for that
   fallback or the ordinary ready handoff when direct review can finish or
   relay its late result. Name how the host resumes the owner for a
   disposition or CI failure.
   Include known limits so later slices can avoid repeating the same failure.
   For slices with `Touches`, ask the owner to run `plans touches` with their
   references before this handoff and to report each warning.
10. **Who talks to the user.** The coordinator brings the work to the user in
    `Build: <plan>`. A worktree subagent never asks the user directly; an
    escalated slice thread answers the user when they write to it, and asks
    them nothing about merging.

For a shared slice pull request, extend the prompt to cover each slice's
reference, authority, merge policy, specification, approved mockup, and
verification. Use the recorded owner title with every member's reference.
Give the owner the one assigned branch, PR scope, and merge order. The author delivers the whole group and reports one PR and head with
evidence for each slice.

## Who merges

Use exactly one. The first is the default.

```text
The coordinator checks the diff and merges under this slice's policy.
Use the ready handoff above and own any CI fixes.
```

```text
The coordinator hands you the merge of this pull request. The user asked for
this on <date>: "<their words>". Apply references/ci-completion.md#merging-a-slice
and its live recheck before using the repository's merge command.
<What its policy adds.> Then report the merge commit to the coordinator.
```

Hand the merge over only as
[who merges](../SKILL.md#5-launch-each-slice) allows. Both merge paths require passing checks on the current head. Fill in what the policy adds:

- **`on green`:** "Its policy is `on green`. Recheck that policy before
  you merge, and stop if it has changed."
- **`after testing`:** "Its policy is `after testing`. Report at readiness. After CI passes,
  the coordinator tests this PR with the user on its own and sends
  you their answer with the head they approved. Read their words in the
  coordinator's thread yourself, and merge only that head. A later push needs
  a new approval."

## After the launch

Later messages to an escalated slice thread follow
[messages between threads](../../../references/threads.md#messages-between-threads):
they open with the coordinator's title and id, name slices by reference, and
give pull request URLs and SHAs in full. For a worktree subagent, route
follow-up fixes, review findings, or user-requested changes via continuation to
that same subagent where supported, or launch one replacement worktree subagent
resuming the same branch and pull request once the prior subagent run has
confirmed completion. Each of these, and a replacement's prompt, names skills
as the first one did. A message or follow-up that passes on the user's decision
quotes their words with the date and says where they were given.
