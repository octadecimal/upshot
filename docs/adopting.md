# Adopting plans

Upshot's plan workflow lets a repo keep its plans as checked Markdown: the
user picks slices, and Upshot builds them through to merged pull requests.
The [README](../README.md#plans-slices-and-builds) describes it.

**One file turns it on: `docs/plans.md`, the planning index.** Skills apply
the plan workflow in a repo that has it and in no other, and no settings file
is involved. [When the plan workflow applies](../references/plan-format.md#when-the-plan-workflow-applies)
states the rule.

To adopt plans, a repo adds:

1. [`docs/plans.md` and a first plan](#1-the-planning-index-and-a-first-plan)
2. [The repo's commands in `AGENTS.md`](#2-the-repos-commands-in-agentsmd)
3. [One CI step that runs `plans check` at a pinned commit](#3-the-pinned-command-and-ci)

There is no migration command. The three steps fit in one ordinary pull
request, and [what changes once the index is there](#what-changes-once-the-index-is-there)
says what to expect after it merges.

**Upshot can start it for you.** In a repo without an index, `upshot-plan`
asks once whether to start one, when the work is architectural or its plan
splits into ordered slices that take more than one pull request. It never asks
for a spike or for bounded work, however many pull requests the bounded work
is delivered in. On yes, its plan pull request adds `docs/plans.md` and the
first plan, and that same pull request should add steps 2 and 3: the
[`plans` command](#where-a-new-index-gets-the-plans-command) and the CI step.

## 1. The planning index and a first plan

Two paths hold the plans:

- `docs/plans.md` is the index: one table row per plan, saying when to read it.
  It only routes and carries no status.
- `docs/plans/<plan>.md` is one plan. The file name is the plan's name in
  references, so `docs/plans/search.md` holds `search/1`, `search/2`, and so on.
  Use lowercase letters, digits, and hyphens.

The paths are fixed and not configured, and a mockup the user approved for a
slice is saved as `docs/plans/mockups/<plan>/<slice-id>.html`. Branch names
are not configured either: Upshot names a branch for what it is for,
`plan-<subject>`, `<plan>-<id>`, or `build-<plan>`, and uses that exact name.
A prefix such as a person's initials is personal, other contributors do not
share it, and Upshot adds none. See
[branch names](../references/plan-format.md#branch-names).

Start the index like this:

```markdown
# Planning index

Read this index first, then only the plans the task needs and their
dependencies. This index only routes: it carries no status.

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

**A field of the repo's own.** A slice's built-in fields are `Status`,
`Merge`, `Depends on`, and `Gates`. When the repo's slices need another, declare
it in the index, in a "Slice fields" section: one list item per field, with an
optional pattern in a code span.

```markdown
## Slice fields

- **Tier:** `^T\d+$`
- **Area**
```

With that section, a slice may carry `- **Tier:** T1, T2`, and `plans check`
fails an item that does not match the pattern. A field that is neither built
in nor declared fails the check, so a typo in a field name is caught. A
mistake in the section itself is a check problem reported as
`docs/plans.md:<line>`. The
[plan format](../references/plan-format.md#slice-fields) has the full rules.

For the first plan, there are two ways:

- **Ask for it.** Once `docs/plans.md` is on the default branch, ask
  `upshot-plan` to plan something. It writes the plan in the format, adds the
  index row, and opens the plan's pull request. Its new slices are `proposed`.
  `plans check` needs both the index and a `docs/plans/` folder. With the
  folder there and no plan in it, the check passes with "0 plans, 0 slices".
  With no folder it exits 2 with "No plans found", and that is what a checkout
  has before the first plan, because Git keeps no empty folder. So add the CI
  step in the pull request that adds the first plan, not before it.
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

Then run the check until it passes. A repo that has just got its index has no
`plans` command of its own yet, so run the pinned one directly
([where a new index gets it](#where-a-new-index-gets-the-plans-command)):

```text
npx --yes github:octadecimal/upshot#<commit> plans check
```

Each problem prints as `path:line: message`, with the expected format in the
message. `plans status` then lists every slice with its state, and `plans ready`
lists the ones that can start now. [Step 3](#3-the-pinned-command-and-ci) covers
the command and its requirements.

## 2. The repo's commands in `AGENTS.md`

Upshot's skills carry the workflow. They carry no project's commands: each
skill reads those from the repo's `AGENTS.md` at run time, and quotes them into
the prompts it writes for slices. Say these there, in prose:

| What | Why a skill needs it |
| --- | --- |
| The `plans` command, such as `npm run upshot -- plans check` | Planning, builds, and every slice run `plans check`, `plans status`, and `plans ready` with it. Name the command that reads the pin, never the SHA itself |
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
[sample repository](../tests/fixtures/sample-repo/AGENTS.md) that Upshot's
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

If `AGENTS.md` already holds workflow rules that Upshot now carries, such
as how to write a plan, when a slice may merge, or how to coordinate a build,
remove them once the repo has adopted, so that one copy of each rule remains.
Keep everything that is the repo's own.

## 3. The pinned command and CI

A repo calls the plan tools with one `npx` command:

```text
npx --yes github:octadecimal/upshot#<commit> plans check
```

Replace `<commit>` with a full 40-character commit SHA from
`octadecimal/upshot`. Use `plans status` or `plans ready` in place of
`plans check` for the other queries.

Keep the `github:` prefix. The package is not published to the npm registry,
so `npx upshot` alone would run an unrelated package.

A pin, an install, or an instruction file from before 2.0.0 uses earlier
names. [Renamed in 2.0](../README.md#renamed-in-20) lists them and the steps
for moving.

**The pin is a full commit SHA, not a branch or a tag.** A branch moves under
the repo without a change in its history, and a short SHA can become ambiguous.
With a full SHA, the same command runs the same tools every time, on every
machine and in CI.

**It runs before the repo installs anything.** The package has no dependencies
and no install or build script, and `npx` installs only its `tools/`
folder. The command works in a fresh checkout before `npm install`, `pnpm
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

### Where a new index gets the `plans` command

The plan tools ship with Upshot and nowhere else. A repo does not copy them
or install a package: it runs them from `octadecimal/upshot` on GitHub at
one commit, with the `npx` command above. So a repo with a new index, whether
a person or `upshot-plan` started it, gets its `plans` command in three
moves:

1. Take a full commit SHA of `octadecimal/upshot`, for example the head of
   `main`: `git ls-remote https://github.com/octadecimal/upshot main`.
2. Put the pinned command in [one place](#where-to-keep-the-pin), such as a
   `package.json` script named `upshot`.
3. Name the command that reads that place in `AGENTS.md`, such as
   `npm run upshot -- plans check`
   ([step 2](#2-the-repos-commands-in-agentsmd)).

Until those are in the repo, anyone, including an agent writing the first
plan, runs the pinned `npx` command directly. Do the three moves in the same
pull request that adds the index, so that every later thread finds the command
in `AGENTS.md`.

### Where to keep the pin

Keep the SHA in one place, and have every caller read that place, so a pin move
is one edit. The choices:

- **A `package.json` script.** Recommended for a repo that has a
  `package.json`. The script holds the pin and the launcher, and a caller adds
  the subcommand:

  ```json
  {
    "scripts": {
      "upshot": "npx --yes github:octadecimal/upshot#<commit>"
    }
  }
  ```

  People, `AGENTS.md`, and CI all run `npm run upshot -- plans check`. The
  `--` passes the rest of the line to the command. Running a script needs no
  install of the repo's own dependencies, so this still runs first in CI.
- **A single CI variable.** One value in the CI settings, or one `env:` entry at
  the top of the workflow. CI reads it, but package scripts and agents cannot,
  so `AGENTS.md` would repeat the SHA and the two copies can drift. Use this
  only for a repo with no `package.json` and no agents that run the tools.
- **A pin file.** A one-line file such as `.upshot-pin` holds the SHA, and
  each caller reads it, for example with `npx --yes
  "github:octadecimal/upshot#$(cat .upshot-pin)" plans check` in a POSIX
  shell. It suits a repo with no `package.json`, but every caller needs a shell
  that can read the file, and Windows without a POSIX shell cannot.

`AGENTS.md` should name the one place and the command that reads it, such as
`npm run upshot -- plans check`, and never hold the SHA itself.

### In CI

One step runs the command before the repo installs its dependencies:

```yaml
- uses: actions/checkout@v4
- uses: actions/setup-node@v4
  with:
    node-version: "24" # bundles npm 11, which the pinned command needs
- run: npm run upshot -- plans check
```

Leave the npm cache off for this job (no `cache:` on `setup-node`), so that
every run downloads the pinned commit and shows the command works from nothing. Upshot's own
workflow runs the same command from a clean directory outside its checkout, on
Ubuntu and Windows, in its `npx` job.

### Moving the pin

1. Pick a commit on `octadecimal/upshot`, for example the head of `main`:
   `git ls-remote https://github.com/octadecimal/upshot main`.
2. Replace the SHA in the one place that holds it.
3. Run `plans check` locally, then push. CI runs the same command at the new
   pin, so a plan that the newer tools reject shows up in that pull request.
4. If the new tools reject a plan, fix the plan in the same pull request or keep
   the old pin.

A pin move is an ordinary pull request, and the SHA in it is the only thing that
changes the tools a repo runs.

## What changes once the index is there

After the adopting pull request merges, start a new thread, so that it sees
the index. Then:

- **Planning ends in a merged plan, not in built code.** A request to plan
  writes the plan on a planning branch and opens its pull request, with no
  separate approval. When that pull request is green, `upshot-plan` asks one
  question: merge the plan only, merge and build every slice that is ready, or
  merge and build some. "Plan only" means nothing gets built.
- **A build is its own skill.** Ask "What can we build next?" or name the
  slices, and `upshot-build` records the pick in a status pull request, runs
  each slice on its own branch, and merges each pull request in order.
- **Each slice has a merge policy.** `after testing`, the default, waits for
  your testing and your approval of that revision. `on green` merges once every
  required check passes, because you approved it when you set the policy.
- **Work that is not a slice is delivered as before.** A quick fix or a branch
  to finish follows the same skills in every repo: it is verified locally,
  pushed once, and then opened as a pull request. Only a slice opens a draft
  pull request at its first commit.

To go back, remove `docs/plans.md` and the CI step that runs `plans check`,
which fails without the index. The plans stay as ordinary Markdown, and from
the next new thread the skills treat the repo as one without plans.
