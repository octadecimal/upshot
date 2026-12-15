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
following the shared model-routing guide. The review only reads: it grants no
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
    You are reviewing a design spec. You may read files but must not change
    anything.

    Spec to review: [SPEC_FILE_PATH]

    Examine the spec on these five points:

    | Point | Look for |
    |-------|----------|
    | Completeness | TODO markers, placeholders, "TBD", sections left unfinished |
    | Consistency | Statements that contradict each other, requirements that conflict |
    | Clarity | A requirement vague enough that someone could build the wrong thing |
    | Scope | Whether one plan can cover it, or it spans several independent subsystems |
    | YAGNI | Features nobody requested, over-engineering |
    | Slice graph | Unnecessary or missing start prerequisites, unclear shared-surface ownership, and missing end-to-end integration checks; preserve gates and work in flight |

    Calibration: raise only problems that would do real harm when an
    implementation plan is written from this spec. A missing section, a
    contradiction, or a requirement open to two readings counts as an issue.
    Wording tweaks, style preferences, and sections that are simply thinner
    than their neighbors do not. Approve the spec unless gaps are serious
    enough to produce a flawed plan.

    Reply in this format:

    ## Spec Review

    **Verdict:** Approved | Issues Found

    **Issues (if any):**
    - [Section X]: [the specific issue] - [why it matters for planning]

    **Recommendations (advisory only; they never block approval):**
    - [optional improvement]
```

The reviewer returns the verdict, any issues, and the recommendations.
