# T3 activity beyond the worktree display limit

**Status:** proposed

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

- **Status:** in progress
- **Merge:** after testing

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/317 (62c88a8027dbf7080b7b3ab1e4d430833ce2f0e3) on 2026-12-20.

**Outcome** A verified active checkout can supply local and shared activity
without expanding the worktree display or its expensive Git scans.

**Changes for members** With T3 sync enabled, an active session in a
later worktree appears in Running locally and, when sharing is approved,
on the receiver under the correct machine.

- Keep the sorted 32-entry display, totals, truncation indicator and plan
  inventory. Use the existing Git worktree listing to find eligible linked
  candidates by canonical checkout hash. Keep paths in the snapshot worker.
  If a cached listing misses a sampled checkout, refresh the listing at most
  once in that build.
- Check only distinct sampled checkouts outside the verified display set.
  Reuse Git identity checks to require a local, existing, non-prunable linked
  checkout with a regular `.git` file, the exact canonical Git top, a distinct
  Git directory and the common directory of one uniquely registered project.
  Reuse the poll's checkout budget and cap the total extra verification time
  within the worker deadline. Skip status, ahead/behind and plan reads for
  these checks. A slow candidate must leave the rest of the snapshot usable.
- Keep extra candidates pending until a completed build verifies them for
  the current samples. Use the same accepted samples for local projection and
  outgoing reports. Verification preserves the original observation time
  and expires with the sample or a later invalidating build. Preserve linked
  checkout identity for hook suppression and exact attempt matching, along
  with foreign-parent binding rules, consent and withdrawal on removal.
- Pending or indeterminate extra checks leave coverage incomplete and
  contribute no new active count. A successful verification clears the
  coverage gap for those samples. Preserve the treatment of a rejected
  checkout and continue reporting healthy samples from the same poll.
- Keep existing poll and process limits. Update the privacy notice and its
  date for the local checks. Keep paths and checkout keys out of shared
  reports. Leave the wire format, UI and hosting unchanged (Decision 1).

**Verify** Reproduce the omission with a real linked checkout sorted after
32 others and stubbed local T3 replies. Follow the sample through a cached
build, local Running, the granted activity report and receiver Running.
Expect the correct machine and checkout label, no duplicate hook and no
private checkout data in the report. Confirm the display still stops at 32,
sessions in the same checkout share a single extra check, and the work stays
within its budget. A timed-out check leaves incomplete coverage on both
views. Cover a new checkout past the first 64 on a cached build. Reject
missing, unrelated, non-local and ambiguous checkouts and foreign execution
evidence. Remove or replace a verified checkout and verify that the next
build withdraws invalid evidence. Exercise sample expiry and consent
withdrawal on both projections.
