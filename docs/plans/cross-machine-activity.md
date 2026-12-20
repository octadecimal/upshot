# Cross-machine activity

**Status:** proposed

Requested Dec 20, 2026. No slice is authorized.

[Planning index](../plans.md)

**Goal** Open one dashboard on the PC or a paired device and see work on both
machines, including two workers on the same slice.

## Why

Machine A could see slice 28 in progress but showed its phase as Unknown.
Machine B had a running T3 worker bound to that slice. Git supplies plan
state. A current assignment supplies the phase. The
[local reader](activity-freshness.md) shipped in #296 checks only the
running local T3 environment. Its samples alone cannot bind a slice.

## Decisions

1. Combine simultaneous work from both computers in one dashboard. Show
   which machine is working on a plan or slice. Running two dashboard
   servers is acceptable if necessary (user, Dec 20, 2026).

## Proposed approach

Run the live dashboard on A. On B, start a foreground sender for one
registered project. It sends only B's activity to A. Both computers can
keep working independently. Turning B off leaves A usable. A must be up
to see the combined view. Choose either computer as A when pairing.

Use A's existing owner-only Tailscale Serve listener, already enabled by
the member for [device access](../work-dashboard.md). This makes private
HTTPS a prerequisite. Sharing starts off and requires separate consent on
each PC. Leave registration, phone access, settings, hooks, Git plan
selection and upstream fallback untouched. No new layout or approved
mockup. No routing, task control, remote inbox or history sync.

Slices 1 and 2 can start together using synthetic reports. Slice 3 joins
their results. Each server change updates [privacy](../../PRIVACY.md) and
its date. Document setup, failure states and removal in the dashboard guide.

## Slices

### Slice 1: Identify the work and its machine

- **Status:** proposed

**Outcome** Produce a small, testable activity report from existing local
evidence for Decision 1. This slice owns the report schema, observation
reader and coordinator publication contract.

- Retain each publication's run key before `readObservations` flattens
  runs. Join assignments and samples before `app/server/builder` suppresses
  exact `t3AttemptId` matches and projects away attempt identity. Extend
  [coordinator publication](../../references/routed-assignments.md) to record
  the verified execution machine and exact T3 thread/run digest from dispatch
  when known. Keep raw handles private. The coordinator alone publishes
  assignment state. Match the execution environment digest against the
  two local identities confirmed at pairing. A reporting machine may be
  coordinating work elsewhere.
- Bind only a verified assignment with the original task, attempt and exact
  `plan/id`. For planning without a slice, allow an explicit plan key. Leave
  missing bindings at project level and unknown execution hosts unattributed.
  Never infer either from a title, path, branch, PR or plan status.
- Use a strict versioned allowlist of grant ID, opaque correlation
  keys, execution source, role, state, plan or slice key, original evidence
  times and read health. Include only current work. Drop messages, titles,
  paths, Git URLs, raw IDs, credentials, logs, notes, quotas and plan text.
  Never forward received work. Keep session evidence separate.

**Verify** Start with paired fixtures for a bound worker and an identical
branch without a binding. Exercise coordinator and worker on different
machines, retries, unbound sessions and malformed records. Assert exact
wire fields and absence of seeded private strings.

### Slice 2: Share one project for a session

- **Status:** proposed

**Outcome** Establish a revocable, one-way channel for Decision 1. This
slice owns CLI consent, listener access and transport. Test with opaque
fixture payloads before connecting the activity reader.

**Changes for members** On A, select a project and give each machine a
distinct display name. On B, confirm the destination and local project,
then leave the sender running. No second dashboard or login service.

- Resolve a unique registration and Git common directory on each end.
  Match a fingerprint of the canonical Git remote host and repository path
  across SSH and HTTPS, stripping credentials. Reject ambiguous or missing
  identities and forks. Bind the grant to both local selections and that
  identity. Recheck before sending and accepting. A worktree shares its
  repository's identity. Never match on a machine-local project ID or label.
- A PC-only command creates a short-lived, single-use invitation carrying
  A's exact HTTPS origin, installation public key, project fingerprint and
  a random secret. Transfer privately to B's hidden prompt, outside chat,
  URLs, arguments and logs. Verify TLS and A's installation proof. Use
  authenticated encryption for payloads with a fresh per-grant key from
  the invitation, so a displaced forwarding target cannot read activity.
- Add a dedicated write-only route on the device listener. Retain its
  owner, origin and host checks. Accept only that project's grant. Browser,
  phone and command tokens grant no publishing rights. A sender cannot read or
  control A. Restrict B to the verified tailnet origin on port 8443 and
  fixed paths. Refuse redirects, public exposure and changed identities.
  Bound request size, rate, time and retries. Keep only the latest report.
  Permit `node:https` only in one additional sender module in
  `app/build/boundaries.ts`. Keep the outbound global bans in
  `app/eslint.config.ts` and extend the boundary, HTTP and device tests.
- Hold keys and grants in memory. Reject duplicate or older sequence numbers
  and expired grants. Revoke locally on A, close on sender exit when reachable,
  and invalidate on removal, listener shutdown or restart. Drop late replies.
  Require a new invitation to resume a closed session.

**Verify** Stub every off-machine call. Test wrong owner, origin, key,
project, version and audience, reused invitations, replay, oversize input,
timeouts, revocation during a send and restart. Prove no network traffic
when disabled and no new listener, Serve rule or access for a paired phone.

### Slice 3: Combine live work on PC and paired devices

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

**Outcome** For Decision 1, connect the sender to real reports and combine
them in `Snapshots` after local projection. This needs both the evidence contract
and the authenticated channel. Own the shared project view and client.

**Changes for members** Running identifies each worker's machine. Existing
plan and slice details list every active machine, including when one task
is folded into its slice. A disconnected source shows its last contact.

- Reuse B's verified local T3 reader only with separate sampling consent.
  Extend the live-server-only rule in AGENTS.md and the reader tests for
  this foreground sender. Keep `t3-sync` off unless already opted in.
  Preserve Windows target checks, zero messages, cancellation and
  waiting-parent exclusions. Never poll linked targets.
- Keep one project and one plan tree on A. Collapse duplicate reports by
  repository, coordinator run, task and attempt, matching a sample only by
  verified execution machine and T3 attempt. Count distinct workers even
  on one slice. A sample cannot renew an assignment or override a terminal
  record. Conflicts stay unverified. Preserve local waits, resets and
  closed slices. Unmatched sessions never drive a slice phase.
- Send full snapshots every 30 seconds. Withdraw omitted rows without
  inferring completion. Reject stale or future reports and flag clock
  errors. Expire remote work within a minute of lost contact and earlier
  at its original evidence deadline. Repeat deliveries never refresh that
  deadline. Recompute counts and coverage on expiry even during a stalled
  rebuild. Keep received data out of observations and `ActivityLog`.

**Verify** With two synthetic homes, fake clocks and a stubbed network,
start A's slice 28 at Unknown. Send B's bound worker and see its live
phase and machine on PC and phone. Add A's concurrent worker, then replay
B's report. Expect two workers, two labels and one slice. Disconnect B,
keep A's worker, then remove A's evidence and expect Unknown. Exercise
reconnect, revocation, stale browser views, missing plans and local-only
operation. No disconnect, missing sample or empty report implies success.

## Considered and set aside

- Two live dashboards could reuse both samplers unchanged, but B would
  also run an unused web server and services. The sender needs its own
  lifecycle and consent checks in exchange for a smaller process on B.
- Linked T3 discovery is available to agents. The live reader lacks that
  access, and thread metadata cannot supply original assignment bindings.
- A central service adds another place to store and secure activity. One
  receiving PC already serves both requested views.
