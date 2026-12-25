# Local worktree cleanup

`upshot worktrees capabilities` must report version 1, `record` in operations and
`apply: true` (bundled since Upshot 4.1.0). Keep paths, evidence and output
private; all Git checks are offline. From another checkout, run
`upshot worktrees sweep` (`--repo` for that checkout, `--parent` for a remnant
search). IDs name local paths and grant no authority.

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

For a routed owner, use [ownership recovery](../references/ownership-recovery.md):
`route` holds the assignment's `attempt` and latest ledger `token`, with revision
and grant reconciled before each operation, and the active owner after a ledger
resume. An unrouted owner uses `route: null`. For PID-based recovery include
`process` with `pid` and exact start-time string `started` from the start.

`observedAt` is Unix milliseconds and expires in five minutes. Keep exclusive
control through completion, and confirm the original instructions still allow the
action. Never designate operator data, shared caches or existing paths: the
command creates up to 16 new top-level directories (letters, digits, `_`, `-`),
an empty list covering work without generated output. Keep the returned `run`
UUID.

Later observations omit `disposable`, include `run`, set `action` to the verb and
supply current HEAD and time with the other common fields; unknown fields fail.

- `worktrees record seal` with `writersExited: true`, after verifying all writers
  stopped. An interrupted capture needs manual inspection.
- `worktrees record reopen`, with the same assurance, before another build; write
  only within the same roots, then seal again.
- `worktrees record release` before handing the tree back, with
  `writersExited: true`, `pr` (host-qualified) and `pushedHead` (the last
  confirmed push). Keep run ID, candidate ID, path and release evidence outside
  the tree.

## Apply once

Verify the merged PR on its host, fetch its base and release all consumers, with
no pending work, review, question, transfer, service or process needing the
checkout; check ownership and process identities again at each path. The command
checks local facts; the caller answers for truthful live observations, including
authority, host status and process exit. Run
`upshot worktrees sweep --apply ID` for one candidate with the common fields,
`run`, `action` `apply`, the recorded `pr` and `pushedHead`, and:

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

A successor supplies a fresh owner and attempt on full apply. Add
`previous` containing the outgoing `owner`, `attempt`, `route`, any
recorded `process`, evidence reference `source`, `childrenExited: true`
(including Git), and `state`. Use `reconciled` after a routed transfer,
`session-exited` for observed session exit, or `process-terminated` for
confirmed termination of the recorded PID and start time. A free lock
or missing session proves nothing.

On nonzero exit inspect the reported paths and Git state. Recheck the
journal owner after an interruption. Repeat with fresh observations.
A removal intent permits an unchanged subset of sealed files, and
[a stopped Git removal](#when-git-does-not-finish) an unchanged subset of the
tracked ones. Tracked files missing at any other time, a damaged registration,
changed contents, hidden index entries, unsupported Git filters or uncertain
identity require owner review. Use local filesystems with stable identities, atomic rename and
SQLite locks. Keep the Git common directory private. The local signing
key detects record corruption but cannot defend against someone controlling
that directory or a writer racing the filesystem checks. A program that swaps
a file or folder in the instant between the last check and the deletion can
still win, so something outside the checkout could be deleted. That is why
`writersExited` and `processesExited` are required.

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

A sweep names each path that it could not inspect in `issues` and goes on
with the others: a missing or replaced parent, an unreadable folder beside a
remnant, a mount beside a recorded checkout, a damaged record, or a recorded
checkout that still has its Git file but no registration. One time, entry and result limit covers all
searches. When `issues` says that a limit ended the search, sweep again with
fewer `--parent` folders.

### When Git does not finish

Once the outputs are gone, ordinary `git worktree remove` deletes the checkout.
It has a limit of one hour, which only a Git that hangs should reach, so let a
large checkout or a slow disk take its time. Each Git read of `record` and `sweep --apply` may take up to a
minute. A plain sweep and the dashboard keep their limit of three seconds.

Just before, the command records every tracked entry that it verified, with
Git's ID of each file's content. When something stops Git, repeat the same
command with fresh observations. The repeat removes what is left only if each
entry is unchanged since that record and nothing was added, and then has Git
remove the registration. It reads each file just before it removes it. The
content must be the committed one, as it is or with other line endings.
Otherwise the command refuses and names the entry.

- **Git fails.** Often another program holds a file open, or a shell stands in
  the folder. The command gives Git's message and the paths, entries and
  registration that are left. Git can have removed the registration already.
  Close the program, then repeat. Until then a repeat stops at the same file.
- **Git is killed, or reaches the hour.** The report is the same, and says so for
  the hour.
- **The command ends first,** by Ctrl+C, a closed window or a killed process. It
  reports nothing. Git can end with it or go on alone. Check that no Git process
  works on the checkout, then repeat. If Git finished, the repeat says `done`. A
  repeat that meets a working Git stops, and the next one finishes.
- **Git is killed while it removes the registration,** its last and very short
  step. A half-removed folder in `.git/worktrees` makes every command here
  refuse. Inspect it yourself.
- **An installed version before this record** stopped Git after three seconds.
  What that left needs manual inspection.

### What a refusal means

A refusal keeps the files that are left and names the reason. Fix the
evidence or inspect the path. Never edit the journal, ledger or manifest to
get past one.

- **A different pull request.** For a routed owner, a pull request in the
  assignment's recorded revision must have the same ID as `pr` and the same
  head as `pushedHead`. Use one identifier in both places, and checkpoint the
  ledger after a push. A revision without a pull request is no conflict.
- **The ownership identity file.** It holds one UUID. A file of any other
  size is refused without being read.
- **"Refresh local, host and process observations."** Observations expire in
  five minutes, also while the command works. It then unlinks nothing more.
  When the files took longer than that to read, the command says whether their
  checks are saved. Observe again, and repeat the same command with a new
  `observedAt`. Every check of ownership, Git, merge and path runs again.
  Saved checks only let the first pass skip files that look unchanged. Each of
  those is read again just before its removal, and a changed one stops the
  command. A large tree can take several calls, and each removes more of it.
  Let a call finish, because a stopped command saves nothing. One file that
  takes more than five minutes to read needs manual removal.
- **"The file system reports no reliable identity."** Recording and removal
  need an inode and a creation time for the checkout, its parent, its Git
  records and every output. Without them a new folder can look like the old
  one. A sweep still works there. Move new work to a file system that has
  both. An existing checkout follows the rules above for an installed command
  that lacks apply.
- **"Tracked symbolic link."** Apply refuses a checkout whose branch tracks a
  symbolic link, and leaves the link and its target. A run cannot clean up
  such a checkout. Inspect it, then follow the same rules for an installed
  command that lacks apply.
- **"Unexpected or changed output" after an interruption.** A repeat, also of
  `--outputs-only`, accepts only sealed files that are unchanged or gone. Find
  out who wrote anything else before you move it.
- **"Unexpected or changed output" for a link.** A target that is not valid
  Unicode, or that holds the replacement character U+FFFD, counts by its bytes.
  A run that Upshot 5.2.0 or earlier sealed with such a link stays refused.
  Inspect it, then follow the rules above for an installed command that lacks
  apply.
- **"Replaced or changed before it could be read."** A link, a pipe or another
  file took the place of a file after its check, or the file changed its size.
  Nothing in its place is read. Windows opens what a link leads to before
  the command can tell, and the command then closes it. Find out what writes
  there, then repeat. If this stopped a seal, the run needs manual inspection.
- **"Folder replaced" or "Linked directory."** Something else, such as a link,
  is in the place of a folder, or a junction names a volume or device instead
  of a drive letter. The command removes nothing through it. Find out who made
  it, then do as for a replaced file.
- **"Unexpected or changed entry" after Git was stopped.** Something wrote
  in the rest of the checkout. A tracked file that came back counts as well. Find
  out whose work it is before you move it.
- **"Not the committed content" after Git was stopped.** The file was written
  without a trace in its times, or Git converts it in a way that the command
  cannot check, such as `ident` or `working-tree-encoding`. Compare it with the
  branch. Delete it yourself if nothing in it is needed, then repeat.
- **"Another cleanup command is working in this repository."** One runs at a
  time. Wait until it ends, then repeat with fresh observations.
- **"The checkout moved to …"** Something renamed the checkout after a
  removal stopped. Repeat with the original path and the named path in
  `checked`, and with the given ID. If Git still has the checkout at its
  original path, rename it back instead. Do the same when a renamed remnant was
  renamed again: replace the second path, because `checked` holds at most two.
- **"The checkout is back at its original path."** Repeat with only that path
  in `checked`, and with the given ID.
- **"Recovery location changed."** The message names the last recorded path.
  A newer path is accepted only when nothing is left at that one. If something
  is there, find out what it is. When both are gone, repeat with the recorded
  path and its ID, and the command names a renamed remnant.
- **"Cannot rule out that the checkout moved."** The command looks only in the
  folder that held the checkout. A folder there cannot be read, is a mount, or
  has the same identity as another one. Fix that first.
- **"Outgoing attempt changed."** `previous.process` must name the recorded
  PID and start time. The same PID with another start time is another process
  and proves nothing about the owner.
