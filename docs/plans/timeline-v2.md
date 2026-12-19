# Timeline v2

**Status:** proposed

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

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/217 (2f66564612e38fef7c6ae6dfe45702fe25bc1e6c) on Dec 18, 2026.

**Outcome** The Command Center Timeline tab displays merged plans and merged slices with unmistakable `--merged` orchid-magenta coloring, merge-cap/`PR #N` slice pills, and full-span plan rollup bars, organizes work into a collapsible `Plan -> Slice -> Session/Task` hierarchy with multi-segment slice phase bars (`implementation -> review -> waiting/testing -> merged`) and waiting/bottleneck tails, keeps unlinked ad-hoc sessions visible in a pinned group under `All plans`, fixes `.md` plan-filter matching, exports verified concurrency interval collection for Slice 4, and adds `Show merged` and `By Plan | Flat` toggles—delivering the first useful milestone.

**Changes for members** Opening the Timeline tab on a project with plans now shows collapsible plan rollup rows and individual slices with unmistakable orchid-magenta merged bars, `PR #N` merge pills on merged slices, multi-segment phase bars (implementation, review, waiting/testing tail, merged), pinned ad-hoc sessions under `All plans`, a `Show merged` toggle, a `By Plan | Flat` view switcher, and inline right-rail inspection for plans and slices without leaving the Timeline tab.

This slice depends on Slice 1 because `timeline-model.js`, plan rollup bars, multi-segment slice phase geometry, and end-to-end Timeline tests consume Slice 1's `plan.state`, `plan.startedAt`, `plan.completedAt`, `slice.authorizedAt`, `slice.startedAt`, `slice.mergedAt`, and `slice.mergePr` fields produced by `buildDashboardSnapshot()`.

The slice covers:

- Defining the dedicated merged color tokens (`--merged: #e078f4`, `--merged-bg: rgba(224, 120, 244, 0.14)`, `--merged-border: rgba(224, 120, 244, 0.38)`) on `.upshot-work` in `assets/work-dashboard/work-view.css` (with fallbacks in `timeline-view.css`) and adding `sliceToneColor()` / `planToneColor()` helpers in `assets/work-dashboard/work-model.js` (Decision 1).
- Updating `setInspector(node)` in `assets/work-dashboard/work-view.js` to open the mobile inspector sheet (`state.mobileInspectorOpen = true`) when given a non-null node so tapping Plan or Slice rows on narrow viewports displays details cleanly.
- Adding pure zero-DOM `assets/work-dashboard/timeline-model.js` (auto-staged by `stage.mjs`) implementing:
  - `normalizePlanKey(planIdOrRef)` to canonicalize `alpha.md`, `alpha`, and `alpha/1` to `alpha`, wired into `timeline-view.js`'s `filterTasksByPlan()` as well as the hierarchy builder so real `.md` topbar plan filters and extensionless synthetic filters both match reliably.
  - `buildTimelineHierarchy(project, { planFilter, showMerged })` for Decision 2: collapsible `Plan -> Slice -> Session/Task` groups ordered active-first then open then merged by recency. Ad-hoc `kind: "session"` tasks are never nested under plans or slices (even if `sliceRef` is set, matching `ad-hoc-activity/5`): under `planFilter === 'all'`, they render in a pinned `Ad-hoc sessions` group (and other unlinked non-session tasks in `Unlinked tasks`, never rendering cross-project jump links when `sliceRef` is absent from the active project's loaded slices); under `planFilter !== 'all'`, both `By Plan` and `Flat` modes isolate to the selected plan, hiding sessions and unlinked tasks and showing the existing `.tl-note` hidden-sessions banner (`switch to All plans to view`).
  - Full-span plan rollup bar geometry (`computePlanRollup`) colored `--merged` when complete (`plan.state === 'complete'`, or at least one `merged` slice with every non-`not kept`/non-`superseded` slice `merged`), `--mint` when active, or `--dim` when proposed/idle, pairing complete plan bars with a geometric completion/merge-cap marker and `Complete` / `merged/total` pill (never fabricating a plan-level `PR #N`) (Decision 1).
  - Shared verified interval resolver `resolveTaskInterval(task, project, observedAt)` (matching `computeBarGeometry` rules: requires valid `startedAt`; ends at `endedAt` if `>= startedAt`, else `observedAt` for `evidence === 'current'`, `taskObservedAt` for `stale`, or omitted for `unverified`) and `collectConcurrencyIntervals(project, { planFilter, showMerged, observedAt })` (respecting `planFilter` and `showMerged`, independent of accordion collapse state, including verified historical `completed`/`failed`/`cancelled` intervals plus active `current`/`stale` intervals and excluding `unverified`/untimed tasks) so Slice 4's sparkline consumes one verified interval contract.
  - Multi-segment slice phase bars (`computeSliceSegments`) built strictly from `resolveTaskInterval()` on non-session tasks linked to the slice (Decisions 1, 2, 3):
    - Classify `failed`/`cancelled` intervals as `failed` (`--rose`), Review role as `review` (`--sky`), and other work as `implementation` (`--mint`); merge same-phase overlaps and split cross-phase overlaps deterministically (`review > implementation > failed`), computing `activeWorkMs` as the disjoint union of non-failed intervals.
    - Emit a `waiting` segment (`--amber` hatched/dashed) only when the slice has at least one `completed` linked task, no active linked task after `lastCompletedEndMs`, and a verified end anchor (`mergedAt > lastCompletedEndMs` for merged slices, or `observedMs > lastCompletedEndMs` when assignment evidence is current—never from stale, unverified, or absent observations and never after a `failed`/`cancelled` terminal stop); set `isBottleneck` when verified `waitingMs >= 15m` or (`activeWorkMs > 0 && waitingMs > activeWorkMs`).
    - For `merged` slices: when task phase segments exist, render those segments (plus any verified waiting tail ending at `mergedAt`) terminated by the `--merged` merge-cap marker and `PR #N` pill at `mergedAt` (never emitting a zero-width or post-merge phantom span); when no task phase segments exist and `startedAt < mergedAt`, render a `--merged` work span `[startedAt, mergedAt]` ending with the merge-cap marker + `PR #N` pill at `mergedAt`; when `startedAt` is absent, render a point-in-time merge-cap + `PR #N` pill at `mergedAt`; when `mergedAt` is null, render an untimed merged badge.
  - Extending `computeTimelineRange(tasks, observedAt, rangeKey, options?)` to include visible plan/slice lifecycle timestamps in `All` (preserving the 30-day cap, 30m untimed fallback, and 3-argument backwards compatibility) and exposing `observedMs` and `isZoomed` plus optional `customRange` and `nowMs` support on `rangeInfo` so Slices 3 and 4 plug into one axis contract.
- Upgrading `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Add `By Plan | Flat` segmented view toggle (defaulting to `By Plan` when loaded plans exist and falling back to `Flat` when a project has no plans) and `Show merged` filter toggle (defaulting to `true`, with a one-click prompt when a merged plan is selected in the topbar while `Show merged` is off) (Decisions 1, 2).
  - Render collapsible Plan and Slice rows with accessible `aria-expanded` toggles, persisting `viewMode`, `showMerged`, expanded plan/slice sets, range, timezone, focus, and scroll per project in `projectViewStateCache` across 60-second `update()` refreshes.
  - Render Plan and Slice inspection cards into Shell C's docked right rail via `host.shell.setInspector(node)` (displaying lifecycle timestamps, phase/waiting durations, `https://github.com`-validated PR links, and an explicit `"Open slice in List →"` button calling `host.shell.selectSlice(ref)`), while Task/Session clicks keep calling `host.shell.selectTask(task)`.
  - Preserve all existing exported helpers in `timeline-view.js`, keep `Flat` mode intact (with `.md` plan-filter fix), keep responsive `@media (max-width: 640px)` layout clean, and enforce zero DOM HTML sinks and zero inline `style` attributes across all dashboard `.js` files.
- Updating `assets/work-dashboard/README.md` with `timeline-model.js` and the Timeline v2 asset overview.

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- Complete/merged plans render with `var(--merged)`, geometric completion markers, and `Complete` / `merged/total` pills (no fabricated plan `PR #N`), merged slices render with `var(--merged)`, merge-cap markers, and `PR #N` pills, and toggling `Show merged` hides/reveals merged plans and slices cleanly.
- `By Plan` renders collapsible `Plan -> Slice -> Session/Task` rows, pinned `Ad-hoc sessions` under `All plans`, hidden-session banner under both `.md` (`release-24.md`) and extensionless (`release-24`) `planFilter` in both `By Plan` and `Flat` modes, and `Flat` preserves existing active-first + collapsible history behavior.
- `computeSliceSegments()` resolves overlapping phases deterministically, renders `failed`/`cancelled` segments in `--rose`, honors `current`/`stale`/`unverified` task end rules, never flags unobserved history or failed stops as waiting/bottlenecks, and terminates merged bars cleanly at `mergedAt` without zero-width spans; `collectConcurrencyIntervals()` honors `planFilter`/`showMerged`, stays collapse-independent, includes historical intervals, and excludes `unverified` tasks.
- Clicking a Plan or Slice row updates Shell C's Inspector via `setInspector` without leaving Timeline (and opens the mobile inspector sheet), while `Open slice in List →` calls `selectSlice`; live `update()` preserves collapse state, view mode, `Show merged`, focus, and scroll.
- Static CSP/DOM-sink scan passes on `timeline-model.js` and `timeline-view.js`, and all checks in `docs/contributing.md#validate` pass.

### Slice 3: `Color by: Status | Model | Plan` switcher and time-axis milestone pins

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/217 (2f66564612e38fef7c6ae6dfe45702fe25bc1e6c) on Dec 18, 2026.

**Outcome** Members can switch Timeline bar coloring between `Status`, `Model`, and `Plan` with a dynamic compact legend, inspect clustered milestone pins (`PR opened`, `CI green`, `PR merged`, `plan finished`) directly on the time axis, and spot waiting/bottleneck tails at a glance.

**Changes for members** The Timeline toolbar gains a `Color by: Status | Model | Plan` switcher with an inline color legend, the time axis displays interactive milestone pins (`PR opened`, `CI green`, `PR merged`, `Plan finished`) that open slice/plan details on click, and stalled slices surface clear waiting/bottleneck badges.

This slice depends on Slice 1 (consumes `project.milestones[]`) and Slice 2 (consumes `timeline-model.js` including `normalizePlanKey`, the `--merged` palette, and the v2 hierarchical Timeline rows and axis wrapper). It has no dependency on Slice 4 and can run in parallel with Slice 4 once Slice 2 merges.

The slice covers:

- Adding pure zero-DOM `assets/work-dashboard/timeline-overlays.js` (auto-staged by `stage.mjs`) implementing Decision 3's color modes and milestone pins:
  - `resolveColorMode()` and bar/segment color resolvers for `Status | Model | Plan`:
    - `Status` (default): semantic lifecycle and phase colors (`--mint` Implementation, `--sky` Review, `--amber` Waiting/Bottleneck & Stale, `--merged` Merged, `--violet` Ad-hoc Session, `--rose` Failed/Cancelled).
    - `Model`: deterministic high-contrast palette keyed by normalized model (`formatModelName` / `inferProvider`) across tasks and slice implementation/review segments, keeping waiting tails (`--amber`) and merge-cap / `PR #N` pills (`--merged`) recognizable.
    - `Plan`: deterministic per-plan palette keyed via `normalizePlanKey()` across loaded plans in both `By Plan` and `Flat` modes while keeping unlinked ad-hoc sessions in `--violet`.
    - Compact legend descriptor returning the active swatches for the current mode and visible items.
  - `projectMilestonesForRange(milestones, rangeInfo, { planFilter, showMerged })` and `clusterMilestones(pins, { thresholdPct: 2.5 })`:
    - Filter verified `project.milestones[]` by active `planFilter` (normalized via `normalizePlanKey()` so `alpha.md` and `alpha` match identically), `showMerged` (hiding `pr-merged` and `plan-finished` pins when `showMerged` is off), and `[rangeInfo.startMs, rangeInfo.endMs]`.
    - Assign distinct accessible `createElementNS` SVG marker glyphs and colors for each kind (`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`) so color is never the sole cue.
    - Collapse dense pins within `2.5%` axis proximity into an accessible cluster badge (`+N`) listing all constituent milestones on hover/click.
- Wiring `timeline-overlays.js` into `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Add the `Color by: Status | Model | Plan` segmented control (persisted per project in `projectViewStateCache` with focus restoration) and compact swatch legend.
  - Render the milestone pin strip aligned with `.axis-t` above the timeline rows; clicking a pin or cluster inspects the linked slice, plan, or milestone cluster in Shell C's docked Inspector via `host.shell.setInspector(node)`.
  - Surface concise waiting/bottleneck badges and waiting duration readouts on slice rows and Inspector cards whenever `computeSliceSegments()` flags `isBottleneck`.
  - Keep all code free of DOM HTML sinks and inline `style` attributes.

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- Switching `Color by` across `Status`, `Model`, and `Plan` recolors bars and updates the legend deterministically (matching `.md` and extensionless plan keys) while preserving waiting-tail and merge-cap cues and persisting across `update()`.
- All four milestone kinds (`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`) render at accurate axis percentages, respect `.md` and extensionless `planFilter` plus `showMerged`, cluster cleanly when within `2.5%`, and open inspection details on click.
- Bottleneck slice rows display waiting badges and durations accurately.
- Static CSP/DOM-sink scan passes on `timeline-overlays.js`, and all checks in `docs/contributing.md#validate` pass.

### Slice 4: Concurrency sparkline, drag-to-zoom, live `Now` line, and synthetic showcase

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 2

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/217 (2f66564612e38fef7c6ae6dfe45702fe25bc1e6c) on Dec 18, 2026.

**Outcome** The Timeline tab renders a pure-SVG concurrency/parallelism sparkline aligned above the Gantt column, supports pointer drag-to-zoom and accessible keyboard zoom controls whose custom window persists across live polls, draws a vertical live `Now` line across the chart with accurate zoomed-axis end ticks, and updates the synthetic fixture, dashboard documentation, and behavior scenarios.

**Changes for members** Members see a concurrency/parallelism sparkline with peak active count above the timeline rows, can drag across the axis or track (or use `+` / `-` / `Reset zoom` controls) to zoom into any time slice without live refreshes resetting their viewport or triggering row selection, and see a vertical `Now` marker tracking the current observation or live clock.

This slice depends on Slice 2's `timeline-model.js` (`rangeInfo` / `customRange` / `nowMs` contract and `collectConcurrencyIntervals()`) and `.tl-panel` layout. It has no dependency on Slice 3 and can run in parallel with Slice 3 once Slice 2 merges.

The slice covers:

- Adding pure zero-DOM `assets/work-dashboard/timeline-zoom.js` (auto-staged by `stage.mjs`) implementing Decision 3's sparkline, zoom engine, and `Now` indicator:
  - `computeConcurrencySeries(intervals, rangeInfo, { buckets: 48 })` and `renderConcurrencySparkline(doc, series)`: consume Slice 2's `collectConcurrencyIntervals()` output, computing exact sweep-line maximum simultaneous overlapping intervals within each bucket `[bStart, bEnd)` (so sequential non-overlapping tasks within a wide bucket never inflate concurrency) plus overall `peak` and `peakAt`, rendering a compact stepped-area SVG sparkline strictly via `createElementNS` (zero DOM HTML sinks, zero inline style attributes) aligned over the Gantt column with a `Peak N` label and accessible `aria-label`.
  - `computeZoomWindow(rangeInfo, startPct, endPct, { minDurationMs: 60_000 })` and pointer/keyboard drag-to-zoom controller:
    - Initiate drag (`pointerdown` -> `pointermove` -> `pointerup` / `pointercancel`) only on `.axis-t` or `.gantt` (ignoring nested interactive controls inside them such as milestone pins `.tl-pin`, while allowing `.gantt` tracks inside `<button class="t-row">` and Plan/Slice row buttons). Stay passive below `6px` horizontal travel so plain clicks select rows reliably; once `>= 6px` travel enters brush mode, draw the rubber-band overlay (`--zx`, `--zw`), commit `customRange = { startMs, endMs }` on release, and suppress the resulting synthetic `click` on ancestor row buttons via a one-shot capture-phase click guard.
    - Accessible `+` / `-` zoom buttons, `Reset zoom` pill, double-click axis reset, and `Escape` key reset; clicking a preset range button (`30m · 2h · 6h · 24h · All`) clears `customRange`, while live 60-second `update()` refreshes preserve `customRange` in `projectViewStateCache`.
  - `computeNowLinePosition(rangeInfo, nowMs)`:
    - In unzoomed live mode (`state.apiAvailable === true && !customRange`), tick cleanly on a timer and advance the unzoomed window right edge via `computeTimelineRange(..., { nowMs: Math.max(observedMs, liveClockMs) })` so the live `Now` line stays visible at the live edge between 60-second polls (while static/synthetic snapshots remain anchored to `snapshot.observedAt`), with guaranteed `clearInterval` and listener teardown in `destroy()`.
    - When zoomed (`rangeInfo.isZoomed === true`), position `Now` inside `[rangeInfo.startMs, rangeInfo.endMs]` if visible, or hide the line and show `"Jump to Now →"` when zoomed into history (`nowMs > rangeInfo.endMs`, never showing `"Jump to Now →"` in unzoomed live mode).
- Updating `formatAxisTicks(rangeInfo, timeZoneMode, opts)` in `assets/work-dashboard/timeline-view.js` so that when `rangeInfo.isZoomed` is true, the final tick formats `rangeInfo.endMs` as a timestamp instead of unconditionally outputting `'Now'` (preserving `'Now'` at the final tick for all unzoomed ranges).
- Wiring `timeline-zoom.js` into `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css` (aligned sparkline row, rubber-band overlay, zoom toolbar pill, and vertical `.tl-now-line` spanning sparkline, axis, and rows without blocking pointer clicks).
- Updating `tests/fixtures/work-dashboard.json` (adding realistic synthetic plan/slice lifecycle timestamps and milestones for generic `Atlas`/`Grove`/`Relay` projects while keeping existing fixture fields and assertions intact), `docs/work-dashboard.md` (documenting Timeline v2 controls, merged coloring, hierarchy, milestones, sparkline, and zoom), `assets/work-dashboard/README.md`, and `tests/scenarios.md` (adding a Timeline v2 behavior scenario).

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- `computeConcurrencySeries` accurately counts maximum simultaneous overlapping intervals per bucket (distinguishing concurrent tasks from sequential tasks in the same bucket) and reports `peak`; SVG sparkline uses `createElementNS` with zero HTML sinks.
- Drag-to-zoom starting on `.gantt` inside `<button class="t-row">` commits zoom (`>= 1m` clamp) without invoking `selectTask`, while `< 6px` clicks on `.gantt` or row labels invoke `selectTask` without zooming; custom window updates `rangeInfo.isZoomed`, persists across live `update()` polls, and resets via `Reset zoom`, preset range click, or `Escape`; `destroy()` removes timers and listeners cleanly.
- Live unzoomed `Now` line stays visible as the live clock advances past `snapshot.observedAt` (without falsely showing `"Jump to Now →"`), while historical zoom replaces the final `'Now'` axis tick with the formatted `rangeInfo.endMs` timestamp and shows `"Jump to Now →"`.
- Static CSP/DOM-sink scan passes on `timeline-zoom.js`, `tests/fixtures/work-dashboard.json` validates cleanly, and all checks in `docs/contributing.md#validate` pass.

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
