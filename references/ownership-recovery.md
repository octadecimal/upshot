# Recover assignment ownership

Use this procedure after an interruption, on a planned pause or transfer, and
when a live session and its saved checkpoint disagree. Follow it separately
for each affected task. Continue independent work whose owner, revision and
authority are established.

## Collect current evidence

1. Find the current task and attempt in the [assignment ledger](routed-assignments.md#track-the-attempt).
   Ask the originating harness for the live child status and reconcile the
   recorded attempt with `reconcileAssignment`. A timeout, missing thread,
   exhausted allowance or expired reservation leaves the status unresolved.
   Wait for confirmed termination of the outgoing writer and its child
   before assigning another writer. If the child is still running and its
   handle is usable, reconnect through its recorded route.
2. Confirm repository, branch, exact HEAD, staged and unstaged edits and
   untracked task files in the actual worktree. Fingerprint the paths and
   contents of the dirty state, including staged content, using the same
   method on both ends of a transfer. Preserve all edits and confirm any
   intentional relocation before proceeding. Look up the existing PR by
   branch and verify its identity, head and current state before reusing it
   or deciding whether a new one is needed. Confirm relevant processes and
   their identity using the [delivery checkpoint](delivery-checkpoint.md#resume-from-evidence).
3. Check the user's original instructions and subsequent decisions in their
   original channels. Confirm that the proposed owner, operation, scope,
   revision, destination and restrictions are covered. Confirm all routing
   pins, spending limits, local-only restrictions and separate approvals for
   reviews, publication and merge. If the original authority cannot be
   established, pause only the affected action. Confirm ownership in step 1
   even when permission is clear, and confirm permission here even when
   ownership is clear.
4. Read the linked [design checkpoint](design-checkpoint.md#resume-and-hand-off)
   and recover its exact pending question and next action. Confirm accepted
   choices against their recorded approval source and exact study revision.
   Reuse tests and approvals only after checking their original evidence and
   the current revision under [delivery authority](ci-completion.md#delivery-authority).
   For example, a draft study or a tested PR head from an older revision
   cannot authorize the current one.

Save the delivery checkpoint at decisions, approvals, task boundaries,
interruptions and handoffs. Record the ownership token with the current
assignment, dirty fingerprint, PR and design evidence. Keep design decisions
and test results in their existing records. A pause saves work in place.
Stop the outgoing writer and reconcile its child before somebody else resumes.

## Use the local ledger

Import `openOwnershipLedger(gitCommonDir)` from
`tools/routing/recovery.mjs` in the installed plugin. Pass the canonical
directory printed by `git rev-parse --path-format=absolute --git-common-dir`.
All worktrees of that repository on the same machine share one ledger there.
This is a private, local filesystem contract for cooperating callers. Use
a filesystem that supports atomic hard-link creation. Keep the history and
the ledger identity intact. Give each new owner a fresh opaque session
identifier and each assignment a task ID unique within the ledger.
Opening a ledger can create local files. When writes are excluded, keep the
current evidence in chat and defer any ownership claim.

- Read `ledger.read(assignment.id)` before each new batch of edits or Git
  mutations. Use `ledger.change(command)` for each ownership transition.
  Pass the latest token as `expected`, or `null` if the task has no record.
  Competing claims from the same token can yield one winner. On a stale
  token, reread and reconcile. Proceed only as the active owner.
- Each command carries `operation`, `expected`, `owner`, the current
  `assignment` from the live route ledger, `live` and `authority`. The
  helper checks caller observations and coordinates writes. The caller
  obtains the observations from the harness, worktree and PR host.
  `live` includes `processesReconciled: true` after those checks and
  `revision: { commit, branch, dirty, pr, design }`. Use a SHA-256
  fingerprint for `dirty`, or `null` for a confirmed clean worktree. Use
  `pr: { id, head }` and `design: { id, revision }`, with `null` when a
  category does not apply. Link the corresponding records from the delivery
  checkpoint.
- Supply `authority: { source, task, kind, scope, operation, owner,
  revision, constraints }` from the independently verified permission.
  `source` is an opaque reference to the original grant, `task` is the
  assignment ID, `scope` is the review scope ID or `null` for work, and
  `constraints` is the ordered list of applicable restrictions. Check the
  original source and later instructions on every claim. Keep the same
  restrictions through a recovery and obey any later instruction that
  withdraws authority. The ledger grants ownership for one task and never
  grants a new operation such as dispatch, spend, publish or merge.
- Use `begin` to record the original owner, with
  `live.initialOwner: { owner, attempt, source }` from the original dispatch
  or live harness evidence. The current owner may `checkpoint` or `pause`.
  A replacement uses `resume` with `live.outgoing: { owner, attempt,
  state: 'stopped', source }` after the live assignment reaches a confirmed
  terminal state. Resuming ownership preserves access to the old attempt's
  work. Use the existing selector and review rules for any later dispatch;
  if a qualifying review replacement is recorded there, pass its previous
  attempt as `live.previousAssignment` on `checkpoint`.
- A changed work revision requires a fresh reconciliation against the exact
  saved token. After accounting for the changes and preserving the old work,
  put that token in `live.reconciledFrom` and pass authority for the current
  revision. A changed review revision requires its own approved scope;
  recover the old review's evidence without applying it to the new revision.
  The ledger records no acceptance or test approval.

## Transfer to a different ledger

Separate machines or separate Git common directories have independent
ledgers. Use an explicit one-way release and the [portable handoff](../docs/portable-handoffs.md).
Creating or importing a bundle leaves each ledger unchanged.

1. The destination provides `ledger.id` and its fresh owner label, forming
   `to: { store, owner }`. At the source, pause and reconcile the outgoing
   writer and assignment. Obtain explicit release for the exact checkpoint
   and recipient. Use `release` with `to`, the verified `live.outgoing`,
   and `live.release: { source, token, to }` from the original release
   decision. Here `token` is the checkpoint being released. Wait for the
   local release to succeed before transferring; leave the record in place
   and perform no more work under that ownership.
2. Export the returned record as the selected asset `ownership.json`.
   Write exactly `JSON.stringify(released)` to that file as UTF-8. Set the
   version 1 handoff's `sourceCommit`, `taskOwnership` and `constraints` to
   the released revision, task, outgoing owner and its restrictions. Use the
   original release channel to confirm the committed release and its record
   token, destination and `ownershipReleaseDigest(released)`, separately
   from the exported bundle. Do this before going offline. A bundle copied
   before the release or without that confirmation leaves ownership held.
3. Import normally and compare the supplied evidence with the destination's
   live checkout, dirty fingerprint, PR and design revision. Reconfirm
   original authority for the receiving owner and operation. Use `accept`
   with the validated `manifest`, the parsed `released` asset and
   `live.release: { source, token, to, digest }` confirmed from the original
   channel. For acceptance, `token` is the released record's own token.
   A release is for one destination ledger and owner. Keep the destination
   history so a copy of an old release cannot reclaim the same task. For a
   return transfer, obtain a fresh release from the current owner.
