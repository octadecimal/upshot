<p align="center">
  <img src="assets/icon.svg" width="112" height="112" alt="Upshot icon">
</p>

<h1 align="center">Upshot</h1>

<p align="center">
  <strong>From an idea to a tested pull request, in Claude Code and Codex.</strong>
</p>

<p align="center">
  <a href="https://github.com/octadecimal/upshot/actions/workflows/validate.yml"><img src="https://github.com/octadecimal/upshot/actions/workflows/validate.yml/badge.svg?branch=main" alt="Validate package"></a>
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#plans-slices-and-builds">Plans, slices, and builds</a> ·
  <a href="#the-skills">The skills</a> ·
  <a href="#install">Install</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="#license">License</a>
</p>

---

Upshot is a plugin for Claude Code and Codex. You describe the work in plain
words. Upshot plans it with you, builds it with tests, opens the pull request,
repairs CI, and hands you a running app with a short checklist of what to try.
Nothing merges without your approval.

**Why use it**

- **You get a pull request you can test, not a diff to finish.** The work
  arrives with passing checks, a running preview, and two to four things to try.
- **It asks only the questions that matter.** Design choices come as
  multi-choice prompts with a recommendation. Everything else gets a sensible
  default.
- **It stops where you said to stop.** “Plan only”, “keep it local”, and
  “no PR” are limits it keeps. Merging and deploying are always your call.
- **Each job goes to a suitable model.** A planner model plans and designs.
  Routine tests and changes go to smaller, cheaper models.
- **Large work stays reviewable.** A repository can keep its plans as checked
  Markdown, and Upshot builds each slice as its own pull request.
- **A model from the other provider can challenge the plan.** When your session
  can reach both Claude and Codex, Upshot offers an adversarial review: the
  other provider's model reads the plan, or a slice as it is built, and reports
  where it is ambiguous, wrong on some input, or over a line the project set.
  It is opt-in and never holds a build.

Version 3.0.0 has 16 skills shared by Claude Code, Codex, and Antigravity CLI.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/how-it-works-dark.svg">
    <img src="assets/how-it-works-light.svg" width="770" alt="Six steps: plan, preview, build and test, pull request and CI, you test, merge. Plan, preview, you test, and merge wait for you.">
  </picture>
</p>

1. **Plan.** The planner reads the code, asks about the choices that matter,
   and sizes the plan to the change.
2. **Preview.** For UI work it draws mockups and shows them inline or in your
   browser. Choosing one picks a design and nothing more.
3. **Build and test.** A worker writes the failing test and then the change.
   The coordinator reviews and integrates it.
4. **Pull request and CI.** Asking for the work includes the commits, the push,
   and the pull request. Ordinary CI failures are fixed until the current head
   is green.
5. **You test.** While CI runs, Upshot starts the app from the feature branch
   and writes a short checklist with the results to expect.
6. **Merge.** It merges after your hands-on test and your explicit approval of
   that revision. The [exceptions](references/ci-completion.md#merge-exceptions)
   are approvals you gave ahead of time, such as a slice marked `on green`.

Work with nothing to run, such as docs, gets a walkthrough of the files in
place of a URL. A real blocker is reported as one. [The workflow in
depth](docs/workflow.md) covers checkpoints, resuming, and the rules for
continuing without being asked twice.

## Preview UI designs

![Upshot navigation-comparison example](assets/screenshots/ui-preview.png)

*The bundled example of a design comparison. It is a review page, not the
Claude Code or Codex interface.*

```text
Compare two settings-page layouts. Show previews before we decide; do not implement yet.
```

Mockups show inline where your client supports it. Otherwise they open in
your browser from a small local server that runs on Node.js alone: you click
the one you prefer, ask for a revision, and the same tab reloads. A click is a
design preference, never permission to build or merge. See
[previews](docs/workflow.md#preview-ui-designs) for the details.

## Plans, slices, and builds

For work larger than one pull request, a repository can keep its plans as
Markdown files that a tool checks, and have Upshot build each slice as its own
pull request. This turns on when the repository has `docs/plans.md`, the
planning index, and on nothing else. There is no settings file.

| Word | Meaning |
| --- | --- |
| **Plan** | One Markdown file in `docs/plans/` about one scope of work |
| **Slice** | One section of a plan that one pull request delivers, such as `search/2` |
| **Build** | One run that takes the slices you picked to merged pull requests |

| Step | What happens |
| --- | --- |
| 1. Plan | Ask for a plan and you get one, as a pull request. Its slices are `proposed`, which authorizes nothing |
| 2. Hand off | One question: merge the plan only, or merge it and build the slices you pick |
| 3. Build | Each picked slice runs on its own branch and opens its own pull request |
| 4. Merge | A slice marked `after testing` waits for your test and approval. One marked `on green` merges when its checks pass, because you approved that ahead of time |

Ask “What can we build next?” at any time to see which slices are ready. Green
CI alone never merges a slice you have not approved.

**An optional second opinion.** When your session can reach the other
provider, planning asks once whether you want a
[cross-provider review](references/cross-provider-review.md), and a build asks
once per run when its pick holds a slice members will see. It is opt-in and
never holds a build. A reviewer may report only an ambiguity, a case the work
handles wrongly, or a breach of a boundary the project set, each with its
source, and Upshot checks every finding before acting on it.

To start, ask Upshot to plan something large and say yes when it offers a
planning index, or follow the [adoption guide](docs/adopting.md). The
[plan format](references/plan-format.md) has every state and field.

## The skills

No special phrase is needed. Say what you want, and the matching skill is
chosen:

- “The session panel feels busy. Can we simplify it?”
- “Fix the loading indicator that never finishes.”
- “Finish this branch and get it ready for me to test.”
- “Plan search for the docs site.”

| Skill | Use it to |
| --- | --- |
| [`upshot-init`](skills/upshot-init/SKILL.md) | Adopt plans or repair a project integration |
| [`upshot-update`](skills/upshot-update/SKILL.md) | Refresh installed Upshot and update an existing project pin |
| [`upshot-start`](skills/upshot-start/SKILL.md) | Select the skills a development task needs. Sessions start here |
| [`upshot-brainstorm`](skills/upshot-brainstorm/SKILL.md) | Explore options, compare UI studies, and carry decisions forward |
| [`upshot-plan`](skills/upshot-plan/SKILL.md) | Turn decisions into a formal plan. In a repository with plans, write the plan and open its pull request |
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

To invoke a skill directly, see [skill invocation examples](docs/workflow.md#use-natural-prompts).

## Stay in control

| Say | What happens |
| --- | --- |
| Nothing special | Upshot discusses the choices that matter and shows a plan. It builds once you have asked for the work or approved it, and never asks for the same approval twice |
| “Go ahead” or “auto” | It states the plan and carries on to a green pull request |
| “Brainstorm only” | Explore in the conversation and capture local decisions within your limits |
| “Plan only” | Nothing is built. In a repository with plans, the plan's pull request still opens |
| “Keep it local”, “no push”, “no PR” | Nothing is published |
| “Do not run it” | No local app is started |

Choosing a mockup never authorizes building. Merging and deploying are separate
decisions, and they are always yours. [The workflow in
depth](docs/workflow.md#control-how-far-it-goes) has the full rules.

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
Node.js version covers everything,
[the pinned command](docs/adopting.md#3-the-pinned-command-and-ci) included.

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
[Validate](docs/contributing.md#validate).

## Install

### Claude Code

```text
claude plugin marketplace add octadecimal/upshot
claude plugin install upshot@upshot
```

### Codex

1. Clone the repository:

   ```text
   git clone https://github.com/octadecimal/upshot.git ~/plugins/upshot
   ```

2. Register it in your personal marketplace,
   `~/.agents/plugins/marketplace.json`. The
   [install guide](docs/install.md#install-locally-in-codex) has the entry to
   add, and it also covers updating, existing installs, and local checkouts.
3. Add the plugin, with your marketplace's name if it is not `personal`:

   ```text
   codex plugin add upshot@personal
   ```

### Make it your default

Add this to `~/.claude/CLAUDE.md` for Claude Code or `~/.codex/AGENTS.md` for
Codex, keeping what is already there:

```text
For development work, use upshot:upshot-start to select relevant
skills. Preserve prior decisions and plan-only, local-only, and auto
execution boundaries.
I request the subagent delegation and model selection that Upshot's routing calls for.
```

### Try it

Start a new session in any repository and check that the Upshot skills are
listed. Then ask for something small and real:

```text
Fix the typo in the page footer, and get it ready for me to test.
```

You should get a short plan, a pull request with passing checks, and a
checklist of what to try.

## What it runs on your machine

- **One hook, in Claude Code only.** At session start a Node script prints the
  start skill as context. It reaches no network.
- **The mockup preview**, only when a skill starts it: a Node server, on the
  loopback address by default, that serves one folder.
- **Helper scripts** that read and write files in the working directory. Three
  call Git, and one runs the test command it is given.

Upshot has no telemetry and bundles no credentials, as its [privacy
policy](PRIVACY.md) sets out. It uses Git and your harness's own tools with your
account. The [install guide](docs/install.md#package-for-a-plugin-directory) has the full account.

## Documentation

| Read | For |
| --- | --- |
| [The workflow in depth](docs/workflow.md) | Authority and limits, checkpoints and resuming, model routing, previews, and the optional Chrome DevTools MCP |
| [Cross-provider review](references/cross-provider-review.md) | What the other provider's model is asked, what it may report, and how findings are weighed |
| [Adopting plans](docs/adopting.md) | The planning index, the plan tools, the pinned command for CI, slice fields, and branch names |
| [The plan format](references/plan-format.md) | Every state and field of a plan and a slice, with a template |
| [Install guide](docs/install.md) | Setup, updates, existing installations, and packaging for each harness |
| [Contributing](docs/contributing.md) | The checks to run before a pull request, and how behavior is tested |
| [Renamed in 2.0](docs/renamed-in-2.0.md) | If you installed this plugin before 2.0: the new names, and how to move an install |

## License

Upshot's own code in this distribution uses the [PolyForm Noncommercial License 1.0.0](LICENSE).
Copies received under MIT, including tagged release v2.0.0, retain their rights. See [NOTICE](NOTICE), [LICENSE-MIT](LICENSE-MIT), and the [terms](TERMS.md).
Commercial licensing can be arranged through the [public issue tracker](https://github.com/octadecimal/upshot/issues).
