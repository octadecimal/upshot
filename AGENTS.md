# Waypoint contributor instructions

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
- Publishing a release and changing another repository need separate
  authorization. Never infer either from green CI.

## Planning and implementation

- Start with [the planning index](docs/plans.md), then read only the plans the
  task needs. Plans live in `docs/plans/`, one file per plan, each listed once
  in the index.
- A plan is divided into slices. Each slice section starts with a field list,
  `- **Status:**` first. The format is in
  [references/plan-format.md](references/plan-format.md), and
  `node bin/waypoint.mjs plans check` checks it.
- Build slices with the `waypoint-build` skill
  ([skills/waypoint-build/SKILL.md](skills/waypoint-build/SKILL.md)).
- Implementation is authorized only for slices whose `- **Status:**` item says
  `authorized on <date>` or `in progress`. A proposal is not permission to
  implement.
- A slice PR edits only its own slice section. It sets `- **Status:**` to
  `merged in #N` with its own PR number and, in the push that marks it ready,
  replaces the slice's text with a short summary and a "Rules:" list.
- Name planning branches `dh/plan-<subject>`, slice branches `dh/<plan>-<id>`,
  and a build coordinator's branch `dh/build-<plan>`.
- Waypoint's shipped files (`skills/`, `references/`, `scripts/`, `bin/`,
  `tools/`, `tests/`) never name a project that uses Waypoint. Plans under
  `docs/plans/` may.

## Validation

- Run the checks in the README's "Validate" section before pushing.
- Skills and references are prose. Verify a changed decision with the
  [behavior scenarios](tests/scenarios.md), not only with the package tests.
