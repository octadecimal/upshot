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

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 16, 2026.

**Outcome** Sanitized provider capacity persists under
`~/.upshot-dashboard/capacity/`, pool aliases normalize cleanly without
conflating distinct accounts or crashing `capacity.mjs` on duplicates,
published observations retain display-safe routing context, and opt-in
read-only insights and UI preferences are available for the dashboard API
(Decisions 4 and 6).

**Changes for members** Ordinary dashboard refreshes retain persisted Codex,
Claude, and Antigravity capacity readings, display human-readable provider pool
names instead of repeated `Unknown subscription` cards, and preserve task
rationale, subscription, and learning summaries.

The slice covers:

- Add `tools/dashboard/capacity-store.mjs` and `tools/dashboard/ui-prefs.mjs`,
  both registered in `HELPERS` under step `"plan tools"` in `tests/out_of_box.py`:
  - `capacity-store.mjs` stores version-1 sanitized capacity records under
    `~/.upshot-dashboard/capacity/` (`0o700` dir, atomic `0o600` writes via
    `writePrivate` with bounded retry on transient Windows `EPERM`, symlink and
    hardlink rejection via `lstatSync` with `isFile() && nlink === 1` and POSIX
    `0o077` mode checks).
  - Require explicit `--provider <codex|claude|antigravity|manual>` on save;
    validate Codex (`codexCapacity`), Claude (`claudeRoutingEvidence`),
    Antigravity (`antigravityRoutingEvidence`), and manual readings (using
    canonical provider window names: Codex `300 min` / `10080 min`, Claude
    `five_hour` / `seven_day`, Antigravity `gemini` / `claude_gpt` with
    `five_hour` / `weekly`; `remaining` 0–100%, optional `resetsAt > observedAt`,
    `observedAt <= now`, `source: 'telemetry' | 'user'`). Strip account IDs,
    credentials, and credit balances.
  - Define the canonical `scope` token (`/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/`)
    consistently across storage, CLI, API, and Settings: the `subscription`
    segment for Codex (`codex-chatgpt:<subscription>:<limitId>`) and Claude
    (`claude-subscription:<subscription>`), the `account` segment for
    Antigravity (`antigravity:<account>:<group>`), and either the targeted
    pool's subscription/account segment or an opaque token for `manual`
    readings. Key files deterministically by `provider` + SHA-256 of `scope`
    (no path traversal); auto-prune persisted files older than 7 days on
    save/clear while retaining stale readings (1h–7d) as dated stale evidence.
  - Export `mergeCapacityEvidence(...sources)` to deduplicate pools by
    canonical ID (combining window lists and observations so duplicate pool IDs
    never throw in `tools/routing/capacity.mjs` and blank the strip; an overlay
    replaces persisted readings for the same `(provider, scope)`).
  - Normalize only known provider-prefix aliases while preserving the opaque
    account/subscription segment (`claude:<sub...>` -> `claude-subscription:<sub...>`;
    never remap one account alias onto another). Derive human-readable fallback
    `provider` (`'codex' | 'claude' | 'antigravity' | 'other'`), `name`, and
    `subscription` for unknown-balance pools (`antigravity:<acct>:gemini` ->
    `Antigravity · Gemini Models`, `claude_gpt` -> `Antigravity · Claude & GPT`,
    distinct accounts kept separate; legacy synthetic fixture IDs preserved).
  - `ui-prefs.mjs` reads and validates `~/.upshot-dashboard/ui-prefs.json` with
    closed allowlist (`refreshIntervalSec`: `0 | 30 | 60 | 300`, `timeZoneMode`:
    `'local' | 'utc'`, `defaultOpenOnly`: boolean, `defaultView`:
    `'list' | 'board' | 'graph' | 'timeline'`), returning `{ prefs, revision }`
    (SHA-256 of raw bytes or `null` when absent).
- Extend `sanitizeAttempt` in `tools/dashboard/observations.mjs` to retain
  optional printable, control-char-free `subscription` (<= 80 chars),
  `rationale` (<= 400 chars), and `learning` (`{ summary <= 160, detail? <= 400 }`)
  while stripping prompts, handles, credentials, and unknown fields.
- Add `buildDashboardInsights(entries, home, now)` in `tools/dashboard/snapshot.mjs`
  (lazy-importing `../routing/learning.mjs` via dynamic `import()` so `plans`
  commands never load `node:sqlite`):
  - `learning`: `{ enabled, chosen, totalOutcomes, minSamples: 10, projectIds, groups, error }`
    grouping outcomes by `(role, taskClass, difficulty, host)` (`host: null`
    when absent, staying forward-compatible with `host-aware-routing/5`),
    computing 95% Wilson CI (matching `learning.mjs`, `interval: null` when
    only cancellations/infrastructure failures exist), reporting distinct
    learning `projectIds` with counts for `forget-project`, and catching corrupt
    DB rows into `error` without crashing the snapshot.
  - `routing`: `{ personal, personalRaw, personalRevision, personalError, projects }`
    reading `~/.upshot-routing/preferences.json` and each canonical registered
    project's `.upshot-routing.json` (rejecting symlinks/hardlinks with a clear
    `projectError` warning), merging via `mergeRoutingPreferences`, and keeping
    `personalRaw` so Slice 6 can patch without dropping unknown fields.
  - `profiles`: curated rows from `PROFILES` in `tools/routing/profiles.mjs`.
- Keep `buildDashboardSnapshot(entries, evidence, projectId, now)` 100% pure
  and `$HOME`-free by default (attaching normalized `provider` and fallback
  pool labels on every pool). Never include personal `insights` in ordinary CLI
  `snapshot` stdout or staged `content/dashboard.html` on disk unless explicit
  `--insights` is passed (preventing personal preferences and learning stats
  from leaking into chat transcripts or static files on disk).
- Extend `tools/dashboard/cli.mjs` with `upshot dashboard capacity save --provider <P> FILE`,
  `capacity list`, and `capacity clear [--provider P] [--scope S | --all]`, and
  add explicit `--synthetic` flag on `snapshot`. Keep `--observations FILE` as
  the live T3 refresh override (and keep `--codex-capacity FILE` non-mutating
  on `snapshot` so existing tests pass); only `--synthetic` isolates a demo
  snapshot from persisted capacity and disables the API.
- Wire `tests/dashboard-capacity-store.test.mjs` into `helpers_part` (`"plan tools"`)
  in `tests/out_of_box.py`. Update `PRIVACY.md` (and "Last changed" date),
  `docs/work-dashboard.md` (documenting capacity persistence, canonical pool ID
  publication rules, and `--synthetic`), `references/routed-assignments.md`
  (publish exact canonical `poolIds` from evidence helpers), and `tests/scenarios.md`.

**Verify** `tests/dashboard-capacity-store.test.mjs` proves atomic writes,
symlink/hardlink rejection, all four `--provider` formats, 7-day pruning,
duplicate pool merging without blanking capacity, prefix-only alias
normalization keeping distinct Antigravity accounts separate, fallback labels,
enriched `sanitizeAttempt` validation, Wilson 95% CI grouping (including
single-candidate, cancellations-only, `host` separation, and corrupt-DB error
containment), `--insights` opt-in isolation, and `--synthetic` vs
`--observations` behavior; existing `dashboard-integration.test.mjs`,
`t3-dashboard.test.mjs`, and `python tests/out_of_box.py` pass.

### Slice 2: Authenticated loopback API for live snapshots and personal settings

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1

Picked for a build by the user on Dec 16, 2026.

**Outcome** The dashboard companion server exposes loopback-only,
CSRF-hardened `GET /api/snapshot`, `POST /api/settings`, `POST /api/learning`,
and `POST /api/capacity` endpoints that preserve staging-time overlays, enforce
optimistic concurrency revisions, validate all personal writes server-side,
enforce strict CSP, and leave repository files strictly read-only (Decision 5).

**Changes for members** Live dashboards refresh snapshots in place without
losing T3 or Codex overlay evidence, and safely edit personal routing
preferences, learning settings, manual capacity, and UI preferences from the
browser while synthetic demo previews remain strictly static and read-only.

The slice covers:

- Add `tools/dashboard/api.mjs` (registered in `HELPERS` under step `"plan tools"`
  in `tests/out_of_box.py`; imports no `node:http`, makes zero outbound
  requests):
  - Derive the dashboard store from `dirname(sessionDir)` and verify it matches
    `join(canonicalPath(home), '.upshot-dashboard')` (supporting explicit test
    `home` injection in `createPreviewServer`).
  - `GET /api/snapshot` (optional `?project=<id>` validated against registered
    project IDs -> `400` if invalid): rebuilds a live snapshot from registered
    projects, plans, observations, persisted capacity, and any non-expired
    (< 1h) `state/overlay-evidence.json` saved at staging (overlay replaces
    persisted capacity for the same `(provider, scope)`, while newer store
    observations win per attempt), plus live `insights` and `uiPrefs` (with
    revisions) via Slice 1 helpers.
  - `POST /api/settings`:
    - Supports `{ target: 'routing', action: 'validate' | 'save' | 'clear', payload, expectedRevision }`
      and `{ target: 'ui-prefs', payload, expectedRevision }`.
    - For `routing`: validates strictly with `parseRoutingPreferences(payload, 'personal')`
      (preserving unknown/newer keys only if `parseRoutingPreferences` accepts
      them, and always re-serializing with `version: 1` so subsequent
      `readRoutingPreferences()` calls succeed). Rejects project scope or any
      filesystem path.
    - Requires `expectedRevision` (SHA-256 of raw file bytes or `null` when
      absent) and returns `409 Conflict` with current revision if modified on
      disk by a CLI/agent since load.
    - Rejects symlinks and hardlinks on both directory and file before every
      read and write, serializes in-process writes per target file, and writes
      atomically (`0o600` inside `0o700` on POSIX; bounded retry on transient
      Windows `EPERM`; returns `503` JSON with read-only error if blocked by
      `EACCES`/`EROFS`/`EPERM` in a sandbox).
  - `POST /api/learning`: closed action allowlist via lazy-loaded
    `openLearningStore(home)`: `set-enabled` (`enabled: boolean`),
    `forget-project` (`projectId` opaque learning identifier -> returns
    `{ deleted }`), and `reset` (requires `confirm: true` -> returns
    `{ deleted }`).
  - `POST /api/capacity`: closed action allowlist via `capacity-store.mjs`:
    `save` (`provider`, validated reading) and `clear` (`provider`, `scope`, or
    `all: true`).
  - Return sanitized `application/json` errors on every `/api/*` failure (`400`,
    `403`, `404`, `405`, `409`, `413`, `415`, `503`) — never HTML
    `KEY_REQUIRED_PAGE` and never stack traces or local paths.
- Update `tools/dashboard/stage.mjs`:
  - Keep writing `state/dashboard-read-only = '1'`.
  - Write `state/dashboard-api = '1'` for live staging (including `--observations`
    T3 refreshes) and remove `state/dashboard-api` when `--synthetic` is set.
  - When staged with `--codex-capacity` or `--observations` (and not
    `--synthetic`), write sanitized `state/overlay-evidence.json` (`0o600`,
    stamped with `observedAt`) so live polling preserves overlay evidence for
    up to 1 hour; remove `state/overlay-evidence.json` when re-staged without
    an overlay or with `--synthetic`.
- Update `skills/upshot-plan/scripts/server.cjs`:
  - Check `state/dashboard-read-only` and `state/dashboard-api` as single-link
    regular files on **every** `/api/*` and `GET /` request (not only at
    startup), so restaging a `--synthetic` preview over a running server
    immediately disables `/api/*` and CSRF `<meta>` injection without needing a
    server restart. Refuse to start on non-loopback hosts when either flag
    exists, and refuse `/api/*` unless loopback bind and display hosts hold.
  - Mint an in-memory 32-byte hex `csrfToken` per server start (distinct from
    the `?key=` session key, never written to `content/`). Inject
    `<meta name="upshot-csrf" content="...">` only into authenticated
    cookie-backed `GET /` responses when `dashboard-api` is active, and return
    `X-Upshot-CSRF` on authenticated `GET /api/snapshot`.
  - Enforce defense-in-depth (acknowledging that `SameSite=Strict` cookies are
    not port-scoped on localhost, so `Host`, `Origin`, and `X-Upshot-CSRF` are
    the cross-port and cross-origin boundary):
    - Require valid `HttpOnly; SameSite=Strict` session cookie on all `/api/*`
      routes (reject `?key=` query auth on `/api/*`).
    - Validate `Host` case-insensitively against the server's own bound/display
      loopback host and exact bound port (`${bracketForUrl(host)}:${port}`);
      reject missing, duplicate, or trailing-dot `localhost.` `Host` headers.
    - Build the allowed `Origin` set solely from the server's own `bindHost`
      and `displayHost` on the exact bound `port` (`http://${bracketForUrl(bindHost)}:${port}`
      and `http://${bracketForUrl(displayHost)}:${port}`, supporting IPv6
      `http://[::1]:<port>`), never from the request's `Host` header. Require
      exact match on `POST /api/*` (missing/`null` -> `403`); reject mismatched
      `Origin` on `GET /api/snapshot`.
    - When `Sec-Fetch-Site` is present, require `same-origin` on `POST /api/*`
      and `same-origin` or `none` on `GET /api/snapshot`.
    - On `POST /api/*`: require timing-safe `X-Upshot-CSRF` header, `Content-Type`
      `application/json` (optional `charset=utf-8`, case-insensitive; else
      `415`), and streaming body cap of 64 KiB (abort and return `413`).
    - Send strict CSP on API-enabled `GET /` (`default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`)
      and a per-response nonce CSP on `bootstrapPage(token)` (`script-src 'nonce-...'`).
    - Move `assets/work-dashboard/work.html`'s inline `<script type="module">`
      into `assets/work-dashboard/work-boot.js` (staged by `stage.mjs`) and its
      inline `<style>` into `work-view.css` in this slice so the strict CSP
      never breaks `main` before Slice 3 merges.
    - Background polls (`X-Upshot-Poll: 1` on `GET /api/snapshot`) do not call
      `markActive()`, so an unattended tab does not prevent idle shutdown.
  - Wire `tests/dashboard-api.test.mjs` into `helpers_part` (`"plan tools"`) in
    `tests/out_of_box.py` so `api.mjs` is verified as loaded and reachable.
- Update `PRIVACY.md` (and "Last changed" date), `docs/work-dashboard.md`, and
  `tests/scenarios.md`.

**Verify** `tests/dashboard-api.test.mjs` exercises loopback enforcement, live
flag flip disabling `/api/*` on a running server, cookie-only CSRF rejection,
missing/`null`/wrong `Origin` (including IPv6 `[::1]`), DNS-rebinding and
trailing-dot `Host`, `?key=` rejection on `/api/*`, `Sec-Fetch-Site`, `415`
content-type (accepting `application/json; charset=utf-8`), `413` body cap,
`409` revision conflict, `readRoutingPreferences()` round-trip after save,
`503` sandbox error path, symlink/hardlink rejection, overlay retention across
`GET /api/snapshot` polls, idle-timer non-reset on `X-Upshot-Poll: 1`,
`--synthetic` returning `404` on `/api/*`, and tracked repo files untouched;
existing `preview-companion.test.cjs`, `preview-server-edges.test.cjs`, and
`python tests/out_of_box.py` pass.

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
