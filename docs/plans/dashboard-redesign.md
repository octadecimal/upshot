# Dashboard redesign

**Status:** active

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

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2

Picked for a build by the user on Dec 16, 2026.

**Outcome** Replace the stacked dashboard with the Command Center shell (sticky
header, telemetry strip, All-projects overview, docked right-rail inspector,
provider icons, friendly model names, and visibility-aware live polling), with
zero regressions on `main` and stable host contracts so Slices 4, 5, and 6 can
run in parallel (Decisions 1 and 6).

**Changes for members** The dashboard opens in the Command Center layout with
project and plan switchers, live segmented provider capacity meters, a compact
coverage/source pill replacing the Source status card, and automatic 60-second
in-place refreshes.

The slice covers:

- Add `assets/work-dashboard/work-icons.js` (DOM `createElementNS` inline SVG
  builders for the Upshot glyph matching `assets/icon-glyph-dark.svg` and
  Codex, Claude, Antigravity, and fallback provider icons), preserving Slice 2's
  external `work-boot.js` bootstrap and strict zero-`'unsafe-inline'` CSP.
- Update `assets/work-dashboard/work-model.js`:
  - Preserve existing exports (`capacityReading`, `describeWork`, `taskEvidence`,
    `timelineMinutes`, `timelineSpan`) for `tests/work-dashboard.test.mjs`.
  - Add pure exported helpers (testable with zero DOM dependencies): friendly
    model display-name formatter (primary display name + raw slug metadata),
    provider inference, plan progress aggregation, capacity gauge threshold /
    reserve / unknown / reset-countdown descriptors, coverage pill summary,
    snapshot diff/patch state helper, and an injectable-`fetch` API client
    (`createApiClient({ fetch, readCsrf })` attaching `X-Upshot-Poll: 1` on
    background polls and `X-Upshot-CSRF` on `POST`).
- Rebuild `assets/work-dashboard/work-view.js`, `work-view.css`, and `work.html`:
  - Sticky top header: Upshot glyph, `Project` switcher (`All projects (Overview)`
    + registered projects), `Plan` isolation dropdown (`All plans` + each plan
    with `merged/total` counts), `✦ Insights` and `⚙ Settings` toggles (shown
    only when their mounted panel modules export `ready === true`, so `main`
    never ships dead buttons before Slice 6 merges), compact coverage/source
    status pill with detail popover, and live auto-refresh control
    (`Auto 60s ↻` / manual refresh / `Live refresh paused (server stopped)`
    recovery state / disabled cleanly in `--synthetic` mode).
  - Sticky Telemetry Strip: clickable active task pills on left (provider icon,
    concise title, live status; opens task routing in right-rail inspector with
    one-click jump to linked slice) and compact segmented provider capacity
    gauges on right (Codex, Claude, Antigravity — provider icons, reserve
    markers, color-coded thresholds, diagonal hatch for unknown, stale badge,
    reset countdown tooltips).
  - All-projects Overview surface (pending decisions, `All / Active / Waiting`
    project cards, plan progress bars, model allocation).
  - Project workspace with `List · Board · Graph · Timeline` switcher and
    docked sticky right-rail Inspector. Calls `sliceHandle.update(...)` if
    available (Slice 4) or preserves `sliceRef` via `select()` on change-only
    re-mount until Slice 4 lands.
  - Visibility-aware polling (`Off / 30s / 60s / 5m`, default `60s`): pauses
    when `document.visibilityState === 'hidden'`, refreshes on return if
    overdue, patches state in place preserving project, tab, plan filter,
    selection, and scroll.
- Define and freeze the **Shell C panel host contract** so Slices 4, 5, and 6
  never need to edit `work-view.js`, `work-model.js`, or `stage.mjs`:
  - Panel mount signature: `mountPanel(container, state, host)` returning
    `{ update(nextState), destroy?() }`, where
    `state = { snapshot, projectId, project, planFilter, uiPrefs, selectedSliceRef, selectedTaskId, apiAvailable }`
    and `host` exposes
    `{ api: { available, post, refresh, getCsrf }, shell: { selectSlice(ref), selectTask(task), setInspector(node), applyUiPrefs(prefs), setPlanFilter(plan) } }`.
  - Slice view contract: Shell C mounts `mountSliceView(root, project.slices, options)`
    and patches via `update(nextSlices, nextOptions)` with exact
    `options = { planFilter, inspectorEl, openOnly, onSelect }` (propagating
    `planFilter` and `uiPrefs.defaultOpenOnly` updates whenever header controls
    or `applyUiPrefs` change).
  - `assets/work-dashboard/timeline-view.js` + `timeline-view.css`: wraps the
    existing working task timeline inside the `Timeline` tab (zero regression
    on `main` until Slice 5 upgrades it).
  - `assets/work-dashboard/insights-view.js`, `settings-view.js`, and
    `panels-view.css`: minimal stubs exporting `ready = false` until Slice 6
    replaces them and sets `ready = true`.
  - Update `tools/dashboard/stage.mjs` to stage all regular single-link `.js`
    and `.css` files in `assets/work-dashboard/` dynamically instead of a
    hardcoded filename list, and update `PRIVACY.md` (and its "Last changed"
    date) for the `stage.mjs` helper change.
- Update `assets/work-dashboard/README.md`, and add initial contract tests plus
  CI entries for `tests/slice-view.test.mjs`, `tests/timeline-view.test.mjs`,
  and `tests/insights-settings.test.mjs` in `.github/workflows/validate.yml` and
  `docs/contributing.md#validate` so Slices 4, 5, and 6 never collide on CI or
  staging files.
- Add a static security test in `tests/work-dashboard.test.mjs` failing if any
  `.js` file under `assets/work-dashboard/` contains `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`,
  `setAttribute('style'`, `setAttribute("style"`, or `<style` (preventing
  both DOM XSS sinks and silent `style-src 'self'` CSP violations).

**Verify** `tests/work-dashboard.test.mjs` covers friendly model names,
provider inference, gauge reserve/threshold/unknown/countdown logic, coverage
pill formatting, injectable-`fetch` polling + CSRF client + dead-server state,
Shell C contract checks verifying exact `state` and `mountSliceView` / `update`
fields, static DOM-sink and inline-style ban, and module load without a DOM;
`dashboard-integration.test.mjs` verifies dynamic staging copies `work-boot.js`,
`work-icons.js`, `timeline-view.js`, `insights-view.js`, and `settings-view.js`
while skipping symlinks, hardlinks, and non-`.js`/`.css` files; and
`python tests/out_of_box.py` passes.

### Slice 4: Plan-isolated List, Board, and Graph with docked inspector

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 3

Picked for a build by the user on Dec 16, 2026.

**Outcome** Upgrade `slice-view.js` and `slice-view.css` with Plan isolation,
`Open only` scale defaults and quick search, independently scrollable Board
lanes with a collapsible `Merged` lane, plan-scoped Graph dependency chain
highlighting, and a docked sticky inspector with fixed Dependents list layout
(Decision 2).

**Changes for members** Projects with 100+ merged slices open fast and scannable
in `Open only` mode, List/Board/Graph honor the Plan filter with per-plan
progress bars, Board and Graph keep the slice inspector docked on screen, and
selecting a Graph node highlights its full upstream and downstream chain.

The slice covers:

- Own `assets/work-dashboard/slice-view.js`, `assets/work-dashboard/slice-view.css`,
  and `tests/slice-view.test.mjs` exclusively (never editing `work-view.js`,
  `work-model.js`, `stage.mjs`, `PRIVACY.md`, `docs/work-dashboard.md`, or
  `tests/scenarios.md`). Keep `slice-view.js` zero-import, zero-`fetch`, and
  free of `</script` literals; keep `slice-view.css` self-contained with
  fallback CSS variables for standalone `slice-browser.html`.
- Export pure model helpers from `slice-view.js` (plan filtering, `Open only` /
  search filtering, board lane grouping, plan-scoped graph layout + transitive
  upstream/downstream chain sets) so `tests/slice-view.test.mjs` tests all
  logic directly in Node without a DOM.
- **Plan isolation & progress bars:** Honor Shell C's `planFilter` (and provide
  a standalone plan selector when mounted without Shell C); render per-plan
  progress bars (`merged/total` + `in progress` count).
- **Scale defaults:** Default to `Open only` (excluding `merged`) with one-click
  `Include merged`, plan-scoped status chips, and quick search across ref,
  title, and summary. Auto-reveal merged slices when `select(ref)` targets a
  merged slice (e.g., jumping from a historical task in Timeline).
- **Board:** Independently scrollable lanes capped to viewport height; render
  `Merged` as a collapsible summary/lane (collapsed by default in `Open only`);
  group `Not kept` and `Superseded` cleanly without empty columns.
- **Graph:** Scope nodes and edges to the selected plan (or active plans under
  `All plans`, showing cross-plan badges for external dependencies); highlight
  the full transitive upstream and downstream chains on selection while dimming
  unrelated items; contain horizontal/vertical overflow beside the docked
  sticky inspector.
- **Docked sticky inspector & layout fix:** Keep the slice inspector docked in
  the sticky right rail (or external `options.inspectorEl` supplied by Shell C)
  across List, Board, and Graph (stacking cleanly on narrow screens), and fix
  the misaligned list markers in Dependents / Depends-on `.facts` lists.
- Implement `update(nextSnapshot, nextOptions)` on the returned handle to patch
  slices in place without resetting search, `Include merged`, mode, selection,
  or lane scroll positions.

**Verify** `tests/slice-view.test.mjs` verifies plan isolation, `Open only`
default + `Include merged`, quick search, merged auto-reveal on `select()`,
collapsible `Merged` lane data, plan-scoped graph filtering and transitive
chain highlighting, in-place `update()` state preservation, and no `</script`
in `renderSliceBrowser()` output; `tests/work-dashboard.test.mjs` (including
static DOM-sink ban) and `python tests/out_of_box.py` pass.

### Slice 5: Interactive Timeline view

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 3

Picked for a build by the user on Dec 16, 2026.

**Outcome** Upgrade `timeline-view.js` and `timeline-view.css` into a dedicated
interactive Timeline tab with `30m · 2h · 6h · 24h · All` range selection,
`Local / UTC` toggle defaulting to local time, active-first ordering with
collapsible completed/stale history, and sticky routing inspection with
one-click jump to linked slices (Decision 3).

**Changes for members** The Timeline tab pins active work at the top across
selectable time windows in local time (or UTC), collapses completed and stale
history below, respects the Plan filter, and inspects routing evidence with a
one-click jump to the linked slice.

The slice covers:

- Own `assets/work-dashboard/timeline-view.js`,
  `assets/work-dashboard/timeline-view.css`, and `tests/timeline-view.test.mjs`
  exclusively (never editing `work-view.js`, `work-model.js`, `stage.mjs`,
  `PRIVACY.md`, `docs/work-dashboard.md`, or `tests/scenarios.md`).
- Export pure timeline model helpers for zero-DOM Node testing:
  - Range calculation for `30m`, `2h`, `6h`, `24h`, and `All` (`All` spans
    `[earliestValidStart, observedAt]` capped at 30 days with an explicit note
    if older tasks exist, and falls back cleanly to a 30-minute axis with an
    untimed-tasks notice when no task has valid timestamps).
  - Bar geometry clipping with a minimum visible bar width (`0.5%` / `4px`),
    preserving existing rules (no ongoing bar for `unverified` tasks; `stale`
    tasks terminate at `assignmentObservedAt`).
  - Active-first partitioning: active current tasks pinned at top sorted by
    most recent start/observation; completed/cancelled/failed/stale/unverified
    tasks grouped below in a collapsible `<details>` section with count.
  - Plan filtering via `task.sliceRef` plan prefix, with an explicit caption
    when unlinked tasks are hidden by a plan filter.
- `Local / UTC` toggle defaulting to browser local time (or `uiPrefs.timeZoneMode`),
  formatting axis ticks, hover tooltips, and timestamps with `tabular-nums`.
- Render provider icons, friendly model display names, and clickable bars that
  drive Shell C's sticky right-rail Routing inspector via `host.shell.selectTask`
  and jump to linked slices via `host.shell.selectSlice(task.sliceRef)`.
- Preserve chosen range, timezone toggle, history collapse state, selected
  task, and scroll across `update(nextState)` auto-refreshes.

**Verify** `tests/timeline-view.test.mjs` verifies all five ranges (`30m`
through `All`, including 30-day cap and zero-timestamp fallback), minimum bar
width, `stale`/`unverified` clipping, active vs history partitioning, plan
filtering with unlinked-task count, `Local / UTC` formatting, and state
preservation across `update()`; `tests/work-dashboard.test.mjs` (including
static DOM-sink ban) passes.

### Slice 6: Routing & Learning Insights and validated Settings editor

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 3

Picked for a build by the user on Dec 16, 2026.

**Outcome** Implement `✦ Insights` (95% Wilson CI learning bars, effective
merged routing policy stack, curated profiles table) and `⚙ Settings`
(server-validated personal preferences patching, learning controls, manual
capacity readings, and UI preferences) wired to Slice 2's authenticated
loopback API (Decisions 4, 5, and 6).

**Changes for members** Clicking `✦ Insights` reveals local learning progress,
merged routing policies, and curated model profiles; clicking `⚙ Settings`
safely edits personal routing preferences, toggles or forgets learning data,
enters or clears manual capacity readings, and updates auto-refresh and
timezone defaults.

The slice covers:

- Own `assets/work-dashboard/insights-view.js`,
  `assets/work-dashboard/settings-view.js`,
  `assets/work-dashboard/panels-view.css`, and
  `tests/insights-settings.test.mjs` exclusively among code/asset files (export
  `ready = true` on both panels so Shell C reveals `✦ Insights` and `⚙ Settings`
  without editing `work-view.js`, `work-model.js`, or `stage.mjs`).
- **`✦ Insights` (`insights-view.js`):**
  - **Local learning:** Show enabled/paused/not-yet-enabled state, total
    outcomes, and `learningError` banner if the DB could not be read. Label
    clearly as recorded history by `(role, taskClass, difficulty, host)` (distinct
    from live route eligibility). Render friendly model names, first-pass
    acceptance (`k / n`), **95% Wilson CI** horizontal bars (`[lower, upper]`
    on 0–100%), `n / 10` sample progress, status badges (`Preferred`,
    `Overlapping`, `Need 10 samples`, `Single model`, `Cancellations / failures only`,
    `Paused`), and cancellation / infrastructure failure counts.
  - **Effective merged routing policy stack:** Show read-only project layer
    (`.upshot-routing.json`, explicitly labeled read-only in browser), personal
    layer (`~/.upshot-routing/preferences.json`), active timed override with
    expiry countdown (or expired notice), effective strategy/pin/allow/prefer,
    spending/metered limits (`allowMetered`, `maxCost`), and clear error
    banners if either file failed validation or was a rejected symlink.
  - **Curated model profiles table:** Render `snapshot.insights.profiles`
    grouped by host (`Claude Code`, `Codex`, `Antigravity`) and role key with
    quality rank and default badge.
- **`⚙ Settings` (`settings-view.js`):**
  - **Personal routing preferences:** Edit `strategy`, `pin`, `allow`, `prefer`,
    `limits` (`allowMetered`, `maxCost`), and timed `override` by **patching
    `personalRaw`** so any newer/unmanaged top-level fields (such as `fallback`
    from `host-aware-routing/3`) are preserved intact rather than silently
    dropped. Use `POST /api/settings` (`action: 'validate'` dry-run and
    `action: 'save'` with `expectedRevision`) as the **single validator** (no
    duplicated client-side schema parser). Show clear read-only banner for
    tracked `.upshot-routing.json` and handle `409 Conflict` (reload/reapply)
    and `503` (sandbox read-only) gracefully without discarding form input.
  - **Local learning controls:** Toggle learning on/off (`set-enabled`), forget
    outcomes by selecting from the distinct learning `projectIds` returned by
    `insights.learning.projectIds` (showing the exact deleted count returned by
    the server — never passing the dashboard's registry hash), and `reset`
    behind an inline two-step confirmation via `POST /api/learning`.
  - **Manual capacity readings:** Pick an existing known pool/scope from the
    current snapshot (or enter a new provider scope) for Codex (`300 min` /
    `10080 min`), Claude (`five_hour` / `seven_day`), or Antigravity
    (`gemini` / `claude_gpt` `five_hour` / `weekly`), save remaining % and
    optional reset time, or clear persisted readings via `POST /api/capacity`.
  - **Dashboard UI preferences:** Configure auto-refresh (`Off / 30s / 60s / 5m`),
    default timezone (`Local / UTC`), default slice scope (`Open only` vs
    `Include merged`), and default view via `POST /api/settings`, applying
    immediately through `host.shell.applyUiPrefs` and triggering
    `host.api.refresh()`.
  - Disable write controls with a clear read-only notice when
    `host.api.available` is `false` (synthetic or static mode).
- Update `docs/work-dashboard.md` (Insights and Settings user guide) and
  `tests/scenarios.md`.

**Verify** `tests/insights-settings.test.mjs` tests Wilson CI bar/badge
formatting across all states (including `interval === null`, single model,
`host` separation, and `learningError`), merged policy stack display, raw-JSON
patching that preserves unknown keys like `fallback`, `expectedRevision` and
`409` / `503` handling, learning `forget-project` using `projectIds` from
`inspect()`, manual capacity payload construction with canonical provider
windows, read-only fallback when API is absent, and end-to-end persistence
against Slice 2's loopback server; `tests/work-dashboard.test.mjs` (including
static DOM-sink ban) passes.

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
