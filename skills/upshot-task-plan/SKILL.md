---
name: upshot-task-plan
description: Use when a specification or approved design needs a concrete multi-step implementation plan before code changes begin.
---

# Upshot Task Plan

Turn an approved goal or design into a buildable plan with exact paths, interfaces, test cycles, task boundaries, review points, and delivery authority.

**Planning owner:** The planner owns standalone implementation planning and material replanning. Read [model routing](../../references/model-routing.md). If the coordinator runs on the provider's planner model, plan directly. A slice owner that a build launched at a worker tier writes its own private tasks. Otherwise dispatch or reuse one read-only planner with the user's request, existing decisions, repository evidence, and authorization boundary. A planner does not edit code, stage, commit, push, or publish.

This skill is the detailed-planning phase of `upshot:upshot-plan`, not a second brainstorming gate. Carry accepted design decisions forward. Ask only when missing information materially changes the outcome and cannot be resolved from the repository. Plan-only stays plan-only. In auto mode, create the plan and continue with the appropriate executor without asking for the same approval again.

**With plans.** A repository that has `docs/plans.md` keeps its plans in
`docs/plans/`, already divided into slices. Check for the file once, at the
start. When it exists and the work is a plan or a slice, this skill does one
thing: each owner turns its assigned work into tasks, as
[one slice into private tasks](#one-slice-into-private-tasks) describes. Read
that section now and apply it over the rest of this skill. It never turns a
plan in `docs/plans/` into tasks, and never writes one: planning there
belongs to `upshot:upshot-plan`. Without `docs/plans.md`, skip that
section and follow the rest of this skill as written, even when the
repository keeps Markdown plans somewhere else.

## Inspect before planning

Read repository instructions, the approved spec or conversation decisions, relevant code and callers, existing tests, build commands, CI workflows, and operational documentation. Follow the repository's required navigation tools. Reuse existing helpers and patterns.

Map the affected surfaces before tasks:

- files created, modified, or deleted and each file's responsibility;
- interfaces produced and consumed across tasks;
- contract, persistence, runtime, UI, permissions, migration, or workspace effects;
- platform and compatibility constraints;
- exact verification and expected CI checks;
- delivery target: plan only; an explicit local/no-push/no-PR override; or the
  standing green-PR default for approved implementation.

Do not add speculative abstractions, setup-only tasks, or broad cleanup. Fold scaffolding, configuration, and documentation into the task whose behavior needs them. Split tasks where one can be independently implemented, tested, and rejected without invalidating its neighbors.

## Plan location and identity

Honor a user or repository plan location. Save a tracked repository document only
when the plan itself is an explicit deliverable or repository policy requires it.
Otherwise keep execution state out of the working tree at:

```text
<git-common-dir>/upshot/<safe-task-id>/plan.md
```

Resolve the Git common directory from the active worktree and use a stable,
filesystem-safe task identifier. The plan path becomes the identity for task briefs,
artifact workspaces, and ledgers, so do not rename it during execution without
migrating those records. Do not store secrets in the plan.

## Required plan header

Every implementation plan starts with:

```markdown
# Implementation Plan: [Feature Name]

> **Execution:** Use `upshot:upshot-tasks`: with fresh workers and review for
> independent tasks, or in order for tightly coupled work. Both ways dispatch
> edit-only implementation workers; the coordinator owns Git, integration, PRs,
> and CI.

**Goal:** [One observable sentence]

**Architecture:** [Two or three sentences describing the chosen approach and why]

**Tech stack:** [Relevant languages, frameworks, and existing dependencies]

**Spec:** [Path or durable source for the approved requirements]

**Mode:** [plan-only | collaborative | auto]

**Delivery target:** [plan only | explicit local/no-push/no-PR override | green PR]

**Authorization:** [User statement or approved-plan boundary; merge remains separate]

## Global constraints

- [Exact compatibility, dependency, security, naming, copy, platform, and safety rules]
- [Exact values and relationships copied from the approved spec]

## Acceptance criteria

- [Observable result]
- [Failure behavior]
- [Verification and expected CI]

---
```

If no separate spec exists, cite the user-approved decision record or include the exact requirements in the plan. Do not invent a spec path.

## Task size and order

A task is the smallest unit that carries one coherent test cycle and a meaningful review gate. Order tasks by dependency. Tasks that share files or interfaces name that relationship explicitly; independent tasks name nonoverlapping ownership so the dispatcher can parallelize safely.

Each step is one concrete action. For behavior changes, include the complete red-green-refactor sequence:

1. Add the focused failing test.
2. Run it and state the expected failure.
3. Implement the minimum behavior.
4. Run the focused test and state the expected pass.
5. Run the relevant regression check.
6. Self-review and write the task report.

Workers never receive a commit step. With fresh workers and review,
`upshot-tasks` has the coordinator stage explicit paths after implementation, package the staged diff for review, and
create an already-authorized checkpoint commit only after task review accepts the
staged change. Task-review acceptance is not a second human approval gate.

For prose, metadata, generated artifacts, or behavior-preserving work, specify the meaningful validation instead of manufacturing a failing behavioral test.

## Task template

````markdown
### Task N: [Deliverable]

**Purpose:** [Why this task exists and what independently works afterward]

**Ownership:**
- Create: `exact/path/to/file`
- Modify: `exact/path/to/file:relevant symbol or section`
- Test: `exact/path/to/test`
- Excludes: [paths or behavior owned elsewhere]

**Interfaces:**
- Consumes: [exact earlier symbols, signatures, schemas, or files]
- Produces: [exact symbols, signatures, schemas, or behavior later tasks use]

**Acceptance:**
- [Observable result and error behavior]

- [ ] **Step 1: Write a failing test first**

```typescript
test('describes the requested behavior', () => {
  expect(subject(input)).toEqual(expected);
});
```

- [ ] **Step 2: Verify the red state**

Run: `pnpm test path/to/test.ts -t "describes the requested behavior"`
Expected: FAIL because [specific missing behavior], not a setup or syntax error.

- [ ] **Step 3: Implement the minimum change**

```typescript
export function subject(input: Input): Output {
  return expected;
}
```

- [ ] **Step 4: Verify the green state**

Run: `pnpm test path/to/test.ts -t "describes the requested behavior"`
Expected: PASS with no warnings.

- [ ] **Step 5: Run the regression check**

Run: `[exact repository command]`
Expected: [observable pass criteria].

- [ ] **Step 6: Self-review and report**

Confirm the diff matches this task, then report changed paths, RED/GREEN evidence,
regression results, and unresolved risks. Do not stage, commit, push, or publish.
````

Use the repository's actual language and test commands. Include exact code when it makes the plan executable and stable; for code whose exact implementation depends on local context, provide signatures, behavior, and constraints instead of brittle pseudocode.

## No placeholders

Before saving, remove:

- `TBD`, `TODO`, `implement later`, and `fill in details`;
- `add validation`, `handle errors`, or `write tests` without exact cases;
- `similar to Task N` instead of the required content;
- symbols never defined by the plan or existing code;
- commands without expected results;
- worker instructions to stage, commit, push, open a PR, or run CI mutations.

## Plan self-review

Review the complete plan against the spec:

1. **Coverage:** map every requirement and acceptance criterion to a task.
2. **Scope:** remove unrequested behavior and abstractions.
3. **Task consistency:** compare each task's files, tests, code, and acceptance criteria.
4. **Cross-task consistency:** check shared files, produced/consumed interfaces, names, types, and ordering.
5. **Authorization:** ensure the mode and delivery target preserve the user's latest decision.
6. **Execution:** ensure workers are edit-only and coordinator Git/CI ownership is explicit.

For a substantial or high-risk plan, dispatch a read-only plan reviewer in the planner role using [plan reviewer prompt](plan-document-reviewer-prompt.md). Fix concrete gaps in the plan. A reviewer does not create a second planning authority; return material choices to the same planner.

## One slice into private tasks

This section applies only when the repository has `docs/plans.md` and the
work is an owned slice or assigned group in `docs/plans/`. Without `docs/plans.md`,
nothing here applies.

The plan in `docs/plans/` is the shared record, and the
[plan format](../../references/plan-format.md) defines it. This skill never
writes it. This skill writes the owner's private breakdown for the assigned
work. These rules replace the matching ones above:

- **Who and when.** Only whoever builds the slice runs this skill for it: the
  thread, session, or subagent that is the slice branch's
  [one Git owner](../../references/ci-completion.md#one-git-owner), after
  [the slice may start](../../references/ci-completion.md#before-starting). A
  planning thread never does. A build coordinator does only in the sequential
  coordinator fallback of
  [step 5](../upshot-build/SKILL.md#5-launch-each-slice) (when isolated
  worktree subagent dispatch is absent for non-interactive slices, or
  `thread.launch` is absent for an interactive slice), where its own session
  builds the slice as that branch's owner. A slice that is `proposed` gets no tasks: stop and say so.
- **Assigned scope.** Expand only the slice this session owns, or each slice
  in the [shared PR group](../../references/ci-completion.md#shared-slice-pull-requests)
  a build assigned to this owner. Name every member in `Spec` and map tasks
  to their slices and checks.
- **The spec is the slice.** Read the slice's section on a freshly fetched
  default branch, the decisions it cites, the summaries and `Rules:` lists of
  the merged slices it depends on, and its mockup when it has one. Write no
  second spec. In the header, `**Spec:**` lists the assigned slice references
  and the plan's path, `**Delivery target:**` is a green, ready pull request, and
  `**Authorization:**` gives the slice's `Status`, who picked it, and its
  [merge policy](../../references/ci-completion.md#the-merge-policy) with
  where that was read.
- **The tasks are private.** Keep the task file at the path
  [plan location and identity](#plan-location-and-identity) gives, with a
  task identifier made from the reference, such as `search-2`. Never commit
  it. Keep tasks, steps, checkboxes, and progress out of `docs/plans/`.
  The slice's pull request may make plan edits the merged plan explicitly
  names for that slice, and
  [its summary](../../references/ci-completion.md#the-summary-of-a-merged-slice)
  goes where that section says.
- **The implementation plan lives in the pull request's description.**
  [Slice delivery](../../references/ci-completion.md#draft-pull-request-at-the-first-commit)
  gives its place there. Write it for reviewers, testers, and a session that
  resumes the slice: the approach in a few sentences, the files and interfaces
  that change, and the task list, one line per task with its acceptance
  check. Leave the step-by-step detail and the code in the private file.
  Once the pull request exists, update the description at each task
  boundary: mark the task done and add its evidence. Where the repository's
  `AGENTS.md` opts out of draft pull requests, the pull request opens only
  after the work is verified, so keep the progress in the private file until
  then.
- **Size.** A slice that is one coherent test cycle needs no task file. Its
  implementation plan is then a few lines in the description.
- **Git.** Where this skill says the coordinator owns Git, read the slice's
  one Git owner, which is the session running this skill. Its edit-only
  workers still receive no stage, commit, or push step.
- **No new approval.** The slice's `Status` is the approval to implement it.
  Whatever the mode, proceed to the executor without asking the user to
  approve the tasks. Ask only what the slice's text leaves open and the
  repository cannot answer, and when a build launched this session, send that
  question to the build coordinator.

## Handoff

- Plan-only: present the plan and stop.
- Collaborative: present the concrete plan and ask once for implementation approval when it has not already been given. A normal "yes" or "go ahead" then authorizes the standing green-PR target.
- Auto: state the saved plan and proceed. Use `upshot:upshot-tasks`, which chooses fresh workers and review for independent tasks or in order for tightly coupled work. Do not ask again.

Read [delivery authority and CI completion](../../references/ci-completion.md).
Approved implementation flows into `upshot:upshot-deliver` unless an
explicit plan-only, local-only, no-push, or no-PR instruction applies. Visual or
design approval alone does not start implementation. Current-head passing CI is
required before hands-on testing. Merge requires a later, explicit approval after
the user tests that revision.

**With plans.** For a slice in a repository that has `docs/plans.md`,
[slice delivery](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)
says who merges and when, in place of the last two sentences above. Without
`docs/plans.md`, nothing in this handoff changes.
