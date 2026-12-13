# The slice prompt

What a build coordinator sends to start one slice, as a thread or as a
subagent. The receiver has read nothing else, so the prompt stands alone.
[Threads](../../../references/threads.md#launching-a-thread) lists the six
things every launch prompt carries. This page says where the coordinator gets
each one and what a slice prompt adds.

Fill every part from the plan on the freshly fetched default branch, the run's
record, and the repository's `AGENTS.md`. Quote the repository's commands and
rules; never write one from memory or from another repository. Leave out a
part only when the slice has nothing for it.

## Parts, in order

1. **What it owns.** The slice reference, the plan's path, the slice's
   heading, and its branch, `<branchPrefix><plan>-<id>`. The receiver is the
   branch's only Git owner. For existing work, name the branch and the pull
   request to continue.
2. **Authority.** Who picked the slice and when, its merge policy, and what is
   not authorized: deployment, a release, other repositories, and other
   slices.
3. **Who merges.** One of the two sentences below, in so many words.
4. **What to read.** The repository's `AGENTS.md`, the plan and the slice's
   section in it, the decisions the slice cites, quoted or named by number,
   the summaries and `Rules:` lists of the merged slices it depends on, and its
   mockup when it has one. Name
   [slice delivery in a repository with plans](../../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
   as the delivery rules, and the Waypoint skills to use:
   [using-waypoint](../../using-waypoint/SKILL.md) throughout and
   [waypoint-complete](../../waypoint-complete/SKILL.md) for delivery.
5. **Out of scope.** The other slices in this run by reference, shared
   sections of the plan, and anything the plan sets aside.
6. **The repository's rules.** From `AGENTS.md`: the commands, which checks are
   fast, the tests a slice needs, and whether draft pull requests are opted
   out.
7. **Its place in the merge order.** Which slices it waits for, which files it
   shares with which slice, what it must reuse, and that it rebases only for a
   conflict or for code it needs.
8. **Where it ends, and what it reports.** A pull request that is ready and
   green on its current head. The report gives the pull request URL, the full
   head SHA, the check state, the "Promote" list, any "Changes for members",
   and a checklist for the user's testing: the preview when one applies, and
   two to four actions with the result to expect.
9. **The coordinator.** Its title and id, and when to message it: the draft
   pull request opened, a blocker or a decision only the user can make, the
   ready and green handoff, and after a merge it made itself. A subagent
   gives these in its final report.
10. **Who talks to the user.** The coordinator brings the work to the user.
    The slice answers the user when they write to it, and asks them nothing
    about merging.

## Who merges

Use exactly one. The first is the default.

```text
You do not merge. Stop at a pull request that is ready and green on its
current head, report to the coordinator, and wait. The coordinator checks the
diff and merges, whatever this slice's merge policy says.
```

```text
The coordinator hands you the merge of this pull request. The user asked for
this on <date>: "<their words>". Merge it yourself with the repository's own
command once <the condition its policy sets> holds on its current head, then
report the merge commit to the coordinator.
```

The condition is every required check passing, for a slice whose policy is
`on green`, or the user's testing and approval of that revision, for one whose
policy is `after testing`.

## After the launch

Later messages to the slice follow
[messages between threads](../../../references/threads.md#messages-between-threads):
they open with the coordinator's title and id, name slices by reference, and
give pull request URLs and SHAs in full. A message that passes on the user's
decision quotes their words with the date and says where they were given.
