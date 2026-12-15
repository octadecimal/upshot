# Planning dependencies and review fallback

**Status:** proposed

This plan covers issues #75 and #76. Both slices can start independently once
picked and recorded by a build. Each owns its plan section and the planning
or cross-provider sections of the shared trial files. Build can coordinate
merge order for those files.

[Planning index](../plans.md)

**Goal** Plans show what can safely start together, why other work must wait,
and where to verify the integrated result. An approved Claude review can
continue when its preferred model is unavailable and an eligible fallback can
run.

## Why

A nine-slice plan encoded the order in which members encounter features as start
dependencies. Build honored those edges, so independent work waited.
[Issue #75](https://github.com/octadecimal/upshot/issues/75)

A Claude review paused after Fable hit its usage limit even though Opus was
available. The provider rule covers catalog selection and has no procedure for
a rejected launch. [Issue #76](https://github.com/octadecimal/upshot/issues/76)

## Slices

### Slice 1: Plan around prerequisites to start work

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 14, 2026.

**Outcome** Every start dependency names the artifact, behavior, decision, or
compatibility guarantee the consumer needs to begin verifiable work.

**Changes for members** Plans show which slices can start together, who owns
shared surfaces, why serial work has to wait, and which checks join the work
end to end.

- Update [Upshot Plan](../../skills/upshot-plan/SKILL.md),
  [planning with plans](../../skills/upshot-plan/planning-with-plans.md), and
  [spec review](../../skills/upshot-plan/spec-document-reviewer-prompt.md).
  Check whether each slice can start and be tested with what exists today.
  Explain each retained edge in the slice prose and keep required decisions
  and data compatibility constraints. Use the existing dependency and gate
  fields for prerequisites.
- Consider an agreed contract, fixture, or separate integration slice when it
  frees independently testable work. Keep genuine serial chains and explain
  why an earlier deliverable is indispensable. Split work only when each new
  slice has a testable outcome.
- Give shared surfaces an owner and identify changes that genuinely need
  sequencing. Use the existing plan overview to show which slices can start
  together. Put each surface's ownership, any reason to wait, and the
  end-to-end checks in the relevant slice prose. Leave ordinary shared-file
  merge ordering to
  [Build](../../skills/upshot-build/SKILL.md). Use the existing plan fields
  and readiness rules.
- Have the reviewer challenge unnecessary or missing prerequisites, unclear
  ownership, and untested integration. Preserve in-progress and open-PR-owned
  sections, stable references, review gates, authorization, and merge policies
  when replanning. Keep new work proposed.

**Verify** Add planning cases to the [behavior scenarios](../../tests/scenarios.md)
and [trial kit](../../tests/behavioral-regressions.md). Run the trials with
the updated planning guidance and inspect the plans the trial planner writes
for the following inputs.

1. Given agreed interfaces and fixtures, an engine, frontend shell, API
   adapter, and fixture-backed screen can start together. The adapter tests
   against a stub engine and the screen uses its own harness. Integration waits
   for all four, then verifies a live request through the API and engine to the
   displayed result, including an error path.
2. An audited legacy ID mapping must exist before a backfill can run. Cutover
   requires the backfill's verified reconciliation. With no valid substitute
   for either output, only the first stage starts and each merge releases only
   its immediate successor.
3. Replan around a slice marked in progress in an open PR. Its section and
   references stay intact, a gated slice stays blocked, and new work gains no
   authorization. Give the spec reviewer a draft with an unnecessary edge and
   a missing real edge and verify it identifies both.

Run `plans check` on the graph files the trial planner produced for cases 1
and 2. Confirm their proposed slices are absent from `plans ready`. Copy
those outputs into disposable fixtures, simulate authorization and prerequisite
merges there, and assert exact runnable sets and waiting reasons with
`plans ready --all --json`. Record the observed output from an unchanged-skill
control when it can be isolated.

### Slice 2: Continue an approved Claude review on Opus

- **Status:** merged in #80
- **Merge:** on green

Defined catalog selection and a bounded same-provider replacement for approved
reviews, with progress reporting and simulated trial cases.

Rules:

- Preserve the approved brief, revision, destination, and constraints when an
  eligible replacement runs, and count its attempts as one review.
- Remember confirmed model-specific rejection and the switch notice for the
  approved run; preserve them across added picks and resume, and reset for a
  new run.
- Follow the existing unavailable paths for unrelated failures or when no
  eligible replacement can run; never block a build on a review.
