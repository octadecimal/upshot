# Dashboard redesign

**Status:** complete
**Area:** Dashboard
**Follows:** [Work dashboard repair](work-dashboard-repair.md)

Confirmed on Dec 16, 2026 from Study 02 (Command Center design). Slices 1
through 6 are authorized with `on green` merge policy. No standalone mockup
HTML file was committed; confirmed layout and interaction choices are recorded
under Decisions below.

[Planning index](../plans.md)

**Goal** Give members a Command Center dashboard with multi-project overview,
plan-isolated List/Board/Graph/Timeline views, persistent normalized provider
capacity, routing and learning insights, and an authenticated loopback API for
personal local settings.

## Why

Inspecting `assets/work-dashboard/`, `tools/dashboard/`, and
`skills/upshot-plan/scripts/server.cjs` shows six gaps:

- **Lost and unlabeled capacity readings.** Ordinary refreshes lose provider
  capacity unless `--codex-capacity` or `--observations` is supplied every
  time. Unrecognized or prefixed pool references without live balances render
  as identical `Unknown subscription` cards, and merging overlapping pool
  definitions currently throws in `tools/routing/capacity.mjs` and blanks all
  capacity.
- **Sparse published routing evidence.** `sanitizeAttempt` in
  `tools/dashboard/observations.mjs` drops `subscription`, `rationale`, and
  `learning` summary fields on published runs.
- **Unscoped slice views at scale.** `assets/work-dashboard/slice-view.js`
  lists every merged slice across all plans by default, places the inspector
  below Board and Graph (pushing details off-screen on repositories with 100+
  merged slices), and misaligns list markers in the Dependents list.
- **Fixed 30-minute UTC timeline.** `assets/work-dashboard/work-model.js`
  hardcodes a 30-minute UTC window and mixes historical rows with active rows
  so empty historical rows bury active bars.
- **Hidden routing policy and learning progress.** Members cannot inspect their
  effective merged routing policy (`.upshot-routing.json` +
  `~/.upshot-routing/preferences.json` + active timed overrides + limits),
  curated profiles, or 95% Wilson confidence progress in
  `~/.upshot-learning/outcomes.sqlite`.
- **Reload-only refreshes and chat-only personal edits.** Seeing fresh plans or
  observations requires re-staging and reloading, and updating personal
  preferences, learning state, or manual capacity readings requires CLI or chat
  round-trips.

## Decisions

1. **Command Center layout (Study 02, Shell C).** Use a sticky top header
   (Upshot logo glyph, Project switcher including All projects overview, Plan
   isolation dropdown with merged/total counts, `✦ Insights` and `⚙ Settings`
   toggles, compact coverage/source status pill replacing the Source status
   card, and `Auto 60s ↻` live refresh control), a sticky Telemetry Strip
   (clickable active task pills on the left, compact segmented provider
   capacity gauges on the right), a segmented `List · Board · Graph · Timeline`
   switcher, and a docked sticky right-rail Inspector (user, Dec 16, 2026).
2. **Plan isolation and scale defaults.** Filter List, Board, Graph, and
   Timeline by the selected plan, show per-plan progress bars, default slice
   views to `Open only` with one-click `Include merged`, status chips, and
   quick search, give Board independently scrollable lanes with a collapsible
   `Merged` lane, and scope Graph to the selected (or active) plan with
   upstream/downstream dependency chain highlighting (user, Dec 16, 2026).
3. **Interactive Timeline tab.** Provide a dedicated `Timeline` tab with
   `30m · 2h · 6h · 24h · All` range controls, a `Local / UTC` toggle
   defaulting to local browser time, active tasks pinned at the top,
   collapsible completed/stale history below, and sticky routing inspection
   with one-click jump to the linked slice (user, Dec 16, 2026).
4. **Routing & Learning Insights.** Surface `~/.upshot-learning/outcomes.sqlite`
   (enabled/paused state, outcomes grouped by `(role, taskClass, difficulty, host)`,
   first-pass acceptance rates, 95% Wilson CI bars toward the 10-sample
   non-overlapping threshold, cancellations, and infrastructure failures), the
   effective merged routing policy stack, and curated model profiles from
   `tools/routing/profiles.mjs` (user, Dec 16, 2026).
5. **Authenticated loopback API for personal local files only (Option 1).**
   Expose loopback-only `GET /api/snapshot`, `POST /api/settings`,
   `POST /api/learning`, and `POST /api/capacity` on the dashboard server,
   hardened with session key + `HttpOnly` `SameSite=Strict` cookie, exact
   server-derived loopback `Host` and `Origin` checks, per-session CSRF header
   token, strict CSP, and atomic private writes. Mutations write only personal
   local files (`~/.upshot-routing/preferences.json`,
   `~/.upshot-learning/outcomes.sqlite`, `~/.upshot-dashboard/capacity/`,
   `~/.upshot-dashboard/ui-prefs.json`). Tracked repository files stay strictly
   read-only; no agent/CLI execution or outbound network calls run from the
   server (user, Dec 16, 2026).
6. **Persistent normalized capacity and enriched observations.** Persist
   sanitized provider capacity locally under `~/.upshot-dashboard/capacity/`
   across Codex, Claude, and Antigravity (via coordinator CLI persistence and
   Settings edits/clears), normalize known provider-prefix aliases without
   merging distinct accounts, derive human-readable provider/pool labels and
   icons even when balances are unknown, and retain display-safe `subscription`,
   `rationale`, and `learning` summaries in `tools/dashboard/observations.mjs`
   (user, Dec 16, 2026).
7. **Authorization and merge policy.** The user authorized this plan, an
   independent adversarial plan review, merging the plan PR on green once all
   checks pass, and all six slices with `on green` merge policy (user,
   Dec 16, 2026).
8. **Zero DOM HTML sinks and inline style attributes in dashboard assets.**
   Every `.js` file under `assets/work-dashboard/` must remain free of DOM HTML
   sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`,
   `eval(`, `new Function`) and inline style attributes
   (`setAttribute('style', ...)`, `<style`), using DOM builders and CSSOM
   `style.setProperty(...)` under the strict zero-`'unsafe-inline'` CSP (from
   #164).
9. **Frozen Shell C panel host contract and single-link staging.** Panel
   modules under `assets/work-dashboard/` follow the frozen Shell C panel host
   contract (`ready` + `mountPanel(container, state, host)` returning
   `{ update, destroy? }`), and `stage.mjs` stages only regular single-link
   `.js` and `.css` files (from #164).
10. **Interactive Timeline panel contract.** `timeline-view.js` and
    `timeline-view.css` export `ready = true`, `mountPanel(container, state, host)`,
    and pure timeline helpers for `30m · 2h · 6h · 24h · All` (30-day cap +
    untimed fallback), `Local / UTC` formatting, `0.5%` / `4px` minimum bar
    width, active-first partitioning with collapsible `<details>` history, plan
    filtering via `task.sliceRef`, and state preservation across `update()`
    (from #165).
11. **Standalone slice-view safety and fallback tokens.**
    `assets/work-dashboard/slice-view.js` remains zero-import, zero-`fetch`,
    free of `</script` literals, and callable as `mountSliceView(root, snapshot)`
    without extra arguments for standalone `upshot dashboard slices`;
    `assets/work-dashboard/slice-view.css` defines its own fallback color
    tokens under `:where(:root)` (from #166).
12. **Shell C slice-view host integration.**
    `mountSliceView(root, snapshot, options)` honors
    `{ planFilter, inspectorEl, openOnly, onSelect }`, exposes
    `{ update, select, setView, renderInspector }`, preserves search query,
    view mode, selection, focus, and lane/viewport scroll positions across
    `update()`, keeps Shell-controlled filters synchronized, and auto-reveals
    merged slices in standalone mode and on explicit `select(mergedRef, true)`
    (from #166).

## Boundaries

- Every new helper under `tools/` or `skills/*/scripts/` is registered in
  `HELPERS` in `tests/out_of_box.py` and loaded by a command in `helpers_part`
  so `unreached_problems` passes, imports only `node:` built-ins or relative
  modules, starts no external provider CLIs, and makes zero outbound requests.
- Every new browser-asset test file is wired into `.github/workflows/validate.yml`
  and `docs/contributing.md#validate` so CI executes it on Ubuntu and Windows.
- `PRIVACY.md` (with its "Last changed" date) is updated by Slices 1, 2, and 3
  (each changes a helper or server); `docs/work-dashboard.md` and
  `tests/scenarios.md` are updated by Slices 1, 2, and 6;
  `assets/work-dashboard/README.md` is updated by Slice 3. Slices 4 and 5 make
  no server, helper, or privacy-boundary changes and do not edit those
  documents.
- Standalone `upshot dashboard slices` (`tools/dashboard/slice-browser.mjs` and
  `slice-browser.html`) embeds `slice-view.js` and `slice-view.css` directly:
  `slice-view.js` must remain zero-import, zero-`fetch`, free of `</script`
  literals, and runnable via `mountSliceView(root, snapshot)` with no extra
  arguments, and `slice-view.css` must define its own fallback color tokens.
- Existing non-dashboard preview companion behavior and existing tests
  (`tests/preview-companion.test.cjs`, `tests/preview-server-edges.test.cjs`,
  `tests/dashboard-integration.test.mjs`, `tests/t3-dashboard.test.mjs`,
  `tests/work-dashboard.test.mjs`) remain intact.
- Private file permissions (`0o600` files, `0o700` dirs) are enforced on POSIX;
  Windows relies on the user-profile directory ACLs (matching `registry.mjs`).
- Shipped files never name a project that uses Upshot; use generic examples
  (`Atlas`, `Grove`, `Relay`) and synthetic aliases (`demo`, `acct-a`). Do not
  bump package versions or publish a release in this plan.

## Slices

Slice 1 has no prerequisites. Slice 2 depends on Slice 1's capacity store, UI
prefs helper, and snapshot insights builder. Slice 3 depends on Slices 1 and 2
and establishes the Command Center host contract, dynamic asset staging, and
CI test entries for all panels so Slices 4, 5, and 6 own strictly disjoint
files and can run in parallel once Slice 3 merges.

### Slice 1: Capacity store, pool normalization, and enriched snapshots

- **Status:** merged in #162
- **Merge:** on green

Added `tools/dashboard/capacity-store.mjs` and `tools/dashboard/ui-prefs.mjs`,
extended `sanitizeAttempt` with display-safe routing context, added opt-in
`buildDashboardInsights` with lazy `learning.mjs` loading, and extended the
dashboard CLI with `capacity save|list|clear`, `--synthetic`, and `--insights`.

Rules:

- Persist sanitized provider capacity only through `tools/dashboard/capacity-store.mjs`
  (`~/.upshot-dashboard/capacity/`, `0o700` dir, `0o600` atomic writes, symlink
  and hardlink rejection, deterministic `provider` + SHA-256(`scope`) filenames,
  7-day auto-pruning on save/clear, 1h–7d stale retention).
- Use the canonical `scope` token (`/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/`) and
  `mergeCapacityEvidence(...sources)` so duplicate pool IDs merge safely and
  overlays replace persisted readings for matching `(provider, scope)` without
  conflating distinct accounts.
- Normalize only known provider-prefix aliases (`claude:<sub>` /
  `claude-code:<sub>` -> `claude-subscription:<sub>`,
  `codex:<sub>:<limitId>` -> `codex-chatgpt:<sub>:<limitId>`) while preserving
  all segments, opaque account/subscription identifiers, and legacy fixture IDs.
- Keep `buildDashboardSnapshot` pure and `$HOME`-free, keep `../routing/learning.mjs`
  lazily imported inside `buildDashboardInsights` so `plans` commands never load
  `node:sqlite`, and never include personal `insights` in default CLI stdout or
  staged HTML unless `--insights` is explicitly passed.
- Keep `--codex-capacity FILE` non-mutating on `snapshot`, keep `--observations FILE`
  as the live refresh override, and use `--synthetic` to isolate demo snapshots
  from persisted local capacity.

### Slice 2: Authenticated loopback API for live snapshots and personal settings

- **Status:** merged in #163
- **Merge:** on green
- **Depends on:** Slice 1

Added `tools/dashboard/api.mjs`, hardened `skills/upshot-plan/scripts/server.cjs`
with per-request dashboard flag checks, CSRF/Host/Origin/Sec-Fetch-Site/CSP
defense-in-depth, and a 64 KiB streaming body cap, updated `stage.mjs` and
`cli.mjs` for `state/dashboard-api` and `< 1h` sanitized
`state/overlay-evidence.json`, and externalized `work.html`'s inline script and
style into `work-boot.js` and `work-view.css`.

Rules:

- `GET /api/snapshot` (optional `?project=<registered-id>`) returns the live
  snapshot with `insights`, clean `uiPrefs`, and `uiPrefsRevision` (plus
  `X-Upshot-CSRF`), preserving non-expired (`< 1h`) `state/overlay-evidence.json`
  while letting newer store observations win per attempt; background polls with
  `X-Upshot-Poll: 1` do not reset the idle timer.
- `POST /api/settings` (`routing` `validate`/`save`/`clear` and `ui-prefs`),
  `POST /api/learning` (`set-enabled`, `forget-project`, `reset` with
  `confirm: true`), and `POST /api/capacity` (`save` with `provider` + `reading`,
  `clear`) validate server-side, enforce `expectedRevision` `409` conflicts,
  reject symlinks/hardlinks, serialize in-process writes per target file, write
  atomically (`0o600` in `0o700` on POSIX, bounded Windows `EPERM` retry, `503`
  on read-only storage), and mutate only personal local files.
- `server.cjs` checks `state/dashboard-read-only` and `state/dashboard-api` as
  single-link regular files on every `GET /` and `/api/*` request, enforces
  loopback hosts, strict zero-`'unsafe-inline'` CSP on API-enabled `GET /`,
  per-response nonce CSP on `bootstrapPage`, cookie-only auth (rejecting `?key=`
  on `/api/*`), exact server-derived `Host`/`Origin` (including `[::1]`),
  `Sec-Fetch-Site`, `X-Upshot-CSRF`, `application/json` (`415`), and a 64 KiB
  body cap (`413`), returning sanitized JSON errors on every `/api/*` failure.
- `stage.mjs` writes `state/dashboard-api = '1'` and sanitized
  `state/overlay-evidence.json` (`0o600`) for live stagings, removes both when
  `--synthetic` is set (immediately disabling `/api/*` and `<meta name="upshot-csrf">`
  on a running server), and stages externalized `work-boot.js`.
- `tools/dashboard/api.mjs` imports no `node:http`, makes zero outbound network
  calls, starts no external CLIs, and lazily imports `../routing/learning.mjs`.

### Slice 3: Command Center shell, telemetry strip, overview, and auto-refresh

- **Status:** merged in #164
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2

Rebuilt the work dashboard into the Study 02 Command Center shell (`work-view.js`,
`work-view.css`, `work.html`, `work-icons.js`, `work-model.js`) with a sticky
topbar, sticky telemetry strip, All-projects overview, docked sticky right-rail
inspector, visibility-aware live polling, initial `timeline-view.js` and
ready-gated `insights-view.js`/`settings-view.js` stubs, dynamic regular-file
asset staging in `tools/dashboard/stage.mjs`, and contract tests wired into
`tests/out_of_box.py` and `docs/contributing.md`.

Rules:

- Panel modules (`timeline-view.js`, `insights-view.js`, `settings-view.js`)
  export `ready` (boolean; Shell C shows `✦ Insights` and `⚙ Settings` only
  when `ready === true`) and `mountPanel(container, state, host)` returning
  `{ update(nextState), destroy?() }`, where `state` has exact keys
  `{ snapshot, projectId, project, planFilter, uiPrefs, selectedSliceRef, selectedTaskId, apiAvailable }`
  and `host` exposes
  `{ api: { available, post, refresh, getCsrf }, shell: { selectSlice, selectTask, setInspector, applyUiPrefs, setPlanFilter } }`.
- Shell C mounts `mountSliceView(root, project.slices, options)` inside
  `.shell-slice-host` (hiding the embedded `.header` for both legacy and
  Slice 4), passing exact `options = { planFilter, inspectorEl, openOnly, onSelect }`.
  Slice 4 handles implement `update(nextSlices, nextOptions)`,
  `select(ref, jump?)`, `setView(mode)` (`'list' | 'board' | 'graph'`), and
  optional `renderInspector()`; `update()` and `select()` populate
  `options.inspectorEl` whenever provided (Shell C clears `inspectorEl` on
  Task/custom -> Slice return and falls back to its own slice inspector if
  `inspectorEl` remains empty).
- Every `.js` file under `assets/work-dashboard/` must remain free of
  `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`,
  `new Function`, `setAttribute('style'`, `setAttribute("style"`, inline style
  attribute-map entries (`'style':` / `style: '...'`), and `<style`, using
  `createElement` / `createElementNS` and CSSOM `style.setProperty(...)` under
  strict zero-`'unsafe-inline'` CSP (enforced statically in
  `tests/work-dashboard.test.mjs`).
- `tools/dashboard/stage.mjs` dynamically stages only regular single-link `.js`
  and `.css` files in `assets/work-dashboard/` (skipping extra symlinks,
  hardlinks, subdirectories, and other files, and failing fast if any required
  core asset `work-boot.js`, `work-view.js`, `work-model.js`, `work-view.css`,
  or `work.html` is missing or unsafe), and `tests/out_of_box.py` runs
  `tests/work-dashboard.test.mjs`, `tests/slice-view.test.mjs`,
  `tests/timeline-view.test.mjs`, and `tests/insights-settings.test.mjs` on
  both Ubuntu and Windows CI.

### Slice 4: Plan-isolated List, Board, and Graph with docked inspector

- **Status:** merged in #166
- **Merge:** on green
- **Depends on:** Slice 3

Upgraded `assets/work-dashboard/slice-view.js` and `assets/work-dashboard/slice-view.css`
to match Study 02's List, Board, Graph, and docked sticky inspector design with
plan isolation, per-plan progress bars, `Open only` scale defaults, quick search,
independently scrollable Board lanes with a collapsible `Merged` banner/lane,
plan-scoped Graph dependency chain highlighting with cross-plan badges, and
fixed Dependents / Depends-on `.facts` list layout, backed by zero-DOM model and
mock-DOM integration tests in `tests/slice-view.test.mjs`.

Rules:

- `assets/work-dashboard/slice-view.js` must remain zero-import, zero-`fetch`,
  free of `</script` literals, and callable as `mountSliceView(root, snapshot)`
  without extra arguments for standalone `upshot dashboard slices`;
  `assets/work-dashboard/slice-view.css` declares standalone Study 02 fallback
  color tokens inside `:where(:root)` so Shell C's tokens take precedence.
- `mountSliceView(root, snapshot, options)` honors
  `{ planFilter, inspectorEl, openOnly, onSelect }` and returns
  `{ update, select, setView, renderInspector }`, keeping externally controlled
  `planFilter` and `openOnly` strictly in sync with Shell C (showing an inline
  hidden-by-filter note on inspector dependency clicks rather than desyncing
  Shell C's toolbar), preserving search query, local Board merged toggle, view
  mode, selection, lane/viewport scroll, and keyboard focus across in-place
  `update()` and Shell C DOM re-attach, and auto-revealing merged slices in
  standalone mode or on explicit `select(ref, true)`.
- Pure model helpers (`normalizeSliceSnapshot`, `describeSliceTag`,
  `computePlanProgress`, `matchesSliceQuery`, `filterSlices`, `groupBoardLanes`,
  `buildScopedGraph`, `computeDependencyChain`) stay exported from
  `slice-view.js` so plan scoping, Board grouping, and transitive Graph chain
  highlighting remain directly testable in Node without a DOM.

### Slice 5: Interactive Timeline view

- **Status:** merged in #165
- **Merge:** on green
- **Depends on:** Slice 3

Upgraded `assets/work-dashboard/timeline-view.js` and
`assets/work-dashboard/timeline-view.css` into an interactive Study 02 Timeline
tab with `30m · 2h · 6h · 24h · All` range controls, a `Local / UTC` toggle
defaulting to `uiPrefs.timeZoneMode`, active-first ordering with collapsible
`<details>` history, and routing/slice inspection wired to Shell C.

Rules:

- Export `ready = true`, `mountPanel(container, state, host)` returning
  `{ update, destroy }`, and pure timeline helpers (`computeTimelineRange`,
  `computeBarGeometry`, `partitionTimelineTasks`, `filterTasksByPlan`,
  `formatAxisTicks`) for zero-DOM Node testing.
- Cap `All` to 30 days (`[earliestValidStart, observedAt]`) with an explicit
  note when older tasks exist, fall back to a 30-minute axis with an untimed
  notice when no task has valid timestamps, enforce `0.5%` / `4px` minimum
  visible bar width, and preserve `unverified` (no ongoing bar) and `stale`
  (terminates at `assignmentObservedAt`) rules.
- Pin active current tasks first by most recent start/observation, group
  completed/cancelled/failed/stale/unverified tasks in collapsible `<details>`,
  filter by `task.sliceRef` plan prefix with an unlinked-task notice, and
  preserve range, `Local / UTC` toggle, collapse state, selection, and scroll
  across `update(nextState)`.

### Slice 6: Routing & Learning Insights and validated Settings editor

- **Status:** merged in #167
- **Merge:** on green
- **Depends on:** Slice 3

Implemented `assets/work-dashboard/insights-view.js`,
`assets/work-dashboard/settings-view.js`, and
`assets/work-dashboard/panels-view.css` (exporting `ready = true` on both
panels to unlock Shell C's `✦ Insights` and `⚙ Settings` buttons), added unit,
DOM, and loopback end-to-end tests in `tests/insights-settings.test.mjs`, and
updated `docs/work-dashboard.md` and `tests/scenarios.md` (`WD11`).

Rules:

- `insights-view.js` labels local learning as recorded history grouped by
  `(role, taskClass, difficulty, host)` distinct from live route eligibility,
  renders 95% Wilson CI bars via CSSOM (`--l`, `--w`, `--c`, `--p`) across all
  states (`Preferred`, `Outranked`, `Overlapping`, `Need 10 samples`,
  `Single model`, `Cancellations / failures only` for `interval === null`,
  `Paused`), surfaces `learningError` / `projectError` / `personalError`
  banners, labels tracked `.upshot-routing.json` read-only, labels multi-project
  All-projects overview policy explicitly as personal-only, ticks timed-override
  expiry countdowns live (cleaning up timers in `destroy()`), and groups curated
  profiles by host and role key.
- `settings-view.js` patches `personalRaw` so unmanaged top-level keys (such as
  `fallback`) survive edits intact, provides a 3-state `limits.allowMetered`
  control (`Unset` / `Allow` / `Block`), treats `POST /api/settings` as the
  single server-side schema validator, preserves unsaved form inputs and active
  control focus/selection/scroll across `409` conflict (reload/reapply), `503`
  read-only storage, and background polls, populates `forget-project` strictly
  from `insights.learning.projectIds` (never dashboard registry hashes), gates
  `reset` behind an inline two-step confirmation, stores manual capacity
  readings under deterministic per-pool scopes with canonical provider windows
  without pre-submitting untouched stale/past windows, refuses blank-scope
  clears and isolates per-pool clears, applies UI preferences immediately via
  `host.shell.applyUiPrefs` + `host.api.refresh()`, and disables all write
  controls with a read-only banner when `!host.api.available`.

## Considered and set aside

- **Separate dashboard HTTP server instead of extending `server.cjs`.**
  `tests/out_of_box.py` restricts `node:http` strictly to the two audited
  preview scripts (`server.cjs` with `http_requests=0` and `start-server.cjs`
  with `http_requests=1`). Reusing `server.cjs` with `tools/dashboard/api.mjs`
  keeps network surfaces minimal and preserves the existing lifecycle, token,
  and loopback hardening.
- **Spawning provider CLIs or calling remote APIs from the dashboard server.**
  Violates `PRIVACY.md` and `tests/out_of_box.py`. Refresh coordinators own
  provider telemetry reads and persist sanitized readings locally via
  `upshot dashboard capacity save`.
- **Editing tracked repository files (`.upshot-routing.json`, `docs/plans/*.md`)
  from the browser.** Tracked files belong to Git pull requests; restricting
  browser writes strictly to personal local files under `~/.upshot-*` keeps the
  trust boundary small and reversible.
- **WebSockets or SSE for dashboard live updates.** Dashboard sessions keep
  WebSocket upgrades disabled; gentle visibility-aware 60-second polling with
  in-place patching avoids persistent sockets and reload flashes.
- **Bundling a frontend framework or build step.** Upshot ships zero runtime
  dependencies and runs directly from source via `npx`.

## Risks

- **Cross-plan coordination with `host-aware-routing` Slices 3 and 5.**
  `host-aware-routing/3` adds `fallback` to `version: 1` preferences and
  `host-aware-routing/5` adds optional `host` to `learning.mjs` outcomes.
  Mitigated by keeping the server as the single validator, patching
  `personalRaw` in Settings to preserve unmanaged keys, and grouping learning
  insights by `(role, taskClass, difficulty, host)` in Slice 1 without editing
  `learning.mjs`'s outcome schema.
- **Same-site localhost cookies across ports.** `SameSite=Strict` cookies are
  shared across loopback ports; mitigated in Slice 2 by exact server-derived
  `Host` and `Origin` checks, `Sec-Fetch-Site: same-origin`, in-memory
  `X-Upshot-CSRF` header, strict zero-`'unsafe-inline'` CSP, and the static
  DOM-sink ban in Slice 3, verified by automated security tests on every PR.
- **Symlinked `.upshot-routing.json` policy divergence.** `snapshot.mjs`
  rejects symlinked `.upshot-routing.json` files (matching `safePlanSource`)
  while `tools/routing/preferences.mjs` reads them directly; mitigated by
  displaying an explicit `projectError` warning in Insights so the member sees
  the refusal clearly.
- **Unbounded observation store growth during 60s polling.** Multi-run ledgers in
  `~/.upshot-dashboard/observations/` accumulate until deleted; `docs/work-dashboard.md`
  documents cleanup and Slice 1 retains stale-run isolation without breaking
  existing observation contracts.
