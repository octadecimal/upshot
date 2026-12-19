# Work dashboard views

The Command Center (Shell C) dashboard lives under `assets/work-dashboard/` and
runs directly in the browser with zero build step and zero runtime dependencies.
`tools/dashboard/stage.mjs` dynamically stages every regular, single-link `.js`
and `.css` file in this directory (skipping symlinks, hardlinks, subdirectories,
and other file types) alongside `dashboard.html` (rendered from `work.html`).

For a standalone screen, replace the JSON in `#work-snapshot` with the supplied
snapshot, escaping `<` as `\u003c`. `work-boot.js` loads `work-view.js` as an
external ES module so live sessions run under a strict zero-`'unsafe-inline'`
Content-Security-Policy (`script-src 'self'; style-src 'self'`). Every `.js`
file under `assets/work-dashboard/` must avoid DOM HTML sinks (`innerHTML`,
`outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`)
and inline style attributes (`setAttribute('style', ...)` or `<style`), using
DOM element builders (`createElement` / `createElementNS`) and CSSOM
(`element.style.setProperty(...)`) instead.

## Assets

- `work.html` and `work-boot.js` — externalized entry document and module loader.
- `work-view.js` and `work-view.css` — Command Center shell: sticky topbar
  (Upshot glyph, Project and Plan switchers, compact coverage/source status
  pill with detail popover, `ready`-gated `✦ Insights` and `⚙ Settings` toggles,
  visibility-aware auto-refresh control), sticky Telemetry Strip (clickable
  active task pills + segmented provider capacity gauges), All-projects Overview,
  and docked sticky right-rail Inspector.
- `work-model.js` — zero-DOM data helpers (work summary, friendly model names,
  provider inference, plan progress, capacity gauge descriptors, coverage pill
  summary, in-place state patching, and injectable-`fetch` loopback API client).
- `work-icons.js` — pure `createElementNS` SVG builders for the Upshot glyph
  and `codex`, `claude`, `antigravity`, and `other` provider icons.
- `slice-view.js` and `slice-view.css` — List, Board, and Graph slice explorer
  (also embedded standalone by `upshot dashboard slices`; must remain
  zero-import, zero-`fetch`, and free of `</script` literals).
- `timeline-model.js` — pure zero-DOM Timeline v2 model helpers (canonical
  plan keys via `normalizePlanKey`, collapsible `Plan -> Slice -> Session/Task`
  hierarchy builder, full-span plan rollup geometry, deterministic multi-segment
  slice phase bars with verified waiting/bottleneck tails, shared task interval
  resolution, verified concurrency interval collection, and extended timeline
  range computation).
- `timeline-view.js` and `timeline-view.css` — `Timeline` tab panel with
  merged `--merged` palette styling, `By Plan | Flat` layout switcher,
  `Show merged` toggle, collapsible plan/slice rows, multi-segment phase bars,
  merge-cap/`PR #N` pills, pinned ad-hoc sessions, and inline Plan/Slice
  right-rail inspection.
- `timeline-zoom.js` — exact concurrency peaks in 48 time buckets, SVG
  sparkline, drag selection, and zoom and clock geometry. The panel keeps
  the absolute window per project and owns the live timer. Static sessions
  use the snapshot clock. Stage the synthetic fixture to try Atlas (three
  overlapping tasks) and Relay (a finished plan).
- `insights-view.js`, `settings-view.js`, and `panels-view.css` — `✦ Insights`
  and `⚙ Settings` panels (header buttons appear only when the corresponding
  module exports `ready === true`).

## Panel host contract

Panel modules (`timeline-view.js`, `insights-view.js`, `settings-view.js`)
export `ready` (boolean) and `mountPanel(container, state, host)`, returning
`{ update(nextState), destroy?() }`:

- `state`: `{ snapshot, projectId, project, planFilter, uiPrefs, selectedSliceRef, selectedTaskId, apiAvailable }`
- `host`:
  - `api`: `{ available, post(path, payload), refresh(opts?), getCsrf() }`
  - `shell`: `{ selectSlice(ref), selectTask(task), setInspector(node), applyUiPrefs(prefs), setPlanFilter(plan) }`

## Slice view contract

Shell C mounts `mountSliceView(root, project.slices, options)` inside a
`.shell-slice-host` container (which hides the slice view's internal `.header`
so Shell C's `List · Board · Graph · Timeline` switcher is the single mode
control) and passes exact `options = { planFilter, inspectorEl, openOnly, onSelect }`.

A Slice 4+ handle returned by `mountSliceView` exposes:
- `update(nextSlices, nextOptions)` — patches slice data and options in place
  and populates `nextOptions.inspectorEl` whenever provided.
- `select(ref, jump?)` — selects `ref`, auto-revealing merged slices if needed,
  and populates `options.inspectorEl`.
- `setView(mode)` — switches between `'list'`, `'board'`, and `'graph'` when
  Shell C's segmented switcher changes.
- optional `renderInspector()` — redraws the current slice into `inspectorEl`
  when returning from Task routing or custom inspector mode (if omitted or if
  `inspectorEl` stays empty after `update()`/`select()`, Shell C renders its
  fallback slice inspector).

When `sliceHandle.update` is not provided (legacy `slice-view.js`), Shell C
derives a filtered snapshot copy honoring `planFilter` and `openOnly`, avoids
re-mounting on structurally identical polls, and renders the docked right-rail
slice inspector itself.

## Snapshot shape

The [synthetic fixture](../../tests/fixtures/work-dashboard.json) illustrates
the input. Timestamps are ISO 8601 with an offset. IDs are stable opaque local
strings.

| Record | Fields |
| --- | --- |
| Snapshot | `observedAt`, `projects`, `pools`, `activeCount`, optional `upshotVersion`, `insights`, `uiPrefs`, `uiPrefsRevision` |
| Project | `id`, `name`, `activeCount`, optional `title`, `status`, `progress` (`completed`, `total`, `inProgress`), `tasks`, `poolIds`, `decision`, `sources`, `worktrees`, `slices`, and `milestones` |
| Plan (in `slices.plans[]`) | `name`, `title`, `state`, `startedAt`, `completedAt` |
| Slice (in `slices.slices[]`) | `id`, `ref`, `plan`, `title`, `state`, `authorizedOn`, `authorizedAt`, `startedAt`, `mergedAt`, `mergePr`, `prs`, `gates`, `merge`, `dependsOn`, `ready`, `path`, `anchor`, `planUrl`, `summary` |
| Milestone (in `project.milestones[]`) | `kind` (`pr-opened` \| `ci-green` \| `pr-merged` \| `plan-finished`), `at`, `plan` (canonical filename or `null`), `sliceRef` (or `null`), `prNumber` (positive integer or `null`), `label` |
| Task | `title`, optional `status`, `active` (defaults to true), `activityEvidence`, `startedAt`, `endedAt`, `prOpenedAt`, `ciGreenAt`, `harness`, `model`, `subscription`, `poolId`/`poolIds`, `role`, `rationale`, `sliceRef`, `learning` (`summary`, `detail`) |
| Pool | `id`, optional `groupId`, `provider`, `name`, `window`, `remaining`, `unit` (`%` for percentages), `reserved`, `available`, `observedAt`, `resetAt`, `stale` |
| Decision | `title`, optional `detail` and `checklist` (array of strings) |

See the [active-count contract](../../docs/work-dashboard.md#active-count-snapshot-contract).
Older snapshots without coverage fields use recorded assignment source
status when available. Undated synthetic task lists still display their
supplied activity with incomplete coverage.
