# Adopting plans

Upshot's plan workflow lets a repo keep its plans as checked Markdown: the
user picks slices, and Upshot builds them through to merged pull requests.
It is turned on by the repository having `docs/plans.md`, the planning index:
no settings file, and one workflow for every repository.

The [README](../README.md#plans-slices-and-builds) has the short form. This
page has the whole of it: [how the workflow runs](#plans-slices-and-builds),
[the plan tools](#the-plan-tools), and
[how a repo adopts it](#adopt-plans-in-a-repository).

## Plans, slices, and builds

New in 2.0. A repository can keep its plans as Markdown files that a tool
checks, and have Upshot build each slice as its own pull request.

**The planning index turns this on.** The plan workflow applies when the
repository has `docs/plans.md`, and on nothing else: no settings file switches
it on or off. In a repository without that file, nothing in this section
applies. Work there is verified, pushed once, and opened as a pull request,
which is also how work that is not a slice is delivered in a repository with
plans. See
[when the plan workflow applies](../references/plan-format.md#when-the-plan-workflow-applies).

| Word | Meaning |
| --- | --- |
| **Plan** | One Markdown file in `docs/plans/` about one scope of work, listed once in the index `docs/plans.md` |
| **Slice** | One section of a plan that one pull request delivers. Its reference is `<plan>/<id>`, such as `search/2` |
| **Build** | One run that takes the slices you picked to merged pull requests |

A slice starts with a field list, and its `Status` says whether anyone may build
it:

```markdown
### Slice 2: Search box

- **Status:** authorized on Dec 2, 2026
- **Merge:** after testing
- **Depends on:** Slice 1

**Outcome** A reader can find a page by typing part of its title.
```

The [plan format](../references/plan-format.md) has every state and field, a
template, and a worked example.

### From a request to merged slices

| Step | Skill | What happens |
| --- | --- | --- |
| 1. Plan | [`upshot-plan`](../skills/upshot-plan/SKILL.md) | Asking for a plan gets one: a fresh-context planner writes it on a planning branch, runs any opted-in local-first adversary review and triage, and opens a pull request. Merging it authorizes the slices it adds or changes, within any limit you give, and accepts the merge policy it proposes for each |
| 2. Review, merge, and hand off | `upshot-plan` | Once the plan pull request is green, Upshot asks for your review and merge approval (never proactively offering auto-merge) and watches the pull request for merge without polling. Confirming the merge on the default branch automatically launches a `Build:` coordinator thread for that merged revision unless `plan only` or `merge only` applies; closing without merge launches nothing |
| 3. Record authority and schedule waves | [`upshot-build`](../skills/upshot-build/SKILL.md) | The verified merged plan records its schedulable slices on this machine. A pick of `proposed` slices takes a docs-only status pull request. Before a slice starts, the build claims it by creating its branch on the remote |
| 4. Build each slice | `upshot-build`, then [`upshot-deliver`](../skills/upshot-deliver/SKILL.md) in each slice | Each slice runs on its own branch with one Git owner (by default as an isolated worktree subagent). It opens a draft pull request at its first commit, and its description ends up holding a short summary and the rules later work relies on |
| 5. Merge | `upshot-build` | The build coordinator checks each pull request itself, keeps the merge order, and merges. A Finish pull request then writes the summaries into the plan. It reports what merged and what members will notice |

A build also starts without a new plan. Ask "What can we build next?" and
`upshot-build` lists the slices that are ready, the ones that only wait for
your pick, and the ones it will not offer, each with its reason.

**The merge policy.** Each slice has one, in its `Merge` item:

- `after testing` is the default. After CI passes, the coordinator sends
  a checklist and an approval question naming the revision. It merges only
  the revision you tested and approved.
- `on green` records your approval ahead of time. The slice merges once every
  required check has passed on its current head, with no question.

Your own later words win over the plan in either direction. Green CI never
implies `on green`. The status pull request and a build's Finish pull request,
which only record what you already decided, also merge on green. The rules are
stated once, in [merge exceptions](../references/ci-completion.md#merge-exceptions).

**How slices run.** The build coordinator runs in its own top-level `Build:`
thread when the host supports thread launch, keeping one conversation for the
whole build. Inside that build, each non-interactive slice—whether members or
only contributors will see it—runs by default as an isolated worktree subagent
with its own branch and per-slice model routing. A slice escalates to its own
top-level thread only when it genuinely needs direct interactive back-and-forth
with the user or when you ask for one. When isolated worktree subagent dispatch
is unavailable (even if thread launch exists alongside shared-checkout-only
subagents), the coordinator discloses the missing capability and runs slices
sequentially on their own branches unless you explicitly ask to fan out into
separate threads. See [threads](../references/threads.md).

**An optional second opinion.** When the session can reach the other provider,
you can opt into review separately for plans and builds. Upshot remembers
your choices on this computer for this project and the scope you approved.
Say “this time only”, “ask each time” or change your answer at any time. A
build also offers review for a slice with a
[`Risk`](../references/plan-format.md#risk-and-touches). Once you accept, such
a slice waits for you when a required review did not run. See
[cross-provider review](../references/cross-provider-review.md).

## The plan tools

One command checks and queries the plans in `docs/plans/`:

```text
upshot plans check            # validate every plan and the index
upshot plans status [--json]  # every slice with its state
upshot plans ready [--all]    # the slices that can start now; --all adds the authorized ones that wait
upshot plans stale [--json]   # forgotten proposals and merged slices with no summary
upshot plans touches <plan/id>  # changed files outside the slice's Touches
upshot hub status [--json]    # every plan by area, its sessions and what waits for you
upshot hub limit [n]          # how many slices may run at once on this computer
```

`plans status` on the [sample repository](../tests/fixtures/sample-repo/) prints
lines like these:

```text
text-tidy/4  authorized on Dec 8, 2026  merge: on green  waits on: Slice 3
text-tidy/5  authorized on Dec 9, 2026  merge: after testing
tidy-cli/1  authorized on Dec 11, 2026  merge: on green
```

The `plans` commands exit 0 on success, 1 when the plans have problems (each
reported as `path:line`), and 2 on a usage error. The tools are plain
JavaScript modules with no dependencies.
[Requirements](../README.md#requirements) has the Node.js version.

`hub status` prints each plan once, grouped by the index's areas, with every
plan outside a `Follows` loop after the one it follows. It reads the plan files
of your checkout, takes states and dates from
[delivery history](../references/plan-format.md#delivery-history),
and names your branch and how far it is behind the default branch as last
fetched. It also lists each plan's
[sessions](work-dashboard.md#session-records) on this computer, everything that
waits for you in one list, how many slices run, and who holds a
[slot](work-dashboard.md#slots). What it cannot tell, it calls unknown. Unlike
the `plans` commands, it exits 0 when the plans have problems, and counts them in
its output. It exits 2 on a usage error or without plans.

## Adopt plans in a repository

A repository adopts the plan workflow by adding:

1. [`docs/plans.md` and a first plan](#1-the-planning-index-and-a-first-plan)
2. [The repo's commands in `AGENTS.md`](#2-the-repos-commands-in-agentsmd),
   including the one that runs the plan tools
3. [One CI step that runs `plans check` at a pinned commit](#3-the-pinned-command-and-ci)

There is no settings file and no migration command. The three steps fit in
one ordinary pull request, and
[what changes once the index is there](#what-changes-once-the-index-is-there)
says what to expect after it merges.

**Upshot can start it for you.** Ask [`upshot-init`](../skills/upshot-init/SKILL.md)
to adopt plans with a real first subject, or to repair an existing integration.
The shared [setup contract](../references/project-setup.md) covers discovery,
canonical-main ancestry, collisions, validation and safe reruns.

In a repository without an index, `upshot-plan` asks once whether to start one
when the work is architectural or its plan splits into ordered slices that
take more than one pull request. It never asks for a spike or for bounded
work, however many pull requests the bounded work is delivered in. On yes, its
plan pull request adds the index, first plan, shared launcher, contributor
instructions, and CI check. On no, it carries on without an index and does
not ask again in that thread.

After updating the plugin, start a new thread. An existing thread keeps the
skills it already loaded.

## 1. The planning index and a first plan

`docs/plans.md` is the one entry point to a repository's plans, and its
presence is what turns the plan workflow on. Two paths hold the plans:

- `docs/plans.md` is the index: one table row per plan, saying when to read it.
  It only routes and carries no status.
- `docs/plans/<plan>.md` is one plan. The file name is the plan's name in
  references, so `docs/plans/search.md` holds `search/1`, `search/2`, and so on.
  Use lowercase letters, digits, and hyphens.

The paths are fixed and not configured, and a mockup the user approved for a
slice is saved as `docs/plans/mockups/<plan>/<slice-id>.html`. The tools read
no settings file.

Start the index like this:

```markdown
# Planning index

Read this index first, then only the plans the task needs and their
dependencies. This index only routes: it carries no status.

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

For the first plan, choose a real subject and ask `upshot-init` or
`upshot-plan`, or write it by hand from the
[template](../references/plan-format.md#template). Add its index row, the
shared launcher, contributor instructions and CI check in the same pull request.
New slices are `proposed`. A checkout with no `docs/plans/` folder fails
`plans check`, so do not add the CI check ahead of the first real plan.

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

A repository that holds several products can list them in the index, so that
the Dashboard knows which plan belongs to which. Declare them under `## Areas`
and name them again under `## Projects`, as the
[plan format](../references/plan-format.md#projects-in-one-repository)
describes. A repository that lists none looks and works as before.

### Slice fields

The index is also where a repository declares slice fields of its own. A
slice's built-in fields are `Status`, `Merge`, `Depends on`, `Gates`, and the
optional [`Risk` and `Touches`](../references/plan-format.md#risk-and-touches).
A repository whose slices need another declares it in `docs/plans.md`, in a
"Slice fields" section: one list item per field, with an optional pattern in a
code span.

```markdown
## Slice fields

- **Tier:** `^T\d+$`
- **Area**
```

That section allows `- **Tier:** T1, T2` in a slice. `plans check` accepts
each declared field as a list, split like `Depends on` (commas and "and"),
whose items match the pattern when there is one, and `--json` reports them
under `fields`. A field that no item declares fails the check. A mistake in
the section, such as a pattern that is not a regular expression, is a check
problem reported as `docs/plans.md:<line>`, with exit code 1. The
[plan format](../references/plan-format.md#slice-fields) has the full rules.

Because an undeclared field fails the check, a typo in a field name is caught.

### Branch names

Branch names are not configured. Upshot names a branch for what it is for:
`plan-<subject>`, `<plan>-<id>`, and `build-<plan>`. A prefix such as your
initials is a personal setting that other contributors do not share, so no
file in the repository holds one and Upshot adds none. It passes these exact
names to the host. A host such as T3 Code puts your prefix only on the
branches it names itself, so these branches do not get it. See
[branch names](../references/plan-format.md#branch-names).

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
| The required aggregate check, when CI has one | A required job skipped behind it counts as passed only when that check passed, as [skipped required checks](../references/ci-completion.md#skipped-required-checks) says |
| Whether the base branch merges through a merge queue | There the merge command only queues the pull request, and a coordinator reads it as [merging through a merge queue](../references/ci-completion.md#merging-through-a-merge-queue) says |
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

- Test: `node --test` (Node 24 or later, no install step).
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

A repository and its CI call the tools with one `npx` command at a pinned
commit, before installing anything:

```text
npx --yes github:octadecimal/upshot#<commit> plans check
```

Replace `<commit>` with a full 40-character commit SHA from
`octadecimal/upshot`. Use `plans status` or `plans ready` in place of
`plans check` for the other queries.

Keep the `github:` prefix. The package is not published to the npm registry,
so `npx upshot` alone would run an unrelated package.

The sections below say [where to keep the pin](#where-to-keep-the-pin), how to
call it [in CI](#in-ci), and [how to move it](#moving-the-pin).

A pin, an install, or an instruction file from before 2.0.0 uses earlier
names. [Renamed in 2.0](renamed-in-2.0.md) lists them and the steps for
moving.

**The pin is a full commit SHA, not a branch or a tag.** A branch moves under
the repo without a change in its history, and a short SHA can become ambiguous.
With a full SHA, the same command runs the same tools every time, on every
machine and in CI.

**It runs before the repo installs anything.** The package has no dependencies
and no install or build script, and `npx` installs only its `tools/`
folder. The command works in a fresh checkout before `npm install`, `pnpm
install`, or any build, and it needs no `node_modules`.

**It works in a pnpm repository.** A pnpm repository with a `packageManager`
field runs `npm run upshot -- plans check` like any other, in a fresh checkout
with no `node_modules`, with npm 11, on Windows and on the GitHub runner. npm
does not refuse the script, so there is no need for a `pnpm upshot` fallback.
[Requirements](../README.md#requirements) has the Node.js version.

**The integrity warning is expected.** Each run prints a line that starts
`npm warn skipping integrity check for git dependency`, followed by the
upshot repository's URL. npm has no registry checksum for a Git dependency,
so it says it skipped one. The warning is harmless: the full commit SHA pins
the content, and the command still exits 0 when the plans pass.

**Requirements.**

- **The Node.js version in Upshot's
  [requirements](../README.md#requirements)**, which bundles npm 11. The
  pinned command needs npm 11 or later. On npm 10, a full-SHA Git pin fails
  with `npm error GitFetcher requires an Arborist constructor to pack a
  tarball`. If you see that error, the cause is the npm version, not the repo
  or the pin: move to that Node.js version, and the same command works. In CI,
  use it for the step that runs the command.
- Network access to `github.com`, because a cold npm cache downloads the commit.
  After the first run, the npm cache serves it, but a CI runner usually starts
  cold. A machine with no network and no cached copy cannot run the command.

### Where a new index gets the `plans` command

The plan tools ship with Upshot and nowhere else. A repo does not copy them
or install a package: it runs them from `octadecimal/upshot` on GitHub at
one commit, with the `npx` command above. So a repo with a new index, whether
a person or `upshot-plan` started it, gets its `plans` command in three
moves:

1. Resolve the full SHA using the
   [setup contract](../references/project-setup.md). New integrations default
   to the fetched tip of canonical Upshot `main`.
2. Put the pinned command in [one place](#where-to-keep-the-pin), such as a
   `package.json` script named `upshot`.
3. Name the command that reads that place in `AGENTS.md`, such as
   `npm run upshot -- plans check`
   ([step 2](#2-the-repos-commands-in-agentsmd)).

Until those are in the repo, anyone, including an agent writing the first
plan, runs the verified pinned `npx` command directly. Do the three moves in the same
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
- **A pin file.** A one-line file such as `.upshot-pin` holds the SHA, and
  each caller reads it, for example with `npx --yes
  "github:octadecimal/upshot#$(cat .upshot-pin)" plans check` in a POSIX
  shell. It suits a repo with no `package.json`, but every caller needs a shell
  that can read the file, and Windows without a POSIX shell cannot.

`AGENTS.md` should name the one place and the command that reads it, such as
`npm run upshot -- plans check`, and never hold the SHA itself.

**Link to Upshot's docs at `main`.** When the repo's own docs link Upshot's
skills and references, they link them at `blob/main/...`, not at the pinned
SHA. The SHA then stays in the one place above, and moving the pin stays one
edit. The cost is drift: a linked page can be newer than the pinned tools, and
than the plugin version an agent has installed, which follows neither. When a
linked page and the pinned tools disagree on the plan format, the pinned tools
decide what `plans check` accepts, and [moving the pin](#moving-the-pin)
brings them together. Linking at the pinned SHA would match the tools
exactly, but every pin move would edit every link.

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

Ask [`upshot-update`](../skills/upshot-update/SKILL.md) to refresh existing
installed copies and update the tracked command pin to the same snapshot.
Use `check-only` for a read-only report, `local-only` for installation alone,
or ask for pin-only when the installed plugin should not change. The skill
reports local and project outcomes separately and respects this repository's
delivery rules and any separate deployment boundary.
The caller may require hands-on testing or explicit approval before a pin
merge in its repository instructions; the skill honors those requirements.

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
  separate approval. When that pull request is green, `upshot-plan` asks for
  your review and merge approval and watches it for merge without polling;
  merging on the host, in chat, or via explicit `auto-merge on green`
  automatically launches a `Build:` coordinator thread for the merged revision
  unless `plan only` or `merge only` applies, while closing without merging
  launches nothing.
- **A build is its own skill.** Ask "What can we build next?" or name the
  slices, and `upshot-build` records the pick, claims each slice's branch, runs
  each slice on it, and merges each pull request in order.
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
