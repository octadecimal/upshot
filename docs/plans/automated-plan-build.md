# Automated plan and build workflow

**Status:** proposed

Proposed on Dec 17, 2026 to bake the recurring brainstorm, fresh-context frontier planning, local-first cross-provider adversary review, planner-owned triage, Plan PR watch, and automated whole-plan build workflow into Upshot, and to promote Gemini 4 Neon into the `planner` role for Antigravity. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Move seamlessly from brainstorming to a reviewed Plan PR and an automated multi-wave build in a dedicated `Build: <plan>` coordinator thread using worktree subagents by default, with 3-way frontier planning and cross-provider adversary review across Claude, Codex, and Antigravity.

## Why

Running multi-slice features through Upshot today exposes recurring friction, wasted tokens, and inbox clutter across planning, review, and build handoffs:

- **Brainstorming baggage and inline plan drafting.** `skills/upshot-plan/SKILL.md` and `references/model-routing.md` currently draft plans inline whenever the coordinator already runs on a frontier model, carrying long exploration transcripts into formal plan authoring instead of handing a distilled brief to a fresh-context frontier planner subagent.
- **Late PR-based adversary review and narrow plan-review scope.** `skills/upshot-plan/planning-with-plans.md` currently pushes and opens the Plan PR before running cross-provider review, so review fixes trigger a second push and invalidate the initial CI run. At the same time, `references/cross-provider-review.md` applies the same strict 3-kind slice-diff rubric to plan drafts without explicitly directing plan reviewers to hunt for missing failure modes, hidden coupling, risky assumptions, and slice-boundary mistakes, and leaves findings triage on the coordinator rather than the frontier planner that authored the plan.
- **Manual slice-picking friction after merging a plan.** Today, after a Plan PR goes green, `planning-with-plans.md` stops at a 3-choice slice-picking menu and does not watch the Plan PR for merge on GitHub or automatically launch a `Build: <plan>` coordinator thread that schedules all ungated slices across optimal waves.
- **Inbox explosion from thread-per-slice defaults.** `skills/upshot-build/SKILL.md` and `references/threads.md` currently launch a separate top-level thread for every member-visible or `after testing` slice, scattering one build across many inbox threads and restricting per-slice cross-provider routing when worktree subagents under a single `Build: <plan>` coordinator thread keep one clean conversation.
- **Two-way instead of three-way frontier planning and review.** `tools/routing/profiles.mjs` and `references/providers/antigravity.md` currently leave Antigravity's `planner` role mapped to `None`, preventing Gemini 4 Neon (`high` thought level) from serving unbounded `planner` assignments or independent cross-provider plan reviews alongside Claude and Codex.

## Decisions

1. **Fresh-context frontier planner subagent:** Always spawn a fresh-context frontier planner subagent (`planner` role at `high` effort — Fable, Astra, or Neon depending on provider) inside the existing brainstorming/planning thread to write the plan from a structured Brainstorm -> Planner Handoff Brief (goal, confirmed decisions with dates, rejected alternatives and why, discovered files and evidence, constraints, and open questions). Degrade inline only when subagent dispatch is unavailable (user, Dec 17, 2026).
2. **Default adversary review prompt and local-first execution:** Default to asking once for cross-provider adversary review (recommended) at the brainstorm -> plan transition when an independent frontier provider is reachable, skipping the prompt if already specified or unreachable. Run adversary review locally before pushing or opening the Plan PR (local `plans check` -> read-only adversary delegate on local plan and brief -> planner triage -> local `plans check` -> push and open PR once), capped at 1 review round by default. Expand the plan-review rubric (distinct from strict slice-diff review) to explicitly flag missing failure modes, hidden coupling, risky assumptions, and slice-boundary mistakes while excluding style nitpicks and feature creep (user, Dec 17, 2026).
3. **Planner-owned adversary triage:** Send adversary findings back to the same planner subagent (via continuation/follow-up where supported, or a fresh follow-up carrying the local plan and findings) so the frontier planner decides what to accept and revise locally, what to reject with rationale, and what unresolved product or scope decisions to escalate to the user. Include a compact Adversary Review Triage summary in the Plan PR body and chat when opening the PR (user, Dec 17, 2026).
4. **Plan PR merge default and explicit auto-merge safety valve:** Plan PR merge defaults to always asking for user review and explicit approval, never proactively offering auto-merge. Honor explicit user `auto-merge on green` when requested (upfront or while CI runs), subject to a safety valve that pauses and escalates to the user if adversary triage leaves any unresolved product or scope escalation or if checks fail (user, Dec 17, 2026).
5. **Watch for Plan PR merge -> auto-build:** After opening the Plan PR, watch it for merge (via `watch_pull_request` where available; fallback to user confirmation without polling). Unless the user specified `plan only` or `merge only`, confirming the Plan PR merged on the freshly fetched default branch (whether merged on GitHub, approved in chat, or via explicit `auto-merge on green`) authorizes and automatically launches a new top-level `Build: <plan>` coordinator thread running `upshot-build` (or hands off via fallback text without thread launch), and settles the planning thread. Closing without merge launches nothing (user, Dec 17, 2026).
6. **Automatic whole-plan scheduling and default slice merge policy:** When auto-building a freshly merged plan, the Build Coordinator automatically computes optimal parallel waves, `Depends on` sequencing, `Gates:` exclusions, and shared-file merge order across all ungated slices without requiring a manual slice-picking menu. Slice merge policy defaults to `after testing` while honoring explicit `on green` overrides (plan-wide or per-slice). Preserve manual slice picking when invoking `upshot-build` directly with no handoff or when the user explicitly names slices (user, Dec 17, 2026).
7. **Build Coordinator as new thread; slice implementers as worktree subagents:** Run the Build Coordinator in a new top-level `Build: <plan>` thread (fresh context, full orchestration tools, direct user interaction for `after testing` slices, lets the planning thread settle), and run slice implementers as worktree subagents (`delegate_task` with `isolation: "worktree"` or native worktree subagent) by default so a build keeps one clean inbox thread and supports per-slice model routing. Escalate to a separate slice thread only when a slice genuinely requires direct interactive back-and-forth with the user (user, Dec 17, 2026).
8. **Promote Neon to `planner`:** Add Gemini 4 Neon (`high` thought level) to the `planner` role for Antigravity in `references/providers/antigravity.md`, `references/routing-profiles.md`, `tools/routing/profiles.mjs`, and corresponding routing tests and docs, unlocking 3-way frontier planning and cross-provider adversary review across Claude, Codex, and Antigravity (user, Dec 17, 2026).

## Parallel start and integration

- **Can start together (Wave 1):** Slice 1, Slice 2, and Slice 4 have no start prerequisite between them:
  - **Slice 1** owns `tools/routing/profiles.mjs`, `references/providers/antigravity.md`, `references/routing-profiles.md`, `tests/routing-profiles.test.mjs`, and `tests/routing-delegation.test.mjs`, plus its Model routing row in `docs/workflow.md` and entry in `PRIVACY.md`.
  - **Slice 2** owns `skills/upshot-brainstorm/SKILL.md`, `references/design-checkpoint.md`, `references/model-routing.md`, `references/cross-provider-review.md`, `skills/upshot-plan/spec-document-reviewer-prompt.md`, `skills/upshot-plan/SKILL.md`, and Sections 1 and 3 of `skills/upshot-plan/planning-with-plans.md`, plus its entries in `PRIVACY.md`, `tests/scenarios.md`, and `tests/behavioral-regressions.md`.
  - **Slice 4** owns `skills/upshot-build/SKILL.md` and `skills/upshot-build/references/{slice-prompt,monitor-slices,review-during-a-build,adding-slices,finish-build}.md`, the slice-execution model and fallback sections of `references/threads.md`, the `How slices run` paragraph of `docs/adopting.md` (and optional in-place tightening in `README.md` within 300 lines), and its Build scenarios in `tests/scenarios.md` and `tests/behavioral-regressions.md`.
- **Depends on Slice 2 and Slice 4 (Wave 2):** Slice 3 activates the producer side of the post-merge auto-build handoff and reconciles the remaining planning, entry-point, and CI/merge contracts:
  - It depends on **Slice 2** because the explicit `auto-merge on green` safety valve checks Slice 2's Adversary Review Triage unresolved-escalation output, links Slice 2's new anchors in `references/cross-provider-review.md` (validated by `tests/test_package.py`), and updates `skills/upshot-plan/planning-with-plans.md` after Slice 2 updates Sections 1 and 3.
  - It depends on **Slice 4** so the `upshot-build` consumer for whole-plan merged-plan handoffs is already merged on the default branch before Slice 3 activates the producer in `planning-with-plans.md` (preventing an intermediate state where `planning-with-plans.md` emits a whole-plan handoff that `upshot-build` cannot yet consume), and so Slice 3 cleanly builds on Slice 4's updates to `references/threads.md`, `docs/adopting.md`, `tests/scenarios.md`, and `tests/behavioral-regressions.md`.
- **Agreed planning-to-build handoff contract:** Slice 4 (consumer) and Slice 3 (producer) preserve the existing anchor `skills/upshot-plan/planning-with-plans.md#what-the-handoff-carries` and use one merged-plan handoff shape:
  - plan slug, path, and shared label;
  - Plan PR URL and verified merge commit SHA on the default branch (binding authorized scope to the slices and fields present at that merge commit);
  - sending planning thread title and id (confirming no `plan only` or `merge only` limit);
  - whole-plan auto-build mode (or explicit slice subset when the user restricted it);
  - any explicit plan-wide or per-slice `on green` overrides (defaulting otherwise to `after testing`);
  - active work-in-flight notes and what is not authorized.
  Slice 4 also preserves backward compatibility with legacy explicit slice-pick handoffs so `main` stays fully functional between Slice 4 and Slice 3.
- **Shared-file merge order and active work in flight:**
  - `PRIVACY.md` is shared by Slice 1 and Slice 2 (Build orders merges cleanly; each edits its own entry).
  - `docs/workflow.md` is shared by Slice 1 and Slice 3 (already ordered because Slice 3 runs in Wave 2).
  - `references/threads.md`, `docs/adopting.md`, `tests/scenarios.md`, and `tests/behavioral-regressions.md` are ordered naturally by Slice 3 depending on Slice 2 and Slice 4.
  - **Work in flight:** Open PR #173 (`dashboard-freshness/3`, active build `Build: Dashboard freshness and build observations`) touches `skills/upshot-build/SKILL.md`, `skills/upshot-build/references/monitor-slices.md`, `skills/upshot-build/references/review-during-a-build.md`, `tests/scenarios.md`, and `PRIVACY.md`, and open PR #174 (`dashboard-freshness/1`) touches `PRIVACY.md`. Wave 1 slices (especially Slice 4) must check whether PR #173 and PR #174 have merged before finalizing or merging overlapping files so dashboard observation-publishing instructions are preserved intact.
- **End-to-end compatibility invariant:** No slice adds a required field to `docs/plans/*.md` or modifies `tools/plans/`; all Upshot 2.0 plan fixtures (`tests/plan-*.test.mjs`, `tests/sample-repo.test.mjs`) remain unchanged and green across every slice.

## Slices

### Slice 1: Promote Gemini 4 Neon to `planner` for 3-way frontier routing

- **Status:** merged in #182
- **Merge:** after testing

Profiled Gemini 4 Neon on `antigravity` for the `planner` role at `quality: 2, default: true`, updated provider, profile, workflow, and privacy documentation for 3-way frontier planning and independent cross-provider plan review, and verified routing selection and precedence with deterministic tests.

Rules:
- `tools/routing/profiles.mjs` profiles `gemini-4-neon` on `antigravity` for `planner` at `quality: 2, default: true`, leaving `Hydrogen` and non-Gemini models on `antigravity` unprofiled for `planner`.
- `references/providers/antigravity.md` lists only `` `Neon` `` in the `planner` row of `## Role mapping` so the `tests/routing-profiles.test.mjs` table parser maps every backticked token in column 2 to `PROFILES`, and documents `thought_level` `high` in prose below the table.
- Shared `references/routing-profiles.md` stays provider-neutral (`test_shared_text_is_provider_neutral`), while `docs/workflow.md` adds the `Antigravity` column to its Model routing table and `PRIVACY.md` records the `planner` and cross-provider plan review profiling.

### Slice 2: Fresh-context frontier plan authoring, local-first adversary review, and planner triage

- **Status:** merged in #183
- **Merge:** after testing

Updated brainstorming, checkpoint, model-routing, cross-provider review, spec-review, and planning skills and references (plus `PRIVACY.md` and Planning scenarios `PL13`–`PL17`) to require fresh-context frontier plan authoring from a structured Planner Handoff Brief, local-first cross-provider adversary review against an immutable pre-PR snapshot and sanitized consent-scoped brief under an expanded plan-review rubric, and same-planner triage with compact triage summaries.

Rules:

- Formal plan authoring always spawns a fresh-context frontier planner subagent (`planner` role, `high` effort, `history: none`) inside the planning thread from the structured Planner Handoff Brief — even when the coordinator already runs on a frontier planner model — preferring eligible quality-2 frontier planners across providers before any provider-scoped/single-provider quality-1 fallback and degrading inline only when subagent dispatch is absent from the live tool schema.
- Keep credentials out of every brief, withhold private notes and provider-restricted brainstorming material outside consent from any cross-provider Planner Handoff Brief (or keep the planner on a consented provider) as well as from the sanitized, consent-scoped Adversary Review Brief, and verify the immutable local draft snapshot itself contains no restricted material before dispatch.
- Run opted-in plan adversary review locally before any push or Plan PR creation against an immutable local review snapshot (preferring a local commit on the planning branch with zero push and no PR opened yet, or a verified snapshot artifact when commits are deferred), stating the selected independent provider and material scope in one line when review was requested up front, re-checking independence/consent if a planner fallback settles on the only consented reviewer provider, escalating pre-push if the review cannot run, honoring active no-commit/local-only/no-push/no-PR limits, capping review at 1 round by default, and using the 6-kind `references/cross-provider-review.md#plan-review-rubric` while keeping the strict 3-kind source-cited rubric unchanged for slice-diff build reviews.
- Return plan adversary findings to the same frontier planner subagent (via continuation where supported, or a fresh planner follow-up carrying the reviewed snapshot/plan and findings) for `references/cross-provider-review.md#planner-owned-triage` (accepted/revised locally, rejected with rationale, or escalated to the user) and include the compact Adversary Review Triage summary in both the Plan PR body and chat.

### Slice 3: Plan PR watch, merge safety valve, and post-merge auto-build handoff

- **Status:** merged in #192
- **Merge:** after testing
- **Depends on:** Slice 2 and Slice 4

Added single-source Plan PR merge, safety-valve, and non-polling watch rules in `references/ci-completion.md#plan-pull-request-merge-and-watch` while preserving `### Merge exceptions` unchanged, reconciled `skills/upshot-plan/planning-with-plans.md`, `skills/upshot-start/SKILL.md`, `references/threads.md`, `docs/workflow.md`, and `docs/adopting.md` for post-merge auto-build handoff and coordinator deduplication, and updated/added Planning scenarios (`PL1`–`PL12`, `PL18`–`PL24`) and regression trials.

Rules:

- Plan pull requests default to user review and explicit approval on the exact head revision and never proactively offer auto-merge; every plan pull request merge (both explicit chat approval and explicit user `auto-merge on green`) never enables premature host `--auto` that could bypass non-required checks expected by `AGENTS.md` and requires observing every applicable current-revision check passing on the unchanged head, while explicit `auto-merge on green` additionally pauses to escalate if adversary triage left any unresolved product, scope, or security/privacy escalation or if any applicable check fails, is missing, or has an unexplained skip.
- Watch open plan pull requests without polling (using the harness's pull request watch capability when present in the live schema, or waiting for user confirmation otherwise); verify `state: MERGED`, default-branch commit ancestry, and `plans check` on the freshly fetched default branch before any post-merge build handoff, suppress auto-build under `plan only` or `merge only`, and launch nothing when closed without merge.
- Reconcile and deduplicate against unsettled `Build:` / `Batch:` threads, open status pull requests, `build-<plan>` branches/worktrees, and the delivery checkpoint—setting aside verified stale artifacts from unrelated earlier builds before checking live builds, never relaunching when a coordinator for the exact Plan PR URL + verified merge commit SHA is already live or already finished and settled (reporting an already-settled coordinator and noting that unbuilt slices require a fresh user pick), and handing off to a distinct live build even alongside unrelated stale artifacts—before launching a `Build: <plan label>` coordinator thread (or emitting copyable fallback text without `thread.launch`), carrying the `#what-the-handoff-carries` payload verified from both the default-branch merge commit and the planning thread record, and settling the planning thread as its last action.

### Slice 4: Whole-plan auto-scheduling and worktree subagent slice execution in `upshot-build`

- **Status:** merged in #181
- **Merge:** after testing

Updated `upshot-build`, its reference guides, `skills/upshot-task-plan/SKILL.md`, `references/threads.md`, `docs/adopting.md`, `README.md`, and Build behavior scenarios (`BD1`, `BD8`, `BD11`, `BD17`, and `BD20`–`BD25`) to support whole-plan auto-scheduling from verified merged Plan PR handoffs and isolated worktree subagent execution by default under a single `Build: <plan>` coordinator thread. Preserved legacy explicit slice-pick handoffs, manual direct slice picking, all `dashboard-freshness/3` observation-publishing rules, and strict provider neutrality across shared prose.

Rules:

- Bind whole-plan auto-build scope to the verified Plan PR merge commit on the freshly fetched default branch: schedule all open ungated slices for a new plan, or only the slices added or materially modified by that Plan PR when amending an existing plan (leaving older unpicked slices untouched unless explicitly included), excluding later additions and holding slices with material post-merge edits; direct user instructions in the build thread explicitly naming a later-added or modified slice authorize it as a new explicit pick.
- Compute full dependency closure before opening the status pull request so gated, cyclic, unresolved-external, and transitively blocked slices are excluded with reasons and never marked `in progress`, while already-merged prerequisites count as satisfied dependencies and never block dependents.
- Run non-interactive slices (member-visible and contributor-only) as isolated worktree subagents by default under `Build: <plan>`; escalate to `thread.launch` only for interactive slices or explicit user requests, and fall back to sequential coordinator execution when isolated worktree subagent dispatch is absent (distinct from temporary worker slot exhaustion).
- Support both messaging-capable early draft PR notification and completion-only final-report PR verification/review startup without polling or waiting on unanswered reviews.

## Considered and set aside

- **New top-level thread for plan writing:** Rejected as the default to avoid inbox clutter and context switching while reviewing the Plan PR; spawning a fresh-context planner subagent inside the existing thread keeps one user-facing conversation with clean writer context.
- **Writing inline when already on a frontier model:** Rejected because always spawning a fresh-context subagent avoids carrying brainstorming baggage into the plan and reduces total input tokens on long brainstorms.
- **Pushing a draft PR first to run CI in parallel with adversary review:** Rejected because adversary findings normally require a revision push that invalidates the draft CI run, wasting CI cycles and tokens compared to local `plans check` -> local immutable snapshot -> local adversary review -> planner triage -> push and open PR once.
- **Proactively prompting for Plan PR auto-merge:** Rejected; Plan PR merge always defaults to user review and explicit approval, with `auto-merge on green` honored only when the user explicitly asks for it (and guarded by the safety valve and full applicable check verification).
- **Running the Build Coordinator as a subagent inside the planning thread:** Rejected because harnesses restrict nested subagent spawning, multi-hour builds need direct user interaction for `after testing` handoffs and blockers, and the planning thread should settle once the Plan PR merges.
- **Separate top-level threads per member-visible slice by default:** Rejected to prevent inbox explosion and enable per-slice cross-provider routing under one clean `Build: <plan>` coordinator thread, reserving separate slice threads for genuine direct interactive user back-and-forth.
- **Mandatory manual slice-picking menu after merging a freshly authored plan:** Rejected as redundant friction when `Gates:`, `Depends on`, and `plan only` already express holdbacks while the Build Coordinator optimizes waves automatically.

## Risks

- **Shared-file overlap with active PR #173 (`dashboard-freshness/3`) and PR #174 (`dashboard-freshness/1`):** Open PR #173 modifies `skills/upshot-build/SKILL.md`, `skills/upshot-build/references/monitor-slices.md`, `skills/upshot-build/references/review-during-a-build.md`, `tests/scenarios.md`, and `PRIVACY.md`, and PR #174 modifies `PRIVACY.md`. Wave 1 slices (especially Slice 4) must check whether those PRs have merged before finalizing or merging so dashboard observation-publishing instructions are preserved cleanly without merge conflicts or regressions.
- **Package-test invariants on shared prose (`tests/test_package.py`):**
  - `test_shared_text_is_provider_neutral` rejects provider/model/tool names (`Fable`, `Astra` outside `model-routing.md`, `Opus`, `Claude`, `Codex`, `Agent`, `spawn_agent`, `SendMessage`, etc.) anywhere in `skills/**/*.md` and shared `references/**/*.md`; Slices 2–4 must keep shared skill and reference prose strictly provider-neutral.
  - `test_merge_exceptions_are_stated_once` enforces exactly three numbered entries under `### Merge exceptions` in `references/ci-completion.md` and forbids restating them in other skills/references; Slice 3 keeps `### Merge exceptions` untouched and puts Plan PR merge/watch rules under its own anchor.
  - `test_markdown_link_anchors_name_a_heading` validates every local heading anchor; Slice 3 updates the `#4-the-handoff-question` link in `planning-with-plans.md` and preserves `#what-the-handoff-carries`.
  - `test_readme_is_an_overview` enforces `README.md <= 300` lines (currently 298 lines) and `test_every_earlier_readme_section_has_a_home` guards existing `docs/workflow.md` and `docs/adopting.md` headings; Slices 1, 3, and 4 must keep headings intact and never push `README.md` over 300 lines.
- **Role-mapping table parser in `tests/routing-profiles.test.mjs`:** The test parses every backticked token in column 2 of `## Role mapping` in `references/providers/antigravity.md` as a model family that must match `PROFILES`. Slice 1 puts only `` `Neon` `` in the `planner` cell and documents `thought_level` `high` in prose below the table.
- **Harness capability gaps (`watch_pull_request`, `thread.launch`, isolated worktree subagents, subagent messaging/continuation):** Harnesses lacking PR watch notifications, thread launch, worktree-isolated subagents, intermediate subagent messaging, or same-child continuation must degrade cleanly without polling loops, shared-checkout Git races, or silent inbox explosion: Slice 2 defines immutable-snapshot review and fresh-follow-up triage fallback; Slice 3 defines user-confirmation watch fallback, launch deduplication, and copyable build-handoff text; Slice 4 defines completion-only PR/review fallback and the full capability matrix.
- **Upshot 2.0 plan format compatibility:** None of the slices alter `tools/plans/` or add required slice fields; every slice runs the plan-tool and sample-repo suites in `docs/contributing.md#validate` to guarantee zero regressions on 2.0 plans.
