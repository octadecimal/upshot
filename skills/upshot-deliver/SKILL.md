---
name: upshot-deliver
description: Finish an existing development branch through verification, review, an open PR, and passing CI before handing it to the user for testing. Also use to resume CI repair or complete an approved post-test merge.
---

# Upshot Deliver

Own delivery until the PR is ready for human testing, or report a concrete blocker.
Apply the [continuation check](../../references/continuation.md) before ending a
coordinator turn. Continue authorized review, repair, runtime preparation, and CI
work; stop at the actual human testing/approval boundary, not a phase transition.
Use this independently on existing work or after Upshot Plan. Do not repeat planning
unless the work exposes a material scope or design decision. When that happens,
read the routing guide and have the planner own the replan: plan directly if the
coordinator runs on the provider's planner model, or automatically dispatch/reuse
a read-only planner. Preserve the existing
mode and authorization boundary; return material scope changes to the user.
This skill authorizes bounded delegation with model selection; read
[model routing](../../references/model-routing.md) before any repair edit, and
choose each repair worker as [route one assignment](../../references/model-routing.md#route-one-assignment)
describes. A slice owner that a build launched at a worker tier repairs its own
slice and reads no routing page to do it, as
[upshot-start](../upshot-start/SKILL.md) says.

The coordinator is the only integration owner. Follow project instructions for
worktrees, commits, verification, merge method, and runtime safety. Derive repository
paths and the default/base branch from the actual repository; never assume Mesh,
`main`, `master`, ports, startup commands, or a billing provider.

**With plans.** A repository that has `docs/plans.md` keeps plans, and
a slice of a plan is delivered under
[slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans).
Check for the file once, at the start. When it exists and the work is a slice,
read that section, and apply each paragraph below marked "With plans". There
the integration owner is the branch's one Git owner: whoever runs the slice.
Without `docs/plans.md`, or for work that is not a slice, skip every such
paragraph and follow the rest of this skill unchanged: such work is verified
first, pushed once, and then opened as a pull request, in every repository.

If you talk directly with the member, run `upshot inbox ask` before asking in
chat. [Record the action](../../references/dashboard-inbox.md#record-an-action-request)
at the hands-on testing and approval handoffs for the exact tested revision.
Run `upshot inbox take` when you continue. Reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume, and before a handoff, cancellation or finish.
The first ask reports when the dashboard is unavailable. Read the
[dashboard inbox guidance](../../references/dashboard-inbox.md)
before your first question.

When a build assigns multiple slices to this owner, apply the
[shared PR rules](../../references/ci-completion.md#shared-slice-pull-requests)
to the steps below and use one delivery checkpoint for the branch.

## 1. Establish scope and authority

Inspect repository root, primary checkout, linked worktrees, current branch, working
tree, remote, intended diff, and any matching PR. Confirm the requested branch and
PR belong together. Preserve unrelated edits; if ownership is unclear, stop that
mutation and resolve it. Never discard changes or force-push to simplify completion.

Read [delivery authority and CI completion](../../references/ci-completion.md).
An explicit implementation request, approval of a concrete implementation plan,
or explicit request to prepare a PR covers normal verification, intended commits,
push, PR creation/update, and CI fixes. An explicit Upshot Deliver invocation also
covers those actions when its PR scope is known. Do not add a separate publication
approval gate. Automatic skill selection, design approval, and a hands-on-testing
request by itself do not grant that authority. Honor earlier explicit local-only,
no-push, or no-PR instructions. If implementation or PR authority is genuinely
absent, finish only already-authorized local work and ask for the concrete missing
decision.

Apply [delivery authority](../../references/ci-completion.md#delivery-authority)
to determine whether this revision needs the user's testing and merge approval,
including the narrowly eligible explicit combined pin update with or without
plans. Early implementation approval, green CI, agent browser tests, and
silence alone are insufficient. Preserve the worktree while waiting.

**With plans.** Read the slice on a freshly fetched default branch: its
reference, its `Status`, and its `Merge` item. A slice that is not `authorized
on <date>` or `in progress` is not authorized, and an authorized slice starts
only when the repository's `plans ready` command lists it. The line alone
[starts nothing](../../references/ci-completion.md#what-a-merged-plan-authorizes).
Also check the three
[merge exceptions](../../references/ci-completion.md#merge-exceptions), stated
there and nowhere else. Check their limits there before relying on one.

For an authorized slice running in its own thread, align that thread's title
with the exact title in its launch prompt, following
[titles](../../references/threads.md#titles). A manually started slice derives
its title from the plan and slice there. Rename only when available and needed;
manual title regeneration remains an operator action.

Respect explicit alternative endpoints. For **local-only**, verify and leave the
intended changes or authorized commits locally; do not create a PR. For **keep as
is**, report branch/worktree, remaining verification, and how to resume, then
preserve everything. For **abandon/discard**, first inspect the exact branch,
worktree, untracked files, and unmerged commits. Describe precisely what would be
lost and obtain explicit authorization covering those items before deletion;
preserve unrelated or ambiguously owned work. A request to stop working alone
does not authorize discarding it. For closure without merge, abandonment or
completion without a PR, apply [preview release](../../references/delivery-checkpoint.md#release-the-preview)
when all consumers have released the preview. Preserve files and refs. A pause
or handoff keeps the preview available. Separately authorized discard still
requires preview release and [file removal checks](../../references/delivery-checkpoint.md#gate-file-removal)
before deleting anything. An explicitly requested local integration still
requires hands-on testing and explicit approval of the revision, relevant local
checks, and repository merge rules; never claim absent CI passed. Do not offer a
mandatory menu when the user's chosen endpoint is already clear.

### Validated design defaults

When the work relies on a default supported by feasibility evidence, read the
decision and its checks before implementing or repairing the affected path.
Flag a proposed reversal to the coordinator with the decision it would change
and what prompted the change. Retain the default while the proposal is evaluated
and continue unaffected work. Use existing authorization to run in-scope
comparisons of the proposed and actual baseline paths with the same representative
inputs, environment and success measures. Before replacing the default, have the
current decision owner decide within their authority and record the results,
tradeoffs and decision in the checkpoint or an in-scope plan section. Summarize
that evidence and decision in the existing PR description within the permitted
disclosure scope. Include any rule that follows in `Promote` where it applies.
Apply the current merge policy to the resulting change.

## 2. Verify and prepare the PR

For an existing linked checkout, follow the
[worktree cleanup setup](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
before installing, compiling or running verification that creates outputs.

Review the complete intended diff and intended untracked files. Confirm acceptance
criteria and appropriate tests; review substantial risks independently. For fixes
you make here, reproduce the failure before changing behavior, then verify the fix.
Use fresh local verification tied to the current contents. Reuse existing evidence
when the relevant contents and environment have not changed; rerun affected checks
after subsequent edits. Do not claim retrospective TDD for inherited code.

For browser changes, apply [E2E selection](../../references/ci-completion.md#selecting-e2e-journeys)
to local verification and preserve the repository's CI coverage.

Reconcile the result against the original user request and later explicit scope
decisions. A completed plan can still omit requested behavior; finish that
authorized work before handoff and record the coverage in the checkpoint.
Use [verification by claim](../upshot-verify/SKILL.md#evidence-by-claim) to
report functionality, design fidelity and product quality when they apply.

Stage explicit intended paths, inspect the staged diff, and commit using repository
conventions. Push normally. Create or update the matching PR against the verified
base. Its title and body describe the final problem, behavior, validation, and
material limits. Include visual evidence for UI changes when project policy calls
for it. Verify the PR's URL, head, base, and open state after publication.

**With plans.** Do not wait for finished work to publish. Open the PR as a draft
at the first meaningful commit, unless the repository's `AGENTS.md` opts out,
with the leading slice reference lines specified by the
[delivery rules](../../references/ci-completion.md#draft-pull-request-at-the-first-commit)
and any "Changes for members" callout next. Push at task boundaries after the repository's fast
checks. The [slice delivery section](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
gives the description's order and the push rule.

For a slice, [publish its pull request association](../../references/routed-assignments.md#publish-slice-pull-requests)
on open, change or resume, and withdraw it on closure or loss of evidence.
Reuse the build's run UUID for all its updates.

## 3. Own the CI loop

**With plans.** For a build-launched slice, complete the
[ready gate](../../references/ci-completion.md#the-ready-gate) and follow the
[slice prompt's handoff](../upshot-build/references/slice-prompt.md#parts-in-order).
Report the cleared head at readiness, then observe its CI or resume on the
coordinator's CI failure notification when your host cannot receive PR events.

Read [CI evidence and repair](../../references/ci-completion.md). Discover expected
checks from workflows, repository rules, and project guidance. Observe checks for
the current PR revision. While they run, follow the runnable testing preparation in
[CI completion](../../references/ci-completion.md). Before starting or restarting
the applicable documented stack from the feature worktree, verify a reachable,
instance-specific stop route and its scope under
[task preview lifetime](../../references/delivery-checkpoint.md#before-launch-and-at-handoff).
Prepare a brief user checklist. Diagnose CI
failures and, unless the routing guide's tiny-edit exception applies, dispatch or
reuse one cheaper capable edit-only worker for each routine repair, including its focused RED/GREEN check; send follow-up fixes to that same
worker. The coordinator reviews, integrates, validates, pushes, and observes again.
Before a repair rebuild, follow the
[recorded reopen and seal procedure](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).
After a repair changes the revision, rebuild or restart the task-owned stack as
needed and verify it serves the new head. Pending CI is ongoing work, not a handoff
to the user.

On both initial delivery and resume, sample CI status, then prepare or repair the
authorized stack before entering a blocking CI watch. Do not put "wait until CI
finishes" ahead of stack preparation in the action sequence.

Do not disable tests, loosen assertions, bypass protection, or edit workflows merely
to obtain green status. Legitimate test/workflow fixes need evidence that the
requirement remains covered. External outages, missing credentials, required human
review, or out-of-scope changes can be genuine blockers. Explain the exact blocker
and completed evidence; do not present an unverified PR as ready.

**With plans.** A CI failure on a draft is information for the slice's next
task: fix it there, and do not report it as a blocker. Do not rebase because
the base moved; rebase only for a conflict or for code the slice needs.

## 4. Handoff for hands-on testing

Carry the [cleanup checkpoint](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
through handoff. Before giving up control of a recorded tree, follow its
release step or identify the owner and consumers still holding it.

Once expected checks pass for the current revision and no relevant checks remain
pending or failed, verify the applicable prepared stack is healthy and serves that
same revision before asking the user to test. A local-only boundary suppresses
publication, not local testing; an explicit no-run instruction suppresses startup.
Then report:

- PR URL, head revision, and linked CI results.
- What changed, local verification, and any unverified behavior.
- A brief checklist, usually two to four user actions with expected results and no
  terminal or setup commands.
- Preserved branch/worktree and the verified runtime URL, health, and true process
  lifetime when a stack applies.

Keep the preview available and confirm the lifetime owner can still reach its
[verified stop route](../../references/delivery-checkpoint.md#before-launch-and-at-handoff).
A startup failure requires bounded diagnosis and repair or a concrete blocked
handoff. For docs or metadata changes,
provide a file/behavior walkthrough instead of a URL.

When testing is required, stop at this human testing boundary. Keep progress updates separate from requests
for intervention: ordinary CI failures belong to the agent until fixed or blocked.

**With plans.** Follow the
[ready gate](../../references/ci-completion.md#the-ready-gate), then verify
that the ready PR's current head passed CI. A build-launched slice follows
step 3 for its ready handoff. What happens next depends on the slice's
[merge policy](../../references/ci-completion.md#the-merge-policy), which
that section alone defines:

- `after testing`, or no policy: give the handoff above and stop for the
  user's testing.
- `on green`, within the limits of the [merge exceptions](../../references/ci-completion.md#merge-exceptions):
  there is no testing handoff. Continue to step 5 without asking.

## 5. Merge with the applicable authority

Apply [delivery authority](../../references/ci-completion.md#delivery-authority)
before merging, including for an eligible explicit combined pin update in a
repository with or without plans. When testing is required, verify that the tested
and approved revision is still current. If subsequent code
changes invalidate the user's testing, return to the testing handoff. Recheck CI,
review requirements, mergeability, and base freshness under repository policy.
Merge using the project's method only after these gates are satisfied. Confirm
the remote reports the PR merged before post-merge cleanup. When the base branch merges
through a queue, the merge command only queues the PR: follow
[merging through a merge queue](../../references/ci-completion.md#merging-through-a-merge-queue)
until the host reports it merged or removed.

**With plans.** When a [merge exception](../../references/ci-completion.md#merge-exceptions)
applies, the approval it records stands in for the post-test approval, so do not
ask for one. Confirm the exception's limits and verify that every required
check passed on the current head.
For every slice, [whoever merges](../../references/ci-completion.md#one-git-owner)
follows [merging a slice](../../references/ci-completion.md#merging-a-slice),
including every applicable check in the full ready run on the cleared head.
When a build launched the slice, use the ready handoff in step 3. The
coordinator verifies CI and merges unless the launch message handed you the merge.

**With plans.** Whatever the policy, the report of a slice's merge gives the
PR, the merge commit, and the slice's "Changes for members" when it has any. An
`after testing` merge repeats the callout too.

Synchronize the primary checkout only when its state allows a safe fast-forward.
Complete the shared
[worktree cleanup procedure](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
and report its result or blockers. Never switch an active test stack onto a removed
worktree. Restart from the primary checkout only when required and authorized by
the repository's completion procedure or the user. Report exact leftovers and
failures; a Windows directory lock is not permission for forced deletion.

## 6. Reconcile the plan after a merge

**With plans only.** Once the host reports the merge, fetch the default branch
and read the plan there. Where
[the summary waits for Finish](../../references/ci-completion.md#the-summary-of-a-merged-slice),
the build writes the slice's section, so change nothing for it here. Otherwise
the slice's pull request already set its status and wrote its summary, so
usually nothing is left. Check anyway:

- The slice's `Status` names every pull request that delivered it.
- Its section holds a summary, not its full text, and its mockup is gone.
- Whether the plan as a whole changed state, for example to `complete`.
- Whether the work confirmed a decision or showed a follow-up. A follow-up
  becomes a `proposed` slice with the next unused id. Never authorize it
  yourself.

Record only what the host and the default branch show. Put any edit this
needs in a separate docs-only pull request, checked with the repository's
`plans check` command. Never add it to a head the user already tested, which
would undo their testing. That pull request needs the user's approval like any
other. It merges without it only when its whole diff fits one of the
[merge exceptions](../../references/ci-completion.md#merge-exceptions); a
new follow-up slice or a newly recorded decision does not fit. When a build
coordinator launched the slice, report what needs reconciling to it instead of
opening the pull request.

Maintain the [delivery checkpoint](../../references/delivery-checkpoint.md)
established by Upshot Plan, or create it for standalone completion. Record runtime
ownership, data source, verified URL, served revision, CI evidence, and next action.
Reconcile live Git/GitHub and runtime evidence before reuse on resume.
