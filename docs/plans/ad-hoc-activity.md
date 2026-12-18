# Ad-hoc activity visibility in the work dashboard

**Status:** proposed

Proposed on Dec 18, 2026 to surface non-Upshot running and recent work across registered repositories in the work dashboard. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Give members visibility into ad-hoc (non-Upshot) running and recent work across registered repositories in the Upshot work dashboard through three complementary layers — unbound T3 threads, opt-in Claude Code lifecycle hooks, and passive read-only Git worktree inventory — rendered clearly in the Command Center UI while preserving Upshot's offline read-only server boundary, deduplication precedence, truth/coverage separation, privacy rules, and plugin packaging invariants.

## Why

After `dashboard-freshness/1` (#174) and `dashboard-freshness/3` (#173) merged on Dec 17, 2026, plans and 12 `upshot-build` / review tasks appeared accurately across registered repositories (including Emotiona and Upshot), yet four actively running ad-hoc T3 threads in Emotiona remained invisible in the dashboard:

- **Observations cover Upshot coordinators only.** Only `upshot-build` and `upshot-review` coordinators publish to `~/.upshot-dashboard/observations/`, and `tools/dashboard/t3-reconciliation.mjs` reconciles only threads explicitly named in coordinator `bindings`. Independent ad-hoc threads in T3 or standalone Claude Code sessions never appear.
- **No `session` task kind, stable task ID, or cross-layer deduplication.** `sanitizeAttempt()` in `tools/dashboard/observations.mjs` and `sanitizeOverlayAssignment()` in `tools/dashboard/stage.mjs` recognize only `kind: "review"` alongside slice assignments; `describeProject()` in `tools/dashboard/snapshot.mjs` omits opaque task IDs on projected tasks and has no precedence rule to suppress duplicate rows when the same session or linked worktree is observed by multiple layers.
- **Sticky terminal attempts and batch timestamps complicate multi-turn sessions.** `mergeAttempt()` in `tools/dashboard/observations.mjs` keeps terminal states (`completed`, `cancelled`, `failed`) sticky per `attemptId`, and `publishObservation()` currently stamps one top-level `observedAt` onto every record in a batch without per-run lock serialization. Multi-turn ad-hoc sessions (T3 threads across `recentRuns` and Claude Code sessions across `UserPromptSubmit` → `Stop` cycles) need a stable per-session `id`, a globally unique `attemptId` per turn/run, per-record timestamps and sequence ordering, and race-free per-run writes.
- **No passive local checkout inventory.** Even when neither T3 refresh nor hooks have reported a session, linked Git worktrees often represent active ad-hoc work in a registered repository, yet snapshots expose no offline worktree inventory and the Command Center UI has no distinct representation for ad-hoc sessions or passive worktrees.

Shipped files (`skills/`, `references/`, `scripts/`, `tools/`, `tests/`) must never name Emotiona or any other project that uses Upshot.

## Decisions

1. Include all three complementary layers for ad-hoc (non-Upshot) activity visibility — unbound T3 threads, opt-in Claude Code lifecycle hooks, and passive read-only Git worktree inventory — together with their Command Center UI rendering (user, Dec 17, 2026).
2. Skip `upshot-brainstorm` and go directly to formal planning (`upshot-plan`) (user, Dec 17, 2026).
3. Leave `dashboard-freshness/2` (`Surface plan freshness and safe slice navigation in the Command Center UI`) separate for its own build rather than folding it into this plan (user, Dec 17, 2026).
4. Run a local-first cross-provider adversary review (1 round) of the draft plan before pushing or opening the Plan PR (user, Dec 17, 2026).
5. Suppress lower-tier `kind: "session"` records when an active, current higher-tier record shares the same linked-worktree `worktreeKey` (Option A, resolving Escalation #1; user, Dec 17, 2026).

## Parallel start and integration

- **Can start together immediately (Wave 1):** Slice 1 and Slice 4 have no start prerequisite between them. Slice 1 owns the ad-hoc `session` observation schema, per-record timestamps/sequence ordering, per-run write locking, overlay parity, linked-worktree Git helper in `tools/dashboard/registry.mjs`, task/session projection and deduplication in `tools/dashboard/snapshot.mjs`, and provider-neutral `--worktree` publish guidance in `skills/upshot-build/SKILL.md` and `references/routed-assignments.md`; Slice 4 owns passive read-only Git worktree inventory (`tools/dashboard/worktrees.mjs`, fail-closed filter config and shared read-only Git exports in `tools/dashboard/plan-source.mjs`, and `project.worktrees` / `project.sources.worktrees` attachment in `tools/dashboard/snapshot.mjs`).
- **Can start together once prerequisites merge (Wave 2):**
  - Slice 2 depends on Slice 1 (consumes `kind: "session"`, `source: "t3"`, `sessionKey`, `worktreeKey`, per-record `observedAt`/`firstObservedAt`/`sequence`, locked `publishObservation()`, and snapshot deduplication).
  - Slice 3 depends on Slice 1 (consumes `kind: "session"`, `source: "claude-hook"`, `sessionKey`, `worktreeKey`, `sequence`, and locked `publishObservation()`).
  - Slice 5 depends on Slice 1 and Slice 4 (renders `kind: "session"` / `id` / `role: "Session"` / `source` / formatted `harness` and `project.worktrees` / `project.sources.worktrees` in the Command Center UI). Slice 5 does not depend on Slice 2, Slice 3, or `dashboard-freshness/2` (Decision 3).
- **Shared-surface ownership and merge order:**
  - `tools/dashboard/snapshot.mjs`: Slice 1 owns task/session projection, opaque session `id`, deduplication precedence, and incomplete-coverage enforcement; Slice 4 owns `project.worktrees` and `project.sources.worktrees`. Build orders merges cleanly.
  - `tools/dashboard/cli.mjs`: Slice 1 adds optional `--worktree PATH` on `dashboard publish`; Slice 2 adds `dashboard t3-publish FILE`; Slice 3 adds `dashboard hooks status|enable|disable`. Build orders merges cleanly.
  - `tests/out_of_box.py`: Slice 3 registers `scripts/claude-activity-hook.cjs` (step `"hook"`) and `tools/dashboard/hooks-config.mjs` (step `"plan tools"`); Slice 4 registers `tools/dashboard/worktrees.mjs` (step `"plan tools"`). Build orders merges cleanly.
  - `docs/work-dashboard.md` and `PRIVACY.md`: Slices 1, 2, 3, and 4 each add independent sections and update `PRIVACY.md`'s `Last changed` date in their own pull request.
  - Cross-plan coordination with `dashboard-freshness/2` (proposed, not in flight): Slice 5 touches `assets/work-dashboard/work-model.js`, `assets/work-dashboard/work-view.js`, and `assets/work-dashboard/timeline-view.js` in independent regions; if both plans are built, Build orders their merges.
- **End-to-end verification:** After all five slices merge, verify one registered repository holding a planned Upshot slice in a linked worktree, a bound T3 worker, an active unbound T3 thread, an opted-in Claude Code hook session, and a dirty linked worktree: confirm deduplication suppresses lower-tier duplicates within verified correlation scope without suppressing newer ad-hoc runs after a completed bound run or independent primary-checkout sessions, multi-turn sessions re-activate on turn 2 and keep Inspector selection anchored, passive worktrees never increment `activeCount.verified`, raw filesystem paths, raw thread titles, and prompt text never appear in stored observations, snapshots, or staged HTML, the Command Center renders `Session` badges and the collapsible Linked Worktrees section, and the full validation suite in `docs/contributing.md#validate` (including `out_of_box.py --strict`, `test_package.py` Codex ZIP verification, and `baseline_lines.py check`) passes.

## Slices

### Slice 1: Ad-hoc session observation schema, multi-turn ordering, and snapshot deduplication

- **Status:** merged in #201
- **Merge:** after testing

Added `kind: "session"` observation support with allowlisted `source` tokens (`t3`, `claude-hook`), SHA-256 `sessionKey`/`worktreeKey` correlation digests, per-record timestamps, monotonic `sequence` ordering (`compareAttempts`), exclusive `<run-id>.lock` write serialization, and bounded 200-entry historical retention for session-only run files. Extended `tools/dashboard/registry.mjs` with `linkedWorktreeKey()` (`gitDir !== gitCommonDir`), added `--worktree PATH` to `upshot dashboard publish`, mirrored session metadata through `stage.mjs` and `api.mjs`, implemented 3-tier snapshot deduplication and opaque session projection with incomplete-coverage enforcement in `snapshot.mjs`, and updated docs, `PRIVACY.md`, skills, and unit tests.

Rules:

- Classify linked Git worktrees strictly via `canonicalPath(gitDir) !== canonicalPath(gitCommonDir)` after rejecting UNC paths prior to canonicalization, never by comparing against a registered `entry.path`.
- Accept `source` (`"t3"` or `"claude-hook"`) only when `kind === "session"`, validate `sessionKey` and `worktreeKey` strictly as 64-character lowercase SHA-256 hex digests, and omit `sessionKey`, `worktreeKey`, and `sequence` from serialized snapshot tasks.
- Order attempts across `readProject()` and `mergeProjectEvidence()` using `compareAttempts` (`firstObservedAt`, `sequence ?? 0`, `observedAt`, `attemptId`) and keep `attemptId` unique project-wide.
- Prune historical entries past 200 (treating superseded turns and >7-day stale non-terminal turns as historical) only for run files containing exclusively `kind: "session"` attempts, never non-session Upshot records.
- Apply tier-ordered deduplication (`upshot` > `t3` > `claude-hook` > other sessions): suppress lower-tier `kind: "session"` entries by matching `sessionKey` (active+current higher tier, or terminal higher tier with `(endedAt ?? observedAt) >= (lower.startedAt ?? lower.observedAt)`) or active+current linked-worktree `worktreeKey`, and keep `sources.assignments` degraded from `"available"` to `"partial"` and `activeCount.coverage` at `"incomplete"` whenever any `kind: "session"` record is present.

### Slice 2: Unbound T3 thread discovery and publication

- **Status:** merged in #202
- **Merge:** on green
- **Depends on:** Slice 1

Hardened `gitIdentity()` in `tools/dashboard/t3-reconciliation.mjs` with read-only Git plumbing flags, UNC rejection prior to canonicalization, and authoritative `gitDir !== gitCommonDir` linked-worktree classification; attached opaque `sessionKey` and linked-only `worktreeKey` onto bound Tier 1 records while preserving default bound-only read-only behavior. Added opt-in unbound T3 session discovery (`includeUnbound: true`) emitting `kind: "session"`, `source: "t3"` records with synthesized checkout labels and monotonic `sequence`, plus `publishT3Sessions()` and `upshot dashboard t3-publish FILE` persisting to deterministic per-project T3 session run files via locked `publishObservation()` with ghost bound-run removal. Updated `docs/work-dashboard.md`, `PRIVACY.md`, `tests/t3-dashboard.test.mjs`, and `tests/dashboard-integration.test.mjs`.

Rules:

- Keep `reconcileT3Observations()` bound-only and strictly read-only by default; emit unbound T3 sessions into a transient overlay only when `includeUnbound` is enabled, and persist to disk only via explicit `upshot dashboard t3-publish FILE` (`publishT3Sessions()`) under the deterministic per-project `upshot-t3-sessions-v1:<projectId>` UUID run file without mutating Upshot Build/Review run files.
- Omit raw T3 thread titles, prompts, messages, activity items, handles, worktree paths, and account identifiers across both bound and unbound T3 reads; synthesize display-safe labels strictly from verified checkout metadata (`"T3 · <safe-branch>"`, `"T3 · <safe-worktree-label>"`, or `"T3 session"`).
- Exclude a thread from unbound T3 emission only when it is a bound `childThreadId` matching `binding.childRunId`, a bound `coordinatorThreadId` waiting on an active bound child, or a `waiting` parent whose `pendingBackgroundTasks` subagent is already represented in the same project; clear newly-bound `attemptId` entries from the T3 sessions run file during `publishT3Sessions()`.
- Advance per-thread `sequence` monotonically over earlier persisted runs for the same session `id` so same-millisecond multi-turn `recentRuns` never depend on `attemptId` hash order.

### Slice 3: Opt-in Claude Code lifecycle hook and toggle CLI

- **Status:** merged in #203
- **Merge:** on green
- **Depends on:** Slice 1

Added `tools/dashboard/hooks-config.mjs` and `upshot dashboard hooks status|enable|disable` in `tools/dashboard/cli.mjs` backed by private `~/.upshot-dashboard/hooks.json` with `UPSHOT_CLAUDE_ACTIVITY_HOOK` precedence and override warnings, plus the default-off fast-exit lifecycle hook `scripts/claude-activity-hook.cjs` wired into `.claude-plugin/plugin.json` for `UserPromptSubmit`, `Stop`, and `SessionEnd`. Updated Codex ZIP five-path exclusions, `tests/out_of_box.py` hook coverage, `tests/test_package.py`, `.github/workflows/validate.yml`, `PRIVACY.md`, `docs/install.md`, `docs/contributing.md`, `docs/work-dashboard.md`, `references/providers/claude-code.md`, and unit/integration tests.

Rules:

- Keep Claude Code lifecycle hooks under `scripts/` (never under a `hooks/` folder), exclude each hook script and its test in `docs/install.md`'s `git archive` command and `CODEX_ZIP_LEFT_OUT` in `tests/test_package.py`, and execute each hook under the `"hook"` step of `tests/out_of_box.py`.
- Enforce `UPSHOT_CLAUDE_ACTIVITY_HOOK` precedence (`"0"` > `"1"` > `~/.upshot-dashboard/hooks.json`, failing closed to disabled on absent, malformed, symlinked, hardlinked, or group/world-accessible files) in both `tools/dashboard/hooks-config.mjs` and the synchronous fast-exit gate of `scripts/claude-activity-hook.cjs` before any dynamic import, stdin read, or Git subprocess.
- Scope Claude Code hook attempts to deterministic per-session run files (`formatUuid(sha256('upshot-claude-hook-v1:' + project.id + ':' + sessionId))`) with session-scoped monotonic `attemptId` (`claude-<hash16>-t<nnnnnn>`), canonical `harness: "claude-code"`, bounded stdin (64 KiB / 500 ms) and read-only Git (2 s) limits, and zero persistence of prompt text, transcript paths, raw session IDs, or filesystem paths.
- On `SessionEnd`, prune only >7-day-old run files whose assignments are exclusively `kind: "session"` and `source: "claude-hook"`, never Upshot build/review or T3 run files.

### Slice 4: Passive read-only Git worktree inventory

- **Status:** merged in #200
- **Merge:** after testing

Added an offline, read-only, fail-closed Git worktree inventory (`tools/dashboard/worktrees.mjs`) backed by exported hardened Git helpers and fail-closed filter enumeration (`resolveDisabledFilterConfigArgs`) in `tools/dashboard/plan-source.mjs`, wired `project.worktrees` and `project.sources.worktrees` (with 32-worktree cap and truncation metadata) into `tools/dashboard/snapshot.mjs`, registered the helper in `tests/out_of_box.py`, documented the inventory in `docs/work-dashboard.md` and `PRIVACY.md`, and added unit, security, and staging tests in `tests/work-dashboard.test.mjs` and `tests/dashboard-integration.test.mjs`.

Rules:

- Always reject non-local and UNC repository or worktree paths before calling `canonicalPath()` or `lstatSync()`.
- Never invoke `git status` when `resolveDisabledFilterConfigArgs()` returns `ok: false` or before verifying a linked worktree still belongs to the registered repository's Git common directory (`top === canonicalWorktreePath`, `commonDir === rootCommonDir`, `gitDir !== rootCommonDir`).
- Exclude `bare` stanzas and Git's primary working tree (`gitDir === gitCommonDir`), emit only display-safe worktree fields (no raw paths or `locked`/`prunable` reason text), and never count passive worktrees in `activeCount.verified`, reservations, or pool aggregation.

### Slice 5: Command Center UI for ad-hoc sessions and passive worktrees

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1 and Slice 4

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/198 (8bac0a93fbce067dc1efa6d2b335bef0566b24b8) on Dec 17, 2026.

**Outcome** The Command Center clearly distinguishes ad-hoc `Session` tasks (with `T3` / `Claude Code` source badges, formatted harness names, stable multi-turn Inspector selection via opaque `task.id`, and no broken slice jump buttons) across Timeline, Telemetry, and Inspector, and surfaces passive linked Git worktrees in Overview rows and a collapsible Project-view section visually separated from verified active counts.

**Changes for members** Ad-hoc sessions appear with a distinct violet `Session` tone and source badge (`T3` or `Claude Code`) in the telemetry bar, timeline, and task inspector; selecting a session stays anchored across live multi-turn refreshes; filtering by a plan explains when ad-hoc sessions are hidden; Overview rows show a subtle linked-worktree indicator; and Project view offers a collapsible Linked Worktrees drawer explicitly labeled as passive local checkouts not counted as active agents.

The slice covers:

- Updating `assets/work-dashboard/work-model.js` (Decision 1):
  - Add pure helpers `isSessionTask(task)`, `formatSessionSource(source)` (`"t3"` → `"T3"`, `"claude-hook"` → `"Claude Code"`, otherwise `null`), and `formatHarnessName(harness)` (`"claude-code"` → `"Claude Code"`, preserving other display-safe harness strings).
  - Keep `describeWork()` counting active current `Session` tasks in `activeTasks` / `activeCount` while keeping `project.worktrees` strictly excluded from `activeTasks`, `active`, `byModel`, and `activeCount`.
  - Keep `taskIdentity(task, index)` using projected opaque `task.id` first so multi-turn `Session` tasks with identical synthesized labels (`"Claude Code · main"`) or advancing `startedAt` never collide or drop Inspector selection on refresh.
  - Update `summarizeCoverage()` to include an informational `Worktrees` row when `sources.worktrees` is present (`N linked`, `None`, or `unavailable`) without downgrading coverage pill health.
- Updating `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Give active `Session` tasks a distinct `var(--violet)` tone in `taskToneColor()` (preserving `var(--mint)` for Implementation, `var(--sky)` for Review, `var(--amber)` for stale/unverified, `var(--rose)` for failed/cancelled, and `var(--dim)` for completed).
  - Render a `Session` badge and sanitized source label (`T3` / `Claude Code`) in the timeline row metadata and tooltip.
  - Never render a slice jump button (`tl-slice-jump`) on `kind === "session"` tasks.
  - When `planFilter !== "all"` hides unlinked tasks that include ad-hoc sessions, update the `tl-note` banner to call out the hidden ad-hoc session count and how to view them (`All plans`).
- Updating `assets/work-dashboard/work-view.js` and `assets/work-dashboard/work-view.css`:
  - **Telemetry active pills (`renderTelemetry()`):** style active `Session` pills with `var(--violet)` and a compact source/kind tag (`Session · T3` / `Session · Claude Code`).
  - **Task Inspector (`renderInspector()`):** format `task.harness` with `formatHarnessName()` (rendering `"claude-code"` as `"Claude Code"`), and when inspecting a `Session` task, show header `Session · <source>` (or `Session`), add a `Source` key-value row when `task.source` is present, show `"Ad-hoc session outside a planned slice."` when `task.rationale` is absent, and never render an `"Inspect linked slice →"` button.
  - **All-projects Overview (`renderOverview()`):** when `project.worktrees?.length > 0`, show a subtle muted worktree indicator chip (e.g., `2 linked worktrees · 1 dirty`, or `32+ linked worktrees` when `sources.worktreesTruncated`) with tooltip `"Local Git worktrees (not counted as active agents)"`, visually separated from `activeLabel(info.count)`.
  - **Project view (`renderWorkspace()`):** when `project.worktrees?.length > 0`, render a collapsible `<details class="wt-section">` section below the workspace view showing `Linked worktrees (N)` (or `32 of M` when truncated), dirty count pill, explicit passive caption (`"Local Git checkouts · passive inventory, not counted as active agents"`), and rows displaying only display-safe fields (`label`, `branch` / `Detached`, short `head`, `Dirty` / `Clean` / `Status unavailable`, `+ahead / -behind`, `Locked`, `Prunable`). Persist each project's expanded/collapsed drawer state across live `/api/snapshot` refreshes in a bounded in-memory map.
- Maintaining strict zero DOM HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`) and zero inline `style="..."` attributes across all `assets/work-dashboard/*.js` edits (using CSS classes and `style.setProperty('--...', ...)` only).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` and `tests/timeline-view.test.mjs` verify:

- `Session` badges, `var(--violet)` tone, `T3` / `Claude Code` source labels, and `"claude-code"` → `"Claude Code"` harness formatting in Telemetry pills, Timeline rows, and Task Inspector; no slice jump button on session tasks; explicit hidden-sessions banner under a plan filter; and two sessions with identical titles/start times plus a multi-turn `startedAt` update keep the exact selected session anchored in the Inspector via `task.id`.
- Overview worktree chip (including dirty and truncated states) stays visually and numerically separate from `activeCount`, and Project-view collapsible Linked Worktrees section renders all display-safe states, preserves open state across `controller.update()`, omits when `worktrees` is empty, and never leaks raw paths.
- Existing zero-DOM-sink static guard tests and all checks in `docs/contributing.md#validate` pass.

## Considered and set aside

- **Querying T3 tools or Claude Code transcripts from the loopback dashboard server:** Rejected because the loopback server must never call external host CLIs (only local read-only Git), must make zero outbound network requests, and must never read conversation transcripts (`PRIVACY.md`, `tests/out_of_box.py`). Publishing sanitized observations from explicit T3 refreshes and opt-in Claude Code hooks keeps the server strictly offline, host-agnostic, and fast.
- **Storing raw or regex-filtered T3 thread titles:** Rejected because thread titles can contain verbatim prompt text, private names, or arbitrary paths outside fixed path patterns; omitting raw thread titles preserves `PRIVACY.md`'s existing guarantee across both bound and unbound T3 reads while synthesized branch/worktree labels keep sessions distinguishable.
- **Placing the Claude Code activity hook in a top-level `hooks/` folder:** Rejected because `tests/test_package.py` explicitly forbids `(PLUGIN_ROOT / "hooks").exists()` and OpenAI's Codex plugin directory rejects ZIPs containing a `hooks/` folder or any lifecycle hook. Placing the script under `scripts/` and excluding it in `docs/install.md`'s `git archive` command and `CODEX_ZIP_LEFT_OUT` matches the existing `scripts/claude-session-start.cjs` contract.
- **Enabling the Claude Code activity hook by default on install:** Rejected because `.claude-plugin/plugin.json` hooks execute on every `UserPromptSubmit`, `Stop`, and `SessionEnd` across all repositories. Default-off with a fast-exit gate ensures zero overhead and zero unexpected file writes for members who have not explicitly opted in.
- **Counting passive Git worktrees in `activeCount.verified`:** Rejected because a linked worktree is a checkout on disk, not verified evidence that an agent is currently running. Mixing worktrees into `activeCount.verified` would violate Upshot's truth/coverage separation.
- **Folding `dashboard-freshness/2` into this plan:** Rejected per Decision 3; keeping `dashboard-freshness/2` separate preserves clean slice scope and avoids blocking either build on the other.

## Risks

- **Windows polling latency from per-worktree `git status`:** Running `git status` sequentially across dozens of linked worktrees during 60-second live `/api/snapshot` polls can add latency on Windows. Slice 4 caps linked worktree inspection at 32 worktrees, disables `core.fsmonitor` and clean/smudge/process filters (failing closed if filter enumeration errors), avoids optional index locks, applies a bounded per-worktree timeout, and degrades a slow/unreadable worktree's `dirty` field to `null` rather than stalling the snapshot.
- **Unbounded observation file accumulation from long-lived ad-hoc sessions or missed `Stop` events:** Frequent Claude Code sessions, interrupted turns, or multi-turn T3 threads could grow `~/.upshot-dashboard/observations/` indefinitely. Slice 1 prunes superseded earlier attempts and >7-day stale non-terminal attempts beyond a 200-entry historical cap per session-only run file, Slice 3 settles prior open turns on `UserPromptSubmit` and prunes `claude-hook`-only files older than 7 days, and crashed sessions age out to `activityEvidence: "stale"` after 1 hour.
- **Cross-layer deduplication limits (primary checkout and linked worktrees):** Because T3 (`t3:<threadId>`) and Claude Code hooks (`claude-hook:<sessionId>`) do not share a documented host session ID, a T3-hosted Claude Code session in Git's primary checkout can emit both a T3 record and a Claude hook record if hooks are enabled; `docs/work-dashboard.md` advises keeping Claude hooks disabled unless running standalone Claude Code CLI sessions. For linked worktrees, suppressing lower-tier sessions by active-current `worktreeKey` (Decision 5) prevents double-counting T3/Upshot-launched Claude sessions in isolated worktrees at the accepted tradeoff of hiding a deliberate second lower-tier session opened in that same linked worktree.
- **Accidental leakage of prompts, thread titles, or local paths:** Hook payloads contain raw `prompt` text and `cwd`, T3 reads contain `worktreePath` and thread titles, and `git worktree list` outputs absolute paths. Slices 1–4 enforce strict field allowlists, SHA-256 hashing of correlation keys, zero raw thread titles (synthesizing branch/worktree labels only), UNC rejection prior to canonicalization, fail-closed filter checks, and unit tests asserting zero raw path, title, prompt, or handle leakage in persisted files, snapshots, and staged HTML.
- **Codex ZIP packaging or provider-neutral lint regressions:** Adding a Claude Code hook touches `.claude-plugin/plugin.json`, `docs/install.md`, `tests/test_package.py`, and `tests/out_of_box.py`. Slice 3 updates all four together, adds zero relative Markdown links to excluded files from ZIP-shipped pages, and keeps all Claude-specific documentation inside `docs/work-dashboard.md`, `docs/install.md`, `PRIVACY.md`, and `references/providers/claude-code.md` (outside `NEUTRAL_SCOPE`).
