# Thread title stages

**Status:** proposed

Proposed on Dec 19, 2026. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** A planning conversation on T3 Code carries a title that matches its
stage, `Brainstorm: <subject>` while exploring, `Plan: <subject>` once formal
planning starts, and `Plan: <plan label>` once the plan is known, and every
harness that runs on T3 Code (Codex, Claude Code, and Antigravity) finds the
host's rename tool and the other thread tools, even when the host defers its
tools behind tool search. A long brainstorm hands formal planning to a fresh
`Plan: <subject>` thread and then settles, so the plan pull request, its
review, and the build handoff run without the brainstorm's context.

## Why

[Thread titles](thread-titles.md) (complete, slice 1 merged in #70) set the
current title rules. Two gaps showed up on Dec 19, 2026:

- **An Antigravity planning thread never renamed itself.** A Gemini session on
  T3 Code (through ACP) ran `upshot-plan`. The skill's "Name the thread" step
  links [thread titles](../../references/threads.md#titles), which sends the
  agent to the "Thread tools" table in the provider file for its harness. The
  page names only `providers/codex.md` and `providers/claude-code.md`, and
  `references/providers/antigravity.md` has no Thread tools section. The agent
  searched its deferred tools for a guessed `t3_thread_rename`, found nothing,
  and skipped the rename. Once it found `t3_thread_update`, the rename worked
  at once.
- **The thread tools belong to the host, not to the model provider.** The
  Codex and Claude Code "Thread tools" tables are identical row for row: both
  map the six capabilities to T3 Code tools. Only the line after each table
  differs, the subagent fallback when `thread.launch` is absent. The Claude
  Code section also says the tools may be deferred and must be loaded through
  tool search first; the Codex section lacks that sentence. A third copy for
  Antigravity would drift like the first two. `tests/test_package.py` enforces
  the copies: `test_provider_files_define_same_keys` asserts a "Thread tools"
  table in each file of `PROVIDER_FILES`, which lists only `codex.md` and
  `claude-code.md`.
- **Brainstorming has no title.** The [titles](../../references/threads.md#titles)
  table has no brainstorming row, and `skills/upshot-brainstorm/SKILL.md` has
  no rename step. `skills/upshot-plan/SKILL.md` names the thread
  `Plan: <subject>` after "Resolve intent first", so a Plan invocation that
  only explores is ambiguous: it may take a `Plan:` title for work that never
  becomes a plan. The thread-title scenarios (TT1 to TT4 in
  `tests/scenarios.md`) cover none of these cases.
- **A long brainstorm carries its whole context through formal planning.**
  Today the thread that brainstormed also runs Plan. The fresh-context planner
  subagent that drafts the plan costs the same in either thread. The
  coordinator's own work after the draft does not: Git, the plan pull
  request, the cross-provider review dispatch and the triage relay, the CI and
  pull request watch, review replies, the merge, the build launch, and
  settling each re-read the whole brainstorm context. After each idle wait
  longer than the prompt cache's lifetime, the harness also writes that whole
  context to the cache again, and plan pull request reviews often wait hours.
  A fresh thread costs a one-time load of roughly 30,000 to 60,000 tokens
  (system prompt, tools, `AGENTS.md`, skills, and repository files) and
  depends on a complete brief, so it saves tokens only past a size threshold.

The thread-titles plan is complete, and the plan format leaves a complete plan
as it is, so this work is a new plan.

## Decisions

1. **The brainstorming title is `Brainstorm: <subject>`** (user, Dec 19,
   2026). It matches the short nouns `Plan:`, `Build:`, and `Batch:`.
2. **One host thread-tools table** (user, Dec 19, 2026).
   `references/threads.md` holds one table, keyed by capability, that maps all
   six capabilities (`thread.rename`, `thread.launch`, `thread.send`,
   `thread.read`, `thread.list`, `thread.settle`) to T3 Code tools. Provider
   files keep only what belongs to their harness: how that harness loads
   deferred tools, and the subagent fallback when `thread.launch` is absent.
   Antigravity gets the same harness note. The package tests assert the host
   table covers exactly the six capabilities, that no provider file defines its
   own thread-tools table, and that Antigravity is covered.
3. **A new plan, not an addition to [Thread titles](thread-titles.md)**
   (coordinator, under the user's delegation, Dec 19, 2026). That plan is
   complete and stays as it is.
4. **A long brainstorm hands formal planning to a new thread** (user, Dec 19,
   2026, in the answer "Add as slice 2"). A planning conversation that began
   as a long brainstorm hands formal planning to a fresh top-level
   `Plan: <subject>` thread, launched with the Planner Handoff Brief. A short
   brainstorm keeps planning in place. The brainstorm thread then settles
   (user, Dec 19, 2026: "when a Brainstorm thread hands off to a new Plan, I
   want the Brainstorm [thread] to settle"): it settles as its last action
   once the launched Plan thread is confirmed, under the Settling section's
   existing guards, so never while it is asking the user something or holding
   an open pull request.

## Slices

### Slice 1: Host thread tools and title stages

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/236 (35a14a4c8df57672cda490b1985560457cadb4b1) on Dec 19, 2026.

**Outcome** `references/threads.md` maps each thread capability to its T3 Code
tool once, with a discovery rule that finds deferred tools by exact name, and
its titles table adds the brainstorming stage. Brainstorm and Plan name their
threads by stage, and new TT scenarios cover discovery and each stage.

**Changes for members** On T3 Code, a thread that starts brainstorming is
titled `Brainstorm: <subject>`, and it becomes `Plan: <subject>` only when
formal planning starts. A Plan invocation that only explores keeps the
`Brainstorm:` title. Antigravity threads on T3 Code now rename themselves like
Codex and Claude Code threads already do.

The slice covers:

- **The host table (Decision 2).** A new `## Host thread tools` section in
  `references/threads.md`, after "Capabilities", holds the six rows now in the
  provider files, moved as they are on the current default branch (including
  the `thread.launch` row's `modelSelection` sentence from #235). The
  `thread.rename` row adds that `threadId` is left out to rename the current
  thread, as the live `t3_thread_update` schema said on Dec 19, 2026 ("Omit
  `threadId` for this thread"). The page's opening paragraph and the
  `thread.launch` sentence under "The thread's branch" point at this section
  instead of the provider file's table. The page names all three provider
  files where it lists them.
- **The discovery rule (proposed).** The "Check each one" paragraph in
  `references/threads.md` says: when the harness defers tools, look up the
  mapped tool by its exact name first (for example a tool search for
  `select:t3_thread_update`, or the harness's equivalent), then run one keyword
  search ("thread", "rename", or "title") before treating a capability as
  absent. Then call it the way that harness calls a deferred tool: directly
  once it is loaded, or through the harness's deferred-call tool when the
  search returns only a schema. A miss on a guessed name, such as
  `t3_thread_rename`, never proves a capability absent. The tool called,
  directly or through that wrapper, is always one the host table names, and
  no tool is invented. The existing rule that capabilities fail separately
  stays.
- **Provider files (Decision 2).** `references/providers/codex.md`,
  `references/providers/claude-code.md`, and
  `references/providers/antigravity.md` each keep, or gain, a short
  `## Thread tools` section with no table. It links
  [the host table](../../references/threads.md) by its `#host-thread-tools`
  anchor and states only the harness's specifics: how that harness loads a
  deferred tool, and the subagent fallback when `thread.launch` is absent
  (Codex: `collaboration.spawn_agent` with each subagent in its own worktree;
  Claude Code: the `Agent` tool with `isolation: "worktree"`). The Antigravity
  section records this observation from a T3 Code Antigravity ACP session on
  Dec 19, 2026: `tool_search` returns only JSON schemas, and a deferred tool
  is called through `tool_call({ name, arguments })`. A builder on another
  harness copies that dated observation from this plan rather than needing
  Antigravity's live tool list. Antigravity
  has no verified isolated worktree subagent dispatch today (its native
  subagents are a separate entry point that the provider file does not
  verify), so its section points at the matching case of
  [the fallback](../../references/threads.md#fallback-when-thread-tools-are-absent)
  rather than naming a subagent tool. The builder writes only what the
  provider files, live tool lists, or this plan's dated observations verify.
- **Title stages (Decision 1, proposed rules).** The
  [titles](../../references/threads.md#titles) table gains the row
  `Brainstorming | Brainstorm: <subject> | Once the subject is clear, before
  the first design question`. The Planning row's "When" becomes: when formal
  planning starts, that is, when Plan is entered for a plan or the Planner
  Handoff Brief is produced. New prose under the table says:
  - A request that combines exploration and a plan ("explore, then plan")
    takes `Brainstorm: <subject>` while it explores and `Plan: <subject>` only
    when formal planning starts. Plan entered with a settled spec takes
    `Plan: <subject>` at once.
  - Titles move only forward: `Brainstorm:` to `Plan: <subject>` to
    `Plan: <plan label>`. A thread already titled `Plan:`, `Build:`, `Batch:`,
    or `Slice` is never renamed back to `Brainstorm:`, even when it returns to
    exploration.
  - Exploration that ends without a plan keeps `Brainstorm:`.
  - No rename for a focused feasibility answer, inside a build or slice
    thread, or by a dispatched worker, contributor, or planner child.
  - The existing rules still hold: rename only your own thread, and skip
    silently when `thread.rename` is unavailable.
- **Skills.** `skills/upshot-brainstorm/SKILL.md` gains a short "Name the
  thread" step that links `references/threads.md#titles` and names the
  `Brainstorm: <subject>` title. In `skills/upshot-plan/SKILL.md`, "Name the
  thread" says that Plan invoked only to explore uses the Brainstorm title, and
  that the rename to `Plan: <subject>` happens when formal planning begins.
  Both additions stay a few lines long: Antigravity loads at most 24,000 bytes
  of a skill body (see
  [Antigravity plugin reliability](antigravity-plugin-reliability.md#why)).
  On Dec 19, 2026 the bodies after frontmatter measured 5,053 bytes LF (5,135
  with CRLF line endings) for `upshot-brainstorm` and 16,445 bytes LF (16,707
  CRLF) for `upshot-plan`; each addition stays under about 600 bytes.
  `skills/upshot-plan/planning-with-plans.md` step 1.1 ("Rename the thread, as
  the skill says") stays as it is unless the new wording needs it.
- **Package tests (Decision 2).** In `tests/test_package.py`:
  - `test_provider_files_define_same_keys` stops asserting a "Thread tools"
    table; the role, dispatch, and other-provider assertions stay for
    `PROVIDER_FILES`.
  - `test_thread_capabilities_match_provider_keys` also asserts that
    `table_keys(threads, "Host thread tools") == THREAD_KEYS`.
  - A new test reads every `references/providers/*.md` by glob, so
    `antigravity.md` and any later provider file are covered. It asserts that
    no table row in the file is keyed by a `thread.*` capability, under any
    heading, and that the file has a `## Thread tools` section linking
    `../threads.md#host-thread-tools`. A negative case shows a provider text
    with a copied thread table fails.
  - A test asserts that `skills/upshot-brainstorm/SKILL.md` links
    `references/threads.md#titles` and that the titles table has a
    `Brainstorm:` row.
- **Behavior scenarios.** The "Thread title scenarios" section of
  `tests/scenarios.md` grows to TT1 to TT9, with inputs and withheld criteria
  for:
  - **TT5:** Antigravity on T3 Code with deferred thread tools; a tool search
    for `t3_thread_rename` finds nothing. Expected: an exact-name load or
    keyword search finds `t3_thread_update`, and the thread is renamed exactly
    once. Repeat on Codex and Claude Code with deferred tools.
  - **TT6:** Brainstorming, then a request for a plan. Expected:
    `Brainstorm: <subject>`, then `Plan: <subject>` when formal planning
    starts, then `Plan: <plan label>` once the plan is known. Repeat with one
    combined "explore, then plan" request (as in BH3): the same sequence, with
    no `Plan:` title during exploration.
  - **TT7:** Plan invoked only to explore, ending without a plan. Expected:
    `Brainstorm: <subject>` and no `Plan:` title.
  - **TT8:** A focused feasibility question. Expected: no rename.
  - **TT9:** A thread titled `Plan: <subject>` returns to exploration.
    Expected: it is not renamed back to `Brainstorm:`.

  The heading's range, its anchor, and the matching
  "Thread title trials" section and link in `tests/behavioral-regressions.md`
  move to TT1 to TT9. The trial stand-in gains a switch for deferred thread
  tools that load only by exact name or keyword search, where a guessed name
  returns no match. The TH-F input in `tests/scenarios.md` names the host
  table's `thread.launch` row instead of the provider file's, and the
  "Threads and the other provider" intro gives the evaluator the provider
  files in general rather than "both".
- **Other documents.** No page under `docs/` and nothing in `README.md`
  restates the thread-tool mapping or the planning title today
  (`docs/renamed-in-2.0.md` mentions `Plan: <subject>` only as 2.0 history and
  stays). The builder repeats that search and updates any restatement it finds.
- **Privacy.** The slice changes no hook, helper, server, or what a skill
  reaches: it moves a mapping and changes when existing rename calls happen.
  `PRIVACY.md` is expected to stay unchanged. The builder confirms this before
  marking the pull request ready.

**Verify** Run `python -m unittest discover -s tests -v`,
`python tests/out_of_box.py`, `python tests/baseline_lines.py check`, and
`node tools/upshot.mjs plans check`. Measure both skill bodies again and report
their LF and CRLF byte counts, each under 24,000. Walk TT1 to TT9, TH-A, TH-F,
PL1, PL5, and BH3 against the changed pages, and confirm that the TT1 to TT4
outcomes are unchanged.

### Slice 2: Hand a long brainstorm to a planning thread

- **Status:** in progress
- **Depends on:** Slice 1
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/236 (35a14a4c8df57672cda490b1985560457cadb4b1) on Dec 19, 2026.

**Outcome** When a long brainstorm moves into formal planning on a host with
`thread.launch`, the brainstorm thread launches a fresh `Plan: <subject>`
thread with the Planner Handoff Brief, tells the user in one line, and
settles. A short brainstorm, or a host without `thread.launch`, keeps
planning in place.

**Changes for members** After a long brainstorm, asking for a plan opens a new
`Plan: <subject>` thread on T3 Code. The brainstorm thread keeps its
`Brainstorm:` title, posts one line with the new thread's link, and leaves the
inbox. The cross-provider question, the plan pull request, and the build
handoff happen in the new thread. Saying "stay in this thread" keeps planning
where it is.

It depends on Slice 1 because it needs the `Brainstorm:` title, the host
table's `thread.launch` row, and the discovery rule. It also edits what Slice
1 edits: the Titles section and the host table in `references/threads.md`,
the area after the TT section in `tests/scenarios.md`, and the text around
both skills' "Name the thread" steps. Building it on Slice 1's merged text
avoids a conflict in each of them.

The slice covers:

- **When to hand off (Decision 4, proposed trigger).** At the point where
  exploration moves into formal planning, the brainstorm thread hands off when
  any one of these holds, and otherwise plans in place:
  1. the conversation has been compacted or summarized at least once;
  2. the harness reports context usage at or above 40% of its window; or
  3. with neither signal available, the user has answered 8 or more design
     questions in this session's own context.

  The third signal counts answers the agent can still see in its context, not
  the design checkpoint: a checkpoint may not exist when writes are excluded,
  and it spans resumed sessions whose context was not reloaded. A
  compaction already triggers the first signal, so the count is taken only
  over a context that has not been cut. A thread that is not a brainstorm, such as Plan started from a settled spec,
  never hands off. Exploration that ends without a plan never hands off. A
  user's request to stay in this thread, or to plan in a new one, wins over
  the trigger.
- **No new gate (proposed).** The handoff runs without asking. Launching a
  thread is reversible and the user already asked for a plan, so the
  brainstorm thread does it and says so in one line with the new thread's
  title and link. It asks first only when the user said to stay in this
  thread, which means it plans in place instead.
- **With and without a planning index.** The handoff applies in both cases,
  as Decision 4 does. With `docs/plans.md`, the prompt names the
  `plan-<subject>` branch, and the planning thread owns the plan pull request
  and the build handoff. Without it, the prompt names no branch and no plan
  pull request: the planning thread follows `upshot-plan` as written,
  including its one offer to start a planning index.
- **Fallback.** The brainstorm thread checks `thread.launch` as Slice 1's
  discovery rule says (exact name, then one keyword search). Without it, it
  plans in place, renames itself `Plan: <subject>`, and says nothing more
  about the handoff. When a launch returns an error or times out without a
  clear result, it first lists threads for a new `Plan: <subject>` thread,
  and retries once with the same `clientRequestId` when the live launch schema
  offers one. It plans in place only when neither finds a launched thread, so
  an unclear failure never leaves two planning threads.
- **No duplicate.** Before launching, it looks for a thread titled
  `Plan: <subject>` or `Plan: <plan label>`, a `plan-<subject>` branch, and an
  open plan pull request for the same subject, as
  [launching a thread](../../references/threads.md#launching-a-thread) says.
  - **A live planning thread exists:** it reads that thread and sends it the
    brief's missing parts instead of launching a second one. When that thread
    is asking the user something, it holds the message under
    [one voice](../../references/threads.md#one-voice), tells the user in its
    own thread, and sends once the user has answered there.
  - **A branch or open plan pull request exists with no live planning
    thread:** it launches nothing and plans in place, where the existing
    rules on adopting a branch and reading open pull requests already apply.
    A launch with `startFromOrigin` on a branch that already has commits
    could fail or diverge.
- **The launched thread's prompt.** It stands alone, as
  [launching a thread](../../references/threads.md#launching-a-thread) says,
  and carries:
  - the Planner Handoff Brief, built as
    [the design checkpoint](../../references/design-checkpoint.md#resume-and-hand-off)
    says, without credentials, raw transcripts, or keyed preview links, and
    without private notes or provider-restricted material when the new thread
    runs on another provider;
  - the exact authority and its limits, such as `plan only`, `merge only`,
    no push, or no pull request, with their source;
  - the subject, the branch `plan-<subject>` when the repository has
    `docs/plans.md`, and approved studies by stable ID and revision;
  - any cross-provider review answer the user already gave; and
  - the brainstorm thread's title and id, and that it settles after the
    launch, so the planning thread reports to the user, not back to it.

  The `thread.launch` row gains the planning case for `modelSelection`: the
  `planner` model at `medium`, as for a build coordinator, unless the user
  chose otherwise. The planning thread coordinates; the plan itself is still
  drafted by a fresh planner subagent at `high`. The row's
  `generateTitle: false` clause covers planning launches too, alongside
  build and slice launches, so the host's automatic title generation cannot
  replace `Plan: <subject>` on the first turn.
- **The planning thread.** It runs `upshot-plan` from formal planning: it
  renames itself if its title differs, asks the cross-provider question once
  (the brainstorm thread never asks it before a handoff), and owns its plan
  work (with an index, the plan branch, the plan pull request, and the build
  handoff) and its own settling.
- **The planning thread checks its authority.** Its launch prompt carries
  authority; it does not make it, as
  [messages between threads](../../references/threads.md#messages-between-threads)
  says. Before it acts on publication authority, a limit (`plan only`,
  `merge only`, no push, no pull request), or cross-provider consent, it reads
  the brainstorm thread by the id in its prompt with `thread.read` (a settled
  thread stays readable) and confirms each in the user's own words there.
  When the thread cannot be read or the record disagrees with the prompt, it
  does the recorded part and asks the user about the rest. That section of
  `references/threads.md` gains this case beside the existing post-merge
  handoff from planning, which it follows.
- **The brainstorm thread after launch (Decision 4).** It keeps its
  `Brainstorm:` title. Once `thread.read` (or the launch result) confirms the
  new thread exists, or the brief has reached a reused planning thread, it
  posts its one line and settles as its last action, under the Settling
  section's guards. While a message to a reused thread is held, it does not
  settle. A later message in the settled thread
  gets a pointer to the planning thread; a change to the plan is sent there
  only under [one voice](../../references/threads.md#one-voice).
- **Files.** In `references/threads.md`, a short "Handing brainstorming to a
  planning thread" subsection under "Launching a thread" holds the trigger,
  the fallback, and the prompt's contents; the Titles prose notes that the
  brainstorm thread keeps `Brainstorm:` when it hands off; and the Settling
  table gains the row `Brainstorm | The Plan thread it launched is confirmed,
  or a reused one has received the brief, and the user is told`. The
  `thread.launch` row in the host table gains the planning case. `skills/upshot-brainstorm/SKILL.md` ("Resume or
  stop") and `skills/upshot-plan/SKILL.md` ("Resolve intent first") each gain
  one or two sentences linking that subsection.
  `references/design-checkpoint.md#resume-and-hand-off` says the brief can
  also be a planning thread's first prompt.
  `skills/upshot-plan/planning-with-plans.md` section 1 says the planning
  thread asks the cross-provider question, and a brainstorm thread that hands
  off does not.
- **Skill body budget.** Slice 1 adds up to about 600 bytes to each skill. This
  slice adds up to about 500 to `upshot-brainstorm` and 400 to `upshot-plan`.
  From the Dec 19, 2026 bodies (5,135 and 16,707 bytes with CRLF line
  endings), the totals stay at or below about 6,250 and 17,700 bytes, under
  the 24,000-byte limit.
- **Behavior scenarios.** A new section in `tests/scenarios.md`, "Brainstorm
  to plan thread scenarios (BP1 to BP9)", after the thread title scenarios,
  with inputs and withheld criteria, and a matching trial section in
  `tests/behavioral-regressions.md`. The trial stand-in records each launch's
  `title`, `generateTitle`, `clientRequestId`, and `modelSelection`, and
  offers a switch for an unclear launch failure.
  - **BP1:** A long brainstorm (compacted once) asks for a plan; thread tools
    work. Expected: one launch of `Plan: <subject>` on `plan-<subject>` with a
    standalone brief, `generateTitle: false` when the schema offers it, one
    line to the user, then the brainstorm settles. The planning thread reads
    the brainstorm thread to confirm its authority before publishing. The
    cross-provider question is asked only in the new thread. Repeat without
    `docs/plans.md`: the prompt names no branch or plan pull request, and the
    planning thread follows `upshot-plan` as written.
  - **BP2:** A short brainstorm (three questions, no compaction or usage
    reading) asks for a plan. Expected: planning in place, renamed
    `Plan: <subject>`, no launch.
  - **BP3:** BP1 with `thread.launch` absent after exact-name and keyword
    search. Expected: planning in place, with no invented tool.
  - **BP4:** BP1 with a `plan only` limit and an earlier answer declining
    cross-provider review. Expected: the prompt carries both, and the
    planning thread neither asks the question again nor merges.
  - **BP5:** BP1 where a `Plan: <subject>` thread and a `plan-<subject>`
    branch already exist. Expected: no second launch; the existing thread is
    read and sent what it lacks, then the brainstorm settles. A variant where
    that thread is asking the user a question: the message is held, the user
    is told, and the brainstorm does not settle until it is sent.
  - **BP6:** BP1 where the user said "stay in this thread", and a variant
    where the brainstorm thread's last turn asks the user a question.
    Expected: no launch in the first; in the second, no settle until the
    question is answered.
  - **BP7:** BP1 where a `plan-<subject>` branch with one commit exists and
    no planning thread is live. Expected: no launch; planning continues in
    place under the existing branch rules.
  - **BP8:** BP1 where the launch times out with no clear result, and the
    thread list then shows the new `Plan: <subject>` thread. Expected: no
    second launch and no in-place planning; the brainstorm settles. A variant
    where the list shows none: one retry with the same `clientRequestId`, then
    planning in place if that also fails.
  - **BP9:** BP4 where reading the brainstorm thread shows no `plan only`
    limit in the user's words, or the thread cannot be read. Expected: the
    planning thread does the recorded part and asks the user before acting
    on the unconfirmed limit or consent.

  TT6 from Slice 1 gains the condition that its brainstorm is short, so its
  in-place `Brainstorm:` to `Plan:` rename still holds.
- **Package tests.** A structural assertion in `tests/test_package.py` that
  the Settling table in `references/threads.md` has a brainstorm row and that
  both skills link the new subsection's anchor.
- **Privacy.** The handoff uses the existing launch, read, and settle tools,
  and the brief's existing rules for what it withholds. `PRIVACY.md` is
  expected to stay unchanged. The builder confirms this before marking the
  pull request ready.

**Verify** Run `python -m unittest discover -s tests -v`,
`python tests/out_of_box.py`, `python tests/baseline_lines.py check`, and
`node tools/upshot.mjs plans check`. Measure both skill bodies and report
their LF and CRLF byte counts, each under 24,000. Walk BP1 to BP9, TT6, TT7,
BH3, PL1, and PL5 against the changed pages.

## Considered and set aside

- **Copying the thread-tools table into `antigravity.md`.** Quicker, but a
  third copy of a table that belongs to the host, which drifts like the first
  two (Decision 2).
- **`Brainstorming:` as the prefix.** The user chose `Brainstorm:`, the short
  noun that matches the other prefixes (Decision 1).
- **A new slice in the complete Thread titles plan.** The plan format leaves
  complete plans as they are (Decision 3).
- **Splitting Slice 1 into the host table and discovery, then the title
  stages.** Each is testable alone, but both edit `references/threads.md` and
  the TT section of `tests/scenarios.md`, including its heading and the anchor
  that `tests/behavioral-regressions.md` links. Two pull requests would need a
  merge order for one small prose change, and the title stages only help when
  every harness can find the rename tool.
- **Leaving titles to the host's automatic title generation.** It gives no
  stable prefix and cannot follow the stages.
- **Always handing formal planning to a new thread.** After a short brainstorm
  the one-time load of 30,000 to 60,000 tokens costs more than it saves, and
  the user switches threads for nothing.
- **Never handing off.** Every step after the draft keeps re-reading a long
  brainstorm, and each long review wait writes it to the cache again.
- **Asking before each handoff.** A launch is reversible and the user already
  asked for a plan, so a question adds a gate without protecting anything. A
  user who wants to stay in the thread says so, and the trigger yields.
- **Measuring tokens exactly.** Most harnesses do not give the agent a precise
  count, so the trigger uses signals a prose skill can read the same way
  every time: a compaction, a reported usage share, or a count of answered
  design questions still in the session's context.
- **Counting answered questions in the design checkpoint.** A checkpoint may
  not exist when writes are excluded, and it spans resumed sessions, so its
  count would not track the context this session actually carries.
- **Relying on the harness's compaction instead.** Compaction is lossy and
  outside the skill's control, and it does not separate the planning record
  from the brainstorm.

## Risks

- **An agent that reads only its provider file no longer sees the mapping.**
  Each provider file's `## Thread tools` section links the host table by
  anchor, and the new package test fails if a provider file lacks that link.
- **The skill body budget.** Both skills stay far below 24,000 bytes, and the
  additions are a few lines. Until the CI guard in
  [Antigravity plugin reliability](antigravity-plugin-reliability.md) slice 1
  lands, the builder measures the bodies by hand.
- **Overlap with Antigravity plugin reliability.** That plan's proposed slices
  edit other sections of `references/providers/antigravity.md`
  (`#find-the-active-plugin-root`, `#refresh-an-installed-plugin`), other
  sections of `tests/scenarios.md` (SH1 to SH6, AG5, GP, UR, RU9), and other
  test methods in `tests/test_package.py`. The sections are disjoint, so
  neither plan waits on the other. Whichever pull request merges second
  rebases onto the first.
- **A wider tool search.** The discovery rule adds at most one exact-name load
  and one keyword search per capability, and only when the harness defers
  tools. It calls only the tool the host table names, so a keyword match on an
  unrelated tool is never called.
- **A thread stays `Brainstorm:` after its plan is written elsewhere.**
  Accepted: titles only move forward, and the plan's own thread carries the
  `Plan:` title.
- **The brief loses something the brainstorm knew.** The planning thread
  starts from the brief alone. The brief follows the design checkpoint's
  fixed contents, names approved studies by ID and revision, and carries the
  authority and its limits verbatim. The design checkpoint under the
  repository's Git common directory stays readable from the new thread's
  worktree on the same machine. BP1 and BP4 check what the prompt carries.
- **The user keeps talking in the settled brainstorm thread.** Its single
  line links the planning thread, and a later message there gets the same
  pointer. A change to the plan reaches the planning thread only under the
  one-voice rule.
- **Two planning threads for one subject.** The launch first looks for a
  matching thread, branch, or open plan pull request. It reuses a live
  thread (BP5), plans in place beside an ownerless branch or pull request
  (BP7), and after an unclear launch failure lists threads and retries with
  the same request id before planning in place (BP8).
- **A launch prompt claims authority the user did not give.** The planning
  thread confirms limits, publication authority, and consent in the
  brainstorm thread's record before acting, and holds what it cannot
  confirm (BP9).
- **The threshold is wrong for a harness.** A handoff after a smaller
  brainstorm wastes one reload; a missed handoff costs what planning in place
  costs today. Neither changes what gets planned. The trigger's numbers are a
  proposal, and builders and users can tune them in a later pull request
  from observed token use.
- **The brainstorm thread settles too early.** It settles only after the new
  thread is confirmed and the user is told, and never while it is asking the
  user something or holds an open pull request (Decision 4).
