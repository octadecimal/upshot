# Adoption guide

**Status:** proposed

Proposed on Dec 14, 2026, from issues
[#50](https://github.com/octadecimal/upshot/issues/50) and
[#51](https://github.com/octadecimal/upshot/issues/51), which came from moving
folkstead/folkstead onto Upshot. No slice is authorized.

[Planning index](../plans.md)

**Goal** A repository adopting the plan workflow learns from
[the adoption guide](../adopting.md) which ref its own docs use to link to
Upshot, and does not have to test for itself whether the pinned command works
under pnpm or whether the `npx` warning is a failure.

## Why

[Waypoint 2.0](waypoint-2.md) wrote the adoption guide, and that plan is
`complete`, so this follow-up is a plan of its own. Folkstead found two gaps
while adopting:

- **Which ref to link (#50).** The guide says to pin the tools to a full SHA
  and keep that SHA in one place. It does not say whether a repository's own
  docs link Upshot's skills and references at `blob/main/...` or at
  `blob/<pinned sha>/...`. Folkstead links to `main` and keeps the SHA only
  in its `package.json` `upshot` script, so a linked rule can be newer than
  the pinned tools.
- **pnpm and the integrity warning (#51).** The guide's
  [step 3](../adopting.md#3-the-pinned-command-and-ci) does not say whether
  `npm run upshot -- …` works in a pnpm repository. Folkstead's PR #271
  planned to fall back to `pnpm upshot` if npm refused, and it did not need
  to: in a pnpm repository with a `packageManager` field, `npm run upshot --
  plans check` ran in a fresh checkout with no `node_modules`, with npm 11,
  on Windows and on the GitHub runner. Every run also prints
  `npm warn skipping integrity check for git dependency
  ssh://git@github.com/octadecimal/upshot.git`, which an adopter could take
  for a failure.

## Decisions

1. Issues #50 and #51 are planned as one slice (user, Dec 14, 2026).

## Slices

### Slice 1: Linking Upshot, pnpm, and the npx warning

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 14, 2026.

**Outcome** `docs/adopting.md` states which ref an adopting repository links
Upshot's docs at, and why, and says that the pinned command works in a pnpm
repository and that its integrity warning is expected. The pull request
closes #50 and #51.

**Changes for members** An adopter reading the guide finds the link
convention and the two notes in step 3. Nothing they run changes.

The slice proposes this convention, and merging this plan approves it:

- **Link to `main`.** An adopting repository's docs link Upshot's skills and
  references at `blob/main/...`. The SHA stays in the one place that holds
  the pin, as [where to keep the pin](../adopting.md#where-to-keep-the-pin)
  says, so moving the pin stays one edit. The cost is drift: a linked page
  can differ from the pinned tools, and from the plugin version an agent has
  installed, which follows neither. When a linked page and the pinned tools
  disagree on the plan format, the pinned tools decide what `plans check`
  accepts, and moving the pin brings them together.
- **Set aside: link at the pinned SHA.** The links then match the tools
  exactly, but every pin move edits every link, and the SHA is no longer in
  one place.

The slice covers:

- A short passage in `docs/adopting.md` that states the convention above,
  with the trade-off in a sentence or two. It goes where the guide talks
  about the pin, such as [where to keep the pin](../adopting.md#where-to-keep-the-pin)
  or [moving the pin](../adopting.md#moving-the-pin); the builder picks the
  place that reads best.
- In [step 3](../adopting.md#3-the-pinned-command-and-ci), a note that
  `npm run upshot -- …` works in a pnpm repository that has a
  `packageManager` field, in a fresh checkout with no `node_modules`, on
  Windows and on the GitHub runner, so there is no need for a `pnpm`
  fallback. It names npm 11 as the guide already does, and states no Node.js
  version: it links [Requirements](../../README.md#requirements) for that, as
  `AGENTS.md` requires.
- In step 3, a note that each `npx` run prints `npm warn skipping integrity
  check for git dependency …`, and that the warning is expected and harmless
  because the full commit SHA pins the content.

Out of scope: the rest of the adoption guide, the README, the Claude and
Codex plugin directories, and Folkstead.

**Verify** The checks under [Validate](../contributing.md#validate) pass,
including `python tests/baseline_lines.py check` and the link checks in
`tests/test_package.py`. Those checks pass without the new text, so a
reading of the changed `docs/adopting.md` also confirms that it holds:

- the `main` convention, its reason, and the drift it accepts;
- the pnpm note with each of its conditions: a `packageManager` field, a
  fresh checkout with no `node_modules`, npm 11, Windows, and the GitHub
  runner;
- the warning's exact opening, `npm warn skipping integrity check for git
  dependency`, and why it is harmless: the full commit SHA pins the content.

The README is unchanged. The pull request's description says `Closes #50`
and `Closes #51`.

## Considered and set aside

- **A new slice in [Waypoint 2.0](waypoint-2.md).** The plan format leaves a
  `complete` plan as it is, so the slice is in a plan of its own.
- **Linking at the pinned SHA.** See Slice 1.
