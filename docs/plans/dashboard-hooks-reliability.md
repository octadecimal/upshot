# Silent activity hooks and dashboard publishing reliability

**Status:** complete
**Area:** Dashboard
**Follows:** [Ad-hoc activity visibility in the work dashboard](ad-hoc-activity.md)

Proposed on Dec 19, 2026. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Make active work across all three Upshot harnesses (Claude Code, Antigravity, and Codex) and all Upshot planning and build coordinator runs reliably visible and current in the Command Center work dashboard—without scheduled polling threads—by shipping opt-in silent turn-lifecycle hooks for Antigravity and Codex alongside Claude Code under a unified `upshot dashboard hooks` CLI, adding a single-line flag mode to `upshot dashboard publish` with tighter coordinator wiring, separating repo-pinned `plans` commands from active-plugin `dashboard` commands, and providing a first-class active-plugin dashboard launcher with version and build-hash drift detection.

## Why

After `ad-hoc-activity` shipped opt-in Claude Code lifecycle hooks and unbound T3 thread publication in `3.4.0`, four reliability gaps remain in day-to-day multi-harness use:

- **No silent turn-lifecycle hooks for Antigravity or Codex.** Only Claude Code has an opt-in activity hook (`scripts/claude-activity-hook.cjs`), and `tools/dashboard/observations.mjs`, `stage.mjs`, `snapshot.mjs`, `hooks-config.mjs`, and `assets/work-dashboard/work-model.js` accept only `'t3'` and `'claude-hook'` session sources. Standalone Antigravity and Codex turns remain invisible unless a member runs manual T3 refreshes or installs a noisy scheduled polling thread (which the user explicitly rejected).
- **High-ceremony `dashboard publish` causes coordinators to skip Tier-1 publications.** Today `upshot dashboard publish FILE [--worktree PATH]` requires writing a multi-field temporary JSON file, invoking `publish`, and deleting the file—and `mergeAttempt()` in `tools/dashboard/observations.mjs` drops omitted metadata (`startedAt`, `sliceRef`, `title`, `modelId`, `harness`, `worktreeKey`) when a follow-up update advances an `attemptId` to a terminal state. As a result, busy `upshot-build` and `upshot-plan` coordinators frequently omit Tier-1 publications, leaving active work missing or degraded to generic Tier-3 hook bars without `sliceRef`, `Implementation`, `Planning`, or `Review` context.
- **Ambiguity between repo-pinned plan tools and the active installed plugin.** Skills and docs do not draw a bright line between repo-scoped `plans` commands (which must run on the repository's pinned command in `AGENTS.md`) and machine-local `dashboard` commands (which must always run from the active installed plugin's `tools/upshot.mjs`). Running `dashboard` commands through an older repo-pinned `npx` checkout drops newer subcommands and stages stale UI assets.
- **No first-class dashboard launcher or version/build drift check.** Starting or refreshing the browser dashboard currently takes two manual steps (`dashboard snapshot --stage`, then `skills/upshot-plan/scripts/start-server.cjs start --session-dir ... --open`). Because versions bump only in release PRs (for example `4cfdd32` and `ab1be1e` both report `3.5.0`) and all three harnesses share one `~/.upshot-dashboard/preview` session, reusing an already-listening server silently serves outdated code or risks an older harness install downgrading a newer running server.

## Decisions

1. Ship opt-in silent turn-lifecycle hooks across all three harnesses (adding Antigravity native plugin-root `hooks.json` + hook script and Codex user-global `~/.codex/hooks.json` registration/removal + hook script alongside Claude Code) under a unified `upshot dashboard hooks status|enable|disable` CLI, preserving default-off fast-exit opt-in gating, deterministic per-session run files, and strict privacy invariants (zero prompts, zero raw paths, zero raw titles) (user, Dec 18, 2026).
2. Add an ergonomic single-line flag mode (no temp JSON file required) on `upshot dashboard publish` and place concise, direct publish invocations alongside dispatch, review, and completion in `skills/upshot-build/SKILL.md` (and wire `upshot-plan` as well) so Upshot workflows reliably publish rich Tier-1 `sliceRef` / `Implementation` / `Planning` / `Review` metadata that outranks and deduplicates generic Tier-3 hook bars for the same linked worktree (user, Dec 18, 2026).
3. Explicitly specify across `skills/upshot-build/SKILL.md`, `skills/upshot-plan/`, `references/routed-assignments.md`, and `docs/work-dashboard.md` that repo-scoped `plans` commands (`plans check`, `plans status`, `plans ready`) stay on the repository's pinned command, while machine-local `dashboard` commands (`resolve`, `publish`, `t3-publish`, `hooks`, `snapshot`, and the dashboard launch/serve commands) always invoke the active installed plugin's `tools/upshot.mjs` (user, Dec 18, 2026).
4. Provide a first-class active-plugin dashboard launcher and preflight path (`upshot dashboard serve`, `status`, and `stop`) plus version and build-hash drift detection between a running server, the active installed plugin, and open browser tabs, building on PR #216's `.brand-version` topbar badge so restarting the dashboard never silently serves an outdated checkout or downgrades a newer running server (user, Dec 18, 2026).
5. Skip `upshot-brainstorm`, run a 1-round local-first cross-provider adversary review, and apply `Merge: on green` across the Plan PR (with standard safety-valve checks), build status/finish PRs, and every slice in this plan (user, Dec 18, 2026).
6. Keep Antigravity's native lifecycle hook declaration at plugin-root `hooks.json` (never under `hooks/`), exclude `hooks.json` and each hook script/test in `docs/install.md`'s `git archive` command and `CODEX_ZIP_LEFT_OUT` in `tests/test_package.py`, and verify `agy plugin validate --json .` and `claude plugin validate .` pass with zero errors (promoted from PR #228).

## Parallel start and integration

- **Can start together immediately (Wave 1):** Slice 1, Slice 4, and Slice 5 have no start prerequisite between them.
  - Slice 1 owns the multi-harness session source allowlist (`observations.mjs`, `stage.mjs`, `snapshot.mjs`), Tier-3 hook ranking, unified `hooks-config.mjs` + `dashboard hooks [--harness]` CLI (gating enablement on installed hook script presence), shared hardened runtime extraction in `scripts/activity-hook-core.cjs` (refactoring `scripts/claude-activity-hook.cjs` to use it), and UI session/harness label formatting in `assets/work-dashboard/work-model.js`.
  - Slice 4 owns `kind: "plan"` (`role: "Planning"`, Tier 1), single-line strict-validated flag mode on `dashboard publish` (`cli.mjs`), attempt metadata carry-forward in `mergeAttempt()` (`observations.mjs`), concise `upshot-build` and `upshot-plan` publish wiring, the repo-pinned `plans` vs active-plugin `dashboard` CLI split across skills/references/docs, and behavior scenarios `WD15`–`WD17`.
  - Slice 5 owns `tools/dashboard/build-hash.cjs` (`upshotVersion` + deterministic `buildHash`), version/build reporting in `server.cjs`, directional SemVer + build-hash drift detection and `--restart-if-stale` in `start-server.cjs`, `state/staged-meta.json` in `stage.mjs` and `api.mjs`, `tools/dashboard/launcher.mjs` (`dashboard serve`, `status`, `stop`), topbar version/build-drift UI adjacent to `.brand-version` in `assets/work-dashboard/work-view.js` and `work-view.css`, and behavior scenario `WD18`.
- **Can start together once Slice 1 merges (Wave 2):**
  - Slice 2 depends on Slice 1 (consumes `'antigravity-hook'` allowlist/Tier-3/UI formatting, `antigravityActivity` / `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK` config, and `scripts/activity-hook-core.cjs`). It does not depend on Slice 4 because its `PreInvocation` heartbeat resends the full sanitized attempt record.
  - Slice 3 depends on Slice 1 (consumes `'codex-hook'` allowlist/Tier-3/UI formatting, `codexActivity` / `UPSHOT_CODEX_ACTIVITY_HOOK` config, unified `dashboard hooks` CLI, and `scripts/activity-hook-core.cjs`).
- **Shared-surface ownership and merge order:**
  - `tools/dashboard/observations.mjs`: Slice 1 extends `sessionSources`; Slice 4 adds `kind: "plan"` in `sanitizeAttempt()` and descriptive/correlation field carry-forward in `mergeAttempt()`. Build orders merges cleanly.
  - `tools/dashboard/stage.mjs`: Slice 1 extends `SESSION_SOURCES`; Slice 4 adds `'plan'` in `sanitizeOverlayAssignment()`; Slice 5 writes/clears `state/staged-meta.json`. Disjoint regions; Build orders merges cleanly.
  - `tools/dashboard/snapshot.mjs`: Slice 1 extends `sessionSources` and `recordTier()`; Slice 4 maps `kind === "plan"` to `role: "Planning"`; Slice 5 attaches `buildHash`. Disjoint regions; Build orders merges cleanly.
  - `tools/dashboard/cli.mjs`: Slice 1 adds `--harness` on `dashboard hooks`; Slice 3 wires Codex `~/.codex/hooks.json` management into `dashboard hooks`; Slice 4 adds single-line flag mode on `dashboard publish`; Slice 5 adds `dashboard serve`, `status`, and `stop`. Disjoint subcommands; Build orders merges cleanly.
  - `docs/install.md` and `tests/test_package.py` (`CODEX_ZIP_LEFT_OUT`): Slice 1 excludes `scripts/activity-hook-core.cjs`; Slice 2 excludes `hooks.json` and the Antigravity hook script/test and updates `test_antigravity_manifest_packages_shared_skills`; Slice 3 excludes the Codex hook script/test. Build orders Slice 2 and Slice 3 cleanly after Slice 1.
  - `tests/out_of_box.py`: Slice 1 registers `scripts/activity-hook-core.cjs`; Slice 2 registers `scripts/antigravity-activity-hook.cjs` and its fast-exit `{}\n` check; Slice 3 registers `scripts/codex-activity-hook.cjs` and `tools/dashboard/codex-hooks.mjs`; Slice 5 registers `tools/dashboard/build-hash.cjs` and `tools/dashboard/launcher.mjs`.
  - `docs/work-dashboard.md` and `PRIVACY.md`: Every slice updates its own sections and `PRIVACY.md`'s `Last changed` date in the same pull request (`AGENTS.md`).
  - **Concurrent work in flight (`plan-timeline-v2`) and proposed `dashboard-freshness/2`:** Zero slices in this plan touch `assets/work-dashboard/timeline-view.js`, `tools/dashboard/plan-history.mjs`, or `tools/dashboard/slice-browser.mjs`. Six files are shared with `plan-timeline-v2`: `observations.mjs` (`sanitizeAttempt` and `mergeAttempt`), `stage.mjs`, `snapshot.mjs`, `work-model.js` (`formatSessionSource`/`formatHarnessName` here vs `sliceToneColor`/`planToneColor` there), `work-view.js` (`mountWorkView` init + `renderTopbar` here vs `setInspector` there), and `work-view.css` (`.brand-version-*` here vs `--merged*` tokens there). For `mergeAttempt()` in `observations.mjs`, whichever plan merges first owns the initial change and the second plan's slice rebases preserving BOTH behaviors—keeping terminal states sticky while preserving omitted descriptive/correlation fields (including `startedAt`) AND preserving post-terminal milestone updates (such as `plan-timeline-v2`'s `ciGreenAt`), verified by regression tests covering both. `work-view.js` and `work-model.js` edits remain disjoint from `dashboard-freshness/2`.
- **End-to-end verification:** After all five slices merge, verify one registered repository with (a) opted-in Claude Code, Antigravity, and Codex hooks firing across primary and linked worktrees (including Codex `Interrupt` and `SessionEnd`), (b) active Tier-1 single-line `dashboard publish --worktree` assignments (`Implementation`, `Planning`, and `Review`) suppressing lower-tier hook bars for the same linked worktree while retaining `startedAt`, `sliceRef`, `model`, and `harness` across `started -> completed`, (c) `dashboard serve` upgrading a stale/same-SemVer-drifted server cleanly on the same port and key while refusing to downgrade a newer running server, and browser tabs accurately distinguishing server-restart vs tab-reload notices, (d) `claude plugin validate .` and `agy plugin validate --json .` passing with zero errors, and (e) the full validation suite in `docs/contributing.md#validate` (including `python tests/out_of_box.py --strict`, `tests/test_package.py` Codex ZIP verification, and `python tests/baseline_lines.py check`) passing on Ubuntu and Windows.

## Slices

### Slice 1: Multi-harness hook contract, unified `dashboard hooks` config, and shared hook core

- **Status:** merged in #224
- **Merge:** on green

Extended the observation store, staging pipeline, snapshot deduplicator, unified `dashboard hooks` CLI, shared hardened hook runtime (`scripts/activity-hook-core.cjs`), and Command Center session/harness formatters to support `claude-hook`, `antigravity-hook`, and `codex-hook`, while refactoring `scripts/claude-activity-hook.cjs` onto the shared core and updating packaging, tests, and docs.

Rules:

- Allowlisted session sources in `observations.mjs`, `stage.mjs`, and `snapshot.mjs` are `t3`, `claude-hook`, `antigravity-hook`, and `codex-hook`, with all three runtime hooks ranked at Tier 3 while preserving opaque projection and incomplete coverage.
- Activity hook scripts keep a zero-dependency synchronous fast-exit gate (`node:fs`, `node:os`, `node:path` only) that never loads `scripts/activity-hook-core.cjs` when disabled, and delegate enabled payloads (including source-scoped 7-day stale run-file pruning) to `scripts/activity-hook-core.cjs`.
- `dashboard hooks enable` gates enablement on `scripts/<harness>-activity-hook.cjs` existing as a regular single-link file inside the resolved plugin root (preserving existing `hooks.json` flags for unavailable scripts on bare `enable`/`--harness all`, and keeping `effective: false` whenever `scriptAvailable` is `false`), and `scripts/activity-hook-core.cjs` stays excluded from the OpenAI Codex submission ZIP (`CODEX_ZIP_LEFT_OUT` and `docs/install.md`) with zero relative Markdown links to excluded files.

### Slice 2: Opt-in Antigravity native lifecycle hook and packaging

- **Status:** merged in #228
- **Merge:** on green
- **Depends on:** Slice 1

Added plugin-root `hooks.json` (`upshot-activity` on `PreInvocation` and `Stop`) and `scripts/antigravity-activity-hook.cjs` built on `scripts/activity-hook-core.cjs` with a `< 5 ms` zero-dependency fast-exit gate, `{}\n` protojson stdout on every path, `cwd`/unambiguous `workspacePaths` resolution, 5-minute full-record heartbeats, `Stop` termination mapping and 7-day pruning, plus packaging, `out_of_box.py`, CI, and documentation updates.

Rules:

- Keep Antigravity's native lifecycle hook declaration at plugin-root `hooks.json` (never under `hooks/`), exclude `hooks.json`, `scripts/antigravity-activity-hook.cjs`, and `tests/antigravity-activity-hook.test.cjs` from the OpenAI Codex submission ZIP (`CODEX_ZIP_LEFT_OUT` and `docs/install.md`), and verify `agy plugin validate --json .` and `claude plugin validate .` pass with zero errors.
- `scripts/antigravity-activity-hook.cjs` must always emit `{}\n` on stdout with empty stderr and exit `0` on every path (skipping `scripts/activity-hook-core.cjs` when disabled), parse only camelCase protojson metadata without storing prompts/paths/raw IDs/errors (rejecting present-but-invalid `invocationNum` values while allowing omitted protojson zero defaults), prefer `cwd` with unambiguous `workspacePaths` fallback (bounded to 16 local non-UNC paths, caching registered `gitCommonDir`s once per invocation under a bounded wall-clock deadline and a tight `publishObservation` `lockTimeoutMs` well below `hooks.json`'s 10 s timeout), and resend the full sanitized attempt record on 5-minute heartbeats so >1-hour turns remain `current`.

### Slice 3: Opt-in Codex lifecycle hook and managed `~/.codex/hooks.json` registration

- **Status:** merged in #229
- **Merge:** on green
- **Depends on:** Slice 1

Added the opt-in Codex lifecycle hook (`scripts/codex-activity-hook.cjs`) on `scripts/activity-hook-core.cjs` and managed `~/.codex/hooks.json` registration/deregistration (`tools/dashboard/codex-hooks.mjs`) wired into `tools/dashboard/hooks-config.mjs` and `tools/dashboard/cli.mjs`, along with packaging exclusions, validation coverage, tests, and docs.

Rules:

- `.codex-plugin/plugin.json` and OpenAI's Codex submission ZIP remain hook-free (`scripts/codex-activity-hook.cjs` and `tests/codex-activity-hook.test.cjs` stay in `CODEX_ZIP_LEFT_OUT` and `docs/install.md`'s `git archive` command with zero relative Markdown links to excluded files).
- `tools/dashboard/codex-hooks.mjs` manages only anchored `type: "command"` entries targeting `scripts/codex-activity-hook.cjs` across `UserPromptSubmit`, `Stop`, `Interrupt`, and `SessionEnd`, updating stale paths in place without shifting user hook indices, leaving current registrations untouched on re-enable, and rejecting UNC paths, symlinks, hardlinks, POSIX group/world-writable paths, malformed JSON, and unsafe plugin paths.
- On `enable`, Codex registration runs before persisting `codexActivity: true` (skipping absent Codex home before plugin-root character checks on bare `enable` / `--harness all`, and never blocking other harnesses from enabling if Codex registration fails); on `disable`, `~/.upshot-dashboard/hooks.json` is always cleared first before touching `~/.codex/hooks.json` (naming `$CODEX_HOME/hooks.json` when `CODEX_HOME` is set and exiting `2` with `deregistrationError` if the target file is malformed or unsafe).

### Slice 4: Single-line `dashboard publish` CLI, `kind: "plan"`, attempt metadata preservation, and active-plugin workflow wiring

- **Status:** merged in #222
- **Merge:** on green

Added closed-allowlist `kind: "plan"` (`role: "Planning"`, Tier 1) across `observations.mjs`, `stage.mjs`, and `snapshot.mjs`, updated `mergeAttempt()` to carry forward omitted descriptive and correlation fields across attempt updates, and added strict fail-loud single-line flag mode to `upshot dashboard publish` alongside positional `FILE` mode. Wired concise active-plugin single-line publish calls and the repo-pinned `plans` vs active-plugin `dashboard` CLI boundary across `upshot-build`, `upshot-plan`, `references/routed-assignments.md`, `docs/work-dashboard.md`, `PRIVACY.md`, and scenarios `WD16`–`WD18` (shifted by 1 because `timeline-v2` landed `WD15`).

Rules:

- Run repo-scoped `plans` commands through the repository's pinned command in `AGENTS.md`, and always run machine-local `dashboard` commands through the active installed plugin's `tools/upshot.mjs`.
- Single-line `dashboard publish` and positional `FILE` mode are mutually exclusive; single-line mode validates every supplied flag fail-loud before writing (including `endedAt >= carried-forward startedAt`) and never auto-attaches `process.cwd()` as `worktreeKey` when `--worktree` is omitted.
- `mergeAttempt()` carries forward omitted descriptive and correlation fields (`startedAt`, `kind`, `source`, `sessionKey`, `worktreeKey`, `sliceRef`, `title`, `modelId`, `actualModelId`, `harness`, `subscription`, `rationale`, `learning`, `poolIds`, `sequence`) only when a newer update advances the attempt, letting explicit values win while keeping terminal states sticky and unpolluted by stale losing updates.

### Slice 5: First-class active-plugin dashboard launcher (`dashboard serve|status|stop`) and version/build-drift detection

- **Status:** merged in #223
- **Merge:** on green

Added `tools/dashboard/build-hash.cjs` for deterministic dashboard build hashing and strict SemVer comparison, exposed `upshot_version`/`build_hash` in `server.cjs` and directional drift inspection with `--restart-if-stale` / `--allow-downgrade` in `start-server.cjs`, tracked private `state/staged-meta.json` across `stage.mjs`/`snapshot.mjs`/`api.mjs`, shipped `tools/dashboard/launcher.mjs` (`dashboard serve`, `status`, and `stop`), and added directional topbar `Restart` and `Reload` indicators beside `.brand-version` with documentation, privacy updates, and scenario `WD19`.

Rules:

- `tools/dashboard/build-hash.cjs` hashes only `package.json`, sorted regular files under `tools/dashboard/` and `assets/work-dashboard/`, and optional `skills/upshot-plan/scripts/server.cjs` (skipping `.git` and absent `server.cjs` in `npx` caches, normalizing CRLF to LF for text files), and is shared by CommonJS preview scripts and ESM dashboard tools.
- `tools/dashboard/launcher.mjs` imports no `node:http` or browser opener and delegates exclusively to `<plugin-root>/skills/upshot-plan/scripts/start-server.cjs`, keeping `http_requests=1` and browser-opener permission strictly on `start-server.cjs`.
- `dashboard serve` runs `start-server.cjs status` before staging, leaving `content/` and `state/staged-meta.json` untouched on `refused`, `downgrade_prevented`, `restart_timeout`, or an active `start.lock` after `/__health` timeout (`busy`), and exits `2` when `start-server.cjs` is absent.
- `api.mjs` attaches `stagedUpshotVersion` and `stagedBuildHash` only from a private regular single-link `state/staged-meta.json` at `>=` server SemVer whose version or build hash differs (and `stagedBehindServer: true` when staged SemVer is older than the running server), and `work-view.js` evaluates the `Restart` badge first while suppressing the `Reload` button when `stagedBehindServer` is true.

## Considered and set aside

- **Scheduled T3 Code polling thread (`schedule_task`) calling `t3-publish`:** Explicitly rejected by the user (Dec 18, 2026) due to recurring background pings and T3 sidebar thread clutter. Native turn-lifecycle hooks across Claude Code, Antigravity, and Codex deliver real-time visibility silently with zero polling threads.
- **Declaring hooks in `.codex-plugin/plugin.json` or adding a top-level `hooks/` or `bin/` folder:** Rejected because `AGENTS.md`, `tests/test_package.py`, and `ad-hoc-activity` Decision 8 forbid `hooks/` and `bin/`, and OpenAI's Codex plugin directory rejects any manifest or ZIP containing lifecycle hooks. Antigravity uses its documented plugin-root `hooks.json` (excluded from the Codex ZIP), and Codex uses opt-in user-global `~/.codex/hooks.json` management.
- **Enabling lifecycle hooks by default on install, or creating `~/.codex` on machines without Codex:** Rejected because hooks run on every turn across all repositories. Default-off with `< 5 ms` fast-exit gates guarantees zero overhead for non-opted-in members, and bare `dashboard hooks enable` skips creating `~/.codex` when absent (requiring explicit `--harness codex`).
- **Reading undocumented Codex internal trust-store files:** Rejected to avoid coupling to private host storage formats; `dashboard hooks enable` and `status` surface explicit `/hooks` trust guidance instead.
- **Calling external host CLIs or reading transcripts from the loopback dashboard server:** Rejected by `PRIVACY.md` and `tests/out_of_box.py`; the server stays strictly offline and read-only toward repositories.
- **Auto-attaching `process.cwd()` as `worktreeKey` when `--worktree` is omitted on `dashboard publish`:** Rejected because a coordinator running in its own worktree frequently publishes for child workers executing in separate worktrees; keeping `--worktree PATH` explicit prevents cross-worktree miscorrelation.
- **Putting `node:http` calls or browser openers into `tools/dashboard/launcher.mjs`:** Rejected to preserve `tests/out_of_box.py`'s security boundary where `start-server.cjs` remains the single helper with one loopback `http.request` call and browser-opener permission.

## Risks

- **Claude Code validator interaction with plugin-root `hooks.json`:** Antigravity native plugins require `hooks.json` directly at the plugin root, whereas Claude Code uses `.claude-plugin/plugin.json` and `hooks/hooks.json`. Slice 2 must verify both `claude plugin validate .` and `agy plugin validate --json .` pass cleanly with root `hooks.json` present.
- **Antigravity protojson stdout sensitivity and `PreInvocation` frequency:** Any stray stdout byte (or empty stdout if protojson expects an object) can cause Antigravity hook deserialization warnings, and firing disk writes on every tool-loop `PreInvocation` would add latency. Slice 2 emits `{}\n` on every exit path and throttles `invocationNum > 0` writes to once per 5 minutes (resending the full sanitized record on heartbeat) while keeping >1-hour turns `current`.
- **Codex `/hooks` trust, damaged `~/.codex/hooks.json`, and moved Codex plugin caches:** Codex skips newly written or path-updated hook definitions until approved in `/hooks` (and if `[features] hooks = false`). Slice 3 surfaces `trustRequired: true` / `trustNote` explicitly, always clears Upshot's `~/.upshot-dashboard/hooks.json` flags first on `disable` before touching `~/.codex/hooks.json`, uses a strict anchored command matcher so stale cache paths are replaced/removed cleanly without touching user hooks, reports `targetExists` and `commandCurrent` in `status`, and documents post-refresh re-registration in `references/providers/codex.md` and pre-uninstall `disable` in `docs/install.md`.
- **Body-size pressure on `skills/upshot-build/SKILL.md`:** `agy plugin validate --json .` already warns that `skills/upshot-build/SKILL.md` exceeds the 24,000-byte autoload warning threshold. Slice 4 keeps edits to `SKILL.md` net-neutral or smaller by tightening existing publish prose and linking `references/routed-assignments.md` for full flag syntax.
- **Orphaned, non-loopback, or newer-version servers during `dashboard serve`:** Slice 5 checks `start-server.cjs status` before staging, preserves `RECORD_REFUSED` before any stop request, refuses silent downgrades from older harness installs unless `--allow-downgrade` is passed, bounds shutdown waits at 3 seconds (`restart_timeout` without clobbering staged files), and detects same-SemVer drift via `buildHash`.
- **Semantic overlap with concurrent `plan-timeline-v2`:** Both plans edit `observations.mjs` (`mergeAttempt`, `sanitizeAttempt`), `stage.mjs`, `snapshot.mjs`, `work-model.js`, `work-view.js`, and `work-view.css`. `## Parallel start and integration` documents every shared file and requires the second-to-merge `mergeAttempt()` change to preserve both descriptive field carry-forward and post-terminal milestone updates (`ciGreenAt`) with combined regression tests.
