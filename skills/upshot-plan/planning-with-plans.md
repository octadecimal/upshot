# Planning in a repository with plans

This page applies only when planning in a repository with the `docs/plans.md`
index, or when writing the first plan after the user explicitly requests
adoption or accepts [the offer to start an index](SKILL.md#offer-a-planning-index).
For adoption, follow [project setup](../../references/project-setup.md)
and include the index, first plan, shared launcher, contributor instructions,
and CI check in the plan PR and its handoff.
Without an index or adoption opt-in, follow [the skill](SKILL.md) as written.

Enter this workflow when formal planning is requested, including the formal
step of a combined request. Resolve exploration and brief-only intent using
[Plan's entry guidance](SKILL.md#resolve-intent-first) before coming here.
Carry reconciled decisions and current approvals into the draft once. Keep
remaining plan review gates and their own approval scope.

Here planning ends in a merged plan (or a closed pull request), not in built
code. This thread takes a subject from a question to a reviewed plan pull
request, watches it for merge, hands the verified merged plan to a build
coordinator unless `plan only` or `merge only` applies, and settles. It never
builds a slice itself, so sections 3 and 4 of the skill do not run for this
work. Sections 1 and 2 still govern how to understand the request, own the
planning, ask design questions, and show previews.

One part of section 2 does not apply here: its handoff to `upshot-task-plan` for
executable tasks. Do not turn the plan or a slice into tasks, and do not pass
either to an executor, in any mode. Turning a slice into tasks belongs to
whoever builds that slice, after the plan pull request merges and hands off to
a build. The verified merged plan pull request is the only road from this
thread to built code.

These pages hold the rules. Link to them and follow them; this page says only
when each step happens.

| Page | Holds |
| --- | --- |
| [Plan format](../../references/plan-format.md) | Files, states, fields, references, mockups, the index, the template |
| [Threads](../../references/threads.md) | Titles, launching, messages, the one-voice rule, settling, the fallback |
| [Cross-provider review](../../references/cross-provider-review.md) | The reachability check, the three choices, the brief, weighing, the counts |
| [CI completion](../../references/ci-completion.md) | Observing checks on the current head, and who may merge what |

Commands, the default branch's checks, and the merge command come from the
repository's `AGENTS.md`. Run repo-scoped `plans` commands (`plans check`,
`plans status`, and `plans ready`) through the pinned command `AGENTS.md`
names; always run machine-local `dashboard` commands (`resolve`, `publish`,
`t3-publish`, `hooks`, `snapshot`, etc.) through the active installed plugin's
`tools/upshot.mjs`. For first adoption, establish the shared `plans` command
through project setup and use it to validate the new plan. Read the default
branch's name from the remote.

## What a request authorizes

- **A request to plan** authorizes writing the plan on a planning branch,
  pushing it, and opening its pull request. The pull request is the proposal:
  it authorizes nothing until it merges, and its merge follows
  [plan PR review and watch](#4-plan-pr-review-and-watch) and
  [plan pull request merge and watch](../../references/ci-completion.md#plan-pull-request-merge-and-watch).
  Do not ask first whether to write the plan down or open the pull request.
- **Merging the plan pull request** (on the host, by explicit approval in chat,
  or through explicit user `auto-merge on green`) authorizes automatic
  whole-plan build handoff for that exact verified merged revision, unless
  `plan only` or `merge only` applies or the user restricts the scope or
  overrides slice merge policies. Closing the pull request without merging
  authorizes nothing and launches no build.
- **"Plan only" or "merge only" means nothing gets built.** Neither stops the
  plan pull request from opening or merging. Both suppress the post-merge build
  handoff: no slice is authorized, and step 6 does not run. The limit holds
  until the user lifts it in their own words. When it, or a list of slices,
  arrives after the plan says `authorized`, apply
  [what a merged plan authorizes](../../references/ci-completion.md#what-a-merged-plan-authorizes).
- **Brainstorm-only, explore-only, local-only, no-push, and no-PR limits stop
  before any push.** Stay in the conversation, or keep the draft local, as the
  limit says, and stop there. Nothing is pushed and no pull request opens
  until the user lifts the limit.
- **A spike or a feasibility answer** writes no plan. This page does not
  apply to it.
- **A request to implement** something that needs a new slice is still a
  request to plan first. The verified merged plan pull request (or a later
  explicit build pick), not the initial request alone, authorizes what is
  built.

## 1. At the start

Do these in order, once the subject is clear:

If using a linked checkout, follow the
[worktree cleanup setup](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup)
before installing or compiling.

1. Rename the thread, as the skill says.
2. **Route the work before drafting.** Read the repository's `AGENTS.md`
   and fetch the default branch to read its planning index, when it exists.
   If the index links no plan as `plans/<plan>.md` or `plans check` reports
   a problem in the index, follow the
   [index confirmation rule](../../references/plan-format.md#when-the-plan-workflow-applies).
   If the user says no, leave the file untouched and stop any adoption.
   For an ordinary planning request, that answer returns to the workflow
   for a repository without plans.

   When the index declares [areas](../../references/plan-format.md#areas),
   read the area that best fits the subject. Use `plans status` against the
   fetched revision and reconcile open pull requests as in
   [work in flight](#2-before-writing-work-in-flight).
   Show the area's open plans and their open slices with references and
   states. Ask the [replacement question](#3-writing-the-plan) with this one.
   Ask once whether to start a new plan, add a follow-up to an
   existing plan, or put a slice in a plan already open for that scope.
   Recommend an addition for one or two follow-up slices. In the same
   question, ask which relevant `proposed` slices to absorb, supersede, or
   keep. An explicit choice already made by the user answers that part.
   Resolve any remaining choice before writing plan text or dispatching a
   draft, including after a Brainstorm handoff. Carry agreed dispositions
   into the plan proposal. Keep any proposed slice the user leaves in place
   and respect ownership of work in flight.
3. **Resolve the cross-provider question.** At the brainstorm-to-plan transition,
   run
   [the reachability check](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
   for an independent frontier provider (`planner` role, independent of the
   plan author's provider, preferring eligible quality-2 frontier routes before
   any approved provider-scoped quality-1 replacement). When reachable, apply
   [Remember the answer](../../references/cross-provider-review.md#remember-the-answer)
   for plans, including its check before each send. If no answer applies, ask using
   [At planning start](../../references/cross-provider-review.md#at-planning-start-three-choices):
   a local-first review of the draft (recommended by default), no
   cross-provider help, or an independent approach and then a review
   (recommended for large or architectural plans). Identify the reachable
   candidate independent provider(s) and material scope (local draft plan,
   planning index edit, and sanitized consent-scoped brief) so opt-in grants
   clear consent. When the user already requested cross-provider review up
   front, skip the three-choice prompt, but still state in one line the
   selected independent provider and material scope before dispatching the
   reviewer. Skip the prompt if the user opted out or if no independent
   frontier provider is reachable (in which case say so once in one line as
   that page says). Never re-ask this three-choice review question at the
   handoff (this does not waive asking consent if a later planner fallback
   leaves no consented independent provider; see section 3). A planning thread
   launched from a brainstorm asks it here, and the brainstorm thread that
   hands off does not.
4. Record the answers in the
   [delivery checkpoint](../../references/delivery-checkpoint.md). When the
   user chose the independent approach, run it now, before you form or write
   an approach of your own to send.
5. **Resolve dashboard registration once.** Run
   `node <plugin-root>/tools/upshot.mjs dashboard resolve` from the active
   installed plugin: when `registered` is `true`, record `projectId` and
   generate one `runId` UUID in the private delivery checkpoint so planner
   authoring and opted-in plan reviews publish under that run. Skip quietly
   when unregistered or ambiguous.

Read only the plans this subject touches. For first adoption, create the
index with the first plan after opt-in, using the shared setup contract.

## 2. Before writing: work in flight

A plan written from a stale picture collides with work that is being built.
Before writing any plan text:

1. **Fetch the default branch**, and read plans from it, not from an older
   checkout.
2. **Run `plans status <plan>` for every existing plan you will touch**:
   each plan you will edit, and each plan whose slices yours will depend on.
   Skip this lookup for a first adoption with no existing plans.
3. **List the open pull requests and the files each changes.** For each one
   that changes a file you will edit (a plan, the index, or a mockup folder),
   read its diff of that file. A slice can be picked or delivered there while
   the default branch does not say so yet, and a slice with a pushed branch or
   an open pull request is in progress.
4. When thread tools exist, list the threads, and note any running build.

What you find binds the draft:

- **A slice's state is the later of the two records.** A slice that an open
  pull request marks `in progress`, or delivers, or whose branch is pushed, is
  in progress. Never
  describe it as `proposed`, and never include it in the post-merge auto-build
  scope.
- **Never edit the section of a slice that is in progress**, in another plan
  or in the one you are writing in. Its pull request owns that section. This
  covers its text, its field list, and its heading.
- **Never edit a section that an open pull request edits.** When you need
  another part of the same file, edit only your own part, and say in your pull
  request which open pull request shares the file.
- **When work in flight is indispensable to start, depend on it.** Name the
  slice by reference in `Depends on`, as [the plan format](../../references/plan-format.md#depends-on)
  describes. If an agreed contract or fixture permits independently verifiable
  work, plan that work without the edge and join it in integration instead.
- **To change work in flight, do not write the change into its section.** Add
  a new slice with the next unused id that depends on it, or tell the user
  what the running work would need, so they can take it to the thread that
  builds it. Do not message a slice thread yourself.

Tell the user in one or two lines what is in flight and how the plan works
around it.

## 3. Writing the plan

Use the agreed destination from intake. For a new plan in a registry, add
its header and place its index row under the agreed area. For an addition
or a slice in an open plan, add sections with unused ids to the named plan.
Name any agreed absorption or supersession with the old and new slice
references and preserve the agreed scope in the receiving slice.

Ask once whether a new plan replaces an earlier one, unless the user has said;
join it to the intake question when there is one. If it does, name the edit to
the older file in the slice that completes the replacement: set its status to
`superseded` and add a `Replaced by` line that links the new plan. A slice that
removes a finished plan's result with no successor names a `Retired` line
instead. Give a new plan an `Affects` line when it reaches areas that the index
declares. [The plan format](../../references/plan-format.md#a-plan) has all
three lines.

Use the [mockup format](../../references/plan-format.md#mockups) for current
approved evidence. Group several approved studies in the owning slice's one
self-contained file. If another slice needs a study, copy it into that slice's
self-contained file. Preserve study IDs, revisions and selected states, and
check relative links and interactions in each copy offline. Link each slice's
file from its `Mockup:` entry. Record the destinations in the local study index
and point retired entries to Git history when available.

Derive dependencies from what must exist to start verifiable work. The order in
which the user explored or approved areas supplies no prerequisite.

Apply [Understand and plan proportionally](SKILL.md#2-understand-and-plan-proportionally)
to feasibility evidence. Put shared decisions or proposals in the plan and
cite them from the affected slices. Give each owning slice the applicable checks
and state which work depends on any unresolved choice. Before reviewing a draft,
compare it with the Planner Handoff Brief or, for inline planning without a
brief, the design checkpoint for dropped recommendations or open choices.

Write on a planning branch, as
[branch names](../../references/plan-format.md#branch-names) says. When this
thread's worktree is already on a branch its launcher or the host made for it,
use that branch. Otherwise create `plan-<subject>`, with the subject in
lowercase words joined by hyphens and no prefix, in a worktree of its own when the
repository's policy calls for one. Either way the work starts from the freshly
fetched default branch. `<plan>-<id>` is a slice's branch: never use that
shape for planning. This thread is the branch's one Git owner.

**Fresh-context frontier plan authoring.** Assemble the structured
[Planner Handoff Brief](../../references/design-checkpoint.md#resume-and-hand-off)
(including feasibility recommendations when present and active work in flight
from section 2) and spawn a fresh-context frontier planner
subagent (`planner` role, `high` effort, `history: none`) inside this thread as
[Planning ownership](../../references/model-routing.md#planning-ownership)
requires — even when the coordinator already runs on a frontier planner model —
to draft the plan file and index row locally on the planning branch. Always
omit credentials from every brief; whenever the selected frontier planner runs
on a different provider than the brainstorming session, also withhold private
notes and provider-restricted brainstorming material outside consent from the
Planner Handoff Brief (or keep the planner on a provider covered by consent),
and instruct the planner not to copy credentials, private notes, or
provider-restricted material outside consent into the draft plan or index edit.
The coordinator retains sole Git ownership (the planner never stages, commits,
pushes, or opens a pull request). Degrade to inline drafting only when subagent
dispatch is absent from the live tool schema, disclosing the missing
capability. When publishing for a registered project under
[dashboard observations](../../references/routing-fields.md#publish-dashboard-observations),
publish frontier planner authoring (or inline drafting) with `--kind plan` via
the active plugin's single-line `dashboard publish` (`--state started` on
dispatch/start with single-quoted `--title` to avoid shell expansion of
backticks/`$`, confirmed `--model`/`--harness`, and `--worktree <path>` when in
a linked worktree; `--state completed|cancelled|failed` when the planner
returns or stops; new `attemptId` under the same task `id` for triage or
revision passes), never publishing prompts, credentials, private notes, or raw
filesystem paths:

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --id plan-<slug> --attempt <attemptId> --kind plan --state started --title '<title>' --model <model> --harness <harness> [--worktree <path>]
```

- **The session record.** In a registered project,
  [say what this session does](../../docs/work-dashboard.md#session-records)
  with `--kind plan`: `waiting --for answer` or `--for approval` before a turn
  that ends on a question, `working` when it continues, and `--end` when it
  settles.
- **The format.** Follow [the plan format](../../references/plan-format.md)
  and start a new plan from its
  [template](../../references/plan-format.md#template). A new plan adds one
  row to the index. New slices in an existing plan take the next unused ids.
  Split a different scope into a plan of its own.
- **States and policies.** Write `authorized on <today>` and a
  [proposed `Merge` item](../../references/plan-format.md#merge) for each slice
  you add or materially change. Under `plan only` or `merge only`, and outside
  a list of slices the user gave, the slice stays `proposed`, and keeps its
  proposed item. Never write `in progress`. Edit no slice that is in progress.
- **Numbered decisions.** The plan's Decisions section holds only what the
  user confirmed, one numbered item each, with the date. Every answer to a
  design question becomes a decision, and so does every answer to a framing
  question from an independent approach. Slices cite decisions by number.
  Put unconfirmed choices, including a planner's proposed adoption, deferral
  or rejection of recommendations, in plan prose explicitly marked as proposed.
  Merging the plan approves those proposals.
- **Slices.** Each is one pull request's work, with an outcome, a "Changes
  for members" paragraph when members will notice it, what it depends on, and
  how to verify it.
- **Size, risk and paths.** Aim for about 800 changed lines and one boundary
  per slice. Each slice also has a fixed cost, so do not split below what can
  be verified alone. Where the repository's pinned command reads them, name a
  slice's [`Risk` and `Touches`](../../references/plan-format.md#risk-and-touches).
  Leave either out when you do not know it.
- **Replacements.** When a plan replaces something members use, start with a
  slice that records current behavior, such as screen journeys and captures or
  command output. List the behaviors and owner decisions known when drafting.
  Make the switch-over slice depend on the finished record. When building
  the switch-over, classify every behavior in that record as kept, changed
  on purpose, or dropped by the owner. Get the owner's decision before dropping
  a behavior discovered after drafting. Cite the decision for each drop and
  verify each outcome against the record. A new screen or command that leaves
  existing behavior in place needs no replacement slices.
- **Start prerequisites and integration.** For each slice, ask whether it can
  start and be tested with what exists today. Retain an edge only for an
  artifact, behavior, decision, or compatibility guarantee needed to begin
  verifiable work; explain why in the consumer's prose. Keep genuinely serial
  chains and required decisions and data compatibility constraints. Use the
  existing `Depends on` and `Gates` fields for prerequisites, not new fields.
  Consider an agreed contract, fixture, or separate integration slice when it
  frees independent work, and split only into independently testable outcomes.
  In the overview show which slices can start together. Assign shared surfaces
  an owner, explain genuine sequencing in the relevant slices, and record
  end-to-end checks there. Ordinary shared-file merge order belongs to
  [Build](../upshot-build/SKILL.md). Preserve stable IDs and references,
  existing gates, authorization, merge policies, and protected in-flight and
  open-PR-owned sections when replanning.
- **Approved mockups.** Save each mockup the user approved as
  `docs/plans/mockups/<plan>/<slice-id>.html` and link it from its slice, as
  [the plan format](../../references/plan-format.md#mockups) describes. A
  mockup the user has not approved stays out of the repository. When a slice
  cannot start until a mockup is reviewed, give it a `Gates` item that says
  so.

**Local check, immutable snapshot, local-first adversary review, and planner
triage.** Complete local validation and any opted-in adversary review before
pushing or opening the pull request:

1. **Local self-review and check.** Review the draft against the
   [spec review checklist](spec-document-reviewer-prompt.md) and run the
   repository's `plans check` command locally (plus its other local checks for
   a docs change).
2. **Verify scope and capture an immutable local review snapshot (zero push, no
   PR yet).** Before dispatching an opted-in adversary reviewer, verify that
   the local draft plan and index edit themselves contain no credentials,
   private notes, or provider-restricted brainstorming material outside the
   user's consent, then capture an immutable local snapshot of that draft plan
   and index edit — preferring a local commit on the planning branch with zero
   push and no pull request opened yet so an isolated worktree or shared
   read-only reviewer inspects that exact draft commit rather than a stale
   `HEAD`. When local commits are deferred (for example under an explicit
   no-commit limit), capture a verified immutable snapshot artifact or inline
   excerpt with verified checkout visibility before dispatching.
3. **Local-first adversary review (when opted in).** Confirm the selected
   reviewer remains independent of the settled plan author's provider and
   covered by consent: if a planner fallback settled on a plan author from the
   only consented reviewer provider, switch to another already-consented
   independent provider named in the section 1 prompt, or pause and ask the
   user for consent before sending the plan to an unnamed provider (never run a
   same-provider review in place of cross-provider review). If the user asked
   for cross-provider review up front (skipping the three-choice prompt), state
   in one line the selected independent provider and material scope before
   dispatch. Build the sanitized, consent-scoped
   [Adversary Review Brief](../../references/design-checkpoint.md#resume-and-hand-off)
   (excluding private notes, credentials, raw transcripts, and
   provider-restricted brainstorming material outside consent), confirm the
   immutable local snapshot itself also contains no restricted material outside
   consent, [check the fresh offer](../../references/cross-provider-review.md#before-each-send)
   and dispatch one read-only cross-provider adversary delegate
   against that immutable local snapshot under the
   [Plan-review rubric](../../references/cross-provider-review.md#plan-review-rubric),
   as [the reviewer's brief](../../references/cross-provider-review.md#the-reviewers-brief)
   lists, capped at **1 review round by default**. On a qualifying first-turn
   rejection, attempt an eligible replacement bound to that exact same
   immutable snapshot, as the
   [replacement procedure](../../references/cross-provider-review.md#replacement-after-a-rejection)
   says. If the review still cannot run, follow the planning
   [unavailable procedure](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
   before pushing or opening any pull request. For a registered project,
   publish the opted-in plan review under the planning coordinator's `runId`
   using the active plugin's single-line `dashboard publish` with
   `--kind review` (`--state started` on dispatch, a new `attemptId` on a
   qualifying replacement, and `--state completed|failed|cancelled` when the
   review arrives or terminates), never publishing prompts, credentials,
   private notes, or raw paths.
4. **Planner-owned triage and local recheck.** Send the adversary findings back
   to the same frontier planner subagent (via continuation where supported, or
   a fresh planner follow-up carrying the reviewed snapshot/plan and findings)
   for [planner-owned triage](../../references/cross-provider-review.md#planner-owned-triage):
   accept and revise valid findings locally, reject invalid or out-of-bounds
   findings with rationale, and record any unresolved product or scope
   decisions as escalations for the user. After local revisions, re-run the
   repository's `plans check` command and other local docs checks.
5. **Honor local limits or push once and open the pull request.** Preserve any
   active explicit no-commit, local-only, no-push, or no-PR limit, as
   [delivery authority](../../references/ci-completion.md#delivery-authority)
   requires: under such a limit, stop after planner triage and post-revision
   local `plans check` with zero commits (when no-commit applies), zero pushes,
   and zero pull requests, and report the compact
   [Adversary Review Triage](../../references/cross-provider-review.md#planner-owned-triage)
   summary (or the one-line "not offered / not run" note with reason) in chat
   until the user lifts the limit. Otherwise, commit any accepted local
   revisions, push the planning branch once, and open the pull request. Its
   description says:
   - what the plan proposes, and the slices it adds, by reference;
   - which decisions the user confirmed;
   - which slices merging authorizes, each with its proposed merge policy, and
     that nothing is authorized before the merge;
   - any open pull request that shares a file with it;
   - the compact
     [Adversary Review Triage](../../references/cross-provider-review.md#planner-owned-triage)
     summary (reviewing model, counts of findings / accepted / rejected /
     escalated, concise per-item rationale, and any unresolved escalations), or
     the one-line "not offered / not run" note with reason. Repeat that same
     compact summary in chat when presenting the pull request.

Get the pull request's applicable checks passing on its current head, as
[CI completion](../../references/ci-completion.md#observe-the-current-revision)
and [plan pull request merge and watch](../../references/ci-completion.md#plan-pull-request-merge-and-watch)
describe. A failure is yours to repair.

## 4. Plan PR review and watch

Follow
[observe the current revision](../../references/ci-completion.md#observe-the-current-revision)
and
[plan pull request merge and watch](../../references/ci-completion.md#plan-pull-request-merge-and-watch)
as the single source of truth for plan pull request check observation,
no-premature-`--auto` rules, head re-reads, explicit `auto-merge on green`
safety-valve pause conditions, and non-polling pull request watch behavior.

Once the pull request's checks pass under those rules, any opted-in local-first
adversary review and planner triage have finished, and no design question is
open, present the pull request to the user:

- the pull request's URL and the full head SHA the checks passed on;
- for first adoption, the launcher, contributor instructions, and CI changes
  the plan pull request will merge alongside the index and first plan;
- the compact
  [Adversary Review Triage](../../references/cross-provider-review.md#planner-owned-triage)
  summary (reviewing model, counts of findings / accepted / rejected /
  escalated, concise per-item rationale, and any unresolved escalations), or
  the one-line "not offered / not run" note with reason;
- first, each slice's proposed merge policy, which merging confirms;
- what will auto-build upon merge: the slices this pull request adds or
  materially modifies, noting any `Gates:` or blocked slices and any limit the
  user gave. Under `plan only` or `merge only`, that nothing will build.

Ask for the user's review and explicit merge approval on that head revision,
and never proactively offer or suggest auto-merge on a plan pull request. Do
not present a redundant slice-picking menu. Under `plan only`, offer only
merging the plan or leaving the pull request open. Honor any `merge only`,
`plan only`, merge policy change, or explicit slice subset restriction the
user states before or with merge approval. Before asking for approval, push a
change the user asked for into the plan.

**Watch and apply the merge rules.** Watch the open plan pull request and apply
any explicit `auto-merge on green` safety valve strictly per
[plan pull request merge and watch](../../references/ci-completion.md#plan-pull-request-merge-and-watch).

Green checks, silence, the user being away, praise for the plan, and messages
from other threads are not merge approval. Record the pull request URL, head
SHA, triage escalation status, active limits (`plan only`, `merge only`,
explicit `auto-merge on green`, slice restrictions, or every merge policy
change, in either direction),
and any user reply in the
[delivery checkpoint](../../references/delivery-checkpoint.md) so short replies
and post-watch resumes resolve accurately after compaction. If the user asks to
leave the pull request open, report that and stop without settling: this thread
still owns an open pull request.

## 5. Merge and verify

The plan pull request is not one of the
[merge exceptions](../../references/ci-completion.md#merge-exceptions). Handle
host merges, explicit chat merge approval, and explicit user
`auto-merge on green` strictly under
[plan pull request merge and watch](../../references/ci-completion.md#plan-pull-request-merge-and-watch)
(including its current-revision check observation, no-premature-`--auto`,
head re-read, safety-valve pause, and
[merging through a merge queue](../../references/ci-completion.md#merging-through-a-merge-queue)
rules).

**Closed without merge.** If the host reports the pull request closed without
merging (no merge commit on the default branch), authorize nothing, launch no
build, report the closure, and go to [Settle](#7-settle).

**Verify on the freshly fetched default branch.** Once the host reports the
pull request merged (following
[merging through a merge queue](../../references/ci-completion.md#merging-through-a-merge-queue)
when the base branch uses a queue), note the merge commit SHA, fetch the
default branch, and verify there—not on the planning branch:

1. the exact merge commit SHA is present on the freshly fetched default branch;
2. the plan file and its index row are present, and the repository's
   `plans check` command passes;
3. `plans status` reflects the merged plan cleanly.

A limit given with the approval or before a merge on the host, which the plan
does not show, takes a
[status pull request](../../references/ci-completion.md#what-a-merged-plan-authorizes)
from this thread. Under `plan only` or `merge only`, no build launches: go to
[Settle](#7-settle). Otherwise proceed to
[Hand off to a build](#6-hand-off-to-a-build).

## 6. Hand off to a build

Align this planning thread's title before handing off, as
[titles](../../references/threads.md#titles) describes.

The build is run by the [upshot-build](../upshot-build/SKILL.md) skill, in a
top-level coordinator thread of its own. This thread never claims a slice,
creates a slice branch, or implements a slice: the build coordinator does,
starting by recording the verified merged-plan authority.

**Reconcile and deduplicate before launching.** Before launching or sending
anything—including on a repeated merge notification or a post-launch resume—fetch
the default branch again, list open pull requests, list unsettled `Build:` and
`Batch:` threads (including legacy `Build: batch`), check open status pull
requests and `build-<plan>` branches/worktrees, and read this thread's
[delivery checkpoint](../../references/delivery-checkpoint.md). Follow known
thread ids even after a title change, read relevant thread records (including
any coordinator recorded in the delivery checkpoint, whether live or already
settled) and linked work to verify exact ownership and liveness, and use only
the capabilities the host actually exposes (do not assume a thread list
includes branch information).

First, identify and set aside any verified stale artifacts belonging to
*unrelated earlier* settled or gone coordinators (such as leftover
`build-<plan>` branches, worktrees, or stale `in progress` records with no live
build): send nothing and wait on nothing for them, and keep a note of that
stale evidence to carry in any handoff below. Never let stale artifacts from an
unrelated earlier build skip checking for a coordinator already launched for
this merge or a distinct live build, and do **not** discard a settled
coordinator that was already launched for *this exact* Plan PR URL and verified
merge commit SHA (case 1 below handles it).

**Check the installed guidance when a handoff is due.** When case 3 or 4
below, or the copyable fallback, calls for sending, launching or showing the
handoff, first run the
[guidance preflight](../../references/guidance-preflight.md). Then repeat the
reconciliation above, because time has passed, and act on its result. Skip the
preflight when no handoff is due: under `plan only` or `merge only`, in case 1
or 2, or while waiting for another build. A refresh that fails with the
installation still stale holds the handoff, and this thread does not settle.

Then act on the first case that applies:

1. **A coordinator was already launched for this exact Plan PR URL and
   verified merge commit SHA** (verified from the delivery checkpoint and/or
   thread records, whether live or already settled): do not launch a duplicate.
   - If that verified coordinator is still live, reuse it, report its title and
     id, and go to [Settle](#7-settle).
   - If it has already finished and settled, do not launch a second build (even
     if unbuilt or dropped slices were reset to `proposed` when it finished):
     report the earlier coordinator's title, id, and outcome, note that any
     unbuilt slices require a fresh user pick, and go to [Settle](#7-settle).
2. **Ownership is unresolved:** a plausible coordinator thread, open status
   pull request, or `build-<plan>` branch/worktree cannot be verified as owning
   this merge, belonging to a distinct live build, or being stale from an
   unrelated earlier build. Hold the launch, report the unresolved evidence to
   the user, and do not settle yet.
3. **A distinct live build is already active for the same plan (or holds a
   prerequisite slice the user restricted this handoff to):**
   - If the active build can accept eligible slices from this merge, read that
     thread first. Under [one voice](../../references/threads.md#one-voice), if
     it is asking the user something, hold the message and tell the user here;
     otherwise send that coordinator one message carrying
     [the handoff](#what-the-handoff-carries) (including any stale evidence set
     aside above) so it adds eligible slices under
     [adding slices to a running build](../upshot-build/references/adding-slices.md),
     and launch no second build.
   - If the user restricted this handoff to slices that wait on another active
     build, send that build this thread's title and id as a thread to notify
     under the same one-voice rule, wait without polling, verify its report as
     [completion notifications](../../references/threads.md#completion-notifications)
     describe, and re-run this reconciliation before launching.
4. **No conflicting coordinator exists:** launch a new top-level coordinator
   thread running `upshot-build`—titled `Build: <plan label>` on branch
   `build-<plan>` for one plan, or `Batch: <labels>` on branch `build-batch`
   when the plan pull request spans several plans—from the freshly fetched
   default branch, passing the exact
   [branch name](../../references/plan-format.md#branch-names) with no prefix
   as [launching a thread](../../references/threads.md#launching-a-thread)
   describes. Carry [the handoff](#what-the-handoff-carries) (including any
   stale evidence set aside above) in its standalone first prompt. Immediately
   record the launched coordinator's thread id, Plan PR URL, and verified merge
   commit SHA in the delivery checkpoint so any repeated notification or
   resumed turn deduplicates cleanly.

Without `thread.launch` (after checking the live tool schema and deferred tool
search), go to [Without a thread to launch](#without-a-thread-to-launch).

### What the handoff carries

The receiver has not read this conversation, so the message stands alone. Open
it with this planning thread's title and id (confirming that no `plan only` or
`merge only` limit applies). Give it:

- **The skill to run:** `upshot-build`, by that name, with the text that
  [skills in a handoff](../../references/threads.md#skills-in-a-handoff) gives.
  This holds for a new thread, a message to a running build, and copyable
  text alike: none of them holds a path into this session's installation.
- **The plan:** its exact slug, path, and shared plan label (for each plan the
  plan pull request created or amended, noting whether it is a new plan or an
  amendment to an existing plan). Point to relevant decision and evidence
  sections in that merged revision, including any open choices the build needs.
- **The verified Plan PR and merge commit:** the plan pull request's URL, the
  verified merge commit SHA on the freshly fetched default branch, and the
  merge date—binding authorized scope to the slices and fields present at that
  merge commit.
- **Build mode and scope:** whole-plan auto-build mode (for a new plan, all
  open ungated slices at the merge commit; for an amending plan pull request,
  only slices added or materially modified by that pull request), or an
  explicit slice subset by reference with each slice's heading when the user
  restricted it. Say that this handoff comes from a verified merged plan so the
  build does not show its manual slice-picking menu.
- **Merge policies and overrides:** each slice's `Merge` item at the merge
  commit, plus every change the user made with or after the approval (their
  answer quoted with its date and recorded in this thread, by title and id, so
  the build can verify limits and changes as
  [messages between threads](../../references/threads.md#messages-between-threads)
  describes).
- **Active work in flight:** open pull requests, running builds, and any stale
  artifacts found during reconciliation that share files or touch the plan.
- **What is not authorized:** deployment, a release, work in another
  repository, and any merge beyond what each slice's policy allows.

Do not pass on a cross-provider answer. A build resolves its own answer
separately from planning.

### Without a thread to launch

Follow [the fallback](../../references/threads.md#fallback-when-thread-tools-are-absent).
When `thread.launch` is unavailable, do not silently become the build. Tell the
user that the plan merged at the verified merge commit, that no `plan only` or
`merge only` limit applies, and what to start: a new session that runs
`upshot-build` with [the handoff](#what-the-handoff-carries) above, which you
give them as copyable text to paste. If the user then asks for the build in
this session, start `upshot-build` here with the same handoff. When
`upshot-build` is not installed, say so and stop at the text.

## 7. Settle

Align this planning thread's title before its final report, following
[titles](../../references/threads.md#titles).

Before the report, reconcile this planning tree with the
[shared cleanup procedure](../../references/delivery-checkpoint.md#record-and-finish-worktree-cleanup).
Keep it while a build handoff still needs it. If the plan closed unmerged,
release eligible previews and preserve the work.

Report once, then settle:

- the plan pull request's URL and either its verified merge commit or that it
  closed without merging;
- for a merged plan with auto-build handoff: what was handed off (whole-plan
  auto-build or explicit subset, and the merge policies with any change) and
  where it went—the new or reused `Build: <plan label>`
  thread by title and id, the earlier already-settled coordinator's title, id,
  and outcome (noting that any unbuilt slices require a fresh user pick), the
  running build it joined, or the copyable fallback text;
- for a merged plan under `plan only` or `merge only`, or for a pull request
  closed without merging: that no build was launched, and each slice's state;
- any slices or handoffs held because of unresolved ownership or missing
  prerequisites, with the reason;
- worktree cleanup results and any deferrals with their retry owners;
- that nothing was deployed.

Settle this thread as [settling](../../references/threads.md#settling)
describes, as its last action. Do not settle while the plan pull request is
still open (including while watching it for merge, waiting for the user's
review or approval, or paused on an unresolved safety-valve escalation), while
waiting for another build's completion message, while ownership is unresolved,
while the [guidance preflight](../../references/guidance-preflight.md) holds
the handoff, or while a handoff message is held under
[one voice](../../references/threads.md#one-voice). Without `thread.settle`,
say in the report that the thread is finished.
