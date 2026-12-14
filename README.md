<p align="center">
  <img src="assets/icon.svg" width="112" height="112" alt="Upshot icon">
</p>

<h1 align="center">Upshot</h1>

<p align="center">
  <strong>From an idea to a tested pull request, in Codex and Claude Code.</strong>
</p>

<p align="center">
  <a href="https://github.com/octadecimal/upshot/actions/workflows/validate.yml"><img src="https://github.com/octadecimal/upshot/actions/workflows/validate.yml/badge.svg?branch=main" alt="Validate package"></a>
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#plans-slices-and-builds">Plans, slices, and builds</a> ·
  <a href="#requirements">Requirements</a> ·
  <a href="#install">Install</a> ·
  <a href="docs/adopting.md">Adopt plans</a> ·
  <a href="#validate">Validate</a> ·
  <a href="#license">License</a>
</p>

---

Upshot is a plugin for Codex and Claude Code that takes development work from
an idea to a tested pull request. The planner role owns planning and visual
design; explicitly selected economical subagents implement and test the changes.
The coordinator opens the PR, fixes CI failures, and prepares a running
application for your hands-on testing.

Its 13 skills cover brainstorming, planning, execution, delegation, TDD,
debugging, reviews, worktrees, verification, skill authoring, completion, and
building a plan slice by slice. [The skills](#the-skills) lists them.

| | Version 2.0.0 |
| --- | --- |
| **Skills** | 13, the same in Codex and Claude Code |
| **New in 2.0** | [Plans, slices, and builds](#plans-slices-and-builds): a repo keeps its plans as checked Markdown, you pick slices, and Upshot builds them through to merged pull requests |
| **Turned on by** | The repository having `docs/plans.md`, the planning index. No settings file, and one workflow for every repository |
| **Coming from 1.x** | The plugin has a new name, every skill has a new name, and two pairs of skills are now one skill each. [Renamed in 2.0](#renamed-in-20) lists the names and the steps for moving an install, and the old names no longer work. Nothing else needs migrating. You will notice that `upshot-plan` asks design questions as multi-choice prompts, names its thread `Plan: <subject>` when the harness allows, and offers once to start a planning index for architectural or multi-slice work |

## How it works

1. **Understand and plan.** The planner (Astra in Codex; Fable or Opus in Claude
   Code) investigates the request, resolves meaningful choices, and scales the
   plan to the size of the change.
2. **Preview when useful.** For UI work, the planner creates and revises mockups.
   Browser previews open automatically when supported; choosing a mockup selects
   a design.
3. **Implement and verify.** A suitable economical worker owns the focused
   red/green test cycle and implementation. The coordinator reviews and
   integrates the work, runs appropriate checks, and preserves unrelated changes.
4. **Open the PR and own CI.** An implementation request or approval includes
   intended commits, push, and PR creation or updates. The agent diagnoses and
   fixes ordinary failures until expected checks pass for the current head.
5. **Prepare testing while CI runs.** For a runnable UI or service, start or
   safely reuse the feature-worktree stack and prepare a short user checklist. If
   a repair changes the revision, refresh and recheck the stack.
6. **Hand off, then merge with approval.** Once CI and the applicable stack are
   healthy at the same revision, provide the PR, working URL, and usually two to
   four user actions with expected results. Keep the stack and worktree
   available. Merge follows your hands-on testing and explicit approval of that
   revision.

Docs and other work without a runnable surface get a focused review walkthrough
instead of an invented URL. A genuine access, infrastructure, or scope blocker is
reported explicitly; pending CI or a broken stack is not a successful handoff.

Long-running work keeps a local [delivery checkpoint](references/delivery-checkpoint.md)
with authorization, CI evidence, stack URL, process and data ownership, and
served revision. Resuming checks those facts against live state. Progress updates
focus on meaningful changes; required host heartbeats stay brief.

## Plans, slices, and builds

New in 2.0. A repository can keep its plans as Markdown files that a tool
checks, and have Upshot build them one slice at a time.

**The planning index turns this on.** The plan workflow applies when the
repository has `docs/plans.md`, and on nothing else: no settings file switches
it on or off. In a repository without that file, nothing in this section
applies. Work there is verified, pushed once, and opened as a pull request,
which is also how work that is not a slice is delivered in a repository with
plans. See
[when the plan workflow applies](references/plan-format.md#when-the-plan-workflow-applies).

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

The [plan format](references/plan-format.md) has every state and field, a
template, and a worked example.

### From a request to merged slices

| Step | Skill | What happens |
| --- | --- | --- |
| 1. Plan | [`upshot-plan`](skills/upshot-plan/SKILL.md) | Asking for a plan gets one: the planner writes it on a planning branch and opens a pull request. Its new slices are `proposed`, which authorizes nothing |
| 2. Hand off | `upshot-plan` | Once that pull request is green, you get one question: merge the plan only, merge and build every slice that is ready, or merge and build some. Each slice shows its merge policy beside it |
| 3. Record the pick | [`upshot-build`](skills/upshot-build/SKILL.md) | Picking a slice authorizes it. A docs-only status pull request marks the picked slices `in progress` before any of them starts |
| 4. Build each slice | `upshot-build`, then [`upshot-deliver`](skills/upshot-deliver/SKILL.md) in each slice | Each slice runs on its own branch with one Git owner. It opens a draft pull request at its first commit, and its last push replaces the slice's text in the plan with a short summary and the rules later work relies on |
| 5. Merge | `upshot-build` | The build coordinator checks each pull request itself, keeps the merge order, and merges. Then it reports what merged and what members will notice |

A build also starts without a new plan. Ask "What can we build next?" and
`upshot-build` lists the slices that are ready, the ones that only wait for
your pick, and the ones it will not offer, each with its reason.

**The merge policy.** Each slice has one, in its `Merge` item:

- `after testing` is the default. The slice stops at a green, ready pull
  request. The coordinator sends you a checklist and one question that names
  the head, and it merges only the revision you tested and approved.
- `on green` records your approval ahead of time. The slice merges once every
  required check has passed on its current head, with no question.

Your own later words win over the plan in either direction. Green CI never
implies `on green`. The status pull request and a build's Finish pull request,
which only record what you already decided, also merge on green. The rules are
stated once, in [merge exceptions](references/ci-completion.md#merge-exceptions).

**How slices run.** With thread tools, such as those T3 Code provides, a slice
that members will see runs in its own thread with its own worktree. A small
slice only contributors see runs as a subagent. Without thread tools every slice
runs as a subagent, and without subagents the coordinator builds them one after
another. It tells you which it used. See [threads](references/threads.md).

**An optional second opinion.** When the session can reach the other provider,
planning and builds each ask once whether you want a cross-provider review. It
is opt-in and never holds a build. See
[cross-provider review](references/cross-provider-review.md).

### The plan tools

One command checks and queries the plans in `docs/plans/`:

```text
upshot plans check            # validate every plan and the index
upshot plans status [--json]  # every slice with its state
upshot plans ready [--all]    # the slices that can start now; --all adds the authorized ones that wait
```

`plans status` on the [sample repository](tests/fixtures/sample-repo/) prints
lines like these:

```text
text-tidy/4  authorized on Dec 8, 2026  merge: on green  waits on: Slice 3
text-tidy/5  authorized on Dec 9, 2026  merge: after testing
tidy-cli/1  authorized on Dec 11, 2026  merge: on green
```

It exits 0 on success, 1 when the plans have problems (each reported as
`path:line`), and 2 on a usage error. The tools are plain JavaScript modules
with no dependencies. [Requirements](#requirements) has the Node.js version.

### The pinned command

A repository and its CI call the tools with one `npx` command at a pinned
commit, before installing anything:

```text
npx --yes github:octadecimal/upshot#<full 40-character commit SHA> plans check
```

The pinned command needs npm 11 or later, which the Node.js version under
[Requirements](#requirements) bundles. On npm 10 it fails with `GitFetcher
requires an Arborist constructor to pack a tarball`.

The [adoption guide](docs/adopting.md#3-the-pinned-command-and-ci) says where to
keep the pin, how to call it in CI, and how to move it.

### The planning index

`docs/plans.md` is the one entry point to a repository's plans, and its
presence is what turns the plan workflow on. It holds one table row per plan,
saying when to read it, and carries no status:

```markdown
# Planning index

| Document | Read when |
| --- | --- |
| [Search](plans/search.md) | Working on finding pages by title or text |
```

Paths are fixed, not configured: `docs/plans.md`, `docs/plans/<plan>.md`, and
`docs/plans/mockups/<plan>/<slice-id>.html`. The tools read no settings file.

### Slice fields

The index is also where a repository declares slice fields of its own. A
slice's built-in fields are `Status`, `Merge`, `Depends on`, and `Gates`. A
repository whose slices need another declares it in `docs/plans.md`, in a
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
[plan format](references/plan-format.md#slice-fields) has the full rules.

### Branch names

Branch names are not configured. Upshot names a branch for what it is for:
`plan-<subject>`, `<plan>-<id>`, and `build-<plan>`. A prefix such as your
initials is a personal setting that other contributors do not share, so no
file in the repository holds one and Upshot adds none. It passes these exact
names to the host. A host such as T3 Code puts your prefix only on the
branches it names itself, so these branches do not get it. See
[branch names](references/plan-format.md#branch-names).

### Adopt plans in a repository

A repository adopts the plan workflow by adding:

1. the index `docs/plans.md`, with a first plan in `docs/plans/`
2. its own commands in `AGENTS.md`, including the one that runs the plan tools
3. one CI step that runs `plans check` at a pinned commit

There is no settings file and no migration command. The
[adoption guide](docs/adopting.md) walks through each step.

You do not have to start by hand. In a repository without an index,
`upshot-plan` asks once whether to start one, when the work is architectural
or its plan splits into ordered slices that take more than one pull request.
It never asks for a spike or for bounded work, however many pull requests the
bounded work is delivered in. On yes, its plan pull request adds the index and
the first plan. On no, it carries on and does not ask again in that thread.

After updating the plugin, start a new thread. An existing thread keeps the
skills it already loaded.

## Use natural prompts

No special phrase or skill name is required. The skills allow automatic selection
for matching development tasks. Add the [personal instructions below](#personal-instructions)
to make Upshot your default across repositories, then start a new thread.

For example:

- “The session panel feels busy. Can we simplify it?”
- “Implement option A.”
- “Fix the loading indicator that never finishes.”
- “Finish this branch and get it ready for me to test.”
- “Plan search for the docs site.” and, in a repository with plans, “What can we
  build next?”

Explicit skill selection remains available in the composer or by mentioning a
skill when you want a particular entry point:

| Need | Entry point (Codex; Claude Code) |
| --- | --- |
| Brainstorm, plan, or design a UI | [Upshot Plan](skills/upshot-plan/SKILL.md): `$upshot-plan`; `upshot:upshot-plan` |
| Build planned slices, or see which are ready | [Upshot Build](skills/upshot-build/SKILL.md): `$upshot-build`; `upshot:upshot-build` |
| Diagnose a failure before editing | [Upshot Debug](skills/upshot-debug/SKILL.md): `$upshot-debug`; `upshot:upshot-debug` |
| Finish a branch, repair CI, or perform an approved merge | [Upshot Deliver](skills/upshot-deliver/SKILL.md): `$upshot-deliver`; `upshot:upshot-deliver` |
| Select the relevant development workflow | [Upshot Start](skills/upshot-start/SKILL.md): `$upshot-start`; `upshot:upshot-start` |

In Claude Code, invoke the namespaced name through the `Skill` tool, or describe
the need in a natural prompt.

### The skills

| Skill | Use it to |
| --- | --- |
| [`upshot-start`](skills/upshot-start/SKILL.md) | Select the skills a development task needs. Sessions start here |
| [`upshot-plan`](skills/upshot-plan/SKILL.md) | Brainstorm, design a UI with mockup previews, and plan. In a repository with plans, write the plan and open its pull request |
| [`upshot-build`](skills/upshot-build/SKILL.md) | See which slices are ready, and build the ones you pick through to merged pull requests |
| [`upshot-deliver`](skills/upshot-deliver/SKILL.md) | Finish a branch: verification, review, an open pull request, green CI, and a testing handoff |
| [`upshot-task-plan`](skills/upshot-task-plan/SKILL.md) | Turn an accepted design into executable tasks |
| [`upshot-tasks`](skills/upshot-tasks/SKILL.md) | Carry out a task plan: in order with one worker per task, or with a fresh worker and a review for each task |
| [`upshot-parallel`](skills/upshot-parallel/SKILL.md) | Run independent tasks at the same time |
| [`upshot-debug`](skills/upshot-debug/SKILL.md) | Find a failure's cause before proposing a fix |
| [`upshot-tdd`](skills/upshot-tdd/SKILL.md) | Write the failing test before the change |
| [`upshot-review`](skills/upshot-review/SKILL.md) | Get an independent review of finished work, and check review findings against the code before acting on them |
| [`upshot-worktrees`](skills/upshot-worktrees/SKILL.md) | Isolate work in its own worktree |
| [`upshot-verify`](skills/upshot-verify/SKILL.md) | Back a claim that work is done, fixed, or passing with evidence |
| [`upshot-author-skills`](skills/upshot-author-skills/SKILL.md) | Create, edit, and test agent skills |

In Claude Code a skill is called `upshot:<name>`, such as
`upshot:upshot-plan`, and in Codex `$<name>`, such as `$upshot-plan`. Every
name starts with `upshot-` because Codex mentions a skill by its bare name.

## Control how far it goes

Collaborative mode is the default: discuss material choices and present a concrete
plan. If implementation was already requested or approved, continue without asking
for the same approval again. In auto mode, state the plan and proceed within the
authorized scope.

“Brainstorm only” or “do not implement” stops at a proposal. “Keep it local,”
“no push,” and “no PR” prevent publication. Local-only work can still run a local
test stack; “do not run it” prevents startup. Choosing a mockup alone does not
authorize implementation. Merge and deployment remain separate decisions.

In a repository with plans, asking for a plan also opens its pull request, and
“plan only” means that nothing gets built: the handoff then offers merging the
plan or leaving its pull request open. The other limits above still stop before
any push.

When a design needs your review, the agent says so explicitly. Your "ok" resolves
that checkpoint: if implementation is already authorized, work continues in the
same turn rather than stopping at an acknowledgement of what comes next.

The [continuation rule](references/continuation.md) checks for authorized remaining
work before every coordinator handoff. Pending decisions survive in the checkpoint,
worker reports lead directly into review and integration, and reversible details
use reasonable defaults. Human reviews, meaningful unresolved decisions, explicit
limits, and post-test merge approval remain real stopping points.

Handoffs check the original request as well as the plan. Pauses name the human
decision, and CI/review repairs stay within authorized scope. Unnecessary
"continue" prompts observed during real tasks are recorded locally; further
workflow changes follow those observations rather than speculative rules.

The checkpoint also records the guidance version and source actually used. A
newly installed version is tracked separately: an old thread may still carry old
instructions. Unknown loaded-version evidence stays explicit.

See [delivery authority and CI completion](references/ci-completion.md) for the
full authorization and evidence rules. Repository instructions, available tools,
credentials, and explicit task limits still apply.

## Model routing

The planner owns architecture, planning, UI design, mockup authoring, and
interpretation of visual feedback. If the coordinator is not the planner, it
delegates those tasks to an available planner/designer. If no planner is
available, it explains and asks rather than substituting another model.

| Role | Codex | Claude Code |
| --- | --- | --- |
| Planner/designer | Astra | Fable if available, else Opus (record which ran) |
| Narrow worker | Luna | Haiku |
| Routine worker | Terra or Sol | Sonnet |
| Difficult worker | Sol or Astra | Opus |

Fable is never a worker tier. Routing details live in the provider files:
[Codex](references/providers/codex.md) and
[Claude Code](references/providers/claude-code.md).

Routine implementation, tests, and bounded investigations use an explicitly
selected capable worker. The narrow tier is a starting candidate for narrow tasks;
the routine tier for broader implementation; harder diagnosis and review may use
stronger models. The same worker owns coupled tests and implementation. The
coordinator owns integration, publication, and the CI loop. In a build, each
slice's owner is the coordinator for its own branch.

Selection follows the live model allowlist and task difficulty; these are routing
candidates, not a fixed price ranking or a promise of measured savings. A skill
cannot change the main conversation's model or guarantee access to another model.
See [model routing](references/model-routing.md) for the detailed policy.

## Preview UI designs

![Upshot navigation-comparison example](assets/screenshots/ui-preview.png)

*A capture of the bundled standalone UI comparison example, demonstrating a
design-review artifact. This is not the Codex application interface.*

```text
Use $upshot-plan to compare two settings-page layouts. Show previews before we
decide; do not implement yet.
```

Use inline mockups when the current client is known to support them; otherwise
use a browser preview and open it automatically on a supported desktop. Missing
browser automation does not prevent the companion from opening the default browser.
Failed embeds automatically fall back to an accessible
browser/file link before asking for visual feedback. The bundled live companion
preserves browser mockups, fragment themes, click feedback, automatic refresh,
authenticated sessions, and reconnect behavior. Its Node launcher runs on Windows
and Unix without Bash. It serves only a task-owned preview directory on loopback
by default, retains artifacts, and has no promotional telemetry.

For a simple comparison, the standalone [example](assets/ui-preview.html) uses
native radio inputs to compare sidebar and top navigation without JavaScript.
See the [preview workflow](references/ui-previews.md) for choosing a surface,
revision feedback, responsive checks, and honest validation limits. Preview clicks
express design preferences, never permission to implement or merge.

## Optional Chrome DevTools MCP

Upshot automatically uses an available
[Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) for
evidence-based frontend debugging and applicable browser health checks. It is an
external MCP configured separately in Codex, not a server bundled or registered by
this plugin. After adding or changing the MCP configuration, start a new Codex
thread if the tools are not present in the current thread's live schema.

Browser checks use an isolated task-owned browser and local or fake application
data. They do not attach to normal browser profiles or consume provider quota, and
a headless check does not replace opening a visible preview when the workflow calls
for one.

## Requirements

This is the whole list. Nothing else is installed for the plugin, and it
fetches no package from npm or PyPI.

| To | You need |
| --- | --- |
| Use the plugin | Node.js 24 or later and Python 3.12 or later |
| Work in a repository | Git |
| See a mockup preview | A browser from mid-2024 or later: Chrome or Edge 123, Firefox 120, or Safari 17.5 |
| Deliver pull requests on GitHub | `gh`, signed in, or a GitHub tool that the harness provides |

**Node.js and Python.** The mockup preview, the session hook, and the plan
tools run on Node.js with no packages. The task and debugging helpers run on
Python with its standard library alone. Start Python with `python3`, `python`,
or `py -3`, whichever starts that version or a later one on your machine. One
Node.js version covers everything, [the pinned command](#the-pinned-command)
included.

**Git.** The plugin works in Git repositories, and three helpers call it. It is
not installed for the plugin: both harnesses already rely on it, and it is how
the plugin itself is installed.

**The browser.** The preview's frame sets its colors with the CSS
`light-dark()` function. An older browser still shows the mockup and still
reports clicks, but the frame around the mockup loses its colors.

**Without `gh` or a GitHub tool.** A repository that keeps no plans still gets
everything before delivery: planning, previews, tasks, debugging, review, and
local verification. The work stops at a local branch, and the agent says so.
The [plan workflow](#plans-slices-and-builds) is made of pull requests, so a
plan pull request and a build cannot run without one of the two.

**What proves it.** In CI, the `test` jobs run every helper with only Node.js,
Python, and Git on the search path, on exactly the versions above, before any
package is installed. A helper that needs anything more fails them. They run
on Ubuntu and Windows. macOS is expected to work and is not in CI.

Running this repository's own tests needs one more package, named under
[Validate](#validate).

## Install

| Harness | Start at |
| --- | --- |
| Claude Code | [Install in Claude Code](#install-in-claude-code) |
| Codex | [Install locally in Codex](#install-locally-in-codex) |

First check the [requirements](#requirements). Then add the
[personal instructions](#personal-instructions) in either harness.

Both run the same 13 skills, gates, and delivery rules, with the model mapping
in [Model routing](#model-routing).

### Install in Claude Code

The plugin id is `upshot@upshot` (marketplace `upshot`, defined in
`.claude-plugin/marketplace.json`). Add the marketplace from a local clone or from
GitHub, then install:

```text
claude plugin marketplace add <path-or-octadecimal/upshot>
claude plugin install upshot@upshot
```

Start a fresh session and verify all 13 `upshot:` skills appear. Then add the
[personal instruction text](#personal-instructions) to `~/.claude/CLAUDE.md`,
preserving any existing content.

The Claude plugin declares a SessionStart hook (a Node script in `scripts/`) that
loads `upshot-start` at session start; Codex declares no hook. The hook needs
nothing beyond the [requirements](#requirements).

Start a new session; existing sessions retain already-loaded instructions. Validate
a local copy with `claude plugin validate <path>`.

### Install locally in Codex

This public repository can be cloned without authentication.
The plugin uses Codex's existing tools and account;
its Codex manifest declares no MCP server, session hooks, or paid API integration.
[Requirements](#requirements) lists what the plugin needs on your machine.
Subagent model selection requires a Codex session that exposes it.

The standard personal-marketplace layout is:

```text
~/plugins/upshot/                 # this repository or its worktree
~/.agents/plugins/marketplace.json        # personal catalog, outside this repo
```

Clone the repository into that plugin directory if it is not already present:

```text
git clone https://github.com/octadecimal/upshot.git ~/plugins/upshot
```

A fresh clone uses the default `main` branch. Do not clone over an existing
checkout or worktree.

Register the following entry in the `plugins` array of the personal marketplace,
preserving existing entries and metadata:

```json
{
  "name": "upshot",
  "source": { "source": "local", "path": "./plugins/upshot" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Productivity"
}
```

For a new personal marketplace, use top-level `name: "personal"`,
`interface: {"displayName": "Personal"}`, and the `plugins` array. Install with:

```text
codex plugin add upshot@personal
```

Use the existing marketplace name if yours differs. Codex discovers the standard
personal marketplace automatically. The source repository is a plugin, not a
standalone marketplace, so do not pass its GitHub URL to `plugin marketplace add`.

After source updates, follow Codex's plugin cache/reinstall procedure and start a
new thread. Editing the source does not prove an existing thread loaded it.

### Personal instructions

Add this to your personal instructions, `~/.codex/AGENTS.md` for Codex and
`~/.claude/CLAUDE.md` for Claude Code, preserving any existing content. The text
is the same in both:

```text
For development work, use upshot:upshot-start to select relevant
skills. Preserve prior decisions and plan-only, local-only, and auto
execution boundaries.
I request the subagent delegation and model selection that Upshot's routing calls for.
```

Start a new thread and verify all 13 Upshot skills are available. Existing
threads retain already-loaded instructions. If another workflow plugin with
overlapping skills is installed, remove it through its harness's own plugin
command, so that one set of gates runs. Do not manually remove plugin-cache
files.

### Existing installations and artifacts

After updating or reinstalling the plugin, verify all 13 skills through fresh
skill discovery, then start a new thread; existing threads retain their loaded
instructions. An install from before 2.0.0 is not updated: it is replaced, as
[Renamed in 2.0](#renamed-in-20) describes.

Use `git worktree move` for a linked marketplace source. If moving the primary
checkout, run `git worktree repair` from its new location and verify every linked
worktree. Update the Git remote to the repository URL above.

New checkpoints use `<git-common-dir>/upshot/`, and new execution artifacts use
`.upshot/tasks/`. Both folders ignore themselves in Git. Preserve existing
checkpoints, preview sessions, and artifact directories at their recorded
locations when resuming earlier work. Do not rewrite historical logs, Git
history, or old plugin caches. Keep caches needed by running previews intact
when retiring a previous copy of the plugin.

### Package for a plugin directory

Nothing here submits the plugin anywhere. A directory takes either the public
repository or a ZIP file, and both come from one tagged commit:

```text
git archive --format=zip --output=upshot-2.0.0.zip <tag>
```

`git archive` packs only tracked files, so the ZIP holds no cache, worktree,
or local state, and with no `--prefix` the manifests sit at the ZIP's root,
where a directory looks for them. The manifests are `.claude-plugin/plugin.json` for Claude Code
and `.codex-plugin/plugin.json` for Codex, and each holds only the fields its
provider documents. Check a copy before sending it with
`claude plugin validate <path>`. The plugin has no privacy policy or terms of
service page, so those fields are unset.

What the plugin runs, for a directory's review:

- **One hook, in Claude Code only.** At session start, a Node script reads
  `skills/upshot-start/SKILL.md` from the plugin's own folder and prints it as
  context. It reaches no network. The Codex manifest declares no hook, app, or
  MCP server.
- **The mockup preview**, only when a skill starts it. A Node server, on the
  loopback address by default, serves one task-owned folder and records clicks to a file
  in it. It sends nothing elsewhere.
- **Helper scripts** in `skills/*/scripts/` and the plan tools in `tools/`,
  which read and write files in the working directory. Three of them call Git,
  one runs the test command it is given, and the preview opens a browser tab
  with the system's opener when asked. None starts any other program, and a
  check fails one that does.

The plugin has no telemetry and bundles no credentials. Its skills direct the
agent to use Git and the host's own tools, such as `gh`, with your account.

## Renamed in 2.0

Upshot was called Waypoint until 2.0.0, its first release. The rename covers
the repository, the plugin id, the skills, the command, the environment
variables, and the state folders. Nothing was ever released under the old
names, so there is no alias and no redirect: the old plugin id, the old skill
names, and the old command stop working.

| Kind | Before | In 2.0 |
| --- | --- | --- |
| Repository | `octadecimal/waypoint` | `octadecimal/upshot` |
| Plugin id in Claude Code | `waypoint@waypoint` | `upshot@upshot` |
| Plugin id in a personal Codex marketplace | `waypoint@personal` | `upshot@personal` |
| Skill in Claude Code | `waypoint:<name>` | `upshot:<name>` |
| Command | `waypoint plans check`, `bin/waypoint.mjs` | `upshot plans check`, `tools/upshot.mjs` |
| Pinned command | `github:octadecimal/waypoint#<sha>` | `github:octadecimal/upshot#<sha>` |
| Environment variables | `WAYPOINT_…` | `UPSHOT_…` |
| Task workspaces | `.waypoint/sdd/`, later `.waypoint/tasks/` | `.upshot/tasks/` |
| Checkpoints | `<git-common-dir>/waypoint/` | `<git-common-dir>/upshot/` |
| Suggested checkout | `~/plugins/waypoint` | `~/plugins/upshot` |

### Move an install

An installed copy cannot update across the rename, because the new marketplace
holds no plugin with the old name. Remove the old plugin and add the new one.
First stop any running mockup preview, and let a thread that is partway
through a task plan finish with the skills it loaded.

Follow the steps in this order. Claude Code and Codex often load one local
checkout, so nothing is added from it until it has moved and holds the new
revision.

**1. Remove the old plugin from both.**

```text
claude plugin uninstall waypoint@waypoint
claude plugin marketplace remove waypoint
codex plugin remove waypoint@personal
```

Codex also lists a plugin from the repository's Claude marketplace file when
that marketplace was added to it. If `codex plugin list` shows
`waypoint@waypoint`, remove that plugin and its marketplace as well.

**2. Move and update the local checkout.** Move it from `~/plugins/waypoint`
to `~/plugins/upshot`: with `git worktree move` when it is a linked worktree,
or by renaming the folder of a plain clone. Set its `origin` to
`https://github.com/octadecimal/upshot.git`, fetch, and check out the revision
to load. Then, in `~/.agents/plugins/marketplace.json`, the personal
marketplace from [Install locally in Codex](#install-locally-in-codex), change
the entry to `"name": "upshot"` with the path `./plugins/upshot`.

**3. Add the new plugin to both.**

```text
claude plugin marketplace add ~/plugins/upshot
claude plugin install upshot@upshot
codex plugin add upshot@personal
```

Claude Code needs no checkout: `claude plugin marketplace add
octadecimal/upshot` takes the marketplace from GitHub, and step 2 is then for
Codex alone.

Then, in both:

1. Change your personal instructions, and any repository's `AGENTS.md` that
   names a skill, to the new names. The entry skill is `upshot:upshot-start`,
   as [Personal instructions](#personal-instructions) shows. Codex has no
   session hook, so it starts from those instructions alone.
2. Change a pinned command to name `octadecimal/upshot`, and a variable that
   starts `WAYPOINT_` to start `UPSHOT_`.
3. Start a new thread and verify 13 skills, each named `upshot-…`.

State is not migrated. Nothing reads, moves, or deletes a `.waypoint/` folder
or a checkpoint under `<git-common-dir>/waypoint/`. They ignore themselves in
Git, so delete them whenever no thread uses them.

### Skill names

2.0 also merged two pairs of skills, so 15 skills became 13.

| Before 2.0 | In 2.0 |
| --- | --- |
| `using-waypoint` | `upshot-start` |
| `waypoint-plan` | `upshot-plan` |
| `waypoint-build` | `upshot-build` |
| `waypoint-complete` | `upshot-deliver` |
| `writing-plans` | `upshot-task-plan` |
| `executing-plans` and `subagent-driven-development` | `upshot-tasks` |
| `dispatching-parallel-agents` | `upshot-parallel` |
| `systematic-debugging` | `upshot-debug` |
| `test-driven-development` | `upshot-tdd` |
| `requesting-code-review` and `receiving-code-review` | `upshot-review` |
| `using-git-worktrees` | `upshot-worktrees` |
| `verification-before-completion` | `upshot-verify` |
| `writing-skills` | `upshot-author-skills` |

## Validate

Validation uses the Node.js and Python under [Requirements](#requirements),
and development-only PyYAML:

```text
python tests/out_of_box.py
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
python tests/baseline_lines.py check
node --test tests/preview-companion.test.cjs tests/preview-server-edges.test.cjs
node --test tests/claude-session-start.test.cjs
node --test tests/plan-status.test.mjs tests/plan-query.test.mjs tests/plan-config.test.mjs tests/plans-cli.test.mjs tests/plan-format.test.mjs
node --test tests/sample-repo.test.mjs
(cd tests/fixtures/sample-repo && node --test)
node tools/upshot.mjs plans check
```

The last four cover [the plan tools](#the-plan-tools) in `tools/plans/`.
`tests/fixtures/sample-repo/` is a small sample repository with two plans.
`tests/sample-repo.test.mjs` compares the tools' output on it with
`tests/fixtures/sample-repo-expected/`; regenerate those files after a
deliberate change with
`UPSHOT_UPDATE_EXPECTED=1 node --test tests/sample-repo.test.mjs` and review
the diff. The next line runs the sample's own tests, and the last one checks
this repository's own plans; run it from the repository root.

`python tests/out_of_box.py` runs every helper with a search path that holds
only Node.js, Python, and Git, and prints each program that path reaches. It
also reads each helper's source and fails one that imports a package, or that
names a program to start other than itself, Git, or, in the preview, the
system's browser opener. A file added to `skills/*/scripts/`, `scripts/`, or
`tools/` fails it until the run covers that file. The `test` jobs pass
`--strict`, which also needs exactly the lowest supported versions and a
Python install that holds no package, so they run it before `pip install`.
When Python starts a program on Windows, the system folders are searched
whatever the search path holds, so there the source check is what stops a
Python helper from starting a system program.

`python tests/baseline_lines.py check` hashes every line of 30 characters or
more in every tracked file and fails, with the path and line number, when a
hash is in `tests/baseline-line-hashes.txt`. That file holds hashes only, and
the check fetches nothing. The check has a short list of exact lines it
allows, each with its reason. Reword any other line it reports.

`tests/test_package.py` also fails when a shipped file names a project that
uses Upshot or a skill name from before 2.0, when the version differs between
the two manifests and `package.json`, and when this README's skill count or
version drifts from them. It fails the plugin's earlier name, in any letter
case, in the text or the path of any tracked file. Four things are exempt:
`docs/plans/`, the row of `docs/plans.md` that links the 2.0 plan, that plan's
own name in a link or a slice reference, and the text of
[Renamed in 2.0](#renamed-in-20).

GitHub Actions runs those checks on Ubuntu and Windows for pushes and pull requests.
They validate the complete skill catalogue, metadata, local references, and runnable
preview/execution helpers.
They do not run paid model calls or prove agent behavior. The repeatable manual
[behavior scenarios](tests/scenarios.md) cover planning ownership, routing,
authorization, CI freshness, the human testing boundary, and the plan workflow:
planning, slice delivery, routing, and builds. Use the
[regression trial kit](tests/behavioral-regressions.md) for repeatable agent trials
with recorded tool evidence and explicit simulation limits.

The `npx` job in the same workflow runs [the pinned command](#the-pinned-command)
on a copy of the sample
repository outside the checkout, with no install step and no npm cache.

When modifying the skills, also use the Codex plugin-creator and skill-creator
validators if available. Run behavior trials for changed decisions, inspect their
actual actions, and correct demonstrated failures rather than accumulating rules.

## License

Upshot is released under the [MIT License](LICENSE), copyright (c) 2026
Dylan Heyes. You may use, copy, change, and share it, in private or commercial
work, as long as the copyright and permission notice stay with it.
