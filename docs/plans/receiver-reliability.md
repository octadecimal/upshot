# Receiver reliability

**Status:** active

Authorized Dec 22, 2026 for autonomous delivery and merge on green.
[Planning index](../plans.md)

## Goal

Keep live activity responsive under multiple senders and show exactly what
the viewer can trust. A slow receiver, an incomplete local read and an
unresolved decision are independent conditions.

## Decisions

1. Preserve existing permission boundaries and deadlines. Do not change
   production configuration, grant new audiences or modify live inbox items.
2. Test with synthetic data. Keep private text and machine identifiers out
   of diagnostics. Use the existing Dashboard and Companion layouts.

## Slices

### Slice 1: Bound receiver refresh work

- **Status:** in progress
- **Merge:** on green

Reduce repeated synchronous machine state reads during refresh and viewer
projection. Share validated state only within a consistent operation. Ensure
changes and withdrawals are visible immediately. Measure read counts under
multiple projects, senders, scopes and viewers. Test churn and expiry.
Check the shortcut probe path and document safe operational diagnosis.

### Slice 2: Report question coverage independently

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1

Distinguish missing, failed, expired, empty and excluded question sources.
Show known questions even when activity is partial. Identify project and
source on empty results. Test a remaining empty source after others expire,
failed renewal, permission narrowing and capacity limits. Never reveal
excluded scopes or make old clients read new data without validation.

### Slice 3: Explain activity and connection failures

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 2

Expose project and machine reasons for incomplete activity while retaining
verified work. Distinguish failed transport and unreadable proof responses
from identity mismatch without weakening verification. Avoid reporting
withdrawal during temporary loss of plan data. Test interrupted connection,
recovery, invalid proof, partial activity and genuine loss of access.

### Slice 4: Reconcile chat decisions

- **Status:** in progress
- **Merge:** on green

Make the owning session reconcile outstanding chat markers after an answer,
handoff, cancellation or completion. Preserve revision and ownership checks.
Give users a safe way to identify stale markers without closing on age or
inferring approval. Exercise missed cleanup, competing answers, restart and
an unrelated open decision in workflow scenarios.
