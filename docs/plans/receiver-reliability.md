# Receiver reliability

**Status:** active

Authorized Dec 22, 2026 for autonomous delivery and merge on green.
[Planning index](../plans.md)

## Goal

Keep live activity responsive under multiple senders and show exactly what
the viewer can trust. A slow receiver, an incomplete local read and an
unresolved decision are independent conditions.

## Decisions

1. Preserve existing permission boundaries, trust and expiry deadlines. Do not change
   production configuration, grant new audiences or modify live inbox items.
2. Test with synthetic data. Keep private text and machine identifiers out
   of diagnostics. Use the existing Dashboard and Companion layouts.

## Slices

### Slice 1: Bound receiver refresh work

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/355 (c52307d3f575ade9f6e474b8bc7b68fca2cf654c) on Dec 22, 2026.

Reduce repeated synchronous machine state reads during refresh and viewer
projection. Share validated state only within a consistent operation. Ensure
changes and withdrawals are visible immediately. Measure read counts under
multiple projects, senders, scopes and viewers. Test churn and expiry.
Keep state reads per refresh bounded independently of scope count for
two PCs, five projects, 24 approvals and zero, one or three viewers. Never
reuse state across awaits or writes. Test one slow grant and prevent it
from starving unrelated grants while bounding concurrency.

Keep receiver status responsive within the three-second CLI timeout
without waiting for a six-second access check. Require recent verified
access. On a transient timeout block serving immediately, retain only
unexpired in-memory copies through at most one retry within 15 seconds,
and revalidate before serving. Clear on repeated failure or any trust
mismatch immediately. Test slow checks, recovery and real mismatches.

### Slice 2: Report question coverage independently

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/355 (c52307d3f575ade9f6e474b8bc7b68fca2cf654c) on Dec 22, 2026.

Distinguish missing, failed, expired, empty and excluded question sources.
Show known questions even when activity is partial. Identify project and
source on empty results. Test a remaining empty source after others expire,
failed renewal, permission narrowing and capacity limits. Never reveal
excluded scopes. Negotiate richer viewer data explicitly and keep the
legacy response unchanged. Preserve the sender format and diagnose
overflow locally. Verify mixed versions both ways, 32 and 33 questions,
and the 24 KiB boundary.

### Slice 3: Explain activity and connection failures

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 2

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/355 (c52307d3f575ade9f6e474b8bc7b68fca2cf654c) on Dec 22, 2026.

Expose project and machine reasons for incomplete activity while retaining
verified work. Distinguish failed transport and unreadable proof responses
from identity mismatch without weakening verification. Avoid reporting
withdrawal during temporary loss of plan data. Test interrupted connection,
recovery, invalid proof, partial activity and genuine loss of access.

### Slice 4: Reconcile chat decisions

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/355 (c52307d3f575ade9f6e474b8bc7b68fca2cf654c) on Dec 22, 2026.

Make the owning session reconcile outstanding chat markers after an answer,
handoff, cancellation or completion. Preserve revision and ownership checks.
Give users a safe way to identify stale markers without closing on age or
inferring approval. Exercise missed cleanup, competing answers, restart and
an unrelated open decision in workflow scenarios. Add a session-key-scoped
list of own open chat markers. Resume with a private local key file
reference only on the same machine. Never transfer key material. Without
the key, direct the owner to manual dismissal. Support older commands.

## Limits

Update PRIVACY.md for changes to servers, helpers or skill access.
Do not commit built files. Release, deployment, host reconciliation changes,
the sustained half-CPU rehearsal and live approved-viewer tests belong to
a separate rollout. Leave the existing three obsolete decisions for owner
review. Defer changing the question detail disclosure to a consent review.
