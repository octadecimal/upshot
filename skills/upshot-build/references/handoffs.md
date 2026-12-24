# Handoffs from a planning thread

Read this when a planning thread's message hands off a merged plan or a pick.

The message carries
[what the handoff carries](../../upshot-plan/planning-with-plans.md#what-the-handoff-carries).
It skips the pick menu, but the message alone is not the authority. Find the
skills and files it names in this session's own installation, as
[skills in a handoff](../../../references/threads.md#skills-in-a-handoff) says,
whatever path an older or pasted handoff gives. Carry its exact references and
shared plan labels. For a legacy handoff without a label, derive it from the plan
as [titles](../../../references/threads.md#titles) says.

## A whole merged plan (the default)

1. **Verify authority and revision** as
   [what a merged plan authorizes](../../../references/ci-completion.md#what-a-merged-plan-authorizes)
   says. Confirm on the freshly fetched default branch that the Plan PR's merge
   commit is on it, and read the sending planning thread as
   [messages between threads](../../../references/threads.md#messages-between-threads)
   says, to confirm no `plan only` or `merge only` limit applies and to read any
   changed merge policy or slice subset. A verified Plan PR merge with no limit
   authorizes whole-plan scheduling, even when it was merged on the host with no
   chat reply. If the thread cannot be read to confirm limits or overrides, ask
   the user before acting.
2. **Bind scope to the merge commit.** Take the candidate slices, `Merge`
   policies, gates, dependencies and sections from that commit. A **new** plan:
   all its open slices (or the explicit subset the user named). An **amendment**:
   only the slices the Plan PR added or materially changed, leaving older
   unpicked slices untouched unless the user included them. Intersect with
   current `plans status` on the fresh default branch and later direct user
   instructions: omit slices already `merged in #N` (they count as satisfied and
   never block dependents); exclude slices added by later pull requests and any
   `not kept`, superseded or `in progress` under another build; and hold any
   slice whose scope, `Gates`, dependencies or `Merge` policy materially changed
   after the commit, saying what changed.
3. **Check closure before recording the queue.** Run `build plan` on the
   remaining slices and hold or exclude as its reasons and the step above say,
   then exclude whatever depends on them. Report each excluded or held slice
   with its reason and go on with the rest, stopping only when none remain.
4. **Schedule.** Each slice takes its `Merge` item at the merge commit, with the
   user's later words
   [winning](../../../references/ci-completion.md#the-merge-policy). No item means
   `after testing`, and green CI never implies `on green`. Compute waves and the
   merge order without showing a pick menu.

## A legacy explicit slice pick

Check the user's answer in the sending thread as
[messages between threads](../../../references/threads.md#messages-between-threads)
says before acting, apply its references and policies, and filter them with
[the named-slice rules](../SKILL.md#1-choose-the-slices).

Direct invocations without a handoff keep the pick menu or named-slice rules.
