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

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/198 (8bac0a93fbce067dc1efa6d2b335bef0566b24b8) on Dec 17, 2026.

**Outcome** Explicit T3 chat refreshes surface active and recent unbound ad-hoc T3 threads as transient overlay evidence (writing zero observation files by default), and explicit user-requested or user-approved `upshot dashboard t3-publish FILE` persists sanitized unbound T3 sessions safely without leaking raw thread titles, paths, prompts, messages, handles, or credentials.

**Changes for members** Refreshing the dashboard from T3 chat surfaces active and recent ad-hoc T3 threads across registered repositories using strictly safe synthesized labels (never raw thread titles) without duplicating bound Upshot builds/reviews; explicitly requesting persistent ad-hoc T3 syncing (or approving a periodic refresh schedule) keeps live browser auto-refresh updated via `dashboard t3-publish`.

The slice covers:

- Updating `tools/dashboard/t3-reconciliation.mjs` (Decision 1):
  - Preserve existing `reconcileT3Observations(registry, input, now)` default behavior (bound-only when `includeUnbound` is not enabled, strictly read-only with zero file writes) so existing callers and `tests/t3-dashboard.test.mjs` remain backward-compatible.
  - Harden `gitIdentity()` in `tools/dashboard/t3-reconciliation.mjs` with `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, and `GIT_TERMINAL_PROMPT=0` (matching `tools/dashboard/plan-source.mjs`), rejecting UNC paths before `canonicalPath()`, and reading `--show-toplevel --git-dir --git-common-dir` to determine linked-worktree status authoritatively (`canonicalPath(gitDir) !== canonicalPath(gitCommonDir)`).
  - Attach opaque `sessionKey` (`sha256('t3:' + childThreadId)`) and linked-only `worktreeKey` (`canonicalPath(gitDir) !== canonicalPath(gitCommonDir) ? sha256(canonicalTop) : undefined`) onto bound reconciled Tier 1 records.
  - Add unbound T3 session discovery for explicit T3 dashboard refreshes (`reconcileT3Observations(registry, input, now, { includeUnbound: true })` or `input.includeUnbound === true`, returning transient `--observations` evidence with zero disk writes) and an exported `publishT3Sessions(registry, input, now)` helper for explicitly requested/approved persistent syncing:
    - Map each fresh same-environment T3 read (`checkedAt` within 1 hour of `now` and `<= now`) to its unique registered project via canonical Git common directory, skipping unregistered, missing, UNC, and ambiguous checkouts.
    - Exclude a thread from unbound emission ONLY when: (a) it is a bound `childThreadId` in `input.bindings` whose `thread.latestRunId === binding.childRunId` (if the thread has moved on to a newer `latestRunId`, emit that newer run as an ad-hoc session), (b) it is a bound `coordinatorThreadId` currently waiting on an active bound child, or (c) it is a `waiting` parent thread whose `pendingBackgroundTasks` subagent is already represented in the same project.
    - Emit each eligible thread's latest verified run (`latestRunId` matching one `recentRuns` entry with valid `runState()` and `requestedAt`) as a `kind: "session"`, `source: "t3"` record with stable `id` (`"t3-" + sha256('t3:' + threadId).slice(0, 16)`), per-run `attemptId` (`"t3-" + sha256('t3:' + threadId + ':' + run.runId).slice(0, 24)`), per-record `observedAt: child.checkedAt`, `firstObservedAt: requestedAt`, monotonic per-thread `sequence` (advancing over any earlier run for `id` so same-millisecond runs never rely on hash order), opaque `sessionKey`, linked-only `worktreeKey`, `harness: "T3"`, `modelId`, `actualModelId`, `startedAt`, and `endedAt`.
    - **Strict privacy — omit raw T3 thread titles completely:** Preserve `PRIVACY.md`'s existing rule excluding thread titles, prompts, messages, activity items, handles, worktree paths, and account identifiers across BOTH bound and unbound T3 reads. Synthesize a display-safe label strictly from verified safe checkout metadata: `"T3 · <safe-branch>"` (short branch name from local read-only Git, printable/control-char-free, max 80 chars) or `"T3 · <safe-worktree-label>"` (sanitized linked worktree basename) or `"T3 session"` when neither is available.
    - In `publishT3Sessions(registry, input, now)`, publish each affected project's unbound T3 sessions through locked `publishObservation()` under a deterministic per-project UUID `runId` derived from `sha256('upshot-t3-sessions-v1:' + project.id)` (never mutating Upshot Build/Review run files), passing per-record `observedAt`/`firstObservedAt`/`sequence`. When a previously recorded unbound thread's `latestRunId` now matches a current binding in `input.bindings`, remove/supersede that bound run from the T3 sessions run file so subsequent ordinary snapshots and `/api/snapshot` polls never retain a ghost unbound duplicate. Subsequent refreshes settle finished runs to their terminal state; any thread deleted or omitted from later reads retains its prior `observedAt` and ages out to `activityEvidence: "stale"` after 1 hour. Return sanitized project/session counts only.
- Adding `upshot dashboard t3-publish FILE` in `tools/dashboard/cli.mjs` invoking `publishT3Sessions(registry, readLocalJson(file), now)`.
- Updating `docs/work-dashboard.md` with explicit authorization boundaries:
  - Ordinary explicit T3 chat refresh uses `reconcileT3Observations(..., { includeUnbound: true })` into a transient private `--observations FILE` overlay (zero persistent observation writes).
  - Persistent `upshot dashboard t3-publish FILE` and any optional periodic `schedule_task` cadence run ONLY when the member explicitly requests persistent ad-hoc T3 syncing or approves the schedule, never silently on an ordinary refresh.
- Updating `PRIVACY.md` (and its `Last changed` date) to confirm that unbound T3 session discovery and explicit `t3-publish` exclude raw thread titles, prompts, messages, handles, worktree paths, and account IDs, storing only synthesized branch/worktree labels and opaque hashed identifiers locally.

**Verify** Unit tests in `tests/t3-dashboard.test.mjs` and `tests/dashboard-integration.test.mjs` verify:

- Default `reconcileT3Observations()` remains bound-only, read-only, and passes all existing tests unchanged.
- Explicit `{ includeUnbound: true }` and `dashboard t3-publish FILE` emit active and terminal `kind: "session"`, `source: "t3"` records with exact per-thread `checkedAt`/`requestedAt`/`sequence`, advance `attemptId` and `sequence` across multi-turn `recentRuns` (including same-millisecond runs), emit a genuinely new ad-hoc run in a thread whose earlier bound run completed, exclude active bound runs and waiting parents of represented subagents, clear newly-bound entries from the T3 sessions run file, handle concurrent `publishT3Sessions()` calls without lost updates, identify linked worktrees via `gitDir !== gitCommonDir` even when a linked worktree is registered, and NEVER emit raw thread titles, raw paths, thread IDs, or prompts.
- All checks in `docs/contributing.md#validate` pass.

### Slice 3: Opt-in Claude Code lifecycle hook and toggle CLI

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/198 (8bac0a93fbce067dc1efa6d2b335bef0566b24b8) on Dec 17, 2026.

**Outcome** Claude Code users can opt in to live ad-hoc session visibility via a local CLI toggle backed by a bounded-timeout, fast-exit lifecycle hook under `scripts/` that publishes sanitized session activity for registered repositories while preserving OpenAI Codex ZIP exclusions, zero-network guarantees, and provider-neutral shared skills.

**Changes for members** Installing Upshot in Claude Code keeps ad-hoc hook tracking off by default with negligible overhead; running `upshot dashboard hooks enable` turns on live tracking for Claude Code sessions inside registered repositories (`UserPromptSubmit`, `Stop`, `SessionEnd`), `upshot dashboard hooks status` reports both stored preference and any environment override, and `upshot dashboard hooks disable` turns it back off (warning explicitly if an environment override is still set).

The slice covers:

- Adding `tools/dashboard/hooks-config.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under step `"plan tools"`) and wiring `upshot dashboard hooks status|enable|disable` in `tools/dashboard/cli.mjs` (Decision 1):
  - Store the opt-in choice in private local file `~/.upshot-dashboard/hooks.json` (`{ "version": 1, "claudeActivity": true | false }`, `0o600` inside `0o700` on POSIX, symlink and hardlink rejection via `registry.mjs`'s `privateDirectory` / `writePrivate`). Default when absent, malformed, or unsafe is disabled (`claudeActivity: false`).
  - Define exact precedence: `UPSHOT_CLAUDE_ACTIVITY_HOOK="0"` force-disables (highest precedence); else `UPSHOT_CLAUDE_ACTIVITY_HOOK="1"` enables for that process; else `~/.upshot-dashboard/hooks.json` (`claudeActivity === true`) governs.
  - `upshot dashboard hooks status` returns `{ configured, envOverride, effective }`; `upshot dashboard hooks disable` persists `claudeActivity: false` and sets `envOverrideActive: true` (with a clear note) whenever `UPSHOT_CLAUDE_ACTIVITY_HOOK="1"` is currently set in the environment so a member is never misled about effective state.
- Adding `scripts/claude-activity-hook.cjs` (NEVER under a `hooks/` folder, preserving `tests/test_package.py`'s invariant) and registering it in `tests/out_of_box.py` under `HELPERS` with step `"hook"` (extending `helpers_part()`'s `"hook"` step so `scripts/claude-activity-hook.cjs` is executed and recorded by `NODE_V8_COVERAGE`):
  - **Fast-exit opt-in gate (zero Git subprocesses, zero writes, zero dynamic imports, <5ms in-process gate check excluding Node interpreter startup):** Load only `node:fs`, `node:os`, `node:path` before checking `UPSHOT_CLAUDE_ACTIVITY_HOOK` and `~/.upshot-dashboard/hooks.json` (regular single-link private file check; fail closed on symlink, hardlink, unsafe POSIX mode, or parse error). When disabled, exit `0` immediately with empty stdout.
  - **Bounded, privacy-first stdin & Git timeouts:** Cap stdin reads at 64 KiB and a 500ms read deadline so a stalled pipe never hangs Claude Code; inspect only `hook_event_name`, `session_id`, `cwd`, and optional token-validated `model`. Never read or persist `prompt`, `transcript_path`, tool inputs/outputs, or unknown fields. Cap every `execFileSync('git', ...)` call at `timeout: 2000` (2s) and `maxBuffer: 1024 * 1024`.
  - **Unregistered-repo fast-exit:** Reject non-local/UNC `cwd` before `canonicalPath()`, then resolve `cwd` via hardened read-only Git plumbing (`--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, stripped `GIT_*`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, `windowsHide: true`, `timeout: 2000`) against `~/.upshot-dashboard/projects/`, classifying linked worktrees via `canonicalPath(gitDir) !== canonicalPath(gitCommonDir)`. Exit `0` with zero writes if `cwd` is non-Git, unregistered, or ambiguous.
  - **Per-session run files & multi-turn lifecycle:** Derive deterministic `id` (`"claude-" + sessionHash16`), `sessionKey` (`sha256('claude-hook:' + sessionId)`), linked-only `worktreeKey` (`canonicalPath(gitDir) !== canonicalPath(gitCommonDir) ? sha256(canonicalTop) : undefined`), and per-session `runId` UUID (`formatUuid(sha256('upshot-claude-hook-v1:' + project.id + ':' + sessionId))`) so concurrent Claude Code sessions never contend on one run file:
    - `UserPromptSubmit`: settle any prior non-terminal turn of that same `id` to `state: "cancelled"` (`endedAt: now`), advance a monotonic turn ordinal `turn` (`1, 2, ...`), construct a project-wide unique session-scoped `attemptId` (`"claude-" + sessionHash16 + "-t" + String(turn).padStart(6, "0")`) with `sequence: turn`, and publish `state: "started"`, `startedAt: now`, `kind: "session"`, `source: "claude-hook"`, canonical token `harness: "claude-code"` (passing `observations.mjs` and `stage.mjs` token validation cleanly), optional token-validated `modelId`, and safe synthesized title (`"Claude Code · <safe-branch>"` or `"Claude Code session"`, never prompt text or paths).
    - `Stop`: settle the session's current active turn to `state: "completed"`, `endedAt: now` (no-op if no active turn exists).
    - `SessionEnd`: settle any still-active turn to `state: "completed"` (idempotent if `Stop` already settled it) and prune stale `claude-hook`-only session run files in that project older than 7 days (never touching Upshot build/review or T3 run files). If a Claude Code process crashes without firing `Stop` or `SessionEnd`, its last active attempt naturally ages out to `activityEvidence: "stale"` after 1 hour under `snapshot.mjs`'s existing age limit.
  - **Fail-safe guarantee:** Catch all runtime/filesystem/timeout errors, emit nothing to stdout/stderr, and always exit `0` so hook execution never breaks a Claude Code session.
- Wiring `UserPromptSubmit`, `Stop`, and `SessionEnd` entries in `.claude-plugin/plugin.json` invoking `node "${CLAUDE_PLUGIN_ROOT}/scripts/claude-activity-hook.cjs"`, keeping `SessionStart` unchanged.
- Updating packaging, tests, CI, and documentation without violating `PROVIDER_TERMS` in neutral `skills/` or `references/` files or adding relative links to excluded files from Codex ZIP pages:
  - `docs/install.md`: exclude `':!scripts/claude-activity-hook.cjs'` and `':!tests/claude-activity-hook.test.cjs'` in the single `git archive` command and update prose from "three paths" / "One hook" to five paths and both Claude Code hooks (always-on `SessionStart` + opt-in activity hook).
  - `docs/contributing.md` and `.github/workflows/validate.yml`: update "three paths" to five paths and add `tests/claude-activity-hook.test.cjs` to validation commands.
  - `tests/test_package.py`: update `CODEX_ZIP_LEFT_OUT`, `test_claude_manifest_metadata`, and Codex ZIP negative test cases for `scripts/claude-activity-hook.cjs` and `tests/claude-activity-hook.test.cjs` (keeping `(PLUGIN_ROOT / "hooks").exists()` strictly `False`).
  - `docs/work-dashboard.md`, `references/providers/claude-code.md`, and `PRIVACY.md` (`Last changed` date, "What runs on your machine", "Files on your machine" for `~/.upshot-dashboard/hooks.json`, and "Your controls" for `dashboard hooks status|enable|disable`, plus recommending leaving hooks off when all Claude Code sessions already run inside T3 in the primary checkout).

**Verify** Unit tests in `tests/claude-activity-hook.test.cjs`, `tests/dashboard-integration.test.mjs`, `tests/test_package.py`, and `tests/out_of_box.py` verify:

- Default-off fast exit performs zero writes, zero Git calls, and <5ms in-process gate check; symlink/unsafe `hooks.json` fails closed; `UPSHOT_CLAUDE_ACTIVITY_HOOK` precedence and `hooks status`/`disable` override reporting work accurately; unregistered/ambiguous/UNC repos exit `0` with zero writes; oversized, malformed, or stalled stdin exits `0` within bounded timeout.
- Enabled `UserPromptSubmit` → `Stop` → `UserPromptSubmit` → `SessionEnd` lifecycle and missed-`Stop` interruption (`UserPromptSubmit` → `UserPromptSubmit` settling prior turn to `cancelled`) produce unique session-scoped `attemptId`s (`claude-<hash16>-t000001`), preserve `harness: "claude-code"` through `observations.mjs` and `stage.mjs`, allow two concurrent Claude sessions in the same project to coexist in `readProject()` with zero `attemptId` collisions, never write prompt text, transcript paths, or raw worktree paths, populate `worktreeKey` strictly via `gitDir !== gitCommonDir`, and prune >7-day-old `claude-hook`-only files without touching Upshot run files.
- `python tests/out_of_box.py` (including hook-step coverage and zero-network/allowed-program source checks), `python -m unittest discover -s tests -v` (including Codex ZIP exclusion and `PROVIDER_TERMS`), and all checks in `docs/contributing.md#validate` pass.

### Slice 4: Passive read-only Git worktree inventory

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/198 (8bac0a93fbce067dc1efa6d2b335bef0566b24b8) on Dec 17, 2026.

**Outcome** Dashboard snapshots include an offline, read-only, fail-closed, display-safe inventory of linked Git worktrees for each registered repository (`project.worktrees` and `project.sources.worktrees`) without leaking local paths, touching network paths, running external filters, inspecting unrelated repositories, or altering verified active assignment counts.

**Changes for members** Dashboard snapshots now report each registered repository's linked Git worktrees (directory label, branch or detached state, short commit hash, clean/dirty status, ahead/behind counts vs the local default ref, and locked/prunable flags) as passive local checkout context separate from verified active agents.

The slice covers:

- Updating and exporting hardened read-only Git helpers from `tools/dashboard/plan-source.mjs` (or a shared internal utility) so worktree inspection reuses the exact same offline safety profile (`--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, stripped `GIT_*`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, `-c diff.external=`, and `windowsHide: true`):
  - Make filter enumeration **fail-closed**: add `resolveDisabledFilterConfigArgs(root)` that distinguishes `git config --name-only --get-regexp '^filter\..*\.(clean|process|smudge|required)$'` exit code `1` (no filter keys configured → `{ ok: true, args: [] }`) from any other error (exit code `!== 0 && !== 1`, timeout, or spawn error → `{ ok: false, args: [] }`). Never invoke `git status` when filter enumeration returns `ok: false`.
- Adding `tools/dashboard/worktrees.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under step `"plan tools"`) implementing `inspectProjectWorktrees(root)` (Decision 1):
  - Reject non-local/UNC `root` BEFORE `canonicalPath()` or `lstatSync()`; verify `root` is a canonical local Git checkout via hardened `git rev-parse --path-format=absolute --show-toplevel --git-dir --git-common-dir`, obtaining `rootCommonDir = canonicalPath(gitCommonDir)`. Return `{ worktrees: [], sources: { worktrees: 'unavailable' } }` for non-Git, missing, UNC, or unreadable roots.
  - Run `git worktree list --porcelain -z` (with bounded timeout) and parse NUL-delimited stanzas safely (supporting spaces and special characters in paths).
  - Identify linked worktrees accurately using Git's authoritative primary-vs-linked distinction rather than assuming `entry.path` is always Git's primary checkout: exclude `bare` entries and exclude Git's primary working tree (the first non-bare stanza, verified as `gitDir === gitCommonDir`).
  - Sort linked worktrees deterministically by sanitized directory basename then opaque `id`, and cap inspection at 32 linked worktrees (when exceeded, set `sources.worktreesTruncated = true` and `sources.worktreesTotal = totalCount` while keeping `sources.worktrees = 'available'`).
  - For each linked worktree (up to cap 32):
    - Reject non-local/UNC `worktreePath` (`!isAbsolute(p) || /^[\\/]{2}/.test(p)`) **BEFORE** any `lstatSync()` or `canonicalPath()` call (marking `dirty: null`, `ahead: null`, `behind: null` without touching the network path).
    - Before running `git status`, verify via hardened `git rev-parse --path-format=absolute --show-toplevel --git-dir --git-common-dir` inside that worktree (bounded timeout) that: (a) `canonicalPath(top) === canonicalWorktreePath`, (b) `canonicalPath(gitCommonDir) === rootCommonDir`, and (c) `canonicalPath(gitDir) !== rootCommonDir` (confirming the directory still belongs to this repository as a linked worktree and was not replaced by an unrelated repo). If verification fails (or entry is `prunable`/missing), skip `git status` and set `dirty: null` (marking `prunable: true` when missing or replaced).
    - Run fail-closed `resolveDisabledFilterConfigArgs(worktreePath)` (covering worktree-local config if `extensions.worktreeConfig` is enabled); if `ok: false`, skip `git status` and set `dirty: null`. Otherwise run bounded-timeout read-only `git status --porcelain --untracked-files=normal` with `-c diff.external=` and disabled filter args.
    - Emit strictly display-safe fields only: `id` (64-char lowercase hex SHA-256 of canonical worktree path, or normalized path when prunable/missing), `label` (sanitized basename, max 80 chars, fallback `"worktree"`), `branch` (sanitized short branch name with `refs/heads/` stripped, max 120 chars, or `null` when detached), `head` (abbreviated 8-char hex OID or `null`), `detached`/`locked`/`prunable` (booleans, never emitting raw `locked` or `prunable` reason text), `dirty` (`boolean | null`), and `ahead`/`behind` (non-negative safe integers or `null` via offline `rev-list --left-right --count <defaultOid>...<worktreeHeadOid>` against the local default ref).
  - Never emit raw absolute paths, worktree paths, or `.git` paths anywhere in the output.
- Wiring `inspectProjectWorktrees(entry.path)` into `describeProject()` in `tools/dashboard/snapshot.mjs` to populate `project.worktrees` and `project.sources.worktrees` (`"available" | "unavailable"`, plus optional `worktreesTruncated` / `worktreesTotal` when capped). Never include passive worktrees in `project.activeCount.verified`, `snapshot.activeCount.verified`, reservations, or pool aggregation.
- Updating `docs/work-dashboard.md` and `PRIVACY.md` (`Last changed` date + local read-only Git worktree inventory, preserving the documented `"no other external CLI"` statement verified by `tests/work-dashboard.test.mjs`).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` and `tests/dashboard-integration.test.mjs` verify:

- Clean and dirty linked worktrees, detached `HEAD`, locked worktrees, prunable/missing worktrees, ahead/behind counts relative to the local default ref, primary checkout exclusion even when a linked worktree root itself is registered, 32-worktree cap with truncation metadata, and non-Git fallback (`sources.worktrees: "unavailable"`).
- Security & fail-closed cases: a stale worktree path replaced by an unrelated Git repository is NOT inspected (`dirty: null`), a UNC worktree path is rejected before `lstatSync`/`canonicalPath`, and a broken/unreadable Git config causing `git config --get-regexp` to fail with exit code `>1` fails closed (`dirty: null`) without invoking configured filters or `git status`.
- Inherited `GIT_*` isolation, zero raw filesystem path leakage anywhere in serialized snapshots or staged HTML, and zero impact on `project.activeCount.verified` and `snapshot.activeCount.verified`.
- All checks in `docs/contributing.md#validate` pass.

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
