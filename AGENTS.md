# Upshot contributor instructions

These rules apply to work on this repository. They are not part of the plugin
that other projects install.

## Repository policy

- All changes go through pull requests. Never push to `main`.
- Use Conventional Commits for commit messages and pull request titles. For
  example, use `feat: add plan check`.
- Never attribute commits, pull requests, reviews, or comments to an AI model or
  provider. Add no `Co-Authored-By` trailers, "Generated with" footers, or AI
  names, signatures, or emails.
- `main` is protected. A pull request is required, with no approving review.
  The required checks are `test (ubuntu-latest)` and `test (windows-latest)`,
  and a branch need not be up to date. The rules apply to admins, and force
  pushes and deletion are blocked. There is no merge queue.
  Both checks must pass in the full ready run that counts under
  [CI completion](references/ci-completion.md#which-run-counts).
  Each covers every other job of `Validate package`, including `npx` and
  the receiver's systemd run. Each passes only when those jobs passed or
  the `changes` job explains their skips.
- After the merge recheck, use
  `gh pr merge <number> --squash --match-head-commit <sha>` with the full
  cleared head SHA. In T3 Code use `pull_request_merge` with that
  `expectedHeadSha`, `method: "squash"` and `auto: false`. Never enable
  auto-merge or bypass protection.
- Merge needs the user's review or testing and explicit approval of that
  revision. Three exceptions merge once their checks pass, because each records
  an approval the user already gave:
  - a PR that only marks the slices the user picked for a build `in progress`,
    with each slice's `Merge` policy (see
    [Until the next release](#until-the-next-release))
  - a slice PR whose `- **Merge:**` item says `on green`
  - a build's Finish PR that only promotes rules flagged in merged slice PRs,
    updates plan status, and resets unbuilt slices
- Releases go through a release pull request (on branch `release-<version>`)
  that bumps the version across the plugin manifests, `package.json`,
  `docs/install.md`, `site/index.html`, and `tests/test_package.py` and
  updates [CHANGELOG.md](CHANGELOG.md). A beta keeps the badge and install
  version text in `site/index.html` on the host's Latest final release.
- Publishing a release and changing another repository need separate
  authorization. Never infer either from green CI.
- The repository is `octadecimal/upshot`. Never create a repository under the
  name this one had before: GitHub redirects the earlier name here, and a new
  repository with that name ends the redirect for good. See
  [the rename to Upshot](docs/plans/waypoint-2.md#the-rename-to-upshot).

## Planning and implementation

- Start with [the planning index](docs/plans.md), then read only the plans the
  task needs. Plans live in `docs/plans/`, one file per plan, each listed once
  in the index.
- A plan is divided into slices. Each slice section starts with a field list,
  `- **Status:**` first. The format is in
  [references/plan-format.md](references/plan-format.md), and
  `node tools/upshot.mjs plans check` checks it.
- Build slices with the `upshot-build` skill
  ([skills/upshot-build/SKILL.md](skills/upshot-build/SKILL.md)).
- Implementation is authorized only for slices whose `- **Status:**` item says
  `authorized on <date>` or `in progress`. A proposal is not permission to
  implement.
- In the plans, a slice PR edits its own section and any plan edits the
  merged plan explicitly names for that slice, limited to the named scope.
  A build may group related slices of one plan into a
  [shared slice PR](references/ci-completion.md#shared-slice-pull-requests)
  when they are verified and reverted together. That PR edits each named
  slice's section. Split a group well past about 1,000 changed lines at a
  slice boundary.
- A slice PR sets `- **Status:**` to
  `merged in #N` with its own PR number and, in the push that marks it ready,
  replaces the slice's text with a short summary and a "Rules:" list.
- Name planning branches `plan-<subject>`, slice branches `<plan>-<id>`,
  and a build coordinator's branch `build-<plan>`.
- Include a `Slice: <plan>/<id>` line in each commit that delivers a slice.
  Keep that line in the squash commit message so the plan tools can find it.
- Upshot's shipped files (`skills/`, `references/`, `scripts/`, `tools/`,
  `tests/`) never name a project that uses Upshot. Plans under `docs/plans/`
  may.
- Use the `upshot-` prefix for skill names.
- No tracked file holds the plugin's earlier name, in its text or its path. A
  package test fails it, with four exemptions: `docs/plans/`, this plan's row
  in `docs/plans.md`, the plan's own name in a link or a slice reference, and
  the file [docs/renamed-in-2.0.md](docs/renamed-in-2.0.md). Build the name
  from pieces in a test. The README never holds the name.
- There is no `bin/` folder: claude.ai does not install a plugin that has one.
  The command is `tools/upshot.mjs`.
- The README is an overview of at most 300 lines. Reference material lives in
  pages under `docs/` that it links. The requirements are stated once, in the
  README's [Requirements](README.md#requirements) section: other documents
  link it and state no version.
- A skill's diagram is a Mermaid block in its Markdown. Nothing in the plugin
  draws one, and no tracked file outside `docs/plans/` names the renderer
  that 2.0 removed.
- A pinned command always has the form `github:octadecimal/upshot#<sha>`.
- No ZIP file is tracked. The ZIP for OpenAI's plugin directory is built with
  the one command in [docs/install.md](docs/install.md). The Claude manifest
  gets no privacy, terms, or `network` field until that work has a plan of
  its own.

## Until the next release

The skills and references in this checkout already describe the first release
that includes slices 14, 15 and 28 of the Upshot 5.0 plan. Builds of this
repository run the installed release's guidance, and until that first release
these rules hold here, whatever those pages say:

- A build records its pick with a status PR that sets `in progress`, a merged
  plan's slices included.
- Each slice PR edits its own plan section, with `merged in #N`, the summary and
  "Rules:", and removes its mockup.

From that release a merged plan authorizes its slices with no status PR,
`in progress` comes from the pushed branch, and slice PRs leave their sections
to the build's Finish PR. The release PR replaces this section, the merge
exceptions above and the two slice PR rules under
[Planning and implementation](#planning-and-implementation).

## Application code

These rules cover the 4.0 dashboard app in `app/` and its tests.

- Write strict TypeScript: `strict`, `noUncheckedIndexedAccess`, and
  `exactOptionalPropertyTypes`. Only lifecycle hooks and skill scripts stay
  JavaScript. The loaders under `tools/` hand off to the built modules.
- Do not bypass types with `any`, double assertions, unchecked casts, non-null
  assertions, suppression comments, or disabled lint rules. Take outside input
  as `unknown` and validate it with Zod. A documented `@ts-expect-error` may
  prove that an invalid case is rejected.
- Choose the smallest complete solution. Add complexity only for a constraint
  you can name. Never cut validation, security, accessibility, or protection
  against data loss.
- Clean as you go. Make a small improvement to a file you already touch when it
  fits the task and you can verify it. Note a larger cleanup in the pull request.
- An approved mockup is the visual specification at every width it shows. Put
  captures of the result and the mockup, at the same widths, in the pull
  request. Fix or explain each difference.
- Follow [the engineering principles](docs/engineering-principles.md) for
  components, state, server modules, failure handling, and tests.
- The layers in `app/` are `shared`, `demo`, `client`, `server`, and `cli`.
  Import another area only through its `index.ts`.
- In `app/`, only `app/server/programs/index.ts` may start a program. List each
  built module that starts a program in `MAY_START_PROGRAMS` in `tests/built_files.py`.

The other rules on this page stay true until the slice that changes them merges:

- Every helper imports only the standard library or `node:` built-ins. List each
  bundled package with its license in `app/build/packages.ts`, including packages
  used only by a style sheet. The client's styles may not load a Tailwind plugin
  or configuration from a package because the build cannot see its files.
- A helper starts only itself, Git, or the browser opener. The app's opt-in quota
  readers may run `codex app-server`,
  `claude -p /usage --output-format json --safe-mode --no-session-persistence --settings '{"disableAllHooks":true}'`,
  and `agy usage --json`. With local T3 sync enabled, only the live server
  may run the Windows desktop installation's fixed thread list and
  zero-message show commands against a verified local running target.
  On Windows the app may run the system folder's
  `taskkill.exe /PID <pid> /T /F` to end a reader's process tree. Slices 15 and 16
  add the login entry and Tailscale.
- Every tracked file is under 256 KiB, apart from the list in `tests/size_budgets.json`, which the package test reads.
  The same test caps `dist/` at 40 files. Only the user's review raises a limit.
- Every built module sits directly in `dist/`, and nobody edits built files by
  hand. Only Slices 1, 7, 17, 19 and 20 and releases commit a build. A release
  rebuilds `dist/` after the version bump with `npm run build -- --dist` in `app/`.
- Preview the dashboard with `dashboard serve --demo` from the committed build
  or `npm run demo` in `app/` after a fresh build. Never use a member's data.

## Validation

- Run the checks in [docs/contributing.md](docs/contributing.md#validate)
  before pushing.
- A line that `python tests/baseline_lines.py check` reports is reworded, not
  added to the allowed list. An addition to the list needs its reason beside
  it and the user's review.
- A file added under `skills/*/scripts/`, `scripts/`, or `tools/` is added to
  `HELPERS` in `tests/out_of_box.py`. A helper imports only the standard
  library or `node:` built-ins, and starts only itself, Git, or, in the
  preview, the browser opener. `tests/built_files.py` checks `dist/` instead.
- A pull request that changes a hook, a helper, a server, or what a skill
  reaches changes [PRIVACY.md](PRIVACY.md) and its "Last changed" date in the
  same pull request.
- A test that names a host off the machine stubs the request call, and the
  browser opener where one applies, so it contacts no other machine even on
  a branch without the check under test.
- The rules for CI runs, skipped required checks, and merge queues live only
  in `references/ci-completion.md`. Skills and docs link its anchors and
  restate nothing.
- Skills and references are prose. Verify a changed decision with the
  [behavior scenarios](tests/scenarios.md), not only with the package tests.
- Whenever a change is made to the dashboard, run
  `node tools/upshot.mjs dashboard serve --demo` and include a clickable link to the
  preview URL in the reply so the user can inspect it directly.
