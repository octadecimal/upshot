# Silent activity hooks and dashboard publishing reliability

**Status:** proposed

Proposed on Dec 19, 2026. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Make active work across all three Upshot harnesses (Claude Code, Antigravity, and Codex) and all Upshot planning and build coordinator runs reliably visible and current in the Command Center work dashboard—without scheduled polling threads—by shipping opt-in silent turn-lifecycle hooks for Antigravity and Codex alongside Claude Code under a unified `upshot dashboard hooks` CLI, adding a single-line flag mode to `upshot dashboard publish` with tighter coordinator wiring, separating repo-pinned `plans` commands from active-plugin `dashboard` commands, and providing a first-class active-plugin dashboard launcher with version-drift detection.

## Why

After `ad-hoc-activity` shipped opt-in Claude Code lifecycle hooks and unbound T3 thread publication in `3.4.0`, four reliability gaps remain in day-to-day multi-harness use:

- **No silent turn-lifecycle hooks for Antigravity or Codex.** Only Claude Code has an opt-in activity hook (`scripts/claude-activity-hook.cjs`), and `tools/dashboard/observations.mjs`, `stage.mjs`, `snapshot.mjs`, `hooks-config.mjs`, and `assets/work-dashboard/work-model.js` accept only `'t3'` and `'claude-hook'` session sources. Standalone Antigravity and Codex turns remain invisible unless a member runs manual T3 refreshes or installs a noisy scheduled polling thread (which the user explicitly rejected).
- **High-ceremony `dashboard publish` causes coordinators to skip Tier-1 publications.** Today `upshot dashboard publish FILE [--worktree PATH]` requires writing a multi-field temporary JSON file, invoking `publish`, and deleting the file—and `mergeAttempt()` in `tools/dashboard/observations.mjs` drops omitted metadata (`startedAt`, `sliceRef`, `title`, `modelId`, `harness`, `worktreeKey`) when a follow-up update advances an `attemptId` to a terminal state. As a result, busy `upshot-build` and `upshot-plan` coordinators frequently omit Tier-1 publications, leaving active work missing or degraded to generic Tier-3 hook bars without `sliceRef`, `Implementation`, or `Review` context.
- **Ambiguity between repo-pinned plan tools and the active installed plugin.** Skills and docs do not draw a bright line between repo-scoped `plans` commands (which must run on the repository's pinned command in `AGENTS.md`) and machine-local `dashboard` commands (which must always run from the active installed plugin's `tools/upshot.mjs`). Running `dashboard` commands through an older repo-pinned `npx` checkout drops newer subcommands and stages stale UI assets.
- **No first-class dashboard launcher or version-drift check.** Starting or refreshing the browser dashboard currently takes two manual steps (`dashboard snapshot --stage`, then `skills/upshot-plan/scripts/start-server.cjs start --session-dir ... --open`). If an older dashboard server process is already listening from a prior plugin version or checkout, reusing it silently serves outdated code and assets even though PR #216 added `.brand-version` to the topbar.

## Decisions

1. Ship opt-in silent turn-lifecycle hooks across all three harnesses (adding Antigravity native plugin-root `hooks.json` + hook script and Codex user-global `~/.codex/hooks.json` registration/removal + hook script alongside Claude Code) under a unified `upshot dashboard hooks status|enable|disable` CLI, preserving default-off fast-exit opt-in gating, deterministic per-session run files, and strict privacy invariants (zero prompts, zero raw paths, zero raw titles) (user, Dec 18, 2026).
2. Add an ergonomic single-line flag mode (no temp JSON file required) on `upshot dashboard publish` and place concise, direct publish invocations alongside dispatch, review, and completion in `skills/upshot-build/SKILL.md` (and wire `upshot-plan` as well) so Upshot workflows reliably publish rich Tier-1 `sliceRef` / `Implementation` / `Review` metadata that outranks and deduplicates generic Tier-3 hook bars for the same linked worktree (user, Dec 18, 2026).
3. Explicitly specify across `skills/upshot-build/SKILL.md`, `skills/upshot-plan/`, `references/routed-assignments.md`, and `docs/work-dashboard.md` that repo-scoped `plans` commands (`plans check`, `plans status`, `plans ready`) stay on the repository's pinned command, while machine-local `dashboard` commands (`resolve`, `publish`, `t3-publish`, `hooks`, `snapshot`, and the dashboard launch/serve commands) always invoke the active installed plugin's `tools/upshot.mjs` (user, Dec 18, 2026).
4. Provide a first-class active-plugin dashboard launcher and preflight path (`upshot dashboard serve`, `status`, and `stop`) plus version-drift detection between a running server, the active installed plugin, and open browser tabs, building on PR #216's `.brand-version` topbar badge so restarting the dashboard never silently serves an outdated checkout (user, Dec 18, 2026).
5. Skip `upshot-brainstorm`, run a 1-round local-first cross-provider adversary review, and apply `Merge: on green` across the Plan PR (with standard safety-valve checks), build status/finish PRs, and every slice in this plan (user, Dec 18, 2026).

## Parallel start and integration

- **Can start together immediately (Wave 1):** Slice 1, Slice 4, and Slice 5 have no start prerequisite between them.
  - Slice 1 owns the multi-harness session source allowlist (`observations.mjs`, `stage.mjs`, `snapshot.mjs`), Tier-3 hook ranking, unified `hooks-config.mjs` + `dashboard hooks [--harness]` CLI, shared hardened runtime extraction in `scripts/activity-hook-core.cjs` (refactoring `scripts/claude-activity-hook.cjs` to use it), and UI session/harness label formatting in `assets/work-dashboard/work-model.js`.
  - Slice 4 owns single-line flag mode on `dashboard publish` (`cli.mjs`), attempt metadata preservation in `mergeAttempt()` (`observations.mjs`), concise `upshot-build` and `upshot-plan` publish wiring, the repo-pinned `plans` vs active-plugin `dashboard` CLI split across skills/references/docs, and behavior scenarios `WD15`–`WD17`.
  - Slice 5 owns `upshot_version` reporting in `server.cjs`, `--restart-if-stale` version-drift restart in `start-server.cjs`, `state/staged-version` in `stage.mjs` and `api.mjs`, `tools/dashboard/launcher.mjs` (`dashboard serve`, `status`, `stop`), topbar version-drift UI adjacent to `.brand-version` in `assets/work-dashboard/work-view.js` and `work-view.css`, and behavior scenario `WD18`.
- **Can start together once Slice 1 merges (Wave 2):**
  - Slice 2 depends on Slice 1 (consumes `'antigravity-hook'` allowlist/Tier-3/UI formatting, `antigravityActivity` / `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK` config, and `scripts/activity-hook-core.cjs`).
  - Slice 3 depends on Slice 1 (consumes `'codex-hook'` allowlist/Tier-3/UI formatting, `codexActivity` / `UPSHOT_CODEX_ACTIVITY_HOOK` config, unified `dashboard hooks` CLI, and `scripts/activity-hook-core.cjs`).
- **Shared-surface ownership and merge order:**
  - `tools/dashboard/observations.mjs`: Slice 1 extends `sessionSources`; Slice 4 updates `mergeAttempt()`. Build orders merges cleanly.
  - `tools/dashboard/stage.mjs`: Slice 1 extends `SESSION_SOURCES`; Slice 5 writes/clears `state/staged-version`. Build orders merges cleanly.
  - `tools/dashboard/cli.mjs`: Slice 1 adds `--harness` on `dashboard hooks`; Slice 3 wires Codex `~/.codex/hooks.json` management into `dashboard hooks`; Slice 4 adds single-line flag mode on `dashboard publish`; Slice 5 adds `dashboard serve`, `status`, and `stop`. Disjoint subcommands; Build orders merges cleanly.
  - `docs/install.md` and `tests/test_package.py` (`CODEX_ZIP_LEFT_OUT`): Slice 1 excludes `scripts/activity-hook-core.cjs`; Slice 2 excludes `hooks.json` and the Antigravity hook script/test and updates `test_antigravity_manifest_packages_shared_skills`; Slice 3 excludes the Codex hook script/test. Build orders Slice 2 and Slice 3 cleanly after Slice 1.
  - `tests/out_of_box.py`: Slice 1 registers `scripts/activity-hook-core.cjs`; Slice 2 registers `scripts/antigravity-activity-hook.cjs` and its fast-exit `{}\n` check; Slice 3 registers `scripts/codex-activity-hook.cjs` and `tools/dashboard/codex-hooks.mjs`; Slice 5 registers `tools/dashboard/launcher.mjs`.
  - `docs/work-dashboard.md` and `PRIVACY.md`: Every slice updates its own sections and `PRIVACY.md`'s `Last changed` date in the same pull request (`AGENTS.md`).
  - **Concurrent work in flight (`plan-timeline-v2`) and proposed `dashboard-freshness/2`:** Zero slices in this plan touch `assets/work-dashboard/timeline-view.js`, `tools/dashboard/plan-history.mjs`, or `tools/dashboard/slice-browser.mjs`. In `work-model.js`, Slice 1 edits only `formatSessionSource()` and `formatHarnessName()`. In `work-view.js`, Slice 5 edits only `mountWorkView()` initialization and `renderTopbar()` adjacent to `.brand-version`, staying completely disjoint from `dashboard-freshness/2`.
- **End-to-end verification:** After all five slices merge, verify one registered repository with (a) opted-in Claude Code, Antigravity, and Codex hooks firing inside primary and linked worktrees, (b) an active Tier-1 single-line `dashboard publish --worktree` assignment suppressing lower-tier hook bars for the same linked worktree while retaining `startedAt`, `sliceRef`, `model`, and `harness` across `started -> completed`, (c) `dashboard serve` detecting and cleanly restarting a version-drifted server while preserving port/key and surfacing browser reload/restart indicators when drift occurs, (d) `claude plugin validate .` and `agy plugin validate --json .` passing with zero errors, and (e) the full validation suite in `docs/contributing.md#validate` (including `python tests/out_of_box.py --strict`, `tests/test_package.py` Codex ZIP verification, and `python tests/baseline_lines.py check`) passing on Ubuntu and Windows.

## Slices

### Slice 1: Multi-harness hook contract, unified `dashboard hooks` config, and shared hook core

- **Status:** proposed
- **Merge:** on green

**Outcome** The observation store, staging pipeline, snapshot deduplicator, unified `dashboard hooks` configuration CLI, shared hardened hook runtime (`scripts/activity-hook-core.cjs`), and Command Center session labels support all three runtime hooks (`claude-hook`, `antigravity-hook`, `codex-hook`) while keeping existing Claude Code hook setups backward compatible.

**Changes for members** `upshot dashboard hooks status|enable|disable` gains an optional `--harness <claude|antigravity|codex|all>` selector to inspect or toggle activity hooks across all three harnesses or individually, and the Command Center renders formatted `Antigravity` and `Codex` badges alongside `Claude Code` and `T3`.

The slice covers:

- Extending allowlisted `sessionSources` / `SESSION_SOURCES` in `tools/dashboard/observations.mjs`, `tools/dashboard/stage.mjs`, and `tools/dashboard/snapshot.mjs` to `new Set(['t3', 'claude-hook', 'antigravity-hook', 'codex-hook'])`, and ranking all three runtime hook sources at Tier 3 in `recordTier()` (`upshot` Tier 1 > `t3` Tier 2 > runtime hooks Tier 3 > other sessions Tier 4) while preserving opaque projection (omitting `sessionKey`, `worktreeKey`, and `sequence`) and incomplete-coverage enforcement (Decision 1).
- Extending `tools/dashboard/hooks-config.mjs` and `tools/dashboard/cli.mjs` for unified multi-harness opt-in state (Decision 1):
  - Extend `~/.upshot-dashboard/hooks.json` v1 schema to `{ version: 1, claudeActivity, antigravityActivity, codexActivity }` while reading legacy `{ version: 1, claudeActivity }` files cleanly (defaulting omitted harness keys to `false`) and failing closed to all-false on absent, malformed, non-boolean, symlinked, hardlinked, or group/world-accessible (`0o077` on POSIX) files.
  - Enforce per-harness environment variable precedence (`"0"` > `"1"` > `hooks.json`) for `UPSHOT_CLAUDE_ACTIVITY_HOOK`, `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK`, and `UPSHOT_CODEX_ACTIVITY_HOOK`.
  - Support `upshot dashboard hooks status|enable|disable [--harness <claude|antigravity|codex|all>]`: targeting one harness updates only that harness's flag while preserving the others; omitting `--harness` or passing `--harness all` reports/updates all three harnesses under `{ harnesses: { claude, antigravity, codex }, ... }` with explicit `envOverrideActive` and `note` when an env var overrides the persisted value. Retain `setClaudeActivityHook()` as a wrapper for internal callers.
- Extracting shared hardened hook runtime helpers from `scripts/claude-activity-hook.cjs` into `scripts/activity-hook-core.cjs` (private file/dir checks, bounded stdin 64 KiB / 500 ms, UNC rejection prior to canonicalization, read-only hardened Git `rev-parse` and `symbolic-ref` with 2 s timeout, registered project resolution, deterministic UUID v5 formatting, attempt settling, and source-scoped 7-day stale run-file pruning that touches only files whose assignments are exclusively `kind: 'session'` for that hook's `source`).
- Refactoring `scripts/claude-activity-hook.cjs` to keep its zero-dependency synchronous fast-exit gate (`node:fs`, `node:os`, `node:path` only; `< 5 ms`, zero writes, zero Git calls, zero `require('./activity-hook-core.cjs')` when disabled) and delegate enabled payloads to `scripts/activity-hook-core.cjs`.
- Extending `formatSessionSource()` (`'antigravity-hook' -> 'Antigravity'`, `'codex-hook' -> 'Codex'`) and `formatHarnessName()` (`'antigravity' -> 'Antigravity'`, `'codex' -> 'Codex'`) in `assets/work-dashboard/work-model.js`, with zero DOM HTML sinks or inline styles and zero edits to `timeline-view.js`.
- Registering `scripts/activity-hook-core.cjs` under `"hook"` in `tests/out_of_box.py`, adding `scripts/activity-hook-core.cjs` to `docs/install.md`'s `git archive` command and `CODEX_ZIP_LEFT_OUT` in `tests/test_package.py` (with zero relative Markdown links to excluded files from shipped pages), and updating `docs/work-dashboard.md` and `PRIVACY.md` (with `Last changed` date).

**Verify** Unit and integration tests in `tests/claude-activity-hook.test.cjs`, `tests/dashboard-integration.test.mjs`, and `tests/work-dashboard.test.mjs` verify:

- `observations.mjs`, `stage.mjs`, and `snapshot.mjs` accept `'antigravity-hook'` and `'codex-hook'`, rank all three hooks at Tier 3 below Tier 1 Upshot and Tier 2 T3 records, omit internal keys from snapshots, and keep `activeCount.coverage` at `"incomplete"`.
- `dashboard hooks status|enable|disable` works with `--harness claude|antigravity|codex|all` and no `--harness`, preserves untouched harnesses, reads legacy Claude-only `hooks.json` files, enforces per-harness env var precedence, and fails closed on unsafe/malformed files.
- `scripts/claude-activity-hook.cjs` still passes its `< 5 ms` fast-exit gate and full lifecycle test suite via `scripts/activity-hook-core.cjs`.
- `formatSessionSource()` and `formatHarnessName()` format all four sources and all three harnesses cleanly.
- All checks in `docs/contributing.md#validate` (including `python tests/out_of_box.py`, `tests/test_package.py` Codex ZIP build, and `python tests/baseline_lines.py check`) pass.

### Slice 2: Opt-in Antigravity native lifecycle hook and packaging

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 1

**Outcome** Members using Antigravity can opt into silent turn-lifecycle activity tracking via `upshot dashboard hooks enable [--harness antigravity]` backed by a native plugin-root `hooks.json` and `scripts/antigravity-activity-hook.cjs`, with zero overhead when disabled and clean protojson stdout on every invocation.

**Changes for members** Installing Upshot in Antigravity registers a default-off activity hook (`PreInvocation`, `Stop`) that stays silent and fast-exiting until enabled through `upshot dashboard hooks enable` or `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK=1`, surfacing active and recent Antigravity turns in the Command Center for registered repositories.

The slice covers:

- Adding plugin-root `hooks.json` (never under `hooks/`, preserving `ad-hoc-activity` Decision 8) declaring `upshot-activity` for `PreInvocation` and `Stop` invoking `node scripts/antigravity-activity-hook.cjs` with `timeout: 10` (Decision 1).
- Adding `scripts/antigravity-activity-hook.cjs` built on `scripts/activity-hook-core.cjs` (Decision 1):
  - Synchronous fast-exit gate using only `node:fs`, `node:os`, and `node:path` enforcing `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK` (`"0"` > `"1"` > `hooks.json.antigravityActivity`), always emitting `{}\n` on stdout and exiting `0` with empty stderr on every path (disabled, invalid/oversized/stalled stdin, unregistered/non-Git/UNC path, throttled step, handled event, or error) so Antigravity protojson parsing never logs errors.
  - Strict camelCase protojson parser reading only `hookEventName` (`PreInvocation` | `Stop`), `conversationId`, `cwd`, `workspacePaths` (bounded to 16 local non-UNC paths), optional token-validated `modelName`, `invocationNum`, and `terminationReason`—never reading or storing `lastUserInput`, `transcriptPath`, `artifactDirectoryPath`, raw `error` strings, raw `conversationId`, or filesystem paths.
  - Project resolution preferring `cwd` and falling back to `workspacePaths` only when the paths resolve unambiguously to one registered project (skipping with zero writes on 0 or multiple distinct registered projects).
  - Deterministic per-session run file `formatUuid(sha256('upshot-antigravity-hook-v1:' + project.id + ':' + conversationId))`, `sessionKey: sha256('antigravity-hook:' + conversationId)`, `id: 'antigravity-' + sessionHash16`, monotonic `attemptId: 'antigravity-' + sessionHash16 + '-t<nnnnnn>'`, `kind: 'session'`, `source: 'antigravity-hook'`, `harness: 'antigravity'`, linked-worktree-only `worktreeKey`, and safe synthesized title (`"Antigravity · <safe-branch>"` or `"Antigravity session"`).
  - `PreInvocation`: on `invocationNum === 0` (or when no open attempt exists), settle any prior open turn to `cancelled` and start a new `started` turn; on `invocationNum > 0` with an open turn, skip disk writes while `now - open.observedAt < 5 * 60_000` (5-minute heartbeat throttle, allowing one-time backfill if `modelId` was missing) and otherwise publish a heartbeat advancing `observedAt` on the same `attemptId` so >1-hour turns stay `current`.
  - `Stop`: map `terminationReason` (`"USER_CANCELED" -> "cancelled"`; `"ERROR"`, `"MAX_INVOCATIONS"`, `"MAX_FORCED_INVOCATIONS"`, `"MAX_TOKEN_BUDGET_EXCEEDED"`, `"TERMINAL_CUSTOM_HOOK" -> "failed"`; `"NO_TOOL_CALL"`, `"TERMINAL_STEP_TYPE"`, `"INJECTED_RESPONSE"`, or fallback -> `"completed"`), settle open turns, and opportunistically prune `antigravity-hook`-only run files older than 7 days.
- Updating packaging, tests, CI, and documentation together:
  - Update `test_antigravity_manifest_packages_shared_skills` in `tests/test_package.py` to validate root `hooks.json` schema and script target (while still asserting no `hooks/` folder exists), and add `hooks.json`, `scripts/antigravity-activity-hook.cjs`, and `tests/antigravity-activity-hook.test.cjs` to `CODEX_ZIP_LEFT_OUT` and `docs/install.md`'s `git archive` command.
  - Register `scripts/antigravity-activity-hook.cjs` under `"hook"` in `tests/out_of_box.py`, verify its fast-exit emits `{}\n` under `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK="0"`, run `tests/antigravity-activity-hook.test.cjs` in both `out_of_box.py` and `.github/workflows/validate.yml`, and update `docs/contributing.md`, `docs/install.md`, `docs/work-dashboard.md`, `references/providers/antigravity.md`, and `PRIVACY.md` (with `Last changed` date).

**Verify** Unit and packaging tests in `tests/antigravity-activity-hook.test.cjs`, `tests/test_package.py`, and `tests/out_of_box.py` verify:

- Disabled fast-exit runs in `< 5 ms` in-process, emits `{}\n` on stdout with empty stderr, executes zero Git calls, and writes zero files.
- Multi-turn `PreInvocation` (`invocationNum: 0`, throttled `invocationNum > 0`, >5 min heartbeat, mid-turn enable), `Stop` termination reason mapping (`completed`, `cancelled`, `failed`), `workspacePaths` fallback and multi-project ambiguity skipping, linked-worktree `worktreeKey` Tier-1 deduplication, 7-day `antigravity-hook`-only pruning, and zero persistence of `lastUserInput`, `transcriptPath`, `artifactDirectoryPath`, raw IDs, or raw paths.
- `claude plugin validate .` and `agy plugin validate --json .` (where available locally) report zero errors with root `hooks.json` present.
- All checks in `docs/contributing.md#validate` (including Codex ZIP verification excluding `hooks.json` and the new script/test) pass.

### Slice 3: Opt-in Codex lifecycle hook and managed `~/.codex/hooks.json` registration

- **Status:** proposed
- **Merge:** on green
- **Depends on:** Slice 1

**Outcome** Members using Codex can opt into silent turn-lifecycle activity tracking via `upshot dashboard hooks enable [--harness codex]` (and cleanly uninstall it via `disable`), with `tools/dashboard/codex-hooks.mjs` safely managing only Upshot's entries in user-global `~/.codex/hooks.json` while keeping `.codex-plugin/plugin.json` and OpenAI's Codex submission ZIP completely free of hooks.

**Changes for members** Running `upshot dashboard hooks enable` (or `--harness codex`) registers Upshot's opt-in `UserPromptSubmit` and `Stop` activity hook in `~/.codex/hooks.json` without disturbing existing user hooks, `dashboard hooks status` reports registration and script availability/drift, and `dashboard hooks disable` cleanly removes only Upshot's entries.

The slice covers:

- Adding `scripts/codex-activity-hook.cjs` built on `scripts/activity-hook-core.cjs` (Decision 1):
  - Synchronous fast-exit gate using only `node:fs`, `node:os`, and `node:path` enforcing `UPSHOT_CODEX_ACTIVITY_HOOK` (`"0"` > `"1"` > `hooks.json.codexActivity`), exiting `0` with empty stdout/stderr, zero Git calls, and zero writes when disabled.
  - Strict JSON payload parser reading only `hook_event_name` (`UserPromptSubmit` | `Stop`), `session_id`, `cwd`, and optional token-validated `model`—never reading or storing `prompt`, `transcript_path`, `last_assistant_message`, raw `session_id`, `turn_id`, or filesystem paths.
  - Deterministic per-session run file `formatUuid(sha256('upshot-codex-hook-v1:' + project.id + ':' + sessionId))`, `sessionKey: sha256('codex-hook:' + sessionId)`, `id: 'codex-' + sessionHash16`, monotonic `attemptId: 'codex-' + sessionHash16 + '-t<nnnnnn>'`, `kind: 'session'`, `source: 'codex-hook'`, `harness: 'codex'`, linked-worktree-only `worktreeKey`, and safe synthesized title (`"Codex · <safe-branch>"` or `"Codex session"`).
  - `UserPromptSubmit` settles prior open turns to `cancelled` and starts a new `started` turn; `Stop` settles open turns to `completed` and prunes `codex-hook`-only run files older than 7 days without touching Upshot, T3, Claude, or Antigravity run files.
- Adding `tools/dashboard/codex-hooks.mjs` and wiring it into `tools/dashboard/hooks-config.mjs` and `tools/dashboard/cli.mjs` (Decision 1):
  - Resolve Codex home from local non-UNC `CODEX_HOME` or `~/.codex` and fail closed (exit `2`, zero writes) on UNC paths, symlinks, hardlinks (`nlink !== 1`), non-regular files, group/world-writable permissions on POSIX (`(mode & 0o022) !== 0`), malformed JSON, or unexpected non-object `hooks` / non-array event entries in `~/.codex/hooks.json`.
  - Verify `scripts/codex-activity-hook.cjs` exists as a regular file inside the resolved plugin root (and reject plugin root paths containing control characters or shell metacharacters) before writing `~/.codex/hooks.json`; format the command path with forward slashes inside double quotes (`node "<plugin-root>/scripts/codex-activity-hook.cjs"`) for cross-platform POSIX/Windows safety.
  - Handle hooks-stripped Codex directory ZIPs explicitly: `--harness codex` fails with exit `2` and an actionable error naming a local clone/install; default bare `enable` / `--harness all` enables Claude and Antigravity, leaves `codexActivity: false` with zero writes to `~/.codex/hooks.json`, and reports `scriptAvailable: false` with a clear `note`.
  - Perform surgical, atomic updates to `~/.codex/hooks.json`: `enable` adds or updates only Upshot's `UserPromptSubmit` and `Stop` entries (preserving all unrelated user hooks and top-level keys); `disable` removes only Upshot's entries and never creates `~/.codex/hooks.json` when absent; `status` inspects read-only and reports `registered`, `scriptAvailable`, `commandCurrent` (detecting stale paths after plugin cache moves), and any `registrationError`.
- Updating packaging, tests, CI, and documentation together:
  - Keep `.codex-plugin/plugin.json` hook-free; add `scripts/codex-activity-hook.cjs` and `tests/codex-activity-hook.test.cjs` to `CODEX_ZIP_LEFT_OUT` in `tests/test_package.py` and `docs/install.md`'s `git archive` command.
  - Register `scripts/codex-activity-hook.cjs` under `"hook"` (with fast-exit check and test run) and `tools/dashboard/codex-hooks.mjs` under `"plan tools"` in `tests/out_of_box.py`, add `tests/codex-activity-hook.test.cjs` to `.github/workflows/validate.yml`, and update `docs/contributing.md`, `docs/install.md`, `docs/work-dashboard.md`, `references/providers/codex.md`, and `PRIVACY.md` (with `Last changed` date).

**Verify** Unit and integration tests in `tests/codex-activity-hook.test.cjs` and `tests/dashboard-integration.test.mjs` verify:

- Disabled fast-exit runs in `< 5 ms` in-process with empty stdout, zero Git calls, and zero writes; enabled lifecycle covers multi-turn `UserPromptSubmit`/`Stop`, missed-`Stop` cancellation, linked-worktree `worktreeKey` Tier-1 deduplication, 7-day `codex-hook`-only pruning, and zero persistence of `prompt`, `transcript_path`, `last_assistant_message`, raw IDs, or paths.
- `~/.codex/hooks.json` management preserves unrelated user hooks and top-level keys across `enable`, path-update re-`enable`, and `disable`, fails closed without modifying malformed/symlinked/hardlinked/unsafe files, detects stale plugin paths via `commandCurrent: false`, and handles hooks-stripped ZIP layouts safely.
- All checks in `docs/contributing.md#validate` (including Codex ZIP build and `tests/test_package.py`) pass.

### Slice 4: Single-line `dashboard publish` CLI, attempt metadata preservation, and active-plugin workflow wiring

- **Status:** proposed
- **Merge:** on green

**Outcome** Coordinators can publish Tier-1 assignment and review updates in a single shell line without writing temporary JSON files, follow-up updates preserve existing attempt metadata (`startedAt`, `sliceRef`, `title`, `modelId`, `harness`, `worktreeKey`), and `upshot-build` and `upshot-plan` explicitly route repo-scoped `plans` commands through the repository pin while invoking machine-local `dashboard` commands through the active installed plugin.

**Changes for members** `upshot dashboard publish` supports direct CLI flags in addition to JSON file input, `upshot-build` and `upshot-plan` publish live Tier-1 implementation, planning, and review progress reliably (outranking generic hook session bars in linked worktrees), and skills/docs clearly separate repo-pinned `plans` commands from active-plugin `dashboard` commands.

The slice covers:

- Updating `mergeAttempt()` in `tools/dashboard/observations.mjs` so that when a newer non-terminal or terminal update advances an existing `attemptId`, omitted descriptive and correlation fields (`startedAt`, `kind`, `source`, `sessionKey`, `worktreeKey`, `sliceRef`, `title`, `modelId`, `actualModelId`, `harness`, `subscription`, `rationale`, `learning`, `poolIds`, `sequence`) carry forward from the previous record rather than being dropped, while explicit values on the new update win and terminal states remain sticky (Decision 2).
- Adding ergonomic single-line flag mode to `upshot dashboard publish` in `tools/dashboard/cli.mjs` alongside existing positional `FILE` mode (mutually exclusive; passing both exits `2`) (Decision 2):
  - Flags: `--project ID`, `--project-path PATH`, `--run RUN_UUID`, `--id TASK_ID`, `--attempt ATTEMPT_ID`, `--state <reserved|pending|started|completed|cancelled|failed>`, optional `--kind <review|session>`, `--slice PLAN/ID`, `--title TEXT`, `--model MODEL_ID`, `--actual-model MODEL_ID`, `--harness HARNESS`, `--worktree PATH`, `--started-at MS`, `--ended-at MS`, `--observed-at MS`, `--rationale TEXT`, `--subscription TEXT`, and repeatable `--pool POOL_ID`.
  - Default `--observed-at` to `now`, `startedAt` to `observedAt` on `started`, and `endedAt` to `observedAt` on terminal states when omitted.
  - When `--project` is omitted, resolve automatically via `registry.resolve(values['project-path'] ?? values.worktree ?? process.cwd())`, returning `{ published: false, skipped: true, reason: 'unregistered' }` (exit `0`) when unregistered and exiting `2` on `ambiguous: true` or an explicit unregistered `--project`. Keep `--worktree PATH` explicit for `worktreeKey` attachment so a coordinator never attaches its own checkout key to a child running in a different worktree.
  - Route every single-line payload through `publishObservation()` and `registry.linkedWorktreeKey()` so all lockfile, sanitization, and privacy checks are shared identically with `FILE` mode.
- Tightening workflow wiring and codifying the `plans` vs `dashboard` CLI split (Decisions 2 & 3), keeping all edits under `skills/` and `references/` (outside `PROVIDER_ALLOWLIST`) strictly provider-neutral (`NEUTRAL_SCOPE`) and keeping `skills/upshot-build/SKILL.md` compact (no body-size bloat):
  - `skills/upshot-build/SKILL.md`, `skills/upshot-build/references/monitor-slices.md`, and `skills/upshot-build/references/review-during-a-build.md`: state the repo-pinned `plans` vs active-plugin `dashboard` rule and place concise one-line `dashboard publish` commands right at slice launch/inline pass, review start/report, and confirmed terminal completion.
  - `skills/upshot-plan/SKILL.md` and `skills/upshot-plan/planning-with-plans.md`: state the same `plans` vs `dashboard` CLI split, and add lightweight Tier-1 observation publishing (resolve once at planning start, skip quietly when unregistered/ambiguous, publish frontier planner authoring and opted-in cross-provider plan adversary reviews under the planning coordinator's `runId`, never publishing prompts, credentials, private notes, or raw paths).
  - `references/routed-assignments.md`, `docs/work-dashboard.md`, and `PRIVACY.md` (with `Last changed` date): document single-line `dashboard publish`, attempt metadata preservation, `upshot-plan` observation publishing, and the `plans` vs `dashboard` CLI boundary.
- Adding behavior scenarios `WD15`–`WD17` to `tests/scenarios.md` verifying single-line publish calls during `upshot-build` and `upshot-plan`, Tier-1 `--worktree` deduplication over Tier-3 hook bars, and repo-pinned `plans` vs active-plugin `dashboard` invocation.

**Verify** Unit, integration, and package tests verify:

- `tests/dashboard-integration.test.mjs`: single-line `dashboard publish` creates, updates, and completes attempts (preserving `startedAt`, `sliceRef`, `title`, `modelId`, `harness`, and `worktreeKey` on concise terminal updates), handles repeatable `--pool`, attaches linked-only `worktreeKey` via `--worktree`, skips cleanly when unregistered without `--project`, rejects invalid/ambiguous/both-file-and-flags inputs with exit `2`, and deduplicates active Tier-3 hook records in the same linked worktree.
- `tests/test_package.py` confirms zero `NEUTRAL_SCOPE` violations across edited skills and references and all relative links resolve cleanly.
- All checks in `docs/contributing.md#validate` pass.

### Slice 5: First-class active-plugin dashboard launcher (`dashboard serve|status|stop`) and version-drift detection

- **Status:** proposed
- **Merge:** on green

**Outcome** Members and agents can check, launch, restart, and stop the work dashboard from the active installed plugin with a single command (`upshot dashboard serve|status|stop`), running servers advertise their Upshot version so drifted checkouts restart cleanly on the same port and key, and open browser tabs surface version drift right next to `.brand-version`.

**Changes for members** `upshot dashboard serve [--open]` stages fresh assets and starts or reuses the loopback Command Center from the active plugin (automatically restarting a running server whose Upshot version drifted while keeping its port and key), `upshot dashboard status` and `stop` inspect and stop it cleanly, and the topbar shows an inline `Reload` button or restart notice next to `.brand-version` whenever the browser tab, running server, and staged plugin versions diverge.

The slice covers:

- Exposing `upshot_version` in `skills/upshot-plan/scripts/server.cjs` (Decision 4):
  - Read `package.json` `version` once from the server's own plugin root (gracefully `null` if unavailable) and include `upshot_version` in `state/server-info`, the `server-started` JSON line, and the authenticated `GET /__health` JSON payload.
- Adding version-drift inspection and clean restart to `skills/upshot-plan/scripts/start-server.cjs` (Decision 4):
  - Read the active plugin's `package.json` `version`; enrich `runningServer()`, `status`, and `server-existing` output with `upshot_version`, `active_version`, and `version_drift` (`boolean`, true whenever `active_version` is known and differs from the running server's version, including legacy servers that omit `upshot_version`).
  - Add `--restart-if-stale` to `start`: when a healthy running server has `version_drift: true`, stop it through the existing single `requestServer(info, 'POST', '/__stop', told)` helper (preserving `http_requests=1` in `tests/out_of_box.py` and existing non-loopback `RECORD_REFUSED` protection), wait with bounded backoff (up to 3 s) for shutdown/lock release (failing cleanly with `restart_timeout` if it does not exit), and start the fresh active-plugin server on the same session directory so port and key stay intact.
- Tracking staged version in `tools/dashboard/stage.mjs` and `tools/dashboard/api.mjs` (Decision 4):
  - Write `state/staged-version` (regular private file holding `snapshot.upshotVersion`) during live staging in `stageDashboard()`, and remove it when `--synthetic` is set.
  - In `handleGetSnapshot()` (`tools/dashboard/api.mjs`), read `state/staged-version` (single-link regular file inside `sessionDir/state/`, sanitized version token) and include `stagedUpshotVersion` on the `200` JSON response whenever it differs from the running server's `snapshot.upshotVersion`.
- Adding `tools/dashboard/launcher.mjs` and wiring `dashboard serve`, `dashboard status`, and `dashboard stop` in `tools/dashboard/cli.mjs` and `tools/upshot.mjs` (Decisions 3 & 4):
  - `tools/dashboard/launcher.mjs` imports only `node:child_process`, `node:fs`, `node:path`, and `node:url` (zero `node:http`, zero browser opener) and invokes ONLY `process.execPath` with `<plugin-root>/skills/upshot-plan/scripts/start-server.cjs` (strictly satisfying `tests/out_of_box.py`).
  - Verify `skills/upshot-plan/scripts/start-server.cjs` exists inside the current plugin root before spawning; if absent (for example when mistakenly invoked via a repository-pinned `npx` plan-tools cache), exit `2` with an explicit message directing the caller to the active installed Upshot plugin root.
  - `upshot dashboard serve [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--synthetic] [--open] [--idle-timeout-minutes N]`: builds and stages the snapshot from the active plugin root, then spawns `start-server.cjs start --session-dir <store/preview> --restart-if-stale [--open] [--idle-timeout-minutes N]` with `stdio: 'inherit'` (streaming server JSON immediately and forwarding `SIGINT`/`SIGTERM` cleanly to the child).
  - `upshot dashboard status`: non-blocking preflight returning `{ running, sessionDir, activeVersion, runningVersion, stagedVersion, versionDrift, url? }` (exit `0` when reporting status, exit `2` on refused record or missing launcher).
  - `upshot dashboard stop`: delegates to `start-server.cjs stop --session-dir <store/preview>` and returns its sanitized JSON result.
- Adding topbar version-drift indicators in `assets/work-dashboard/work-view.js` and `assets/work-dashboard/work-view.css` (Decision 4):
  - Capture `loadedUpshotVersion` once from `initialSnapshot.upshotVersion` in `mountWorkView()`.
  - Adjacent to `.brand-version` in `renderTopbar()`:
    - When `state.snapshot.upshotVersion` differs from `loadedUpshotVersion`: render an inline clickable reload button (`.brand-version-drift`, e.g. `v<next> ready · Reload`) invoking `options.reloadPage ?? (() => globalThis.location?.reload?.())`.
    - Else when `state.snapshot.stagedUpshotVersion` differs from `state.snapshot.upshotVersion`: render an inline amber badge (`.brand-version-stale`, e.g. `Restart for v<staged>`) with tooltip instructing to run `upshot dashboard serve` from the active plugin root.
  - Keep all edits strictly free of DOM HTML sinks and inline `style` attributes, with zero edits to `timeline-view.js`.
- Registering `tools/dashboard/launcher.mjs` under `"plan tools"` in `tests/out_of_box.py`, updating `docs/work-dashboard.md` and `PRIVACY.md` (with `Last changed` date), and adding scenario `WD18` to `tests/scenarios.md`.

**Verify** Unit and integration tests in `tests/preview-companion.test.cjs`, `tests/dashboard-api.test.mjs`, `tests/dashboard-integration.test.mjs`, and `tests/work-dashboard.test.mjs` verify:

- `server.cjs` emits `upshot_version` in `server-info` and `/__health`; `start-server.cjs status` detects drift; `start --restart-if-stale` stops a version-drifted server via `/__stop`, starts a fresh server preserving port/key, and still refuses non-loopback records before sending any request.
- `dashboard serve`, `status`, and `stop` stage and launch from the active plugin root, detect and restart drifted servers, and fail with an actionable error when `start-server.cjs` is absent (simulating an `npx` cache).
- `api.mjs` reports `stagedUpshotVersion` only when `state/staged-version` is a regular single-link file differing from the server's version, and clears it on `--synthetic` restaging.
- `mountWorkView()` renders the reload button on server upgrade (calling `options.reloadPage` on click) and the restart badge when staged version leads the running server, with zero DOM HTML sinks or inline styles.
- All checks in `docs/contributing.md#validate` (including `python tests/out_of_box.py --strict` confirming `http_requests=1` stays strictly on `start-server.cjs`) pass.

## Considered and set aside

- **Scheduled T3 Code polling thread (`schedule_task`) calling `t3-publish`:** Explicitly rejected by the user (Dec 18, 2026) due to recurring background pings and T3 sidebar thread clutter. Native turn-lifecycle hooks across Claude Code, Antigravity, and Codex deliver real-time visibility silently with zero polling threads.
- **Declaring hooks in `.codex-plugin/plugin.json` or adding a top-level `hooks/` or `bin/` folder:** Rejected because `AGENTS.md`, `tests/test_package.py`, and `ad-hoc-activity` Decision 8 forbid `hooks/` and `bin/`, and OpenAI's Codex plugin directory rejects any manifest or ZIP containing lifecycle hooks. Antigravity uses its documented plugin-root `hooks.json` (excluded from the Codex ZIP), and Codex uses opt-in user-global `~/.codex/hooks.json` management.
- **Enabling lifecycle hooks by default on install:** Rejected because hooks run on every turn across all repositories. Default-off with synchronous `< 5 ms` fast-exit opt-in gates guarantees zero overhead and zero writes for members who have not opted in.
- **Calling external host CLIs or reading transcripts from the loopback dashboard server:** Rejected by `PRIVACY.md` and `tests/out_of_box.py`; the server stays strictly offline and read-only toward repositories.
- **Auto-attaching `process.cwd()` as `worktreeKey` when `--worktree` is omitted on `dashboard publish`:** Rejected because a coordinator running in its own worktree frequently publishes for child workers executing in separate worktrees; keeping `--worktree PATH` explicit prevents cross-worktree miscorrelation.
- **Putting `node:http` calls or browser openers into `tools/dashboard/launcher.mjs`:** Rejected to preserve `tests/out_of_box.py`'s security boundary where `start-server.cjs` remains the single helper with one loopback `http.request` call and browser-opener permission.

## Risks

- **Claude Code validator interaction with plugin-root `hooks.json`:** Antigravity native plugins require `hooks.json` directly at the plugin root, whereas Claude Code uses `.claude-plugin/plugin.json` and `hooks/hooks.json`. Slice 2 must verify both `claude plugin validate .` and `agy plugin validate --json .` pass cleanly with root `hooks.json` present.
- **Antigravity protojson stdout sensitivity and `PreInvocation` frequency:** Any stray stdout byte (or empty stdout if protojson expects an object) can cause Antigravity hook deserialization warnings, and firing disk writes on every tool-loop `PreInvocation` would add latency. Slice 2 emits `{}\n` on every exit path and throttles `invocationNum > 0` writes to once per 5 minutes while keeping >1-hour turns `current`.
- **Corrupting user-owned `~/.codex/hooks.json` or pointing at a moved Codex plugin cache:** User `~/.codex/hooks.json` may hold custom hooks or non-default permissions. Slice 3 fails closed on symlinks, hardlinks, group/world-writable permissions, and malformed JSON, writes atomically while preserving unrelated keys and hooks, surfaces stale command paths via `commandCurrent: false` in `dashboard hooks status`, and refuses registration when running from a hooks-stripped Codex directory ZIP.
- **Body-size pressure on `skills/upshot-build/SKILL.md`:** `agy plugin validate --json .` already warns that `skills/upshot-build/SKILL.md` exceeds the 24,000-byte autoload warning threshold. Slice 4 keeps edits to `SKILL.md` concise (replacing wordier prose with short one-line publish examples and linking `references/routed-assignments.md` for full flag syntax) so its byte count does not bloat.
- **Orphaned or non-loopback preview servers during `--restart-if-stale`:** A stale server could ignore `/__stop` or be bound to an operator-specified host. Slice 5 preserves `start-server.cjs`'s `RECORD_REFUSED` check before any stop request, bounds shutdown waiting at 3 seconds (returning `restart_timeout` instead of killing arbitrary PIDs), and keeps `dashboard serve` strictly loopback-only.
- **Shared-file merge conflicts across parallel waves and `plan-timeline-v2`:** Slices 1–5 touch independent regions of `cli.mjs`, `observations.mjs`, `stage.mjs`, `out_of_box.py`, `test_package.py`, `docs/work-dashboard.md`, and `PRIVACY.md`, and avoid `timeline-view.js` entirely. Build's merge order handles additive registrations cleanly.
