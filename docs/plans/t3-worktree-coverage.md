# T3 activity beyond the worktree display limit

**Status:** complete
**Area:** Dashboard
**Follows:** [Activity freshness](activity-freshness.md)

Requested Dec 20, 2026. The single slice has no prerequisites.

[Planning index](../plans.md)

**Goal** Members see verified active T3 sessions in Running regardless of
where their linked checkout sorts in the worktree list.

## Why

Desktop had 54 linked Upshot worktrees. Its active session was outside the
first 32. The snapshot worker supplied only the registered root and the
verified display entries to T3 sync. The reader rejected the checkout, and
the same list also limited local tasks and outgoing activity reports.
The receiver already showed activity from both machines.

## Decisions

1. Fix the missing session and leave the dashboard redesign parked
   (user request, Dec 20, 2026).

## Slices

### Slice 1: Verify active linked checkouts beyond the first 32

- **Status:** merged in #321
- **Merge:** on green

Verified active T3 sessions beyond the worktree display limit now appear in
local and shared Running. The sender checks only sampled extra checkouts and
keeps the existing display and plan inventory.

Rules:

- Verify extra checkouts against a unique registered Git repository with a
  bounded local check. Show incomplete coverage for unchecked evidence.
- Preserve verified activity and its original timestamp through refreshes.
  Withdraw invalid, expired or unshared evidence.
- Use the same accepted samples for Running and outbound reports. Keep
  checkout details local and preserve the receiver protocol.
