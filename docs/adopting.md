# Adopting Waypoint 2.0

This guide is a start. It follows the steps in
[Compatibility with 1.x](plans/waypoint-2.md#compatibility-with-1x), and a step
marked "To come" is filled in by a later slice. A repo with no `waypoint.json`
keeps working as it does under 1.x, so nothing here is needed to stay on 1.x.

To adopt 2.0, a repo adds:

1. [`waypoint.json`](#1-waypointjson)
2. [`docs/plans.md` and a first plan](#2-the-planning-index-and-a-first-plan)
3. [The repo's commands in `AGENTS.md`](#3-the-repos-commands-in-agentsmd)
4. [One CI step that runs `plans check` at a pinned commit](#4-the-pinned-command-and-ci)

There is no migration command.

## 1. `waypoint.json`

To come. The file is optional, every key in it is optional, and its presence
turns on the plan workflow. The keys are in the README.

## 2. The planning index and a first plan

To come.

## 3. The repo's commands in `AGENTS.md`

To come.

## 4. The pinned command and CI

A repo calls the plan tools with one `npx` command:

```text
npx --yes github:octadecimal/waypoint#<commit> plans check
```

Replace `<commit>` with a full 40-character commit SHA from
`octadecimal/waypoint`. Use `plans status` or `plans ready` in place of
`plans check` for the other queries.

**The pin is a full commit SHA, not a branch or a tag.** A branch moves under
the repo without a change in its history, and a short SHA can become ambiguous.
With a full SHA, the same command runs the same tools every time, on every
machine and in CI.

**It runs before the repo installs anything.** The package has no dependencies
and no install or build script, and `npx` installs only its `bin/` and `tools/`
folders. The command works in a fresh checkout before `npm install`, `pnpm
install`, or any build, and it needs no `node_modules`.

**Requirements.**

- **npm 11 or later for the pinned command.** Node 24 bundles npm 11. On Node 22
  with its bundled npm 10, a full-SHA Git pin fails with `npm error GitFetcher
  requires an Arborist constructor to pack a tarball`. If you see that error, the
  cause is the npm version, not the repo or the pin. Run `npm install -g npm@11`
  or use Node 24, and the same command works. In CI, use Node 24 for the step
  that runs it.
- The tools themselves run on Node.js 22 or later. Only the `npx` launcher needs
  npm 11.
- Network access to `github.com`, because a cold npm cache downloads the commit.
  After the first run, the npm cache serves it, but a CI runner usually starts
  cold. A machine with no network and no cached copy cannot run the command.

### Where to keep the pin

Keep the SHA in one place, and have every caller read that place, so a pin move
is one edit. The choices:

- **A `package.json` script.** Recommended for a repo that has a
  `package.json`. The script holds the pin and the launcher, and a caller adds
  the subcommand:

  ```json
  {
    "scripts": {
      "waypoint": "npx --yes github:octadecimal/waypoint#<commit>"
    }
  }
  ```

  People, `AGENTS.md`, and CI all run `npm run waypoint -- plans check`. The
  `--` passes the rest of the line to the command. Running a script needs no
  install of the repo's own dependencies, so this still runs first in CI.
- **A single CI variable.** One value in the CI settings, or one `env:` entry at
  the top of the workflow. CI reads it, but package scripts and agents cannot,
  so `AGENTS.md` would repeat the SHA and the two copies can drift. Use this
  only for a repo with no `package.json` and no agents that run the tools.
- **A pin file.** A one-line file such as `.waypoint-pin` holds the SHA, and
  each caller reads it, for example with `npx --yes
  "github:octadecimal/waypoint#$(cat .waypoint-pin)" plans check` in a POSIX
  shell. It suits a repo with no `package.json`, but every caller needs a shell
  that can read the file, and Windows without a POSIX shell cannot.

`AGENTS.md` should name the one place and the command that reads it, such as
`npm run waypoint -- plans check`, and never hold the SHA itself.

### In CI

One step runs the command before the repo installs its dependencies:

```yaml
- uses: actions/checkout@v4
- uses: actions/setup-node@v4
  with:
    node-version: "24" # bundles npm 11, which the pinned command needs
- run: npm run waypoint -- plans check
```

Leave the npm cache off for this job (no `cache:` on `setup-node`), so that
every run downloads the pinned commit and shows the command works from nothing. Waypoint's own
workflow runs the same command from a clean directory outside its checkout, on
Ubuntu and Windows, in its `npx` job.

### Moving the pin

1. Pick a commit on `octadecimal/waypoint`, for example the head of `main`:
   `git ls-remote https://github.com/octadecimal/waypoint main`.
2. Replace the SHA in the one place that holds it.
3. Run `plans check` locally, then push. CI runs the same command at the new
   pin, so a plan that the newer tools reject shows up in that pull request.
4. If the new tools reject a plan, fix the plan in the same pull request or keep
   the old pin.

A pin move is an ordinary pull request, and the SHA in it is the only thing that
changes the tools a repo runs.
