# Cross-machine activity

**Status:** proposed

Requested Dec 20, 2026. No slice is authorized.

[Planning index](../plans.md)

**Goal** See both machines' work on the desktop, laptop or phone, including
two workers on the same slice.

## Why

The laptop could see slice 28 in progress but showed its phase as Unknown.
The desktop had a running T3 worker bound to that slice. Git supplies plan
state. A current assignment supplies the phase. The
[local reader](activity-freshness.md) shipped in #296 checks only the
running local T3 environment. Its samples alone cannot bind a slice.

## Decisions

1. Combine simultaneous work from both computers in one dashboard. Show
   which machine is working on a plan or slice. Running two dashboard
   servers is acceptable if necessary (user, Dec 20, 2026).
2. Remember approved machines and projects and reconnect automatically
   until revoked (user, Dec 20, 2026).
3. Prefer the always-on desktop as receiver. The laptop sends activity.
   The laptop and phone open the desktop's combined view as paired clients
   over the same tailnet (user, Dec 20, 2026).

## Proposed approach

In the proposed setup A is the desktop and B is the laptop. B's live
server sends local activity for approved projects to A. Both
servers run in the background with no open browser required. Reuse the
existing optional start-at-login service and reconnect when both servers
are running. Turning B off leaves A usable. A must be up for a combined view.

Open A's local dashboard on the desktop. Pair the laptop browser and phone
separately with A's private HTTPS address. B's local URL still shows only
B's work. Authorizing export gives the laptop no browser access. Pairing
a browser gives it no permission to export.

Sharing requires the member to enable [device access](../work-dashboard.md)
on A first. Use its owner-only Tailscale Serve listener for private HTTPS.
Sharing starts off and requires separate consent on each PC. Pairing never
adds or removes projects or changes device access, login, readers or hooks.
Leave Git plan selection and upstream fallback untouched. No new layout or
approved mockup. No routing, task control, remote inbox or history sync.

Slices 1 and 2 can start together using synthetic reports. Slice 3 joins
their results and enables the commands and routes. Each slice updates
[privacy](../../PRIVACY.md) and its date for its own changes. Document
setup, failure states and removal in the dashboard guide.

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
  assignment state. A follow-up run needs a new attempt and verified
  binding, even in the same thread. A reporting machine may be
  coordinating work elsewhere.
- Give both servers one canonical encoding and shared test vectors. Use
  keyed digests under the same project grant key, with separate tags and
  length-prefixed UTF-8 fields for assignment (run, task, attempt), T3
  attempt (existing thread/run digest) and execution environment. Compare
  environment separately so legacy records can still match uniquely.
- For a legacy assignment with an exact slice binding, keep its verified
  phase even if the machine is unknown. A unique exact T3 attempt match
  against a verified local run can establish the worker's machine. Otherwise
  show which PC reported it and leave execution unknown. When the binding
  is stale but nonterminal, count the exact live sample once as running and
  label its phase “last reported”. Never renew the assignment clock.
- Bind only a verified assignment with the original task, attempt and exact
  `plan/id`. For planning without a slice, allow an explicit plan key. Leave
  missing bindings at project level and unknown execution hosts unattributed.
  Never infer either from a title, path, branch, PR or plan status.
- Read coordinator transitions separately from assignments. Apply the
  local builder's reset rules before export. For each affected slice
  include only its key, opaque coordinator run key, latest effective state
  and time, plus the last effective reset time even after another event.
  A wait never refreshes assignment evidence.
- Use a strict versioned allowlist of grant ID, opaque correlation
  keys, execution source, role, state, plan or slice key, original evidence
  times, coordinator transitions and read health. Include only current work,
  its binding context and short-lived suppression records for finished
  attempts. Drop messages, titles,
  paths, Git URLs, raw IDs, credentials, logs, notes, quotas and plan text.
  Never forward received work. Keep session evidence separate.

**Verify** Start with paired fixtures for a bound worker and an identical
branch without a binding. Exercise coordinator and worker on different
machines, stale bindings, retries, unbound sessions and malformed records.
Check matching keys across PCs, isolation across grants, exact wire fields
and absence of seeded private strings.

### Slice 2: Remember a machine and its approved projects

- **Status:** proposed

**Outcome** Establish a revocable, one-way channel for Decisions 1 and 2.
This slice owns PC-only commands, private storage, listener access and
transport. Test with fixture payloads before connecting the activity reader.

**Changes for members** Pair the PCs once, name them distinctly and approve
one or more projects on both. Check status, add another project by mutual
approval or revoke any project or the whole relationship from either PC.
New registrations stay private. No repeated pairing after normal restarts.

- Resolve one registration and Git common directory on each end. Use
  `origin`'s sole fetch URL, ignoring other remotes. Match a fingerprint
  of lowercase host and case-preserved repository path across standard
  SSH and HTTPS forms, stripping credentials and a trailing `.git`.
  Reject missing, ambiguous or unequal identities, including forks. Bind
  the grant to both selections and that identity. Recheck before sending
  and accepting. Worktrees share one identity. For aliases or renames,
  explain the mismatch locally and require matching origins and reapproval.
- Bind each end to a private random registration generation. The registry
  writer creates a fresh one on every new registration, even when the
  server is down and the path yields the same project ID. Preserve it on
  ordinary updates. Initialize legacy entries at approval. A missing or
  changed generation invalidates an existing grant before it can resume.
- A issues a short-lived, single-use invitation with its exact HTTPS origin,
  public identity and random secret. Transfer privately to B's hidden
  prompt, outside chat, URLs, arguments and logs. Verify TLS and A's
  installation proof. Confirm the peer identities and matching project
  fingerprints locally on both PCs before sending any activity.
- Show B's owner the destination, fields, retention and audience including
  A's paired devices. Approve export separately from local `t3-sync`.
  Offer T3 samples only with both permissions. Exchange grant-scoped
  environment digests at authentication when each local reader verifies
  its target. With sampling off or outside T3, share approved assignment
  reports without inferring execution from the reporting PC.
- Store pinned identities, direction, labels and individual grants atomically
  in the app's private storage on both PCs. Keep private keys local. Discard
  invitation secrets after pairing. Store a distinct shared correlation
  key per grant. Fail closed on unsafe or damaged state. Hold
  activity and session keys in memory only. Use an established authenticated
  encryption protocol for reports so a displaced proxy cannot read them.
- Add a dedicated write-only route on the device listener. Retain its
  owner, origin and host checks. Accept only that project's grant. Browser,
  phone and command tokens grant no publishing rights. A sender cannot read or
  control A. Restrict B to the verified tailnet origin on port 8443 and
  fixed paths. Refuse redirects, public exposure and changed identities.
  Bound request size, rate, time and retries. Keep only the latest report.
  Permit `node:https` only in one additional sender module in
  `app/build/boundaries.ts`. Keep the outbound global bans in
  `app/eslint.config.ts` and extend the boundary, HTTP and device tests.
- On startup and after outages, retry with bounded backoff. Require fresh
  mutual proof of pinned keys and current grants before sharing. Bind each
  report to a fresh session, grant generation and increasing sequence.
  Reject replay across reconnects. Send fresh snapshots only, never a backlog.
  Temporary outages pause sharing. Changed peer keys require new pairing.
- Commit revocation locally even while offline. Cancel sends and clear
  affected rows immediately on the revoking PC. Check current grants again
  before applying in-flight work. Notify the other PC when reachable.
  Unregistering or changing repository identity invalidates that project's
  grant. A revoked generation can never reconnect, even after restart or
  re-registration. Restoring access requires explicit fresh approval.

**Verify** Stub every off-machine call. Test wrong owner, origin, key,
project, version and audience, reused invitations, replay, oversize input,
timeouts and damaged storage. Restart both PCs and replay the last session.
Test SSH against HTTPS, multiple remotes and clones, aliases and renames.
Stop each server in turn, remove and re-register the same path offline,
then restart. The old approval must fail even with an identical project ID.
Revoke one of two projects offline and during a send, then revoke the peer.
Prove only still-approved projects resume and disabled sharing sends nothing.
Add no listener, Serve rule or privileges for a paired phone.

### Slice 3: Combine live work on PC and paired devices

- **Status:** proposed
- **Depends on:** Slice 1, Slice 2

**Outcome** For Decisions 1 to 3, connect B's live server to the channel
and combine reports in `Snapshots` after local projection. This needs both
the evidence contract and authenticated channel. Own the shared project
view and client.

**Changes for members** Running identifies each worker's machine. Existing
plan and slice details list every active machine, including when one task
is folded into its slice. A disconnected source shows its last contact.

- Reuse each server's own local reports and already consented T3 samples.
  Preserve Windows target checks, zero messages, cancellation and waiting
  parent exclusions. Never poll linked targets or start a second sampler.
- Keep one project and plan tree on A. If A cannot read a plan or resolve
  a slice, keep B's verified work and machine label in project-level Running
  and counts. Never show idle or invent a plan. When the exact reference
  resolves, attach the same row once without changing its expiry or count.
- Merge exact assignments using Slice 1's keys.
  Contradictory evidence for the same attempt stays unverified. Distinct
  workers retain their phases. Use existing `stageOf` precedence for the
  slice (implementation, review, planning), preserving waits, resets and
  closed slices. Unmatched sessions never drive a slice phase.
- Scope remote resets and waits to the approved project, source, owning
  run and slice. A reset retires that source's older evidence even after a
  later wait. Never erase or mask unrelated local work. Withdraw remote
  waits on resume, omission, expiry or revocation.
- A verified terminal report wins over older evidence. Send only the
  matching keys and end time for suppression while an old report could
  still count (at most one hour). Suppress lingering samples for that run
  on either side of the join. Never suppress a retry with a new run.
- Send a full snapshot every 30 seconds per project. Withdraw omitted rows
  without inferring completion. Track partial reads and offline coverage
  separately per project. Never claim a complete count from partial data.
  Keep received data out of observations and `ActivityLog`.
- Bound clock skew to five seconds at authentication and refresh. Reject
  larger skew, future evidence beyond tolerance or reports over a minute
  old. Age evidence from its source time, counting transit conservatively.
  Expire at the earlier of its original deadline and one minute without
  contact. Use monotonic elapsed time and recheck on wake or clock jumps.
  Repeated delivery never renews evidence. Recompute counts and coverage
  on expiry even during a stalled rebuild.

**Verify** With two synthetic homes, fake clocks and a stubbed network,
reproduce the original gap. B's local slice 28 is Unknown while A has a
bound worker. Open A's view from the paired laptop and phone and see the
desktop worker and phase. Then run a bound worker only on B and verify
all three views show the laptop. Add A's concurrent worker and replay B's
report. Expect two workers, two labels and one slice. Disconnect B,
keep A's worker, then remove A's evidence and expect Unknown. Reset B's
slice and report a CI wait. Verify the pre-reset worker stays retired,
an independent A worker stays visible and the wait expires offline. Exercise
different concurrent phases, a remote finish with a lingering local sample,
sleep, skew, automatic reconnect with browsers closed, selective revocation,
stale browser views, missing plans, legacy bindings without a verified host
and local-only operation. No disconnect or missing sample implies success.

Test A on a divergent branch with an old or missing index, only nested
mockups and no readable plans, or an unknown slice. Check visibility and
reattachment with and without a verified local Git fallback. This slice
neither requires nor changes that fallback.

## Considered and set aside

- A lightweight sender avoids B's unused web interface. Automatic reconnect
  would need another background process, startup management and a new
  exception to live-server-only sampling. Reusing both servers keeps one
  sampler and one startup mechanism per PC at the cost of running B's server.
- Linked T3 discovery is available to agents. The live reader lacks that
  access, and thread metadata cannot supply original assignment bindings.
- A central service adds another place to store and secure activity. One
  receiving PC already serves both requested views.
