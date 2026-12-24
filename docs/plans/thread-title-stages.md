# Thread title stages

**Status:** complete
**Area:** Plan workflow
**Follows:** [Thread titles](thread-titles.md)

Proposed on Dec 19, 2026. Both slices merged on Dec 19, 2026.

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
5. **Thread tools and title stages, promoted from Slice 1** (flagged under
   "Promote" in #241, merged Dec 19, 2026).
   - The thread-tool mapping lives only in the host table of
     `references/threads.md`; provider files link it and define no
     `thread.*` table.
   - Before treating a thread capability as absent, look up its mapped tool by
     exact name, then run one keyword search.
   - Titles move only forward (`Brainstorm:`, `Plan: <subject>`,
     `Plan: <plan label>`) and never back.

## Slices

### Slice 1: Host thread tools and title stages

- **Status:** merged in #241
- **Merge:** on green

`references/threads.md` now maps the six thread capabilities to T3 Code tools
once, in `## Host thread tools`, with a discovery rule that looks up a mapped
tool by its exact name before one keyword search. The Codex, Claude Code, and
Antigravity files keep only a `## Thread tools` section on how each harness
loads a deferred tool and its fallback. The Titles table adds
`Brainstorm: <subject>`, and Brainstorm and Plan name their threads by stage.
TT5 to TT9 cover discovery and each stage.

Rules:

- The thread-tool mapping lives only in the host table of
  `references/threads.md`. A provider file defines no `thread.*` table and
  links `../threads.md#host-thread-tools`; a package test enforces both.
- Before treating a thread capability as absent, look up its mapped tool by
  exact name, then run one keyword search. A miss on a guessed name proves
  nothing, and no tool outside the host table is called.
- Titles move only forward: `Brainstorm:`, then `Plan: <subject>`, then
  `Plan: <plan label>`. A `Plan:`, `Build:`, `Batch:`, or `Slice` thread is
  never renamed back, and exploration that ends without a plan keeps
  `Brainstorm:`.

### Slice 2: Hand a long brainstorm to a planning thread

- **Status:** merged in #242
- **Depends on:** Slice 1
- **Merge:** on green

`references/threads.md` gains "Handing brainstorming to a planning thread":
when a brainstorm moves into formal planning on a host with `thread.launch`,
and the conversation was compacted, usage is at or above 40%, or 8 design
questions were answered in context, it launches a fresh `Plan: <subject>`
thread with the Planner Handoff Brief, tells the user in one line, and settles.
The Settling table has a Brainstorm row, the `thread.launch` row covers
planning launches, and both skills link the subsection. BP1 to BP9 cover it.

Rules:

- A long brainstorm hands formal planning to a fresh top-level
  `Plan: <subject>` thread without asking. A short one, a host without
  `thread.launch`, or a request to stay in the thread plans in place.
- Before launching, look for a live `Plan: <subject>` thread (read it and send
  what it lacks, held under one voice if it is asking the user), and plan in
  place beside an ownerless `plan-<subject>` branch or open plan pull request.
  After an unclear launch failure, list threads and retry once with the same
  `clientRequestId` before planning in place.
- The launch prompt carries authority and does not make it: the planning
  thread confirms limits, publication authority, and cross-provider consent in
  the brainstorm thread with `thread.read` before acting, and asks the
  cross-provider question itself.
- The brainstorm thread keeps `Brainstorm:` and settles last, once the new
  thread is confirmed and the user told, never while asking or holding a
  message.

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
