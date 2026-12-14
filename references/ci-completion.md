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
approval of the exact revision. The only exceptions are the three
[merge exceptions](#merge-exceptions), which exist only in a repository with
plans. Missing remote access, credentials, or usable CI is
a concrete blocker to green-PR delivery, not a successful local handoff.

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
   merge-ref SHA naively to the source head SHA.
4. Wait on supported check notifications or bounded watches, using the progress
   guidance below. Re-read the PR head after completion. A new push, base update,
   or changed merge candidate invalidates prior applicable evidence.

Queued, in-progress, cancelled, timed-out, missing, and failed checks are not passes.
A skipped or neutral required check requires investigation. An optional conditional
check may be legitimately inapplicable; verify and state why. An empty check list
does not prove green CI. If the repository has no CI, state that explicitly and
resolve the requested CI requirement rather than inventing success. If permissions
hide rules or checks, disclose the evidence limit and resolve it before claiming
all required checks passed.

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
ready, mark it ready unless the user requested it remain a draft. Reconfirm live
state before merging after hands-on testing and explicit approval.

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

For PR delivery, final handoff requires green current-head CI and, when applicable,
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
requests in a repository with plans also follow the sections above, with one
difference: the
[merge exceptions](#merge-exceptions) are checked for any pull request in a
repository with plans, because two of the three are not slice pull requests.

The [plan format](plan-format.md) defines slices, references, states, the
`Merge` field, the summary, "Promote", "Changes for members", and mockups. This
section says when each step happens. Commands, which checks are fast, the merge
command, and branch protection come from the repository's `AGENTS.md`. When it
names none, find the command in the repository or ask. A rule in the
repository's `AGENTS.md` wins over a default here.

### Before starting

Read the slice from a freshly fetched default branch. Implementation is
authorized only when its `Status` is `authorized on <date>` or `in progress`. A
`proposed` slice is not permission to implement, whatever its `Merge` item
says: stop and ask.

- A slice that is `authorized on <date>` starts only when the repository's
  `plans ready` command lists it. A slice with a `Gates` item, or with a
  dependency that has not merged, is authorized but not ready: do not start it.
  Say what it waits on, and leave the gate for the user to clear.
- A slice that is `in progress` was already picked and started. Resume it:
  find its branch and pull request before creating anything.

Work on the slice's branch, as [branch names](plan-format.md#branch-names)
says: the branch this session's worktree is already on when its launcher or
the host gave it one, otherwise a new branch named exactly `<plan>-<id>`.

### One Git owner

Each branch has one Git owner: whoever runs the slice. That is the thread or
session delivering it, or a subagent that a build launched in its own worktree.
The owner commits, pushes, opens and updates the pull request, and owns its CI
loop. Where the sections above say "the coordinator", read this owner. Nobody
else commits to the branch or pushes it. Edit-only workers under the owner
still never stage, commit, or push.

Owning the branch is not the same as merging it. When a build launched the
slice, the build coordinator checks the diff, watches the pull request, and
merges it, so that it can keep its merge order. The slice merges its own pull
request only when no build launched it, or when the launch message hands it
the merge in so many words. A launch message that says nothing about the merge
leaves it with the coordinator.

### Draft pull request at the first commit

Open the slice's pull request as a draft at its first meaningful commit. CI
then runs early, pushed work survives a lost session, and the pull request
number is known. Its description holds, in this order:

1. `Slice: <ref>` as the first line.
2. The slice's "Changes for members" paragraph, when it has one, or when the
   work turns out to change something members already see. Whatever the
   slice's merge policy, the report of its merge repeats this paragraph.
3. The implementation plan, then the verification evidence as it arrives.
4. A "Promote" heading, as the plan format describes. It says "None" until
   there is a rule to list.

A repository opts out of draft pull requests in its `AGENTS.md`. Then the
order is:

1. Finish and verify the work, pass the [ready gate](#the-ready-gate)'s local
   checks, and open the pull request, not as a draft. Its number now exists.
2. Make one follow-up push that carries what the ready push would: the summary
   with `merged in #N`, the mockup removal, and "Promote" in the description.
3. Get that push green. Until it is, the pull request is not ready: no testing
   handoff and no merge.

The rest of this section still applies.

### Pushes at task boundaries

Push to a draft only at task boundaries, after the fast checks pass: lint, type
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

The push that marks the pull request ready carries all of this:

- **The summary.** The slice's own section, edited as
  [the plan format](plan-format.md#the-summary-a-slice-writes) describes:
  `Status` set to `merged in #N` with this pull request's number, the heading
  and field list kept, and the text replaced by the summary and its `Rules:`
  list. Copy the specification into the pull request's description first.
  Change nothing else in the plan: no other slice, no shared section, and not
  the plan's own status. Change this slice's `Merge` item only to record the
  user's own words, as [the merge policy](#the-merge-policy) describes.
- **The mockup.** When the slice has one, drop every link to it from the
  section and delete the file `docs/plans/mockups/<plan>/<slice-id>.html`. Git
  history keeps it.
- **A rebase**, only when [one is needed](#rebase-only-when-needed).

Update "Promote" in the description, run the repository's `plans check`
command, push, and mark the pull request ready (`gh pr ready <number>`). Then
observe the current head as described above. A later push that changes what
shipped updates the summary in the same push.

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

Record a change the user makes. The slice's own pull request sets its `Merge`
item to the new policy in its next push, and its description quotes the user's
words with their date. The record reaches the default branch when that pull
request merges. Before then, a merge may rely on the user's words only when
the agent that merges has read those words itself.

Another agent's relay alone never changes a policy. A message that says the
user changed it carries that decision and does not make it: check it where
[messages between threads](threads.md#messages-between-threads) says a
decision can be recorded, and read the user's words there yourself. Until
then, hold any merge, and do not loosen the policy on the relay.

### Merge exceptions

Merge needs the user's testing and explicit approval of the revision. In a
repository with plans, three kinds of pull request instead merge once every
required check has passed on the current head, because each records an approval
the user already gave:

1. **A status pull request** that only marks the slices the user picked for a
   build `in progress`, with each slice's `Merge` policy. The pick is its
   approval, whatever policies the slices carry.
2. **A slice pull request whose [merge policy](#the-merge-policy) is
   `on green`.** That policy records the user's approval. A slice whose policy
   is `after testing`, or that has none, waits for the user.
3. **A build's Finish pull request** that only promotes rules flagged under
   "Promote" in merged slice pull requests, updates plan status, and resets
   slices that were not built. It records what already merged.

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
for members". A slice that a build launched stops at its green, ready pull
request and reports to the build coordinator, which merges, unless the launch
message handed the slice the merge in so many words.

A slice whose policy is `after testing` stops at the testing handoff: a ready
pull request, green on its current head, with the checklist. It merges only
after the user tests that revision and approves it.
