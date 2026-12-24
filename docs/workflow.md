# The workflow in depth

The [README](../README.md) is the overview. This page has the full text of
what it shortens: each step of the workflow, how to start it, how far it goes
without asking, which model does which job, and how previews work.

## How it works

1. **Explore when needed.** Brainstorm helps compare options before formal
   planning. The planner can create and revise UI studies, preserve approved
   revisions, and capture the next decision for a later session.
2. **Plan when requested.** Plan takes an agreed spec or the decisions from
   Brainstorm and scales the plan to the change. An explicit Plan request to
   explore first uses the same Brainstorm guidance in the current conversation.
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

Long-running work keeps a local [delivery checkpoint](../references/delivery-checkpoint.md)
with authorization, CI evidence, stack URL, process and data ownership, and
served revision. Resuming checks those facts against live state. Progress updates
focus on meaningful changes; required host heartbeats stay brief.

To carry selected task facts and files to another checkout or machine, use
an explicit [portable handoff](portable-handoffs.md).

## Use natural prompts

No special phrase or skill name is required. The skills allow automatic selection
for matching development tasks. Add the [personal instructions](../README.md#make-it-your-default)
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
| Explore choices, compare layouts, or refine a design | [Upshot Brainstorm](../skills/upshot-brainstorm/SKILL.md) · `$upshot-brainstorm` or `upshot:upshot-brainstorm` |
| Write a formal plan from a goal, agreed spec, or design brief | [Upshot Plan](../skills/upshot-plan/SKILL.md) · `$upshot-plan` or `upshot:upshot-plan` |
| Build planned slices, or see which are ready | [Upshot Build](../skills/upshot-build/SKILL.md): `$upshot-build`; `upshot:upshot-build` |
| Diagnose a failure before editing | [Upshot Debug](../skills/upshot-debug/SKILL.md): `$upshot-debug`; `upshot:upshot-debug` |
| Finish a branch, repair CI, or perform an approved merge | [Upshot Deliver](../skills/upshot-deliver/SKILL.md): `$upshot-deliver`; `upshot:upshot-deliver` |
| Select the relevant development workflow | [Upshot Start](../skills/upshot-start/SKILL.md): `$upshot-start`; `upshot:upshot-start` |

In Claude Code, invoke the namespaced name through the `Skill` tool, or describe
the need in a natural prompt.

In Claude Code a skill is called `upshot:<name>`, such as
`upshot:upshot-plan`, and in Codex `$<name>`, such as `$upshot-plan`. Every
name starts with `upshot-` because Codex mentions a skill by its bare name.

The README lists [the skills](../README.md#the-skills).

## Control how far it goes

Collaborative mode is the default: discuss material choices and present a concrete
plan. If implementation was already requested or approved, continue without asking
for the same approval again. In auto mode, state the plan and proceed within the
authorized scope.

“Brainstorm only” stops at exploration or the requested brief. “Do not
implement” keeps an explicit planning request within its planning boundary.
“Keep it local,”
“no push,” and “no PR” prevent publication. Local-only work can still run a local
test stack; “do not run it” prevents startup. Choosing a mockup alone does not
authorize implementation. Merge and deployment remain separate decisions.

In a repository with plans, asking for a plan also writes it on a planning
branch and opens its pull request. Merging a plan pull request defaults to your
review and explicit approval (Upshot never proactively offers auto-merge on a
plan pull request); explicit `auto-merge on green` is honored only under
[plan pull request merge and watch](../references/ci-completion.md#plan-pull-request-merge-and-watch),
including its safety valve on unresolved adversary triage escalations. Once the
plan pull request's merge is verified on the default branch, Upshot
automatically hands off to a new `Build:` coordinator thread, with no status
pull request, unless “plan only”
or “merge only” applies (which suppress any post-merge build), while closing
the pull request without merging launches nothing. The other limits above still
stop before any push.

When a design needs your review, the agent says so explicitly. Your "ok" resolves
that checkpoint: if implementation is already authorized, work continues in the
same turn rather than stopping at an acknowledgement of what comes next.

The [continuation rule](../references/continuation.md) checks for authorized remaining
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

See [delivery authority and CI completion](../references/ci-completion.md) for the
full authorization and evidence rules. Repository instructions, available tools,
credentials, and explicit task limits still apply.

## Model routing

The planner owns architecture, planning, UI design, mockup authoring, and
interpretation of visual feedback. If the coordinator is not the planner, it
delegates those tasks to an available planner/designer. If no planner is
available, it explains and asks rather than substituting another model.

| Role | Codex | Claude Code | Antigravity |
| --- | --- | --- | --- |
| Planner/designer | Astra | Opus at `high` | Neon |
| Deep planner | Astra | Fable at `medium` if available, else Opus (record which ran) | Neon |
| Narrow worker | Luna | Haiku | Hydrogen |
| Routine worker | Terra or Sol | Sonnet | Hydrogen or Neon |
| Difficult worker | Sol or Astra | Opus | Neon |

The deep planner answers one question at a time, and only when a decision is
costly to reverse and hard to check, when ordinary planning left it unresolved,
or when you ask. It may also review a shared policy or architecture change once,
when many later tasks will follow it. See [deep planning](../references/model-routing.md#deep-planning).

Fable is never a worker tier or the ordinary planner, and Hydrogen is never a
planner tier. Routing
details live in the provider files:
[Codex](../references/providers/codex.md),
[Claude Code](../references/providers/claude-code.md), and
[Antigravity](../references/providers/antigravity.md).

Routine implementation, tests, and bounded investigations use an explicitly
selected capable worker. The narrow tier is a starting candidate for narrow tasks;
the routine tier for broader implementation; harder diagnosis and review may use
stronger models. The same worker owns coupled tests and implementation. The
coordinator owns integration, publication, and the CI loop. In a build, each
slice's owner is the coordinator for its own branch.

Selection follows the live model allowlist and task difficulty; these are routing
candidates, not a fixed price ranking or a promise of measured savings. A skill
cannot change the main conversation's model or guarantee access to another model.
See [model routing](../references/model-routing.md) for the detailed policy.

## Rust build output in worktrees

Use the project's documented Cargo setup and choose output paths before
starting a preview. These options are opt-in and can be used for a single run
with flags or command-scoped environment variables. Cargo normally puts final
artifacts and intermediates under the workspace's `target/` directory.
[Cargo build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html)

- **Reusable in-tree preview.** When the project supports it, use one
  preview target per worktree. Run `cargo build --target-dir target/preview`
  from the workspace root. From a member directory, pass the absolute path
  to that same workspace-root `target/preview` directory. Stop the previous
  preview and verify it exited before rebuilding in that path. For simultaneous
  runs, give each its own recorded target and executable path, and retire each
  when released. A pre-existing directory keeps its existing owner when a new
  run reuses it.
- **External targets.** `CARGO_TARGET_DIR` or `--target-dir` can move
  final artifacts outside the checkout. A shared target can serialize builds
  on Cargo's lock and let a later build overwrite the executable another
  run expects. Use a bounded set of project-owned target directories with
  one active run per slot and a separate retention policy. Upshot leaves
  external outputs and processes alone. Keep preview executables in-tree
  with a separate preview target or the project's supported staging step.
  If the project requires an external service, verify an independent
  lifecycle owner and an instance-specific stop procedure before launch.
  Report a blocker if either is missing.
- **Split intermediates.** Cargo 1.91 stabilized `build.build-dir`, also
  available as `CARGO_BUILD_BUILD_DIR`. It moves intermediates while final
  executables stay under the target directory. In the Windows Cargo 1.97.1
  probe, this moved `deps`, `incremental`, and `build`. The internal layout
  can change across versions. Give concurrent runs distinct build directories
  too when the project sets a separate build path. Stop a running preview to
  release its Windows executable lock even when intermediates live elsewhere.
  [Cargo configuration](https://doc.rust-lang.org/cargo/reference/config.html#buildbuild-dir)
  · [Cargo 1.91 changelog](https://doc.rust-lang.org/cargo/CHANGELOG.html#cargo-191-2025-10-30)
- **Existing compiler cache.** If the project already uses `sccache`, it can
  reuse compiler results across worktrees with isolated outputs. The preview
  owner still needs to stop the instance, and final artifacts still need their
  own retention policy.
  [Cargo build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html)

## Preview UI designs

![Upshot navigation-comparison example](../assets/screenshots/ui-preview.png)

*A capture of the bundled standalone UI comparison example, demonstrating a
design-review artifact. This is not the Codex application interface.*

```text
Use $upshot-brainstorm to compare two settings-page layouts. Show previews before we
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

For a simple comparison, the standalone [example](../assets/ui-preview.html) uses
native radio inputs to compare sidebar and top navigation without JavaScript.
See the [preview workflow](../references/ui-previews.md) for choosing a surface,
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
