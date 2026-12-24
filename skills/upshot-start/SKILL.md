---
name: upshot-start
description: Use at the start of development work to select the relevant Upshot skills, establish the user's execution mode, and preserve authorization through planning, delegated work, verification, and completion.
---

# Upshot Start

If dispatched as a worker, execute your bounded assignment; do not restart the
coordinator workflow. For the coordinator, identify requested or relevant skills
before taking task actions, read them, and briefly announce their purpose. Reuse
skills already read in this conversation. Do not load unrelated skills merely
because a keyword appears.

A slice owner that a build launched at a worker tier runs the coordinator's
steps for its slice and is that slice's worker: it plans, edits and tests it
itself. It dispatches only its slice's independent review or a planner for a
material replan, and reads a routing page only when it is about to do one of
those. Where this or another skill links CI completion as a whole, it reads
only the sections its prompt names, and another section when its work reaches
that case. A prompt that names none means reading that file in full.

Any other session, before an edit, reads
[model routing](../../references/model-routing.md) and applies its required
worker routing. This skill explicitly authorizes bounded delegation and model
selection; the user does not need to mention agents. A dispatched edit-only
worker performs its assignment itself and does not delegate again.

User intent and higher-priority instructions govern. Carry existing decisions
forward and read [delivery authority and CI completion](../../references/ci-completion.md).
Once implementation is requested or approved, the standing target is a green PR;
preserve explicit plan-only, local-only, no-push, or no-PR limits. Design approval
alone and skill discovery are not implementation authority. Merge, deployment,
billing, and unrelated repositories remain outside that authority. Read the
tool guide for the current harness: [codex-tools.md](references/codex-tools.md) or
[claude-code-tools.md](references/claude-code-tools.md), when delegating or
resuming a workflow. Invoke skills as the provider file states.

## Choose the entry point

For a dashboard, project view, registration, or refresh request, follow
the [dashboard guide](../../docs/work-dashboard.md). Open the live app for a
dashboard request. Use `dashboard snapshot` for chat or when a browser is unavailable.

Resolve current intent, including on resume, before starting a workflow. Honor
explicit skill calls. Plan calls that ask to explore use Brainstorm's guidance
in place, and a combined request advances to formal planning once. Answer
focused feasibility questions directly.

| Task | Skill |
| --- | --- |
| Explore before planning, compare layouts, refine a design, or resume design discussion | [upshot-brainstorm](../upshot-brainstorm/SKILL.md) |
| Write or revise a plan, including a plan for an agreed spec | [upshot-plan](../upshot-plan/SKILL.md) |
| Turn an accepted design into executable tasks | [upshot-task-plan](../upshot-task-plan/SKILL.md) |
| Carry out or resume a written task plan, in order or with fresh workers and a review of each task | [upshot-tasks](../upshot-tasks/SKILL.md) |
| Several independent investigations or work packages | [upshot-parallel](../upshot-parallel/SKILL.md) |
| Unknown failure, regression, flaky test, or performance issue | [upshot-debug](../upshot-debug/SKILL.md) |
| Implement a behavior change or bug fix | [upshot-tdd](../upshot-tdd/SKILL.md) |
| Isolate feature work or inspect an existing worktree | [upshot-worktrees](../upshot-worktrees/SKILL.md) |
| Obtain an independent review of finished work, or check review findings and comments before changing code | [upshot-review](../upshot-review/SKILL.md) |
| Make a completion, test, build, or fix claim | [upshot-verify](../upshot-verify/SKILL.md) |
| Finish a branch, deliver a green PR, repair CI, or approved post-test merge | [upshot-deliver](../upshot-deliver/SKILL.md) |
| Adopt plans or repair project integration | [upshot-init](../upshot-init/SKILL.md) |
| Refresh installed Upshot or check or update a repository's pinned command | [upshot-update](../upshot-update/SKILL.md) |
| Create, edit, or validate agent skills | [upshot-author-skills](../upshot-author-skills/SKILL.md) |

**With plans.** A repository that has `docs/plans.md`, the planning index,
keeps its plans as checked files in `docs/plans/` and builds them as slices. Check for the file once, before choosing an entry point. When it
exists and the task is about planning, a plan, or a slice, choose from these
rows first, and use the table above for everything else. The index alone is
the condition: the first two rows apply even when no plan or slice covers the
subject yet. Without `docs/plans.md`, skip this paragraph, its rows, and the
paragraph after them, and use the table above as written, even when the
repository keeps Markdown plans somewhere else that look like this format.

| Task | Entry point |
| --- | --- |
| Explore options or resume a design discussion | [upshot-brainstorm](../upshot-brainstorm/SKILL.md). An index adds no planning step to exploration |
| Plan new work, or add to or change a plan | [upshot-plan](../upshot-plan/SKILL.md), which ends in a reviewed plan pull request watched for merge and automatic post-merge build handoff (unless `plan only` or `merge only`), never in built code |
| Build one or more planned slices, ask which slices are ready to build, or take a merged-plan handoff or build pick from a planning thread | [upshot-build](../upshot-build/SKILL.md), as the build coordinator in its own top-level thread. A thread that brainstormed, planned or did other work first hands the build off, even when told to work autonomously, unless the user asked for the build in that thread |
| Deliver a slice this session owns, or the group a build assigned to this session | [upshot-deliver](../upshot-deliver/SKILL.md), under [slice delivery in a repository with plans](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans). When the slice needs more than one task, write them with [upshot-task-plan](../upshot-task-plan/SKILL.md) and run them with [upshot-tasks](../upshot-tasks/SKILL.md), which also says how to continue a slice another session began. Before the first wait or handoff, record each assigned slice and its merge policy in the [delivery checkpoint](../../references/delivery-checkpoint.md) |
| Read, write, or check a plan, a slice reference, a state, a field, or the planning index | [The plan format](../../references/plan-format.md) |

A request to build slices goes to the build coordinator even for one slice,
because the coordinator records the pick before anything is built. A plan
file in `docs/plans/` is never handed whole to upshot-task-plan or to an
executor: only its assigned owner turns a slice into tasks.

Process skills set the approach; domain skills then supply implementation detail.
Do not make a bug investigation repeat brainstorming unless it exposes a material
design decision. Do not make a completed design repeat the design gate before
execution. Scale checklists to the work and preserve the required evidence.

## Continuity

Read and apply [continuation](../../references/continuation.md) before ending a
coordinator turn: if authorized, unblocked work remains, act instead of handing
back a description of the next step. Resolve short replies against the recorded
pending decision, keep worker handoffs internal, and ask only consequential
questions. Required human reviews and explicit task boundaries still apply.

Use the [delivery checkpoint](../../references/delivery-checkpoint.md) for task
state, authority, workers, verification, and runtime ownership. On resume, reconcile
the recorded guidance version/source with what this thread actually read; a newer
installed version does not prove the thread reloaded. Record unavailable loaded
version evidence as unknown. Also reconcile
live Git, PR, CI, worker, and runtime evidence before acting. Never mistake a
checkpoint, old green check, or mockup click for current merge approval. Continue
useful independent work while workers or CI run, following the
[progress guidance](../../references/ci-completion.md#progress-without-repetition).
