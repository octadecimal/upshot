# Work dashboard views

Stage `work.html`, `work-view.js`, `work-model.js`, `work-view.css`,
`slice-view.js` and `slice-view.css` as flat
files in a task-owned [companion session](../../skills/upshot-plan/visual-companion.md).
For a standalone screen, replace the JSON in `work-snapshot` with the supplied
snapshot. Escape `<` as `\u003c` in serialized JSON before embedding it in
HTML. To embed the views in a larger dashboard, import `mountWorkView` from
`work-view.js`, load both stylesheets, and call it with a dedicated root and an
already parsed snapshot. Pass `{ projectId }` to open a specific project on
first render. Reloading creates a new view from the supplied snapshot.

The [synthetic fixture](../../tests/fixtures/work-dashboard.json) illustrates
the input. Timestamps are ISO 8601 with an offset. IDs are stable opaque local
strings. The view renders text with DOM APIs and handles its own selection
within the supplied root.

| Record | Fields |
| --- | --- |
| Snapshot | `observedAt`, `projects`, `pools`, `activeCount` |
| Project | `id`, `name`, `activeCount`, optional `title`, `status`, `progress` with `completed`, `total` and `inProgress`, `tasks`, `poolIds`, `decision`, and a `slices` snapshot |
| Task | `title`, optional `status`, `active` (defaults to true), `activityEvidence`, `startedAt`, `endedAt`, `harness`, `model`, `subscription`, `poolId`, `role`, `rationale`, `learning` with `summary` and `detail` |
| Pool | `id`, optional `name`, `window`, `remaining`, `unit` (`%` for percentages), `observedAt`, `resetAt` and `stale` |
| Decision | `title`, optional `detail` and `checklist` (array of strings) |

See the [active-count contract](../../docs/work-dashboard.md#active-count-snapshot-contract).
Older snapshots without coverage fields use recorded assignment source
status when available. Undated synthetic task lists still display their
supplied activity with incomplete coverage.

An active project has at least one verified active task. A waiting project has a
decision to inspect. A project can appear in both filters. Pool identities are
unique globally, and the newest observation wins if a snapshot repeats a pool.
Supply freshness with `stale` on a pool reading. Missing amounts and timestamps
remain unknown. Tasks with timestamps are plotted within the last 30 minutes
of the snapshot. Missing task timing leaves the row selectable with an empty track.
