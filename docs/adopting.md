# Adopting Waypoint 2.0

Waypoint 2.0 adds a plan workflow: a repo keeps its plans as checked Markdown,
the user picks slices, and Waypoint builds them through to merged pull
requests. The [README](../README.md#plans-slices-and-builds) describes it, and
[Compatibility with 1.x](plans/waypoint-2.md#compatibility-with-1x) is the
decision this guide follows.

**Nothing here is needed to stay on 1.x.** A repo with no `waypoint.json` keeps
working as it does under 1.x: every skill behaves there as it did, and updating
the plugin to 2.0 changes two things only. `waypoint-plan` asks design questions
as multi-choice prompts by default, and it names its thread `Plan: <subject>`
when the harness allows.

To adopt 2.0, a repo adds:

1. [`waypoint.json`](#1-waypointjson)
2. [`docs/plans.md` and a first plan](#2-the-planning-index-and-a-first-plan)
3. [The repo's commands in `AGENTS.md`](#3-the-repos-commands-in-agentsmd)
4. [One CI step that runs `plans check` at a pinned commit](#4-the-pinned-command-and-ci)

There is no migration command. The four steps fit in one ordinary pull request,
and [what changes once the file is there](#what-changes-once-the-file-is-there)
says what to expect after it merges.

## 1. `waypoint.json`

Add a `waypoint.json` to the repo's root. Its presence is the switch: skills
apply the plan workflow only in a repo that has it. An empty object is enough:

```json
{}
```

The file has one key. It is optional, and an unknown key is an error.

| Key | Default | Set it when |
| --- | --- | --- |
| `sliceFields` | `{}` | The repo's slices need a field of their own, beyond `Status`, `Merge`, `Depends on`, and `Gates`. Each name maps to `{ "pattern": "<regular expression>" }`, and the pattern is optional |

```json
{
  "sliceFields": {
    "Tier": { "pattern": "^T\\d+$" }
  }
}
```

With that file, a slice may carry `- **Tier:** T1, T2`, and `plans check` fails
an item that does not match the pattern. A field that is neither built in nor
configured fails the check, so a typo in a field name is caught.

The file holds no branch prefix. Waypoint names a branch for what it is for,
`plan-<subject>`, `<plan>-<id>`, or `build-<plan>`, and uses that exact name. A
prefix such as a person's initials is personal, other contributors do not
share it, and Waypoint adds none. A `waypoint.json` that still has a
`branchPrefix` key, from before 2.0.0 shipped, fails every `plans` command
with a message that says to remove it. See
[branch names](../references/plan-format.md#branch-names).

The file holds only what a tool must read. Commands and project rules stay as
prose in `AGENTS.md` ([step 3](#3-the-repos-commands-in-agentsmd)). Paths are
fixed and not configured: `docs/plans/`, `docs/plans.md`, and
`docs/plans/mockups/<plan>/<slice-id>.html`. Malformed JSON, an unknown key, a
value of the wrong type, or a bad pattern makes every `plans` command exit 2
with a message that starts `waypoint.json:` and names the key. The
[plan format](../references/plan-format.md#waypointjson) has the full rules.

## 2. The planning index and a first plan

Two paths hold the plans:

- `docs/plans.md` is the index: one table row per plan, saying when to read it.
  It only routes and carries no status.
- `docs/plans/<plan>.md` is one plan. The file name is the plan's name in
  references, so `docs/plans/search.md` holds `search/1`, `search/2`, and so on.
  Use lowercase letters, digits, and hyphens.

Start the index like this:

```markdown
# Planning index

Read this index first, then only the plans the task needs and their
dependencies. This index only routes: it carries no status.

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

For the first plan, there are two ways:

- **Ask for it.** Once `waypoint.json` is on the default branch, ask
  `waypoint-plan` to plan something. It writes the plan in the format, adds the
  index row, and opens the plan's pull request. Its new slices are `proposed`.
- **Write it by hand.** Copy the
  [template](../references/plan-format.md#template) into `docs/plans/<plan>.md`,
  fill it in, and add the row to the index. The
  [example](../references/plan-format.md#example) shows a plan part-way through.

**Plans the repo already has.** No command converts them. Rewrite each one that
is still live in the format, one file per plan. Work that already shipped
becomes a slice whose `Status` is `merged in #N`, with a short summary in place
of its old text. Work nobody has approved is `proposed`. Work the user already
approved is `authorized on <date>`, with the date they approved it. A
finished plan can stay as it is only outside `docs/plans/`. Every file
directly in `docs/plans/` is checked, whatever its plan status, so a finished
plan kept there is rewritten in the format too, with a plan status of
`complete`.

Then run the check until it passes:

```text
npx --yes github:octadecimal/waypoint#<commit> plans check
```

Each problem prints as `path:line: message`, with the expected format in the
message. `plans status` then lists every slice with its state, and `plans ready`
lists the ones that can start now. [Step 4](#4-the-pinned-command-and-ci) covers
the command and its requirements.

## 3. The repo's commands in `AGENTS.md`

Waypoint's skills carry the workflow. They carry no project's commands: each
skill reads those from the repo's `AGENTS.md` at run time, and quotes them into
the prompts it writes for slices. Say these there, in prose:

| What | Why a skill needs it |
| --- | --- |
| The `plans` command, such as `npm run waypoint -- plans check` | Planning, builds, and every slice run `plans check`, `plans status`, and `plans ready` with it. Name the command that reads the pin, never the SHA itself |
| The fast checks: lint, type checks, the touched unit tests | A slice runs them before each push to its draft pull request |
| The full local checks, and which slow tests cover which area | A slice runs them before it marks its pull request ready |
| The merge command and method, and what branch protection requires | The build coordinator merges with the repo's own command and never bypasses protection |
| Shared files that often conflict, such as registries, test lists, and migrations | A build sets its merge order from the files slices share |
| How to start the app or a preview, when there is one | A slice the user will test needs a running preview and a checklist |
| Any rule about what a slice must include, such as tests or docs | It goes into every slice's prompt |

The default branch is not on this list. Skills read it from the remote and
never assume a name.

One default can be changed there too: **draft pull requests.** A slice opens
its pull request as a draft at its first commit. A repo whose CI or review
process does not suit drafts opts out in `AGENTS.md`. The pull request then
opens once the work is verified.

A short section is enough. This one is from the
[sample repository](../tests/fixtures/sample-repo/AGENTS.md) that Waypoint's
own tests use:

```markdown
## Commands

- Test: `node --test` (Node 22 or later, no install step).
- There is no build or lint step.

## Branches and pull requests

- The default branch is `main`.
- Branch names have no prefix: `plan-<subject>`, `<plan>-<id>`, and
  `build-<plan>`.
- Merge a slice pull request only after `node --test` passes on its head.

## Plans

Start with [the planning index](docs/plans.md), then read only the plans the
task needs. Plans live in `docs/plans/`, one file per plan.
```

If `AGENTS.md` already holds workflow rules that Waypoint 2.0 now carries, such
as how to write a plan, when a slice may merge, or how to coordinate a build,
remove them once the repo has adopted, so that one copy of each rule remains.
Keep everything that is the repo's own.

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

## What changes once the file is there

After the adopting pull request merges, start a new thread, so that it loads
the 2.0 skills and sees the file. Then:

- **Planning ends in a merged plan, not in built code.** A request to plan
  writes the plan on a planning branch and opens its pull request, with no
  separate approval. When that pull request is green, `waypoint-plan` asks one
  question: merge the plan only, merge and build every slice that is ready, or
  merge and build some. "Plan only" means nothing gets built.
- **A build is its own skill.** Ask "What can we build next?" or name the
  slices, and `waypoint-build` records the pick in a status pull request, runs
  each slice on its own branch, and merges each pull request in order.
- **Each slice has a merge policy.** `after testing`, the default, waits for
  your testing and your approval of that revision. `on green` merges once every
  required check passes, because you approved it when you set the policy.
- **Everything else is as it was.** Work that is not a slice of a plan, such as
  a quick fix or a branch to finish, follows the same skills and the same rules
  as under 1.x.

To go back, remove `waypoint.json`. The plans stay as ordinary Markdown, and
the skills return to their 1.x behavior in the next new thread.
