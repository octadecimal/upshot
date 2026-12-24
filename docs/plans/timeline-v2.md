# Timeline v2

**Status:** complete
**Area:** Dashboard
**Follows:** [Silent activity hooks and dashboard publishing reliability](dashboard-hooks-reliability.md)

Proposed on Dec 18, 2026 to upgrade the Command Center's Timeline tab with unmistakable merged plan/slice coloring, collapsible `Plan -> Slice -> Session/Task` hierarchy, multi-segment slice phase bars, and interactive timeline power features backed by plan/slice lifecycle timestamps. No slices are authorized yet.

[Planning index](../plans.md)

**Goal** Give members a rich, scannable Command Center Timeline tab that displays merged plans and individual slices with unmistakable merged coloring and `PR #N` pills, organizes work into a collapsible `Plan -> Slice -> Session/Task` hierarchy with multi-segment phase bars and waiting/bottleneck tails, and adds interactive power features (`Color by: Status | Model | Plan`, time-axis milestone pins, concurrency/parallelism sparkline, drag-to-zoom, and a live `Now` line) backed by offline, Git-derived lifecycle timestamps.

## Why

Inspecting `assets/work-dashboard/timeline-view.js`, `assets/work-dashboard/work-model.js`, `tools/dashboard/slice-browser.mjs`, and `tools/dashboard/snapshot.mjs` highlights four concrete gaps in the current Timeline v1 implementation:

- **Completed and merged work disappears into muted gray.** `taskToneColor()` in `assets/work-dashboard/work-model.js` renders completed tasks in `--dim` (`#6f7f91`), and `partitionTimelineTasks()` in `assets/work-dashboard/timeline-view.js` tucks all completed tasks into a collapsed `<details>` history drawer. Merged plans and merged slices never appear on the timeline at all, and finished work looks visually indistinguishable from stale or inactive rows.
- **Flat task-only rows hide plan and slice structure.** Timeline v1 renders only `project.tasks[]` as a flat list with `↳ <sliceRef>` jump buttons (`timeline-view.js:508-519`). Members cannot see plan-level rollups, individual slice progress, how a slice moved across `implementation -> review -> waiting/testing -> merged`, or where work stalled waiting on CI, testing, or merge approval.
- **Snapshots lack plan and slice lifecycle timestamps.** `buildSliceSnapshot()` in `tools/dashboard/slice-browser.mjs` omits `plan.state` (even though `parsePlans()` already parses it) and records only the raw `authorizedOn` date string (`"Mon D, YYYY"`) and PR numbers on slices—with no `authorizedAt`, `startedAt`, `mergedAt`, `mergePr`, plan completion time, or timeline milestones.
- **No interactive analysis controls on the time axis.** The current timeline supports only fixed `30m · 2h · 6h · 24h · All` buttons and a `Local / UTC` toggle (`timeline-view.js:588-617`), with no color-by switching (`Status | Model | Plan`), no milestone pins (`PR opened`, `CI green`, `PR merged`, `plan finished`), no concurrency/parallelism overview, no drag-to-zoom, and no live `Now` indicator.

## Decisions

1. **Merged plans & slices with distinct coloring (user, Dec 18, 2026):** Use a dedicated merged color token (distinct from `--mint` active green and `--dim` gray), merge-cap / `PR #N` pill at merge time, full-span plan rollup bars, and a `Show merged` filter toggle.
2. **Individual slices & hierarchy on the timeline (user, Dec 18, 2026):** Collapsible `Plan -> Slice -> Session/Task` hierarchy (keeping unlinked ad-hoc sessions visible in a pinned group), multi-segment slice bars (`implementation -> review -> waiting/testing -> merged`), and a `By Plan | Flat` view toggle.
3. **Timeline power features & lifecycle timestamps (user, Dec 18, 2026):** `Color by: Status | Model | Plan` switcher, milestone pins on the time axis (PR opened, CI green, PR merged, plan finished), concurrency/parallelism sparkline, waiting/bottleneck tails, drag-to-zoom + live `Now` line, and richer plan/slice lifecycle timestamps (`authorizedAt`, `startedAt`, `mergedAt`, `mergePr`) in the dashboard snapshot.
4. **Merge policy (user, Dec 18, 2026):** Merge on green throughout the plan, build, and slices.
5. **Offline Git history & shared milestone sanitization (PR #221):** Derive plan and slice lifecycle timestamps strictly from verified default-branch commits (`resolved.defaultOid`, or clean `main`/`master` `headOid` in local-only repositories) without fabricating `startedAt`, `mergedAt`, or `completedAt`, and validate optional `prOpenedAt`/`ciGreenAt` and overlay `milestones[]` through the shared sanitizer in `tools/dashboard/observations.mjs` (enforced independently in `stage.mjs` and `buildDashboardSnapshot()`), dropping foreign `plan`/`sliceRef` references. Keep `tools/dashboard/plan-history.mjs` registered in `HELPERS` (`plan tools`) in `tests/out_of_box.py` and keep `assets/work-dashboard/slice-view.js` strictly zero-import and unchanged.
6. **Canonical plan keys, scoped jumps, and no fabricated plan PRs (PR #225):** Canonicalize plan filenames (`alpha.md`), slugs (`alpha`), and slice references (`alpha/1`) through `normalizePlanKey()` across Timeline filters, hierarchy builders, overlays, and color modes; scope Timeline slice-jump links strictly to slices present in the active project's loaded plans; and never fabricate a plan-level `PR #N` on complete plan rollup bars (pair complete plans with a geometric completion marker and `Complete` / `merged/total` pill).
7. **Pure zero-DOM overlays, preserved semantic cues, and scoped milestone pins (PR #227):** Keep `assets/work-dashboard/timeline-overlays.js` pure and zero-DOM at import time with zero DOM HTML sinks or inline `style` attributes, creating all milestone marker glyphs via `createElementNS`. Preserve `var(--amber)` waiting tails, `var(--merged)` merge-cap / `PR #N` pills, and `var(--violet)` ad-hoc sessions (under `Color by: Plan`) across all `Color by` modes, keep every milestone pin button tagged with `.tl-pin` inside `.tl-milestone-track` aligned with `.axis-t`, and scope milestone drill-down inspection strictly to the active project's loaded plans and slices.

## Proposed design conventions

- **Dedicated merged palette tokens:** Define semantic merged color tokens on `.upshot-work` in `assets/work-dashboard/work-view.css` (with matching `var(--merged, #e078f4)` fallbacks in `assets/work-dashboard/timeline-view.css`):
  - `--merged: #e078f4` (vivid orchid-magenta, >7.5:1 contrast on `#161e28` and >8.6:1 on `#0b0f14`, clearly distinct from `--mint` `#5ce1b0` implementation green, `--sky` `#7cb6ff` review blue, `--violet` `#b99cff` ad-hoc session lavender, `--amber` `#f7b96b` waiting/stale gold, `--rose` `#f57e8a` failed/cancelled coral, and `--dim` `#6f7f91` gray)
  - `--merged-bg: rgba(224, 120, 244, 0.14)`
  - `--merged-border: rgba(224, 120, 244, 0.38)`
  - Pair every merged *slice* bar with a geometric merge-cap marker and `PR #N` pill from `slice.mergePr`, and pair every complete *plan* rollup bar with a geometric completion/merge-cap marker and `Complete` / `M/T merged` pill (never fabricating a plan-level `PR #N`, since Finish PR numbers are not stored in plan Markdown), so color is never the sole status cue.
- **Historical lifecycle timestamp derivation (offline, truthful, zero fabrication):** Derive plan and slice timestamps in a new read-only Git helper `tools/dashboard/plan-history.mjs` using a bounded two-step plumbing pass (`git log --first-parent --max-count=500 --raw -z` over top-level `docs/plans/*.md` + a single batched `git cat-file --batch` over regular-file blobs parsed with `parsePlans()` from `tools/plans/plan-status.mjs`, keeping `--no-textconv --no-ext-diff -c diff.external=` and disabled filters as defense-in-depth). Anchor strictly to a verified default-branch commit (`resolved.defaultOid` whenever a remote-tracking default ref exists, or `headOid` in a local-only repository only when `HEAD` is on `main`/`master` and `isPlansTreeClean(root)` is true; otherwise skip Git history so feature-branch commits ahead of the default branch and dirty working-tree edits never fabricate verified merge evidence), cached in memory by `(canonicalRoot, commitOid)` so repeat 60-second `/api/snapshot` polls avoid re-scanning unchanged commits:
  - `slice.authorizedAt`: earliest verified default-branch transition adding `authorized` status (when the loaded slice is not `proposed`), falling back to UTC midnight parsed from the slice's current `authorizedOn` (`"Mon D, YYYY"`) when Git history is absent, shallow, or truncated.
  - `slice.startedAt`: earliest verified timestamp across all valid linked observation attempts' `startedAt` and the earliest verified default-branch transition to `in progress` (only when the loaded slice is not `proposed`; `null` when neither exists; never fabricated from `mergedAt`).
  - `slice.mergedAt`: latest verified default-branch commit `%cI` transitioning the slice to `merged` with PR numbers matching the loaded slice's `prs` (only when `slice.state === 'merged'`; `null` when absent from verified default-branch history).
  - `slice.mergePr`: primary/latest integer PR number from `slice.prs` whenever `slice.state === 'merged'` (populated even when Git history is absent or shallow; `null` otherwise).
  - `plan.startedAt` / `plan.completedAt`: `startedAt` is the earliest of plan creation commit `%cI`, slice `authorizedAt`/`startedAt`, or linked attempt `startedAt`; `completedAt` comes from the verified default-branch commit `%cI` transitioning `plan.state` to `complete` (when the loaded plan's `state === 'complete'`), falling back to `max(slice.mergedAt)` only when the plan has at least one `merged` slice, every non-`not kept`/non-`superseded` slice is `merged`, and every `merged` slice has a verified `mergedAt` (a `complete` plan whose slices are all `not kept`/`superseded` uses only its verified `**Status:** complete` commit timestamp or `null`).
  - Optional `prOpenedAt` / `ciGreenAt` timestamps and display-safe overlay `milestones[]` are validated through one shared sanitizer enforced across `tools/dashboard/observations.mjs`, `tools/dashboard/stage.mjs`, and `tools/dashboard/snapshot.mjs` (`buildDashboardSnapshot()`), preserved monotonically across partial, post-terminal, and retry attempts, and projected alongside `pr-merged` and `plan-finished` into a chronological `project.milestones[]` list (standardizing `plan` to canonical plan filename `plan.name` and omitting any milestone without a verified timestamp or with a foreign plan/slice reference).
- **Canonical plan identity:** Reconcile `plan.name` / `slice.plan` filenames (`alpha.md`) with `slice.ref` / `task.sliceRef` prefixes (`alpha/1`) via a shared `normalizePlanKey(planIdOrRef)` helper (stripping optional `.md` suffix or taking the segment before `/`) across `filterTasksByPlan()`, `buildTimelineHierarchy()`, `projectMilestonesForRange()`, and `Color by: Plan`.
- **Modular zero-dependency browser assets:** Keep `timeline-view.js` maintainable and avoid merge bottlenecks by organizing Timeline v2 into cohesive regular single-link ES modules under `assets/work-dashboard/` (auto-staged by `tools/dashboard/stage.mjs`): `timeline-model.js` (Slice 2), `timeline-overlays.js` (Slice 3), and `timeline-zoom.js` (Slice 4), while keeping `assets/work-dashboard/slice-view.js` strictly untouched (zero-import, zero-`fetch`, free of `</script` literals) and enforcing the zero-DOM-HTML-sink / zero-inline-style CSP ban across every `.js` file under `assets/work-dashboard/`.

## Boundaries

- Every new helper under `tools/` is registered in `HELPERS` in `tests/out_of_box.py` (`"plan tools"` step), imports only `node:` built-ins or relative modules, runs only local read-only Git commands with offline hardening flags (`GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, `-c diff.external=`, `--no-textconv`, `--no-ext-diff`, disabled filters, `windowsHide: true`, bounded count/timeout/buffer), and makes zero outbound network requests.
- `assets/work-dashboard/slice-view.js` remains strictly zero-import, zero-`fetch`, free of `</script` literals, and callable as `mountSliceView(root, snapshot)` for standalone `upshot dashboard slices`.
- Every `.js` file under `assets/work-dashboard/` stays free of DOM HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`) and inline `style` attributes (`setAttribute('style', ...)`, `<style`), using `createElement` / `createElementNS` and CSSOM `style.setProperty(...)` under strict zero-`'unsafe-inline'` CSP.
- Preserve the frozen Shell C panel host contract (`ready === true` and `mountPanel(container, state, host) -> { update, destroy }`) and all existing exported helper signatures in `assets/work-dashboard/timeline-view.js`.
- `PRIVACY.md` (with its `Last changed` date) is updated in Slice 1 because Slice 1 introduces `tools/dashboard/plan-history.mjs` and extends `plan-source.mjs`, `slice-browser.mjs`, `observations.mjs`, `stage.mjs`, and `snapshot.mjs`. Slices 2, 3, and 4 touch only browser assets, fixtures, tests, and user docs and make no server, helper, or privacy-boundary changes.
- Shipped files never name a project that uses Upshot; synthetic fixtures and tests use generic names (`Atlas`, `Grove`, `Relay`).

## Parallel start and integration

- **First useful milestone (Waves 1–2):** Slice 1 followed by Slice 2 delivers snapshot plan/slice lifecycle timestamps, unmistakable `--merged` coloring with merge-cap/`PR #N` pills and full-span plan rollup bars, the collapsible `Plan -> Slice -> Session/Task` hierarchy with pinned ad-hoc sessions, multi-segment slice bars with waiting/bottleneck tails, and the `Show merged` and `By Plan | Flat` toggles.
- **Wave 1 (starts immediately):** Slice 1 has no prerequisites and owns the offline Git history helper, snapshot/observation lifecycle fields, shared milestone sanitization, `project.milestones[]`, `PRIVACY.md`, `tests/out_of_box.py`, and `tests/plan-history.test.mjs`.
- **Wave 2 (starts once Slice 1 merges):** Slice 2 depends on Slice 1's snapshot contract (`plan.state`, `plan.startedAt`, `plan.completedAt`, `slice.authorizedAt`, `slice.startedAt`, `slice.mergedAt`, `slice.mergePr`) so the Timeline v2 model (`normalizePlanKey`, `buildTimelineHierarchy`, `computePlanRollup`, `computeSliceSegments`, `resolveTaskInterval`, `collectConcurrencyIntervals`, `computeTimelineRange`), merged styling, hierarchy, and end-to-end tests verify against real `buildDashboardSnapshot()` output.
- **Wave 3 (can start together once Slice 2 merges):** Slice 3 (`Color by: Status | Model | Plan` switcher and time-axis milestone pins in `timeline-overlays.js`) and Slice 4 (concurrency/parallelism sparkline, drag-to-zoom, live `Now` line in `timeline-zoom.js`, plus synthetic fixture and docs/scenario updates) have no dependency on each other and can start in parallel once Slice 2 establishes `timeline-model.js`'s `normalizePlanKey`, `rangeInfo`/`customRange`, and `collectConcurrencyIntervals` contracts plus `.tl-panel` layout.
- **Shared-surface ownership and merge order:**
  - `assets/work-dashboard/timeline-view.js` and `timeline-view.css`: Slice 2 builds the v2 hierarchical layout and toolbar slots; Slice 3 wires the `Color by` control, legend, and milestone pin strip; Slice 4 wires the sparkline strip, drag-to-zoom overlay, `formatAxisTicks` zoomed-end formatting, and live `Now` line. Build orders the Wave 3 merges so the second PR cleanly reconciles the small hookup points and confirms zoomed milestone pins align with the zoomed axis.
  - Cross-plan coordination with proposed (not-in-flight) `dashboard-freshness/2`: Slice 2 scopes slice-jump links strictly to slices present in the active project's loaded plans (never jumping across projects), matching `dashboard-freshness/2`'s safety requirement so either order merges cleanly.
- **End-to-end verification:** After all four slices merge, build a snapshot for a temporary Git repository containing a complete merged plan (multi-slice with `merged in #N` commits), an active plan with implementation + review + waiting/testing gaps, an active unbound ad-hoc session, and optional `prOpenedAt`/`ciGreenAt` milestones, plus a shallow/non-Git repo fallback and an unmerged feature-branch checkout. Confirm unmistakable `--merged` coloring, collapsible `Plan -> Slice -> Session/Task` hierarchy, pinned ad-hoc sessions (and hidden-session banner under `.md` `planFilter`), `Show merged` and `By Plan | Flat` toggles, `Color by: Status | Model | Plan`, clustered milestone pins, sweep-line concurrency sparkline, drag-to-zoom on `.gantt` without accidental row selection and persistent custom window across live `update()` polls, live `Now` line and zoomed historical end-tick formatting, zero DOM HTML sinks, zero path/author/commit-message leakage, and full pass of `docs/contributing.md#validate`.

## Slices

### Slice 1: Snapshot plan and slice lifecycle timestamps, Git history derivation, and milestone evidence

- **Status:** merged in #221
- **Merge:** on green

Added offline read-only Git plan history derivation (`tools/dashboard/plan-history.mjs`), verified default-branch `historyAnchor` resolution in `tools/dashboard/plan-source.mjs`, plan and slice lifecycle timestamps in `tools/dashboard/slice-browser.mjs`, and one shared sanitizer for `prOpenedAt`/`ciGreenAt` and chronological `project.milestones[]` across `observations.mjs`, `stage.mjs`, and `snapshot.mjs`, along with privacy/dashboard docs and `tests/plan-history.test.mjs`.

Rules:

- Derive plan and slice lifecycle timestamps strictly from verified default-branch commits (`resolved.defaultOid`, or clean `main`/`master` `headOid` in local-only repositories) and degrade cleanly on shallow clones, non-Git roots, partial clones, and timeouts without fabricating `startedAt`, `mergedAt`, or `completedAt`.
- Validate optional `prOpenedAt`/`ciGreenAt` timestamps and overlay `milestones[]` through the shared sanitizer in `tools/dashboard/observations.mjs`, enforced independently in `stage.mjs` and `buildDashboardSnapshot()`, dropping any foreign `plan`/`sliceRef` reference not present in the project's loaded plans.
- Keep `tools/dashboard/plan-history.mjs` registered in `HELPERS` (`plan tools`) in `tests/out_of_box.py` and keep `assets/work-dashboard/slice-view.js` strictly zero-import and unchanged.

### Slice 2: Merged color tokens, collapsible `Plan -> Slice -> Session/Task` hierarchy, and multi-segment slice bars

- **Status:** merged in #225
- **Merge:** on green
- **Depends on:** Slice 1

Added dedicated `--merged` orchid-magenta palette tokens (`work-view.css`, `timeline-view.css`), `sliceToneColor()` / `planToneColor()` helpers (`work-model.js`), mobile inspector sheet opening on `setInspector(node)` (`work-view.js`), pure zero-DOM `assets/work-dashboard/timeline-model.js`, and the Timeline v2 `By Plan | Flat` hierarchy with `Show merged`, multi-segment slice phase bars, waiting/bottleneck tails, merge-cap/`PR #N` pills, pinned ad-hoc sessions, inline Plan/Slice Inspector cards, and end-to-end tests.

Rules:

- Keep `assets/work-dashboard/timeline-model.js` pure and zero-DOM, canonicalizing plan filenames (`alpha.md`), slugs (`alpha`), and slice refs (`alpha/1`) through `normalizePlanKey(planIdOrRef)` across `filterTasksByPlan()`, `buildTimelineHierarchy()`, and downstream Wave 3 overlays/color modes.
- Consume `resolveTaskInterval()`, `collectConcurrencyIntervals()`, and `computeTimelineRange()` (`observedMs`, `isZoomed`, `customRange`, `nowMs`) as the single shared Timeline v2 interval and axis contract across Wave 3 overlays and zoom features.
- Scope Timeline slice-jump links strictly to slices present in the active project's loaded plans (never jumping across projects), never fabricate a plan-level `PR #N` on complete plan rollup bars, and keep all dashboard `.js` files free of DOM HTML sinks and inline `style` attributes.

### Slice 3: `Color by: Status | Model | Plan` switcher and time-axis milestone pins

- **Status:** merged in #227
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2

Added pure zero-DOM `assets/work-dashboard/timeline-overlays.js` with `Status | Model | Plan` color resolvers, compact dynamic legend descriptors, range-filtered milestone projection, `2.5%` proximity clustering (`+N` badges), and distinct `createElementNS` SVG milestone glyphs, wired into `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css` alongside per-project persisted `Color by` controls, interactive milestone pin/cluster inspection, and waiting/bottleneck row and Inspector badges, verified by `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs`.

Rules:

- Keep `assets/work-dashboard/timeline-overlays.js` pure and zero-DOM at import time with zero DOM HTML sinks or inline `style` attributes, creating all milestone marker glyphs via `createElementNS`.
- Preserve `var(--amber)` waiting tails, `var(--merged)` merge-cap / `PR #N` pills, and `var(--violet)` ad-hoc sessions (under `Color by: Plan`) across all `Color by` modes, canonicalizing plan keys via `normalizePlanKey()` across `Color by: Plan` and `projectMilestonesForRange()`.
- Keep every milestone pin button tagged with `.tl-pin` inside `.tl-milestone-track` aligned with `.axis-t`, and scope milestone drill-down inspection strictly to the active project's loaded plans and slices.

### Slice 4: Concurrency sparkline, drag-to-zoom, live `Now` line, and synthetic showcase

- **Status:** merged in #226
- **Merge:** on green
- **Depends on:** Slice 2

Added the SVG concurrency sparkline, pointer and keyboard zoom, per-project window persistence, historical end ticks and live Now marker in both Timeline layouts. Extended the synthetic dashboard, documentation and behavior tests.

Rules:

- Count the maximum simultaneous verified intervals in each half-open bucket, respecting the plan and merged filters.
- Start a brush only on the axis or a row track after six pixels of horizontal travel. Preserve nested control clicks and suppress the click following a drag.
- Keep custom windows fixed across polls. Advance the live axis independently of observation evidence, anchor static snapshots to their observation time, and remove the clock and listeners on panel teardown.

### Slice 5: Follow-up fixes for Timeline v2 zoom, drag Escape, live update, and pill width

- **Status:** superseded by [timeline-redesign/4](timeline-redesign.md#slice-4-timeline-header-live-and-grid-layer)

Replaced on Dec 19, 2026 by the redesign's header slice, which removes the zoom buttons and carries the fixes that still apply.

**Outcome** Fix the post-merge defects reported by the Claude Opus 5.5 cross-provider review of `timeline-v2/4` in PR #226 (`Review: timeline-v2/4`, Dec 18, 2026) so zooming out preserves the viewed window, `Escape` mid-drag suppresses row selection, live `update()` refreshes do not discard active drags, and completed-plan `Complete · M/T merged` pills are not truncated on desktop.

The slice covers:

- Preserving the zoomed window when zooming out (`-`) after the live preset has moved past the saved custom range (`assets/work-dashboard/timeline-view.js`), instead of clamping to the newer preset window ("Zoom out can jump to a different time", PR #226 review).
- Arming the one-shot post-drag click guard when `Escape` cancels an active `>= 6px` drag in `assets/work-dashboard/timeline-zoom.js` (and avoiding resetting an existing zoom on the same `Escape` press) so releasing over a row never fires `selectTask` ("Pressing Escape mid-drag still selects the row", PR #226 review).
- Deferring or preserving an active brush across live `update()` refreshes in `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-zoom.js` so a 60-second poll does not discard a drag in progress ("A live refresh discards a drag in progress", PR #226 review).
- Widening the desktop `.tl-status` column or adjusting `.tl-status` `max-width` in `assets/work-dashboard/timeline-view.css` so `Complete · M/T merged` pills are not truncated on viewports `>= 641px` ("The completed-plan pill is now cut off on desktop", PR #226 review).
- Restoring keyboard focus cleanly when `+`, `-`, `Reset zoom`, or `Jump to Now ->` disables or disappears, replacing `"Outside Zoomed"` with `"Outside this window"`, and guarding `Escape` handling when closing the mobile inspector sheet.

**Verify** `tests/timeline-view.test.mjs` verifies zoom-out containment after clock advancement, `Escape` mid-drag click suppression, `update()` mid-drag brush preservation, non-truncated `Complete · M/T merged` pill layout at `>= 641px`, and focus retention across zoom controls.

## Considered and set aside

- **Keeping completed/merged items solely in `--dim` gray under a collapsed history accordion:** Set aside because merged plans and slices became visually indistinguishable from stale or inactive rows and disappeared from the default view.
- **Keeping a task-only flat list with `↳ sliceRef` jump buttons:** Set aside because it hid multi-day plan/slice progress, phase transitions (`implementation -> review -> waiting/testing -> merged`), and bottleneck wait times behind flat assignment rows.
- **Querying GitHub API (`gh`) from the dashboard server for PR merge, PR open, and CI timestamps:** Rejected because Upshot's dashboard helpers and loopback server must remain strictly offline with zero outbound network requests and zero non-Git external CLI invocations (`PRIVACY.md`, `tests/out_of_box.py`). Using local read-only Git history for `authorizedAt`/`startedAt`/`mergedAt`/`completedAt` plus optional sanitized observation/overlay timestamps for `prOpenedAt`/`ciGreenAt` stays 100% offline and host-agnostic.
- **Adding new timestamp fields to `docs/plans/<plan>.md` Markdown syntax:** Rejected because Upshot 3.0 preserves full compatibility with Upshot 2.0 plans (`docs/contributing.md#plan-compatibility`) without requiring plan edits or schema migrations. Deriving timestamps from Git history and `authorizedOn` works on every existing repository immediately.
- **Importing a charting or timeline library:** Rejected because Upshot ships zero runtime dependencies and stages plain browser ES modules directly under strict zero-`'unsafe-inline'` CSP.

## Risks

- **Windows latency from Git history scans during 60-second live `/api/snapshot` polls:** Running per-file `git log` subprocesses across 20+ plans would add noticeable polling latency on Windows. Slice 1 mitigates this by scanning all top-level `docs/plans/*.md` files in a bounded two-step plumbing pass (`git log --first-parent --max-count=500 --raw -z` + one batched `git cat-file --batch`) with a 3-second timeout, blob/byte caps, and an in-memory cache keyed by `(canonicalRoot, commitOid)` so unchanged commits incur zero Git overhead.
- **Shallow clones, squashed history, unmerged feature branches, or missing observation records:** Repositories cloned with `--depth 1`, checkouts on feature branches ahead of the default branch, dirty working trees, or older plans merged before observations existed will lack verified timestamps. Slices 1–3 never fabricate missing timestamps: history anchors strictly to verified default-branch commits, `mergePr` still populates from `slice.prs`, `authorizedAt` falls back to `authorizedOn`, merged slices without an earlier start render crisp point-in-time merge-cap + `PR #N` pills, unobserved history never triggers false bottleneck badges, and milestone pins render only verified events.
- **Visual clutter on dense multi-plan timelines or narrow mobile screens:** Adding `By Plan | Flat`, `Show merged`, `Color by`, sparkline, milestone pins, and zoom controls risks crowding the toolbar and axis. Slice 2 groups controls cleanly with responsive wrapping, Slice 3 clusters nearby milestone pins (`<= 2.5%` proximity) into `+N` badges, and Slices 2–4 keep collapsible plan/slice defaults and `@media (max-width: 640px)` touch targets verified in tests.
- **Drag-to-zoom interfering with row selection or leaking listeners/timers:** Because `.gantt` tracks sit inside `<button class="t-row">` (and Plan/Slice row buttons), naive button-ancestor rejection would disable track zoom while naive dragging would trigger row selection on release. Slice 4 scopes drag initiation strictly to `.axis-t` / `.gantt` (excluding nested interactive controls like milestone pins), enforces a `>= 6px` drag threshold before entering brush mode, suppresses the single post-drag synthetic `click` in capture phase so ancestor row buttons do not fire after a drag, and removes all document listeners and live `Now` intervals in `destroy()`.
- **Wave 3 merge coordination on `timeline-view.js` / `timeline-view.css`:** Slices 3 and 4 can start together once Slice 2 merges; keeping Slice 3's logic in `timeline-overlays.js` and Slice 4's logic in `timeline-zoom.js` minimizes shared edits in `timeline-view.js` to small hookup points that Build merges in order.
