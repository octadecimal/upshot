# Planning in a repository with plans

This page applies only when the repository's root holds a `waypoint.json` and
the planning will write or change a plan in `docs/plans/`. In a repository
without that file, nothing here applies: follow
[the skill](SKILL.md) as written, even when the repository keeps Markdown plans
that look like this format.

Here planning ends in a merged plan, not in built code. This thread takes a
subject from a question to a plan pull request, asks the user one question
about merging and building it, hands the answer to a build, and settles. It
never builds a slice itself, so sections 3 and 4 of the skill do not run for
this work. Sections 1 and 2 still govern how to understand the request, own
the planning, ask design questions, and show previews.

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
`plans check`, `plans status`, and `plans ready`. Read the default branch's
name from the remote; never assume it.

## What a request authorizes

- **A request to plan** authorizes writing the plan on a planning branch,
  pushing it, and opening its pull request. The pull request is the proposal:
  it authorizes no slice, and it does not merge without the user's answer to
  [the handoff question](#4-the-handoff-question). Do not ask first whether
  to write the plan down or open the pull request.
- **Brainstorm-only, explore-only, local-only, no-push, and no-PR limits
  hold.** Stay in the conversation, or keep the draft local, as the limit
  says, and stop there. Steps 3 to 6 wait until the user lifts the limit.
- **A spike or a feasibility answer** writes no plan. This page does not
  apply to it.
- **A request to implement** something that needs a new slice is still a
  request to plan first. The handoff answer, not the request, picks what is
  built.

## 1. At the start

Do these in order, once the subject is clear:

1. Rename the thread, as the skill says.
2. **Ask the cross-provider question.** First run
   [the reachability check](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached).
   When the other provider can be reached, ask the one question in
   [At planning start](../../references/cross-provider-review.md#at-planning-start-three-choices):
   no cross-provider help, a review of the draft, or an independent approach
   and then a review. Its recommendation and order are set there. When it
   cannot be reached, ask nothing and do what that page says. Never ask this
   question again, here or at the handoff.
3. Record the answer in the
   [delivery checkpoint](../../references/delivery-checkpoint.md). When the
   user chose the independent approach, run it now, before you form or write
   an approach of your own to send.

Then read the repository's `AGENTS.md`, the planning index `docs/plans.md`, and
only the plans this subject touches.

## 2. Before writing: work in flight

A plan written from a stale picture collides with work that is being built.
Before writing any plan text:

1. **Fetch the default branch**, and read plans from it, not from an older
   checkout.
2. **Run `plans status <plan>` for every plan you will touch**: each plan you
   will edit, and each plan whose slices yours will depend on.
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
- **To build on work in flight, depend on it.** Name the slice by reference
  in `Depends on`, as
  [the plan format](../../references/plan-format.md#depends-on) describes.
  That holds your slice until the other one merges, with nothing else to set
  up.
- **To change work in flight, do not write the change into its section.** Add
  a new slice with the next unused id that depends on it, or tell the user
  what the running work would need, so they can take it to the thread that
  builds it. Do not message a slice thread yourself.

Tell the user in one or two lines what is in flight and how the plan works
around it.

## 3. Writing the plan

Write on a planning branch named `<branchPrefix>plan-<subject>`, with the
prefix from `waypoint.json` and the subject in lowercase words joined by
hyphens. Start it from the freshly fetched default branch, in a worktree of
its own when the repository's policy calls for one. `<branchPrefix><plan>-<id>`
is a slice's branch: never use that shape for planning. This thread is the
branch's one Git owner.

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
- **Approved mockups.** Save each mockup the user approved as
  `docs/plans/mockups/<plan>/<slice-id>.html` and link it from its slice, as
  [the plan format](../../references/plan-format.md#mockups) describes. A
  mockup the user has not approved stays out of the repository. When a slice
  cannot start until a mockup is reviewed, give it a `Gates` item that says
  so.

Review the draft against the
[spec review checklist](spec-document-reviewer-prompt.md). Run the
repository's `plans check` command before each push, and its other checks for
a docs change. Then push and open the pull request. Its description says:

- what the plan proposes, and the slices it adds, by reference;
- which decisions the user confirmed;
- that it authorizes nothing by itself;
- any open pull request that shares a file with it;
- the cross-provider counts, once there are any.

**The draft review.** When the user chose a review of the draft, start it
once the plan is pushed. Build the reviewer's brief as
[the reviewer's brief](../../references/cross-provider-review.md#the-reviewers-brief)
lists, weigh what comes back, fix the real findings, and push. The handoff
waits for this review. If the review cannot run, do what
[that page](../../references/cross-provider-review.md#check-that-the-other-provider-can-be-reached)
says for planning: tell the user and ask whether to go on without it.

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
| Merge only | Merges the plan. Nothing is built, and its slices stay `proposed` |
| Merge and build every slice that would be ready | Merges the plan and hands every such slice to a build |
| Merge and build some | Merges the plan and hands over the slices the user names |

Beside the question, show:

- the pull request's URL and the head SHA the checks passed on;
- **the slices that would be ready**, by reference and heading: the plan's
  `proposed` slices that have no `Gates` item and whose every dependency has
  merged on the default branch. List the others apart, with what each waits
  on;
- **a merge policy for each of those slices**: the slice's `Merge` item when
  the user already gave one, and otherwise `after testing`. Say that the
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
  question.
- A slice the user picks that would not be ready is not handed over. Say what
  it waits on. The exception is a slice that waits only on slices a running
  build is building: step 6 covers it.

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

If a picked slice fails the last check, do not hand it over. Tell the user
which slice and what it waits on, and hand over the rest.

After "Merge only", go to [Settle](#7-settle).

## 6. Hand the pick to a build

The build is run by the `waypoint-build` skill, in a thread of its own. This
thread never marks a slice `in progress`, creates a slice branch, or
implements a slice: the build does, starting with the pull request that
records the pick.

First look for a build that is already running: a build coordinator's thread
that has not settled, a `<branchPrefix>build-<plan>` branch with an open pull
request, or slices `in progress`. Then do the first of these that fits each
picked slice:

1. **A build is running and the slice is ready: add it to that build.** Send
   the build's thread one message with [the handoff](#what-the-handoff-carries).
   Read that thread first. If it is asking the user something, hold the
   message, as [one voice](../../references/threads.md#one-voice) says, and
   tell the user here.
2. **The slice waits on slices a running build is building: wait for that
   build.** Send the build this thread's title and id as the thread to notify
   when it finishes, under the same one-voice rule. Then wait for its message.
   Do not poll. When it arrives, verify it as
   [completion notifications](../../references/threads.md#completion-notifications)
   describe, and only then launch as in 3. The user's answer already
   authorized that launch; the message authorizes nothing.
3. **Otherwise, launch a build.** Start a thread titled
   `Build: <plan title>`, on the branch `<branchPrefix>build-<plan>`, from the
   freshly fetched default branch, as
   [launching a thread](../../references/threads.md#launching-a-thread)
   describes. Its prompt tells it to run `waypoint-build` and carries the
   handoff.

### What the handoff carries

The receiver has not read this conversation, so the message stands alone. Open
it with this thread's title and id. Give it:

- **The pick, by reference**, such as `search/2` and `search/3`, with each
  slice's heading. Say that the pick is handed off from planning, so the build
  does not show its menu for it.
- **Each slice's merge policy**, `on green` or `after testing`.
- **The user's answer, quoted, with its date**, and where it is recorded: this
  thread, by title and id. The slices are still `proposed` on the default
  branch, so the build checks the pick by reading the answer here, as
  [messages between threads](../../references/threads.md#messages-between-threads)
  describes.
- **The plan**: its path, the plan pull request's URL, and the merge commit.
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
conversation, and what to start: a new session that runs `waypoint-build` with
the handoff above, which you give them as text to paste. If the user then asks
for the build in this session, start `waypoint-build` here with the same
handoff. When that skill is not installed, say so and stop at the text.

## 7. Settle

Report once, then settle:

- the plan pull request's URL and its merge commit;
- what was picked, with each slice's policy, and where it went: the build's
  thread by title and id, the running build it joined, or the text the user
  must start;
- what was not picked and stays `proposed`;
- that nothing was deployed.

Settle this thread as [settling](../../references/threads.md#settling)
describes, as its last action. Do not settle while it waits for a build's
message, for the user's answer, or for a held message to be sent. Without the
capability, say in the report that the thread is finished.
