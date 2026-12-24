# CI evidence and repair

CI passing is part of delivery, not an optional follow-up. Use GitHub's actual
results, not a worker's prediction or an earlier commit's green badge. Commands
below illustrate GitHub CLI use; inspect available fields/help when versions
differ. Other hosts require their equivalent authoritative checks.

## Delivery authority

Once the user requests implementation—including natural requests such as "fix,"
"add," "build," or "change"—or approves a concrete implementation plan, the
standing delivery target is a green PR: the coordinator commits the intended
changes, pushes, opens or updates the PR, and owns the repair-and-wait loop until
expected checks pass for its current head. A normal "yes" or "go ahead" in response
to that plan supplies this implementation approval; do not ask separately whether
to implement locally, push, or open the PR.

A design-review checkpoint within that authorized implementation does not reset
authority. Once the user approves it, continue the next task immediately; an
acknowledgement describing future implementation is not execution. State changes
in commentary and use tools to advance the work before ending the turn.

Plan-only, brainstorm-only, local-only, no-push, and no-PR instructions override
that default. Preserve an earlier explicit override unless the user later changes
it. Approval of a design direction, mockup, or preview alone chooses the design; it
does not authorize production implementation. Automatic skill discovery is also
not implementation authority, and authority for one task or repository does not
extend to another.

Merge and deployment remain separate. Merge requires hands-on testing and explicit
approval of the exact revision. An explicit combined
[`upshot-update`](../skills/upshot-update/SKILL.md) invocation also grants
narrow authority for its eligible pin-only merge, subject to caller rules,
testing or approval when the user or caller requires it, later holds, and
separate deployment authority. Its whole diff must be eligible; use the
project's method without bypassing protection. Authority covers one merge;
no-push and no-PR limits still apply. In a repository with plans, an explicit
user request to `auto-merge on green` for a plan pull request is governed by
[plan pull request merge and watch](#plan-pull-request-merge-and-watch). The
other exceptions are the three [merge exceptions](#merge-exceptions), which
exist only in a repository with plans. What a verified plan pull request merge
authorizes there is in
[what a merged plan authorizes](#what-a-merged-plan-authorizes). Missing remote access,
credentials, or usable CI is a concrete blocker to green-PR delivery, not a
successful local handoff.

## Observe the current revision

1. Read the PR head SHA, base, state, draft state, mergeability, and check rollup:
   `gh pr view <number> --json url,state,isDraft,headRefOid,headRefName,baseRefName,mergeable,statusCheckRollup`.
   After pushing, require the coordinator's intended local `git rev-parse HEAD` to
   equal `headRefOid`. If they differ, reconcile branch ownership and push the
   intended revision before treating any PR or CI result as delivery evidence.
2. Determine expected checks from checked-in workflows and applicable repository
   rules. Check required checks when the host exposes them:
   `gh pr checks <number> --required`. Also inspect the full check list; required
   checks alone can miss relevant failing verification.
3. Inspect run details and failed logs with `gh run view <run-id>` and
   `gh run view <run-id> --log-failed`. Confirm the run belongs to the current PR
   revision. Account for PR merge refs and merge-queue checks; do not compare a
   merge-ref SHA naively to the source head SHA. When one head has several
   runs, [which run counts](#which-run-counts) decides between them.
4. Wait on supported check notifications or bounded watches, using the progress
   guidance below. Re-read the PR head after completion. A new push, base update,
   or changed merge candidate invalidates prior applicable evidence.

Queued, in-progress, timed-out, missing, and failed checks are not passes. A
cancelled run is not a pass either; it counts for nothing only when a newer run
replaced it, as [which run counts](#which-run-counts) says. A neutral required
check requires investigation. A skipped required check counts as passed only as
[skipped required checks](#skipped-required-checks) allows. An optional
conditional check may be legitimately inapplicable; verify and state why. An
empty check list does not prove green CI. If the repository has no CI, state that
explicitly and resolve the requested CI requirement rather than inventing
success. If permissions hide rules or checks, disclose the evidence limit and
resolve it before claiming all required checks passed.

### Which run counts

One head can carry several runs of the workflow behind a required check: a
rerun, a run for another event, or two runs that one push started together.
The host's check list can then show the same check twice, once failed and once
passed. List every run for the head, by its full SHA, with a limit large
enough to show them all, because the default shows only 20:

```text
gh run list --commit <full-sha> --limit 100 --json databaseId,workflowName,event,attempt,status,conclusion,createdAt
```

- The run that counts for a check is the newest run, at its latest attempt, of
  the workflow and event that produce that check on this head. Newest means
  the latest `createdAt`, and the higher `databaseId` when two runs share a
  time. The order of the list is not evidence.
- While that run is queued or in progress, the check has not passed, even when
  an older run passed. Wait for it.
- If that run failed, the check failed, even when an older run passed.
- A run that the workflow's `concurrency` group cancelled counts for nothing
  only when a run of the same workflow and event, created at the same time or
  later, replaced it and finished. Such a run is neither a pass nor a failure:
  do not report it as a failure or send it back as a fix.
- An older run never stands in for a newer cancelled one, and a run for
  another event never stands in for this one. A run on a draft that passed
  does not cover a `ready_for_review` run whose jobs were cancelled.
- If nothing replaced a cancelled run, the check has not passed. Make one
  bounded rerun, as [repair with evidence](#repair-with-evidence) says.

A host notice such as "Checks failed" is a reason to read the runs, not a
verdict.

### Skipped required checks

This covers a required job whose run started and that reports the conclusion
`skipped`. A required check with no result at all is missing, and a missing
check is not a pass: for example, a workflow-level `paths` or `paths-ignore`
filter can keep its whole workflow from starting. That the host accepts a
skipped required check, or lets the pull request merge with one, proves
nothing by itself.

A skipped required job counts as passed in only two cases:

1. **Behind a named aggregate check.** A repository may name one required
   aggregate check in its `AGENTS.md`: a job that passes only when the jobs it
   covers passed or were skipped as expected. When that check passed in
   [the run that counts](#which-run-counts) on the current head, each skipped
   job it covers counts as passed.
2. **Plainly skipped for this change.** Any other skipped job is read on its
   own: one the aggregate does not cover, such as a release job that needs the
   aggregate and runs after it, and every skipped job in a repository that
   names no aggregate. Read the job's `if:` and the values it tested, such as
   an earlier job's output. Count the skip only when that condition plainly
   matches this change, as when an `if:` skips the job for a documentation-only
   change and the pull request changes only documentation. Record the
   condition and the reason with the [completion evidence](#completion-evidence).

Any other skip, and any case that is unclear, is not a pass. Treat it as a
failing check and investigate it, and do not ask the user to waive it.

## Progress without repetition

Give an initial update when the PR opens and CI starts, including the useful work
continuing in parallel. Then report meaningful changes: a new failure and diagnosis,
a repair pushed, the stack becoming healthy, a changed revision, a blocker, or the
completed testing handoff. Do not narrate every poll, repeat the check list, or ask
the user to intervene merely because checks are still pending.

Use supported notifications or bounded watches rather than tight polling. Follow
the host's required update cadence and maximum wait duration; these rules do not
authorize silence beyond that cadence. When a heartbeat is required without a
state change, keep it brief and factual. Do not invent progress to fill the gap.
Quiet reporting never means abandoning the CI loop or hiding failures.

## Repair with evidence

- Product or test failure: inspect logs, reproduce with the narrowest meaningful
  check, fix the responsible behavior, rerun affected validation, and push.
- Platform difference: investigate that platform's path, shell, dependency, or
  environment behavior. Local Linux success does not prove a Windows fix.
- Suspected infrastructure failure: establish evidence before a bounded rerun.
  Repeated flakiness calls for diagnosis, not rerunning until luck produces green.
- Unrelated failure: determine whether a small repair is within the agreed scope.
  Do not silently expand the task or waive the failing check.
- Behind/conflicting base: follow repository policy, integrate safely, then rerun
  applicable verification and obtain new CI results. Never force-push or overwrite
  another contributor's work without explicit authority.

The same scope discipline applies to review findings. Repair defects introduced
by the change and small, authorized delivery blockers. Defer unrelated cleanup;
do not turn a review suggestion into a new subsystem or broader refactor. Material
scope changes need a planner replan and the user's approval of the expanded scope,
while independent work within existing authority continues. Record deferred
findings; never waive a failing delivery gate merely to avoid a scope discussion.

The coordinator may delegate a bounded diagnosis/fix using the routing guide, but
retains publication and CI ownership. A repeated failed approach with no new
evidence triggers replanning or model escalation. When no authorized action can
make progress, report the PR, revision, failing/pending job links, diagnosis,
attempts, and the smallest intervention needed. Do not wait indefinitely on an
external outage or ask the user to choose a CI bypass.

## Completion evidence

At handoff, record the current head SHA, relevant passing run/check URLs, legitimate
inapplicable checks, and local verification. Required reviews or merge-queue checks
that become available only during merge remain explicit merge gates; they are not
falsely reported as already satisfied. If the PR is a draft and authorized work is
ready, mark it ready unless the user requested it remain a draft. For a
slice, first apply the [ready gate](#the-ready-gate). Reconfirm live state before merging under the applicable delivery authority.

## Merging through a merge queue

A repository merges through a queue when its `AGENTS.md` says so, or when the
base branch's rules include `merge_queue`:

```text
gh api repos/<owner>/<repo>/rules/branches/<base>
```

There the repository's merge command turns on auto-merge, and the pull request
enters the queue once it is eligible. The queue tests its own candidate, a
branch such as `gh-readonly-queue/<base>/pr-<number>-<sha>`, and merges the
pull request only when the required checks pass on that candidate.

- The command's warning that the queue sets the merge strategy is expected,
  and is not a failure.
- The queue's method wins over the one the command asked for, so
  `autoMergeRequest.mergeMethod` can name another method, and
  `autoMergeRequest` reads `null` once the pull request is in the queue.
  Neither means the merge was dropped.
- `gh pr view --json` has no queue field. Read the state with GraphQL:

```text
gh api graphql -F n=<number> -f o=<owner> -f r=<repo> -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){state mergeCommit{oid} isInMergeQueue mergeQueueEntry{position state} autoMergeRequest{mergeMethod}}}}'
```

| What the query returns | Report it as |
| --- | --- |
| `state: MERGED`, with a `mergeCommit` that is on the base branch | Merged, with the merge commit |
| `isInMergeQueue: true`, with a `mergeQueueEntry` | Queued, with its position |
| Open, no queue entry, `autoMergeRequest` set | Waiting to enter the queue, not queued |
| Open, no queue entry, no `autoMergeRequest` | Not queued: read [when the queue removes a pull request](#when-the-queue-removes-a-pull-request) |

### Queued is not merged

Green required checks on the head, and the host's notice that they passed, are
neither a merge nor the queue's verdict. The queue's own run on its candidate
decides: compare that run with the candidate's SHA, not with the head's. Only
`state: MERGED`, with the merge commit on the base branch, is a merge. Until
then the pull request is unmerged for any merge order, for the work that
depends on it, and in every report, which says "queued" or "waiting to enter
the queue", never "merged".

### When the queue removes a pull request

Read the current state first, with the query above. A pull request that is in
the queue now, or merged, was not removed, whatever an earlier event says, and
is not queued again. One that is open, out of the queue, and without auto-merge
was removed only when its timeline holds a `RemovedFromMergeQueueEvent` after
its last `AddedToMergeQueueEvent`:

```text
gh api graphql -F n=<number> -f o=<owner> -f r=<repo> -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){timelineItems(last:20,itemTypes:[ADDED_TO_MERGE_QUEUE_EVENT,REMOVED_FROM_MERGE_QUEUE_EVENT]){nodes{__typename ... on AddedToMergeQueueEvent{createdAt} ... on RemovedFromMergeQueueEvent{createdAt reason actor{login}}}}}}}'
```

A pull request that never entered the queue was not removed: merge it as
usual. For a removal, read the event's `reason` and act on it:

- **Removed by a person, or for a reason that names no failure:** treat it as
  a hold. Do not queue it again. Tell the user, and wait for their word.
- **A failing or timed-out check:** read the queue's run on the candidate. A
  failure the pull request causes goes to the branch's owner as a fix; in a
  repository with plans that is the slice's [one Git owner](#one-git-owner).
  A fix that changes behavior the user tested needs new testing and approval,
  under the slice's [merge policy](#the-merge-policy) when there is one. A
  failure that another entry in the same group caused, or an infrastructure
  failure or timeout that the run shows, needs no change.
- **A conflict with the base:** rebase, as
  [rebase only when needed](#rebase-only-when-needed) allows.
- **A reason with no run and no conflict to read:** it is not a failure to
  fix. Report it with the reason, and do not queue it again.

After a failing check or a conflict is fixed, or needed no change, queue the
pull request again with the same command, after the same live recheck that
comes before any merge. Queue the same head again at most once without a
change. A second removal for the same reason goes to the user with the
evidence. Once that one requeue without a change is used, any later removal
of the same head, for any reason, also goes to the user with the evidence. Do
not rebase only because the base moved.

## Selecting E2E journeys

Follow the repository's test guidance. For local verification, run its small
smoke set plus the journeys that exercise the change, including indirect
consumers. Run the combined set once on the integrated revision. A repository
can keep a small map from areas to specs. Use its build graph, when available,
to find affected apps and libraries, then use the map to find their journeys.

Keep the full CI suite for changes to shared auth, routing, contracts, fixtures,
or test configuration, and whenever impact is unmapped or uncertain. Keep full
coverage on the default branch before release. Before using selection to omit
PR tests, record what it would select while CI still runs the full suite.
Measure missed failures, how often the selection narrows the run, and time
saved on the required check. Change CI only when the evidence justifies it
and the repository authorizes the change.

## Runnable testing preparation

After opening or updating the PR, automatically start the repository's documented
local test or development stack from the feature worktree while CI runs when the
change has a runnable UI or service and the user has not said not to run it. Prepare
the user-facing test checklist at the same time: usually two to four brief actions
with expected results, without terminal or setup commands the agent can perform.
For local-only, no-push, or no-PR work, do this after the applicable local
verification; those limits block publication, not local hands-on testing. Starting
a local test stack is not deployment and grants no production mutation authority.

Use the repository's commands and discovered configuration, including dynamically
selected ports. Do not invent a generic launcher or assume a project, command, or
port. Before reusing a running stack, prove it belongs to the intended worktree and
revision and has the required UI and backend; preserve unknown processes. Start new
processes with a lifetime that survives the handoff, verify they remain alive, and
state their actual lifetime rather than promising persistence the tool cannot
provide. If a CI repair changes the revision, rebuild or restart the task-owned
stack as needed and prove it now serves that revision.

Record the URL, process and data ownership, served revision, health, and lifetime
in the [delivery checkpoint](delivery-checkpoint.md). On resume, reconcile those
fields with live evidence before reusing or stopping a process.

The human testing handoff requires green current-head CI and, when applicable,
a healthy stack serving that same revision. Local-only delivery uses its applicable
local verification instead of CI. Verify the complete URL and every required local backend with
appropriate HTTP, health, or browser checks before calling the branch ready. Give
the clickable URL and prepared checklist. Use safe local/fake data and credentials;
never exercise live billed providers or operator data merely as test evidence.

When the runnable surface includes a browser UI and the Chrome DevTools MCP is
available, use it for the applicable browser health check. Inspect only the page,
console, network, DOM or accessibility state, and screenshot evidence needed for
the changed behavior; capture a performance trace only when performance is in
scope. Use an isolated task-owned browser and fake or local application data, with
one browser owner. Preserve normal profiles and live sessions, and never bypass
authentication or another security boundary. If the MCP is unavailable, use an
existing repository-supported check and disclose the missing browser evidence.
Headless browser health does not mean a visible preview was opened for the user.

If startup or reachability fails, diagnose and repair bounded task-owned failures,
rerun affected verification and current-head CI when code changes, then retry. A
concrete environmental or authorization blocker is a blocked handoff, not a ready
handoff with commands for the user to run. Honor explicit no-run instructions. For
docs, metadata, libraries, and other changes with no applicable runnable surface,
give a focused walkthrough and do not invent a URL.

## Slice delivery in a repository with plans

This section applies only when the repository has `docs/plans.md`, the
[planning index](plan-format.md#when-the-plan-workflow-applies), and the work
delivers a slice of a plan in `docs/plans/`. In a repository without
`docs/plans.md`, nothing here applies: follow the sections above exactly as
written, even when the repository keeps Markdown plans somewhere else that look
like this format, and even when one of them says `on green`. Other pull
requests in a repository with plans also follow the sections above, with two
differences: the
[merge exceptions](#merge-exceptions) are checked for any pull request in a
repository with plans, because two of the three are not slice pull requests,
and a plan pull request follows
[plan pull request merge and watch](#plan-pull-request-merge-and-watch).

The [plan format](plan-format.md) defines slices, references, states, the
`Merge` field, the summary, "Promote", "Changes for members", and mockups. This
section says when each step happens. Commands, which checks are fast, the merge
command, and branch protection come from the repository's `AGENTS.md`. When it
names none, find the command in the repository or ask. A rule in the
repository's `AGENTS.md` wins over a default here. The
[direct slice merge safeguards](#merging-a-slice) are mandatory even
when the repository lists an older command.

### Shared slice pull requests

Apply this exception when the repository's `AGENTS.md` allows slices to share
a pull request and the build has recorded the group. Where the steps below refer to a
single slice, apply them to every recorded member. Use one branch, owner,
and PR. Apply eligibility, prerequisites, scope, acceptance checks, and
preview requirements to every slice. Run shared checks once against the
integrated revision and report the evidence for each slice.

Start the PR description with a contiguous `Slice: <ref>` line for each
member, in plan order. Put each member's summary where
[the summary of a merged slice](#the-summary-of-a-merged-slice) says, with the
same PR number for all, and keep each slice's recorded merge policy. Apply the
plan edit limits in [the ready gate](#the-ready-gate).

Apply the [merge policy](#the-merge-policy) to each member at every merge
recheck. Merge on green only when every member qualifies. If any member
requires testing or approval, obtain the outstanding testing and explicit
approval for the combined current revision before merging.

### Before starting

Read the slice from a freshly fetched default branch. Implementation is
authorized only when its `Status` is `authorized on <date>` or `in progress`. A
`proposed` slice is not permission to implement, whatever its `Merge` item
says: stop and ask. An `authorized on` line also starts nothing by itself:
[check what the user allowed](#what-a-merged-plan-authorizes) first.

- A slice that is `authorized on <date>` starts only when the repository's
  `plans ready` command lists it. A slice with a `Gates` item, or with a
  dependency that has not merged, is authorized but not ready: do not start it.
  Say what it waits on, and leave the gate for the user to clear. A dependency
  whose [summary waits for Finish](#the-summary-of-a-merged-slice) counts as
  merged as that section says.
- A slice that is `in progress`, in the plan or because its branch is pushed or
  its pull request is open, was already started. Resume it: find its branch and
  pull request before creating anything. A branch that holds only
  [your coordinator's claim](#claim-a-slice) is yours to start on.

Work on the slice's branch, as [branch names](plan-format.md#branch-names)
says: the branch this session's worktree is already on when its launcher or
the host gave it one, otherwise the branch named exactly `<plan>-<id>`, from
the remote when a claim already made it there.

### What a merged plan authorizes

Merging a plan pull request from planning authorizes the slices it adds or
materially changes, within the limits the user gave: `plan only`, `merge only`,
or a list of slices. It takes no status pull request. Planning writes
`authorized on <date>` for exactly those slices, and every other slice stays
`proposed`.

- **A limit after the last push.** Before the approval, planning pushes the
  narrower `Status` lines and asks about that head. With the approval or later,
  or with a merge made on the host, the session that holds the limit sends a
  [status pull request](#merge-exceptions) that sets each slice outside it back
  to `proposed`.
- **Nothing starts from the file alone.** A limit can exist only in the
  conversation. So a build starts an `authorized on` slice only on the user's
  own pick in its thread, or on a verified handoff: the merge commit is on the
  fetched default branch, and the planning conversation has been read for
  limits and merge policies. When that conversation is missing or cannot be
  read, ask the user. Nothing else answers for them.
- **Record it.** Write the merge commit, the exact slices and their policies to
  the [queue file](delivery-checkpoint.md#the-queue-file).

A follow-ups pull request is not a plan pull request from planning: its slices
stay `proposed`.

### Claim a slice

Before a coordinator launches a slice that has no branch or pull request, it
claims the slice by creating its branch on the remote. A claim holds across
machines.

1. Fetch with full history: `git fetch --prune origin`, or
   `git fetch --prune --unshallow origin` in a shallow clone.
2. On the fetched default branch, `plans status <plan>/<id>` shows, from
   confirmed history, the slice as `authorized on <date>` or as this thread's
   own pick, with no pushed branch under any prefix. Use the installed
   plugin's command when the pinned one reports no history. The host shows no
   open or merged pull request for it, by the leading `Slice:` lines or the
   head branch. Merged branches are deleted, so a free name proves nothing.
   When either check cannot be made, hold the slice.
3. Push the default branch's commit to the new name, with its full SHA:

```sh
git push --porcelain --force-with-lease=refs/heads/<plan>-<id>: origin <commit>:refs/heads/<plan>-<id>
```

Only a result line that starts with `*` and ends with `[new branch]` is a
claim. A line starting `=` means the branch already held that commit, although
Git reports success: it is someone else's claim. Any other result is no claim
either. The empty value after the colon allows only creation, so the push never
moves or overwrites a branch. Record the claimed commit, and never launch a
slice you did not claim or already own.

For a [shared pull request](#shared-slice-pull-requests), claim every member's
branch name, and hold the group when one fails. Delete the unused names after
the merge. When the run drops a slice before its branch holds work, release the
claim, which deletes the branch only while it still holds the claimed commit:

```sh
git push --porcelain --force-with-lease=refs/heads/<plan>-<id>:<claimed-commit> origin :refs/heads/<plan>-<id>
```

A branch with no pull request and no owner that the record or a thread can name
holds its slice until the user says whose it is. That includes this build's own
claim after its record is lost. Under local-only, no-push or no-PR limits,
or without a remote, make no claim and say that nothing holds the slice on
other machines.

### One Git owner

Each branch has one Git owner: whoever runs the slice. That is the thread or
session delivering it, or a subagent that a build launched in its own worktree.
The owner commits, pushes, opens and updates the pull request, and owns its CI
loop. Where the sections above say "the coordinator", read this owner. Nobody
else commits to the branch or pushes it. Edit-only workers under the owner
still never stage, commit, or push.

Owning the branch is not the same as merging it. When a build launched the
slice, the build coordinator checks the diff, verifies CI evidence and
merges it, so that it can keep its merge order. The slice merges its own pull
request only when no build launched it, or when the launch message hands it
the merge in so many words. A launch message that says nothing about the merge
leaves it with the coordinator.

### Draft pull request at the first commit

Open the slice's pull request as a draft at its first meaningful commit. CI
then runs early, pushed work survives a lost session, and the pull request
number is known. Its description holds, in this order:

1. `Slice: <ref>` as the first line, or the leading lines for a
   [shared slice pull request](#shared-slice-pull-requests).
2. The slice's "Changes for members" paragraph, when it has one, or when the
   work turns out to change something members already see. Whatever the
   slice's merge policy, the report of its merge repeats this paragraph.
3. The implementation plan, then the verification evidence as it arrives.
4. A "Promote" heading, as the plan format describes. It says "None" until
   there is a rule to list.

A repository that opts out of draft pull requests in its `AGENTS.md` follows
[without draft pull requests](#without-draft-pull-requests).

### Pushes at task boundaries

Push to a draft only at task boundaries, after the
[fast checks](#fast-checks-on-a-draft) pass: lint, type
checks, and the touched unit tests, or whatever the repository calls fast.
Never push on every save. A CI failure on a draft is information for the
slice's next task. Fix it there. Do not report it as a blocker or ask the user
about it; only a failure on a pull request marked ready is escalated.

### The ready gate

The gate is on marking the pull request ready, not on every push. Before
marking it ready, and before any push to a pull request already marked ready,
run the repository's full local checks: lint, type checks, unit tests, the
build, and the slow tests that cover the change. CI stays the source of truth
for the full slow suites.

Before the ready transition:

- **The summary.** Write it where
  [the summary of a merged slice](#the-summary-of-a-merged-slice) says, in the
  form [the plan format](plan-format.md#the-summary-a-slice-writes) gives.
- **Plan edits.** Keep them within the delivered sections and any edits the
  merged plan explicitly names for those slices. Apply each named edit only to
  the file and scope it names.
- **A rebase**, only when [one is needed](#rebase-only-when-needed).

Update "Promote" in the description, run the repository's `plans check`
command, and push to the draft what the draft does not yet hold. For a build, apply the
[draft review procedure](../skills/upshot-build/references/review-during-a-build.md)
to this head before marking it ready. On a shared PR resolve the review
disposition of every covered member first. If the candidate changes, verify
the new head and resolve the review on that head before proceeding.
Then mark the PR ready once (`gh pr ready <number>`) and observe current-head
CI. A later push that changes what shipped updates the summary with it.
Follow the merge hold procedure when a late finding requires it.

### The summary of a merged slice

Which rule applies depends on the repository's pinned `plans` command. A rule
in `AGENTS.md` wins.

| When | Where the summary goes |
| --- | --- |
| A build runs the slice, and the pinned command accepts [`--merged`](plan-format.md#delivery-history) | It stays in the pull request's description. The slice leaves its plan section and mockup alone, and the build's Finish pull request writes them once |
| Otherwise, including an older pin, a delivery outside a build, or when you cannot tell | The slice edits its own section before the ready transition: `Status` `merged in #N` with this pull request's number, the heading and field list kept, the text replaced by the summary and `Rules:`, and its mockup link and file removed. Copy the specification into the description first |

The rest of this section is the first rule.

- **The description** holds a "Summary" heading with the summary and its
  `Rules:` list, beside "Promote". A changed merge policy is quoted there too.
  Marking the slice ready then needs no extra commit.
- **At the merge recheck**, whoever runs it checks that text against the diff,
  has the owner correct what does not match, and saves it with the cleared
  commit in the
  [summary record](delivery-checkpoint.md#the-summary-record). A description
  edited after the merge changes nothing.
- **The merge message** keeps each `Slice: <ref>` line in a paragraph of its
  own, because history is now the only record of the delivery until Finish.
  Pass it with the merge command when the merge method would drop it. After the
  merge, `plans status <ref>` shows `merged, unconfirmed`. When it does not,
  send the Finish pull request for that slice at once.
- **A dependent slice** may start once the host confirms the merge and
  `plans ready --merged <ref>@<merge commit>` lists it. `build plan` takes the
  same option. Quote the saved `Rules:` in its prompt.
- **Finish writes only saved text**: into the slice's section, with
  `merged in #N` as confirmed on the host, a recorded `Merge` change, and the
  mockup removed. A build that stopped leaves this to the next build's Finish.
  A merged slice with no saved record goes, with its "Promote" rules, in a
  separate pull request that waits for the user's approval.

### Rebase only when needed

Every rebase reruns CI. Do not rebase or update the branch only because the
base moved. Rebase only when the host reports a conflict with the base, or when
the slice needs code that merged ahead of it. Do it once, in the push that
marks the pull request ready when that is still ahead, keep both sides'
behavior, and rerun the affected local checks. Push the rebased branch with
`--force-with-lease`, which is allowed only because the branch has one Git
owner.

### The merge policy

A slice's merge policy has one answer, found in this order:

1. **The user's own direct words**, when they are later than the plan's
   `Merge` item and name this slice or its build. They win in either
   direction: `on green` can become `after testing`, and the reverse.
2. **The slice's `Merge` item on the freshly fetched default branch.**
3. **Neither:** `after testing`.

The pull request's own branch is never evidence of the policy, and green CI
never implies `on green`.

Merging a plan confirms the policies its `Merge` items
[propose](plan-format.md#merge). Words the user gave with that approval count as
later than the items. A missing item always means `after testing`.

Record a change the user makes. The slice's pull request quotes the user's
words with their date in its description, and the item changes where
[the summary](#the-summary-of-a-merged-slice) is written: in the slice's next
push, or by Finish. Until the default branch holds it, a merge may rely on the
user's words only when the agent that merges has read those words itself.

Another agent's relay alone never changes a policy. A message that says the
user changed it carries that decision and does not make it: check it where
[messages between threads](threads.md#messages-between-threads) says a
decision can be recorded, and read the user's words there yourself. Until
then, hold any merge, and do not loosen the policy on the relay.

### Merge exceptions

Merge normally needs the user's testing and explicit approval of the revision;
[delivery authority](#delivery-authority) also covers the narrowly eligible
explicit combined pin update. In a
repository with plans, three kinds of pull request instead merge once every
required check has passed on the current head, because each records an approval
the user already gave:

1. **A status pull request** that only records the user's pick of `proposed`
   slices, as `authorized on <date>` with each slice's `Merge` policy, or only
   sets slices outside a limit they gave back to `proposed`. Their words are
   its approval, whatever policies the slices carry. A repository whose
   `AGENTS.md` says a pick is recorded as `in progress` keeps that.
2. **A slice pull request whose [merge policy](#the-merge-policy) is
   `on green`.** That policy records the user's approval. Apply the
   [slice merge recheck](#merging-a-slice) even when every member qualifies.
   A slice whose
   [required review did not run](../skills/upshot-build/references/review-during-a-build.md#a-slice-with-a-risk)
   waits for the user despite it.
   A slice whose policy is `after testing`, or that has none, waits for the user.
3. **A build's Finish pull request** that only promotes rules flagged under
   "Promote" in merged slice pull requests, taken from the
   [saved record](#the-summary-of-a-merged-slice) where the summary waits for
   Finish, updates plan status, resets slices
   that were not built, and writes each merged slice's
   [saved summary](#the-summary-of-a-merged-slice), its `merged in #N`, its
   saved `Merge` change and its mockup's removal. It records what already
   merged.

These limits hold for all three:

- The whole diff must fit the exception. A pull request that holds anything
  beyond what its exception describes needs approval like any other.
- An exception removes only the wait for approval. Every required check still
  passes on the current head, the merge uses the repository's own method, and
  protection is never bypassed.
- An exception covers that one merge. Deployment, a release, and other
  repositories need their own authorization.
- A later instruction from the user to hold the merge wins, and so do explicit
  local-only, no-push, and no-PR limits.
- "Changes for members" does not hold an `on green` merge. The callout stays at
  the top of the description, and the merge report repeats it.

When an exception applies, do not ask the user whether to merge.
[Whoever merges](#one-git-owner) does it, confirms that the host reports the
pull request merged, and reports its URL, the merge commit, and any "Changes
for members". A build-launched slice reports the cleared full SHA at
readiness while CI runs, then watches CI and owns repairs. The coordinator
merges unless the launch prompt explicitly handed the slice the merge.

The testing handoff for an `after testing` slice still requires a ready PR
with green current-head CI and the checklist. Merge only after the user
tests and approves that revision. Delivery outside a build continues to
green CI before handoff.

### Merging a slice

The [merge owner](#one-git-owner) runs the
[Build recheck](../skills/upshot-build/references/monitor-slices.md#recheck-immediately-before-every-merge)
before each submission. Use [current revision evidence](#observe-the-current-revision)
for **every applicable check** on the cleared head. Require the full ready
run under [which run counts](#which-run-counts) and account for
[skips](#skipped-required-checks). A draft pass on the same SHA cannot
replace it. A failure or unreplaced cancellation blocks the merge.

For a [merge queue](#merging-through-a-merge-queue), follow the queue
procedure. The following safeguards apply to **direct merges**:

- The host must enforce the full cleared head SHA. Never enable native
  auto-merge or bypass protection. Confirm auto-merge is off. If it is
  already armed, stop and alert the user immediately.
- Keep the repository's merge method and compatible options. Drop `--auto`
  and add the head condition. For example, change
  `gh pr merge <number> --squash --auto` to
  `gh pr merge <number> --squash --match-head-commit <sha>`. In T3 Code
  set `expectedHeadSha` to the cleared SHA and `auto` to `false` on
  `pull_request_merge`.
- If repository policy forbids a safe direct merge or the host cannot
  enforce the SHA, stop, explain the limitation to the user and leave the
  merge to them. Otherwise submit once. On mismatch, stop and check the
  new revision from the beginning. Never substitute the latest head in a retry.

Any session hearing a hold, pause or withdrawal of permission stops its own
submission, alerts the merge owner at once and follows
[a hold on a direct merge](#a-hold-on-a-direct-merge).

After an uncertain submission, establish the outcome on the host before
any retry. While it is unknown, stop. Confirm the merged PR and verify its
merge commit on the freshly fetched default branch before advancing.

### Plan pull request merge and watch

A plan pull request in a repository with plans is not one of the
[merge exceptions](#merge-exceptions). Its merge and watch behavior follows
four rules:

1. **Before any plan pull request merge: observe every applicable check on the
   current head, and never enable premature host `--auto`.** This gate applies
   to **every** plan pull request merge—both explicit approval in chat (rule 2)
   and explicit `auto-merge on green` (rule 3):
   - **Never enable premature host `--auto`** while checks are still pending if
     doing so could merge before non-required checks expected by repository
     instructions (such as an `npx` check named in `AGENTS.md`) have passed.
   - **Observe every applicable current-revision check**—every required check
     plus every additional check expected by `AGENTS.md` or checked-in
     workflows, following
     [observe the current revision](#observe-the-current-revision),
     [which run counts](#which-run-counts), and
     [skipped required checks](#skipped-required-checks)—passing on the current
     head (`headRefOid` equals the intended local `HEAD`). Never run a merge
     command while any applicable check is pending, missing, failing, or has an
     unexplained skip.
   - Immediately before running the repository's own merge command (without
     bypassing branch protection), re-read the pull request head and verify
     every applicable check has passed on that exact head. When the base branch
     merges through a queue, follow
     [merging through a merge queue](#merging-through-a-merge-queue) until the
     host reports `state: MERGED` with the merge commit on the base branch.
2. **Default: user review and explicit approval.** Always ask for user review
   and explicit approval of the exact head revision before merging a plan pull
   request. Never proactively offer, suggest, or prompt for auto-merge on a
   plan pull request. Before merging after approval in chat, re-read the pull
   request head:
   - If the head moved since the user approved it, get the new head green, show
     what changed, and ask again.
   - If the head has not moved but any applicable check (required or expected by
     `AGENTS.md`, such as `npx`) is still pending on that head, wait without
     enabling premature host `--auto` until every applicable check passes on
     that head, re-confirm the head did not move, and then merge—or report and
     pause if any applicable check fails, is missing, or has an unexplained
     skip.
3. **Explicit user `auto-merge on green` with safety valve.** Honor an explicit
   user instruction to `auto-merge on green` for the plan pull request (given
   upfront or while checks are running), unless a later hold or explicit
   `local-only`, `no-push`, or `no-PR` limit overrides it. In addition to
   rule 1:
   - **Check the safety valve before merging:** verify that every applicable
     current-revision check has passed on the current head and that
     [planner-owned triage](cross-provider-review.md#planner-owned-triage)
     leaves zero unresolved product, scope, or security/privacy escalations
     (either no adversary review ran, triage escalated zero items, or the user
     explicitly resolved every escalation on the current revision). If any
     product, scope, or security/privacy escalation remains unresolved, or if
     any applicable check fails, is missing, or has an unexplained skip,
     **pause auto-merge and escalate to the user** with the pull request URL,
     current head SHA, and the exact unresolved escalation or failing check
     evidence.
   - Only when rule 1 and the safety valve are both satisfied, issue the
     repository's own merge command without bypassing branch protection.
4. **Watch for merge without polling, then verify on the default branch.**
   After opening the plan pull request (and while waiting for checks or for the
   user to review and merge on the host or approve in chat), watch the pull
   request for merge or closure using the harness's pull request watch
   capability (such as `watch_pull_request` when present in the live tool
   schema; check deferred tool search before calling it absent). When no pull
   request watch capability is present, wait for the user's reply or merge
   confirmation in chat—never use sleep loops, repeated short waits,
   `gh --watch`, or scheduled polling jobs.
   - **Confirmed merge:** A watch notification, host notice, or chat claim is
     evidence to verify, not proof. Before launching any post-merge build
     handoff, confirm the host reports `state: MERGED` with a `mergeCommit`
     SHA, fetch the default branch, verify that exact merge commit is present
     on the freshly fetched default branch, and confirm `plans check` passes
     there.
   - **Closed without merge:** When the plan pull request closes without
     merging (`state: CLOSED`, with no merge commit on the default branch),
     authorize nothing, launch no build, report the closure, and settle.

## Particular cases in slice delivery

Read a section here when its case arises.

### Without draft pull requests

A repository opts out of draft pull requests in its `AGENTS.md`. Then the
order is:

1. Finish and verify the work and pass the [ready gate](#the-ready-gate)'s
   local checks. For a build, resolve the applicable
   [review of the finished diff](../skills/upshot-build/references/review-during-a-build.md#review-the-draft-in-the-slice-session)
   on that exact SHA before opening the PR. Then open it as ready.
2. Add "Promote" to the description, and put
   [the summary](#the-summary-of-a-merged-slice) where that section says. When
   it goes in the plan, make one bookkeeping push with it, `merged in #N` and
   any mockup removal, and verify that only this delivery bookkeeping changed
   between the reviewed and pushed SHAs.
3. Report the cleared head at readiness in a build. Verify current-head CI
   before handing off for testing or merging.

The rest of [the draft rules](#draft-pull-request-at-the-first-commit) still
applies.

### Fast checks on a draft

Recommend configuring pull-request CI so drafts run only fast checks (lint,
types, and unit tests) while slow suites wait until the pull request is marked
ready (`ready_for_review`), with a concurrency group that cancels a replaced
pull-request run. On a draft, give the final gate jobs separate non-required
names (such as `draft (ubuntu-latest)`) instead of skipping or passing them
under the required check names: a draft and its ready run share one commit, so
a skip or fast pass under a required name could let the pull request merge
before the full ready run ends. Finish review, fixes, and the affected local
journeys on the draft, then mark the pull request ready once.

### A hold on a direct merge

Any session hearing a hold, pause or withdrawal
of permission stops its own submission and immediately alerts the merge
owner. Where supported and permitted, return each affected ready PR to
draft (`gh pr ready <number> --undo` or `pull_request_update` with
`ready: false`). Read back the PR. Report the hold as unconfirmed until
the host confirms the open draft, including when conversion is unavailable.
Keep the local hold either way. If a merge was in flight, reconcile which
operation took effect and report it. Resolve the hold before restoring
ready status, then require fresh full ready CI and a new recheck.
