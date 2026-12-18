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
- **Depends on Slice 1:** Slice 2 consumes the `sources.plansRef`, `sources.plansCheckoutBehind`, `sources.plansBehindRef`, and preserved `task.sliceRef` snapshot fields introduced by Slice 1.

## Slices

### Slice 1: Read fresh default-branch plans from local Git refs

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 17, 2026.

**Outcome** When a registered Git checkout is cleanly behind its local remote-tracking default branch, `buildDashboardSnapshot()` reads `docs/plans.md` and `docs/plans/*.md` from that local Git ref with zero network calls and zero repository writes, preserves strictly validated `sliceRef` values on tasks, and reports plan-source freshness metadata on `project.sources`.

**Changes for members** The work dashboard immediately reflects plans and slice status merged onto `origin/main` (or the repository's local remote-tracking default branch) by worktree builds even when the registered local checkout has not been pulled yet.

The slice covers:

- Adding `tools/dashboard/plan-source.mjs` (registered in `HELPERS` in `tests/out_of_box.py` under `"plan tools"`) to load plans for a registered project root using strictly local, read-only Git plumbing:
  - Every `execFileSync('git', ...)` invocation strips inherited `GIT_*` environment variables and explicitly sets `GIT_NO_LAZY_FETCH: '1'` (preventing partial clones such as `--filter=blob:none` from fetching missing blobs over the network or writing to `.git/objects`), `GIT_OPTIONAL_LOCKS: '0'`, and `GIT_TERMINAL_PROMPT: '0'`, passes `--no-optional-locks` to `git` (so `git status` never refreshes `.git/index` or contends on `index.lock`), and sets `windowsHide: true`.
  - Verify `entry.path` is canonical, non-UNC, and a verified Git repository root (`rev-parse --path-format=absolute --show-toplevel` equals `entry.path`). Non-Git directories fall back unchanged to `safePlanSource(entry.path)` + `loadPlans(entry.path)` with no extra `sources` fields.
- Default-branch and eligibility rules for reading a local remote-tracking ref instead of the working tree:
  - Resolve the local remote-tracking default ref without contacting any remote, accepting only validated `refs/remotes/...` names without `..`, whitespace, or control characters and verifying the ref points to a commit (`rev-parse --verify --quiet <ref>^{commit}`):
    - Read `refs/remotes/origin/HEAD` via `symbolic-ref --quiet` and verify its target commit exists (ignoring a dangling `origin/HEAD`).
    - Read the current branch (`symbolic-ref --quiet --short HEAD`, empty if detached) and its upstream (`rev-parse --symbolic-full-name @{u}`).
    - When `origin/HEAD` is valid, use it as the default ref — except when the current branch is `main` or `master`, tracks a valid `refs/remotes/origin/<currentBranch>` different from `origin/HEAD` (for example a stale `origin/HEAD -> origin/master` after a rename to `main`), and `HEAD` is an ancestor of `@{u}` while not behind `origin/HEAD` (or `origin/HEAD` is an older renamed branch), in which case prefer `@{u}`.
    - When `origin/HEAD` is unset or dangling, treat the current branch as the default branch **only** when the current branch is `main` or `master` and its `@{u}` resolves to a valid `refs/remotes/origin/<currentBranch>` (or `refs/remotes/origin/<currentBranch>` exists), so a clean feature branch behind `origin/feature` is never mistaken for the default branch.
  - Auto-read the remote-tracking default ref **only** when all four hold: `HEAD` is on that resolved default branch, `rev-list --left-right --count HEAD...<ref>` reports `ahead === 0` and `behind > 0`, and `git --no-optional-locks -C <path> status --porcelain --untracked-files=all -- docs/plans.md docs/plans` is empty (the explicit `--untracked-files=all` overrides `status.showUntrackedFiles=no` so untracked draft plans are never hidden).
  - Read `docs/plans.md` and top-level `docs/plans/*.md` entries from `<ref>` via `git --no-optional-locks ls-tree -z <ref> -- docs/plans.md docs/plans/` and a single `git --no-optional-locks cat-file --batch` call keyed by blob OID with an explicit `maxBuffer` of 32 MiB (avoiding Node's 1 MiB default `ENOBUFS` on large repositories), parsing each blob's byte length from the header so multi-byte UTF-8 and CRLF stay exact.
- Explicit failure and refusal semantics for remote-ref reads:
  - **Disallowed tree entry (`120000` symlink or `160000` gitlink in `docs/plans.md` or top-level `docs/plans/*.md` on `<ref>`):** refuse the remote plan tree and return `slices: null` (`sources.plans: 'unavailable'`, omitting `plansRef`, matching `safePlanSource`'s refusal posture).
  - **Missing `docs/plans.md` or `docs/plans/` on `<ref>` (valid tree with no plans):** return `slices: null` (`sources.plans: 'unavailable'`, with `plansRef: shortRef` and `plansCheckoutBehind: behind`).
  - **Incomplete local object store or Git read error (such as a missing blob in a partial clone under `GIT_NO_LAZY_FETCH=1`, or buffer/plumbing failure):** fall back to reading the local working tree via `safePlanSource(entry.path)` + `loadPlans(entry.path)`, omit `plansRef`, and set `plansCheckoutBehind: behind` and `plansBehindRef: shortRef`.
  - **Dirty `docs/plans*`, `ahead > 0`, detached `HEAD`, or non-default branch:** keep reading the local working tree via `safePlanSource` + `loadPlans` so local work is never hidden; if the resolved remote default ref has `behind > 0` commits not in `HEAD`, set `plansCheckoutBehind: behind` and `plansBehindRef: shortRef`.
- Adding optional backward-compatible fields to `project.sources` in `tools/dashboard/snapshot.mjs`:
  - Remote-ref read: `plansRef` (short ref such as `'origin/main'`) and `plansCheckoutBehind` (positive integer).
  - Working-tree read while behind remote default: `plansCheckoutBehind` (positive integer) and `plansBehindRef` (short ref such as `'origin/main'`), with `plansRef` omitted.
  - Up-to-date checkout, no remote default ref, or non-Git directory: omit `plansRef`, `plansCheckoutBehind`, and `plansBehindRef`.
- Preserving strictly validated `task.sliceRef` in `tools/dashboard/snapshot.mjs`: when `byRef.get(task?.sliceRef)` is absent, retain `task.sliceRef` **only** when it matches the same canonical `sliceRefPattern` (`/^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/`) enforced by `tools/dashboard/observations.mjs`, omitting malformed or control-character strings even when supplied via `--observations FILE`.
- Updating `docs/work-dashboard.md` and `PRIVACY.md` (including its "Last changed" date) to document local read-only Git ref/object plan inspection and correct existing statements that say the loopback server starts "no external CLI" so both files accurately state that the server runs only local read-only Git commands (with lazy fetch and optional index locks disabled), starts no other external CLI, writes nothing to tracked repositories, and makes no outbound network request.

**Verify** Unit tests using temporary bare-remote, local-clone, partial-clone, and linked-worktree Git repositories cover:

- Clean default checkout behind `origin/main` reads fresh plans from `origin/main` and sets `plansRef` + `plansCheckoutBehind`.
- Touching an unchanged tracked plan file and taking a snapshot leaves `.git/index` byte-identical (`--no-optional-locks` + `GIT_OPTIONAL_LOCKS=0`).
- Partial clone (`--filter=blob:none`) with a missing remote plan blob spawns no network fetch (`GIT_NO_LAZY_FETCH=1`), leaves the blob missing, and falls back to the working tree with `plansCheckoutBehind` + `plansBehindRef`.
- Dirty `docs/plans.md` or untracked `docs/plans/draft.md` even with `status.showUntrackedFiles=no` keeps the working tree and sets `plansCheckoutBehind` + `plansBehindRef`.
- `origin/HEAD` unset on `feature` behind `origin/feature` keeps the working tree; stale `origin/HEAD -> origin/master` while on `main` behind `origin/main` resolves `origin/main`.
- Remote plans totalling over 1 MiB load completely without `ENOBUFS`.
- Symlink (`120000`) in `docs/plans/` on the remote ref yields `slices: null` and `sources.plans: 'unavailable'`; missing `docs/plans.md` on the remote ref yields `slices: null` with `plansRef` + `plansCheckoutBehind`.
- Up-to-date, remote-less, and non-Git directories keep unchanged output; `GIT_*` env vars are isolated; malformed `sliceRef` values passed via `--observations` (e.g. `"not a ref\u0007"`) are omitted while valid unloaded `sliceRef` values are preserved.
- All checks in `docs/contributing.md#validate` pass, including `python tests/out_of_box.py`, and neither `docs/work-dashboard.md` nor `PRIVACY.md` claims "no external CLI" without excepting local read-only Git.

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build by the user on Dec 17, 2026.

**Outcome** Build coordinators running from a repository root or any linked Git worktree can resolve their registered dashboard project in one read-only command with unambiguous handling of duplicate worktree registrations, and `upshot-build` publishes verified observations for external launches, inline slice execution, and build-scoped cross-provider reviews without conflating PR/CI status with live assignment verification.

**Changes for members** Running `upshot dashboard resolve [PATH]` maps a repository or linked worktree to its registered dashboard project without mutating registrations, and single-thread or inline slice builds plus their cross-provider reviews appear live in the dashboard's active tasks and timeline.

The slice covers:

- Adding `registry.resolve(input = process.cwd())` in `tools/dashboard/registry.mjs` and the CLI subcommand `upshot dashboard resolve [PATH]` in `tools/dashboard/cli.mjs`:
  - Verify `input` is a non-UNC local path, canonicalize it, and run local read-only `git --no-optional-locks -C <path> rev-parse --path-format=absolute --show-toplevel --git-common-dir` (stripping `GIT_*` env vars, setting `GIT_OPTIONAL_LOCKS: '0'`, `GIT_NO_LAZY_FETCH: '1'`, `GIT_TERMINAL_PROMPT: '0'`, and `windowsHide: true`).
  - Match in strict precedence order:
    1. **Exact registered root match:** if canonical `show-toplevel` equals a registered entry's canonical `path` (whether `input` is that root or a subdirectory inside it), return `{ registered: true, ambiguous: false, project: entry }`.
    2. **Unique Git common-dir match:** otherwise compare canonical `--git-common-dir` against all registered entries' canonical Git common directories. If exactly one matches, return `{ registered: true, ambiguous: false, project: entry }`.
    3. **Ambiguous match:** if multiple registered entries share that Git common directory (for example both a main root and a linked worktree were registered) and `input` is a third worktree, return `{ registered: false, ambiguous: true, project: null, matches }` (exiting `0`) so the coordinator never confuses ambiguity with an unregistered project and can skip misattribution with a clear note.
    4. **Unregistered or outside Git:** return `{ registered: false, ambiguous: false, project: null }` (exiting `0`, never creating or mutating any registration).
  - Keep `dashboard remove` strictly matched against registered ID or registered root path so passing a linked worktree path never unregisters the main repository.
- Updating `skills/upshot-build/SKILL.md`:
  - In Step 2 ("Record authority and merge the status pull request"): run `upshot dashboard resolve` once at build start, record `projectId` when `registered: true` (skip quietly when `registered: false && !ambiguous`; note the ambiguity and skip publication when `ambiguous: true`), and generate one `runId` UUID kept in the coordinator's run record.
  - In Step 5 ("Launch each slice") under "In this session, one after another", define the exact inline publication lifecycle matching `mergeAttempt`'s immutable-terminal contract:
    - Use a stable opaque task `id` for the slice (e.g. `<plan>-<slice-id>`) and a distinct `attemptId` per active coding pass (e.g. `<task-id>-inline-1`, incrementing to `<task-id>-inline-2` on follow-up edits).
    - Publish `started` (with `sliceRef`, display title, and the coordinator's confirmed harness and model) when starting the slice's coding pass, and verified heartbeats only during active coordinator work on that pass.
    - Publish `completed` for that `attemptId` when the slice finishes **or** when it is parked at a green, ready pull request waiting for user testing (before moving on to another slice or ending the turn), so a parked slice does not remain active alongside later work.
    - If user feedback ("changes needed") or review findings trigger another coding pass on that slice, publish a new `attemptId` under the same task `id` (`started` -> `completed`), and publish `cancelled` or `failed` if an active pass is dropped or aborted.
  - In Step 6 ("Monitor, check, and merge") and `skills/upshot-build/references/monitor-slices.md`: preserve the existing verification boundary from `references/routed-assignments.md` — publish heartbeats **only** on verified host/thread run checks (never from CI or PR status alone), and publish terminal states (`completed`, `cancelled`, `failed`) when the **host** confirms a child run has ended (for example at a ready PR waiting for testing, or on stop/failure), not delayed until PR merge. When follow-up fixes resume or relaunch a child for that slice, publish a new `attemptId` under the same task `id`.
- Updating `skills/upshot-build/references/review-during-a-build.md` to link `publish-dashboard-observations` when reserving/starting a cross-provider review (`kind: "review"`), on qualifying replacement attempts (distinct `attemptId` under the same review task `id`), and when a review report arrives or terminates (`completed`, `failed`, `cancelled`).
- Updating `references/routed-assignments.md#publish-dashboard-observations`, `docs/work-dashboard.md`, and `PRIVACY.md` (including its "Last changed" date) to document `upshot dashboard resolve [PATH]` and confirm that external routed launches, inline coordinator slice passes, and build-scoped cross-provider reviews all publish under the coordinator's single `runId` while keeping PR/CI status separate from live assignment verification.
- Adding repeatable behavior scenarios to `tests/scenarios.md` covering:
  1. An inline build coordinator running from a linked worktree resolves its registered project via `upshot dashboard resolve`, parks slice A (`attemptId` 1 -> `completed`), starts slice B (`attemptId` 1 -> `started`), and handles "changes needed" on slice A with a new `attemptId` (`attemptId` 2 -> `started` -> `completed`) under slice A's task `id`.
  2. An external child worker ending at a ready PR waiting for testing is published `completed` from host run evidence (not held open until merge), with no heartbeat published from a PR check alone.
  3. A build coordinator starting a cross-provider review publishes `kind: "review"` on start, replacement (new `attemptId`), and completion.

**Verify** Unit tests in `tests/work-dashboard.test.mjs` cover `dashboard resolve` from a registered repo root, a subdirectory, a linked worktree root, a linked worktree subdirectory, an unregistered repo, a non-Git directory, exact-root precedence when both a main root and a linked worktree are registered, `ambiguous: true` from a third linked worktree in that setup, and `dashboard remove` refusing a linked worktree path. All checks in `docs/contributing.md#validate` pass, and the new behavior scenarios in `tests/scenarios.md` verify the updated build and review publishing decisions.

## Considered and set aside

- **Running `git fetch` automatically inside `GET /api/snapshot`:** Rejected because the loopback dashboard server and snapshot helper must never make outbound network requests or mutate local Git state (`PRIVACY.md` and `tests/out_of_box.py`). Linked worktree builds already fetch into the shared `.git` object store, so reading local `refs/remotes/origin/*` with `GIT_NO_LAZY_FETCH=1` solves the staleness problem offline.
- **Querying T3 threads directly from the dashboard server:** Rejected because the dashboard is portable across hosts (Claude Code, Codex, Antigravity, T3 Code) and the loopback server starts no host CLIs. Publishing from the build coordinator (including inline slice passes and reviews) keeps the observation store host-agnostic and works with live polling.
- **Letting `dashboard remove` accept linked worktree paths:** Rejected to avoid accidentally removing a repository registration when someone invokes `remove` from a disposable worktree.

## Risks

- **Local remote-tracking ref stale when no worktree fetched recently:** If neither the main checkout nor any worktree has fetched recently, `refs/remotes/origin/main` matches local `main` and no newer plans exist locally. This is unavoidable without network calls and matches Upshot's offline read-only boundary; once any worktree fetches or pushes, the shared `.git` ref updates automatically.
- **Git subprocess latency or large plan sets during 60-second live polls:** Spawning one `git show` per plan file would be slow on Windows for repositories with 30+ plans, and Node's default 1 MiB `execFileSync` buffer would truncate large plan sets. Slice 1 batches all blob reads into a single `git --no-optional-locks cat-file --batch` call with an explicit 32 MiB `maxBuffer`.
- **Partial clones missing blobs locally:** On `--filter=blob:none` clones, `cat-file --batch` would trigger network fetches unless `GIT_NO_LAZY_FETCH=1` is set. Slice 1 always sets `GIT_NO_LAZY_FETCH=1` and falls back to the local working tree with `plansCheckoutBehind` + `plansBehindRef` when a blob is absent locally.
- **Skill prose ignored during long inline builds:** Putting `upshot dashboard resolve` in Step 2 (once at build start) and explicit per-pass publish callouts in Step 5's inline path, Step 6 / `monitor-slices.md`, and `review-during-a-build.md` removes the ambiguity that caused inline coordinators to skip publishing, and Slice 3 adds dedicated behavior scenarios in `tests/scenarios.md` to verify it.
