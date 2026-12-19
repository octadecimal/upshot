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

## Proposed design conventions

- **Dedicated merged palette tokens:** Define semantic merged color tokens on `.upshot-work` in `assets/work-dashboard/work-view.css` (with matching `var(--merged, #e078f4)` fallbacks in `assets/work-dashboard/timeline-view.css`):
  - `--merged: #e078f4` (vivid orchid-magenta, >7.5:1 contrast on `#161e28` and >8.6:1 on `#0b0f14`, clearly distinct from `--mint` `#5ce1b0` implementation green, `--sky` `#7cb6ff` review blue, `--violet` `#b99cff` ad-hoc session lavender, `--amber` `#f7b96b` waiting/stale gold, `--rose` `#f57e8a` failed/cancelled coral, and `--dim` `#6f7f91` gray)
  - `--merged-bg: rgba(224, 120, 244, 0.14)`
  - `--merged-border: rgba(224, 120, 244, 0.38)`
  - Pair every merged bar with a geometric merge-cap marker and `PR #N` pill so color is never the sole status cue.
- **Historical lifecycle timestamp derivation (offline, truthful, zero fabrication):** Derive plan and slice timestamps in a new read-only Git helper `tools/dashboard/plan-history.mjs` using a single bounded `git log --first-parent` diff pass over top-level `docs/plans/*.md` anchored at the exact commit OID from which plans were loaded (`defaultOid` when reading a remote-tracking ref, else `headOid`), cached in memory by `(canonicalRoot, commitOid)` so repeat 60-second `/api/snapshot` polls avoid re-scanning unchanged commits:
  - `slice.authorizedAt`: earliest first-parent commit ISO 8601 committer timestamp (`%cI`) adding `- **Status:** authorized on ...`, falling back to UTC midnight parsed from the slice's current `authorizedOn` (`"Mon D, YYYY"`) when Git history is absent, shallow, or truncated.
  - `slice.startedAt`: earliest verified timestamp across linked observation tasks' `startedAt` and the earliest first-parent commit `%cI` adding `- **Status:** in progress` (`null` when neither exists; never fabricated from `mergedAt`).
  - `slice.mergedAt`: latest first-parent commit `%cI` adding `- **Status:** merged in #N` (`null` when absent from Git history).
  - `slice.mergePr`: primary/latest integer PR number from `slice.prs` whenever the slice state is `merged` (populated even when Git history is absent or shallow; `null` otherwise).
  - `plan.startedAt` / `plan.completedAt`: earliest of plan creation commit `%cI`, slice `authorizedAt`/`startedAt`, or linked task `startedAt`; `completedAt` from the commit `%cI` adding `**Status:** complete`, falling back to the latest slice `mergedAt` when `plan.state === 'complete'` or all non-dropped/non-superseded slices are `merged` with timestamps.
  - Optional `prOpenedAt` / `ciGreenAt` timestamps accepted on observation and overlay assignments (`tools/dashboard/observations.mjs`, `tools/dashboard/stage.mjs`) and projected alongside `pr-merged` and `plan-finished` into a chronological `project.milestones[]` list, omitting any milestone without a verified timestamp.
- **Modular zero-dependency browser assets:** Keep `timeline-view.js` maintainable and avoid merge bottlenecks by organizing Timeline v2 into cohesive regular single-link ES modules under `assets/work-dashboard/` (auto-staged by `tools/dashboard/stage.mjs`): `timeline-model.js` (Slice 2), `timeline-overlays.js` (Slice 3), and `timeline-zoom.js` (Slice 4), while keeping `assets/work-dashboard/slice-view.js` strictly untouched (zero-import, zero-`fetch`, free of `</script` literals) and enforcing the zero-DOM-HTML-sink / zero-inline-style CSP ban across every `.js` file under `assets/work-dashboard/`.

## Boundaries

- Every new helper under `tools/` is registered in `HELPERS` in `tests/out_of_box.py` (`"plan tools"` step), imports only `node:` built-ins or relative modules, runs only local read-only Git commands with offline hardening flags (`GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`, `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`, `-c diff.external=`, disabled filters, `windowsHide: true`, bounded count/timeout/buffer), and makes zero outbound network requests.
- `assets/work-dashboard/slice-view.js` remains strictly zero-import, zero-`fetch`, free of `</script` literals, and callable as `mountSliceView(root, snapshot)` for standalone `upshot dashboard slices`.
- Every `.js` file under `assets/work-dashboard/` stays free of DOM HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`) and inline `style` attributes (`setAttribute('style', ...)`, `<style`), using `createElement` / `createElementNS` and CSSOM `style.setProperty(...)` under strict zero-`'unsafe-inline'` CSP.
- Preserve the frozen Shell C panel host contract (`ready === true` and `mountPanel(container, state, host) -> { update, destroy }`) and all existing exported helper signatures in `assets/work-dashboard/timeline-view.js`.
- `PRIVACY.md` (with its `Last changed` date) is updated in Slice 1 because Slice 1 introduces `tools/dashboard/plan-history.mjs` and extends `plan-source.mjs`, `slice-browser.mjs`, `observations.mjs`, `stage.mjs`, and `snapshot.mjs`. Slices 2, 3, and 4 touch only browser assets, fixtures, tests, and user docs and make no server, helper, or privacy-boundary changes.
- Shipped files never name a project that uses Upshot; synthetic fixtures and tests use generic names (`Atlas`, `Grove`, `Relay`).

## Parallel start and integration

- **First useful milestone (Waves 1–2):** Slice 1 followed by Slice 2 delivers snapshot plan/slice lifecycle timestamps, unmistakable `--merged` coloring with merge-cap/`PR #N` pills and full-span plan rollup bars, the collapsible `Plan -> Slice -> Session/Task` hierarchy with pinned ad-hoc sessions, multi-segment slice bars with waiting/bottleneck tails, and the `Show merged` and `By Plan | Flat` toggles.
- **Wave 1 (starts immediately):** Slice 1 has no prerequisites and owns the offline Git history helper, snapshot/observation lifecycle fields, `project.milestones[]`, `PRIVACY.md`, `tests/out_of_box.py`, and `tests/plan-history.test.mjs`.
- **Wave 2 (starts once Slice 1 merges):** Slice 2 depends on Slice 1's snapshot contract (`plan.state`, `plan.startedAt`, `plan.completedAt`, `slice.authorizedAt`, `slice.startedAt`, `slice.mergedAt`, `slice.mergePr`) so the Timeline v2 model, merged styling, hierarchy, and end-to-end tests verify against real `buildDashboardSnapshot()` output.
- **Wave 3 (can start together once Slice 2 merges):** Slice 3 (`Color by: Status | Model | Plan` switcher and time-axis milestone pins in `timeline-overlays.js`) and Slice 4 (concurrency/parallelism sparkline, drag-to-zoom, live `Now` line in `timeline-zoom.js`, plus synthetic fixture and docs/scenario updates) have no dependency on each other and can start in parallel once Slice 2 establishes `timeline-model.js`'s `rangeInfo` / `customRange` contract and `.tl-panel` layout.
- **Shared-surface ownership and merge order:**
  - `assets/work-dashboard/timeline-view.js` and `timeline-view.css`: Slice 2 builds the v2 hierarchical layout and toolbar slots; Slice 3 wires the `Color by` control, legend, and milestone pin strip; Slice 4 wires the sparkline strip, drag-to-zoom overlay, and live `Now` line. Build orders the Wave 3 merges so the second PR cleanly reconciles the small hookup points and confirms zoomed milestone pins align with the zoomed axis.
  - Cross-plan coordination with proposed (not-in-flight) `dashboard-freshness/2`: Slice 2 scopes slice-jump links strictly to slices present in the active project's loaded plans (never jumping across projects), matching `dashboard-freshness/2`'s safety requirement so either order merges cleanly.
- **End-to-end verification:** After all four slices merge, build a snapshot for a temporary Git repository containing a complete merged plan (multi-slice with `merged in #N` commits), an active plan with implementation + review + waiting/testing gaps, an active unbound ad-hoc session, and optional `prOpenedAt`/`ciGreenAt` milestones, plus a shallow/non-Git repo fallback. Confirm unmistakable `--merged` coloring, collapsible `Plan -> Slice -> Session/Task` hierarchy, pinned ad-hoc sessions, `Show merged` and `By Plan | Flat` toggles, `Color by: Status | Model | Plan`, clustered milestone pins, concurrency sparkline, drag-to-zoom with persistent custom window across live `update()` polls, live `Now` line, zero DOM HTML sinks, zero path/author/commit-message leakage, and full pass of `docs/contributing.md#validate`.

## Slices

### Slice 1: Snapshot plan and slice lifecycle timestamps, Git history derivation, and milestone evidence

- **Status:** proposed

**Outcome** Dashboard snapshots include truthful, offline-derived plan and slice lifecycle timestamps (`plan.state`, `plan.startedAt`, `plan.completedAt`, `slice.authorizedAt`, `slice.startedAt`, `slice.mergedAt`, `slice.mergePr`) and chronological `project.milestones[]` records (`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`), with graceful fallback when Git history is absent, shallow, or truncated.

**Changes for members** `upshot dashboard snapshot` JSON and live `/api/snapshot` responses now expose plan and slice lifecycle timestamps and milestones derived passively from local Git history and local observations, with zero network calls or repository writes.

The slice covers:

- Adding `tools/dashboard/plan-history.mjs` (registered in `HELPERS` under `"plan tools"` in `tests/out_of_box.py`) to derive historical lifecycle timestamps for Decision 3:
  - Reuse `tools/dashboard/plan-source.mjs`'s hardened read-only Git plumbing (`sanitizedGitEnv`, `BASE_GIT_ARGS`, `resolveDisabledFilterConfigArgs`, `windowsHide: true`, `-c diff.external=`, `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`), rejecting non-local/UNC paths and failing closed on filter-config errors.
  - Run a single bounded `git log --first-parent --max-count=500 -p -U4` pass scoped to `:(glob)docs/plans/*.md` anchored at the loaded `commitOid` (with 3 s timeout and 16 MiB `maxBuffer`), reading only `%H` and `%cI` ISO 8601 committer timestamps and status-line diff transitions (never commit messages, author names, emails, or local paths).
  - Extract per-plan `createdAt` and `completedAt` (hunks adding `**Status:** complete` near the top of the plan) and per-slice `authorizedAt`, `startedAt`, and `mergedAt` (hunks adding `- **Status:** authorized on ...`, `in progress`, or `merged in #N` under a recognized `### Slice <id>` / `### <n>.` heading).
  - Cache parsed history in a bounded in-memory LRU map (`MAX_HISTORY_CACHE = 32`) keyed by `${canonicalRoot}::${commitOid}` so repeat 60-second `/api/snapshot` polls perform zero Git subprocesses when the commit has not changed, and degrade cleanly to empty history on non-Git roots, shallow clones, partial clones with missing blobs, or timeouts.
- Updating `tools/dashboard/plan-source.mjs` so `loadProjectPlans()` returns `commitOid` (the resolved `defaultOid` when reading from a remote-tracking ref, or `headOid` when reading the working tree, else `null`) alongside `{ loaded, sources }`.
- Updating `tools/dashboard/slice-browser.mjs`'s `buildSliceSnapshot()` (backwards-compatibly so standalone `upshot dashboard slices` and zero-import `slice-view.js` stay unchanged):
  - Emit `state` (from `parsePlans()`), `startedAt`, and `completedAt` on each plan in `plans[]`.
  - Emit `authorizedAt` (Git history transition falling back to UTC midnight parsed from `authorizedOn` `"Mon D, YYYY"`), `startedAt`, `mergedAt`, and `mergePr` (primary/latest integer PR number from `prs` when `state === 'merged'`, even without Git history; `null` otherwise) on each slice in `slices[]`.
- Extending `tools/dashboard/observations.mjs` (`sanitizeAttempt`) and `tools/dashboard/stage.mjs` (`sanitizeOverlayAssignment`, `sanitizeOverlayProject`) to allowlist optional validated epoch-ms `prOpenedAt` and `ciGreenAt` timestamps (`isTime(value, now)`) and optional display-safe overlay `milestones[]` entries (`kind` in `'pr-opened' | 'ci-green' | 'pr-merged' | 'plan-finished'`, validated timestamp, safe `plan`/`sliceRef`, positive integer `prNumber`, display-safe `label` <= 120 chars).
- Wiring `plan-history.mjs` into `describeProject()` in `tools/dashboard/snapshot.mjs`:
  - Merge earliest verified observation task `startedAt` into `slice.startedAt` (never fabricating a start time when neither Git nor observations recorded one), recompute plan `startedAt`/`completedAt` rollups, propagate `prOpenedAt`/`ciGreenAt` onto projected tasks when present, and emit deduplicated, chronologically sorted `project.milestones[]`.
- Updating `PRIVACY.md` (including its `Last changed` date), `docs/work-dashboard.md`, and `assets/work-dashboard/README.md` to document local read-only Git plan history inspection and the new snapshot fields.
- Adding `tests/plan-history.test.mjs` and wiring it into `tests/out_of_box.py`, `.github/workflows/validate.yml`, and `docs/contributing.md#validate`.

**Verify** `tests/plan-history.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- Temporary Git repo with multi-commit plan creation, slice authorization, `in progress`, `merged in #N` (including multi-PR `#41 and #43`), and `**Status:** complete` produces exact ISO 8601 `authorizedAt`, `startedAt`, `mergedAt`, `mergePr`, `plan.state`, `plan.startedAt`, `plan.completedAt`, and `project.milestones[]`.
- Shallow clone (`--depth 1`), non-Git directory, and unverified/timed-out Git paths degrade gracefully without errors, preserving `authorizedOn` fallback and `mergePr` without fabricating `startedAt` or `mergedAt`.
- Repeat snapshot calls against an unchanged `commitOid` hit the in-memory cache; observations merge earlier `startedAt` and `prOpenedAt`/`ciGreenAt` milestones cleanly; serialized snapshots contain zero commit messages, author emails, or local filesystem paths.
- Standalone `upshot dashboard slices` output and `tests/slice-view.test.mjs` remain green, and all checks in `docs/contributing.md#validate` (including `python tests/out_of_box.py` and `python tests/baseline_lines.py check`) pass.

### Slice 2: Merged color tokens, collapsible `Plan -> Slice -> Session/Task` hierarchy, and multi-segment slice bars

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** The Command Center Timeline tab displays merged plans and merged slices with unmistakable `--merged` orchid-magenta coloring, merge-cap/`PR #N` pills, and full-span plan rollup bars, organizes work into a collapsible `Plan -> Slice -> Session/Task` hierarchy with multi-segment slice phase bars (`implementation -> review -> waiting/testing -> merged`) and waiting/bottleneck tails, keeps unlinked ad-hoc sessions visible in a pinned group, and adds `Show merged` and `By Plan | Flat` toggles—delivering the first useful milestone.

**Changes for members** Opening the Timeline tab on a project with plans now shows collapsible plan rollup rows and individual slices with unmistakable orchid-magenta merged bars, `PR #N` merge pills, multi-segment phase bars (implementation, review, waiting/testing tail, merged), pinned ad-hoc sessions, a `Show merged` toggle, a `By Plan | Flat` view switcher, and inline right-rail inspection for plans and slices without leaving the Timeline tab.

This slice depends on Slice 1 because `timeline-model.js`, plan rollup bars, multi-segment slice phase geometry, and end-to-end Timeline tests consume Slice 1's `plan.state`, `plan.startedAt`, `plan.completedAt`, `slice.authorizedAt`, `slice.startedAt`, `slice.mergedAt`, and `slice.mergePr` fields produced by `buildDashboardSnapshot()`.

The slice covers:

- Defining the dedicated merged color tokens (`--merged: #e078f4`, `--merged-bg: rgba(224, 120, 244, 0.14)`, `--merged-border: rgba(224, 120, 244, 0.38)`) on `.upshot-work` in `assets/work-dashboard/work-view.css` (with fallbacks in `timeline-view.css`) and adding `sliceToneColor()` / `planToneColor()` helpers in `assets/work-dashboard/work-model.js` (Decision 1).
- Updating `setInspector(node)` in `assets/work-dashboard/work-view.js` to open the mobile inspector sheet (`state.mobileInspectorOpen = true`) when given a non-null node so tapping Plan or Slice rows on narrow viewports displays details cleanly.
- Adding pure zero-DOM `assets/work-dashboard/timeline-model.js` (auto-staged by `stage.mjs`) implementing:
  - `buildTimelineHierarchy(project, { planFilter, showMerged })` for Decision 2: collapsible `Plan -> Slice -> Session/Task` groups ordered active-first then open then merged by recency, keeping unlinked ad-hoc `kind: "session"` tasks visible in a pinned `Ad-hoc sessions` group (and other unlinked tasks in an `Unlinked tasks` group, never rendering cross-project jump links when `sliceRef` is absent from the active project's loaded slices).
  - Full-span plan rollup bar geometry (`computePlanRollup`) colored `--merged` when complete, `--mint` when active, or `--dim` when proposed/idle, with `merged/total` progress summary (Decision 1).
  - Multi-segment slice phase bars (`computeSliceSegments`) decomposing each slice into `implementation` (`--mint`), `review` (`--sky`), `waiting` (`--amber` hatched/dashed waiting/bottleneck tail between finished implementation/review and `mergedAt` or `observedAt`, flagging `waitingMs` and `isBottleneck` when waiting >= 15m or exceeds active work), and `merged` (`--merged` span with a merge-cap marker and `PR #N` pill at `mergedAt`, degrading cleanly to a point-in-time merge-cap + `PR #N` pill when a historical merged slice lacks an earlier start, or an untimed merged badge when `mergedAt` is null) (Decisions 1, 2, 3).
  - Extending `computeTimelineRange(tasks, observedAt, rangeKey, options?)` to include visible plan/slice lifecycle timestamps in `All` (preserving the 30-day cap, 30m untimed fallback, and 3-argument backwards compatibility) and exposing `observedMs` and `isZoomed` plus optional `customRange` support on `rangeInfo` so Slices 3 and 4 plug into one axis contract.
- Upgrading `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Add `By Plan | Flat` segmented view toggle (defaulting to `By Plan` when loaded plans exist and falling back to `Flat` when a project has no plans) and `Show merged` filter toggle (defaulting to `true`, with a one-click prompt when a merged plan is selected in the topbar while `Show merged` is off) (Decisions 1, 2).
  - Render collapsible Plan and Slice rows with accessible `aria-expanded` toggles, persisting `viewMode`, `showMerged`, expanded plan/slice sets, range, timezone, focus, and scroll per project in `projectViewStateCache` across 60-second `update()` refreshes.
  - Render Plan and Slice inspection cards into Shell C's docked right rail via `host.shell.setInspector(node)` (displaying lifecycle timestamps, phase/waiting durations, `https://github.com`-validated PR links, and an explicit `"Open slice in List →"` button calling `host.shell.selectSlice(ref)`), while Task/Session clicks keep calling `host.shell.selectTask(task)`.
  - Preserve all existing exported helpers in `timeline-view.js`, keep `Flat` mode intact, keep responsive `@media (max-width: 640px)` layout clean, and enforce zero DOM HTML sinks and zero inline `style` attributes across all dashboard `.js` files.
- Updating `assets/work-dashboard/README.md` with `timeline-model.js` and the Timeline v2 asset overview.

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- Merged plans and slices render with `var(--merged)` (distinct from `var(--mint)` and `var(--dim)`), merge-cap markers, and `PR #N` pills; toggling `Show merged` hides/reveals merged plans and slices cleanly.
- `By Plan` renders collapsible `Plan -> Slice -> Session/Task` rows, pinned `Ad-hoc sessions`, multi-segment slice phase bars (`implementation`, `review`, `waiting`, `merged`) with waiting/bottleneck metadata, and degrades cleanly for untimed or shallow-history merged slices; `Flat` preserves existing active-first + collapsible history behavior.
- Clicking a Plan or Slice row updates Shell C's Inspector via `setInspector` without leaving Timeline (and opens the mobile inspector sheet), while `Open slice in List →` calls `selectSlice`; live `update()` preserves collapse state, view mode, `Show merged`, focus, and scroll.
- Static CSP/DOM-sink scan passes on `timeline-model.js` and `timeline-view.js`, and all checks in `docs/contributing.md#validate` pass.

### Slice 3: `Color by: Status | Model | Plan` switcher and time-axis milestone pins

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

**Outcome** Members can switch Timeline bar coloring between `Status`, `Model`, and `Plan` with a dynamic compact legend, inspect clustered milestone pins (`PR opened`, `CI green`, `PR merged`, `plan finished`) directly on the time axis, and spot waiting/bottleneck tails at a glance.

**Changes for members** The Timeline toolbar gains a `Color by: Status | Model | Plan` switcher with an inline color legend, the time axis displays interactive milestone pins (`PR opened`, `CI green`, `PR merged`, `Plan finished`) that open slice/plan details on click, and stalled slices surface clear waiting/bottleneck badges.

This slice depends on Slice 1 (consumes `project.milestones[]`) and Slice 2 (consumes `timeline-model.js`, the `--merged` palette, and the v2 hierarchical Timeline rows and axis wrapper). It has no dependency on Slice 4 and can run in parallel with Slice 4 once Slice 2 merges.

The slice covers:

- Adding pure zero-DOM `assets/work-dashboard/timeline-overlays.js` (auto-staged by `stage.mjs`) implementing Decision 3's color modes and milestone pins:
  - `resolveColorMode()` and bar/segment color resolvers for `Status | Model | Plan`:
    - `Status` (default): semantic lifecycle and phase colors (`--mint` Implementation, `--sky` Review, `--amber` Waiting/Bottleneck & Stale, `--merged` Merged, `--violet` Ad-hoc Session, `--rose` Failed/Cancelled).
    - `Model`: deterministic high-contrast palette keyed by normalized model (`formatModelName` / `inferProvider`) across tasks and slice implementation/review segments, keeping waiting tails (`--amber`) and merge-cap / `PR #N` pills (`--merged`) recognizable.
    - `Plan`: deterministic per-plan palette across loaded plans in both `By Plan` and `Flat` modes while keeping unlinked ad-hoc sessions in `--violet`.
    - Compact legend descriptor returning the active swatches for the current mode and visible items.
  - `projectMilestonesForRange(milestones, rangeInfo, { planFilter, showMerged })` and `clusterMilestones(pins, { thresholdPct: 2.5 })`:
    - Filter verified `project.milestones[]` by active `planFilter`, `showMerged` (hiding `pr-merged` and `plan-finished` pins when `showMerged` is off), and `[rangeInfo.startMs, rangeInfo.endMs]`.
    - Assign distinct accessible `createElementNS` SVG marker glyphs and colors for each kind (`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`) so color is never the sole cue.
    - Collapse dense pins within `2.5%` axis proximity into an accessible cluster badge (`+N`) listing all constituent milestones on hover/click.
- Wiring `timeline-overlays.js` into `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css`:
  - Add the `Color by: Status | Model | Plan` segmented control (persisted per project in `projectViewStateCache` with focus restoration) and compact swatch legend.
  - Render the milestone pin strip aligned with `.axis-t` above the timeline rows; clicking a pin or cluster inspects the linked slice, plan, or milestone cluster in Shell C's docked Inspector via `host.shell.setInspector(node)`.
  - Surface concise waiting/bottleneck badges and waiting duration readouts on slice rows and Inspector cards whenever `computeSliceSegments()` flags `isBottleneck`.
  - Keep all code free of DOM HTML sinks and inline `style` attributes.

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- Switching `Color by` across `Status`, `Model`, and `Plan` recolors bars and updates the legend deterministically while preserving waiting-tail and merge-cap cues and persisting across `update()`.
- All four milestone kinds (`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`) render at accurate axis percentages, respect `planFilter` and `showMerged`, cluster cleanly when within `2.5%`, and open inspection details on click.
- Bottleneck slice rows display waiting badges and durations accurately.
- Static CSP/DOM-sink scan passes on `timeline-overlays.js`, and all checks in `docs/contributing.md#validate` pass.

### Slice 4: Concurrency sparkline, drag-to-zoom, live `Now` line, and synthetic showcase

- **Status:** proposed
- **Depends on:** Slice 2

**Outcome** The Timeline tab renders a pure-SVG concurrency/parallelism sparkline aligned above the Gantt column, supports pointer drag-to-zoom and accessible keyboard zoom controls whose custom window persists across live polls, draws a vertical live `Now` line across the chart, and updates the synthetic fixture, dashboard documentation, and behavior scenarios.

**Changes for members** Members see a concurrency/parallelism sparkline with peak active count above the timeline rows, can drag across the axis or track (or use `+` / `-` / `Reset zoom` controls) to zoom into any time slice without live refreshes resetting their viewport, and see a vertical `Now` marker tracking the current observation or live clock.

This slice depends on Slice 2's `timeline-model.js` (`rangeInfo` / `customRange` contract and active interval collection) and `.tl-panel` layout. It has no dependency on Slice 3 and can run in parallel with Slice 3 once Slice 2 merges.

The slice covers:

- Adding pure zero-DOM `assets/work-dashboard/timeline-zoom.js` (auto-staged by `stage.mjs`) implementing Decision 3's sparkline, zoom engine, and `Now` indicator:
  - `computeConcurrencySeries(intervals, rangeInfo, { buckets: 48 })` and `renderConcurrencySparkline(doc, series)`: compute concurrent active task/session counts per time bucket plus `peak` and `peakAt`, rendering a compact stepped-area SVG sparkline strictly via `createElementNS` (zero DOM HTML sinks, zero inline style attributes) aligned over the Gantt column with a `Peak N` label and accessible `aria-label`.
  - `computeZoomWindow(rangeInfo, startPct, endPct, { minDurationMs: 60_000 })` and pointer/keyboard drag-to-zoom controller:
    - Dragging (`pointerdown` -> `pointermove` -> `pointerup` / `pointercancel`) on the axis or track draws a rubber-band brush (`--zx`, `--zw`) and commits `customRange = { startMs, endMs }` on release (ignoring clicks/jitter `< 6px` so row buttons remain reliable).
    - Accessible `+` / `-` zoom buttons, `Reset zoom` pill, double-click axis reset, and `Escape` key reset; clicking a preset range button (`30m · 2h · 6h · 24h · All`) clears `customRange`, while live 60-second `update()` refreshes preserve `customRange` in `projectViewStateCache`.
  - `computeNowLinePosition(rangeInfo, nowMs)`: computes `Now` percentage inside `[rangeInfo.startMs, rangeInfo.endMs]` (anchored to `snapshot.observedAt` in static/synthetic snapshots, or ticking cleanly on a timer when `state.apiAvailable` is true, with guaranteed `clearInterval` and pointer-listener teardown in `destroy()`). When zoomed into history where `Now` is off-screen to the right, hides the line and shows a `"Jump to Now →"` reset control.
- Wiring `timeline-zoom.js` into `assets/work-dashboard/timeline-view.js` and `assets/work-dashboard/timeline-view.css` (aligned sparkline row, rubber-band overlay, zoom toolbar pill, and vertical `.tl-now-line` spanning sparkline, axis, and rows without blocking pointer clicks).
- Updating `tests/fixtures/work-dashboard.json` (adding realistic synthetic plan/slice lifecycle timestamps and milestones for generic `Atlas`/`Grove`/`Relay` projects while keeping existing fixture fields and assertions intact), `docs/work-dashboard.md` (documenting Timeline v2 controls, merged coloring, hierarchy, milestones, sparkline, and zoom), `assets/work-dashboard/README.md`, and `tests/scenarios.md` (adding a Timeline v2 behavior scenario).

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs` verify:
- `computeConcurrencySeries` accurately counts overlapping active tasks/sessions across buckets and reports `peak`; SVG sparkline uses `createElementNS` with zero HTML sinks.
- Drag-to-zoom clamps to `>= 1m`, ignores `< 6px` clicks, updates `rangeInfo.isZoomed`, persists across live `update()` polls, and resets via `Reset zoom`, preset range click, or `Escape`; `destroy()` removes timers and listeners cleanly.
- `Now` line positions accurately inside the visible window and shows `"Jump to Now →"` when zoomed into historical ranges.
- Static CSP/DOM-sink scan passes on `timeline-zoom.js`, `tests/fixtures/work-dashboard.json` validates cleanly, and all checks in `docs/contributing.md#validate` pass.

## Considered and set aside

- **Keeping completed/merged items solely in `--dim` gray under a collapsed history accordion:** Set aside because merged plans and slices became visually indistinguishable from stale or inactive rows and disappeared from the default view.
- **Keeping a task-only flat list with `↳ sliceRef` jump buttons:** Set aside because it hid multi-day plan/slice progress, phase transitions (`implementation -> review -> waiting/testing -> merged`), and bottleneck wait times behind flat assignment rows.
- **Querying GitHub API (`gh`) from the dashboard server for PR merge, PR open, and CI timestamps:** Rejected because Upshot's dashboard helpers and loopback server must remain strictly offline with zero outbound network requests and zero non-Git external CLI invocations (`PRIVACY.md`, `tests/out_of_box.py`). Using local read-only Git history for `authorizedAt`/`startedAt`/`mergedAt`/`completedAt` plus optional sanitized observation/overlay timestamps for `prOpenedAt`/`ciGreenAt` stays 100% offline and host-agnostic.
- **Adding new timestamp fields to `docs/plans/<plan>.md` Markdown syntax:** Rejected because Upshot 3.0 preserves full compatibility with Upshot 2.0 plans (`docs/contributing.md#plan-compatibility`) without requiring plan edits or schema migrations. Deriving timestamps from Git history and `authorizedOn` works on every existing repository immediately.
- **Importing a charting or timeline library:** Rejected because Upshot ships zero runtime dependencies and stages plain browser ES modules directly under strict zero-`'unsafe-inline'` CSP.

## Risks

- **Windows latency from Git history scans during 60-second live `/api/snapshot` polls:** Running per-file `git log` subprocesses across 20+ plans would add noticeable polling latency on Windows. Slice 1 mitigates this by scanning all top-level `docs/plans/*.md` files in a single `git log --first-parent --max-count=500 -p -U4` call with a 3-second timeout and caching results in memory by `(canonicalRoot, commitOid)` so unchanged commits incur zero Git overhead.
- **Shallow clones, squashed history, or missing observation records:** Repositories cloned with `--depth 1` or older plans merged before observations existed will lack some `startedAt`, `prOpenedAt`, or `ciGreenAt` timestamps. Slices 1–3 never fabricate missing timestamps: `mergePr` still populates from `slice.prs`, `authorizedAt` falls back to `authorizedOn`, merged slices without an earlier start render crisp point-in-time merge-cap + `PR #N` pills, and milestone pins render only verified events.
- **Visual clutter on dense multi-plan timelines or narrow mobile screens:** Adding `By Plan | Flat`, `Show merged`, `Color by`, sparkline, milestone pins, and zoom controls risks crowding the toolbar and axis. Slice 2 groups controls cleanly with responsive wrapping, Slice 3 clusters nearby milestone pins (`<= 2.5%` proximity) into `+N` badges, and Slices 2–4 keep collapsible plan/slice defaults and `@media (max-width: 640px)` touch targets verified in tests.
- **Drag-to-zoom interfering with row selection or leaking listeners/timers:** Pointer drag handlers on the timeline area could swallow clicks on slice/task rows or leak timers after switching tabs. Slice 4 enforces a `>= 6px` drag threshold before entering brush mode, scopes pointer capture cleanly, ignores interactive button targets on `pointerdown`, and removes all document listeners and live `Now` intervals in `destroy()`.
- **Wave 3 merge coordination on `timeline-view.js` / `timeline-view.css`:** Slices 3 and 4 can start together once Slice 2 merges; keeping Slice 3's logic in `timeline-overlays.js` and Slice 4's logic in `timeline-zoom.js` minimizes shared edits in `timeline-view.js` to small hookup points that Build merges in order.
