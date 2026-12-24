# Receiver reliability

**Status:** complete
**Area:** Several machines
**Follows:** [Receiver dashboard and companion](receiver-dashboard-companion.md)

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

- **Status:** merged in #360
- **Merge:** on green

The receiver shares validated machine state within a refresh and answers
status from recent verification. Bounded grant concurrency lets other
projects progress when one stalls.

Rules:

- Do not reuse state across asynchronous work or writes.
- Suspend access on verification timeout. Retain unexpired copies for at
  most one retry within 15 seconds and revalidate before serving.
- Clear retained copies on repeated failure or a trust mismatch.

### Slice 2: Report question coverage independently

- **Status:** merged in #365
- **Merge:** on green
- **Depends on:** Slice 1

Companion and Dashboard count known questions independently of live work.
Viewers can see which authorized project and computer supplied an empty
copy, missed a read, failed to refresh or let a copy expire.

Rules:

- Report only sources authorized for the viewer. A successful empty read
  applies only to its own source.
- Never extend a saved copy's deadline after a failed refresh.
- Negotiate source details explicitly, keep legacy responses compatible
  and diagnose oversized question sets on the source PC.

### Slice 3: Explain activity and connection failures

- **Status:** merged in #368
- **Merge:** on green
- **Depends on:** Slice 2

Companion and Dashboard keep verified work visible and explain activity
gaps by project and computer. Connection warnings distinguish a failed
request, an unreadable proof and an identity mismatch.

Rules:

- Show the last read or contact beside a gap and label retained history.
- Require a verified identity before sending authenticated requests.
  A gateway failure never extends a saved question's expiry.
- Distinguish unavailable summaries, required consent and withdrawn sharing.

### Slice 4: Reconcile chat decisions

- **Status:** merged in #359
- **Merge:** on green

The owning session can recover its open chat markers and reconcile a
confirmed decision against the exact revision on resume or completion.

Rules:

- Keep key material local. Without the owning key, leave dismissal to
  the person who can identify the stale marker.
- Check ownership, open state and the expected revision in one write.
  Never infer an answer from age, silence or a merged change.
- Keep legacy inbox commands usable when listing is unavailable.

## Limits

Update PRIVACY.md for changes to servers, helpers or skill access.
Do not commit built files. Release, deployment, host reconciliation changes,
the sustained half-CPU rehearsal and live approved-viewer tests belong to
a separate rollout. Leave the existing three obsolete decisions for owner
review. Defer changing the question detail disclosure to a consent review.
