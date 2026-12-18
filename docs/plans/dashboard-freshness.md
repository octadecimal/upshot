# Dashboard freshness and build observations

**Status:** proposed

Proposed on Dec 17, 2026 after diagnosing why the work dashboard showed only one plan and one assignment during parallel worktree builds. No slices are authorized yet.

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
- **Depends on Slice 1:** Slice 2 consumes the `sources.plansRef`, `sources.plansCheckoutBehind`, and `sources.plansBehindRef` snapshot fields introduced by Slice 1.

## Slices

### Slice 1: Read fresh default-branch plans from local Git refs

- **Status:** proposed

**Outcome** When a registered Git checkout is cleanly behind its local remote-tracking default branch, `buildDashboardSnapshot()` reads `docs/plans.md` and `docs/plans/*.md` from that local Git ref with zero network calls and zero working-tree changes, preserves validated `sliceRef` values on tasks, and reports plan-source freshness metadata on `project.sources`.

**Changes for members** The work dashboard immediately reflects plans and slice status merged onto `origin/main` (or the repository's local remote-tracking default branch) by worktree builds even when the registered local checkout has not been pulled yet.

The slice covers:

- Adding `tools/dashboard/plan-source.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under `"plan tools"`) to load plans for a registered project root with local read-only Git plumbing only (`execFileSync('git', ...)` with all `GIT_*` environment variables stripped and `windowsHide: true`; no `git fetch` or network calls, and no writes to the repository).
- Eligibility rules for reading a remote-tracking ref instead of the working tree:
  - Verify `entry.path` is canonical, non-UNC, and a verified Git repository root (`rev-parse --path-format=absolute --show-toplevel` equals `entry.path`). Non-Git directories fall back unchanged to `safePlanSource(entry.path)` + `loadPlans(entry.path)` with no extra `sources` fields.
  - Resolve the local remote-tracking default ref without contacting any remote: check `symbolic-ref --quiet refs/remotes/origin/HEAD` and the current branch's upstream (`rev-parse --symbolic-full-name @{u}`), accepting only validated `refs/remotes/...` refs without `..`, whitespace, or control characters.
  - Auto-read the remote-tracking ref **only** when all four hold: `HEAD` is on the default branch (matching `origin/HEAD`, or matching its own `refs/remotes/*` upstream when `origin/HEAD` is unset), `rev-list --left-right --count HEAD...<ref>` reports `ahead === 0` and `behind > 0`, and `git status --porcelain -- docs/plans.md docs/plans` is empty (no uncommitted or untracked changes to plan files).
  - Read `docs/plans.md` and top-level `docs/plans/*.md` entries from `<ref>` via `git ls-tree -z <ref> -- docs/plans.md docs/plans/` and a single `git cat-file --batch` call keyed by blob OID, parsing sizes in bytes so multi-byte UTF-8 and CRLF stay exact. Refuse any `docs/plans.md` or `docs/plans/*.md` tree entry whose mode is not a regular file blob (`100644` or `100755`), rejecting `120000` symlinks and `160000` gitlinks.
  - When the checkout has local plan edits (`status --porcelain` non-empty), local commits ahead (`ahead > 0`), detached `HEAD`, or a non-default branch, keep reading the working tree via `safePlanSource` + `loadPlans` so local work is never hidden.
- Adding optional backward-compatible fields to `project.sources` in `tools/dashboard/snapshot.mjs`:
  - When plans were read from the local remote-tracking ref: set `plansRef` (short ref such as `'origin/main'`) and `plansCheckoutBehind` (positive integer).
  - When plans were read from the local working tree while the local remote-tracking default ref is ahead of `HEAD`: omit `plansRef`, and set `plansCheckoutBehind` (positive integer) and `plansBehindRef` (short ref such as `'origin/main'`).
  - When the checkout is up to date, has no remote-tracking default ref, or is not a Git repository: omit `plansRef`, `plansCheckoutBehind`, and `plansBehindRef`.
- Preserving validated `task.sliceRef` in `tools/dashboard/snapshot.mjs` (`sliceRef: slice?.ref ?? text(task?.sliceRef)`) so observations keep their slice reference even when a plan is unavailable or missing from the loaded slice set.
- Updating `docs/work-dashboard.md` and `PRIVACY.md` (including its "Last changed" date) to document local read-only Git ref/object plan inspection and confirm that no network fetch or repository write occurs.

**Verify** Unit tests using temporary bare-remote, local-clone, and linked-worktree Git repositories cover: clean default checkout behind `origin/main` (reads fresh plans from `origin/main` and sets `plansRef` + `plansCheckoutBehind`); dirty `docs/plans.md` or `docs/plans/*.md` behind `origin/main` (keeps working tree and sets `plansCheckoutBehind` + `plansBehindRef`); diverged or feature-branch checkout behind `origin/main` (keeps working tree and reports `plansCheckoutBehind` + `plansBehindRef`); up-to-date, remote-less, and non-Git directories (unchanged output); symlink (`120000`) in `docs/plans/` on the remote ref (refused); `GIT_*` env isolation; preserved `task.sliceRef` when plans are unavailable; and all checks in `docs/contributing.md#validate` including `python tests/out_of_box.py`.

### Slice 2: Surface plan freshness in the Command Center UI

- **Status:** proposed
- **Depends on:** Slice 1

**Outcome** The Command Center coverage popover and All-projects overview clearly tell members when fresh plans are being read from a remote-tracking ref or when a behind local checkout is kept due to local edits or divergence.

**Changes for members** The Source & coverage status popover and Overview project rows show when the dashboard is reading fresh plans from `origin/main` while the local checkout is behind, and flag an amber warning when local edits or divergence keep the dashboard on a behind working tree.

The slice covers:

- Updating `summarizeCoverage()` in `assets/work-dashboard/work-model.js` to consume `sources.plansRef`, `sources.plansCheckoutBehind`, and `sources.plansBehindRef` (introduced by Slice 1):
  - When `sources.plansRef` is set: add an informational `Plans source` row (e.g. `origin/main (checkout 20 behind)`) without downgrading coverage pill health.
  - When `sources.plansRef` is absent and `sources.plansCheckoutBehind > 0`: add an amber `Plans checkout` row (e.g. `20 behind origin/main (working tree)`) and surface an amber `Checkout behind` coverage pill state when coverage is not already `Sources unavailable` or `Stale evidence`.
  - In All-projects overview (`!sources`): include behind working-tree project counts in the `Projects` coverage summary row.
- Updating `renderOverview()` in `assets/work-dashboard/work-view.js`:
  - Show a non-warning subtitle note (`Plans from <plansRef> · checkout <N> behind`) when fresh plans were read from a remote-tracking ref.
  - Show a warning indicator (`Checkout <N> behind <plansBehindRef>`) in the project row when the working tree was kept while behind the remote default ref.
- Keeping all `assets/work-dashboard/*.js` edits free of DOM HTML sinks and inline style attributes (`Dashboard redesign` Decision 8).

**Verify** Unit tests in `tests/work-dashboard.test.mjs` verify `summarizeCoverage()` and rendered Overview/Topbar DOM across all three states (up-to-date checkout, clean behind checkout reading `origin/main`, and dirty/diverged behind checkout showing working tree) in both project view and All-projects overview, alongside all checks in `docs/contributing.md#validate`.

### Slice 3: Worktree project resolution and complete build/review observation publishing

- **Status:** proposed

**Outcome** Build coordinators running from a repository root or any linked Git worktree can resolve their registered dashboard project in one read-only command, and `upshot-build` publishes verified observations for external launches, inline slice execution, and build-scoped cross-provider reviews.

**Changes for members** Running `upshot dashboard resolve [PATH]` maps a repository or linked worktree to its registered dashboard project without mutating registrations, and single-thread or inline slice builds plus their cross-provider reviews appear live in the dashboard's active tasks and timeline.

The slice covers:

- Adding `registry.resolve(input = process.cwd())` in `tools/dashboard/registry.mjs` and the CLI subcommand `upshot dashboard resolve [PATH]` in `tools/dashboard/cli.mjs`:
  - Resolve `input` (defaulting to `process.cwd()`) to its canonical Git common directory via local read-only `git -C <path> rev-parse --path-format=absolute --show-toplevel --git-common-dir` (stripping `GIT_*` env vars, `windowsHide: true`, refusing UNC paths), and match it against registered project entries' canonical Git common directories.
  - Return structured JSON `{ registered: true, project: { id, path, name } }` on an unambiguous match, and `{ registered: false, project: null }` when unregistered, ambiguous, or outside Git (exiting `0` without creating or mutating any registration).
  - Keep `dashboard remove` strictly matched against registered ID or registered root path so passing a linked worktree path never unregisters the main repository.
- Updating `skills/upshot-build/SKILL.md`:
  - In Step 2 ("Record authority and merge the status pull request"): resolve dashboard registration once per build run via `upshot dashboard resolve`, record `projectId` if registered (skip quietly when unregistered), and generate one `runId` UUID for the coordinator's run record.
  - In Step 5 ("Launch each slice") under "In this session, one after another": require publishing `started` (with `sliceRef`, title, and the coordinator's confirmed harness and model), heartbeats on verified progress/PR checks, and terminal `completed`, `cancelled`, or `failed` observations using the same publication contract as external launches.
  - In Step 6 ("Monitor, check, and merge") and `skills/upshot-build/references/monitor-slices.md`: publish verified heartbeats on host/PR progress checks and terminal updates on merge, cancellation, or lost/replaced owner transitions.
- Updating `skills/upshot-build/references/review-during-a-build.md` to link `publish-dashboard-observations` when reserving/starting a cross-provider review (`kind: "review"`), on qualifying replacement attempts (using a new `attemptId` under the same review task `id`), and when a review report arrives or terminates.
- Updating `references/routed-assignments.md#publish-dashboard-observations`, `docs/work-dashboard.md`, and `PRIVACY.md` (including its "Last changed" date) to document `upshot dashboard resolve [PATH]` and confirm that external launches, inline coordinator slices, and build-scoped cross-provider reviews all publish under the coordinator's single `runId`.
- Adding repeatable behavior scenarios to `tests/scenarios.md` verifying that a build coordinator running a slice inline and starting a cross-provider review from a linked worktree resolves its registered project via `upshot dashboard resolve` and publishes `started` and terminal observations for both.

**Verify** Unit tests in `tests/work-dashboard.test.mjs` cover `dashboard resolve` from a registered repo root, a subdirectory, a linked worktree root, a linked worktree subdirectory, an unregistered repo, and a non-Git directory, plus confirm `dashboard remove` refuses a linked worktree path. All checks in `docs/contributing.md#validate` pass, and the new behavior scenarios in `tests/scenarios.md` verify the updated build and review publishing decisions.

## Considered and set aside

- **Running `git fetch` automatically inside `GET /api/snapshot`:** Rejected because the loopback dashboard server and snapshot helper must never make outbound network requests or mutate local Git state (`PRIVACY.md` and `tests/out_of_box.py`). Linked worktree builds already fetch into the shared `.git` object store, so reading local `refs/remotes/origin/*` solves the staleness problem offline.
- **Querying T3 threads directly from the dashboard server:** Rejected because the dashboard is portable across hosts (Claude Code, Codex, Antigravity, T3 Code) and the loopback server starts no host CLIs. Publishing from the build coordinator (including inline slices and reviews) keeps the observation store host-agnostic and works with live polling.
- **Letting `dashboard remove` accept linked worktree paths:** Rejected to avoid accidentally removing a repository registration when someone invokes `remove` from a disposable worktree.

## Risks

- **Local remote-tracking ref stale when no worktree fetched recently:** If neither the main checkout nor any worktree has fetched recently, `refs/remotes/origin/main` matches local `main` and no newer plans exist locally. This is unavoidable without network calls and matches Upshot's offline read-only boundary; once any worktree fetches or pushes, the shared `.git` ref updates automatically.
- **Git subprocess latency during 60-second live polls:** Spawning one `git show` per plan file would be slow on Windows for repositories with 30+ plans. Slice 1 avoids this by batching all blob reads into a single `git cat-file --batch` invocation after `git ls-tree -z`.
- **Skill prose ignored during long inline builds:** Putting `upshot dashboard resolve` in Step 2 (once at build start) and explicit publish callouts in Step 5's inline path, Step 6 / `monitor-slices.md`, and `review-during-a-build.md` removes the ambiguity that caused inline coordinators to skip publishing, and Slice 3 adds dedicated behavior scenarios in `tests/scenarios.md` to verify it.
