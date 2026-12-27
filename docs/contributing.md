# Contributing

Every change goes through a pull request, and [AGENTS.md](../AGENTS.md) has
the repository's rules. Run the checks below before pushing.

## Plan compatibility

Upshot 3.0 must accept every valid Upshot 2.0 planning index and plan
without edits, conversion, new fields or dashboard registration. Preserve
slice references, states, approvals, merge policies, custom fields, gates,
dependencies, readiness and links to approved mockups.

Before releasing 3.0, run the plan tests under [Validate](#validate) against
the release candidate. The 2.0 compatibility cases must pass on the original
inputs. Check that `plans check` accepts them and that, in a complete Git
checkout, `plans status --json` and `plans ready --all --json` preserve the
states and readiness from the `v2.0.0` tag.
All three commands must leave the files untouched. A regression blocks the
release. Fix the reader and add a reproducing case. Keep the original
fixture and its 2.0 expectations intact.

## Validate

Validation uses the Node.js and Python under
[Requirements](../README.md#requirements), and development-only PyYAML:

```text
python tests/out_of_box.py
python tests/built_files.py check
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
python tests/baseline_lines.py check
node --test "app/tests/installed/*.test.mts"
(cd tests/fixtures/sample-repo && node --test)
node app/cli/entry.ts plans check
node tools/upshot.mjs plans check
```

The dashboard app has its own toolchain in `app/`. Run these there:

```text
npm ci --ignore-scripts
npm run check
npm run journeys
```

The plan and routing tests live in `app/tests/unit/` and run with `npm run check`.
`node app/cli/entry.ts plans check` runs the plan command directly from source.
`node tools/upshot.mjs plans check` uses `dist/`, where edits take effect after a build.
`npm run build` writes a fresh build to `app/.build/` for local verification.
`tests/fixtures/sample-repo/` is a small sample repository with two plans.
`app/tests/unit/tool-plans/commands.test.ts` commits a temporary copy and compares
the tools' output with
`tests/fixtures/sample-repo-expected/`; regenerate those files after a
deliberate change with
`UPSHOT_UPDATE_EXPECTED=1 node --test app/tests/unit/tool-plans/commands.test.ts` and review
the diff. The next line runs the sample's own tests, and the last one checks
this repository's own plans; run it from the repository root.

`python tests/out_of_box.py` runs every helper with a search path that holds
only Node.js, Python, and Git, and prints each program that path reaches. It
also reads each helper's source and fails one that imports a package, or that
names a program to start other than itself, Git, or, in the preview, the
system's browser opener. A file added to `skills/*/scripts/`, `scripts/`, or
`tools/` fails it until the run covers that file. CI passes
`--strict`, which also needs exactly the lowest supported versions and a
Python install that holds no package, so they run it before `pip install`.
When Python starts a program on Windows, the system folders are searched
whatever the search path holds, so there the source check is what stops a
Python helper from starting a system program.

### The dashboard app and its built files

`app/` holds the TypeScript source of the 4.0 dashboard, and `dist/` holds its
committed build, so a member needs no install step. The toolchain stays in
`app/`: npm would install every development package for a member if the root
`package.json` had a script, a workspace or a dependency, and a package test fails
one that does.

- `npm run check` runs the lint, type and unit checks. The lint rules hold the
  boundaries: the client never imports the server, areas meet through their
  `index.ts`, one module may start programs, and the server and commands have only the
  following ways to make connections. One module, `app/cli/loopback/`, lets a command ask the server on
  the same machine, and one, `app/server/port/`, lets the server see whether a port of
  that machine is taken. The HTTPS callers are `app/server/devices/tailscale.ts`
  for this PC’s Serve check and `app/server/machines/transport.ts` for the
  pinned machine receiver. A comment cannot turn a rule off.
- `npm run build` writes a build to `app/.build/`, which Git ignores.
  `npm run build -- --dist` replaces `dist/`. Only a slice or release that
  [AGENTS.md](../AGENTS.md#application-code) names commits that. A release
  rebuilds `dist/` after the version bump, before validation.
- The journeys never change this computer's login settings. The one test that does runs
  only on the Windows CI machine, which is thrown away, and refuses to run anywhere else.
- `npm run journeys` builds, runs the built command and server in temporary home
  folders, and opens the page in Chromium and Firefox. Windows uses the installed
  Edge and leaves Firefox out, unless `PLAYWRIGHT_BROWSERS_PATH` names a folder that
  has Chromium and Firefox, in which case it uses both. Elsewhere, run `npx playwright install chromium firefox` once.
  The upgrade journeys need the commits for `v3.5.0` and the earlier dashboard
  preview. In a shallow checkout, fetch them with
  `git fetch origin 4cfdd3251fd2bdcb899889b221eb2a9b5810c4fa 9b1707fad624582b5b13d6a48c3e429474d7f0e9`.
- `npm run demo` opens the last `npm run build` over invented data. It has a server and a
  temporary home folder of its own, which `npm run demo -- stop` removes. With
  `-- --no-open` it prints a link.
- After a build, `node tests/phone-demo.ts` opens the demo as a paired phone sees
  it, in a narrow browser window. Closing the window stops it.
- After a build and `npx playwright install chromium`, run `node tests/capture.ts`
  for the README and site images. It uses only the demo in a temporary home.
- `npm run dev` serves every shared component at `/gallery.html`. Set the home folder to a
  temporary one first. A control, mark or state that two screens need goes in
  `app/client/ui/`, and into that gallery, which a journey checks at each width.
- A package whose code ends up in the build must be in `app/build/packages.ts` with
  its license. The build fails for one that is not, that states another license,
  or that has no license text.

`dist/build.json` records the version, whether the build is released, a hash of the
source and a hash of each file. `python tests/built_files.py check` fails when a
file does not match, when the folder holds another file, or when a built module loads
something that is not built in. It does not compare `dist/` with `app/`, which
may be ahead. A pull request that changes `dist/` also builds its own head commit on
Ubuntu and Windows, and fails unless the result is identical. The
out-of-the-box run then starts the built files from a copy of each host's
layout.

### The other checks

`python tests/baseline_lines.py check` hashes every line of 30 characters or
more in every tracked file and fails, with the path and line number, when a
hash is in `tests/baseline-line-hashes.txt`. That file holds hashes only, and
the check fetches nothing. The check has a short list of exact lines it
allows, each with its reason. Reword any other line it reports.

`tests/test_package.py` also fails when a shipped file names a project that
uses Upshot or a skill name from before 2.0, when versions differ across the
plugin manifests and `package.json`, and when the skill count or version that
the README or the [install guide](install.md) states drifts from them. It fails
the plugin's earlier name, in any letter case, in the text or the path of any
tracked file. Four things are exempt: `docs/plans/`, the row of `docs/plans.md`
that links the 2.0 plan, that plan's own name in a link or a slice reference,
and the file [docs/renamed-in-2.0.md](renamed-in-2.0.md).

The same file keeps the README an overview. It fails a README of more than 300
lines: move text to a page under `docs/`, or raise the number in a reviewed
pull request. It holds a table of every heading the README had before it was
shortened, beside the file and heading that now hold that section, and fails
when one is missing or when the README does not link the page. It checks every
link in the README and in each page directly under `docs/`, anchor included,
and the two diagram files under `assets/`, which hold no script and no
external reference.

GitHub Actions runs those checks on Ubuntu and Windows for pull requests and for pushes
to `main`, [in jobs that run side by side](#ci-jobs). A pull request that changes only
Markdown, images, or plan mockups under `docs/` skips the unit tests, the journeys and
the `npx` jobs, and from the dashboard app it runs only the test that reads this
repository's plans.
They validate the complete skill catalogue, metadata, local references, and runnable
preview/execution helpers.
They do not run paid model calls or prove agent behavior. The repeatable manual
[behavior scenarios](../tests/scenarios.md) cover planning ownership, routing,
authorization, CI freshness, the human testing boundary, and the plan workflow:
planning, slice delivery, routing, and builds. Use the
[regression trial kit](../tests/behavioral-regressions.md) for repeatable agent trials
with recorded tool evidence and explicit simulation limits.

`requirements-test.txt` pins PyYAML for the package tests and nothing else.
Only CI and a contributor install it. The plugin never does, and
no helper imports it.

The source check also fails a helper that reaches a network. No helper loads
an HTTPS or socket module, and none names `fetch`, `WebSocket`, or
`getBuiltinModule`. `node:http` is loaded only by the two preview scripts: the
server listens and makes no request, and the launcher holds one request call,
to a loopback address or the address the preview was told to bind, which it
refuses to take from the session's server record. The browser helper opens one
WebSocket, to the page's own address. `HELPERS` in
`tests/out_of_box.py` states each of those allowances, and a second request
call fails the check. It reads source, so it holds the modules and the call
sites, not every address a later edit could compute.

[PRIVACY.md](../PRIVACY.md) says what the plugin runs, writes, and reaches. A
pull request that changes a hook, a helper, a server, or what a skill reaches
changes that page too, and its "Last changed" date. `tests/test_package.py`
holds the Codex manifest to the addresses of that page and of
[TERMS.md](../TERMS.md) on `main`, and holds both files at the repository's
root. It also builds [the ZIP for OpenAI's
directory](install.md#for-openais-directory) with the command the install
guide prints, and fails when the ZIP holds the Claude manifest, root `hooks.json`,
any hook script, or anything else that declares a hook, an app, or an MCP server, when
a file the Codex manifest names is missing, when a Markdown file in it links a
path that was left out, or when its file list differs from the tracked files
without the excluded paths. No ZIP file is tracked.

### CI jobs

`.github/workflows/validate.yml` runs lint and types, unit tests (four shards on
Windows), the out-of-the-box and Python tests, the installed-runtime tests, the
journeys (three shards on Linux, the smoke ones on Windows), `npx` and, when its
paths change, the receiver's systemd run. A draft pull request runs only
`changes`, lint and types, and unit tests on both systems; its gate jobs run
under the non-required names `draft (ubuntu-latest)` and `draft (windows-latest)`
so a draft pass on a commit cannot satisfy branch protection before the full
run passes. Marking the pull request ready (`ready_for_review`) cancels any
in-progress draft run through the workflow's pull-request concurrency group and
runs the full suite under the required names. The `journeys-report` artifact holds one
report for all the journey jobs and marks a test that passed only on a retry. It is
not made when a journey job left no report of its own.

The two required checks, `test (ubuntu-latest)` and `test (windows-latest)`, are a
gate over all of those. `tests/ci_gate.py` passes only when each job passed, or was
skipped for a reason a successful `changes` job gave. Each leg of a job that ran must
also be in the run's job list as a success. A new job or leg goes into the gate's
`needs` and into that file; a test fails a workflow where the two differ.
To run a failed part again, rerun the failed jobs: the gate runs again with them.

The `npx` job runs
[the pinned command](adopting.md#3-the-pinned-command-and-ci) on a copy of the
sample repository outside the checkout, with no install step and no npm cache.

When modifying the skills, also use the Codex plugin-creator and skill-creator
validators if available. Run behavior trials for changed decisions, inspect their
actual actions, and correct demonstrated failures rather than accumulating rules.

## Baseline measurement

`node app/cli/entry.ts measure` turns exported GitHub JSON into repeatable
baseline metrics for a repository without making any network calls:

```text
gh pr list --state all --limit 400 --json number,title,body,state,isDraft,headRefName,headRefOid,baseRefName,createdAt,mergedAt,closedAt,additions,deletions,changedFiles > prs.json
gh run list --limit 1000 --json databaseId,workflowName,event,status,conclusion,headBranch,headSha,createdAt,updatedAt,startedAt,attempt > runs.json
node app/cli/entry.ts measure <export-dir> [--from <date>] [--to <date>] [--json]
```

Both `gh pr list --limit` and `gh run list --limit` are bounded exports: if the
repository has more pull requests or runs than the limit, older records are
truncated. To reproduce a historical cutoff such as the Upshot 5.0 baseline
window, bound the export explicitly (for example,
`gh run list --created "<=2026-12-23T01:00:00Z" --limit 1000 ...` or paginated
REST API queries).

An optional `jobs.json` in `<export-dir>` (or `--jobs <file>`) supplies job and
step details. For full accuracy:

- **Runner queue wait** requires per-job `created_at` and `started_at` from the
  REST jobs endpoint (`gh api repos/<owner>/<repo>/actions/runs/<id>/jobs`).
  `gh run view --json jobs` omits job `createdAt`, so runner wait is reported as
  unavailable when only `gh run view` or `runs.json` is supplied.
- **Earlier attempts on reruns:** `gh run list` returns only the latest attempt
  of each run. For any run with `attempt > 1`, export earlier attempts and their
  jobs from
  `gh api repos/<owner>/<repo>/actions/runs/<id>/attempts/<n>` and
  `gh api repos/<owner>/<repo>/actions/runs/<id>/attempts/<n>/jobs`. Missing
  earlier attempts are counted in `missingData.missingEarlierAttempts`, and
  jobs from one attempt are never borrowed for another attempt.

Each element of `jobs.json` can be one job of the REST jobs endpoint. This
lists a run's jobs for every attempt, one per line, to join into one JSON array:

```text
gh api "repos/<owner>/<repo>/actions/runs/<id>/jobs?filter=all&per_page=100" --paginate --jq '.jobs[] | @json'
```

Pass `--prs <file>` and `--runs <file>` instead of `<export-dir>` to point at
individual files.

### Fixed GitHub metric definitions

These definitions are fixed so later comparisons (such as post-5.0 measurement)
count the exact same quantities:

- **Date window:** `--from` and `--to` are inclusive bounds (`YYYY-MM-DD` expands
  to `00:00:00.000Z` for `--from` and `23:59:59.999Z` for `--to`). Runs are
  windowed by their own timestamp (`startedAt ?? createdAt` for reruns, since
  GitHub retains original `createdAt` on reruns; `createdAt ?? startedAt` for
  attempt 1), and merges are windowed by `mergedAt`, independently of when the
  pull request was opened. Runs are matched against all exported pull requests,
  merges after `--to` are excluded, and in-window merges use their true
  preceding green run even when that run finished before `--from`. Output always
  prints both requested bounds and observed dates.
- **Bookkeeping share:** Every pull request whose branch name starts with
  `plan-` or `build-` is bookkeeping. Bookkeeping share is
  `merged bookkeeping PRs / total merged PRs` for pull requests merged within
  the window (or `null` when no pull requests merged).
- **Slice matching and unmatched pull requests:** Leading contiguous
  `Slice: <plan>/<id>` lines in the pull request description match one or more
  slices (several lines mark a shared pull request; each named slice gets that
  pull request's metrics, while repository-wide run aggregates deduplicate by
  `(databaseId, attempt)`). Without `Slice:` lines, a non-bookkeeping branch
  matching `<plan>-<id>` (after stripping an optional single `<prefix>/`) maps
  to `<plan>/<id>`. Any non-bookkeeping pull request matching neither is listed
  under unmatched pull requests.
- **Full CI runs, unknown runs, draft runs, other runs, cancelled runs,
  unfinished runs, and reruns:** Counted across `Validate package` pull-request
  runs deduplicated by `(databaseId, attempt)`:
  - **Cancelled run:** `conclusion` is `cancelled`; counted separately and
    excluded from full runs and failures.
  - **Unfinished run:** `status` is not `completed` or `conclusion` is empty;
    never counted as full, unknown, draft, or failed.
  - **Full run (observed):** A completed non-cancelled run with job details in
    which an actual browser journey test step or journey job completed with
    `success`, `failure`, or `timed_out`. Both Linux full browser journeys and
    Windows smoke journeys count as journey test steps; setup, fetch, install,
    cache, upload, and post steps (such as
    `Fetch the two dashboard builds for the upgrade and return journeys`) do not.
    For a split journey job that includes step details, a failure during setup
    or checkout before any non-setup step ran does not count as a full run.
  - **Draft run:** Counted beside full runs when a completed run ran draft jobs
    (`draft (...)`) or was marked draft without executing journeys.
  - **Other run:** A completed non-cancelled, non-draft run with job details
    that did not execute journeys (for example, a docs-only run or a run that
    failed in lint or unit tests before reaching journeys). Slices with only
    `other` runs still count in `slicesWithFailedRun` and active slice totals.
  - **Unknown run (missing job details):** A completed non-cancelled, non-draft
    run lacking job details is counted under `unknownFullRuns` and
    `missingData.runsWithoutJobs`, never asserted as an observed full run (so a
    post-Slice-3 draft run with missing jobs is not misreported as full).
    `repository.fullRunEvidence` reports `"observed"`, `"partial"`, or
    `"missing_jobs"`, and `repository.estimated` reports estimated medians that
    include `unknownFullRuns` beside the observed figures.
  - **Rerun:** Any run record with `attempt > 1`.
- **Failed runs by step:** For each completed failed or timed-out run, every
  step whose `conclusion` is `failure` or `timed_out` increments its step name
  (falling back to the failed job name when no step failed; runs lacking job
  details are counted in `missingData.failedRunsWithoutJobs`).
- **Validate package duration, time to merge, and changed lines:** Run
  completion time prefers the latest `job.completedAt` over mutable
  `run.updatedAt`. Run duration is `completedAt - startedAt` (falling back to
  earliest `job.startedAt`, or `run.createdAt` on attempt 1), taking the median
  over completed observed full slice runs (with `estimated` medians reported
  separately when job details are missing). A slice's time to merge is
  `latest mergedAt - earliest createdAt` across its pull requests merged in the
  window. Changed lines is `additions + deletions` across the slice's pull
  requests (`null` when line counts are missing).
- **Longest wait after green:** For each pull request merged in the window,
  `max(0, mergedAt - lastGreenAt)`, where `lastGreenAt` is the completion time
  (preferring `job.completedAt`) of the latest successful `Validate package`
  run on that pull request finishing at or before `mergedAt` (allowing up to 120
  seconds after `mergedAt` when check metadata settles just after merge on a
  run that started at or before `mergedAt`). Whenever both `headRefOid` and
  `headSha` are present, they must match so a stale green from an earlier
  revision never stands in for a failing or unverified merged head. In-window
  merges with no eligible green run are counted in
  `missingData.mergesWithoutEligibleGreen`. Reported for all merged pull
  requests and for slice pull requests.
- **Wait for runners:** Queue time before execution, computed strictly from
  explicit per-job `job.startedAt - job.createdAt` (never falling back to
  `run.startedAt - run.createdAt`, which is 0 on first attempts and measures
  rerun delay on reruns). Reported as sample count, median, and max in seconds,
  or unavailable when job creation timestamps are absent.

### Metrics outside GitHub's records

Four baseline measures in [Upshot 5.0](plans/upshot-5.md#why) do not live in
GitHub's pull request or workflow-run records and are gathered from their own
sources:

| Measure | Source | How it is counted |
| --- | --- | --- |
| Coordinator runs | Host thread/session history for a build (such as the sample build's coordinator thread) | Total coordinator turns/runs during the build, and divided by the number of delivered slices |
| Required reading | The role's list in `tests/reading_budgets.py`, at the commit the build ran | What `role_size` returns: UTF-8 bytes with CRLF line endings |
| Review findings | Independent first-review and recheck reports on slice pull requests or host review threads | Sampled reviews tallied for material defects found in first reviews and defects only partly fixed on recheck |
| Late notification | Host thread notification/wakeup timestamps alongside GitHub's green check and merge timestamps | GitHub records the total wait after green (`mergedAt - lastGreenAt`); host event logs show how much of that wait was a delayed notification to the coordinator |

Token use is not among them. The command reads no token counts and reports
`unknown`.
