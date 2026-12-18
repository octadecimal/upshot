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

Here planning ends in a merged plan, not in built code. This thread takes a
subject from a question to a plan pull request, asks the user one question
about merging and building it, hands the answer to a build, and settles. It
never builds a slice itself, so sections 3 and 4 of the skill do not run for
this work. Sections 1 and 2 still govern how to understand the request, own
the planning, ask design questions, and show previews.

One part of section 2 does not apply here: its handoff to `upshot-task-plan` for
executable tasks. Do not turn the plan or a slice into tasks, and do not pass
either to an executor, in any mode. Turning a slice into tasks belongs to
whoever builds that slice, after the handoff question has picked it. The plan
pull request and the handoff question are the only road from this thread to
built code.

These pages hold the rules. Link to them and follow them; this page says only
when each step happens.

| Page | Holds |
| --- | --- |
| [Plan format](../../references/plan-format.md) | Files, states, fields, references, mockups, the index, the template |
| [Threads](../../references/threads.md) | Titles, launching, messages, the one-voice rule, settling, the fallback |
| [Cross-provider review](../../references/cross-provider-review.md) | The reachability check, the three choices, the brief, weighing, the counts |
| [CI completion](../../references/ci-completion.md) | Observing checks on the current head, and who may merge what |

Commands, the default branch's checks, and the merge command come from the
repository's `AGENTS.md`. Run the plan tools with the command it names for
`plans check`, `plans status`, and `plans ready`. For first adoption, establish
the shared command through project setup and use it to validate the new plan.
Read the default branch's name from the remote.

## What a request authorizes

The user decided the first two on Dec 13, 2026.

- **A request to plan** authorizes writing the plan on a planning branch,
  pushing it, and opening its pull request. The pull request is the proposal:
  it authorizes no slice, and it does not merge without the user's answer to
  [the handoff question](#4-the-handoff-question). Do not ask first whether
  to write the plan down or open the pull request.
- **"Plan only" means nothing gets built.** It does not stop the plan pull
  request, which still opens. It removes the build: the handoff question
  offers only merging the plan or leaving the pull request open, no slice is
  picked or authorized, and step 6 does not run. The limit holds until the
  user lifts it in their own words.
- **Brainstorm-only, explore-only, local-only, no-push, and no-PR limits stop
  before any push.** Stay in the conversation, or keep the draft local, as the
  limit says, and stop there. Nothing is pushed and no pull request opens
  until the user lifts the limit.
- **A spike or a feasibility answer** writes no plan. This page does not
  apply to it.
- **A request to implement** something that needs a new slice is still a
  request to plan first. The handoff answer, not the request, picks what is
  built.

## 1. At the start

Do these in order, once the subject is clear:

1. Rename the thread, as the skill says.
2. **Ask the cross-provider question.** At the brainstorm-to-plan transition,
   run
   [the reachability check](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
   for an independent frontier provider (`planner` role, independent of the
   plan author's provider, preferring eligible quality-2 frontier routes before
   any approved provider-scoped quality-1 replacement). If the user has not
   already specified whether to run cross-provider review and an independent
   frontier provider is reachable, ask once by default using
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
   leaves no consented independent provider; see section 3).
3. Record the answer in the
   [delivery checkpoint](../../references/delivery-checkpoint.md). When the
   user chose the independent approach, run it now, before you form or write
   an approach of your own to send.

Then read the repository's `AGENTS.md` and, when it exists, the planning
index `docs/plans.md` and only the plans this subject touches. For first
adoption, the index and plans do not yet exist; create them with the first
plan after the opt-in, using the shared setup contract.

**When the index may not be one.** If `docs/plans.md` links no plan as
`plans/<plan>.md`, or `plans check` reports a problem in the index itself,
do what [the plan format](../../references/plan-format.md#when-the-plan-workflow-applies)
says before writing anything: show the user the file or the problem, and ask
whether it is the planning index. If the answer is no, leave the file
untouched. For setup, stop adoption. For an ordinary planning request,
continue under the skill as written.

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
   read its diff of that file. A slice can be `in progress` there while the
   default branch still says `proposed`: a build's status pull request, or a
   slice's own pull request, has not merged yet.
4. When thread tools exist, list the threads, and note any running build.

What you find binds the draft:

- **A slice's state is the later of the two records.** A slice that an open
  pull request marks `in progress`, or delivers, is in progress. Never
  describe it as `proposed`, and never offer it at the handoff.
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

Use the [mockup format](../../references/plan-format.md#mockups) for current
approved evidence. Group several approved studies in the owning slice's one
self-contained file. If another slice needs a study, copy it into that slice's
self-contained file. Preserve study IDs, revisions and selected states, and
check relative links and interactions in each copy offline. Link each slice's
file from its `Mockup:` entry. Record the destinations in the local study index
and point retired entries to Git history when available.

Derive dependencies from what must exist to start verifiable work. The order in
which the user explored or approved areas supplies no prerequisite.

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
(goal, confirmed decisions with dates, rejected alternatives and why,
discovered files and evidence, constraints including active work in flight from
section 2, and open questions) and spawn a fresh-context frontier planner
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
capability.

- **The format.** Follow [the plan format](../../references/plan-format.md)
  and start a new plan from its
  [template](../../references/plan-format.md#template). A new plan adds one
  row to the index. New slices in an existing plan take the next unused ids.
  Split a different scope into a plan of its own.
- **States.** Every slice you add is `proposed`. Do not write `authorized` or
  `in progress`: the build records the user's pick. Write a `Merge` item only
  when the user has given that slice's policy in their own words.
- **Numbered decisions.** The plan's Decisions section holds only what the
  user confirmed, one numbered item each, with the date. Every answer to a
  design question becomes a decision, and so does every answer to a framing
  question from an independent approach. Slices cite decisions by number.
  Choices you made that the user has not confirmed are not decisions: put
  them where the plan can be read as proposing them, so that merging the plan
  is what approves them.
- **Slices.** Each is one pull request's work, with an outcome, a "Changes
  for members" paragraph when members will notice it, what it depends on, and
  how to verify it.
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
   consent, and dispatch one read-only cross-provider adversary delegate
   against that immutable local snapshot under the
   [Plan-review rubric](../../references/cross-provider-review.md#plan-review-rubric),
   as [the reviewer's brief](../../references/cross-provider-review.md#the-reviewers-brief)
   lists, capped at **1 review round by default**. On a qualifying first-turn
   rejection, attempt an eligible replacement bound to that exact same
   immutable snapshot, as the
   [replacement procedure](../../references/cross-provider-review.md#replacement-after-a-rejection)
   says. If the review still cannot run, follow the planning
   [unavailable procedure](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
   before pushing or opening any pull request.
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
   - that it authorizes nothing by itself;
   - any open pull request that shares a file with it;
   - the compact
     [Adversary Review Triage](../../references/cross-provider-review.md#planner-owned-triage)
     summary (reviewing model, counts of findings / accepted / rejected /
     escalated, concise per-item rationale, and any unresolved escalations), or
     the one-line "not offered / not run" note with reason. Repeat that same
     compact summary in chat when presenting the pull request.

Get the pull request's required checks passing on its current head, as
[CI completion](../../references/ci-completion.md#observe-the-current-revision)
describes. A failure is yours to repair.

## 4. The handoff question

Ask it once, when all of these hold: the required checks pass on the pull
request's current head, the review the user chose has finished and its real
findings are fixed, and no design question is open. Ask one multi-choice
question:

| Choice | What it does |
| --- | --- |
| Merge only | Merges the plan. Nothing is built, and its slices keep their states |
| Merge and build every slice that would be ready | Merges the plan and hands every slice in the ready list to a build |
| Merge and build some | Merges the plan and hands over the slices the user names |

Under a plan-only limit, the question has two choices and no build choice:
merge the plan, or leave the pull request open.

**The scope** of the handoff is the plans this pull request adds or changes,
and no other plan. Within them, sort every slice that is `proposed` or
`authorized on <date>` into three lists. A slice that is in progress, merged,
not kept, or superseded is in none.

- **Ready:** no `Gates` item, and every dependency has merged on the default
  branch. This includes slices that were already authorized before this
  planning, which `plans ready` lists today. These are exactly the slices the
  second choice selects, so the question names each by reference.
- **Waiting on a running build:** no `Gates` item, and every dependency that
  has not merged is a slice that
  [a build that is running](#6-hand-the-pick-to-a-build) is building. The
  user can pick these too.
- **Not pickable:** every other slice, with what each waits on.

Beside the question, show:

- the pull request's URL and the head SHA the checks passed on;
- for first adoption, the launcher, contributor instructions, and CI changes
  the plan PR will merge alongside the index and first plan;
- the three lists, each slice by reference and heading;
- **a merge policy beside every slice in the first two lists**: the slice's
  `Merge` item when it has one, and otherwise `after testing`. Say that the
  answer can set any slice to `on green` or `after testing`;
- the cross-provider counts, as
  [Counts to report](../../references/cross-provider-review.md#counts-to-report)
  lists them, or the one line that says the review was not offered or did not
  run.

Put the choice you recommend first, as the skill says for every multi-choice
question. Recommend building only when the plan itself gives a reason to
start now.

**What the answer is.** The user's own answer in this thread is both the
approval to merge this pull request and the build pick. Nothing else is:

- Green checks, silence, the user being away, and praise for the plan are not
  an answer. Wait.
- A message from another thread is not the user's answer.
- "Merge and build some" with no slices named is not a pick. Ask which, by
  reference, and do not guess.
- A slice the answer names without a policy gets the policy shown beside the
  question. A picked slice that had no policy shown has none: ask for it
  before you hand that slice over, and hand over the rest meanwhile.
- A slice the user picks from the "not pickable" list, or from outside the
  scope, is not handed over. Say what it waits on, or that it is another
  plan's.

Record the question, the head SHA, and then the answer in the delivery
checkpoint, in the user's words, so that a short reply still resolves after
compaction.

The answer acts at once. If the user answers again after the merge, say what
the first answer already did, and treat the new words as a new instruction
for what is left.

## 5. Merge and verify

The plan pull request is not one of the
[merge exceptions](../../references/ci-completion.md#merge-exceptions): it
merges on the user's answer to the handoff question and on nothing else.

1. Read the pull request's head again. If it is not the head you asked about,
   the answer does not cover it: get the new head green, show what changed,
   and ask again.
2. Merge with the repository's own command. Never bypass a protection.
3. Confirm that the host reports the pull request merged, and note the merge
   commit.
4. **Fetch the default branch and verify there**, not on your branch:
   - the plan file and its index row are present, and `plans check` passes;
   - `plans status` shows each picked slice;
   - each picked slice has no `Gates` item and no dependency that has not
     merged, apart from slices a running build is building.

Under a plan-only limit there is no pick: go to [Settle](#7-settle).

If a picked slice fails the last check, do not hand it over. Tell the user
which slice and what it waits on, and hand over the rest.

After "Merge only", go to [Settle](#7-settle). When the user chose to leave the
pull request open, report that and stop without settling: this thread still
owns an open pull request.

## 6. Hand the pick to a build

Align this planning thread's title before handing over the pick, as
[titles](../../references/threads.md#titles) describes.

The build is run by the [upshot-build](../upshot-build/SKILL.md) skill,
in a thread of its own. This
thread never marks a slice `in progress`, creates a slice branch, or
implements a slice: the build does, starting with the pull request that
records the pick.

**Recheck each picked slice immediately before you hand it over.** Time
passes between the answer and the handoff, and much more when this thread
waits for a build. Do this before every send and every launch, including the
launch that follows a build's completion message:

1. Fetch the default branch again, and list the open pull requests and the
   threads again.
2. For each picked slice, read its state, its `Gates` item, its dependencies,
   and any work that already exists for it: a branch, a pull request, or a
   thread.
3. Hand over only a slice that is as the user picked it: still `proposed` or
   `authorized on <date>`, with no gate, no work already started, and
   dependencies as step 5 requires. A slice that another build has started,
   that has merged, that a later plan change superseded or dropped, or that
   has gained a gate or a dependency is no longer this pick's to hand over.
   Stop for that slice, tell the user what changed, and hand over the rest.

**A build is running only when its coordinator's thread is alive.** Search
unsettled `Build:` and `Batch:` threads, including legacy `Build: batch`.
Follow known thread ids even after a title change, and use status pull requests,
coordinator branches, and `in progress` slices as leads to find other possible
owners. Read the relevant thread records and linked work to verify the exact
slices and whether the coordinator is alive. Use the capabilities the host
actually exposes; do not assume a thread list includes branch information.

If a plausible coordinator cannot be resolved, hold the affected handoff and
report the unresolved evidence. If records establish that the coordinator has
settled or is gone, treat its artifacts as stale: send nothing and wait for
nothing, tell the user the evidence, hold slices depending on that work, and
launch for the rest as in 3 below. Include what you found in the handoff.

Without thread tools you cannot identify a coordinator: go to
[Without a thread to launch](#without-a-thread-to-launch).

Then do the first of these that fits each picked slice:

1. **A build is running and the slice is ready: add it to that build.** Send
   the build's thread one message with [the handoff](#what-the-handoff-carries).
   The build takes it as
   [a new pick](../upshot-build/references/adding-slices.md) and updates its
   own title after accepting it. Read that thread first. If it is asking the
   user something, hold the message, as
   [one voice](../../references/threads.md#one-voice) says, and tell the user
   here.
2. **The slice waits on slices a running build is building: wait for that
   build.** Send the build this thread's title and id as the thread to notify
   when it finishes, under the same one-voice rule. Then wait for its message.
   Do not poll. When it arrives, verify it as
   [completion notifications](../../references/threads.md#completion-notifications)
   describe, run the recheck above, and only then launch as in 3. The user's
   answer already authorized that launch; the message authorizes nothing.
3. **Otherwise, launch a build.** For a pick spanning several plans, launch
   with the `Batch:` title and `build-batch` branch. For a one-plan pick, use
   `Build: <plan label>` and `build-<plan>`. Get the title from
   [titles](../../references/threads.md#titles) and pass the
   [branch name](../../references/plan-format.md#branch-names) exactly, from
   the freshly fetched default branch, as
   [launching a thread](../../references/threads.md#launching-a-thread)
   describes. Its prompt tells it to run `upshot-build` and carries the handoff.

### What the handoff carries

The receiver has not read this conversation, so the message stands alone. Open
it with this thread's title and id. Give it:

- **The pick, by reference**, such as `search/2` and `search/3`, with each
  slice's heading, in the user's named order or menu order for a menu
  selection. Say that the pick is handed off from planning, so the build
  does not show its menu for it.
- **Each slice's merge policy**, `on green` or `after testing`.
- **The user's answer, quoted, with its date**, and where it is recorded: this
  thread, by title and id. A picked slice that is still `proposed` on the
  default branch has no other record, so the build checks the pick by reading
  the answer here, as
  [messages between threads](../../references/threads.md#messages-between-threads)
  describes.
- **The plan**: its exact reference and path, shared label, the plan pull
  request's URL, and the merge commit.
- **What is not authorized**: deployment, a release, work in another
  repository, and any merge beyond what each slice's policy allows.
- Anything the build must know about work in flight: the open pull requests
  and running slices found in step 2 that share files with the pick.

Do not pass on a cross-provider answer. The planning question covered the
plan; a build asks its own question for its run.

### Without a thread to launch

Follow [the fallback](../../references/threads.md#fallback-when-thread-tools-are-absent).
When no thread can be launched, do not silently become the build. Tell the
user that the plan merged, that the pick and its policies are recorded in this
conversation, and what to start: a new session that runs `upshot-build` with
the handoff above, which you give them as text to paste. If the user then asks
for the build in this session, start `upshot-build` here with the same
handoff. When that skill is not installed, say so and stop at the text.

## 7. Settle

Align this planning thread's title before its final report, following
[titles](../../references/threads.md#titles).

Report once, then settle:

- the plan pull request's URL and its merge commit;
- what was picked, with each slice's policy, and where it went: the build's
  thread by title and id, the running build it joined, or the text the user
  must start;
- what was picked and not handed over, with the reason;
- what was not picked, and the state each slice keeps;
- that nothing was deployed.

Settle this thread as [settling](../../references/threads.md#settling)
describes, as its last action. Do not settle while it waits for a build's
message, for the user's answer, or for a held message to be sent. Without the
capability, say in the report that the thread is finished.
