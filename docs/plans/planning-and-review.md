# Planning dependencies and review fallback

**Status:** complete
**Area:** Plan workflow
**Follows:** [Waypoint 2.0](waypoint-2.md)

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

## Decisions

1. Preserve approved review material and constraints across an eligible
   replacement with the same provider. Count each review once and remember
   a confirmed model-specific rejection for the run (PR #80).

## Slices

### Slice 1: Plan around prerequisites to start work

- **Status:** merged in #79
- **Merge:** on green

Planning guidance distinguishes start prerequisites from integration and assigns
shared surfaces. Scenarios and trials check parallel and serial graphs, replanning,
and review of missing or unnecessary edges.

Rules:

- A start dependency names an indispensable prerequisite for verifiable work;
  explain retained edges and preserve required gates and compatibility constraints.
- Assign shared surfaces, show work that can start together, and specify end-to-end
  checks. Preserve in-flight sections, stable references, authorization and policies.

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
