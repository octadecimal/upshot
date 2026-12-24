# Local worktree cleanup

Check `upshot worktrees capabilities` in the active installation. This
contract requires version 1, `record` in operations, and `apply: true`.
Upshot 4.1.0 ships these operations in the bundled command.
Keep paths, evidence, and command output private. All Git checks are offline.

From another checkout in the repository, run `upshot worktrees sweep`.
The optional `--repo` selects that checkout by absolute path. The default
sweep reads registered trees and looks for recorded directory identities
under their original parents. Add `--parent` for a repository-specific
remnant search. Estimates can be incomplete. IDs identify local paths
and grant no authority.

## Record one run

Pipe one JSON object to each mutating command on standard input, at most
64 KiB. Use a new observation each time. For example, before setup run
`upshot worktrees record begin` with these fields, substituting the actual
values from the sweep, assignment and authority check.

```json
{
  "action": "begin",
  "id": "<original candidate ID>",
  "tree": "<canonical absolute path>",
  "branch": "refs/heads/task",
  "head": "<full current commit ID>",
  "task": "<unique task>",
  "owner": "<owning session>",
  "attempt": "<unique attempt>",
  "route": null,
  "authority": "<original grant reference>",
  "observedAt": 0,
  "exclusive": true,
  "disposable": ["target", "node_modules"]
}
```

Use Unix milliseconds for `observedAt`. Observations expire in five
minutes. Keep exclusive control through completion. Confirm the original
instructions still allow the exact action. Never designate operator data,
shared caches or existing paths. The command creates up to 16 new top-level
directories with simple letter, digit, underscore or hyphen names. An empty
list covers work without generated output. Keep the returned `run` UUID.

For subsequent observations omit `disposable`, include `run`, change
`action` to the verb and supply current HEAD and time. The remaining
common fields still apply. Unknown fields fail validation.

- Run `worktrees record seal` with `writersExited: true` after verifying
  all writers stopped. The result counts distinct files hashed and bytes
  read. An interrupted capture requires manual inspection.
- Before another build, use `worktrees record reopen` with the same
  assurance. It checks the preceding seal. Write only within the same
  roots, then seal again.
- Before handing the tree back, run `worktrees record release` with
  `writersExited: true`, `pr` (the host-qualified PR identifier), and
  `pushedHead` (the exact last confirmed push). Retain the run ID, original
  candidate ID, path and release evidence outside the tree.

## Apply once

Verify the merged PR on its actual host, fetch its base, and release all
consumers. Confirm no pending work, review, question, transfer, service
or process needs the checkout. Check ownership and process identities
again at every affected path. The command checks the local facts. The
caller is responsible for truthful live observations, including original
authority, host status and process exit.

Run `upshot worktrees sweep --apply ID` for one current candidate. Use
the common fields, `run`, `action` set to `apply`, the recorded `pr`
and `pushedHead`, and these additional fields.

```json
{
  "mergedHead": "<exact merged PR head>",
  "merge": "<merge or squash commit>",
  "base": "refs/remotes/origin/main",
  "fetched": "<freshly fetched base tip>",
  "idle": true,
  "processesExited": true,
  "hostReleased": true,
  "treeReleased": true,
  "checked": ["<original path>"]
}
```

For a renamed remnant, a tree that only a shell still holds, a successor or a
nonzero exit, read [recovery](#recovery).

## Recovery

For a routed owner, use [ownership recovery](../references/ownership-recovery.md)
and supply `route` with the assignment's `attempt` and latest ledger
`token`. Reconcile the recorded revision and grant before each operation.
Use the active owner after a ledger resume. For an unrouted owner use
`route: null`. To support PID-based recovery, include `process` with
positive integer `pid` and exact start-time string `started` from the start.

A successor supplies a fresh owner and attempt on full apply. Add
`previous` containing the outgoing `owner`, `attempt`, `route`, any
recorded `process`, evidence reference `source`, `childrenExited: true`
(including Git), and `state`. Use `reconciled` after a routed transfer,
`session-exited` for observed session exit, or `process-terminated` for
confirmed termination of the recorded PID and start time. A free lock
or missing session proves nothing.

On nonzero exit inspect the reported paths and Git state. Recheck the
journal owner after an interruption. Repeat with fresh observations.
If Git removal times out or leaves a partially deleted checkout, inspect
the checkout and registration manually before retrying. Missing tracked
files or a damaged registration may prevent automated recovery.
A removal intent permits an unchanged subset of sealed files. Missing
tracked files, a damaged registration, changed contents, hidden index
entries, unsupported Git filters or uncertain identity require owner
review. Use local filesystems with stable identities, atomic rename and
SQLite locks. Keep the Git common directory private. The local signing
key detects record corruption but cannot defend against someone controlling
that directory or a writer racing the filesystem checks.

For a renamed remnant, append its current path to `checked` and use its
current ID on the command line. Keep the original `id` and `tree` in
the JSON. A remnant may contain only sealed disposable entries. Never
prune stale registrations or force removal to make it eligible.

If only an interactive shell retains the checkout, a separate session
in the primary checkout can use `--outputs-only` on behalf of the same
owner. Set `action` to `outputs`, omit `treeReleased` and supply
`shellOnly: true` and `directSinceCreation: true` after checking continuous
direct control of the roots and exit of all their users. This leaves the
registration and branch in place. Full apply always leaves the branch.

If the installed command lacks record or apply, report the unsupported
operations and use the preview lifecycle. For an independently verified,
fully released Git-managed checkout, use ordinary `git worktree remove`
from another checkout only after verifying exact path, branch, integration
and absence of staged, unstaged, untracked and ignored contents. Defer removal of generated
outputs and remnant recovery.
