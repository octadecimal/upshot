# Ad-hoc activity visibility in the work dashboard

**Status:** proposed

Proposed on Dec 18, 2026 to surface non-Upshot running and recent work across registered repositories in the work dashboard. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Give members visibility into ad-hoc (non-Upshot) running and recent work across registered repositories in the Upshot work dashboard through three complementary layers — unbound T3 threads, opt-in Claude Code lifecycle hooks, and passive read-only Git worktree inventory — rendered clearly in the Command Center UI while preserving Upshot's offline read-only server boundary, deduplication precedence, truth/coverage separation, privacy rules, and plugin packaging invariants.

## Why

After `dashboard-freshness/1` (#174) and `dashboard-freshness/3` (#173) merged on Dec 17, 2026, plans and 12 `upshot-build` / review tasks appeared accurately across registered repositories (including Emotiona and Upshot), yet four actively running ad-hoc T3 threads in Emotiona remained invisible in the dashboard:

- **Observations cover Upshot coordinators only.** Only `upshot-build` and `upshot-review` coordinators publish to `~/.upshot-dashboard/observations/`, and `tools/dashboard/t3-reconciliation.mjs` reconciles only threads explicitly named in coordinator `bindings`. Independent ad-hoc threads in T3 or standalone Claude Code sessions never appear.
- **No `session` task kind or cross-layer deduplication.** `sanitizeAttempt()` in `tools/dashboard/observations.mjs` and `sanitizeOverlayAssignment()` in `tools/dashboard/stage.mjs` recognize only `kind: "review"` alongside slice assignments, and `tools/dashboard/snapshot.mjs` has no precedence rule to suppress duplicate rows when the same session or linked worktree is observed by multiple layers.
- **Sticky terminal attempts block multi-turn sessions if `attemptId` is reused.** `mergeAttempt()` in `tools/dashboard/observations.mjs` keeps terminal states (`completed`, `cancelled`, `failed`) sticky per `attemptId`. Multi-turn ad-hoc sessions (T3 threads across `recentRuns` and Claude Code sessions across `UserPromptSubmit` → `Stop` cycles) need a stable per-session `id` paired with a fresh `attemptId` per run/turn and deterministic ordering so a new turn surfaces as active again.
- **No passive local checkout inventory.** Even when neither T3 refresh nor hooks have reported a session, linked Git worktrees often represent active ad-hoc work in a registered repository, yet snapshots expose no offline worktree inventory and the Command Center UI has no distinct representation for ad-hoc sessions or passive worktrees.

Shipped files (`skills/`, `references/`, `scripts/`, `tools/`, `tests/`) must never name Emotiona or any other project that uses Upshot.

## Decisions

1. Include all three complementary layers for ad-hoc (non-Upshot) activity visibility — unbound T3 threads, opt-in Claude Code lifecycle hooks, and passive read-only Git worktree inventory — together with their Command Center UI rendering (user, Dec 17, 2026).
2. Skip `upshot-brainstorm` and go directly to formal planning (`upshot-plan`) (user, Dec 17, 2026).
3. Leave `dashboard-freshness/2` (`Surface plan freshness and safe slice navigation in the Command Center UI`) separate for its own build rather than folding it into this plan (user, Dec 17, 2026).
4. Run a local-first cross-provider adversary review (1 round) of the draft plan before pushing or opening the Plan PR (user, Dec 17, 2026).

## Parallel start and integration

- **Can start together immediately (Wave 1):** Slice 1 and Slice 4 have no start prerequisite between them. Slice 1 owns the ad-hoc `session` observation schema, multi-turn ordering, overlay parity, and snapshot deduplication (`tools/dashboard/observations.mjs`, `tools/dashboard/stage.mjs`, `tools/dashboard/api.mjs`, task projection in `tools/dashboard/snapshot.mjs`); Slice 4 owns passive read-only Git worktree inventory (`tools/dashboard/worktrees.mjs`, shared read-only Git exports from `tools/dashboard/plan-source.mjs`, and `project.worktrees` / `project.sources.worktrees` attachment in `tools/dashboard/snapshot.mjs`).
- **Can start together once prerequisites merge (Wave 2):**
  - Slice 2 depends on Slice 1 (consumes `kind: "session"`, `source: "t3"`, `sessionKey`, `worktreeKey`, multi-turn `attemptId`, and snapshot deduplication).
  - Slice 3 depends on Slice 1 (consumes `kind: "session"`, `source: "claude-hook"`, `sessionKey`, `worktreeKey`, multi-turn `attemptId`, and `publishObservation()`).
  - Slice 5 depends on Slice 1 and Slice 4 (renders `kind: "session"` / `role: "Session"` / `source` and `project.worktrees` / `project.sources.worktrees` in the Command Center UI). Slice 5 does not depend on Slice 2, Slice 3, or `dashboard-freshness/2` (Decision 3).
- **Shared-surface ownership and merge order:**
  - `tools/dashboard/snapshot.mjs`: Slice 1 owns task/session projection, 3-tier deduplication, and incomplete-coverage enforcement; Slice 4 owns `project.worktrees` and `project.sources.worktrees`. Build orders merges cleanly.
  - `tools/dashboard/cli.mjs`: Slice 1 adds optional `--worktree PATH` on `dashboard publish`; Slice 2 adds `dashboard t3-publish FILE`; Slice 3 adds `dashboard hooks status|enable|disable`. Build orders merges cleanly.
  - `tests/out_of_box.py`: Slice 3 registers `scripts/claude-activity-hook.cjs` (step `"hook"`) and `tools/dashboard/hooks-config.mjs` (step `"plan tools"`); Slice 4 registers `tools/dashboard/worktrees.mjs` (step `"plan tools"`). Build orders merges cleanly.
  - `docs/work-dashboard.md` and `PRIVACY.md`: Slices 1, 2, 3, and 4 each add independent sections and update `PRIVACY.md`'s `Last changed` date in their own pull request.
  - Cross-plan coordination with `dashboard-freshness/2` (proposed, not in flight): Slice 5 touches `assets/work-dashboard/work-model.js`, `assets/work-dashboard/work-view.js`, and `assets/work-dashboard/timeline-view.js` in independent regions; if both plans are built, Build orders their merges.
- **End-to-end verification:** After all five slices merge, verify one registered repository holding a planned Upshot slice, an active unbound T3 thread, an opted-in Claude Code hook session, and a dirty linked worktree: confirm 3-tier deduplication suppresses lower-tier duplicates without hiding independent primary-root sessions, multi-turn sessions re-activate on turn 2, passive worktrees never increment `activeCount.verified`, raw filesystem paths and prompt text never appear in snapshots or staged HTML, the Command Center renders `Session` badges and the collapsible Linked Worktrees section, and the full validation suite in `docs/contributing.md#validate` (including `out_of_box.py --strict`, `test_package.py` Codex ZIP verification, and `baseline_lines.py check`) passes.

## Slices

### Slice 1: Ad-hoc session observation schema, multi-turn ordering, and snapshot deduplication

- **Status:** proposed

**Outcome** The observation store, staging overlay, loopback API merge, and snapshot builder support `kind: "session"` records with allowlisted source tokens, deterministic multi-turn ordering, 3-tier deduplication precedence, and strict incomplete-coverage preservation while keeping existing planned slice and review behavior unchanged.

The slice covers:

- Extending `sanitizeAttempt()` in `tools/dashboard/observations.mjs` (Decision 1):
  - Accept `kind: "session"` alongside existing `kind: "review"` (omitting `kind` for ordinary implementation slices).
  - Accept closed-allowlist `source: "t3" | "claude-hook"` when `kind === "session"`.
  - Accept optional opaque correlation digests `sessionKey` and `worktreeKey`, each strictly validated as a 64-character lowercase SHA-256 hex digest (`/^[a-f0-9]{64}$/`), never raw filesystem paths or raw host thread/session IDs.
  - Preserve `mergeAttempt()`'s sticky terminal-state rule per `attemptId` so multi-turn sessions advance a fresh `attemptId` per turn/run under a stable task `id`.
  - Add deterministic attempt tie-breaking in `readProject()` (`(a.firstObservedAt - b.firstObservedAt) || (a.observedAt - b.observedAt) || a.attemptId.localeCompare(b.attemptId)`) so rapid multi-turn events in the same millisecond settle cleanly on the latest turn.
  - Bound per-run disk growth when `publishObservation()` writes a run file containing only `kind: "session"` attempts: retain all active/non-terminal attempts plus the 200 most recent terminal session attempts, never pruning active attempts or non-session Upshot records.
  - Add optional `--worktree PATH` on `upshot dashboard publish FILE [--worktree PATH]` (or explicit `worktreeKey` in the JSON payload) that verifies `PATH` via local read-only Git plumbing belongs to `projectId` and computes `worktreeKey` only when `PATH` resolves to a linked worktree (`canonicalTop !== canonicalRegisteredRoot`), leaving primary-root publications without `worktreeKey`.
- Mirroring `kind: "session"`, `source`, `sessionKey`, and `worktreeKey` in `sanitizeOverlayAssignment()` (`tools/dashboard/stage.mjs`) and matching the deterministic attempt tie-breaking sort in `mergeProjectEvidence()` (`tools/dashboard/api.mjs`) so live `/api/snapshot` polls preserve session metadata and ordering across store and overlay merges.
- Updating `describeProject()` in `tools/dashboard/snapshot.mjs`:
  - Apply deterministic 3-tier deduplication precedence after `keyed(records, 'id')` selects the latest attempt per task ID: Tier 1 `upshot` (`kind !== "session"`) > Tier 2 `t3` (`kind === "session"` and `source === "t3"`) > Tier 3 `claude-hook` (`kind === "session"` and `source === "claude-hook"`) > Tier 4 any other `kind === "session"`.
  - Suppress a lower-tier `kind === "session"` record when a higher-tier record matches its non-empty `sessionKey` (any state), OR when a higher-tier **active and `activityEvidence === "current"`** record matches its non-empty linked-worktree `worktreeKey`. Never suppress Tier 1 `upshot` records, never suppress same-tier records by `worktreeKey`, and never populate `worktreeKey` for the primary repository root so multiple independent sessions in the main checkout remain visible.
  - Project surviving `kind === "session"` records with `kind: "session"`, `role: "Session"`, and allowlisted `source` (when present) while keeping `sessionKey` and `worktreeKey` internal (omitted from serialized snapshot tasks) and leaving non-session task objects structurally identical to existing snapshots.
  - Enforce truth/coverage separation: whenever a project's assignment records include any `kind === "session"` entry, `sources.assignments` cannot upgrade to `"available"` (degrading current evidence to `"partial"`) and `project.activeCount.coverage` remains `"incomplete"`.
- Documenting the `kind: "session"` schema, multi-turn `attemptId` contract, 3-tier deduplication precedence, and incomplete-coverage invariant in `docs/work-dashboard.md`, and updating `PRIVACY.md` (including its `Last changed` date) for the new allowlisted opaque digest and source fields.

**Verify** Unit tests in `tests/dashboard-integration.test.mjs`, `tests/dashboard-api.test.mjs`, and `tests/work-dashboard.test.mjs` verify:

- `kind: "session"` validation, rejection of non-allowlisted `source` or non-SHA-256 `sessionKey`/`worktreeKey`, multi-turn `attemptId` progression (including same-millisecond tie-breaking) while terminal states remain sticky per `attemptId`, and bounded retention of >200 terminal session turns.
- Round-trip preservation of `kind`, `source`, `sessionKey`, and `worktreeKey` through `stageDashboard()` `overlay-evidence.json` and `handleDashboardApiRequest()` `/api/snapshot`.
- 3-tier deduplication (`upshot` > `t3` > `claude-hook`) on exact `sessionKey` and active-current linked `worktreeKey`, non-suppression of same-tier or primary-root sessions, non-suppression of Tier 1 records, and `activeCount.coverage: "incomplete"` whenever any `kind: "session"` record is present.
- All checks in `docs/contributing.md#validate` pass.

### Slice 2: Unbound T3 thread discovery and publication

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** T3 chat refreshes and `upshot dashboard t3-publish FILE` discover active and recent unbound ad-hoc T3 threads across registered repositories without duplicating bound Upshot builds/reviews or leaking raw paths, prompts, messages, handles, or credentials.

**Changes for members** Refreshing the dashboard from T3 chat (or running an optional user-approved periodic refresh) surfaces ad-hoc T3 threads across registered repositories alongside planned builds and reviews, with sanitized display-safe thread titles and zero duplicate rows for bound Upshot runs.

The slice covers:

- Updating `tools/dashboard/t3-reconciliation.mjs` (Decision 1):
  - Preserve existing `reconcileT3Observations(registry, input, now)` default behavior (bound-only when `includeUnbound` is not enabled) so existing callers and `tests/t3-dashboard.test.mjs` remain backward-compatible and bound reconciliation continues excluding thread titles.
  - Harden `gitIdentity()` in `tools/dashboard/t3-reconciliation.mjs` with `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, and `GIT_TERMINAL_PROMPT=0` (matching `tools/dashboard/plan-source.mjs`).
  - Attach opaque `sessionKey` (`sha256('t3:' + childThreadId)`) and, when the verified checkout is a linked worktree (`canonicalCheckout !== canonicalRegisteredRoot`), opaque `worktreeKey` (`sha256(canonicalCheckout)`) onto bound reconciled Tier 1 records so snapshot deduplication suppresses lower-tier hook records in the same thread or worktree.
  - Add opt-in unbound T3 session discovery (`reconcileT3Observations(registry, input, now, { includeUnbound: true })` or `input.includeUnbound === true`) and an exported `publishT3Sessions(registry, input, now)` helper:
    - Map each fresh same-environment T3 read (`checkedAt` within 1 hour of `now` and `<= now`) to its unique registered project via canonical Git common directory, skipping unregistered, missing, UNC, and ambiguous checkouts.
    - Exclude bound `coordinatorThreadId` and `childThreadId` entries from `input.bindings`, any thread whose `sessionKey` matches an existing Tier 1 `upshot` observation in that project, and any `waiting` parent thread whose `pendingBackgroundTasks` subagent is already represented in the same project.
    - Emit each eligible thread's latest verified run (`latestRunId` matching one `recentRuns` entry with valid `runState()` and `requestedAt`) as a `kind: "session"`, `source: "t3"` record with stable `id` (`"t3-" + sha256('t3:' + threadId).slice(0, 16)`), per-run `attemptId` (`"t3-" + sha256('t3:' + threadId + ':' + run.runId).slice(0, 24)`), `firstObservedAt = requestedAt`, opaque `sessionKey`, linked-only `worktreeKey`, `harness: "T3"`, `modelId`, `actualModelId`, `startedAt`, and `endedAt`.
    - Sanitize unbound thread titles strictly: trim, collapse to single line, reject control characters, cap at 120 characters, and fall back to `"T3 session"` if empty or matching filesystem path patterns (`[A-Za-z]:\\`, UNC paths, `/Users/`, `/home/`), URL credentials, or secret-like tokens; never read or store messages, prompts, activity items, handles, worktree paths, or account identifiers.
    - In `publishT3Sessions(registry, input, now)`, publish each project's unbound T3 sessions atomically via `publishObservation()` under a deterministic per-project UUID `runId` derived from `sha256('upshot-t3-sessions-v1:' + project.id)`, leaving Upshot Build/Review run files untouched, and return sanitized project/session counts only. Subsequent refreshes settle finished runs to their terminal state; any thread deleted or omitted from later reads retains its prior `observedAt` and ages out to `activityEvidence: "stale"` after 1 hour.
- Adding `upshot dashboard t3-publish FILE` in `tools/dashboard/cli.mjs` invoking `publishT3Sessions(registry, readLocalJson(file), now)`.
- Updating `docs/work-dashboard.md` with the unbound T3 discovery workflow, `dashboard t3-publish FILE` usage, sanitized-title privacy boundary (distinct from bound reconciliation), and an optional user-approved `schedule_task` cadence note so live browser auto-refresh sees fresh ad-hoc T3 activity without the loopback server ever calling T3 tools.
- Updating `PRIVACY.md` (and its `Last changed` date) to distinguish bound T3 reconciliation (which omits thread titles) from opt-in unbound T3 session publishing (which keeps only sanitized, path-filtered display titles locally and excludes prompts, messages, handles, worktree paths, and account IDs).

**Verify** Unit tests in `tests/t3-dashboard.test.mjs` and `tests/dashboard-integration.test.mjs` verify:

- Default `reconcileT3Observations()` remains bound-only and passes all existing tests unchanged.
- Opt-in unbound discovery and `dashboard t3-publish FILE` emit active and terminal `kind: "session"`, `source: "t3"` records, advance `attemptId` across multi-turn `recentRuns`, exclude bound coordinator/child threads and waiting parents of represented subagents, skip unregistered/ambiguous/stale/cross-environment reads, sanitize or fall back unsafe titles, attach `worktreeKey` only for linked worktrees, and never leak raw paths, thread IDs, or prompts.
- End-to-end snapshot check confirms Tier 1 bound Upshot assignments suppress duplicate Tier 2 T3 records while independent ad-hoc T3 threads appear cleanly.
- All checks in `docs/contributing.md#validate` pass.

### Slice 3: Opt-in Claude Code lifecycle hook and toggle CLI

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** Claude Code users can opt in to live ad-hoc session visibility via a local CLI toggle backed by a fast-exit lifecycle hook under `scripts/` that publishes sanitized session activity for registered repositories while preserving OpenAI Codex ZIP exclusions, zero-network guarantees, and provider-neutral shared skills.

**Changes for members** Installing Upshot in Claude Code keeps ad-hoc hook tracking off by default with negligible overhead; running `upshot dashboard hooks enable` turns on live tracking for Claude Code sessions inside registered repositories (`UserPromptSubmit`, `Stop`, `SessionEnd`), and `upshot dashboard hooks disable` turns it back off immediately.

The slice covers:

- Adding `tools/dashboard/hooks-config.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under step `"plan tools"`) and wiring `upshot dashboard hooks status|enable|disable` in `tools/dashboard/cli.mjs` (Decision 1):
  - Store the opt-in choice in private local file `~/.upshot-dashboard/hooks.json` (`{ "version": 1, "claudeActivity": true | false }`, `0o600` inside `0o700` on POSIX, symlink and hardlink rejection via `registry.mjs`'s `privateDirectory` / `writePrivate`). Default when absent or malformed is disabled (`claudeActivity: false`).
- Adding `scripts/claude-activity-hook.cjs` (NEVER under a `hooks/` folder, preserving `tests/test_package.py`'s invariant) and registering it in `tests/out_of_box.py` under `HELPERS` with step `"hook"` (extending `helpers_part()`'s `"hook"` step so `scripts/claude-activity-hook.cjs` is executed and recorded by `NODE_V8_COVERAGE`):
  - **Fast-exit opt-in gate (<5ms, zero Git subprocesses, zero writes, zero dynamic imports):** Load only `node:fs`, `node:os`, `node:path` before checking `UPSHOT_CLAUDE_ACTIVITY_HOOK` (`"0"` force-disables; `"1"` opts in) and `~/.upshot-dashboard/hooks.json` (regular single-link private file check; fail closed on symlink, hardlink, unsafe POSIX mode, or parse error). When disabled, exit `0` immediately with empty stdout.
  - **Bounded, privacy-first stdin handling:** Read at most 64 KiB from stdin JSON; inspect only `hook_event_name`, `session_id`, `cwd`, and optional token-validated `model`. Never read or persist `prompt`, `transcript_path`, tool inputs/outputs, or unknown fields.
  - **Unregistered-repo fast-exit:** Resolve `cwd` via hardened read-only Git plumbing (`--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, stripped `GIT_*`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, `windowsHide: true`) against `~/.upshot-dashboard/projects/` without altering `registry.resolve()`'s existing return shape. Exit `0` with zero writes if `cwd` is non-Git, unregistered, or ambiguous.
  - **Per-session run files & multi-turn lifecycle:** Derive deterministic `id` (`"claude-" + hash16`), `sessionKey` (`sha256('claude-hook:' + sessionId)`), linked-only `worktreeKey` (`canonicalTop !== canonicalRegisteredRoot ? sha256(canonicalTop) : undefined`), and per-session `runId` UUID (`formatUuid(sha256('upshot-claude-hook-v1:' + project.id + ':' + sessionId))`) so concurrent Claude Code sessions never contend on one run file:
    - `UserPromptSubmit`: advance a zero-padded turn ordinal (`t000001`, `t000002`, ...) from that session's run file and publish `state: "started"`, `startedAt: now`, `kind: "session"`, `source: "claude-hook"`, `harness: "Claude Code"`, optional token-validated `modelId`, and safe synthesized title (`"Claude Code · <safe-branch>"` or `"Claude Code session"`, never prompt text or paths).
    - `Stop`: settle the session's current active turn to `state: "completed"`, `endedAt: now` (no-op if no active turn exists).
    - `SessionEnd`: settle any still-active turn to `state: "completed"` (idempotent if `Stop` already settled it) and prune stale `claude-hook`-only session run files in that project older than 7 days (never touching Upshot build/review or T3 run files). If a Claude Code process crashes without firing `Stop` or `SessionEnd`, its last active attempt naturally ages out to `activityEvidence: "stale"` after 1 hour under `snapshot.mjs`'s existing age limit.
  - **Fail-safe guarantee:** Catch all runtime/filesystem errors, emit nothing to stdout/stderr, and always exit `0` so hook execution never breaks a Claude Code session.
- Wiring `UserPromptSubmit`, `Stop`, and `SessionEnd` entries in `.claude-plugin/plugin.json` invoking `node "${CLAUDE_PLUGIN_ROOT}/scripts/claude-activity-hook.cjs"`, keeping `SessionStart` unchanged.
- Updating packaging, tests, CI, and documentation without violating `PROVIDER_TERMS` in neutral `skills/` or `references/` files or adding relative links to excluded files from Codex ZIP pages:
  - `docs/install.md`: exclude `':!scripts/claude-activity-hook.cjs'` and `':!tests/claude-activity-hook.test.cjs'` in the single `git archive` command and update prose from "three paths" / "One hook" to five paths and both Claude Code hooks (always-on `SessionStart` + opt-in activity hook).
  - `docs/contributing.md` and `.github/workflows/validate.yml`: update "three paths" to five paths and add `tests/claude-activity-hook.test.cjs` to validation commands.
  - `tests/test_package.py`: update `CODEX_ZIP_LEFT_OUT`, `test_claude_manifest_metadata`, and Codex ZIP negative test cases for `scripts/claude-activity-hook.cjs` and `tests/claude-activity-hook.test.cjs` (keeping `(PLUGIN_ROOT / "hooks").exists()` strictly `False`).
  - `docs/work-dashboard.md`, `references/providers/claude-code.md`, and `PRIVACY.md` (`Last changed` date, "What runs on your machine", "Files on your machine" for `~/.upshot-dashboard/hooks.json`, and "Your controls" for `dashboard hooks enable|disable|status`).

**Verify** Unit tests in `tests/claude-activity-hook.test.cjs`, `tests/dashboard-integration.test.mjs`, `tests/test_package.py`, and `tests/out_of_box.py` verify:

- Default-off fast exit performs zero writes and zero Git calls; symlink/unsafe `hooks.json` fails closed; unregistered/ambiguous repos exit `0` with zero writes; oversized/malformed stdin exits `0` safely.
- Enabled `UserPromptSubmit` → `Stop` → `UserPromptSubmit` → `SessionEnd` lifecycle advances turn `attemptId`s cleanly, re-activates on turn 2, never writes prompt text, transcript paths, or raw worktree paths, populates `worktreeKey` only for linked worktrees, isolates concurrent sessions in separate run files, and prunes >7-day-old `claude-hook`-only files without touching Upshot run files.
- `python tests/out_of_box.py` (including hook-step coverage and zero-network/allowed-program source checks), `python -m unittest discover -s tests -v` (including Codex ZIP exclusion and `PROVIDER_TERMS`), and all checks in `docs/contributing.md#validate` pass.

### Slice 4: Passive read-only Git worktree inventory

- **Status:** proposed

**Outcome** Dashboard snapshots include an offline, read-only, display-safe inventory of linked Git worktrees for each registered repository (`project.worktrees` and `project.sources.worktrees`) without leaking local paths or altering verified active assignment counts.

**Changes for members** Dashboard snapshots now report each registered repository's linked Git worktrees (directory label, branch or detached state, short commit hash, clean/dirty status, ahead/behind counts vs the local default ref, and locked/prunable flags) as passive local checkout context separate from verified active agents.

The slice covers:

- Exporting the hardened read-only Git helpers needed from `tools/dashboard/plan-source.mjs` (or a shared internal utility) so worktree inspection reuses the exact same safety profile: `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, stripped `GIT_*`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, disabled clean/process/smudge/required filters on `git status`, `-c diff.external=`, and `windowsHide: true`.
- Adding `tools/dashboard/worktrees.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under step `"plan tools"`) implementing `inspectProjectWorktrees(root)` (Decision 1):
  - Verify `root` is a canonical local non-UNC Git repository root; return `{ worktrees: [], sources: { worktrees: 'unavailable' } }` for non-Git, missing, or unreadable roots.
  - Run `git worktree list --porcelain -z` and parse NUL-delimited stanzas safely (supporting spaces and special characters in paths).
  - Exclude the primary registered checkout (`canonicalPath(worktreePath) === root`) and `bare` entries so only linked worktrees are inventoried.
  - Sort linked worktrees deterministically by sanitized directory basename then opaque `id`, and cap inspection at 32 linked worktrees (when exceeded, set `sources.worktreesTruncated = true` and `sources.worktreesTotal = totalCount` while keeping `sources.worktrees = 'available'`).
  - For each linked worktree (up to cap 32), emit strictly display-safe fields only:
    - `id`: 64-char lowercase hex SHA-256 of canonical worktree path (fallback: SHA-256 of normalized path when `prunable`/missing, matching `worktreeKey` semantics).
    - `label`: sanitized directory basename (trimmed, control-char-free, max 80 chars, fallback `"worktree"`).
    - `branch`: sanitized short branch name (`refs/heads/` stripped, max 120 chars) or `null` when detached.
    - `head`: abbreviated 8-char hex OID (from verified 40/64-char OID) or `null`.
    - `detached`, `locked`, `prunable`: booleans (never emit raw `locked` or `prunable` reason text, which may contain filesystem paths or private notes).
    - `dirty`: boolean or `null` (via bounded-timeout read-only `git status --porcelain --untracked-files=normal` with disabled filters; `null` for `prunable`, missing, non-local/UNC, or errored worktrees).
    - `ahead` and `behind`: non-negative safe integers or `null` (via offline `rev-list --left-right --count <defaultOid>...<worktreeHeadOid>` against the local default ref when both commit OIDs exist locally).
  - Never emit raw absolute paths, worktree paths, or `.git` paths anywhere in the output.
- Wiring `inspectProjectWorktrees(entry.path)` into `describeProject()` in `tools/dashboard/snapshot.mjs` to populate `project.worktrees` and `project.sources.worktrees` (`"available" | "unavailable"`, plus optional `worktreesTruncated` / `worktreesTotal` when capped). Never include passive worktrees in `project.activeCount.verified`, `snapshot.activeCount.verified`, reservations, or pool aggregation.
- Updating `docs/work-dashboard.md` and `PRIVACY.md` (`Last changed` date + local read-only Git worktree inventory, preserving the documented `"no other external CLI"` statement verified by `tests/work-dashboard.test.mjs`).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` and `tests/dashboard-integration.test.mjs` verify:

- Clean and dirty linked worktrees, detached `HEAD`, locked worktrees, prunable/missing worktrees, ahead/behind counts relative to the local default ref, primary root exclusion, 32-worktree cap with truncation metadata, and non-Git fallback (`sources.worktrees: "unavailable"`).
- Inherited `GIT_*` isolation and disabled clean/process/smudge/required filters during worktree `git status`.
- Zero raw filesystem path leakage anywhere in serialized snapshots or staged HTML, and zero impact on `project.activeCount.verified` and `snapshot.activeCount.verified`.
- All checks in `docs/contributing.md#validate` pass.

### Slice 5: Command Center UI for ad-hoc sessions and passive worktrees

- **Status:** proposed
- **Depends on:** Slice 1 and Slice 4

**Outcome** The Command Center clearly distinguishes ad-hoc `Session` tasks (with `T3` / `Claude Code` source badges and no broken slice jump buttons) across Timeline, Telemetry, and Inspector, and surfaces passive linked Git worktrees in Overview rows and a collapsible Project-view section visually separated from verified active counts.

**Changes for members** Ad-hoc sessions appear with a distinct violet `Session` tone and source badge (`T3` or `Claude Code`) in the telemetry bar, timeline, and task inspector; filtering by a plan explains when ad-hoc sessions are hidden; Overview rows show a subtle linked-worktree indicator; and Project view offers a collapsible Linked Worktrees drawer explicitly labeled as passive local checkouts not counted as active agents.

The slice covers:

- Updating `assets/work-dashboard/work-model.js` (Decision 1):
  - Add pure helpers `isSessionTask(task)` and `formatSessionSource(source)` (`"t3"` → `"T3"`, `"claude-hook"` → `"Claude Code"`, otherwise `null`).
  - Keep `describeWork()` counting active current `Session` tasks in `activeTasks` / `activeCount` while keeping `project.worktrees` strictly excluded from `activeTasks`, `active`, `byModel`, and `activeCount`.
  - Update `summarizeCoverage()` to include an informational `Worktrees` row when `sources.worktrees` is present (`N linked`, `None`, or `unavailable`) without downgrading coverage pill health.
- Updating `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Give active `Session` tasks a distinct `var(--violet)` tone in `taskToneColor()` (preserving `var(--mint)` for Implementation, `var(--sky)` for Review, `var(--amber)` for stale/unverified, `var(--rose)` for failed/cancelled, and `var(--dim)` for completed).
  - Render a `Session` badge and sanitized source label (`T3` / `Claude Code`) in the timeline row metadata and tooltip.
  - Never render a slice jump button (`tl-slice-jump`) on `kind === "session"` tasks.
  - When `planFilter !== "all"` hides unlinked tasks that include ad-hoc sessions, update the `tl-note` banner to call out the hidden ad-hoc session count and how to view them (`All plans`).
- Updating `assets/work-dashboard/work-view.js` and `assets/work-dashboard/work-view.css`:
  - **Telemetry active pills (`renderTelemetry()`):** style active `Session` pills with `var(--violet)` and a compact source/kind tag (`Session · T3` / `Session · Claude Code`).
  - **Task Inspector (`renderInspector()`):** when inspecting a `Session` task, show header `Session · <source>` (or `Session`), add a `Source` key-value row when `task.source` is present, show `"Ad-hoc session outside a planned slice."` when `task.rationale` is absent, and never render an `"Inspect linked slice →"` button.
  - **All-projects Overview (`renderOverview()`):** when `project.worktrees?.length > 0`, show a subtle muted worktree indicator chip (e.g., `2 linked worktrees · 1 dirty`, or `32+ linked worktrees` when `sources.worktreesTruncated`) with tooltip `"Local Git worktrees (not counted as active agents)"`, visually separated from `activeLabel(info.count)`.
  - **Project view (`renderWorkspace()`):** when `project.worktrees?.length > 0`, render a collapsible `<details class="wt-section">` section below the workspace view showing `Linked worktrees (N)` (or `32 of M` when truncated), dirty count pill, explicit passive caption (`"Local Git checkouts · passive inventory, not counted as active agents"`), and rows displaying only display-safe fields (`label`, `branch` / `Detached`, short `head`, `Dirty` / `Clean` / `Status unavailable`, `+ahead / -behind`, `Locked`, `Prunable`). Persist each project's expanded/collapsed drawer state across live `/api/snapshot` refreshes in a bounded in-memory map.
- Maintaining strict zero DOM HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`) and zero inline `style="..."` attributes across all `assets/work-dashboard/*.js` edits (using CSS classes and `style.setProperty('--...', ...)` only).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` and `tests/timeline-view.test.mjs` verify:

- `Session` badges, `var(--violet)` tone, and `T3` / `Claude Code` source labels in Telemetry pills, Timeline rows, and Task Inspector; no slice jump button on session tasks; and explicit hidden-sessions banner under a plan filter.
- Overview worktree chip (including dirty and truncated states) stays visually and numerically separate from `activeCount`, and Project-view collapsible Linked Worktrees section renders all display-safe states, preserves open state across `controller.update()`, omits when `worktrees` is empty, and never leaks raw paths.
- Existing zero-DOM-sink static guard tests and all checks in `docs/contributing.md#validate` pass.

## Considered and set aside

- **Querying T3 tools or Claude Code transcripts from the loopback dashboard server:** Rejected because the loopback server must never call external host CLIs (only local read-only Git), must make zero outbound network requests, and must never read conversation transcripts (`PRIVACY.md`, `tests/out_of_box.py`). Publishing sanitized observations from T3 chat refreshes and opt-in Claude Code hooks keeps the server strictly offline, host-agnostic, and fast.
- **Placing the Claude Code activity hook in a top-level `hooks/` folder:** Rejected because `tests/test_package.py` explicitly forbids `(PLUGIN_ROOT / "hooks").exists()` and OpenAI's Codex plugin directory rejects ZIPs containing a `hooks/` folder or any lifecycle hook. Placing the script under `scripts/` and excluding it in `docs/install.md`'s `git archive` command and `CODEX_ZIP_LEFT_OUT` matches the existing `scripts/claude-session-start.cjs` contract.
- **Enabling the Claude Code activity hook by default on install:** Rejected because `.claude-plugin/plugin.json` hooks execute on every `UserPromptSubmit`, `Stop`, and `SessionEnd` across all repositories. Default-off with a <5ms fast-exit gate ensures zero overhead and zero unexpected file writes for members who have not explicitly opted in.
- **Counting passive Git worktrees in `activeCount.verified`:** Rejected because a linked worktree is a checkout on disk, not verified evidence that an agent is currently running. Mixing worktrees into `activeCount.verified` would violate Upshot's truth/coverage separation.
- **Folding `dashboard-freshness/2` into this plan:** Rejected per Decision 3; keeping `dashboard-freshness/2` separate preserves clean slice scope and avoids blocking either build on the other.

## Risks

- **Windows polling latency from per-worktree `git status`:** Running `git status` sequentially across dozens of linked worktrees during 60-second live `/api/snapshot` polls can add latency on Windows. Slice 4 caps linked worktree inspection at 32 worktrees, disables `core.fsmonitor` and clean/smudge/process filters, avoids optional index locks, applies a bounded per-worktree timeout, and degrades a slow/unreadable worktree's `dirty` field to `null` rather than stalling the snapshot.
- **Unbounded observation file accumulation from long-lived ad-hoc sessions:** Frequent Claude Code sessions or multi-turn T3 threads could grow `~/.upshot-dashboard/observations/` indefinitely. Slice 1 caps retained terminal session turns per run file (200), and Slice 3 isolates each Claude Code session into its own deterministic run file and prunes `claude-hook`-only files older than 7 days without touching Upshot build/review or T3 run files.
- **Duplicate counting across Upshot, T3, and Claude Code hooks:** Running an Upshot slice inside T3 with Claude Code hooks enabled could emit up to three overlapping records. Slice 1's 3-tier deduplication precedence (`upshot` > `t3` > `claude-hook`) on exact opaque `sessionKey` and active-current linked-worktree `worktreeKey` (populated only for linked worktrees, never for the primary root) prevents double rows and double counts without suppressing independent main-checkout sessions.
- **Accidental leakage of prompts, titles, or local paths:** Hook payloads contain raw `prompt` text and `cwd`, T3 reads contain `worktreePath` and thread titles, and `git worktree list` outputs absolute paths. Slices 1–4 enforce strict field allowlists, SHA-256 hashing of session/worktree correlation keys, path-filtered/capped display titles for unbound T3 threads only, synthesized branch-only titles for Claude hooks, and unit tests asserting zero raw path, prompt, or handle leakage in persisted files, snapshots, and staged HTML.
- **Codex ZIP packaging or provider-neutral lint regressions:** Adding a Claude Code hook touches `.claude-plugin/plugin.json`, `docs/install.md`, `tests/test_package.py`, and `tests/out_of_box.py`. Slice 3 updates all four together, adds zero relative Markdown links to excluded files from ZIP-shipped pages, and keeps all Claude-specific documentation inside `docs/work-dashboard.md`, `docs/install.md`, `PRIVACY.md`, and `references/providers/claude-code.md` (outside `NEUTRAL_SCOPE`).
