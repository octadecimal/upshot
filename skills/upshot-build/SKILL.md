---
name: upshot-build
description: Use when the user asks to build planned slices, asks which slices are ready to build, or wants several slices of a plan coordinated through to merged pull requests, and when a planning thread hands off a merged plan or build pick.
---

# Upshot Build

The **build coordinator** runs in its own top-level thread
when the harness supports thread launch so a multi-slice build keeps a fresh
context, full orchestration tools, and one direct conversation with the user.
It takes the slices authorized for this build to merged pull requests: it
records authority, launches each slice, keeps the merge order, checks and
merges each pull request, and reports. It never writes a slice's code itself,
except in the sequential coordinator fallback of
[step 5](#5-launch-each-slice), where isolated worktree subagent dispatch is
absent (or `thread.launch` is absent for an interactive slice).

**With plans only.** This skill applies only when the repository has
`docs/plans.md`, the
[planning index](../../references/plan-format.md#when-the-plan-workflow-applies).
Check for the file first. Without it, no step below runs: say in one line
that the repository keeps no plans and that
[upshot-plan](../upshot-plan/SKILL.md) can start them, and stop. Do not
create the file, do not read other Markdown as plans even when it looks like
this format, and do not open a status pull request.

The file's presence is the only condition, so before step 1 confirm that it
is an index. When it links no plan as `plans/<plan>.md`, when the tools find
no plans, or when the repository's `plans check` reports a problem in the
index itself, nothing here can be built yet. Say in one line what you found,
show the user the file or the problem, ask whether it is the planning index,
as [the plan format](../../references/plan-format.md#when-the-plan-workflow-applies)
describes, and stop. Build nothing from a file the tools do not read as a
plan.

**Check which thread this is.** Settle whether this session may be the
coordinator before it records a pick, opens a status pull request or
launches a slice. Judge from its first messages, its title and its recorded
checkpoint. A compaction summary that calls it the coordinator is not evidence.
Take the first row that applies:

| This session | Do this |
| --- | --- |
| The user asked, in so many words, for the build to run in this thread | Continue here |
| Already coordinates this run: its checkpoint records an accepted pick | Continue here. Move a running build only when the user asks |
| Began with the build: it was launched as a `Build:` or `Batch:` thread, or its first request was to build slices or see which are ready | Continue here |
| Did other work first, such as a brainstorm, writing or merging the plan, or a fix | Stop this skill here and [hand off to a build](../upshot-plan/planning-with-plans.md#6-hand-off-to-a-build). That step finds or launches the `Build:` thread, and says what to do without `thread.launch`. With no plan pull request from this session, hand off the user's pick as an explicit slice pick |

Approval to build, to merge on green or to work autonomously says what may be
built, not which thread builds it. It already covers the launch, so do not ask
again. This session's own earlier "I will build it" does not choose the thread
either. A question about which slices are ready needs no handoff until a pick
follows.

**Check the installed guidance.** Once the index is confirmed, run the
[guidance preflight](../../references/guidance-preflight.md) before this
session records a pick or launches work. Run it for slices the user names, a
pick from the menu, a handoff, slices added to a running build, and a resumed
coordinator. It does not depend on a sender or on what a handoff says about
versions. Skip it while the request is only an inquiry, such as which slices
are ready, and run it when a pick follows. Most results let the build go on.
Only a failed refresh that leaves the installation confirmed stale holds the
new recording and launches. Slices already running continue.

These references hold the rules. Read each where a step names it. In prompts
and messages, name them as
[skills in a handoff](../../references/threads.md#skills-in-a-handoff) says, so
that the receiver reads its own copy:

- [The plan format](../../references/plan-format.md): slices, references,
  states, fields, the summary, and "Promote".
- [Slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans):
  what each slice does, who owns its branch, and who merges.
- [Threads](../../references/threads.md): titles, prompts, messages, the
  one-voice rule, settling, and the fallback.
- [Cross-provider review](../../references/cross-provider-review.md) and
  [model routing](../../references/model-routing.md).
- [Build and review assignments](../../references/routed-assignments.md):
  selector inputs, wave previews, reservations, and host outcomes.

**The repository's own rules come from its `AGENTS.md`**, read at run time:
the pinned `plans` command, fast checks, slice tests, merge command, branch
protection, shared files, and any opt-out. Quote them into prompts. Run
repo-scoped `plans` commands (`plans check`, `plans status`, `plans ready`)
through that pinned command; always run machine-local `dashboard` commands
(`resolve`, `publish`, `t3-publish`, `hooks`, `snapshot`, etc.) through the
active installed plugin's `tools/upshot.mjs`. When `AGENTS.md` names no `plans`
command, find the one scripts or CI use, or ask. Read the default branch from
the remote and never carry rules across repositories.

**Ask the user through the harness's question tool** when the live tool schema
has one, and in plain text otherwise. Every question is one multi-choice
question with the recommended choice first and what each choice leads to.
Reports, checklists, and menus are not questions: send them as text first, then
ask.

Title this session as [threads](../../references/threads.md#titles) says. Its
own pull requests, the status pull request and the Finish pull request, use the
coordinator's branch, as
[branch names](../../references/plan-format.md#branch-names) says: the branch
this session's worktree is on when its launcher or the host made one for it,
otherwise `build-<plan>`, or `build-batch` when the pick spans several plans.
No name it creates or passes carries a prefix.

Before setup in the coordinator's linked worktree, use
[worktree cleanup setup](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).

If you talk directly with the member, run `upshot inbox ask` before asking in
chat. [Record the action](../../references/dashboard-inbox.md#record-an-action-request)
when asking them to decide, test or approve a specific revision. Run
`upshot inbox take` when you continue. Reconcile
[open chat decisions](../../references/dashboard-inbox.md#reconcile-chat-decisions)
after an answer, on resume, and before a handoff, cancellation or finish.
The first ask reports when the dashboard is unavailable. Read the
[dashboard inbox guidance](../../references/dashboard-inbox.md)
before your first question.

## 1. Choose the slices

Take slice picks and merge policy in chat. Post a chat-only inbox marker.

Fetch the default branch and work from it. Read `AGENTS.md` and
`docs/plans.md`, then run the repository's `plans ready --all` and
`plans status --json` (with a plan name, `plans status <plan> --json`). Sort
the open slices:

- **Ready:** authorized, and `plans ready` lists it with no gate and nothing
  it waits on. Without `--all`, that command lists only these.
- **Candidates:** `proposed`, with no `Gates` item and no free-text
  dependency, and every slice it depends on merged, so only the user's pick is
  missing.
- **Ready after another slice:** authorized or `proposed`, with no `Gates`
  item and no free-text dependency, and each unmerged slice it depends on is
  itself offered in this menu. Show what it follows, such as "after
  `search/2`". It can be picked only together with those slices.
- **Not offered:** every other open slice, authorized or `proposed`, each with
  its reason: its `Gates` item, its free-text dependency, or the slice it
  waits on that is not offered. A slice that is `in progress` goes here too.
  It is already being built, and is resumed only when the user names it.

A gate or a free-text dependency waits on the user. Say so beside it, and
never offer to clear it.

**No slices named.** Show the groups briefly, then recommend one pick:
the ready slices plus the candidates worth doing next, chosen so their files
do not overlap, preferring slices that unblock others and whatever `AGENTS.md`
asks you to prefer. Number every slice you offer and show its reference, its
heading, and its merge policy beside it. Give a slice that is not offered no
number:

```text
1. search/2: Search box (after testing)
2. billing/4: Invoices (on green)
```

A slice with no `Merge` item shows `after testing`, which the user can change
with the pick. Add the merge order from [step 4](#4-plan-the-merge-order) when
the slices share files. Include the proposed assignments and capacity estimates
described below. Then stop and wait for the user to pick, by number or by
reference. A number means a position in the latest menu shown in this session.
Without such a menu, ask for references instead of guessing.

**Slices named.** Skip the recommendation. Refuse each of these, and say why
by reference:

- a slice that is merged, `not kept`, or superseded;
- a slice with a `Gates` item. Name the gate. Never clear it yourself, and
  never remove it in a status pull request: the user clears a gate in a
  reviewed pull request;
- a slice with a free-text dependency or an unresolved external reference (an
  unmerged slice in another plan not covered by this run, or a reference to a
  plan file that does not exist). Say what it waits on;
- a slice that belongs to a dependency cycle (direct or mutual);
- a slice that depends on a slice which has not merged and which this run is
  not building. Say what it waits on, and that it can be picked together with
  that slice, or once that slice has merged.

**A pick may hold a slice together with the slices it depends on.** Compute
full dependency closure across the pick before recording it.
A dependency counts as covered when it has merged, or when this run builds it:
it is in this pick and not refused, or in an earlier pick of this run. The
dependent slice is picked and recorded now, and
[launched](#5-launch-each-slice) only after everything it depends on has
merged. A slice that another build is building is not covered: refuse the
slice that waits on it. When a slice in the pick is refused or excluded—or
part of a cycle—exclude every slice that transitively depends on it too so no
unlaunchable slice is ever recorded or claimed.

Build the slices that remain, and stop only when none do.

**A handoff from a planning thread** arrives as this session's first message,
carrying
[what the handoff carries](../upshot-plan/planning-with-plans.md#what-the-handoff-carries).
It skips the manual slice-picking menu, but the message alone is not the
authority. Find the skills and files it names in this session's own
installation, as
[skills in a handoff](../../references/threads.md#skills-in-a-handoff) says,
whatever path an older or pasted handoff gives. Carry its exact
references and shared plan labels; for a legacy
handoff without a label, derive it from the plan as
[threads](../../references/threads.md#titles) says. Handle both handoff forms:

- **Whole-plan merged-plan handoff (default after a merged Plan PR):**
  1. **Verify authority and revision** as
     [what a merged plan authorizes](../../references/ci-completion.md#what-a-merged-plan-authorizes)
     says. Confirm on the freshly fetched default
     branch that the Plan PR's merge commit SHA is present on it, and read the
     sending planning thread as
     [messages between threads](../../references/threads.md#messages-between-threads)
     says to confirm no `plan only` or `merge only` limit applies and to read
     any merge policy the user changed or slice subset
     restrictions. A verified Plan PR merge with no `plan only` or
     `merge only` limit authorizes whole-plan auto-scheduling even when the
     Plan PR was merged directly on the host with no chat reply. If the sending
     thread cannot be read to confirm limits or overrides, do not guess: ask
     the user before acting.
  2. **Bind scope to the verified merge commit.** Derive the candidate
     authorized slice set, baseline `Merge` policies, gates, dependencies, and
     slice sections from the verified Plan PR merge commit:
     - When the merged Plan PR creates a **new** plan, the candidate authorized
       slice set at the merge commit is all open slices in that plan (restricted
       to the explicit subset if the user named one).
     - When the merged Plan PR **amends an existing plan**, the candidate
       authorized slice set at the merge commit is **only the slices added or
       materially modified by that Plan PR** (leaving older unpicked `proposed`
       or `authorized` slices in that plan untouched unless the user explicitly
       included them).
     Intersect that candidate set with current `plans status` on the freshly
     fetched default branch and any later direct user instructions in this
     session: omit slices that are already `merged in #N` from the queue
     because they are already done (they count as **satisfied**
     dependencies and never block dependents); exclude any slice added by a
     later pull request after the merge commit and any slice that is `not kept`,
     `superseded`, or `in progress` under another build; and hold any slice
     whose scope, `Gates:`, dependencies, or `Merge` policy materially changed
     after the merge commit (reporting exactly what changed).
  3. **Run full dependency-closure checks before recording the queue.**
     A dependency counts as **satisfied** when it is already `merged in #N` on
     the default branch (whether or not it was in the candidate set) or when
     this run schedules it (in this pick and not excluded or held, or in an
     earlier pick of this run). Across the remaining revision-bound slices,
     exclude every slice that has a `Gates:` item, a free-text dependency, an
     unresolved external reference (such as an unmerged slice in another plan or
     a reference to a nonexistent plan file), membership in a dependency cycle,
     or any transitive dependency on a blocking excluded, held, or unschedulable
     slice (`not kept`, `superseded`, `in progress` under another build, held
     due to post-merge edits, gated, cyclic, unpicked/unmerged, or otherwise
     unschedulable — never an already-merged prerequisite). Report every
     excluded or held slice by reference with its exact reason, and proceed with
     all remaining schedulable slices (stopping only when none remain).
  4. **Apply each policy and schedule optimal waves.** Take each
     schedulable slice's `Merge` item at the merge commit, with the user's
     later words [winning](../../references/ci-completion.md#the-merge-policy);
     a slice with no item is `after testing`, and green CI never implies
     `on green`. Automatically compute optimal
     parallel waves, `Depends on` sequencing, and shared-file merge order
     across the schedulable slices without showing a manual slice-picking menu.
- **Legacy explicit slice-pick handoff:** check the user's answer in the
  sending planning thread as
  [messages between threads](../../references/threads.md#messages-between-threads)
  says before acting, apply the explicit references and policies recorded
  there, and filter them with the "Slices named" dependency-closure checks
  above.

Direct invocations of `upshot-build` with no handoff keep the interactive
"No slices named" menu above, and direct invocations that name slices keep
"Slices named" above.

**A pick that arrives while the build is running** is a new pick for those
slices only, whether the user gives it here or a planning thread hands it
off. Follow [adding slices to a running build](references/adding-slices.md):
its six steps take the added slices through this skill again, leave the
running slices alone, and recheck this run's cross-provider answer before use.

**Before acting on any pick**, repeat the references you understood, with each
slice's merge policy: "Building `search/2` (after testing) and `billing/4`
(on green)."

**Proposed assignments.** At the existing pick, use
[the wave preview](../../references/routed-assignments.md#preview-and-reserve)
to show the proposed route and reason per slice, concurrency, and expected
capacity impact, including any unknowns. Reflect dependencies and file
overlap in the waves. With a named or handed-off pick, give the same report
with your acknowledgement and carry on under the recorded authority.

**Who will see each slice.** Sort every picked slice now, and record it. A
slice is one members will see when members can see or use its result: a
screen, a command, an output, a message, a document they read, or a function
they call when the project is a library. That holds
whether or not the slice carries a "Changes for members" callout, which
[the plan format](../../references/plan-format.md#the-slices-text) keeps for
a change to something members already see. A slice only contributors see
changes code, tests, tooling, or contributors' docs, and nothing a member can
see or use. When you cannot tell, treat it as one members will see.

**The cross-provider question.** Resolve it now, only when the pick
holds a slice members will see or one with a
[risk](references/review-during-a-build.md#how-much-review). First
[check for eligible independent reviewers](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached),
and when it cannot, do what that section says: it covers both a pick that
never mentioned a review and a user who asked for one by name. A handed-off
pick follows the same rule. For a reachable route, apply
[Remember the answer](../../references/cross-provider-review.md#remember-the-answer)
for builds, including its check before each send. Record the answer, its
source and exact scope with the pick. When it is
yes, read [reviews during a build](references/review-during-a-build.md) now:
it gives the slice-owned draft review and coordinator fallback.
With any other answer, no review runs.

**The learning question.** Run `learning inspect` as
[routing learning](../../references/routing-learning.md#the-question) says.
When the setting is `not-chosen`, ask its question once, with the pick's
other questions, and save the answer with `learning on` or `learning off`.
When each slice's task settles, record its outcome as that reference
describes.

## 2. Record authority and merge the status pull request

Write the run's record in the session, and keep it current:

| For each slice | Record |
| --- | --- |
| Authority | The user's own words and their date, the verified Plan PR URL, merge commit SHA, and merge date (for a whole-plan auto-build with no `plan only` or `merge only` limit), or, for a slice already `in progress`, the [resume rule](../../references/ci-completion.md#before-starting). The `Status` line alone [starts nothing](../../references/ci-completion.md#what-a-merged-plan-authorizes). A bare invocation of this skill, a proposal, and an open decision authorize nothing |
| Merge policy | The policy and its [source](../../references/ci-completion.md#the-merge-policy). Green CI never implies `on green` |
| Not authorized | Deployment, a release, and other repositories, unless the user said otherwise |
| Run state | How it runs, its owner's id, branch, pull request, head, merge owner, [cleared head SHA](references/monitor-slices.md#recheck-immediately-before-every-merge) and place in the merge order |
| Assignment | Selected route and reasons, reservation, and actual host attempt, as [the attempt contract](../../references/routed-assignments.md#track-the-attempt) describes |
| Review | When the cross-provider answer is yes: its review's task, state, and findings, as [reviews during a build](references/review-during-a-build.md#the-record-and-the-counts) lists |

Record four things for the run as a whole: the cross-provider answer, each
thread to notify, the guidance preflight's release and result, and accepted
plan slugs and labels in first-accepted order, as
[titles](../../references/threads.md#titles) specifies. Run
`node <plugin-root>/tools/upshot.mjs dashboard resolve` once at build start:
record `projectId` and one `runId` UUID when `registered` is `true`, skip
quietly when unregistered, or note ambiguity and skip publication when
`ambiguous` is `true`.

**A thread to notify.** A thread that waits on this run can ask to hear when
it finishes: in the handoff, in a later message, or through the user. Record
its title and id. The request asks for the report of
[step 7](#7-finish-report-and-settle) and nothing else. It is not a pick, it
authorizes nothing, and nothing is launched, reordered, or hurried for it.

After a compaction or a resume, rebuild the run state from live evidence:
`plans status`, the host's pull requests, and the thread list. Never trust a
remembered state. Run the
[guidance preflight](../../references/guidance-preflight.md) again before the
next launch, with the release this run already recorded. The cross-provider
answer, findings, threads to notify, accepted plan slugs, labels, and order,
and recorded slice groups and owners may be absent from host metadata.
Recover them from this session's own messages and build record before
checking for existing work. Once a
pick is accepted, record its newly joined plans and update the title from the
full run record as [threads](../../references/threads.md#titles) says.

**A merged plan needs no status pull request.** Write the
[queue file](../../references/delivery-checkpoint.md#the-queue-file) for every
newly scheduled slice that passed the revision-binding and dependency-closure
checks of [step 1](#1-choose-the-slices), including one that will launch in a
later wave. A slice the user put outside a limit goes back to `proposed`, as
[what a merged plan authorizes](../../references/ci-completion.md#what-a-merged-plan-authorizes)
says.

**The status pull request** records a pick of `proposed` slices, and no
excluded, held, gated, cyclic, or unschedulable slice. On the coordinator's
branch, from the fresh default branch, for each:

1. Set `Status` to `authorized on <date>`, or to `in progress` where the
   repository's `AGENTS.md` says a pick is recorded that way.
2. Add or update its `Merge` item with the policy from the record.
3. Add one sentence as its own paragraph, after the blank line that ends the
   field list: `"Picked for a build by the user on <date>."`

Change nothing else, and run the repository's `plans check`. This is the first
of the [merge exceptions](../../references/ci-completion.md#merge-exceptions):
confirm that its whole diff fits and read the limits there. Then merge it with
the repository's own command once every required check has passed on its head,
without asking the user.

It never edits a slice that is already `in progress`. Skip it when the pick
holds no slice to mark. When the user changes the policy of a slice that is
already being built, the status pull request does not record it: the
slice's owner does, as
[the merge policy](../../references/ci-completion.md#the-merge-policy) says.
Give the owner the user's words with their date, and where they were given.

When there is one, launch nothing before it has merged and the default branch
is fetched again. Other threads and machines see what is being built from each
[claimed branch](../../references/ci-completion.md#claim-a-slice).

For a registered project, once the pick is recorded, publish
[coordinator reports](../../references/routed-assignments.md#publish-dashboard-observations)
for each scheduled slice before any reservation. Report `queued` even for later
waves, then `dependency` if blocked. On resumption, keep the existing run and
dates. A new owner reports the state it actually takes over.

## 3. Find existing work

Before launching a slice, resolve recorded group membership to its shared
owner and branch, including before a PR exists. Look for existing work:

- threads with old or new slice titles, when threads can be listed; also
  follow known thread ids and branch or pull request leads even after a rename;
- an open, closed, or merged pull request whose leading `Slice: <ref>` lines
  include the slice, or whose branch is one of those below;
- a local or remote branch whose name ends with `<plan>-<id>` or holds the
  plan and id, with or without a prefix before them;
- a worktree on such a branch (`git worktree list`).

Titles and branch names are leads, not identifiers. Verify a possible owner
from its thread record, the exact slice reference, and linked work where
available. A known id still names the same thread after a rename. If a possible
owner remains unresolved, hold that slice instead of launching another. A
branch can carry a prefix or another shape; the pull request's leading slice lines
identify all its slices.

Never start a duplicate. A branch has
[one Git owner](../../references/ci-completion.md#one-git-owner), so decide
who that is:

| Found | Do |
| --- | --- |
| A live thread working on it | Read it and send what it lacks: this coordinator's title and id, its place in the order, and who merges. Hold the message while it is asking the user something |
| A pull request with no live owner, or a branch whose known owner is not live | Launch one owner that resumes that branch and pull request. Its prompt names them and tells it to continue, not to start again |
| A merged pull request, with the slice still open in the plan | Do not relaunch. Where its [summary waits for Finish](../../references/ci-completion.md#the-summary-of-a-merged-slice), note it for this build's Finish. Otherwise tell the user what differs |
| A branch with no pull request and no known owner | Hold the slice and ask the user whose it is |
| A worktree with uncommitted changes and no known owner | Leave it untouched and ask the user whose it is |

## 4. Plan the merge order

When the repository's `AGENTS.md` allows shared slice pull requests, group
picked slices from the same plan only when they are already eligible, need
to be verified together, and can be reverted together. Use separate PRs
for existing work with separate owners or PRs. Group only slices whose
required dependencies have already merged.

Record all grouped references and their individual merge policies in the
run record before launch. Use the first slice in plan order to name the
branch. Include every member's exact reference in the owner title and launch
prompt so another coordinator can find the owner before a draft exists.
Assign one owner and worktree for the entire group. Apply the launch checks to every member immediately before the
single launch, and put every member in the owner's
[slice prompt](references/slice-prompt.md). Record the shared owner, branch
and, when known, PR for each slice. On resume, recover the group before
dispatching any member. Apply the merge order to the shared PR as one
entry while keeping every member's external prerequisites. Reserve capacity
once for the owner. Where dashboard publishing applies, record each member
under its own task ID with the shared owner's attempt and verified outcome.

Start slices that share nothing in parallel. For each pair of slices in the
run, name the files both will change: the ones `AGENTS.md` lists as shared, and
registries, test lists, generated files, and migrations. When slices share
files, set a merge order and keep it:

1. **Foundations first.** A slice whose code or data others build on merges
   first, so later slices reuse it instead of each making their own. A slice
   that another picked slice depends on always merges before it, and the
   dependent slice is not launched until then.
2. **Then the smallest or least shared**, so each rebase stays small.
3. **Hold back heavy overlap.** When two slices would rewrite the same code,
   rather than both add to it, start the later one, or that part of it, only
   after the earlier one merges.
4. **Slices that share nothing** merge whenever they are ready.
5. **An investigation merges when it is ready.** A slice whose cause is still
   unknown, such as a flaky-test fix, never holds the others back, even when
   the plan puts it first. Another slice waits for it only if it fails on what
   that slice fixes.

Show the order with its reasons, and tell each slice its place: which slices
it waits for, which files it shares, and what it must reuse. The order governs
merges and the user's testing, for the slices in it. There, a slice whose
policy is `on green` still waits behind an earlier slice that needs the user's
testing. Record a later green slice's wait in the build record and bring
it to the user when its turn comes. A slice that shares nothing with the others is in no
order and waits for none of them. The user may change the order.

[Rebase only when needed](../../references/ci-completion.md#rebase-only-when-needed).
The slice's owner rebases, never the coordinator, and only for a conflict the
host reports or for code the slice needs from one that merged ahead of it. Two
slices that each add a line to the same list are not heavy overlap: run both.
After the first merges, the second rebases only if the host then reports a
conflict.

## 5. Launch each slice

Launch only after any status pull request for the slice has merged.

**Recheck immediately before every launch.** Time passes between the pick and
a launch, and much more for a slice that waited on another slice or was held
back for overlap. Fetch the default branch, then read the slice there. Launch
it only when all of these hold:

- its `Status` is still `authorized on <date>` or `in progress`, and it is in
  this run's pick or queue;
- it has no `Gates` item and no free-text dependency;
- every slice it depends on has merged, as the plan records or as
  [the summary of a merged slice](../../references/ci-completion.md#the-summary-of-a-merged-slice)
  confirms.

When one does not hold, do not launch. Keep waiting when the only thing
missing is a merge that this run is still working on. Otherwise hold the
slice, tell the user what changed since the pick, and keep the other slices
moving.

**Then claim it.** With its prompt drafted,
[claim the slice](../../references/ci-completion.md#claim-a-slice) and dispatch
only on a claim. A slice that resumes a known branch needs none. Record the
claimed commit, and list the slice under `inProgress` in the next
[build record](../../references/build-command.md#plan-a-pick).

**How each slice runs.** Check the live tool schema, and the harness's tool
search when it defers tools, before calling a capability absent. Keep the build
coordinator in its own top-level `Build: <plan>` (or `Batch: <labels>`) thread
when `thread.launch` exists so one clean conversation owns user interaction,
and apply this capability matrix:

| Slice kind and live capabilities | Each slice runs as |
| --- | --- |
| **Non-interactive slice (default for both member-visible and contributor-only slices)**, when isolated worktree subagent dispatch exists (host worktree delegation or native worktree subagent) | An isolated worktree subagent under this coordinator thread, keeping one clean inbox thread and enabling per-slice cross-provider model routing |
| **Non-interactive slice**, when isolated worktree subagent dispatch is absent (including hosts that expose `thread.launch` alongside shared-checkout-only subagents) | Sequential execution in this coordinator session (one slice at a time on its own branch/worktree, preserving isolated Git ownership and one clean inbox thread) unless the user explicitly asks to fan out via `thread.launch` |
| **Interactive slice** (genuinely requires direct interactive back-and-forth with the user, or the user explicitly requests a separate slice thread), when `thread.launch` with worktree isolation exists | A separate top-level slice thread (`thread.launch` with worktree isolation) |
| **Interactive slice**, when `thread.launch` is absent | Sequential execution in this coordinator session, where direct user interaction already lives |

[The slice-execution model and fallback](../../references/threads.md#fallback-when-thread-tools-are-absent)
gives the full rules for every row. Whenever you use a fallback, tell the user
which one and why before the first slice starts: name the missing capability
and how you checked. Do not run concurrent slices in shared-checkout-only
subagents, and do not silently fan out non-interactive slices via
`thread.launch` when isolated worktree subagent dispatch is absent. Temporary
worker slot exhaustion is not a missing capability: wait or reuse a worker
instead of falling back.

For an external launch, take [a fresh reservation](../../references/routed-assignments.md#preview-and-reserve)
over eligible routes before dispatch, use supported host settings, and record
the actual outcome. Start authorized assignments within limits without a second
question; hold and report route/limit blocks while continuing other eligible
work. Inline fallback applies only when isolated worktree subagent dispatch is
absent (or `thread.launch` is absent for an interactive slice). Release
reservations on confirmed completion, cancellation, or failure (pending starts
stay reserved). For a registered project, publish verified updates via the
active plugin's single-line
[dashboard publish](../../references/routed-assignments.md#publish-dashboard-observations)
at reservation/start and confirmed terminal completion (pass `--worktree <path>`
explicitly for linked worktrees; single-quote `--title` to avoid shell
expansion of backticks/`$`; omitted fields carry forward on follow-up updates):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id <taskId> --attempt <attemptId> --state <reserved|started> --slice <plan>/<id> --title '<title>' --model <model> --harness <harness> [--worktree <path>]
```

When a slice PR opens, changes, resumes or closes, reconcile its
[Dashboard pull request association](../../references/routed-assignments.md#publish-slice-pull-requests).
Give the slice owner the same build run UUID and registered project ID.

**In this session, one after another.** Only here—when isolated worktree
subagent dispatch is absent, or `thread.launch` is absent for an interactive
slice—does the coordinator write slice code. Deliver each slice with
[upshot-deliver](../upshot-deliver/SKILL.md) as its one Git owner, on its
assigned branch and pull request, and route edits to workers as
[model routing](../../references/model-routing.md) requires when any worker
exists. Apply the [validated design defaults](../upshot-deliver/SKILL.md#validated-design-defaults)
before starting work. Finish or park the assigned PR at review, CI or user testing before
starting the next eligible assignment.

For a registered project, publish each inline pass with the same one-line
active-plugin command using one stable opaque task `id` (e.g.
`<plan>-<slice-id>`) and a run-scoped `attemptId`
(`<task-id>-<run-id-prefix>-inline-N`, incrementing per pass or rework so runs
never collide): `--state started` on pass start (with `--slice`, `--title`,
confirmed `--model`/`--harness`, and `--worktree <path>` when linked), verified
heartbeats only while actively coding, and `--state completed` (or
`cancelled`/`failed`) when finished or parked at a ready PR before switching
slices or ending the turn.

**The prompt.** An isolated worktree subagent and an escalated slice thread get
the same prompt, and it stands alone. Build it from the plan and `AGENTS.md`
with [the slice prompt](references/slice-prompt.md), which lists what it
carries—including how this host hands off a verified draft for fallback
review or a ready head for CI. A prompt that resumes a branch is built the
same way, never copied from an earlier one. Two parts are never left out:

- **Who merges.** By default the coordinator merges, and the prompt says so:
  the slice reports at readiness and owns CI repairs. Hand the merge
  to a slice only when the user asked, in their own words, for that slice to
  merge itself, no unmerged slice is ahead of it in the merge order, and it
  runs as a thread that can read this one. Then the prompt says it in so many
  words, as the slice prompt shows.
- **Who brings the work to the user.** The coordinator does, in the merge
  order, directly in this `Build: <plan>` conversation. The slice sends its
  preview and checklist to the coordinator and asks the user nothing about
  merging.

For an isolated worktree subagent, request worktree isolation from the freshly
fetched default branch and set its model and effort explicitly, as
[model routing](../../references/model-routing.md) requires; the subagent
creates `<plan>-<id>` (exact name, with no prefix) in its worktree if the host
did not already create that branch for it. Start its owner at the routine
worker tier. Use the difficult tier only with the slice-specific reason that
guide requires. The owner does its slice's planning, edits and tests itself. For
an escalated interactive slice thread, choose its model and effort the same way
and pass them explicitly, and give it the title that
[threads](../../references/threads.md#titles) gives, its own worktree from the
fresh default branch, and the branch `<plan>-<id>`, passed to the host
exactly, with no prefix, as
[launching a thread](../../references/threads.md#launching-a-thread) says. In
the sequential coordinator fallback, this session creates `<plan>-<id>` itself.
It follows the [shared cleanup procedure](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
before setup and repair builds in each slice tree.
Record each owner's id, execution form, and branch.

## 6. Monitor, check, and merge

Follow [Monitor, check, and merge slices](references/monitor-slices.md)
for PR events, checks and review findings, merge policy and order, user
testing, and ownership changes. Report each explicit wait (`dependency`, `ci`,
or `approval`), then `resumed` when it clears. Report `queued` again before
redispatch, `cancelled` when abandoned and `reset` when returning a slice to
its earlier status. During waits, publish a heartbeat via the active
plugin's `dashboard publish` only on a verified host/thread run check (never
from CI/PR status alone), publish `--state completed|cancelled|failed` as soon
as the host confirms a child run ended (not delayed until merge), and use a new
`attemptId` under the same task `id` for resumed or relaunched fixes.

### Recheck immediately before every merge

Run [the merge recheck](references/monitor-slices.md#recheck-immediately-before-every-merge)
on the current head before each merge command.

## 7. Finish, report, and settle

Follow [Finish, report, and settle a build](references/finish-build.md)
for the Finish and follow-up pull requests, the run report, notifications,
and cleanup.
