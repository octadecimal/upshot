# Spec Review Checklist

Dispatch template for a read-only review of a written design before any task
planning starts.

## Purpose

Confirm that the spec is complete, consistent, and ready to be turned into an
implementation plan.

## When to dispatch

Send this once a substantive design has been written to the task checkpoint
directory. Also send it when the design lives at a repository documentation
path because that document is an explicit deliverable. Pick the model by
following the shared model-routing guide. For opted-in cross-provider plan
adversary review in a repository with plans, use the immutable local snapshot,
sanitized consent-scoped brief, and
[Plan-review rubric](../../references/cross-provider-review.md#plan-review-rubric)
instead of this general worker checklist. The review only reads: it grants no
approval to implement, publish, or merge.

```text
dispatch:
  task: "review_spec"
  role: worker
  tier: [narrow, routine, or difficult, as the routing guide chooses]
  effort: [supported effort]
  history: none
  write_scope: read-only
  message: |
    You are reviewing a design spec or draft plan. You may read files but must
    not change anything.

    Spec or plan to review: [SPEC_FILE_PATH]
    Source evidence, if available: [PERMITTED_RECOMMENDATIONS_EVIDENCE_AND_OPEN_CHOICES]

    Examine the document on each point below:

    | Point | Look for |
    |-------|----------|
    | Completeness | TODO markers, placeholders, "TBD", sections left unfinished |
    | Consistency | Statements that contradict each other, requirements that conflict |
    | Clarity | A requirement vague enough that someone could build the wrong thing |
    | Boundary breaches | Consent, authorization, privacy, data-isolation, or ownership boundaries violated or left unguarded |
    | Scope | Whether one plan can cover it, or it spans several independent subsystems |
    | YAGNI | Features nobody requested, over-engineering |
    | Missing failure modes | Unhandled error paths, capability gaps, retry/partial-state/rollback holes, or missing fallbacks |
    | Hidden coupling | Unstated shared files, implicit ordering assumptions, cross-slice state mutations, or missing shared-surface ownership |
    | Risky assumptions | Unverified claims about external tools, host schemas, consent boundaries, or repository invariants |
    | Slice boundaries | Unnecessary start prerequisites that serialize independent work, missing real prerequisites, slices that cannot be verified independently, or overlapping slice ownership; preserve gates and work in flight |

    When feasibility evidence exists, trace each material recommendation from
    the sources to the plan's confirmed decision or explicit proposal and its
    rationale. Check that each adopted mechanism and its
    acceptance checks implement the evidenced behavior. Flag unresolved choices
    the draft loses or treats as settled where they affect the work.

    Calibration: raise only problems that would do real harm when an
    implementation plan or slice build runs from this document. Ambiguity
    (requirements open to two readings), boundary breaches, missing failure
    modes, hidden coupling, risky assumptions, slice-boundary mistakes, and
    contradictions count as issues.
    Style nitpicks (wording tweaks, formatting preferences), feature creep
    (unrequested extras, speculative hooks), and sections that are simply
    thinner than their neighbors are out of bounds. Approve the document unless
    gaps are serious enough to produce a flawed plan or build.

    Reply in this format:

    ## Spec Review

    **Verdict:** Approved | Issues Found

    **Issues (if any):**
    - [Section X]: [the specific issue] - [why it matters for planning]

    **Recommendations (advisory only; they never block approval):**
    - [optional improvement]
```

The reviewer returns the verdict, any issues, and the recommendations.
