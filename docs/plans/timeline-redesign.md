# Timeline and shell redesign

**Status:** proposed

Proposed on Dec 19, 2026 from design study `tl-redesign`, revision 2, which
the user approved that day. No slices are authorized.

[Planning index](../plans.md)

**Goal** Members read the work dashboard's Timeline at a glance: each mark
means one thing, so they can see which work is planning, being built, in
review, waiting or merged, what is still running, and for how long. A single
top bar replaces the four bars stacked above every tab, and the inspector can
be closed, hidden, and shows a project overview when nothing is selected.

## Why

The approved study compared the shipped Timeline and shell with a redesign,
using synthetic data. Reading the code confirms the problems it names:

- **Every running bar looks the same.** `timeline-view.css` draws running
  work with a striped fill, and the legend lists "Implementation" and "In
  progress" in the same green. The stripe that should mark waiting work is
  lost among the running bars.
- **Rows repeat themselves.** A slice with one task takes two rows, because
  the snapshot gives every linked task its slice's title (`snapshot.mjs`
  sets `title` from `slice.title`).
- **Collapsed plans hide their slices.** A collapsed plan shows one full-span
  rollup bar (`computePlanRollup`), so it says nothing about which slices are
  active.
- **The grid does not match the axis.** Each `.gantt` track draws its own
  `repeating-linear-gradient` at quarter widths, which does not line up with
  the axis ticks.
- **Four bars sit above the content.** The shell stacks a top bar, a
  telemetry strip, a tab row with a hint, and then the Timeline's own
  toolbar. Running tasks are cut off as pills, and coverage, live refresh
  and the refresh interval are three controls for one subject.
- **The inspector cannot be closed.** Every card carries a "Sticky" tag, and
  nothing returns the rail to an empty or overview state.

## Decisions

1. The redesign in study `tl-redesign`, revision 2, is the visual direction
   for the Timeline tab, its inspector card, and the dashboard shell (user,
   Dec 19, 2026).
2. The ad-hoc group sorts below the plans while idle and keeps its pinned top
   position while a session runs (user, Dec 19, 2026).
3. A single task whose title repeats its slice's title folds into the slice
   row. Task rows appear only for several tasks or a differing title (user,
   Dec 19, 2026).
4. Pan arrows and a `Live` control replace `+`, `−` and `Reset zoom`.
   Drag-to-zoom stays (user, Dec 19, 2026).
5. The telemetry strip and the tab row fold into the top bar (user, Dec 19,
   2026).
6. The inspector has no pin. It stays on the selected row until closed, and
   the "Sticky" tag is removed with no replacement control. The mockup's pin
   button is not built (user, Dec 19, 2026).
7. Slice 4 replaces [`timeline-v2/5`](timeline-v2.md#slice-5-follow-up-fixes-for-timeline-v2-zoom-drag-escape-live-update-and-pill-width),
   which is marked superseded and will not be built (user, Dec 19, 2026).

## Rules this plan changes

Merged plans set these rules. The slices below change them, under the
decision named:

- [Timeline v2](timeline-v2.md) Decision 2 keeps ad-hoc sessions "in a
  pinned group". Under Decision 2 the group is pinned only while running.
- Timeline v2 Decision 1 gives each plan a full-span rollup bar. Under
  Decision 1 a collapsed plan shows preview lanes and an expanded plan a
  hairline. A complete plan keeps its completion marker and merged count, as
  Timeline v2 Decision 6 requires.
- Timeline v2's design conventions color review `--sky`. Under Decision 1
  planning takes `--sky` and review takes `--violet`, which ad-hoc sessions
  also use. Sessions stay distinct by shape: they are blips in their own
  group, never phase bars.
- `Color by: Model` gives each model its own hue from `MODEL_PALETTE`. Under
  Decision 1 it colors by provider, and the model name moves to the row text
  and the inspector.
- [Dashboard redesign](dashboard-redesign.md) Decision 1 sets a sticky
  telemetry strip, a separate view switcher, a coverage pill, and an
  `Auto 60s ↻` control. Decision 5 and Decision 1 replace them with one bar.
- Dashboard redesign Slice 5 keeps a collapsible history drawer in Flat. For
  a project with plans, Flat lists slices instead (Decision 1). A project
  without plans keeps the task list and its drawer.

These rules stay: zero DOM HTML sinks and inline `style` attributes in
dashboard assets (Dashboard redesign Decision 8), the frozen panel host
contract (Decision 9 there), the `ready` gates on Insights and Settings,
`.tl-pin` buttons inside `.tl-milestone-track` (Timeline v2 Decision 7),
`var(--amber)` waiting and `var(--merged)` merge marks in every color mode,
the brush rules from `timeline-v2/4`, and `slice-view.js` unchanged
(Timeline v2 Decision 5).

## Boundaries

- The snapshot format, the server, and the panel host contract (`ready`,
  `mountPanel`, `update`, `destroy`, the eight state keys, and the `host`
  methods) do not change. Where a slice needs the shell and a panel to
  coordinate, it uses a DOM attribute or event that this plan names, not a
  new key or method.
- The mockup uses `innerHTML`, inline `style` attributes and a `<style>`
  block for brevity only. Implementations build every node with
  `createElement` or `createElementNS` and set `--x`, `--w`, `--c` and similar
  properties with `style.setProperty`. There is still no build step and no
  dependency.
- Fills use `color-mix(in srgb, …)` as the mockup does. If a reviewer finds a
  supported browser without it, the slice adds `-bg` variants of the tokens
  instead.
- The mockup is the source for spacing, color and type. Its breakpoints
  (1250px, 1100px, 700px) and the overview's contents are the designer's
  proposals, carried here as defaults a slice may tune with a reason in its
  pull request.
- `slice-view.js` and `slice-view.css` stay unchanged. The shell hides the
  slice view's own "Sticky" tag with CSS scoped to the rail (Decision 6).
- No slice changes a helper, hook or server, so none changes `PRIVACY.md`.
- Each slice updates the text in `docs/work-dashboard.md`,
  `assets/work-dashboard/README.md` and `tests/scenarios.md` that it makes
  untrue. Slice 10 refreshes the screenshots.
- Synthetic data only: fixtures, tests and screenshots use generic names such
  as Atlas, Grove and Relay.
- **Ongoing work ends at the observation time.** Bars, card durations and
  "now" labels, and concurrency all end ongoing work at the snapshot's
  `observedAt`, as `resolveTaskInterval` does today, while the axis and Now
  line keep advancing on the panel clock (`timeline-v2/4`). "Still growing"
  means an active, current task with no `endedAt`, not a bar that reaches
  Now. While `data-connection="stopped"` is set, the live cap stops pulsing.
- **Running counts.** Every running count (Slices 4, 7 and 9) counts verified
  current tasks. When the project's coverage is incomplete, each display
  says the number is verified and coverage incomplete, as `activeLabel` does
  today, including when it is zero.
- **Escape.** One Escape press closes one thing, in this order: an open bar
  popover, then the mobile inspector sheet, then a Timeline drag or zoom. A
  handler that consumes the press calls `preventDefault`, and later handlers
  skip a press already handled, as `timeline-zoom.js` checks today.

### What the snapshot does not hold

Checked against `timeline-model.js`, `work-model.js`, `snapshot.mjs` and
`slice-browser.mjs`. The design shows these, and the plan scopes them down:

- **Blocked-by reference.** A waiting tail in `computeSliceSegments` is a
  verified gap after completed work, not a link to another slice. The bar
  label reads "Waiting · 22m" and omits the mockup's "· on #2".
- **Branch.** No slice or task field holds a branch. The inspector omits the
  Branch fact.
- **Planning on a slice.** Planning tasks publish as `--kind plan` with no
  `--slice`, so they land in the ad-hoc group. Slice 1 classifies a planning
  task that does name a slice, but slice rows will rarely show a planning
  segment or the quarter-filled glyph.
- **Task titles.** The snapshot titles every linked task with its slice's
  title, so Decision 3's "differing title" case cannot occur today. Task rows
  appear for slices with several tasks and are labeled by role and model.

Present and used: slice `summary`, `startedAt`, `mergedAt`, `mergePr`, `prs`,
`dependsOn`; task `role`, `model`, `startedAt`, `endedAt`; capacity pools'
`observedAt`, `resetAt` and `stale`; the snapshot's `observedAt` as the time
of the last data.

## Parallel start and integration

- **Start together:** Slice 1 (model), Slice 4 (Timeline header), Slice 6
  (one bar), Slice 7 (running and capacity) and Slice 8 (connection) share no
  start prerequisite. Slices 7 and 8 work on today's top bar and telemetry
  renderer.
- **After Slice 1:** Slice 2 (bars and rows) and Slice 9 (inspector rail).
- **After Slice 2:** Slice 3 (preview lanes and ad-hoc order) and Slice 5
  (inspector card) can run together.
- **Last:** Slice 10 (docs and screenshots).

Shared files and merge order:

- `timeline-view.js` and `timeline-view.css`: Slices 2 and 4 run in parallel
  on different parts (rows below the header, the header itself). Both use one
  `--tl-cols` grid property on `.tl-panel`; whichever merges first defines it
  and the second reconciles. Slices 3 and 5 touch separate builders
  (`buildPlanRow`/`buildAdHocRow` and the inspector builders).
- `timeline-model.js`: Slice 1 owns the new helpers. Slice 4 may add an
  optional `leadMs` to `computeTimelineRange` that defaults to zero.
- `work-view.js` and `work-view.css`: Slices 6, 7, 8 and 9 each change
  `renderTopbar`, in different places: the left side and tabs, the running
  and capacity controls from `renderTelemetry`, the coverage and live
  controls, and one hide-rail button. Whichever merges later rebases and
  reconciles the bar. Slice 9 owns `renderInspector` and the rail. It also
  makes small edits in `timeline-view.js`'s `mountPanel` (the close
  listener, the selection order, and honoring `selectedSliceRef`), apart from
  the row and card builders that Slices 2, 3 and 5 change.
- Two cross-boundary hooks, each testable on its own side:
  - Slice 8 sets `data-connection` on the dashboard root, and Slice 4's CSS
    dims the Timeline's `Live` pill under `[data-connection="stopped"]`.
  - Slice 9 dispatches an `upshot-inspector-close` event on the card it
    clears, and makes the Timeline listen on the cards it builds.
  The later of each pair checks the joined behavior.

## Slices

### Slice 1: Timeline model helpers for the redesign

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

**Outcome** `timeline-model.js` provides every derived value the redesigned
rows, inspector and overview read, as pure zero-DOM helpers with tests.

**Changes for members** A slice whose planning task names it shows that time
as its own planning segment instead of as implementation. This is rare
today: see [What the snapshot does not hold](#what-the-snapshot-does-not-hold).

The slice covers:

- A `planning` phase in `computeSliceSegments`: a task whose `role` is
  `Planning` classifies as planning, with priority between implementation and
  failed, and `phaseDurations.planning`.
- A slice stage helper returning one of not started, planning,
  implementation, review, waiting, failed, merged, closed (not kept or
  superseded), or in progress with no current phase, with the current phase's
  start, the slice's elapsed time, and whether its last segment is still
  growing, as [Boundaries](#boundaries) defines it. A phase is current only
  while an active, current task covers it or the waiting tail runs to the
  observation time. An `in progress` slice whose segments are all historical,
  or that has none, is in progress with no current phase.
- A task-row rule for Decision 3: show task rows when a slice has more than
  one non-session task, or one whose title differs from the slice's.
- Plan preview lanes: for a plan node and a range, up to six lanes, one per
  active slice (and, with Merged on, per merged slice inside the window),
  each holding that slice's clipped segments, plus how many were left out.
- Plan pips: one entry per slice in plan order, with its stage.
- A flat list of slice nodes for Flat, most recently active first, using the
  existing `sliceRecencyMs`.
- `buildTimelineHierarchy` reports whether any ad-hoc entry is running, and
  where the group sorts (Decision 2).
- A project attention summary: counts of running tasks and of waiting,
  in-review and merged slices; a needs-attention list (waiting slices, then
  in-review slices, each with how long); and the three latest merges by
  `mergedAt`.

**Verify** New cases in `tests/timeline-view.test.mjs` cover each helper,
including a planning task with and without a slice, the fold rule for zero,
one and two tasks, more than six active slices, an idle and a running ad-hoc
group, a merged slice without `mergedAt`, and an `in progress` slice with no
segments and with only historical ones. Existing model tests pass unchanged.

### Slice 2: Bars, rows and color encoding

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/2.html)

**Outcome** Timeline rows follow the encoding rules: fill color means phase,
provider or plan; amber hatch means waiting; a pulsing cap means still
growing; a left fade means started earlier; a magenta diamond means merged.

**Changes for members** Running bars are solid instead of striped. Review
turns violet and planning sky blue. Plans become header rows in one panel
instead of separate cards. Each slice shows a progress ring and its elapsed
time. `Color by: Model` colors by provider. In Flat, a project with
plans lists slices instead of tasks.

The slice covers:

- One bordered panel with plan groups separated by a rule and rows by a
  hairline, on the three-column grid
  `minmax(240px, 31%) minmax(0, 1fr) 124px` with a 10px gap (`--tl-cols`).
- The expander stays a sibling of the row button, as today, so no
  interactive element nests inside another. `role`, `aria-pressed`,
  `aria-expanded`, `data-*` hooks and keyboard behavior that the tests assert
  stay, and the tests change in the same pull request as the markup.
- Fills by mode (Decision 1): `Status` uses `--sky` planning, `--mint`
  implementation, `--violet` review, `--rose` failed, and a 30% tint for
  merged slices. `Model` uses one color per provider. `Plan` keeps the plan
  palette. Waiting is the amber hatch in every mode and the only striped
  fill. `buildColorLegend` owns every legend entry: this slice changes the
  phase entries to match and adds Running now beside its existing Waiting
  and Merged entries. Slice 3 changes its plan inputs; Slice 4 only moves it.
- The live cap on a growing bar's right end, the only animation in the chart,
  static under `prefers-reduced-motion`. A 34px CSS mask fades a bar that
  starts before the window, with no left radius.
- Joined segment bars rounded only at their outer ends. The last segment is
  labeled "Phase · duration", or "Merged · PR #n". Earlier segments carry
  their phase name when wider than 12% of the window. A label hides under 9%.
  A merged slice gets a diamond at its merge time.
- A slice wholly outside the window shows a dim hint, such as
  "‹ merged 3h 05m ago · PR #181". A slice with no segments shows its state.
- The lifecycle ring: empty when not started, a quarter for planning, half
  for implementation, three quarters for review, amber hatch when waiting, a
  solid magenta check when merged, an empty `--rose` ring when failed, an
  empty dim ring when not kept or superseded, and an empty `--mint` ring when
  in progress with no current phase. Its meaning is repeated in the state
  word.
- Slice rows: chevron only with task rows, ring, title, and a second line of
  `#id`, then "N tasks" when it has any. The status cell holds the state word
  in its color and the elapsed time beneath. A bottleneck keeps its amber
  word and `data-bottleneck` marker.
- Task rows: provider glyph, role, dim "model · role", a 6px bar, and the
  duration. Selecting one still selects the task. Every task keeps its row
  here; Slice 5 folds single tasks once the card can select them.
- Plan rows: chevron, title, "N active · M slices", and in the status cell
  one 8px pip per slice with "N/M merged" ("Complete · N/M merged" for a
  complete plan). The chart cell keeps its current bar until Slice 3.
- Selection: a 2px mint left edge and a fading mint wash on the pressed row;
  hover adds a 3% white fill.
- Flat: for a project with plans, slices without plan headers, most recently
  active first, with the full reference on the second line, then the ad-hoc
  group. A project without plans keeps the task list and history drawer.
- Below 700px a row stacks: label and status on one line, the lane full
  width beneath. Controls keep the 36px minimum touch height.

**Verify** `tests/timeline-view.test.mjs` and `tests/work-dashboard.test.mjs`
cover each mode's fills, the hatch only on waiting segments, the live cap
only on growing bars, the left fade on clipped bars, label thresholds, ring
stages including failed, closed and no current phase, the legend's Running
now entry, the out-of-window hint, a
"Complete · N/M merged" status that is not cut off at 641px and wider, Flat for
projects with and without plans, and the static DOM-sink and inline-style
ban. Stage the synthetic dashboard and compare Atlas → Timeline with the
mockup at 1440px and 390px.

### Slice 3: Plan preview lanes and ad-hoc order

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 2

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/3.html)

**Outcome** A collapsed plan previews its active slices, an expanded plan
shrinks to a hairline, and the ad-hoc group sorts by whether anything in it
runs.

**Changes for members** A collapsed plan shows one thin lane per active slice
in phase colors instead of a single bar. The ad-hoc group moves below the
plans while nothing in it runs, and shows past sessions as small violet
blips.

The slice covers:

- Collapsed plan rows draw Slice 1's preview lanes: 4px high, stacked 6px
  apart, up to six, colored by the current mode, with waiting hatched. When
  slices were left out, the row says how many. A plan with no activity in the
  window shows a dim "no activity in this window".
- Expanded plan rows draw a 2px hairline from the earliest start to the
  latest end of their visible slices.
- A complete plan keeps its completion marker.
- `buildColorLegend` reads the preview lanes' slices for collapsed plans and
  drops its rollup-bar entry.
- The ad-hoc row keeps the plan-row shape with a dimmer title, "N sessions ·
  M unlinked", 8px violet blips per session interval, and "Idle · last Xm
  ago" or "Active · N" in the status cell. Its children are unchanged.
- Order (Decision 2): the group sorts after the plans while idle, and first
  while any of its entries runs, in By plan and in Flat. A running unlinked
  task, such as a planner, counts as well as a session, because it sits in
  the same group.

**Verify** Tests cover lanes for one, six and eight active slices, the
expanded hairline, the complete-plan marker, legend entries for a collapsed
plan's lanes with no rollup entry, the ad-hoc position when idle and when one
session runs, and the blips. Check the synthetic dashboard
against the mockup.

### Slice 4: Timeline header, Live and grid layer

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/4.html)

**Outcome** The Timeline's sticky header is a two-row toolbar over a
concurrency navigator and an axis, and one grid layer draws the ticks, Now
and a hover crosshair through every row.

**Changes for members** `+`, `−`, `Reset zoom` and `Jump to Now →` are gone.
Pan arrows move the window, and `Live` returns it to now (Decision 4).
Dragging across the axis or a row still zooms. The legend sits beside the
color switch, and gridlines line up with the axis ticks.

The slice covers:

- Row 1, left: range `30m 2h 6h 24h All`, pan-earlier and pan-later buttons
  around the window readout (such as `00:18 – 00:48 · Sat Dec 19`), the
  `Local | UTC` control, and the `Live` pill. Right: `By plan | Flat` and the
  `Merged` toggle with its count.
- Panning moves the window by half its width. Pan-later stops at now;
  reaching now returns to the live window. `Live` is pressed while the window
  follows now and returns to it when clicked. Escape and a double-click on the
  axis still return to live. Focus moves to a remaining control when a
  focused one disables or disappears.
- Row 2: `Color` with `Status | Model | Plan`, then the legend inline,
  showing what `buildColorLegend` returns, with no entries added here. The
  bordered legend box goes.
- Navigator: the number of tasks running now in 22px mono (counted as
  [Boundaries](#boundaries) says), "running now" and
  "peak N in window", beside a 44px stepped area chart drawn from the
  existing 48 bucket peaks, with faint gridlines at 2, 4, 6 and 8 below the
  peak.
- Axis: "N plans" or "N slices" with the expand-all and collapse-all
  buttons; tick labels; a mint pill with the time at Now; "Progress". The
  milestone pins move onto the axis's bottom edge, merges as magenta
  diamonds. Every kind and its clustering stay, still `.tl-pin` buttons in a
  `.tl-milestone-track` aligned with `.axis-t`.
- Preset windows end a small margin after Now (4.5% of the window), tinted as
  the future, so the live cap and Now pill clear the edge.
- One absolutely positioned layer over the rows in the chart column draws a
  1px line per tick, the future tint, the Now line fading downward, and a
  crosshair with a time label on hover. It takes no pointer events, so the
  brush rules from `timeline-v2/4` hold. The `.gantt` quarter-width gradient
  goes.
- `[data-connection="stopped"] .tl-live` dims the pill and reads "Paused".
  Slice 8 sets the attribute.
- Below 700px the grid layer and the axis side cells hide, and the
  navigator and ticks span the width.
- The fixes from `timeline-v2/5` that still apply (Decision 7): Escape during
  a drag of six pixels or more arms the click guard, so releasing over a row
  selects nothing, and does not also reset an existing zoom; a live
  `update()` keeps an active drag instead of discarding it; Escape that
  closes the mobile inspector sheet does not also reset the zoom, following
  the Escape order in [Boundaries](#boundaries); and the outside label reads
  "Outside this window". Its zoom-out and `+`/`−` focus fixes
  lapse with those controls. Its completed-plan pill fix is met by Slice 2's
  status cell.
- `docs/work-dashboard.md` "Explore the Timeline" and scenario `WD15` in
  `tests/scenarios.md` drop `+`, `−`, `Reset zoom` and `Jump to Now`.

**Verify** Tests cover panning from a preset and from a custom window, the
stop at now, `Live` pressed state and return, Escape and double-click reset,
focus after a control disappears, ticks matching grid lines, the milestone
track inside the axis, the crosshair ignoring pointer events, drag-to-zoom
on the axis and a row with no row selected afterward, Escape mid-drag
selecting no row, a live `update()` during a drag keeping the brush, and
Escape with the mobile sheet open closing only the sheet. Walk `WD15` as
rewritten.

### Slice 5: Timeline inspector cards

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 2

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/5.html)

**Outcome** The Timeline's slice, plan, ad-hoc and milestone cards answer
"what is it doing and for how long" in the mockup's order.

**Changes for members** A selected slice shows its plan and number as a
breadcrumb, its state and total time, a phase breakdown with start, end and
duration, its tasks, and a button that copies its reference. A slice with one
task takes one row, with its model and role on the second line.

The slice covers:

- Folding (Decision 3): a slice whose task rows Slice 1's rule hides shows
  "provider · model · role" on its second line and no chevron. The folded
  task stays selectable from the slice card's task list, which this slice
  adds in the same pull request.

- Slice card: breadcrumb (plan title and `#id`, with no "Sticky" tag, per
  Decision 6), title clamped to three lines, state line with ring, word
  and total elapsed, the bottleneck callout when there is one, summary
  clamped to four lines, and a phase block: a proportional bar, then one row
  per segment with start, end (or "now") and duration.
- Facts, each shown only with a value: `Started`, `Merged`, `Model`, and
  `Pull request` with links. Branch is left out (no data). The milestone list
  stays below the facts.
- The task list: provider, role, model and duration; choosing one selects
  the task. Then `Open slice in List →` (the existing `data-open-slice`) and
  a copy-reference button that writes the slice reference with
  `navigator.clipboard.writeText`. Without the clipboard API the button is
  left out. When the write rejects, the button reads "Copy failed" for a few
  seconds and the reference stays visible as selectable text.
- Plan card: title, the pips, "N of M slices merged · K active", and one row
  per slice with ring, `#id`, title and state; choosing a row inspects that
  slice. The mockup's `Open plan in List →` becomes `Show only this plan`
  through the existing `setPlanFilter`, because the host has no way for a
  panel to switch tabs.
- Ad-hoc and milestone cards take the same type, spacing and fact layout.

**Verify** Tests cover the card order, line clamps, a merged slice, a
waiting slice, a slice with no timestamps (no empty rows), the clipboard
button with the API, without it, and with a rejected write, folding for one
and two tasks with the folded task selectable from the card, and plan-row
inspection. Check the
synthetic dashboard against the mockup.

### Slice 6: One top bar

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/6.html)

**Outcome** The brand, the project and plan pickers, and the view tabs share
one bar, and Insights and Settings become icon buttons (Decision 5).

**Changes for members** The tab row and its hint line are gone: List, Board,
Graph and Timeline sit in the top bar beside the project and plan pickers,
which read as a path. Insights and Settings are icon buttons at the right.

The slice covers:

- Brand with its version, restart and reload badges unchanged; the project
  and plan pickers as a path (`Project / All plans · N open`), still native
  `<select>` elements with their labels and ids.
- The view tabs as a segmented control in the bar, shown when a project is
  open, keeping their roles and pressed states.
- `Open only` and `Include merged` move from the removed row into the bar,
  after the tabs, while List, Board or Graph is active.
- Insights and Settings as icon buttons with `aria-label`, `title` and
  `aria-pressed`, still shown only when each module's `ready` is true.
- The bar wraps to two lines below about 1250px. `--sticky-head-h` and
  `--sticky-top-h` keep the heights the Timeline header and rail read.
- The telemetry strip, coverage pill and live control stay until Slices 7
  and 8 replace them.

**Verify** `tests/work-dashboard.test.mjs` covers the bar's children with and
without a project, the tabs switching views, the slice-scope chips, the
`ready` gates, and the sticky height variables with and without the removed
row. Walk `WD2` at desktop and phone widths.

### Slice 7: Running and capacity controls

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/7.html)

**Outcome** Two bar controls replace the telemetry strip: "N running" and a
compact capacity meter per pool group (Decision 5).

**Changes for members** The telemetry strip is gone. "N running" opens the
full list of running tasks instead of cut-off pills. Capacity shows one small
meter per pool. A stale reading is dimmed and labeled, and a pool without a
reading says "no reading" instead of drawing an empty bar.

The slice covers:

- "N running" opens a popover listing each running task with provider icon,
  title (prefixed with its project in All projects) and elapsed time.
  Choosing one selects it as today's pill does. The count follows the
  running-count rule in [Boundaries](#boundaries).
- One meter per pool group from `selectTelemetryGauges`, labeled with the
  gauge's short name so two groups for one provider stay distinct: provider
  icon, percent left, amber when low or stale. Stale is dimmed and labeled. A
  reading in another unit shows its value label with no bar. No reading is
  the text "no reading" with no bar.
- The capacity popover lists each window with a distinct label, its value,
  reset time, the reserve marker, and the reading's age. The gauge
  descriptor in `work-model.js` gains the pool's `observedAt` for this, which
  it does not carry today.
- Popovers open and close like today's coverage popover: `aria-expanded`,
  outside clicks, and Escape in the order [Boundaries](#boundaries) gives.
- The sticky head holds only the top bar and its controls.

**Verify** Tests cover zero, one and many running tasks across projects,
zero verified tasks with incomplete coverage, selection from the list, a
fresh, a stale, a missing and a non-percentage reading, two pool groups for
one provider (as in the synthetic fixture), the reading age, and Escape and
outside-click closing with the mobile sheet open.

### Slice 8: Connection control

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/8.html)

**Outcome** One connection control replaces the coverage pill, the live
refresh label and the interval picker (Decision 5).

**Changes for members** The bar shows a quiet "Live". A stopped server turns
it amber with "Paused · server stopped", the time of the last data, and a
Retry button. Coverage detail and the refresh interval move into its
popover, so partial coverage no longer colors the bar.

The slice covers:

- States from today's `apiAvailable`, `apiStatus`, `apiErrorStatus` and
  `refreshIntervalSec`: static snapshot, live, manual (interval Off, healthy,
  with a refresh-now action), refreshing, refresh failed, session expired,
  and server stopped. Only stopped, failed and expired take color.
- Actions follow today's rules. Retry appears only for refresh failed and
  server stopped. A static or synthetic snapshot has no Retry or refresh
  action and makes no request, as today's disabled pill ensures. Session
  expired offers no Retry and keeps today's instruction to reopen the keyed
  preview URL.
- The popover: when the data was last updated, the coverage details from
  `summarizeCoverage`, the interval choices (not for a static snapshot), and
  the state's action.
- `data-connection` on the dashboard root, with the state's name, so the
  Timeline's `Live` pill dims while the server is stopped (Slice 4).

**Verify** Tests cover each state's label, color and action, Retry calling
refresh, no request from a static snapshot, the expired-session instruction,
manual mode with the interval Off, the interval change rescheduling polls,
coverage rows in the popover, and the root attribute in each state.

### Slice 9: Inspector rail: close, hide and overview

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

Mockup: [Study tl-redesign, revision 2](mockups/timeline-redesign/9.html)

**Outcome** The rail can be closed back to a project overview and hidden, and
it moves under the content at medium widths.

**Changes for members** A close button clears the selection and shows an
overview of the project: counts of running, waiting, in-review and merged
work, what needs attention, and the latest merges. A bar button hides the
rail so the content takes the full width.

The slice covers:

- A close button in the rail's top-right corner, on the line of the card's
  breadcrumb, for Timeline cards and the shell's task card. It clears the
  shell's selection and dispatches `upshot-inspector-close` on the card, and
  the Timeline listens on the cards it builds and drops its own selection, so
  the next poll does not restore it. List, Board and Graph keep their own
  selection, as `slice-view.js` stays unchanged.
- One selection order on the Timeline: the latest choice wins. When a panel
  sets a card through `setInspector`, the shell clears its own
  `selectedTaskId` and `selectedSliceRef`. Choosing a task in the shell
  clears the Timeline's card, as today. Close clears all three.
- With nothing selected in the Timeline, the rail shows Slice 1's attention
  summary for the open project, under the current plan filter, instead of
  today's fallback to the first active task's card: four counts, "Needs
  attention", and "Recent merges". Its running count follows
  [Boundaries](#boundaries). Choosing a slice selects it in the Timeline
  through the existing `selectedSliceRef` state key, which the Timeline
  starts honoring. A merged slice chosen while merged rows are hidden turns
  `Merged` on, so the selected row is shown.
- A hide-rail button in the shell's top bar, next to Insights and Settings,
  wherever Slice 6 has left them. The mockup puts it in the Timeline
  toolbar, but the host gives a panel no way to hide the shell's rail. The
  choice lasts for the page session.
- Between 820px and 1100px the rail sits under the content. Below 820px the
  existing bottom sheet stays.
- The "Sticky" tag goes, with no replacement control (Decision 6): the shell
  removes it from its own cards and hides the slice view's with CSS scoped
  to the rail. The inspector stays on the selected row until closed. The
  mockup's pin button is not built.

**Verify** Tests cover close on a slice, plan, ad-hoc and task card, a poll
after close not restoring the card, a Timeline card then a shell task and
the reverse (the latest shows), the overview's counts and lists against a
fixture with and without a plan filter and with incomplete coverage,
choosing an overview row, choosing a merged slice with merged rows hidden,
hiding and showing the rail on each tab, the rail's placement at 1000px, and
no "Sticky" tag or pin on any tab.

### Slice 10: Documentation and screenshots

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 2, Slice 3, Slice 4, Slice 5, Slice 7, Slice 8, and
  Slice 9

Picked for a build from merged Plan PR
<https://github.com/octadecimal/upshot/pull/237>
(0feb776365db699600c6640e4189429929fa5d95) on Dec 19, 2026.

**Outcome** The README, the site and the dashboard docs show and describe the
redesigned dashboard.

**Changes for members** The dashboard screenshots in the README, on the site
and in the docs show the new Timeline and top bar.

The slice covers:

- New `atlas-project`, `atlas-board`, `atlas-graph`, `atlas-insights`,
  `atlas-settings` and `atlas-overview` images under `assets/readme/`, taken
  from the synthetic dashboard at the current sizes, and their alt text in
  `README.md`, `site/index.html` and `docs/work-dashboard.md`.
- A final pass over `docs/work-dashboard.md`, `assets/work-dashboard/README.md`
  and the `WD` scenarios for anything earlier slices left behind.

**Verify** The images show only synthetic data. Every alt text matches its
image. `python -m unittest discover -s tests -v` passes, including the
README and site checks.

## Risks

- **Keyboard zoom.** `+` and `−` were the keyboard path to zoom. After
  Decision 4, keyboard users choose presets and pan instead. Slice 4 keeps
  every remaining control focusable and in order.
- **Violet for review and sessions.** Review and ad-hoc sessions share
  `--violet`. Sessions appear only as blips in their own group, and the
  legend names both.
- **Parallel edits.** Slices 2 and 4, and Slices 7 and 8, edit the same
  files. The second of each pair rebases and reconciles before merge, as
  [Parallel start and integration](#parallel-start-and-integration) says.
- **Large tests.** `tests/timeline-view.test.mjs` pins much of today's
  markup. Each slice updates the assertions it changes in the same pull
  request, so no slice leaves the suite red.
