# Adoption guide

**Status:** complete
**Area:** Plan workflow
**Follows:** [Waypoint 2.0](waypoint-2.md)

Proposed on Dec 14, 2026, from issues
[#50](https://github.com/octadecimal/upshot/issues/50) and
[#51](https://github.com/octadecimal/upshot/issues/51), which came from moving
folkstead/folkstead onto Upshot. On Dec 14, 2026, the user picked Slice 1
for a build, and it merged that day (#59).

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

- **Status:** merged in #59
- **Merge:** on green

Added to [the adoption guide](../adopting.md) the convention for linking
Upshot's docs, under [where to keep the pin](../adopting.md#where-to-keep-the-pin),
and two notes in [step 3](../adopting.md#3-the-pinned-command-and-ci): the
pinned command works in a pnpm repository, and the `npx` integrity warning is
expected. Closed #50 and #51.

Rules:

- An adopting repository links Upshot's skills and references at
  `blob/main/...`, never at the pinned SHA, so the SHA stays in one place. The
  pinned tools decide what `plans check` accepts when a linked page differs.
- `npm run upshot -- …` needs no `pnpm` fallback in a pnpm repository.
- `npm warn skipping integrity check for git dependency …` is expected on every
  `npx` run and is not a failure.

## Considered and set aside

- **A new slice in [Waypoint 2.0](waypoint-2.md).** The plan format leaves a
  `complete` plan as it is, so the slice is in a plan of its own.
- **Linking at the pinned SHA.** See Slice 1.
