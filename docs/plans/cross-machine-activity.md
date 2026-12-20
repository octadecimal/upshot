# Cross-machine activity

**Status:** proposed

Requested Dec 20, 2026. Merging this plan authorizes no build, host
changes or deployment.

[Planning index](../plans.md)

**Goal** See both machines' work on the desktop, laptop or phone, including
two workers on the same slice. Manage sharing and choose the desktop or a
private VPS to host the combined view from Settings → Machines. Prepare
the existing shared VPS and verify that it can safely run the receiver.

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
4. Also support a VPS as the master server for both computers
   (user, Dec 20, 2026). Keep the desktop option.
5. Use Settings → Machines for routine administration. Add or remove
   machines, generate pairing codes, check health and last contact, manage
   project access, select a plan source and switch hosts (user, Dec 20, 2026).
6. Include setting up the existing shared VPS. Use a dedicated service
   account, resource limits and private Tailscale access. Check capacity
   at peak load before deployment (user, Dec 20, 2026).

## Proposed approach

| Mode | Activity | Where to open the dashboard | Plan source |
| --- | --- | --- | --- |
| Standalone (default) | Local only | Each PC's usual dashboard | That PC's checkout |
| Desktop receiver | Laptop sends to desktop, which adds its local work | Desktop locally, laptop and phone paired to desktop | Desktop's checkout |
| VPS receiver | Desktop and laptop each send directly to one headless Linux server | Each browser and phone paired separately to the VPS | Optional structured summary from one approved PC per project |

Use one receiver at a time. A sender's local dashboard still shows only
its own work. Keep the PC servers running without open browsers, reusing
optional Windows start at login. Losing a sender leaves the other visible.
Losing the receiver leaves local dashboards usable until it comes back.
There is no failover, forwarding or backlog.

Enable [device access](../work-dashboard.md) separately on the receiver.
Use its owner-only Tailscale Serve listener for private HTTPS on the same
tailnet. Browser pairing never authorizes export or vice versa.
Neither changes registrations, login, readers, hooks or Serve settings.
Leave Git plan selection and upstream fallback untouched. Add Machines
beside Devices using its existing layout and interaction patterns. No mockup
has been approved. Keep administration off the device listener. No routing,
task control, remote inbox or history sync.

Slices 1 and 2 can start together with fixtures. Slice 3 connects them
for desktop hosting. Then Slice 6 (PC settings) and Slice 4 (VPS hosting)
can start together. After Slice 4, Slice 5 (optional summaries) and Slice 8
(systemd integration) can start together. Slice 7 joins Slices 5 and 6 for
VPS administration. Keep the CLI for setup and recovery.
Each slice updates [privacy](../../PRIVACY.md) and its date
for its changes. Document setup, failure states and removal in the dashboard
guide. For all slice tests use synthetic homes and clocks and stub all
off-machine requests, Tailscale and browser launches. Keep real host work
outside builds, CI and releases. It has its own [setup milestone](#shared-vps-setup).

## Slices

### Slice 1: Identify the work and its machine

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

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
- Give every participant one canonical encoding and shared test vectors.
  Use the receiver's project correlation key for digests with separate
  tags and length-prefixed UTF-8 fields for assignment (run, task, attempt), T3
  attempt (existing thread/run digest) and execution environment. Compare
  environment separately so legacy records can still match uniquely.
- For a legacy assignment with an exact slice binding, keep its verified
  phase even if the machine is unknown. A unique exact T3 attempt match
  against a verified local run can establish the worker's machine. Otherwise
  show which PC reported it and leave execution unknown.
- For one hour after a started assignment expires, its coordinator may
  still send the verified binding alone, even without a local sample.
  Include only opaque match keys, reference, role and original evidence
  time. Stop on reset, terminal state or revocation. Only an exact current
  sample can use this context. Count that sample once and label its phase
  “last reported”. The binding never renews activity or sets a current phase.
- Bind only a verified assignment with the original task, attempt and exact
  `plan/id`. For planning without a slice, allow an explicit plan key. Leave
  missing bindings at project level and unknown execution hosts unattributed.
  Never infer either from a title, path, branch, PR or plan status.
- Read coordinator transitions separately from assignments. Before the
  local projection flattens resets by slice, group evidence by owning
  coordinator run and slice and apply resets within that group. Include
  only the slice key, opaque coordinator run key, latest effective state
  and time, plus the last effective reset time even after another event.
  A wait never refreshes assignment evidence.
- Use a strict versioned allowlist of grant ID, opaque correlation
  keys, execution source, role, state, plan or slice key, original evidence
  times, coordinator transitions and read health. Distinguish current work,
  binding-only records and suppression records for finished attempts.
  Drop messages, titles, paths, Git URLs, raw IDs, credentials,
  logs, notes, quotas and plan text.
  Never forward received work. Keep session evidence separate.

**Verify** Start with paired fixtures for a bound worker and an identical
branch without a binding. Exercise coordinator and worker on different
machines, stale bindings, retries, unbound sessions and malformed records.
Check matching keys across PCs in one approved project, isolation across
projects and receivers, exact wire fields and absence of seeded private strings.

### Slice 2: Remember a machine and its approved projects

- **Status:** in progress
- **Merge:** on green

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Establish a revocable, one-way channel for Decisions 1 and 2.
This slice owns local commands, private storage, listener access and
transport. Here A is the desktop receiver and B is the laptop sender.
Test with fixture payloads before connecting the activity reader.

**Changes for members** Pair the PCs once, name them distinctly and approve
one or more projects on both. Check status, add another project by mutual
approval or revoke any project or the whole relationship from either PC.
New registrations stay private. No repeated pairing after normal restarts.

- Persist one role per installation. Reject simultaneous sending and
  receiving or a second destination even for different projects. Require
  local revocation before switching. List expected senders per project,
  including pending and offline ones. Revocation removes that sender from
  the expected set without affecting other grants.
- Define a receiver project by ID, generation and origin fingerprint.
  Resolve it from a PC registration here, with an explicit receiver record
  in Slice 4. A sender always uses a registration. Resolve one Git common
  directory per registration. Use `origin`'s sole fetch URL, ignoring
  other remotes. Match a fingerprint
  of lowercase host and case-preserved repository path across standard
  SSH and HTTPS forms, stripping credentials and a trailing `.git`.
  Reject missing, ambiguous or unequal identities, including forks. Bind
  the grant to both selections and that identity. Recheck before sending
  and accepting. Worktrees share one identity. For aliases or renames,
  explain the mismatch locally and require matching origins and reapproval.
- Bind each registration to a private random generation. The registry
  writer creates a fresh one on every new registration, even when the
  server is down and the path yields the same project ID. Preserve it on
  ordinary updates. Initialize legacy entries at approval. A missing or
  changed generation invalidates an existing grant before it can resume.
- A issues a short-lived, single-use invitation with its exact HTTPS origin,
  public identity and random secret. Transfer privately to B's hidden
  prompt or masked Machines field (Slice 6), outside chat, URLs, arguments
  and logs. Verify TLS and A's installation proof. Confirm the peer
  identities and matching project fingerprints locally on both PCs
  before sending any activity.
- Before sending a fingerprint, explain that a guessed repository name
  can be checked against it. Show the destination, fields, retention and
  audience, including paired devices and possible access by host admins
  or the hosting provider. Approve export separately from local `t3-sync`.
  Offer T3 samples only with both permissions. Bind the project's environment
  digest to the authenticated sender only when its local reader verifies
  its target. With sampling off or outside T3, share approved assignment
  reports without inferring execution from the reporting PC.
- Store pinned identities, direction, labels and individual grants atomically
  in the app's private storage on both PCs. Keep private keys local. Discard
  invitation secrets after pairing. Keep authentication, encryption and
  revocation independent per sender and project grant. Fail closed on unsafe
  or damaged state. Hold activity and session keys in memory only.
  Use an established authenticated encryption protocol for reports so a
  displaced proxy cannot read them.
- Generate one random correlation key per receiver project generation.
  Deliver it only inside each approved grant's protected channel, keeping
  sender copies in memory. This lets the receiver compare exact attempts
  across grants. The key grants no authority to publish, read reports or
  impersonate another sender. Scope all joins to that generation. Destroy
  the key when the project is removed.
- Add explicit sender access to the device listener's route filter and
  HTTP checks for pairing, authentication and write-only reporting. Retain
  owner, origin and host checks. Accept only that project's grant. Browser,
  phone and command tokens grant no publishing rights. Limit status in
  authenticated acknowledgements to the sender's own grant, scoped to its
  peer, project and generation. No dashboard reads or control. Reserve
  peer lists and other grants for the receiver owner.
  Restrict B to the verified tailnet origin on port 8443 and
  fixed paths. Refuse redirects, public exposure and changed identities.
  Bound request size, rate, time and retries. Isolate sessions, sequences,
  rate limits and latest reports by project and authenticated sender.
  Permit `node:https` only in one additional sender module in
  `app/build/boundaries.ts`. Keep the outbound global bans in
  `app/eslint.config.ts` and extend the boundary, HTTP and device tests.
- On startup and after outages, retry with bounded backoff. Require fresh
  mutual proof of pinned keys and current grants before sharing. Authenticate
  supported versions and capabilities together. Select the highest common
  supported version per feed. Without one, stop that feed, show “update
  required” on both ends and never fall back to weaker checks. Bind each
  report to a fresh session, grant generation and increasing sequence.
  Reject replay across reconnects. Send fresh snapshots only, never a backlog.
  Temporary outages pause sharing. Changed peer keys require new pairing.
- Commit revocation locally even while offline. Cancel sends and clear
  affected rows immediately on the revoking PC. Check current grants again
  before applying in-flight work. Persist pending notifications only for
  this installation's own revocations until acknowledged by the pinned
  peer. Retry on contact without restoring export rights.
  Unregistering or changing repository identity invalidates that project's
  grant. Persist revocations across restart and re-registration. Restoring
  access requires explicit fresh approval.
- Exclude private dashboard state from clones and images. A restored
  backup can roll back revocations undetectably. Provide an offline reset
  before reconnecting a restored host. Rotate installation identity and
  project generations, discard grants, keys, sessions and device pairings,
  revoke old trust on peers and require new approvals.

**Verify** Stub every off-machine call. Test wrong owner, origin, key,
project, version and audience, reused invitations, replay, oversize input,
timeouts and damaged storage. Restart both PCs and replay the last session.
Test SSH against HTTPS, multiple remotes and clones, aliases and renames.
Stop each server in turn, remove and re-register the same path offline,
then restart. The old approval must fail even with an identical project ID.
Revoke one of two projects offline and during a send, then revoke the peer.
Test mixed versions, a second destination, conflicting roles and offline
reset after restore. Prove only still-approved projects resume and disabled
sharing sends nothing.
Add no listener, Serve rule or privileges for a paired phone.

### Slice 3: Combine live work on PC and paired devices

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 1, Slice 2

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** For Decisions 1 to 3, connect the laptop (B) to the desktop
(A). Extract a common merge function for validated reports and use it in
`Snapshots` beside the local projection. This needs both the evidence
contract and authenticated channel. Own the shared project view and client.

**Changes for members** Running identifies each worker's machine. Existing
plan and slice details list every active machine, including when one task
is folded into its slice. A disconnected source shows its last contact.
Label a sender's own view “Local only” and link to the verified receiver's
HTTPS origin without credentials. Hide the link when trust is lost.

- Reuse each server's own local reports and already consented T3 samples.
  Preserve Windows target checks, zero messages, cancellation and waiting
  parent exclusions. Never poll linked targets or start a second sampler.
- Keep one project and plan tree on A. If A cannot read a plan or resolve
  a slice, keep B's verified work and machine label in project-level Running
  and counts. Extend the shared section and overview to carry activity even
  when local projection returns only an unavailable reason. Never show idle
  or invent a plan. Show unresolved waits separately at project level with
  source and reference. They never count as running. On exact resolution,
  attach each row once without changing its expiry or count.
- Derive reporter labels from authenticated identities. Match execution
  to a unique verified environment or exact local run using Slice 1's keys.
  Fold duplicate samples into the assignment once. Conflicting bindings
  stay unverified. Unmatched sessions never drive a slice phase.
- Scope waits and resets to project, source, owning run and slice. A reset
  retires that group's older evidence even after a later wait. Withdraw waits
  on resume, omission, expiry or revocation. Only a resolved slice can
  supply closed or merged precedence. For open slices apply `stageOf`
  within each group. Show running
  phases in implementation, review, planning order ahead of another group's
  wait. Keep each worker's phase and each outstanding wait visible.
- Bind assignment ownership to the authenticated reporting installation
  and coordinator run. Only its verified terminal retires that assignment.
  Send only matching keys and end time while older evidence could still
  count (at most one hour from completion). Retain those suppression records
  in memory through ordinary omissions and disconnects until that deadline,
  clearing them on revocation. Suppress only the exact bound attempt and
  its uniquely matched lingering samples across sources. A conflicting
  ownership claim cannot cancel another worker. Never suppress a retry or
  let a sample or expired binding assert completion.
- Send a full snapshot every 20 seconds per project. Merge the latest
  snapshot per sender with independent expiry. Withdraw omitted rows
  without inferring completion. Distinguish a reported read failure from
  lost contact. Coverage stays incomplete until every expected source
  has a fresh, complete read. Keep received data out of observations and
  `ActivityLog`.
- Bound clock skew to five seconds at authentication and refresh. Reject
  larger skew, future evidence beyond tolerance or reports over a minute
  old. Age evidence from its source time, counting transit conservatively.
  Expire at the earlier of its original deadline and one minute without
  contact. Use monotonic elapsed time and recheck on wake or clock jumps.
  Repeated delivery never renews evidence. Recompute counts and coverage
  on expiry even during a stalled rebuild. A disconnected browser must
  stop showing expired work as current before reconnecting.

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
Drop one send within a minute and verify still-current work remains visible.
Let A's assignment expire while B samples its run. Check the label, then
remove the match or age out the binding and expect an unbound session.

Test A on a divergent branch with an old or missing index, only nested
mockups and no readable plans, or an unknown slice. Check visibility and
reattachment of workers and waits with and without a local Git fallback.
This slice neither requires nor changes that fallback.

### Slice 4: Host the combined view on a private VPS

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 3

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Run the same merge and live view without a local project
reader (Decisions 1, 2 and 4). This slice owns the receiver mode, headless
administration and multiple simultaneous senders.

**Changes for members** Choose a trusted Linux VPS instead of keeping the
desktop online. Both PCs can report even when nobody is viewing. Pair
each browser to the VPS for a read-only view. Running works immediately
with project labels and reported references, even without a plan tree.

- Add an explicit foreground receiver command for a dedicated unprivileged
  account with its own private home. Document installing and upgrading
  the packaged build without a checkout or agent harness, checking versions,
  restart, status, stop and removal. Slice 8 supplies unattended startup.
  Reuse the instance lock, private identity, database and clean shutdown.
  Refuse conflicting modes. Start a receiver core with `SectionStore` and the Slice 3
  merge function instead of `openDataCore`. Never scan checkouts, run Git,
  require repository credentials, poll T3, start quota readers or open a
  browser. Exclude inbox, startup, plan text and all general PC settings.
  Slice 7 adds only a restricted loopback administration page. Allow a
  stable operator-selected loopback port. Fail on collision without
  silently switching ports.
- Require an untagged VPS signed in under the same Tailscale owner as the
  senders and viewers. Preserve Serve preview and confirmation, login,
  HTTPS name, proxy target and self-probe checks. Stop setup on a wrong or
  missing owner, tagged node, Funnel, public exposure or collision. Never
  retag, change node ownership or replace another service's configuration.
  Keep both listeners on loopback and out of public proxies.
- Add an explicit VPS mode for an operator-managed
  [Serve rule](https://tailscale.com/docs/reference/tailscale-cli/serve).
  Use a separate VPS schema to validate and persist the external rule.
  On every start require the inherited systemd listening socket to match
  the configured privileged port on `127.0.0.1`, distinct from admin.
  Keep PC rules restricted to ports 30000–32767 in `devices/access.ts`.
  Preview the exact mapping to that socket while 8443 is free.
  An administrator rechecks availability and applies only that rule.
  Confirm and pin the expected owner, name and target after a fresh
  inspection and successful self-probe.
  Never adopt an unexplained rule. The receiver only reads status. Recheck
  on restart and periodically. Denied reads, drift or failed proof close
  access and streams. On disable, persist the local block immediately and
  report any outstanding operator cleanup. Never write or retry deleting
  an external rule. Leave PC behavior unchanged.
- At setup, explain that other processes on the VPS may also reach tailnet
  services as its owner. Require acknowledgement and review of outbound
  restrictions before enabling access. Leave network policy unchanged.
  Surface node key expiry when known, loss of login and failed reachability
  checks. Document reauthentication and rechecking owner and Serve before
  resuming. Never disable key expiry automatically.
- Until Slice 7, administer the VPS only from a private terminal using
  authenticated loopback commands. Extend the CLI beyond phone on,
  off and status to issue or cancel a one-use browser code and list or
  revoke devices via `Pairing`. Keep its expiry, attempt limits and session
  invalidation. Print codes only to an interactive terminal. Use
  separate Slice 2 invitations and commands for sender grants. Only the
  device listener accepts paired viewers and authenticated reports.
- Implement Slice 2's explicit receiver project. Confirm a local label
  and the first sender's origin fingerprint on both ends.
  Store a random project ID, fresh generation and pinned
  fingerprint. Each additional sender independently confirms the same
  fingerprint and passes Slice 2's local registration checks. Bind each
  grant to both generations, pinned identities and project. Validate on
  every exchange. Reject label-only matches, duplicate identities and
  forks. Removing and recreating a project invalidates all old grants.
- Serialize updates to the combined section and overview. A late
  rebuild cannot restore revoked rows or
  overwrite another sender's snapshot. Clear only the removed grant's
  contributions and recompute joins, counts and coverage. After restart
  show unknown coverage until fresh evidence arrives from each source.
- To change receivers, disable old exports locally and revoke previous
  grants and viewer access at the old receiver when reachable. List the
  expected senders at the destination before accepting activity, then pair
  and approve afresh. Never copy secrets or redirect exports.
  Document offline expiry. Viewer cleanup at the old receiver is manual.
  Neither a sender nor the new receiver can verify it. Roll back the same way.

**Verify** With three synthetic homes, no repository on the VPS and
program spies, pair two PC browsers and a phone from a terminal. Check
forbidden routes, wrong owner, tagged node, proxy drift, code reuse,
revoked open streams and restart without a login session. Report two
workers concurrently, then one coordinator on desktop and its exact
laptop sample in both arrival orders. Expect two workers in the first case
and one attributed to laptop in the second. Race waits, resets, terminal
reports, retries and independent disconnects. Revoke one sender mid-send,
recreate a project and switch receivers both ways. Pause halfway and
check the missing PC and incomplete count. Simulate node key expiry,
reauthentication, a rolling upgrade and a shared host with occupied ports
or Funnel enabled. Test the external rule through confirmation, interrupted
setup, lost permissions, disable and restart with no Serve writes. Reject
an unexpected socket, admin target or VPS rule loaded on a PC. Check
other services stay unchanged.
Check old credentials fail, unaffected grants survive and standalone
operation is unchanged.

### Slice 5: Show optional plan summaries on the VPS

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 4

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Add a plan and slice tree to a receiver project without a
checkout, using the existing PC plan reader and VPS grants (Decisions 1
and 4). This slice owns summary consent, validation and presentation.

**Changes for members** Choose one approved PC per project to supply
plan status. See the source and last successful read. Keep seeing live work
when the source sleeps or when sharing plan summaries is off.

- Leave summaries off by default. Repeat Slice 2's disclosure for these
  fields before separate approval on the source and VPS. Bind permission
  to one active activity grant and a fresh summary generation. Refuse a
  competing source. To switch, atomically retire the old generation and
  clear its data before accepting a newly approved source. Never elect an
  alternate from traffic or combine partial trees from different senders.
  Extend Slice 2's authenticated acknowledgement only with that grant's
  own selection status and summary generation. Never identify another source
  to a sender.
- Send a strict versioned snapshot of the selected default plan set.
  Allow only bounded plan keys and slice IDs, their enumerated states,
  read time, coverage and an opaque revision of these fields. Never send
  titles, Markdown, descriptions, branch names, links, logs, repository
  paths, PR details or worktree versions. Validate references, uniqueness,
  count, bytes, generation, sequence and times. Respect the listener's
  64 KiB body limit including envelope. Send summaries separately so an
  oversize or invalid tree cannot interrupt activity. Reject partial trees.
- Hold one complete tree in memory. Publish it atomically using a compact
  shared view keyed by references. Label rows with their keys, omit text,
  comments and unavailable actions, and attach work only on exact matches.
  Plan status alone never creates a worker or proves a phase.
- While enabled, schedule a fresh source read every 20 seconds, bypassing
  the one-minute snapshot cache. Apply Slice 3's clock checks
  and expire the tree one minute from the successful source read. Neither
  activity nor retries renew it. A lost send leaves the deadline intact.
  On explicit read failure, missing index, withdrawal, expiry or restart,
  show unavailable or stale coverage and move live rows
  to project level. A valid empty read clears the tree. On summary revoke
  from either end, grant loss or reassignment, clear it and reject delayed
  updates under the old generation. Apply offline revocation as in Slice 2.

**Verify** Exercise different plans on the two PCs, disabled sharing,
concurrent source offers, reassignment during a send, a lost update followed
by recovery before expiry, explicit read failure, expiry with continuing
activity, an unreadable or oversized plan set, a deleted slice and exact
reattachment after recovery. Check summary-only revocation leaves activity
intact and project removal clears both. Seed private text in every excluded
field and inspect wire payloads, logs, storage and browser sections.

### Slice 6: Manage PC sharing in Settings → Machines

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 3

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Add PC owner routes and a Machines page for Decision 5 using
the CLI's grant services and Slice 3's live connection and read health.

**Changes for members** Pair computers and manage their projects in
Settings. See the last authenticated contact even when nobody is working.

- Require an authenticated local PC session. Choose standalone, host on
  this desktop or send to a receiver. Link to device access setup. Reuse
  Devices' pairing and confirmation patterns. Generate or cancel an expiring
  machine code on the receiver and enter it on the sender. Confirm identities
  and add projects now or later with Slice 2's disclosure and dual approval.
- List peers only on the receiver. Show the sender its destination and
  own grants using Slice 2's acknowledgements. Identify pending approvals
  and who must act. Show connection health including first contact pending,
  connected, retrying, offline, update required and lost trust.
  Distinguish failed reads from idle work. Explain expired codes, identity
  mismatches and safe retries. Reload after conflicts or uncertain writes.
- Let either end revoke one grant or the machine offline. Name affected
  projects in the confirmation. Warn that paired browsers retain access
  and link to Devices on the receiver for separate removal. On the sender,
  explain where to do this. Show pending local revocations across restarts.
- For this page and Slice 7, keep admin data out of shared views. Deliver
  codes only in direct, non-cacheable responses. Keep all new UI secrets
  out of streams, URLs, logs, browser storage and offline caches. Mask
  input and clear codes on hide, use, cancellation, expiry or navigation.

**Verify** Start pairing in the CLI and finish in the UI and vice versa.
Withhold one approval, race two tabs and a CLI edit, revoke offline and
restart. Confirm the viewer still works until separately removed. Check
code clearing, storage and streams, denied routes and sender isolation.
Exercise keyboard navigation, dialog focus, screen-reader status and errors,
non-color health labels and narrow screens.

### Slice 7: Manage VPS hosting and plan sources

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 5, Slice 6

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Extend Slice 6's Machines controls with Slice 5's source
permissions and a restricted VPS admin session (Decisions 4 and 5).

**Changes for members** Manage the headless receiver from a trusted PC
over SSH. Choose which PC supplies each plan tree or leave summaries off.

- On the VPS, reuse the CLI's sender, grant and separate viewer controls.
  Link to viewer removal from the sender removal warning.
  Show summary freshness and affected summaries on removal. Offer one
  approved PC per project with separate consent on both ends. Show senders
  only their own selection status. Desktop hosting uses its checkout.
- Guide host changes and rollback at each installation through Slice 4's
  fresh approvals and viewer pairing. Show missing sources and only local
  pending revocations. Prompt for manual viewer cleanup at the old host
  without claiming success. Never enable a second destination.
- Allow only the admin page and assets, proof, ticket exchange, session
  checks, sign-out, Machines and viewer management on VPS loopback for the
  UI. Authenticate commands separately. No admin rights for paired browsers,
  phones or senders. Keep exact Host and Origin checks and reject proxy headers.
- Document an [SSH local forward](https://man.openbsd.org/ssh.1#L) binding
  `127.0.0.1` at both ends on the same configured port. Verify the SSH host
  key and require a successful exclusive local bind with
  [`ExitOnForwardFailure=yes`](https://man.openbsd.org/ssh_config.5#ExitOnForwardFailure)
  before opening a fresh private browser session. Trust the verified
  tunnel and bind, never the page alone. On collision, stop and choose
  a free port at both ends or use the CLI.
- Before issuing a ticket the authenticated VPS CLI verifies the live
  receiver's identity, run and port. Display a high-entropy, single-use
  30-second ticket only in the private terminal. Rate-limit issuance and
  exchange. Enter it in the masked field for a short-lived, memory-only
  session bound to that run. Never send the command key to the browser or
  reuse a PC sign-in. Clear access on sign-out, expiry, restart or lost
  connection. Require fresh sign-in to reconnect.

**Verify** Repeat Slice 6's access, secret and accessibility checks. Switch
sources, inspect acknowledgements for peer leaks, interrupt a host change
and resume with the old host offline. Stub SSH and test wrong keys, busy
or reused ports, changed runs, expired or replayed tickets, throttling,
tunnel loss and a preexisting PC sign-in. Check every forbidden route
directly on both listeners.

### Slice 8: Prepare an isolated systemd service

- **Status:** in progress
- **Merge:** on green
- **Depends on:** Slice 4

Picked for a build from merged Plan PR https://github.com/octadecimal/upshot/pull/299 (513cfacb47c4da4ab3aae8747246a103639917e7) on 2026-12-20.

**Outcome** Deliver reusable Linux setup files and a tested installation
and rollback procedure for Decisions 4 and 6. The units need Slice 4's
packaged foreground command, admin port and device socket contract.

**Changes for members** Operators can prepare a shared host, check the
receiver's resource budget and later start it without a login session.

- Supply reviewable systemd service and socket units and repeatable account
  and directory setup. Stage them disabled. Refuse conflicting users,
  paths, ports or units. Use a dedicated non-login account with its own
  private home matching the account database and `HOME`. Run admin commands
  as that user. Keep code, units and a verified, versioned Node runtime
  administrator-owned. Follow the [requirements](../../README.md#requirements)
  without changing global tools. Isolate writable state and keep credentials
  and private data out of logs, examples and other accounts.
- Give the account no sudo, Tailscale operator rights or access to other
  apps' secrets. Have systemd bind the loopback device socket on a dedicated
  privileged port. Verify unprivileged processes cannot bind it even with
  the socket closed. Reject unsafe host settings without changing them.
- On withdrawal, failed activation or restart exhaustion, persistently
  block both units from starting, stop them and verify no reactivation.
  The operator removes only the exact recorded mapping and verifies its
  removal. If cleanup is uncertain, keep the port dedicated and the units
  blocked pending operator review. Never reset Serve or remove a changed rule.
- Roll back code and units only. Preserve current private state, including
  revocations. If incompatible, stay offline until a compatible build or
  Slice 2's explicit offline reset and fresh pairing. Never restore old grants.
- Set and verify effective
  [resource limits](https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html)
  for CPU, memory and tasks. Bound restarts, state and log growth. Measure
  idle, startup and peak demand with two synthetic senders, reconnects
  and concurrent viewers. Record the workload, results, chosen limits and
  safety margin. Include disk space for upgrades and rollback.

**Verify** On disposable Linux with systemd, test install twice, partial
failure, missing runtime, occupied ports, permission failures and ineffective
limits. Exercise boot, crash, restart exhaustion, upgrade, compatible and
incompatible rollback and removal with the packaged receiver. Check account
isolation, identity continuity and rejection of revoked credentials.
With a residual rule and closed socket, test a
competing unprivileged bind and verify blocked units stay down through
traffic and reboot. Leave unrelated services and rules intact.

## Shared VPS setup

The VPS operator owns this milestone. Host setup is not authorized yet.
After Slice 8 and explicit setup approval, prepare the existing VPS.
Record acceptance or rollback privately with the host identity, changes
and measurements. Slice and plan completion do not establish host readiness.

1. Recheck the observed 2 vCPUs, 4 GB RAM, missing Node runtime, untagged
   same-owner login and free Serve port. Verify host identity, trust,
   outbound policy, both loopback ports, HTTPS and account isolation.
   Leave existing apps, deployments, proxies, firewall and tailnet policy
   untouched.
2. Before measuring, record a representative observation window, numeric
   CPU, memory and disk reserves, and rollback thresholds for resource
   pressure and app health. Observe normal overlapping production and
   development deployments. If they do not overlap, add both incremental
   peaks to a common busy baseline. Never trigger deployments or stress
   the shared host.
3. Measure the exact candidate under Slice 8's limits on comparable
   disposable Linux. For each resource require
   `existing peak + receiver budget + reserve ≤ usable capacity`.
   Budget at least the measured peaks and the enforced CPU and memory
   caps. Include bounded state and logs, runtime, upgrades and rollback
   in the disk budget. Require healthy apps
   within thresholds. Repeat affected checks when the build, limits,
   workload or host changes. If evidence is missing or any check fails,
   stop before changes and retain desktop hosting.
4. Apply Slice 8's account, private directories, runtime and disabled units.
   Verify ownership, permissions, runtime and unit configuration. Run only
   read-only Tailscale and Serve status checks in a temporary unit with
   the same account, home and sandbox, no listener and no extra privileges.
   Remove the test unit and record the results and capacity decision.
   Accept only with existing services healthy and no new listener or mapping.
   On failure undo only setup-owned changes, preserving private state.

**Deployment requires separate approval** for the exact receiver build and
passing capacity check. Recheck conditions, install and start the receiver,
confirm the private mapping and prove owner-only access, restart recovery
and effective limits before pairing real clients. Monitor both workloads.
On a threshold breach or failed check, disable access, follow Slice 8's
withdrawal and rollback procedure and recheck existing services. Use
Slice 4's host switch procedure to return to desktop hosting.

## Considered and set aside

- A lightweight sender avoids B's unused web interface. Automatic reconnect
  would need another background process, startup management and a new
  exception to live-server-only sampling. Reusing both servers keeps one
  sampler and one startup mechanism per PC at the cost of running B's server.
- Linked T3 discovery is available to agents. The live reader lacks that
  access, and thread metadata cannot supply original assignment bindings.
- Mirroring repositories on the VPS would require Git access and another
  plan selection policy. A summary exposes less data but cannot show plan
  text and expires when its source goes offline.
