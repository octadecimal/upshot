# Dashboard freshness and build observations

**Status:** active
**Area:** Dashboard
**Follows:** [Dashboard redesign](dashboard-redesign.md)

Proposed on Dec 17, 2026 after diagnosing why the work dashboard showed only one plan and one assignment during parallel worktree builds. Slices 1 and 3 merged on Dec 17, 2026; Slice 2 remains proposed and unblocked.

[Planning index](../plans.md)

**Goal** Keep the work dashboard accurate during parallel worktree builds by reading fresh default-branch plans from local Git refs when a registered checkout is cleanly behind, surfacing checkout staleness in the Command Center UI, resolving registered projects from linked worktrees, and publishing observations for inline build slices and build-scoped cross-provider reviews.

## Why

During four concurrent worktree builds in a registered repository (Emotiona), the Command Center dashboard showed only one of the active plans and only one assignment record:

- **Stale working-tree plan reads.** `projectPlans()` in `tools/dashboard/snapshot.mjs` calls `loadPlans(entry.path)` directly on the registered checkout's working tree. When worktrees fetch and merge pull requests on `origin/main`, they update the shared `.git` object store and `refs/remotes/origin/main`, while the registered main checkout remains on an older local commit until someone pulls it. All four newly added plans existed in local `refs/remotes/origin/main`, yet none appeared in the dashboard because the main checkout was 20 commits behind.
- **Dropped `sliceRef` on unmatched tasks.** In `tools/dashboard/snapshot.mjs`, task projection sets `sliceRef: slice?.ref`. When an observation names a valid `sliceRef` from a plan missing from the loaded working tree, `sliceRef` is stripped from the snapshot instead of preserved.
- **Missing build and review publications.** `skills/upshot-build/SKILL.md` only links dashboard observation publication inside the external-launch paragraph, leaving inline slice execution ("In this session, one after another"), `skills/upshot-build/references/monitor-slices.md`, and `skills/upshot-build/references/review-during-a-build.md` without publication steps. Three of four concurrent builds ran slices inline in their own worktrees and delegated cross-provider reviews without ever publishing to `~/.upshot-dashboard/observations/`.
- **Manual worktree-to-root matching.** Coordinators running inside a linked Git worktree currently have to run `upshot dashboard list` and manually map their worktree back to the registered source root because `tools/dashboard/registry.mjs` exposes no read-only worktree resolution command.

## Decisions

1. Address both dashboard plan freshness when a registered checkout lags its remote-tracking default branch and build/review observation publishing in one plan (user, Dec 17, 2026).
2. Run an independent cross-provider review of the draft plan before the handoff question (user, Dec 17, 2026).

## Parallel start and integration

- **Can start together:** Slice 1 and Slice 3 have no start prerequisite between them. Slice 1 owns local Git plan reading (`tools/dashboard/plan-source.mjs`, `tools/dashboard/snapshot.mjs`) and its tests; Slice 3 owns worktree project resolution (`tools/dashboard/registry.mjs`, `tools/dashboard/cli.mjs`), the build/review skill and reference updates, and behavior scenarios. Both add independent entries to `docs/work-dashboard.md` and `PRIVACY.md`, which Build orders at merge time.
- **Depends on Slice 1:** Slice 2 consumes the `sources.plansRef`, `sources.plansCheckoutBehind`, `sources.plansBehindRef`, and preserved `task.sliceRef` snapshot fields introduced by Slice 1.

## Slices

### Slice 1: Read fresh default-branch plans from local Git refs

- **Status:** merged in #174
- **Merge:** after testing

Added `tools/dashboard/plan-source.mjs` and wired it into `tools/dashboard/snapshot.mjs` so `buildDashboardSnapshot()` reads `docs/plans.md` and top-level `docs/plans/*.md` from the local remote-tracking default ref when a verified Git checkout is cleanly behind it, reports `plansRef`, `plansCheckoutBehind`, and `plansBehindRef` on `project.sources`, and retains strictly validated canonical `task.sliceRef` values when the named slice is not loaded. Updated `docs/work-dashboard.md` and `PRIVACY.md` to document local read-only Git plan inspection and registered `plan-source.mjs` in `tests/out_of_box.py` with temporary-repo unit tests in `tests/work-dashboard.test.mjs`.

Rules:

- Every Git invocation in `tools/dashboard/plan-source.mjs` strips inherited `GIT_*` variables, sets `GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, and `GIT_TERMINAL_PROMPT=0`, passes `--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`, and `-c core.pager=cat`, disables configured clean/process/smudge/required filters on `git status`, and uses `windowsHide: true` with a 32 MiB `maxBuffer` on batched `cat-file --batch` reads.
- Auto-read a local remote-tracking default ref only when `HEAD` is on that resolved default branch, `ahead === 0`, `behind > 0`, `status --porcelain --untracked-files=all --ignored=matching -- docs/plans.md docs/plans` is empty, and `ls-files -v -- docs/plans.md docs/plans` has no `skip-worktree` or `assume-unchanged` flags; refuse `120000` symlinks (including `docs` or `docs/plans`) and `160000` gitlinks as `sources.plans: 'unavailable'` without `plansRef`, and fall back to the working tree with `plansCheckoutBehind` + `plansBehindRef` on local edits, divergence, or missing partial-clone blobs.
- Unloaded `task.sliceRef` values in `tools/dashboard/snapshot.mjs` are preserved only when they match `sliceRefPattern` exported by `tools/dashboard/observations.mjs`.

### Slice 2: Surface plan freshness and safe slice navigation in the Command Center UI

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** The Command Center coverage popover and All-projects overview clearly tell members when fresh plans are read from a remote-tracking ref or when a behind local checkout is kept due to local edits or divergence, and Timeline/Inspector slice jumps never cross into another project or select an unrelated slice when a task's `sliceRef` is not loaded in the current project.

**Changes for members** The Source & coverage status popover and Overview project rows show when the dashboard is reading fresh plans from `origin/main` while the local checkout is behind, flag an amber warning when local edits or divergence keep the dashboard on a behind working tree, and only offer slice jump buttons in Timeline when that slice exists in the active project's loaded plans.

The slice covers:

- Updating `summarizeCoverage()` in `assets/work-dashboard/work-model.js` to consume `sources.plansRef`, `sources.plansCheckoutBehind`, and `sources.plansBehindRef` (introduced by Slice 1):
  - When `sources.plansRef` is set: add an informational `Plans source` row (e.g. `origin/main (checkout 20 behind)`) without downgrading coverage pill health.
  - When `sources.plansRef` is absent and `sources.plansCheckoutBehind > 0`: add an amber `Plans checkout` row (e.g. `20 behind origin/main (working tree)`) and surface an amber `Checkout behind` coverage pill state when coverage is not already `Sources unavailable` or `Stale evidence`.
  - In All-projects overview (`!sources`): include behind working-tree project counts in the `Projects` coverage summary row.
- Updating `renderOverview()` in `assets/work-dashboard/work-view.js`:
  - Show a non-warning subtitle note (`Plans from <plansRef> · checkout <N> behind`) when fresh plans were read from a remote-tracking ref.
  - Show a warning indicator (`Checkout <N> behind <plansBehindRef>`) in the project row when the working tree was kept while behind the remote default ref.
- Keeping slice navigation scoped to the active project when a task carries a preserved `sliceRef` that is not in the active project's loaded slices:
  - In `assets/work-dashboard/timeline-view.js`, render the slice jump button (`↳ <sliceRef>`) only when `task.sliceRef` exists in the active project's loaded `slices` (matching the existing check in `assets/work-dashboard/work-view.js`'s task inspector).
  - In `selectSlice(ref)` in `assets/work-dashboard/work-view.js`, when `state.project` is already selected, do not switch to a different project that happens to share the same `sliceRef` and do not jump to an unrelated fallback slice when `ref` is absent from `state.project.slices`.
- Keeping all `assets/work-dashboard/*.js` edits free of DOM HTML sinks and inline style attributes (`Dashboard redesign` Decision 8).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` and `tests/timeline-view.test.mjs` verify:

- `summarizeCoverage()` and rendered Overview/Topbar DOM across all three checkout states (up-to-date, clean behind reading `origin/main`, and dirty/diverged behind showing working tree) in both project view and All-projects overview.
- Project A holding a task with unloaded `sliceRef: "search/2"` while Project B holds `"search/2"` renders no jump button in Project A's Timeline, and calling `selectSlice("search/2")` while Project A is active keeps Project A selected with no unrelated slice opened.
- All checks in `docs/contributing.md#validate` pass.

### Slice 3: Worktree project resolution and complete build/review observation publishing

- **Status:** merged in #173
- **Merge:** after testing

Added `registry.resolve(input)` in `tools/dashboard/registry.mjs` and `upshot dashboard resolve [PATH]` in `tools/dashboard/cli.mjs` to map repository roots, subdirectories, and linked Git worktrees to registered dashboard projects without mutating registrations, and updated `upshot-build`, `references/routed-assignments.md`, `docs/work-dashboard.md`, `PRIVACY.md`, and `tests/scenarios.md` to cover inline slice passes and build-scoped cross-provider reviews under the coordinator's single `runId`.

Rules:

- `dashboard resolve [PATH]` uses local read-only Git plumbing (`--no-optional-locks`, `GIT_OPTIONAL_LOCKS=0`, `GIT_NO_LAZY_FETCH=1`, `GIT_TERMINAL_PROMPT=0`) and matches in strict order: exact registered root, unique Git common-dir, `ambiguous: true` on multiple common-dir matches, or `registered: false`.
- `dashboard remove` matches only registered ID or registered root path and refuses linked worktree paths.
- Build coordinators resolve `projectId` once at build start, publish external launches, inline slice passes (with a stable task `id` and run-scoped per-pass `attemptId`, completing on park at a ready PR), and `kind: "review"` attempts under one `runId`, and never publish heartbeats or completions from PR/CI status alone.

## Considered and set aside

- **Running `git fetch` automatically inside `GET /api/snapshot`:** Rejected because the loopback dashboard server and snapshot helper must never make outbound network requests or mutate local Git state (`PRIVACY.md` and `tests/out_of_box.py`). Linked worktree builds already fetch into the shared `.git` object store, so reading local `refs/remotes/origin/*` with `GIT_NO_LAZY_FETCH=1` solves the staleness problem offline.
- **Querying T3 threads directly from the dashboard server:** Rejected because the dashboard is portable across hosts (Claude Code, Codex, Antigravity, T3 Code) and the loopback server starts no host CLIs. Publishing from the build coordinator (including inline slice passes and reviews) keeps the observation store host-agnostic and works with live polling.
- **Letting `dashboard remove` accept linked worktree paths:** Rejected to avoid accidentally removing a repository registration when someone invokes `remove` from a disposable worktree.

## Risks

- **Local remote-tracking ref stale when no worktree fetched recently:** If neither the main checkout nor any worktree has fetched recently, `refs/remotes/origin/main` matches local `main` and no newer plans exist locally. This is unavoidable without network calls and matches Upshot's offline read-only boundary; once any worktree fetches or pushes, the shared `.git` ref updates automatically.
- **Git subprocess latency or large plan sets during 60-second live polls:** Spawning one `git show` per plan file would be slow on Windows for repositories with 30+ plans, and Node's default 1 MiB `execFileSync` buffer would truncate large plan sets. Slice 1 batches all blob reads into a single `git --no-optional-locks cat-file --batch` call with an explicit 32 MiB `maxBuffer`.
- **Partial clones missing blobs locally:** On `--filter=blob:none` clones, `cat-file --batch` would trigger network fetches unless `GIT_NO_LAZY_FETCH=1` is set. Slice 1 always sets `GIT_NO_LAZY_FETCH=1` and falls back to the local working tree with `plansCheckoutBehind` + `plansBehindRef` when a blob is absent locally.
- **Skill prose ignored during long inline builds:** Putting `upshot dashboard resolve` in Step 2 (once at build start) and explicit per-pass publish callouts in Step 5's inline path, Step 6 / `monitor-slices.md`, and `review-during-a-build.md` removes the ambiguity that caused inline coordinators to skip publishing, and Slice 3 adds dedicated behavior scenarios in `tests/scenarios.md` to verify it.
