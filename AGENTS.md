# Upshot contributor instructions

These rules apply to work on this repository. They are not part of the plugin
that other projects install.

## Repository policy

- All changes go through pull requests. Never push to `main`.
- Use Conventional Commits, for example `feat: add plan check`.
- Never attribute commits, pull requests, reviews, or comments to an AI model or
  provider. Add no `Co-Authored-By` trailers, "Generated with" footers, or AI
  names, signatures, or emails.
- `main` is protected. A pull request is required, with no approving review.
  The required checks are `test (ubuntu-latest)` and `test (windows-latest)`,
  and a branch need not be up to date. The rules apply to admins, and force
  pushes and deletion are blocked. Auto-merge is on and there is no merge
  queue, so `gh pr merge --squash --auto` waits for the required checks only.
  The `npx` checks are not required: before any merge, observe every check
  pass on the PR's current head.
- Merge needs the user's review or testing and explicit approval of that
  revision. Three exceptions merge once their checks pass, because each records
  an approval the user already gave:
  - a PR that only marks the slices the user picked for a build `in progress`,
    with each slice's `Merge` policy
  - a slice PR whose `- **Merge:**` item says `on green`
  - a build's Finish PR that only promotes rules flagged in merged slice PRs,
    updates plan status, and resets unbuilt slices
- Releases go through a release pull request (on branch `release-<version>`)
  that bumps the version across the plugin manifests, `package.json`,
  `docs/install.md`, `site/index.html`, and `tests/test_package.py` and
  updates [CHANGELOG.md](CHANGELOG.md). A release pull request never merges on
  green or under a merge exception.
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
- A slice PR edits only its own slice section. It sets `- **Status:**` to
  `merged in #N` with its own PR number and, in the push that marks it ready,
  replaces the slice's text with a short summary and a "Rules:" list.
- Name planning branches `plan-<subject>`, slice branches `<plan>-<id>`,
  and a build coordinator's branch `build-<plan>`.
- Upshot's shipped files (`skills/`, `references/`, `scripts/`, `tools/`,
  `tests/`) never name a project that uses Upshot. Plans under `docs/plans/`
  may.
- Use the `upshot-` prefix for skill names. Adding a skill updates the counts
  in `README.md`, `docs/install.md`, `site/index.html`, and `EXPECTED_SKILLS`
  in `tests/test_package.py`.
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

## Validation

- Run the checks in [docs/contributing.md](docs/contributing.md#validate)
  before pushing.
- A line that `python tests/baseline_lines.py check` reports is reworded, not
  added to the allowed list. An addition to the list needs its reason beside
  it and the user's review.
- A file added under `skills/*/scripts/`, `scripts/`, or `tools/` is added to
  `HELPERS` in `tests/out_of_box.py`. A helper imports only the standard
  library or `node:` built-ins, and starts only itself, Git, or, in the
  preview, the browser opener.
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
