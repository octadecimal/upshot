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

- **Status:** in progress
- **Merge:** on green

Picked for a build by the user on Dec 14, 2026.

**Outcome** An approved Claude review uses the newest eligible Fable first and
automatically continues on the newest eligible Opus when Fable is unavailable
and host and user constraints permit.

**Changes for members** A progress update names the replacement model and the
reason for switching. The review keeps its original brief and approval.

- Define Claude model selection in the
  [Codex provider mapping](../../references/providers/codex.md#other-provider).
  Link the provider rule from the
  [cross-provider review procedure](../../references/cross-provider-review.md)
  and its planning and build entry points as needed. Keep ordinary model
  routing and the reverse review direction unchanged.
- Use actual model IDs from the live catalog. A filtered or incomplete response
  leaves availability unconfirmed. Reuse catalog evidence, perform further
  lookup only when the host allows it, and preserve explicit model pins,
  provider restrictions, and cost ceilings.
- Select Opus directly when Fable is confirmed absent. Attempt at most one
  Opus launch after a terminal Fable-specific availability or quota rejection
  that occurs with no substantive reviewer output. This includes a task that
  returns an ID and then fails on its first turn. Carry over the approved
  read-only brief, inputs, revision, and reporting destination. Record the
  model that ran and count the review once.
- Remember a confirmed Fable rejection for the rest of the approved review
  run. Send later reviews in that run directly to eligible Opus while the same
  constraints hold. Explain the switch once, then record the actual model and
  result for each review.
- Treat authentication failures, provider-wide errors, ambiguous timeouts,
  and failures after substantive review output through the existing unavailable
  procedure. If Opus is ineligible, missing, or fails to launch, report the
  actual blocker without a retry loop. Preserve the planning decision about
  continuing without a chosen review and the build's nonblocking behavior.
- Update the [privacy policy](../../PRIVACY.md) and its change date to describe
  dispatch of the same approved material to an eligible model with the same
  provider.

**Verify** Add cross-provider cases to the
[behavior scenarios](../../tests/scenarios.md) and
[trial kit](../../tests/behavioral-regressions.md). Use simulated catalogs and
launch results to verify model IDs, brief, revision, number of dispatches,
progress message, approval prompts, and review counts for planning and build.
Cover Fable success, confirmed absence, synchronous and asynchronous
model-specific quota or availability rejections, Opus missing or rejected,
explicit constraints, incomplete catalog evidence, and unrelated launch
failures. In a two-review build, have Fable reject the first launch. Check for
one Fable attempt and one switch notice across the run, with only one result
counted per review. Use unsorted model versions to check selection. Keep the
existing catalog and unavailable-review cases.

After both slices land, replay an opt-in draft review of the parallel
planning case with a simulated Fable quota rejection. Verify the Opus
reviewer sees the same plan revision, reports against its dependency graph,
and is counted once.
