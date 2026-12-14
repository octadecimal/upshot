<p align="center">
  <img src="assets/icon.svg" width="112" height="112" alt="Waypoint icon">
</p>

<h1 align="center">Waypoint</h1>

<p align="center">
  <strong>From an idea to a tested pull request, in Codex and Claude Code.</strong>
</p>

<p align="center">
  <a href="https://github.com/octadecimal/waypoint/actions/workflows/validate.yml"><img src="https://github.com/octadecimal/waypoint/actions/workflows/validate.yml/badge.svg?branch=main" alt="Validate package"></a>
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#plans-slices-and-builds">Plans, slices, and builds</a> ·
  <a href="#install">Install</a> ·
  <a href="docs/adopting.md">Adopt 2.0</a> ·
  <a href="#validate">Validate</a> ·
  <a href="#license">License</a>
</p>

---

Waypoint is a plugin for Codex and Claude Code that takes development work from
an idea to a tested pull request. The planner role owns planning and visual
design; explicitly selected economical subagents implement and test the changes.
The coordinator opens the PR, fixes CI failures, and prepares a running
application for your hands-on testing.

It replaces each of the 14 Superpowers skills: brainstorming, planning,
execution, delegation, TDD, debugging, reviews, worktrees, verification, skill
authoring, and completion. A fifteenth skill, `waypoint-build`, is Waypoint's
own. See the [replacement map](references/superpowers-parity.md) for the
complete skill inventory and preserved helpers.

| | Version 2.0.0 |
| --- | --- |
| **Skills** | 15, the same in Codex and Claude Code |
| **New in 2.0** | [Plans, slices, and builds](#plans-slices-and-builds): a repo keeps its plans as checked Markdown, you pick slices, and Waypoint builds them through to merged pull requests |
| **Coming from 1.x** | Nothing changes until a repo adds a `waypoint.json`. See [Adopt 2.0 from 1.x](#adopt-20-from-1x) |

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
checks, and have Waypoint build them one slice at a time.

**A root `waypoint.json` turns this on.** In a repository without that file,
nothing in this section applies, and every skill behaves as it did in 1.x.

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
| 1. Plan | [`waypoint-plan`](skills/waypoint-plan/SKILL.md) | Asking for a plan gets one: the planner writes it on a planning branch and opens a pull request. Its new slices are `proposed`, which authorizes nothing |
| 2. Hand off | `waypoint-plan` | Once that pull request is green, you get one question: merge the plan only, merge and build every slice that is ready, or merge and build some. Each slice shows its merge policy beside it |
| 3. Record the pick | [`waypoint-build`](skills/waypoint-build/SKILL.md) | Picking a slice authorizes it. A docs-only status pull request marks the picked slices `in progress` before any of them starts |
| 4. Build each slice | `waypoint-build`, then [`waypoint-complete`](skills/waypoint-complete/SKILL.md) in each slice | Each slice runs on its own branch with one Git owner. It opens a draft pull request at its first commit, and its last push replaces the slice's text in the plan with a short summary and the rules later work relies on |
| 5. Merge | `waypoint-build` | The build coordinator checks each pull request itself, keeps the merge order, and merges. Then it reports what merged and what members will notice |

A build also starts without a new plan. Ask "What can we build next?" and
`waypoint-build` lists the slices that are ready, the ones that only wait for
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
waypoint plans check            # validate every plan and the index
waypoint plans status [--json]  # every slice with its state
waypoint plans ready [--all]    # the slices that can start now; --all adds the authorized ones that wait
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
with no dependencies, and they run on Node.js 22 or later.

### The pinned command

A repository and its CI call the tools with one `npx` command at a pinned
commit, before installing anything:

```text
npx --yes github:octadecimal/waypoint#<full 40-character commit SHA> plans check
```

Two version requirements apply, and they differ:

- **The pinned command needs npm 11 or later**, which Node 24 bundles. On Node
  22's bundled npm 10 it fails with `GitFetcher requires an Arborist constructor
  to pack a tarball`.
- **The tools themselves run on Node.js 22 or later.** Only the `npx` launcher
  needs npm 11.

The [adoption guide](docs/adopting.md#4-the-pinned-command-and-ci) says where to
keep the pin, how to call it in CI, and how to move it.

### `waypoint.json`

The file sits in the repository root. Its presence turns on the plan workflow,
and an empty `{}` is enough. The plan tools do not read it. Paths are fixed,
not configured: `docs/plans/`, `docs/plans.md`, and
`docs/plans/mockups/<plan>/<slice-id>.html`.

### Slice fields

A slice's built-in fields are `Status`, `Merge`, `Depends on`, and `Gates`. A
repository whose slices need a field of their own declares it in
`docs/plans.md`, in a "Slice fields" section: one list item per field, with an
optional pattern in a code span.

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

**Branch names are not configured either.** Waypoint names a branch for what
it is for: `plan-<subject>`, `<plan>-<id>`, and `build-<plan>`. A prefix such
as your initials is a personal setting that other contributors do not share,
so no file in the repository holds one and Waypoint adds none. It passes these
exact names to the host. A host such as T3 Code puts your prefix only on the
branches it names itself, so these branches do not get it. See
[branch names](references/plan-format.md#branch-names).

### Adopt 2.0 from 1.x

- **To stay as you are, do nothing.** A repository with no `waypoint.json` needs
  no change, and every 1.x skill behaves there as it did.
- **To adopt the plan workflow,** a repository adds four things: a
  `waypoint.json`, the index `docs/plans.md` with a first plan, its own commands
  in `AGENTS.md`, and one CI step that runs `plans check` at a pinned commit.
  There is no migration command. The [adoption guide](docs/adopting.md) walks
  through each.
- **Changed for everyone:** `waypoint-plan` asks design questions as
  multi-choice prompts by default, and names its thread `Plan: <subject>` when
  the harness allows.

After updating the plugin, start a new thread. An existing thread keeps the
skills it already loaded.

## Use natural prompts

No special phrase or skill name is required. The skills allow automatic selection
for matching development tasks. Add the [personal instructions below](#replace-superpowers)
to make Waypoint your default across repositories, then start a new thread.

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
| Brainstorm, plan, or design a UI | [Waypoint Plan](skills/waypoint-plan/SKILL.md): `$waypoint-plan`; `waypoint:waypoint-plan` |
| Build planned slices, or see which are ready | [Waypoint Build](skills/waypoint-build/SKILL.md): `$waypoint-build`; `waypoint:waypoint-build` |
| Diagnose a failure before editing | [Systematic Debugging](skills/systematic-debugging/SKILL.md): `$systematic-debugging`; `waypoint:systematic-debugging` |
| Finish a branch, repair CI, or perform an approved merge | [Waypoint Complete](skills/waypoint-complete/SKILL.md): `$waypoint-complete`; `waypoint:waypoint-complete` |
| Select the relevant development workflow | [Using Waypoint](skills/using-waypoint/SKILL.md): `$using-waypoint`; `waypoint:using-waypoint` |

In Claude Code, invoke the namespaced name through the `Skill` tool, or describe
the need in a natural prompt.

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

![Waypoint navigation-comparison example](assets/screenshots/ui-preview.png)

*A capture of the bundled standalone UI comparison example, demonstrating a
design-review artifact. This is not the Codex application interface.*

```text
Use $waypoint-plan to compare two settings-page layouts. Show previews before we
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

Waypoint automatically uses an available
[Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) for
evidence-based frontend debugging and applicable browser health checks. It is an
external MCP configured separately in Codex, not a server bundled or registered by
this plugin. After adding or changing the MCP configuration, start a new Codex
thread if the tools are not present in the current thread's live schema.

Browser checks use an isolated task-owned browser and local or fake application
data. They do not attach to normal browser profiles or consume provider quota, and
a headless check does not replace opening a visible preview when the workflow calls
for one.

## Install

| Harness | Start at |
| --- | --- |
| Claude Code | [Install in Claude Code](#install-in-claude-code) |
| Codex | [Install locally in Codex](#install-locally-in-codex), then [Replace Superpowers](#replace-superpowers) |

Both run the same 15 skills, gates, and delivery rules, with the model mapping
in [Model routing](#model-routing).

### Install in Claude Code

The plugin id is `waypoint@waypoint` (marketplace `waypoint`, defined in
`.claude-plugin/marketplace.json`). Add the marketplace from a local clone or from
GitHub, then install:

```text
claude plugin marketplace add <path-or-octadecimal/waypoint>
claude plugin install waypoint@waypoint
```

Start a fresh session and verify all 15 `waypoint:` skills appear. Then uninstall
the original through Claude Code:

```text
claude plugin uninstall superpowers@claude-plugins-official
```

Use the actual installed marketplace identifier if different. Do not manually
remove plugin-cache files. Then add the
[personal instruction text](#replace-superpowers) to `~/.claude/CLAUDE.md`,
preserving any existing content.

The Claude plugin declares a SessionStart hook (a Node script in `scripts/`) that
loads `using-waypoint` at session start; Codex declares no hook. Node.js 22+ is
needed for this hook as well as the preview companion.

Start a new session; existing sessions retain already-loaded instructions. Validate
a local copy with `claude plugin validate <path>`.

### Install locally in Codex

This public repository can be cloned without authentication.
The plugin uses Codex's existing tools and account;
its Codex manifest declares no MCP server, session hooks, or paid API integration. Node.js 22+ is
needed only for the live preview companion and JavaScript helper tools. Python
3.12+ supports validation and the portable execution/debugging helpers. Graphviz
is optional and needed only to render skill-authoring diagrams.
Subagent model selection requires a Codex session that exposes it. PR delivery
requires authenticated Git/GitHub access; examples use `gh`.

The standard personal-marketplace layout is:

```text
~/plugins/waypoint/                 # this repository or its worktree
~/.agents/plugins/marketplace.json        # personal catalog, outside this repo
```

Clone the repository into that plugin directory if it is not already present:

```text
git clone https://github.com/octadecimal/waypoint.git ~/plugins/waypoint
```

A fresh clone uses the default `main` branch. Do not clone over an existing
checkout or worktree.

Register the following entry in the `plugins` array of the personal marketplace,
preserving existing entries and metadata:

```json
{
  "name": "waypoint",
  "source": { "source": "local", "path": "./plugins/waypoint" },
  "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
  "category": "Productivity"
}
```

For a new personal marketplace, use top-level `name: "personal"`,
`interface: {"displayName": "Personal"}`, and the `plugins` array. Install with:

```text
codex plugin add waypoint@personal
```

Use the existing marketplace name if yours differs. Codex discovers the standard
personal marketplace automatically. The source repository is a plugin, not a
standalone marketplace, so do not pass its GitHub URL to `plugin marketplace add`.

After source updates, follow Codex's plugin cache/reinstall procedure and start a
new thread. Editing the source does not prove an existing thread loaded it.

### Replace Superpowers

Install and validate this plugin first, then uninstall the original. In Codex:

```text
codex plugin remove superpowers@claude-plugins-official
```

For Claude Code, the command is in [Install in Claude Code](#install-in-claude-code).
Use the actual installed marketplace identifier if different. Do not manually
remove plugin-cache files. Preserve unrelated plugins and personal instructions.
Route legacy names through the [replacement map](references/superpowers-parity.md):
`brainstorming` becomes `waypoint-plan`, `finishing-a-development-branch` becomes
`waypoint-complete`, and `using-superpowers` becomes `using-waypoint`; all other
skill names retain their names under the `waypoint` namespace.

Add this to your personal instructions, `~/.codex/AGENTS.md` for Codex and
`~/.claude/CLAUDE.md` for Claude Code, preserving any existing content. The text
is the same in both:

```text
For development work, use waypoint:using-waypoint to select relevant
skills. Waypoint fully replaces Superpowers; route legacy skill references
through its replacement map. Preserve prior decisions and plan-only, local-only,
and auto execution boundaries. Do not reinstall Superpowers or duplicate its gates.
I request the subagent delegation and model selection that Waypoint's routing calls for.
```

Start a new thread and verify all 15 Waypoint skills are available and the original
plugin's skills are absent. Existing threads retain already-loaded instructions.
The original MIT notice is retained in [licenses/superpowers-MIT.txt](licenses/superpowers-MIT.txt);
see the replacement map for source version and derivation scope.

### Existing installations and artifacts

When changing plugin names, install and validate the replacement before retiring
the previous installation. Verify all 15 skills through fresh Codex skill discovery,
then start a new thread; existing threads retain their loaded instructions.

Use `git worktree move` for a linked marketplace source. If moving the primary
checkout, run `git worktree repair` from its new location and verify every linked
worktree. Update the Git remote to the repository URL above.

New checkpoints use `<git-common-dir>/waypoint/`, and new execution artifacts use
`.waypoint/sdd/`. Preserve existing checkpoints, preview sessions, and artifact
directories at their recorded locations when resuming earlier work. Do not rewrite
historical logs, Git history, or old plugin caches. Keep caches needed by running
previews intact when retiring the previous plugin.

## Validate

Validation uses Python 3.12+, development-only PyYAML, and Node.js 22+:

```text
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
node --test tests/preview-companion.test.cjs
node --test tests/claude-session-start.test.cjs
node --test tests/plan-status.test.mjs tests/plan-query.test.mjs tests/plan-config.test.mjs tests/plans-cli.test.mjs tests/plan-format.test.mjs
node --test tests/sample-repo.test.mjs
(cd tests/fixtures/sample-repo && node --test)
node bin/waypoint.mjs plans check
```

The last four cover [the plan tools](#the-plan-tools) in `tools/plans/`.
`tests/fixtures/sample-repo/` is a small sample repository with two plans.
`tests/sample-repo.test.mjs` compares the tools' output on it with
`tests/fixtures/sample-repo-expected/`; regenerate those files after a
deliberate change with
`WAYPOINT_UPDATE_EXPECTED=1 node --test tests/sample-repo.test.mjs` and review
the diff. The next line runs the sample's own tests, and the last one checks
this repository's own plans; run it from the repository root.

`tests/test_package.py` also fails when a shipped file names a project that
uses Waypoint, when the version differs between the two manifests and
`package.json`, and when this README's skill count or version drifts from them.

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
on Node 24 (npm 11 or later, which that command needs) on a copy of the sample
repository outside the checkout, with no install step and no npm cache.

When modifying the skills, also use the Codex plugin-creator and skill-creator
validators if available. Run behavior trials for changed decisions, inspect their
actual actions, and correct demonstrated failures rather than accumulating rules.

## License

Waypoint is released under the [MIT License](LICENSE), copyright (c) 2026
Dylan Heyes. You may use, copy, change, and share it, in private or commercial
work, as long as the copyright and permission notice stay with it.

Waypoint replaces the Superpowers plugin and derives from it. That plugin's own
MIT notice is kept in
[licenses/superpowers-MIT.txt](licenses/superpowers-MIT.txt).
