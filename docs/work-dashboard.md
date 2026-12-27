# Work dashboard

Ask for the dashboard in chat or run `upshot dashboard`. It prints the running
build and address and opens a browser. The server stays up when you close the
tab. Reopen a bookmark while signed in, or run the command again for a fresh
sign-in. Use a computer whose other users you trust.

In these examples, `upshot` means `node <plugin-root>/tools/upshot.mjs` from
the active plugin. Keep using the repository's pinned command for `plans`.

## Dashboard views

Open **Needs you** to see questions across projects. Open a question to reply
or follow it back to chat. The wait starts when the question was first asked.
A separate change time tells you when the agent revised it. A sent reply stays
visible until the agent reads it, and you can see what the agent did afterwards.

**Running** shows verified tasks, with separate notices for partial coverage,
missing reports, reports at least an hour old, and reports that could not be
read. Old project data and disconnected views show when their data was last
known. You can see the same explanations in the desktop Running panel.

**Plans** lets you open the text and inspect
each slice. Choose List to scan states, Board to see work grouped by state,
Graph to trace dependencies or Timeline to follow the order of events. A task
can still be in progress when its slice is waiting on you.

The running total counts current started tasks, including sessions outside a
plan filter. A plus sign means coverage is incomplete. The
[version 1 active total](#active-count-snapshot-contract) also includes
reservations and pending launches. Timeline counts each slice once, even
when merged rows are hidden. Open a slice to see the age of its coordinator
report and separate queue and build times. A dash means unavailable.

A dashed bar means Queued. A verified worker start ends the queue. Amber
stripes mark an explicit wait, including an open question. Of simultaneous
tasks, Building (green) takes precedence over Reviewing (blue), then
Planning (silver). Overlap counts once toward phase durations. A gap after a
task has no implied cause. Unknown has an untimed outline. The plan start
date alone cannot establish work. Purple marks a merge.

[![Plans for the demo projects](../assets/readme/atlas-overview.png)](../assets/readme/atlas-overview.png)

[![Dependencies in a demo plan](../assets/readme/atlas-graph.png)](../assets/readme/atlas-graph.png)

See the [Timeline, Board and Insights](../README.md#see-whats-happening).
Try `upshot dashboard --demo` to explore invented projects on a separate server.
Run `upshot dashboard --demo stop` to remove that session.

Choose a receiver example with `node tools/upshot.mjs dashboard serve --demo --receiver=live`.
Open the printed link or visit `/demo` on that demo server for a fresh sign-in.
The examples are `phone` (the phone study's running work and questions),
`live` (both PCs reporting), `sleep` (one saved question),
`sleep-empty` (no open questions), `sleep-expired` (the question snapshot expired),
`lost` (disconnects after loading), `off` (sharing disabled), and
`companion` (confirmed blockers, rich plans and synthetic changes).
Stop a receiver example with `upshot dashboard --demo --receiver=CASE stop`.

Open your Companion shortcut or bookmark `/companion` on the private receiver.
The bottom tabs provide Needs you, Running, Plans and Quota on a phone.
Use the project chips to filter Running, Plans and Needs you. The receiver indicator opens connection, source and
sharing status. **Full dashboard** returns to Plans with the selected project.
Running and Needs you put confirmed blockers first. Requests name the
source and where to reply. Plans show approved details and dependencies when
available. Open **Since your last look** to catch up on shared changes and
mark those you have seen. Each browser keeps its own position for each
project. The receiver holds changes in memory for up to 24 hours.
When no source is reporting, compact Running puts an unexpired open question
before saved plans. Questions, plan summaries and quota readings show their
source and read time. Use the original PC to reply or see more detail.

### Projects inside a repository

A repository that lists projects in its planning index groups them in the
desktop picker and on **All projects**. Choose the repository to see all of its
work, or choose a project to see its plans, timeline, running work, questions and Hub.
**Not in a project** holds work whose project is unknown and plans without a
listed project. A count says **At least** when more running work could belong
there. The numbers in the top bar cover the whole dashboard.

A link can name the repository and project together. Links to a plan or slice in
another project open it there. Phone-width views show the whole repository.

On the PC, a project's Hub shows the part of the repository's timeline and
archive that belongs to it. A thread can take its project from a plan named
in the session's records or from a pull request that a slice in this repository
names. Attaching a one-off to a plan can place the work in that plan's project.
**Not in a project** shows the remaining work. The repository's Hub shows all
of it and is where you start threads. Kept and archived work remains with the
repository if a project is renamed.


## Register a project

Registration and removal require an explicit request in chat. Resolve the
requested repository to its local Git root, register it, and show the
canonical path from the result. Registration is idempotent. If a project
name is ambiguous, use its registered ID or path to select it.

```text
node <plugin-root>/tools/upshot.mjs dashboard register <repository-root> --name <label>
node <plugin-root>/tools/upshot.mjs dashboard list
node <plugin-root>/tools/upshot.mjs dashboard resolve [PATH]
node <plugin-root>/tools/upshot.mjs dashboard move <id-or-old-root> <new-root> [--confirm]
node <plugin-root>/tools/upshot.mjs dashboard remove <id-or-registered-path>
```

Only registered roots are read. `dashboard resolve [PATH]` maps a local
repository root, subdirectory, or linked Git worktree to its registered
project without mutating registrations (reporting `ambiguous: true` when
multiple registrations share the same Git common directory). Registration
information lives under `~/.upshot-dashboard/projects/`. Removing an entry
leaves the repository intact and refuses linked worktree paths that are not
themselves registered. The open page updates the list automatically.

`dashboard remove` first deletes what the Hub kept of the project on this PC: its kept
and archived items, the starts and the codes. So they do not come back when you register
the project again. It works with the dashboard running or stopped. If the dashboard's data
is in use, damaged or from a newer Upshot, it removes nothing and says why. If a page added
something during the removal that could not be deleted, the command says so and exits with
code 1. A running dashboard deletes that when it next looks.

### Move or rename a registered folder

A project keeps its ID when its folder moves, and with it the runs, history, questions
and Hub records kept for it. Nothing looks for a folder that is gone. The Hub says
that it is missing and names the command, and `dashboard list` prints the ID and the
registered folder.

1. On Windows, run `upshot dashboard stop` before you move or rename the folder.
   Windows refuses to rename a folder that a running dashboard watches.
2. Move the folder.
3. Run `upshot dashboard move <id-or-old-root> <new-root>`. It prints both folders and
   the `origin` of the new one, says what follows, and changes nothing. It exits with
   code 2.
4. If that is the same project, run it again with `--confirm`. A running dashboard
   shows the new folder at its next look, without a restart.

**Update every installed Upshot on this PC first.** After a move, version 5.2.0 or
older stops reading every project, not only this one: its Dashboard commands, activity
hooks, inbox and sharing. That lasts until it is updated.

The command refuses these folders:

- One that is not the root of a Git repository, or that is a linked worktree.
- Any new folder while the old one still holds a Git repository, because the new one is
  then a copy. Register a copy as a project of its own.
- One that is registered already, or that shares its Git folder with another registered
  project. Remove that registration first. Its project then loses its records.

After a move:

- In T3 Code, make the new folder a project too. T3 activity and the Hub's threads
  come from the T3 project that uses the registered folder.
- Run `git worktree repair` in the new folder if the repository has linked worktrees.
  If those moved too, add their new paths.
- A build code from before the move names the old folder, so its thread asks you before
  it builds.
- Sharing with another machine goes on only while `origin` is the same.

If you register another repository in the folder that a project left, it gets a random
ID, because the first project still has the one made from that path.

## Read or refresh

The live page updates when the server sees changes. When an update fails,
look for the age of the last good reading. An unknown count or quota is
different from zero. **Insights** shows recorded outcomes. **Settings** lets
you manage personal preferences and local learning without editing a project.

```text
upshot dashboard serve
upshot dashboard status
upshot dashboard sign-out
upshot dashboard stop
upshot dashboard --version
```

`serve` and `dashboard --no-open` print a private link that works once within
30 seconds. Use `serve --open` to open the browser. Keep the link out of chat
and logs. Status checks the server's identity. Sign-out ends PC browser sessions.
Stop ends the server. Opening the dashboard again normally reuses its address.
Check which build is running before using `--replace` to replace a newer one.
Use `--retry` if the command reports that it stopped trying a crashing build.

### Open the PC dashboard on a private tailnet

On the dashboard PC, run `upshot dashboard serve` and note the port `P` in
the printed sign-in link. On that PC, forward the same HTTPS port with
`tailscale serve --bg --https=<P> http://127.0.0.1:<P>`, replacing both
instances of `<P>` with that port. Use your machine's full Tailscale name.

For each sign-in, run `upshot dashboard serve` again for a fresh link. Replace
its origin with `https://<machine>.<tailnet>.ts.net:<P>` and keep the `#ticket=…`
fragment intact. The ticket works once within 30 seconds.

Anyone on the tailnet who can reach the port can open the sign-in page. The
dashboard requires a sign-in for data and writes, and checks that browser
requests come from its own page. Use Serve privately. The dashboard refuses
Tailscale Funnel requests, and its command endpoints require direct loopback
access with the local command key.

### Moving from the old page

Before opening the live dashboard or enabling startup, Upshot checks the old
server's private record. A crash can leave the record behind. If the port
refuses a connection or a different service clearly answers, startup continues.
If the old server accepts the stop, Upshot waits for both the record to disappear
and the port to refuse connections. A timeout, refusal of the stop or uncertain
answer blocks startup. Stop the old dashboard with its plugin or restart the PC
and try again. No login entry is installed on refusal.

If Upshot cannot read or validate `~/.upshot-dashboard/preview/state/server-info`,
first make sure the old server has stopped, for example by restarting the PC.
Rename that record to `server-info.old` and try again. Keep it private.
An old bookmark points at the stopped server and does not redirect.
Open the dashboard again and bookmark the new page after signing in.
Projects, history, saved preferences, capacity and learning stay in place.
There is no refresh interval or staged demo to manage.

Drop `next`. Replace `--synthetic` with `--demo`. The old spelling still works
with a notice. Replace `snapshot --stage` with `serve`, drop
`--idle-timeout-minutes` and use `--replace` for an intentional downgrade.
Move `--project`, `--observations` and `--codex-capacity` to `snapshot`.
To go back, follow [Return to 3.5](install.md#return-to-35).

### Chat without a browser

```text
upshot dashboard snapshot [--project ID_OR_ROOT] [--observations FILE | --codex-capacity FILE] [--demo] [--insights]
```

Summarize the JSON in chat. The snapshot uses local read-only Git and no other external CLI.
It reads registered projects and saved evidence. An explicit observations file
replaces publications for this read. A Codex capacity file overlays saved
readings without changing them. Only `--insights` includes personal routing and
learning. For JSON, `--demo` excludes persisted capacity and rejects `--insights`.
It still reads registered projects, so use an empty temporary home and invented
inputs for test snapshots. For an isolated browser demo use `dashboard --demo`.

### Optional features

All three start off. See [Privacy](../PRIVACY.md#the-live-dashboard) for
the programs they run, data they keep and how to turn them off.

- **Quota.** In Settings or on the PC, enable a reader only for an account
  you want to check. Choose `codex`, `claude` or `antigravity`. Use
  `upshot dashboard quota enable <provider>`, `quota status`, `quota read`
  and `quota disable <provider>`. Read prints JSON. The shorter `upshot quota`
  accepts the same commands. For Claude, say whether credits can be spent
  after a limit with `--credits on` or `--credits off`.
- **Start at login.** On Windows, run `upshot dashboard startup enable`.
  Check with `startup status` or remove the login entry with `startup disable`.
- **Phone.** With the dashboard running, use `upshot dashboard phone status`
  and `upshot dashboard phone on` on the PC. Review the Tailscale Serve command
  and its cleanup command. Confirm with `upshot dashboard phone on --confirm <local-port>`
  using the displayed local port. Use only your own private network and login.
  Pair in Devices using the address and one-time code. Phones can answer questions
  but cannot change settings. To disconnect them, preview `upshot dashboard phone off`
  and confirm with `upshot dashboard phone off --confirm <local-port>`.
  Check status again to make sure the Serve rule is gone.

## Persist provider capacity

Coordinators can still persist sanitized provider capacity locally under
`~/.upshot-dashboard/capacity/` so ordinary dashboard refreshes retain Codex,
Claude, Antigravity, and manual readings without re-supplying files every time:

```text
node <plugin-root>/tools/upshot.mjs dashboard capacity save --provider <codex|claude|antigravity|manual> FILE
node <plugin-root>/tools/upshot.mjs dashboard capacity list
node <plugin-root>/tools/upshot.mjs dashboard capacity clear [--provider <codex|claude|antigravity|manual>] [--scope SCOPE | --all]
```

`capacity save` requires an explicit `--provider` and validates each format
strictly (Codex via `codexCapacity`, Claude via `claudeRoutingEvidence`,
Antigravity via `antigravityRoutingEvidence`, and `manual` readings with
canonical provider window names: Codex `300 min` / `10080 min`, Claude
`five_hour` / `seven_day`, Antigravity `gemini` / `claude_gpt` with
`five_hour` / `weekly`; `remaining` 0–100%, optional `resetsAt > observedAt`,
`observedAt <= now`, `source: 'telemetry' | 'user'`). Account IDs, credentials,
and credit balances are stripped before writing.

Each saved record is keyed deterministically by `provider` and a SHA-256 hash
of its canonical `scope` token (`/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/`): the
`subscription` segment for Codex (`codex-chatgpt:<subscription>:<limitId>`)
and Claude (`claude-subscription:<subscription>`), the `account` segment for
Antigravity (`antigravity:<account>:<group>`), or the targeted pool's
subscription/account segment (or an opaque token) for `manual` readings. Files
older than 7 days are pruned automatically on `save` or `clear`, while readings
between 1 hour and 7 days remain visible as dated stale evidence.

Publish the exact canonical `poolIds` produced by the provider evidence helpers
(`codex-chatgpt:<subscription>:<limitId>`, `claude-subscription:<subscription>`,
`antigravity:<account>:<group>`). The snapshot normalizes only known
provider-prefix aliases (`claude:<sub>` / `claude-code:<sub>` ->
`claude-subscription:<sub>`, `codex:<sub>:<limitId>` ->
`codex-chatgpt:<sub>:<limitId>`) while keeping distinct account/subscription
segments strictly separate, deduplicating overlapping pool definitions, and
deriving human-readable provider names (`Antigravity · Gemini Models`,
`Antigravity · Claude & GPT`, `Claude subscription`, `Codex ChatGPT`) even
when a pool's balance is unknown.

## Publish assignment observations

Build, Plan, and Review coordinators publish verified updates from the
[assignment lifecycle](../references/routing-fields.md#publish-dashboard-observations)
across external routed launches, inline coordinator slice passes, frontier
planner authoring (`--kind plan`), and build- or plan-scoped cross-provider
reviews (`--kind review`) under each coordinator's single `runId`, keeping PR
and CI status separate from live assignment verification. Always run
`dashboard publish` from the active installed plugin's `tools/upshot.mjs`,
never through a repository's pinned `plans` command.

```text
node <plugin-root>/tools/upshot.mjs dashboard publish --run RUN_UUID --id TASK_ID --attempt ATTEMPT_ID --state STATE [--project ID | --project-path PATH] [--kind plan|review] [--slice PLAN/ID | --plan PLAN] [--execution-environment ID] [--t3-attempt DIGEST] [--title TEXT] [--model MODEL_ID] [--actual-model MODEL_ID] [--harness HARNESS] [--worktree PATH] [--started-at MS] [--ended-at MS] [--observed-at MS] [--rationale TEXT] [--note TEXT] [--subscription TEXT] [--pool POOL_ID]...
node <plugin-root>/tools/upshot.mjs dashboard publish --run RUN_UUID --slice PLAN/ID --report queued|dependency|ci|approval|resumed|cancelled|reset [--project ID | --project-path PATH] [--observed-at MS]
node <plugin-root>/tools/upshot.mjs dashboard publish FILE [--worktree PATH]
```

A [coordinator report](../references/routing-fields.md#publish-dashboard-observations)
takes no assignment flags. A file can include `reports`, an array of
`{ sliceRef, state, at }` transitions with the same report names and integer
epoch milliseconds no later than publication. Use `assignments: []` for
reports alone. A queue or wait survives the one-hour worker window until
ended or superseded. Each run takes ownership at its first report for the
slice. Exact retries and later updates from an earlier owner have no effect.

Single-line flag mode and positional `FILE` mode are mutually exclusive
(combining both exits `2`). In single-line flag mode, every supplied flag is
validated strictly before writing and exits `2` naming the invalid flag on any
failure: `--run` must be a lowercase UUID; `--id`, `--attempt`, `--model`,
`--actual-model`, `--harness`, and repeatable `--pool` must match the token
pattern; `--state` must be `reserved`, `pending`, `started`, `completed`,
`cancelled`, or `failed`; optional `--kind` accepts only `plan` or `review`
(omit for implementation; unknown kinds including source-less `session` are
rejected); `--slice` must match `sliceRefPattern`; `--title` (1–160 chars),
`--subscription` (1–80 chars), `--rationale` (1–400 chars), and `--note`
(1–120 chars) must be printable and control-character-free; `--observed-at`, `--started-at`, and
`--ended-at` must be non-negative integer epoch milliseconds within bounds
(`<= now`, with `--ended-at >= --started-at`); and `--worktree PATH` must be an
existing local non-UNC Git checkout belonging to the target `projectId` (a
primary checkout of `projectId` is accepted with no `worktreeKey`, while a
linked worktree attaches its SHA-256 `worktreeKey`). `--observed-at` defaults
to `now`, `startedAt` defaults to `observedAt` on initial `started` (without
overwriting an existing `startedAt` on heartbeats), and `endedAt` defaults to
`observedAt` on terminal states. When `--project` is omitted, `publish`
resolves via `registry.resolve(--project-path ?? --worktree ?? process.cwd())`,
returning `{ "published": false, "skipped": true, "reason": "unregistered" }`
(exit `0`) when unregistered and exiting `2` on `ambiguous: true` or an
explicit unregistered `--project`. `--worktree PATH` is always explicit so a
coordinator never auto-attaches its own `process.cwd()` as `worktreeKey`.

The optional dispatch fields are `planKey` (`--plan`), `executionEnvironment`
(`--execution-environment`), and `t3AttemptId` (`--t3-attempt`) in both
input forms. See the [coordinator contract](../references/routing-fields.md#publish-dashboard-observations)
for how to verify and retain them. A batch publication may omit them on an
update. The existing attempt carries them forward. An implicit first kind
means implementation. Review and planning publications set their kind on
the first record, while session publishers include it on every update.

For positional `FILE` mode, use a temporary private JSON file and remove it
after publication. The version 1 input contains `version: 1`, `projectId` (the
registered ID), `runId` (a locally generated UUID), `observedAt` (verified UTC
epoch milliseconds), and `assignments`. Each row contains opaque `id` (task
ID), `attemptId`, and `state` (`reserved`, `pending`, `started`, `completed`,
`cancelled` or `failed`). Optional fields are `kind` (`"plan"`, `"review"`, or
`"session"`, omitted for ordinary implementation slices; `"plan"` projects as
`role: "Planning"` at Tier 1), closed-allowlist `source` (`"t3"`,
`"claude-hook"`, `"antigravity-hook"`, or `"codex-hook"`, allowed only when
`kind === "session"`), opaque 64-character lowercase SHA-256 correlation
digests `sessionKey` and `worktreeKey` (never raw filesystem paths or raw host
thread or session IDs), a non-negative safe integer `sequence` for
deterministic ordering across same-millisecond multi-turn transitions,
per-assignment `observedAt`
(`0 <= record.observedAt <= input.observedAt <= now`, defaulting to the
top-level `observedAt`) and `firstObservedAt`
(`0 <= record.firstObservedAt <= record.observedAt`, defaulting to the
assignment's `observedAt`), `sliceRef`, a display-safe `title`, `modelId`,
`actualModelId`, `harness`, `subscription` (printable, control-char-free, at
most 80 characters), `rationale` (printable, control-char-free, at most 400
characters), `note` (what the task last got done, such as "Backfilled 3 of 8
shards"; printable, control-char-free, at most 120 characters, stored with
its time as `noteAt`, shown only by the 4.0 dashboard), `learning` (`{ summary <= 160, detail? <= 400 }`, printable and
control-char-free), `startedAt`, `endedAt`, optional epoch-millisecond
`prOpenedAt` and `ciGreenAt` (`0 <= ts <= now`, monotonically preserved across
partial and post-terminal updates), and exact canonical opaque
`poolIds` from the provider evidence helper. Passing `--worktree PATH` inspects
local read-only Git metadata (`--show-toplevel --git-dir --git-common-dir` with
optional index locks and lazy fetch disabled) and attaches `worktreeKey` (the
SHA-256 digest of the canonical worktree root) onto assignments that do not
already supply one, strictly when `PATH` is a local (non-UNC) linked Git
worktree (`canonicalPath(gitDir) !== canonicalPath(gitCommonDir)`) belonging to
`projectId`—never for Git's primary checkout, even when a linked worktree root
itself is registered. IDs, model and harness fields use letters, digits,
periods, underscores, colons, and hyphens. Prompts, handles, credentials,
private notes, and unknown fields are stripped. A publication updates just the
supplied attempts. An empty array adds no assignment evidence. A verified
heartbeat advances only the supplied attempts' times.

When a newer non-terminal or terminal update advances an existing `attemptId`,
`mergeAttempt()` carries forward omitted descriptive and correlation fields
(`startedAt`, `kind`, `source`, `sessionKey`, `worktreeKey`, `sliceRef`,
`title`, `modelId`, `actualModelId`, `harness`, `subscription`, `rationale`,
`note`, `noteAt`, `learning`, `poolIds`, `sequence`) from the prior record while explicit values
on the new update win for descriptive fields. Exact work and execution
bindings stay fixed, and terminal states remain sticky. This lets follow-up
heartbeats and terminal completions omit unchanged metadata without losing
timeline start times, slice links, roles, models, harnesses, or worktree
deduplication keys.

Each coordinator serializes read-modify-write updates to its own file in
`~/.upshot-dashboard/observations/<project-id>/<run-id>.json` through a private
exclusive lockfile (`<run-id>.lock`, `0o600` on POSIX, 30-second stale-lock
recovery, and bounded backoff retry) so concurrent publishers cannot overwrite
newer observations or revive settled attempts. For run files containing only
`kind: "session"` attempts, `publish` bounds disk growth by keeping the latest
live non-terminal attempt per `id` observed within 7 days and retaining at most
the 200 most recent historical attempts (including terminal turns, superseded
earlier turns for an `id`, and stale non-terminal turns older than 7 days);
non-session Upshot run files are never pruned. The reader deduplicates stable
attempt IDs, retains terminal states across delayed updates, orders attempts
deterministically by `firstObservedAt`, `sequence` (default `0`), `observedAt`,
and `attemptId`, and ages each attempt from its own verification time. These
multi-run ledgers always have incomplete project coverage. Records at least
one hour old remain visible as history and contribute no current activity.
Files remain until deleted. To forget a run, delete its file once its owner
has stopped publishing and overlapping publishers have settled. Removing a
project hides its records. Delete its observation directory locally to erase
them, including before registering the same root again if desired.

### Ad-hoc session deduplication and coverage boundaries

When building a snapshot, the dashboard selects the latest attempt per task
`id` and applies deterministic tier precedence across surviving records:
Tier 1 Upshot assignments (`kind !== "session"`) outrank Tier 2 T3 ad-hoc
sessions (`kind: "session"`, `source: "t3"`), which outrank Tier 3 runtime
activity hook sessions (`kind: "session"`, `source: "claude-hook"`,
`"antigravity-hook"`, or `"codex-hook"`), which outrank any other
`kind: "session"` record.

- **Exact `sessionKey` suppression:** A lower-tier `kind: "session"` record
  sharing a non-empty SHA-256 `sessionKey` with a surviving higher-tier record
  is suppressed only when the higher-tier record is active with
  `activityEvidence === "current"`, or terminal with
  `(endedAt ?? observedAt) >= (lower.startedAt ?? lower.observedAt)`. A new
  ad-hoc run starting after a bound Upshot run ended in the same thread is
  never suppressed.
- **Linked-worktree `worktreeKey` suppression:** A lower-tier `kind: "session"`
  record sharing a non-empty SHA-256 linked-worktree `worktreeKey` with a
  surviving higher-tier active record whose `activityEvidence === "current"` is
  suppressed. Tier 1 Upshot records and same-tier sessions are never suppressed
  by `worktreeKey`. Because `worktreeKey` is emitted strictly for linked
  worktrees (`gitDir !== gitCommonDir`) and T3 thread IDs and Claude Code hook
  session IDs live in separate namespaces, a T3-hosted Claude Code session
  running in Git's primary checkout cannot be cross-correlated across both
  layers and may appear under both sources if both are enabled.
- **Projection and incomplete-coverage invariant:** Surviving `kind: "session"`
  tasks project opaque `id`, `kind: "session"`, `role: "Session"`, and
  allowlisted `source` (when present) while omitting internal `sessionKey`,
  `worktreeKey`, and `sequence` fields from serialized snapshots. Whenever a
  project's assignment records include any `kind: "session"` entry,
  `sources.assignments` cannot upgrade to `"available"` (current evidence stays
  `"partial"`, while `"stale"` and `"unavailable"` remain unchanged) and
  `project.activeCount.coverage` stays `"incomplete"`.

### Publish slice pull requests

Build and Deliver use the same run UUID. When a slice PR opens, changes or
resumes, verify its open state, base repository, number, branch and all leading
slice references against the build assignment and the host, then publish once
for the whole PR with the plugin on the source PC (quote the argument with `#`):

```sh
node <plugin-root>/tools/upshot.mjs dashboard publish --project <id> --run <runId> --slice <plan>/<id>,<plan>/<other> --pull-request 'OWNER/REPO#NUMBER'
```

Use one ref for one slice. Reconcile superseded bindings first. On closure,
replacement, cancellation or conflict, repeat the last verified command with
`--withdraw`. If identity or assignment is unknown, leave checks unknown, and
never derive a number from titles, waits or milestones. Publication trouble is
advisory: continue the
[current revision check](../references/ci-completion.md#observe-the-current-revision).

### Session records

Each brainstorm, plan, build and slice session says what it is doing and whether
it waits, so that `upshot hub status` can list it:

```sh
node <plugin-root>/tools/upshot.mjs dashboard session --run <runId> --kind build --state waiting --for testing --plan <plan>
node <plugin-root>/tools/upshot.mjs dashboard session --run <runId> --end
```

- `--run` is the session's run UUID. A session without one makes one and keeps
  it. `--kind` is `brainstorm`, `plan`, `build` or `slice`.
- A `slice` session names its slice with `--slice`.
- `--state` is `working` or `waiting`. A waiting session says what for with
  `--for answer|testing|approval|checks|merge|slot`. Of these, `answer`,
  `testing` and `approval` wait for you.
- Each line states the whole record: `--plan <plan>`,
  `--slice <plan>/<id>[,<plan>/<id>]`, `--branch <name>` and
  `--pull-request <number>` are left empty when they are left out. Only the time
  it began stays. It holds no title, free text or thread id.
- Write it when the session publishes to the Dashboard anyway, and when it
  starts or stops waiting. A planning session that asks a question writes
  `--state waiting --for answer` before it ends its turn, and `working` when it
  continues. A session that ends removes its record. One not seen for seven days
  goes at the next write.
- A build writes one record for itself, with the run UUID it publishes under,
  and none for the slices it launches. `hub status` reads those from the build's
  run file and from its pull requests. A slice that a build launched writes
  none: it has the build's run UUID, and its line would replace or end the
  build's record. A write that would change the kind of a run's record is
  refused.
- An unregistered project keeps no record. A copy of Upshot that says it does
  not have the command keeps none either: go on without it.

`upshot hub status` shows a record not seen for an hour as unknown, and also a
list that it cannot read. It reads the [inbox](../references/dashboard-inbox.md)
for open questions and never creates or upgrades it. No feed to a phone or
another machine carries the records, and neither does the Hub page.

### Slots

All builds on one computer together run at most 3 slices at once, whatever their
projects. A slot is the place of one running slice. You can change the limit:

```sh
upshot hub limit        # shows the limit
upshot hub limit 5      # sets it, from 1 to 50
```

A lowered limit stops only new slots, never a slice that runs. The limit holds for
this computer only. `upshot hub status` shows who holds a slot and which builds
wait.

A build's coordinator holds the slots of its build:

```sh
node <plugin-root>/tools/upshot.mjs hub slot take <plan>/<id> --run <runId> --thread <thread-id>
node <plugin-root>/tools/upshot.mjs hub slot release <plan>/<id> --run <runId>
```

- It takes one before it claims a slice, also when it builds slices one after
  another. A slice's own session does nothing about slots. A slice delivered
  outside a build, a review and a start from the Hub take none.
- `--run` is the build's run UUID. A build in a project that is not registered
  makes one and keeps it.
- A slot is held only while its slice is worked on, its checks included. The
  coordinator gives it back when the checks are green, or when the slice stops or
  waits for anything else: you, another slice, or its turn to merge. Bringing a
  green slice up to date for its merge takes none. A slice that goes back to work
  needs one again, and those already started go before new ones.
- Taking a slot again for the same slice refreshes that slot and no other. The
  coordinator does so when it hears from the slice. A slot that is not refreshed
  for four hours is free. Its slice may still work, so one more can then run than
  the limit. The commands say so until a day after its last refresh, or until that
  slot is taken again or given back.
- `take` exits with 1 when no slot is free, and says who holds them and since when.
  The build then waits for that slice. Every release names all builds that wait,
  each until the slice has its slot, or until four hours after it last asked for
  it. Releasing a slice that waits ends its wait.
- The coordinator that releases sends the named builds a message where the host
  can. `--thread` says where, and is stored only while the build waits. Nothing
  polls: a build that got no message asks again on its next turn. Those who wait
  have no order.
- To release a slot by hand, as after a crash, use the slice and run that
  `hub status` shows.

If the file with the slots cannot be used, no slot is given and the command says
which file to delete. A copy of Upshot that answers `hub slot` only with how to use
`hub status` does not have the command: go on without slots then, and only then.

## Opt-in Claude Code activity hook

Installing Upshot keeps ad-hoc session activity hook tracking off by default.
When disabled, the Claude Code hook exits `0` immediately after an in-process
check with zero Git calls, zero dynamic module loads (including skipping the
shared hook runtime `scripts/activity-hook-core.cjs`), and zero file writes.
Manage local opt-in preferences across harnesses or individually with:

```text
node <plugin-root>/tools/upshot.mjs dashboard hooks status [--harness <claude|antigravity|codex|all>]
node <plugin-root>/tools/upshot.mjs dashboard hooks enable [--harness <claude|antigravity|codex|all>]
node <plugin-root>/tools/upshot.mjs dashboard hooks disable [--harness <claude|antigravity|codex|all>]
```

The preferences live in private local file `~/.upshot-dashboard/hooks.json`
(`{ "version": 1, "claudeActivity": true | false, "antigravityActivity": true | false, "codexActivity": true | false }`,
mode `0o600` inside `0o700` on POSIX, with symlink and hardlink rejection).
Legacy Claude-only `{ "version": 1, "claudeActivity": true | false }` files
read cleanly with omitted harness keys defaulting to `false`. Missing,
malformed, non-boolean, or unsafe files fail closed to all-disabled.
Per-harness environment override precedence (`UPSHOT_CLAUDE_ACTIVITY_HOOK`,
`UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK`, and `UPSHOT_CODEX_ACTIVITY_HOOK`) is:

1. `"0"` force-disables that harness's hook for that process.
2. `"1"` enables that harness's hook for that process.
3. Otherwise `~/.upshot-dashboard/hooks.json` governs.

Enablement is gated on installed hook script presence
(`scripts/<harness>-activity-hook.cjs` existing as a regular single-link file
inside the resolved plugin root). Passing an explicit `--harness <name>` for a
script that is not installed exits `2` with an actionable error and writes
nothing; bare `enable` or `--harness all` enables only harnesses whose scripts
are installed, leaves unavailable harnesses' existing `hooks.json` flags
unchanged, and reports `scriptAvailable: false` with an explicit `note` for
unavailable ones. When a harness script is not installed in the active plugin
root, `effective` remains `false` even if its environment variable is set to
`"1"` (with an explicit note). Targeting one harness with `--harness <name>`
updates only that harness's flag while preserving the others.

Omitting `--harness` or passing `--harness all` prints
`{ harnesses: { claude, antigravity, codex }, envOverrideActive, note? }`, while
targeting one harness prints its individual status object. Whenever an
environment variable overrides the persisted flag, `envOverrideActive: true`
and an explicit `note` keep the effective state clear.

When enabled, the Claude Code hook delegates payloads to
`scripts/activity-hook-core.cjs` and handles `UserPromptSubmit`, `Stop`, and
`SessionEnd` inside registered Git repositories (exiting `0` with zero writes
for non-Git, unregistered, ambiguous, or UNC paths, and bounding stdin at
64 KiB / 500 ms and every local read-only Git call at 2 seconds). Each Claude
Code session writes to its own deterministic per-session run file under
`~/.upshot-dashboard/observations/<project-id>/` with `kind: "session"`,
`source: "claude-hook"`, canonical `harness: "claude-code"`, session-scoped
`attemptId`s (`claude-<hash16>-t<nnnnnn>`), monotonic `sequence` ordinals,
opaque SHA-256 `sessionKey` and linked-worktree `worktreeKey` digests, optional
token-validated `modelId`, and a safe synthesized title
(`"Claude Code · <safe-branch>"` or `"Claude Code session"`). Prompt text,
transcript paths, tool payloads, raw session IDs, and filesystem paths are
never read or stored. `UserPromptSubmit` settles any prior open turn in that
session to `cancelled` before starting the next turn; `Stop` and `SessionEnd`
settle active turns to `completed`, and `SessionEnd` prunes only
`claude-hook`-only run files older than 7 days without touching Upshot, T3, or
other harness run files. A crashed session's last active attempt ages out to
`activityEvidence: "stale"` after one hour. Leave this hook disabled if all
your Claude Code sessions already run inside T3 in Git's primary checkout,
because T3 thread IDs and Claude Code hook session IDs live in separate
namespaces.

### Opt-in Antigravity activity hook

In Antigravity, plugin-root `hooks.json` declares `upshot-activity` for
`PreInvocation` and `Stop`, invoking `node scripts/antigravity-activity-hook.cjs`
with a 10-second timeout. Like the Claude Code hook, it stays off by default and
enforces `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK` (`"0"` > `"1"` >
`~/.upshot-dashboard/hooks.json`'s `antigravityActivity`) through a synchronous
fast-exit gate (`node:fs`, `node:os`, `node:path` only, skipping
`scripts/activity-hook-core.cjs` when disabled). On every path—disabled,
invalid/oversized/stalled stdin, unregistered/non-Git/ambiguous/UNC path,
throttled invocation, handled event, or error—it emits `{}\n` on stdout with
empty stderr and exits `0` so Antigravity protojson parsing never logs errors.

When enabled, it parses strict camelCase protojson reading only `hookEventName`
(`PreInvocation` | `Stop`), `conversationId`, `cwd`, `workspacePaths` (bounded
to 16 local non-UNC paths), optional token-validated `modelName`,
`invocationNum`, and `terminationReason`—never reading or storing
`lastUserInput`, `transcriptPath`, `artifactDirectoryPath`, raw `error` strings,
raw `conversationId`, or raw filesystem paths. Project resolution prefers `cwd`
and falls back to `workspacePaths` only when those paths resolve unambiguously
to a single registered project (skipping with zero writes on 0 or multiple
distinct registered projects).

Each conversation writes to its deterministic per-session run file under
`~/.upshot-dashboard/observations/<project-id>/` with `kind: "session"`,
`source: "antigravity-hook"`, `harness: "antigravity"`, `id: "antigravity-<hash16>"`,
monotonic `attemptId`s (`antigravity-<hash16>-t<nnnnnn>`), opaque SHA-256
`sessionKey` and linked-worktree-only `worktreeKey` digests, optional
`modelId`, and a safe synthesized title (`"Antigravity · <safe-branch>"` or
`"Antigravity session"`). On `PreInvocation`, `invocationNum === 0` (or an
omitted protojson zero default, or any invocation when no open turn exists)
settles prior open turns to `cancelled` and starts a new `started` turn;
subsequent `invocationNum > 0` steps skip disk writes for 5 minutes (allowing a
one-time `modelId` backfill if missing) and otherwise publish a heartbeat
advancing `observedAt` while resending the full sanitized attempt record so
turns longer than an hour stay `current`. On `Stop`, `terminationReason` maps
`USER_CANCELED` to `cancelled`, failure reasons (`ERROR`, `MAX_INVOCATIONS`,
`MAX_FORCED_INVOCATIONS`, `MAX_TOKEN_BUDGET_EXCEEDED`, `TERMINAL_CUSTOM_HOOK`)
to `failed`, and normal/other reasons (`NO_TOOL_CALL`, `TERMINAL_STEP_TYPE`,
`INJECTED_RESPONSE`, or fallback) to `completed`, then opportunistically prunes
only `antigravity-hook`-only run files older than 7 days.

### Opt-in Codex activity hook

Codex plugins do not declare hooks in `.codex-plugin/plugin.json` (and OpenAI's
Codex directory ZIP excludes all hook scripts). From a local plugin checkout
that includes `scripts/codex-activity-hook.cjs`, `upshot dashboard hooks`
manages Upshot's opt-in `UserPromptSubmit`, `Stop`, `Interrupt`, and
`SessionEnd` entries in user-global `~/.codex/hooks.json` (or
`$CODEX_HOME/hooks.json` when `CODEX_HOME` is a local non-UNC path):

- **Strict ownership and safety:** Upshot recognizes only `type: "command"`
  entries whose `command` matches the anchored `node` invocation of
  `scripts/codex-activity-hook.cjs`, preserving all unrelated user hooks,
  wrapper scripts, and top-level keys. UNC paths, symlinks, hardlinks
  (`nlink !== 1`), non-regular files, POSIX group/world-writable files or
  directories (`(mode & 0o022) !== 0`), malformed JSON, non-object `hooks`,
  non-array event lists, and plugin root paths with control characters or shell
  metacharacters are rejected.
- **`enable` ordering and trust:** `dashboard hooks enable --harness codex`
  creates `~/.codex` (`0o700` on POSIX) if absent, validates and updates
  `~/.codex/hooks.json` **before** persisting `codexActivity: true` in
  `~/.upshot-dashboard/hooks.json` (so a failed registration never leaves
  `codexActivity: true` orphaned), and returns `trustRequired: true` with an
  explicit reminder to approve (or re-approve after path updates) via `/hooks`
  in Codex and confirm `[features] hooks` is not disabled. Bare
  `dashboard hooks enable` (or `--harness all`) registers Codex only when the
  Codex home directory already exists—never creating `~/.codex` on machines
  without Codex (`skipped: true, reason: "codex-home-absent"`).
- **`disable` ordering:** `dashboard hooks disable` (or `--harness codex`)
  **always clears `~/.upshot-dashboard/hooks.json` first** so consent revocation
  takes effect immediately via the fast-exit gate, then removes only Upshot's
  entries from `~/.codex/hooks.json` when present (dropping empty outer groups
  and event arrays cleanly without creating `~/.codex/hooks.json` when absent).
  If `~/.codex/hooks.json` is malformed or unsafe, it is left untouched, the
  cleared `false` flags remain persisted, output includes `deregistrationError`
  and a manual-cleanup note, and the command exits `2`.
- **`status` inspection:** `dashboard hooks status [--harness codex]` inspects
  `~/.codex/hooks.json` read-only and reports `registered`, `scriptAvailable`,
  `targetExists`, `commandCurrent`, `trustNote`, and any `registrationError`.

When enabled, `scripts/codex-activity-hook.cjs` enforces the same `< 5 ms`
fast-exit gate (`UPSHOT_CODEX_ACTIVITY_HOOK` `"0"` > `"1"` >
`hooks.json.codexActivity`) without loading `scripts/activity-hook-core.cjs`
when disabled. Enabled invocations delegate to `scripts/activity-hook-core.cjs`,
read only `hook_event_name`, `session_id`, `cwd`, and optional token-validated
`model` (never reading or storing `prompt`, `transcript_path`,
`last_assistant_message`, raw `session_id`, `turn_id`, or filesystem paths),
and publish deterministic per-session run files with `kind: "session"`,
`source: "codex-hook"`, `harness: "codex"`, linked-worktree-only `worktreeKey`,
and `"Codex · <safe-branch>"` (or `"Codex session"`). `UserPromptSubmit`
settles prior open turns to `cancelled` and starts a new `started` turn; `Stop`
settles open turns to `completed` and opportunistically prunes `codex-hook`-only
run files older than 7 days; `Interrupt` settles open turns to `cancelled`; and
`SessionEnd` settles any remaining open turns to `completed` and prunes
`codex-hook`-only run files older than 7 days without touching Upshot, T3,
Claude, or Antigravity run files.

## Follow independent local T3 sessions

On Windows the live dashboard can check an already running T3 Code desktop
server every 30 seconds, even with no tabs open. This is off by default.
Before enabling it, review what the reader uses. It checks the T3 home's
local server record and environment ID, lists threads by registered Git
root and asks for thread status, checkout and run IDs with zero messages.
The CLI can return titles and errors too. Upshot discards raw output and
keeps only live samples in memory. It never starts T3 or asks a model.

Run these commands from the active plugin folder on this PC.

```text
node tools/upshot.mjs dashboard t3-sync status
node tools/upshot.mjs dashboard t3-sync enable
node tools/upshot.mjs dashboard t3-sync disable
```

The private setting survives restart. Changes apply to a running dashboard.
None of these commands starts it. Status reports the last successful poll
of this server run and flags a failed read without showing its output.
For failures check that T3 Code (Beta) is installed under
`%LOCALAPPDATA%/Programs/t3code` and running on IPv4 loopback with the
same local `T3CODE_HOME` (default `~/.t3`). Linked machines are excluded.
Each registered folder must also be the folder of a T3 project, or lie inside
it. After you [move a repository](#move-or-rename-a-registered-folder) or register a fresh clone, that project shows
“T3 read failed” until its T3 project uses the same folder.

Running shows a safe checkout label or “T3 session”. Coverage stays incomplete.
Large lists rotate through a bounded sample. Unconfirmed activity expires
within a minute. A missing session does not establish an outcome. A waiting
parent can be omitted when child activity is uncertain. T3’s list can leave out
the workers that a coordinator waits on. When the coordinator has no active run
of its own and every read succeeds, the project shows “incomplete report”.
A primary checkout
hook may appear alongside a T3 session because the two may share no identifier.
Turning this off removes live samples without changing hooks, stored report
ages, history or manual publication. The demo and CLI snapshots never poll.

## Move through the Hub with the keyboard

The Hub opens on the PC in a wider window, and every action on it can be reached
with Tab. These keys are quicker. A line at the end of the page names them. **Turn keys off** there stops `J`, `K`, `/` and `N`
for every project in this browser, and **Turn on** brings them back.

| Key | What it does |
| --- | --- |
| `J`, `K` | Move to the next or the previous row, and through the slices of an open plan |
| `Enter` | Opens what has the focus, as a click on it does |
| `Esc` | Closes the open plan or thread, and returns to its row. Typed text stays. With a plan and a thread both open, it closes the one that has the focus, and otherwise neither |
| `/` | Goes to the type filter, or to **Still open** while there is no type filter |
| `N` | Goes to the box. It sends nothing |

No key acts while you type, with Shift, Ctrl, Alt or the Windows or Command key
held, or while a question or a panel is open over the page. A screen reader that
uses these letters itself keeps them.

## Keep a one-off in the Hub

Recent activity goes when its session record goes. **Keep** on its row, or
**Keep as one-off** in the row's menu, keeps it in the Hub as a **One-off**, at
the same place in the timeline, with a filter of its own. This needs no T3
actions. A thread's row that stands for recent activity has a menu with the same
choice. It keeps the activity, not the thread.

- While the session record exists, the one-off's menu has **Back to recent
  activity**. After that it has **Remove…**, which asks first. Both delete only
  the Hub's record. While some session record cannot be read, there is no
  **Remove…**.
- **Undo** follows each other choice under the title until you change the filter,
  and goes sooner when it would no longer give back what was there. A choice that
  was not saved says so there, with **Try again**, until it is saved or another
  window changed that item.
- Plans and threads show at once. Recent activity and one-offs show when the PC
  has said what you kept.
- A one-off links to T3 Code when the record has T3's address. Otherwise it links
  nowhere.
- The page lists the 50 newest one-offs, with a button for the older ones. The
  records are never cut, and `dashboard remove` deletes them with the project.
- One-offs and **Keep** are on the PC's own page. A paired phone's Hub has
  neither.

### Attach a one-off to a plan

**Attach to a plan…** in the row's menu opens a field in the row. Type words of the
plan's name, choose with the arrow keys and press `Enter`, or click a plan. `Esc` or
**Cancel** closes the field. The list gives each plan's state and start date, says
which are archived, and puts replaced plans last. Attaching recent activity also
keeps it.

- The one-off stays at its place and links to its plan. The plan's row says how many
  one-offs are attached and lists them with links back, without archived ones. The
  plan, its slice counts and **Relied on by** stay as they are.
- An attached one-off's menu has **Attach to another plan…** and **Detach**. To take
  it back to recent activity, detach it first. **Undo** gives back what was there
  before.
- A plan that the Hub's commit no longer has, such as a renamed one, shows as
  **Plan not found** with its name. The one-off stays, and you can attach it again.
- Archiving a one-off or its plan does not detach it. A link to an archived plan opens
  the plan where the archived items are.
- When another window changed the same one-off first, a choice made here changes
  nothing, and the row shows what that window chose.

### When the Hub suggests a plan

**Part of this plan?** gives the reasons under a one-off. Its worktree is still
there on a slice branch it held when the work was last seen, or the one matching
T3 thread lists a pull request that a slice names. The pull must match the host
and repository of the project's single fetch URL for `origin`. The title never counts. The Hub asks only when the
records it still has show work without a stated plan or slice and the evidence
points to just one plan. If a session record could not be read, the Hub says so
and asks nothing. You can still attach work yourself.

- **Attach** links the item to the plan. Nothing is attached until you choose.
- **Not this plan** rules out that plan for this item.
- **Keep as one-off** and **Detach** stop all suggestions for it.
- **Suggest a plan again** in the row menu clears those answers.

Each choice has **Undo**. The PC remembers your answer with the item.

## Archive a plan or a one-off in the Hub

**Archive** in the row menu of a plan or a one-off puts it out of the way. It
deletes nothing, changes no plan and does not say that a plan is outdated.

- A line takes the row's place, with **Undo**, until you change the filter. The
  same line shows when another window archived it.
- The number of archived items is beside "plans still open". Press it to see only
  those, each with **Bring back**. **Show everything** leaves that view. The
  address holds it, and a link to an archived plan opens the plan there. Where the
  plans cannot be read, it says "at least" or gives no number.
- Threads and recent activity have no **Archive**. A thread that waits for you
  keeps its row, also when a one-off of the same work is archived.
- The project's totals and "Relied on by" still count archived plans. The filters
  and "plans still open" count only what they show.
- An archived plan is remembered by its file name, so a renamed plan shows again.
- The choice is kept on this PC, for its own page only. A paired phone's Hub still
  shows an archived plan.

## Read T3 threads in the Hub

On Windows the Hub can show a project's T3 Code threads in its timeline and the
last six messages of a thread you open. This is off by default and separate from
the sync above. Before turning it on, read what it uses in the
[privacy policy](../PRIVACY.md).

1. In T3 Code, add the repository's own folder as a project. The Hub asks T3 for
   the threads of the folder you registered in Upshot. If that folder only lies
   inside another T3 project, T3 gives the threads of that project, and the Hub
   cannot tell.
2. Open **Hub** on this PC, choose the project, and select **Turn on T3 actions**.
   The switch counts for every registered project and survives a restart.
   **Turn off** is at the same place.

The timeline shows the 50 newest threads and any older one that works or waits.
Each says whether it is working, answered or waiting on you. The filter
**Threads** shows only them, and **Still open** hides them, apart from a thread with
a reply that you have not sent or that may not have arrived. The list is read when
the Hub opens, when its window comes to the front, and every 30 seconds while it
is visible.

A session under **Recent activity** can be one of these threads. When exactly one
listed thread matches it, the timeline of everything shows the thread's row alone.
With several, or none, both rows stay. The **Recent activity** filter always shows
every item of it.

Open a thread to read its last messages as plain text. For one that waits on you,
it also says whether T3 has a question for you, a permission request, or both. The
row can't tell them apart, because T3's list doesn't. **Open in T3 Code** leads to
the thread itself, where you decide a permission request or stop the thread. T3
gives the same record for a message from you and one from another thread, so both
say "Sent to the thread".

Threads need the T3 Code desktop app, installed as described above and running.
If its messages say "not readable here", they are too long or T3 took too long.
Read them in T3 Code. Paired devices never get the switch, the list or a message.

### What a paired phone gets of the Hub

On a paired phone, each project under **Plans** has a **Hub** link. It opens that
project's timeline, to read only: a plan opens in place with its waves, a slice
opens a sheet, and Back closes the sheet, then the plan, then the Hub. There is no
box, reply or other control. When your PC goes away, the page keeps what it has
and says from when it is. The phone does not keep the Hub, so a page loaded while
the PC is away says so. A narrow window on the PC still asks you to widen it.

The PC sends the phone a part of the Hub of its own.
It has the plans and slices of the default branch, and the recent activity whose
title the phone shows already. Work that T3 recorded any part of is left out, and
so is everything about T3 threads. The part says that older activity may be
missing, and never how much. A private receiver gets none of it. The
[privacy policy](../PRIVACY.md) lists each fact.

### Start a thread from the Hub

With T3 actions on, a box stands at the top of the timeline. Type an idea, a fix or
a question and press Enter. A thread starts at once, with the text exactly as you
typed it. Shift with Enter adds a line. The first line, up to 80 characters, becomes
the thread's title.

While you type, **Already here** can point to up to three plans or threads whose
titles share words with your text. It only points there. Enter still starts a
thread.

The line under the box says what Enter will do. The Hub guesses the kind from your
words, and you can choose another:

| Kind | Where the thread runs |
| --- | --- |
| Idea or question | In the project folder, or in a new worktree if T3 Code is set to start new threads in one |
| Fix | In a new worktree of its own, from the project's default branch as last fetched |
| Build | The same as a fix. Only [Build this slice](#build-a-slice-from-the-hub) gives this kind |

Every thread runs with the project's default model in T3 Code and **full access**, so
it may change anything on this PC. The kind is not part of the message, and none of
them means "read only". Without a verified default branch a fix or a build cannot start. The box
then says why, and never uses the project folder instead.

A project starts one thread at a time. A row shows how it went:

- **Starting.** You can leave the page or reload it. The server carries on.
- **Started.** The thread has its usual row, with its kind.
- **Not started.** Nothing runs, and the row says why. **Try again** is there while
  the page still has your text. After a reload only the title is left. Turning T3
  actions off, or stopping the server, before T3 Code has the start also ends here.
- **May have started.** T3 Code had the start and did not confirm it, or the server
  stopped before it did. The Hub never starts it again by itself.
  **Look for it in T3 Code** looks in T3's list for a thread with this title that was
  made since you pressed Enter. One thread is linked to the row, and among several you
  choose. If T3 Code then answers that another start made that thread, this row goes
  back to "may have started". "No such thread was found" does not mean that nothing started. A renamed
  thread is not found, and T3 Code may still be making it. **Start another anyway**
  is there while the page has your text. It starts a new thread with a row of its own,
  and the old row stays.

The filters keep a start without a thread visible. A page that has not heard from the
server since it restarted starts nothing. It keeps your text and says to try again.

**Remove** deletes the Hub's record and leaves the thread alone. For a started thread
it is at the end of the opened row. The Hub remembers up to 500 starts for a project.

A thread starts in the T3 project that holds the folder you registered. If that is
another project around it, the thread runs there, so add the repository itself to T3
Code first.

### Reply in a thread

An opened thread has a field below its messages. Write there and press Enter. Shift
with Enter adds a line. The line under the field says what Enter does:

| The thread | What Enter does |
| --- | --- |
| Works | Sends your text for the next turn, without interrupting this one |
| Is answered or not working | Starts a new turn |
| Waits with one question | Sends your text as the answer |
| Waits with a permission request | Sends your text for the next turn, and leaves the request alone |

The Hub can't show the choices of a question, and T3 Code may refuse an answer that
fits none of them. Read them in T3 Code when the messages don't have them. With
several questions, or when T3 Code does not say clearly what waits, the Hub sends
nothing.

Just before it sends, the Hub looks at the thread again. If something else waits there
than your page showed, nothing is sent. The same holds when a question comes up while
your text stands in the field, or before the page could read the thread. Read the
thread again, and then Enter sends your text. Under the field you see the result:

- **Sent**, or **T3 Code took your answer**.
- **Nothing was sent**, with the reason. Your text stays.
- **It may not have arrived.** T3 Code did not confirm it within 30 seconds, or the
  server stopped meanwhile. Your text stays, and the Hub reads the thread again but
  never sends again by itself. If the server saw the reply end and the same question
  still waits, it says that your answer was not taken. Once that question is gone, it
  says again that your answer may not have arrived, because T3 Code can take one late.

A thread takes one reply at a time. Your text stays in the open page when you close the
thread or look at another screen, and the thread's row then says so under every filter.
Once the reply is sent, an open row stays until you close it or change the filter.
A reload or a sign-out deletes the text.

T3 Code may tell the agent that your text was not typed in its chat, so the agent may
ask you there again for an approval. A question that an agent asked through Upshot's
inbox is in **Needs you**, and the Hub can't tell which thread it belongs to.

### Build a slice from the Hub

With T3 actions on, an opened plan shows **Build this slice** on each slice that is
proposed or authorized, unless the plan is superseded. It writes one sentence into the
box, such as "Use upshot-build to build sync/2.", and moves you there. If the box
already holds text, it asks before it replaces it. It sends nothing.

Enter starts the thread, in a worktree of its own like a fix. The build that starts
still decides by its own rules whether it may work on the slice. The line under the box
says when the slice is only proposed, has a gate or waits for another slice. Nothing
there promises that work starts.

The Hub adds a code to the unchanged sentence, so that the thread can check that you
pressed for it. After any change it is an ordinary message without a code, and the line
under the box says so. Write the sentence back to send it with a code.

### Approve a tested pull request from the Hub

An opened thread shows **Tested, merge #N** below its last messages, for each pull
request that T3 Code lists as open for that thread. Read the messages first. The text
that will be sent stands above the button, and you cannot change it:

> Tested, merge #N in owner/repository. This approves the revision I was last given for
> testing, and no later one. If another thread owns the merge, pass this on to it with
> the code.

One press sends it as a reply to that thread, with a code. Under the button you see
**Sent**, that nothing was sent and why, or that it may not have arrived. The Hub never
sends it again by itself.

- An approval counts for the messages that your page showed. The Hub reads the thread's
  last six messages again after your press. If one was added or changed, nothing is
  sent, and the page shows them. Read them and press again if it still holds. While an
  agent is writing, this can take more than one press.

- The Hub knows the pull request only from T3 Code's list, with the state T3 last saw.
  It asks T3 again after your press, and sends nothing unless the pull request is still
  listed as open for that thread. It never asks GitHub.
- The Hub has not looked at the commit or at any check. "Sent" does not mean that
  anything merged. The thread and the repository's rules decide that, and the thread
  shows what it did.
- While a question or a permission request waits in the thread, the button is held and
  says why. Otherwise your approval could be taken as the answer to that question. If
  a question comes up in the very moment of the send and T3 Code takes the approval as
  its answer, the Hub deletes the code and says so. That approves nothing.
- If other threads listed here have the same pull request, the Hub names them so that
  you can open them. It chooses none: the button sends to the thread that is open. The
  code's record names that thread. If you were given the pull request for testing in
  more than one thread, press in the one that gave you the revision you tested.

### The code in a message

For a build request and an approval, the server makes a long random code after its
checks have passed, records it, and adds it to the end of the message with the name of
the page that has [the rules for it](../references/hub-code.md). A press that is
refused gets no code. The thread that gets the message can check it on this PC:

```text
upshot dashboard hub-sent CODE [--json]
```

It prints the action, the slice or the pull request, the repository, the time of your
press, and the thread once that is known. It only reads, and it says "no record" for a
wrong code, for one older than 30 days, for a project that is not registered now, and
on any other machine. If the Dashboard's server did not close its records the last time,
the command says that it cannot read them, and starting the Dashboard once fixes that.
A project that you removed and registered again before any server ran can still have
its earlier records. Upshot keeps a hash of the code and never the code. Where a
message that the Hub shows has one of its codes, in any place, the page shows
"(not shown here)" instead.
A code proves only that you pressed for that slice or pull request. What it approves is
on that page.

## Pair machines and approve projects

On each PC, open **Settings → Machines**. Choose **Standalone** for local
work only, **Host on this desktop** on the receiver, or **Send to a receiver**
on the sender.

1. On the receiver, set up owner-only phone access under **Settings →
   Devices**. In **Machines**, enter a name for this PC and generate a code.
2. On the sender, paste the code into the masked field within two minutes.
   Review and compare both machines’ identities before pairing. If the code
   expires, issue a new one on the receiver. If pairing is uncertain, check
   both PCs before retrying and remove any incomplete relationship.
3. On the sender, choose **Share a project**, select a registered project
   and review the disclosure. Then approve the request on the receiver using
   the matching registered repository. The same grant can start in Settings
   and finish on the command line, or the other way around.
4. Check the connection, last authenticated contact and grant approval on the
   Machines page. Read failures show separately from idle activity. Remove
   a project or machine on either PC, even while the peer is offline. A
   pending removal stays visible until the peer learns of it. Manage paired
   browsers separately in **Devices** on the receiver.

If a conflicting change or interrupted request occurs, the page reloads
the settings so you can check the saved state before confirming again.
Remove active relationships before changing a PC’s mode.
The CLI can issue a new code while a code is active. That replaces the
old one. Use the latest code, or cancel it in Machines before starting over.
If the peer accepted a pairing and the sender could not save it, check
both PCs and remove the incomplete relationship on the receiver before
issuing another code.

When testing different development builds, keep using the newer build
once a sharing mode is saved. Its reader accepts earlier machine records.
Older builds with a strict reader can refuse a record with a saved mode.

Machine sharing starts off. The `dashboard machines` commands are available
in builds with machine pairing. For a source checkout, run `npm run build`
in `app/`, then use `node build/run.ts dashboard machines …` there. This
build combines approved activity automatically after both PCs approve.

1. On the receiver, turn on the existing owner-only phone access. On both
   PCs, start the dashboard and register the project. Use matching standard
   SSH or HTTPS fetch URLs for `origin`. Use `dashboard machines fingerprint
   PROJECT` on both PCs to compare their fingerprints.
2. On the receiver, run `dashboard machines invite "Office"`. On the
   sender, run `dashboard machines pair "Laptop"`. Paste the invitation into
   the hidden prompt within two minutes. Keep invitations out of chat, logs,
   URLs and command arguments. Compare the receiver identity shown on both
   PCs and check the sender identity using its local `machines status`.
   If pairing does not finish, check status on both PCs before retrying. If
   only the receiver saved the pairing, revoke that sender on the receiver.
   Create a new invitation after the old relationship has been cleared.
3. On the sender, run `dashboard machines offer PROJECT`. Review the field,
   audience and retention notice and confirm the destination and fingerprint.
   The receiver's `machines status` lists the pending grant. Compare the
   sender identity and project fingerprint, then run `dashboard machines
   approve GRANT PROJECT` on the receiver and confirm the displayed values.
   Repeat this step for each project. The grant binds both registrations.
   Revoke any grant from the earlier pairing-only build and create a fresh
   offer under the current activity notice. The T3 reader remains a separate
   opt-in on each PC.

`dashboard machines status` shows the pinned peers and individual grants.
Open Running on the receiver or pair the laptop and phone as browser
devices to see the same combined work. The sender labels its view “Local
only” and links to the trusted receiver while it can verify that connection.
A source that stops reporting shows its last contact. A failed or incomplete
read shows separately. Work and waits still appear in Running if the receiver
cannot resolve the plan or slice. An outage pauses sharing. After reconnect, the PCs check their pinned
identities and existing grants again. An incompatible feed shows “update
required.” A changed peer identity requires fresh pairing. If origins differ,
check for an alias, fork or rename and match the URLs before requesting fresh
approval. A removed registration invalidates its grant even if the path is
registered again with the same project ID. An approval also ends on explicit
revocation, on reset, when the other computer ends it, when its answer does
not match the approved project, when the receiver removes the project or the
sender, or on clear evidence that `origin` changed, is missing, or has more
than one address.
Once the last reading kept for up to 60 seconds can no longer be reused, a
failed, unreadable, or unproven Git read pauses that project and retries
without ending the grant. The grant resumes only after the original selection
can be verified again.

Use `dashboard machines revoke ID` on either PC. Give it the grant ID to
revoke one project or the machine identity to revoke that peer. The local
decision takes effect offline and is sent when the pinned peer next answers.
Acknowledged revocations disappear from the active sharing records.
Revoke the active sending relationship before selecting another destination
or becoming a receiver. Revoke all active receiving relationships before
becoming a sender.

Exclude private dashboard state from images and clones. Before reconnecting
a restored PC, keep it offline, stop the dashboard and its launcher, then run
`dashboard machines reset --confirm`. This rotates the installation identity
and project generations and clears grants, correlation keys, sessions and
device pairings. Revoke the old identity on the other computers. Pair again
and grant each project afresh.

## Run the combined view on a private VPS

Use a dedicated, unprivileged Linux service account with its own private
home. Install a verified, versioned Upshot package and compatible Node
runtime as described in [Requirements](../README.md#requirements) and the
[install guide](install.md). The receiver uses the packaged command and
assets without a checkout or agent harness. Check the packaged version
with `node /path/to/upshot/tools/upshot.mjs dashboard --version`.
Run admin commands as the dedicated account with its account home as
`HOME`. The examples use `upshot` for that packaged command.

Use the [systemd setup and withdrawal procedure](receiver-systemd.md) to
prepare the account, verify resource limits and stage the units. The
foreground command is
`upshot dashboard receiver serve --admin-port ADMIN --device-port DEVICE`.
Systemd must pass one already listening IPv4 socket at
descriptor 3 with `ListenStream=127.0.0.1:DEVICE` and `Accept=no`. Choose a
dedicated port from 1–1023 that unprivileged processes cannot bind. The
command listener binds exactly `127.0.0.1:ADMIN`, on a free port from
1024–65535 other than 8443. Use the same ports when restarting. Keep both
listeners out of other proxies. The
[disposable Linux checks](receiver-systemd.md#disposable-verification)
verify descriptor 3 activation, the packaged command under the service
account, descriptor isolation in the status subprocesses and persistent
withdrawal across guest boots.

For browser aliases, see the [private shortcut setup and acceptance guide](receiver-shortcuts.md).

1. Use an untagged, same-owner Tailscale login and HTTPS name. Other processes
   on the VPS may be able to reach tailnet services as that owner. Review
   outbound restrictions before acknowledging that exposure.
2. Run `upshot dashboard receiver preview OWNER --acknowledge-outbound`.
   The preview requires 8443 to be free. An administrator rechecks the
   exact HTTPS mapping and applies only the displayed rule, then the
   receiver operator runs `upshot dashboard receiver confirm`. The receiver
   checks the expected owner, name, loopback target and an HTTPS self-probe.
3. Run `upshot dashboard receiver viewer-code` in a private terminal and
   open the HTTPS address from `upshot dashboard receiver status`. Each
   browser needs a separate two-minute code. Use `viewer-cancel`,
   `viewer-list` or `viewer-revoke ID` to manage viewer access.
4. Run `upshot dashboard receiver invite NAME` separately for each sender.
   On each PC, use `dashboard machines pair NAME` and verify the receiver
   identity before proceeding. Compare each approved PC's
   `dashboard machines fingerprint PROJECT`. The receiver operator creates
   an explicit project with `receiver project-add LABEL FINGERPRINT SENDER_ID...`,
   naming the expected sender identities from `receiver status`. Each PC
   uses `dashboard machines offer PROJECT` and confirms the disclosure.
   Compare the reported fingerprint and sender identity at the receiver.
   Read the disclosure by running `dashboard receiver approve` without
   arguments, then confirm with
   `dashboard receiver approve GRANT PROJECT_ID FINGERPRINT --confirm-consent`.
   Running shows incomplete coverage until each expected sender has a fresh,
   complete report.

Open `/plans` for the full read-only dashboard, `/timeline` for Timeline,
or `/running` for reported work and waits. Bookmarks keep the selected view
and project through pairing and reload. Use the existing view tabs and
project picker at desktop or phone width. A removed project offers a return
to All projects.

Open `/companion` for the quick overview on a PC or phone. Its **Full
dashboard** link returns to the dashboard with the current project filter.
The dashboard's **Companion** link switches back. Private HTTPS shortcuts
can send browsers straight to either destination. Check the final origin
and path before pairing. Follow the [shortcut operator guide](receiver-shortcuts.md).

Plan, List, Board, Graph and slice detail use shared plan keys, slice IDs
and states. Timeline shows the receiver's current work and explicit waits.
It groups reports by matching project, plan and slice keys and keeps
unmatched work under its project. Only verified starts and reported wait
transitions appear on the time axis. Queued work and reports with unknown
start times stay visible without a mark. Expired reports disappear and
their inspectors close.

Needs you and Quota show separately permitted, unexpired snapshots with source
and read time. Question counts use the available snapshots independently of
Running. A count marked **known** covers the visible copies while question
coverage is incomplete or unknown. An empty read applies to the named project
and source. Missing, failed and expired reads are listed for authorized feeds.
An earlier copy can still appear after a failed refresh until its original
expiry. The source PC's **Settings → Machines** shows when a question read
exceeds 32 questions or 24 KiB.

A quota window with no reported reset shows
**Reset unknown**. Use **Open on this PC** for plan text, dependencies,
history, replies, current local readings or settings. The receiver page
never opens a connection to the PC dashboard. Use the Connection menu
to sign out.

Use `receiver project-expect PROJECT_ID SENDER_ID...` to set the expected
senders for an existing project. The list replaces the prior list and
revokes grants for the identities it drops. Each new sender still requires
its own approval. Use `receiver revoke ID` for a sender or one grant. A
revoked sender's activity disappears immediately. While that sender is
still expected, coverage stays incomplete and Running shows the revocation
or the missing pairing or grant. Update the expected list to restore
coverage from the remaining senders. Use `receiver project-remove ID` for
a project. Recreating a project gives it a fresh identity. Viewer access requires a separate revocation.
A disconnected copy can show recent data until its original expiry.

### Manage the private receiver over SSH

Use OpenSSH on a trusted PC. Verify the VPS host key against a trusted
fingerprint and install that key in known hosts. Check the configured admin
port on the receiver. Replace both occurrences of `ADMIN` below with that
same port and use your authorized SSH account and host.

```sh
ssh -N -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -o ControlPath=none -o ServerAliveInterval=5 -o ServerAliveCountMax=2 -L 127.0.0.1:ADMIN:127.0.0.1:ADMIN SSH_LOGIN@VPS
```

Keep this SSH process open. Check that it alone holds the local IPv4
loopback port before opening the page. Stop if the host key changes or the
local bind fails. Investigate a changed key. On a collision, free the
configured port on the PC or use the receiver CLI directly. Keep the
configured receiver ports. Verify the receiver is running before using the
forward. The SSH client disconnects after about ten seconds without an
answer from an unresponsive server. Trust the verified host key and
exclusive bind before entering a ticket into any page.
[OpenSSH local forwarding](https://man.openbsd.org/ssh.1#L)
[OpenSSH forward failure behavior](https://man.openbsd.org/ssh_config.5#ExitOnForwardFailure)
[OpenSSH server keepalives](https://man.openbsd.org/ssh_config.5#ServerAliveCountMax)

In a separate private terminal on the VPS, as the dedicated receiver account,
run `upshot dashboard receiver admin-ticket`. The command proves the running
receiver's identity, run and port before requesting a ticket. In a fresh
private browser session on the PC, open `http://127.0.0.1:ADMIN/` and paste the
ticket into the masked field. It works once within 30 seconds, and ticket
issuance and exchange are rate-limited. Keep tickets out of URLs, messages and
logs. The ten-minute session ends sooner if you sign out, close the page, lose
the connection or restart the receiver. The browser drops its session after
three missed application heartbeats. The receiver ends the session when its
stream closes and enforces the ten-minute lifetime even while the socket still
appears open. Issue a fresh ticket after reconnecting.
Close the private browser session and stop the forward when finished.

In **Machines**, generate a sender code, compare identities, add an explicit
receiver project with the sender's origin fingerprint and select its expected
senders. Approve each grant as its sender requests sharing. Check authenticated
contact, approval and read status before switching hosts. Review affected plan
sources before removing a grant, project or sender. Pending removals describe
local changes awaiting contact. Use **Paired viewers** to issue, cancel or
revoke browser access separately. Keep receiver access setup and external
Serve cleanup in the CLI and operator procedure.

Browser settings check the reviewed revision in each local write. Summary
source changes also check the previously selected generation. Outbound pairing
checks the reviewed revision again before sending the request. Once the peer has
accepted, the sender rechecks its active relationships and limits before saving
the accepted pairing. Unrelated local acknowledgements can advance the revision
during this exchange. If the save fails, check both ends and remove any partial
pairing before retrying.

Automated receiver tests use temporary homes, synthetic identities, a substituted
loopback device socket and stubbed Tailscale status and probe calls. Receiver
tests inject a wall clock for report or code timestamps and a separate monotonic
clock for ticket, session and summary deadlines. They represent SSH with an
isolated local connection and deliberate disconnects. SSH host key and bind
validation belong to the SSH client. Run the service acceptance procedure
separately for any real deployment.

### Coverage and last-known data on the private receiver

Running reports the last authenticated contact and last successful activity
read separately. If expected senders stop reporting or complete only part of
their reads, Running keeps the verified rows and leaves the total unknown.
A pending checkout check can also leave coverage partial. The browser hides
receiver data while checking the connection again. A failed connection shows
**Receiver unreachable**. The local PC dashboard still keeps its existing
offline list copy.

With both PCs off, a reachable receiver shows current activity as unknown.
On a phone, Running puts an authorized open question ahead of saved plans
and labels it **Open at last report**. A successful empty read means that
the source had no open questions at that time. An expired read means the
current questions are unknown. Both PCs can be off while the receiver
serves fresh-enough saved copies to approved browsers. Restarting the
receiver clears those copies and live reports. The saved permissions and
withdrawals survive, and permitted data returns after fresh source reads.

The private receiver has a separate channel for last-known plans, questions
and quota. Sharing on this channel is off until both sides authorize each
feed and its browser audience. Receiver workspace data stays out of browser
storage. Plans expire after 72 hours, questions after 24 hours and each
quota window at its next reset or 24 hours, whichever comes first.

On the source PC, **Settings → Machines → Snapshot sharing** shows the fields
and retention for each feed. The receiver's SSH-backed owner page shows
eligible browser identities and offers from each source. Pairing a new browser
does not give it access to earlier copies. Offer each feed on its source
PC, select its paired browser audience on the owner page, then confirm
that audience on the source PC. Saved plans also need the selected
source's ordinary plan-summary consent. Both installations need compatible
dashboard versions. If Machines reports lost trust, verify the receiver's identity
before pairing again. Approved feeds refresh while the source dashboard
server runs, including when the browser is closed.

Use **Withdraw approval** to end a permission independently. From the source
terminal, use `upshot dashboard machines snapshot-list` and
`upshot dashboard machines snapshot-withdraw ID`. On the receiver terminal,
use those subcommands under `upshot dashboard receiver`. A pending withdrawal
survives restart. Receiver withdrawal clears its affected copy immediately.

Choose a quota window from an enabled reader's observed windows. On the
receiver, reuse the same allowance ID to replace a source for that window.
Each approval requires a successful observation after approval. Disabling
the reader, changing its account, or losing that pool or window withdraws
its permission. Offer it again to resume sharing. An unreported reset stays
unknown, with the 24-hour limit measured from the observation.

With its separate approval, the question feed shares the open questions
from one project on one reporting PC. Question text and detail can contain
sensitive information. The source PC label tells viewers where to return
to the conversation. Answers and replies stay on that PC. A successful
read replaces the whole open set, including when the last question closes.
A failed read keeps the original expiry.

Saved plans require the short summary permission and a selected plan
source. If a verified tree is unavailable or too large to send in full, the
receiver keeps the last successful tree through its original deadline.

### Optional plan summaries on the private receiver

On the source PC, open **Settings → Machines** and choose **Allow plan
summaries** on an approved grant. When the consent arrives, use **Review plan
source** on the matching VPS project and confirm the source. Each sender sees
its own consent, acknowledgement and selection status. To stop summaries,
withdraw consent on that PC or turn them off on the receiver.

Plan summaries start off. From the terminal on the chosen PC, run
`upshot dashboard machines summary-enable GRANT` and confirm the fields and
receiver identity. Wait for the PC's consent to appear under that grant in
`upshot dashboard receiver status`. Then run
`upshot dashboard receiver summary-select PROJECT_ID GRANT` and confirm the
source identity. Selecting another approved grant retires the prior source and
clears its tree in the same change.

When both ends support plan details, an approved plan source automatically
shares titles, short summaries, dependencies, readiness, gate presence and
merge policy with all paired viewers. Excerpts may reveal sensitive
information. The source removes unsafe spans before shortening the text
and marks partial or omitted fields. Current details expire within one
minute of the read. Only approved saved-plan viewers can see the last
copy for up to 72 hours from that same read.

To keep summaries but stop sharing details, turn off **Share plan details**
for the project in **Settings → Machines** on the source PC. This withdraws
current and saved details on contact. Offline copies keep their deadlines.
The choice persists on that PC. Older builds can reject the saved setting.
Keep the PC on a compatible build if it cannot read the current state.
Never delete permission records or restore an older copy to downgrade.

Running shows the source and last successful read. A read can fail when the
default branch or planning index is missing, unreadable or too large. The
summary clears after a reported failed read or after a minute without a fresh
read. Live activity continues at project level and reattaches to exact plan or
slice keys when a valid summary arrives. An update-required summary status
means the peer needs a compatible build for the summary feed. Activity uses its
own negotiated feed. A consent-required summary asks that operator to confirm
the current disclosure again. A desktop receiver uses its own plan checkout.

Use `dashboard machines summary-revoke GRANT` on the PC, even when the
receiver is offline, or `dashboard receiver summary-revoke PROJECT_ID` on
the receiver. The PC stops sending and delivers its withdrawal on contact.
The receiver then clears its tree and acknowledges the withdrawal. Removing
the grant or project also clears the applicable summary. Viewer access has a
separate control.

`receiver status` reports the latest verified endpoint, completed check
failures and node key expiry when Tailscale provides it. It starts a recheck
in the background when access is enabled. Run it again after fixing a
Tailscale problem to see the result. Lost login, failed status reads,
proxy drift or failed proof block access. Reauthenticate with Tailscale
if the login was lost. If access is enabled, it resumes automatically
after a recheck verifies the pinned owner, HTTPS name and exact Serve
mapping and the HTTPS self-probe succeeds. Leave node key expiry enabled.
`receiver off` stores the local block and disconnects viewers. That block
survives restart and requires a new preview and confirmation. The administrator
checks for and removes only the exact recorded external rule. Keep the device port dedicated if
cleanup is uncertain.

On a systemd installation, use the
[withdrawal and rollback procedure](receiver-systemd.md#withdraw-roll-back-or-remove)
to block the service and its socket. For a foreground test, stop the
process with SIGTERM. Check status after restarting or upgrading to a
verified package. Keep current
private state, including revocations, across upgrades and rollbacks. If
state is incompatible, keep the service offline until you can use a
compatible build or use `receiver reset --confirm` while stopped and pair
senders and browsers afresh. If a reset is interrupted, startup stays
blocked until the offline reset completes. On removal, block
access first, stop the receiver and its socket activation, verify the
operator's rule cleanup, and remove the dedicated package and private
state when you no longer need them.

To switch between desktop and VPS, revoke the old receiver or grants on
each sender first. When the former receiver is reachable, revoke sender
grants and paired viewers there too. Its disconnected activity expires from
the original timestamps. Viewer records at the old receiver still need
manual cleanup. List the expected senders at the new receiver, then pair
and approve again. A rollback uses the same steps and fresh approvals.

### GitHub checks for a slice

After upgrading, Build and Deliver link a registered slice to its verified
GitHub pull request. Open the slice and expand **All checks** for job names,
times and links. A wait for CI and a past green milestone are separate
observations. A missing check, an incomplete list or a stale reading
cannot establish that a pull request is ready.

The local Dashboard and private receiver read independently. A compatible
source and receiver automatically share these links and results separately
from plan summaries with viewers paired at publication. Private repository
and job names may be sensitive. Turn off **Share plan details** under
**Settings → Machines** on the source before upgrading to keep these off
the receiver. A later withdrawal takes effect on contact. A receiver with
access can refresh while the source sleeps. It forgets an association
after 24 hours without confirmation that the pull request is open. A
source-only reading shows its original time and becomes stale after five
minutes. Neither host needs a webhook, an app installation or a CLI login.

Public reads start anonymously. For private repositories the reading
server can use its existing `GH_TOKEN` or `GITHUB_TOKEN`. Limit access
to the intended repositories and give read-only **Pull requests**,
**Checks** and **Commit statuses** permissions. To supply one optional
host credential instead, use an absolute `UPSHOT_GITHUB_TOKEN_FILE`
outside the checkout, readable only by the service account. A configured
file takes precedence. The reader never runs a credential helper.
See the [GitHub pull request](https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request),
[check run](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference)
and [commit status](https://docs.github.com/en/rest/commits/statuses#get-the-combined-status-for-a-specific-reference)
permissions.

For systemd, keep the token in a root-only file outside the installation.
An administrator can use a local drop-in for `upshot-receiver.service`
during an approved maintenance window. The shipped unit hides all of
`/run/credentials`. Preserve its other inaccessible paths (including any
local additions). With the blanket block removed, systemd isolates the
unit's read-only credential directory from other services' credentials.
Load only the GitHub file for this unit.

<!-- github-credential-start -->
```ini
[Service]
InaccessiblePaths=
InaccessiblePaths=-/dev/shm -/run/user -/opt -/srv -/var/www -/var/lib/tailscale
LoadCredential=github:/etc/upshot-secrets/github
Environment=UPSHOT_GITHUB_TOKEN_FILE=%d/github
```
<!-- github-credential-end -->

The reader accepts systemd's root-owned, ACL-readable mode 0440 only
at this unit's exact credential path. Keep ordinary token files private
to their owner (mode 0600 or 0400).

Reload the unit definitions and restart under the normal receiver procedure
to apply or rotate the credential. Keep the token out of commands, unit
text, repositories, logs and browser settings. Allow outbound HTTPS to
`api.github.com` only where the operator permits it.

## Reconcile T3 assignments

During an explicit chat refresh, the refresh coordinator can check existing
Build and Review attempts using the local T3 environment's read-only tools.
This covers older runs with a recoverable coordinator checkpoint or dispatch
record. Start with registered projects and known assignment attempts. Use
`t3_thread_list` with subagents included for discovery and `t3_thread_read`
for the coordinator and exact worker run. T3's project read supplies the
local workspace root for a thread whose worktree path is null. Take the
verification timestamp when each read returns. Collect fresh reads and keep
only the fields below. Missing tools, unreadable checkouts, paginated results
and missing bindings leave coverage incomplete. If nothing can be verified,
use the ordinary snapshot command.

Verify the original opaque task and attempt IDs and the exact worker thread
and run against the coordinator's saved assignment and dispatch result.
Verify the child's coordinator relationship in the T3 record and compare both
checkouts with the registered root by their canonical Git common directory.
Treat branch names, PR links, titles and plan state as context. A parent
thread waiting for a worker is counted through that worker's assignment.
If the original binding is missing or ambiguous, keep activity for that
attempt unknown. T3 thread and run records alone cannot supply the original
attempt key or establish complete coverage.

Prepare a private local JSON input with `version: 1` and these arrays:

- `bindings` holds verified `id`, `attemptId`, `coordinatorThreadId`,
  `childThreadId`, and `childRunId` from the original owner. Include
  `sliceRef` or `kind: "review"` only when verified in that record.
- `reads` holds `checkedAt` (UTC epoch milliseconds) and the corresponding
  T3 `thread` and `recentRuns`. Keep thread identity, project, worktree,
  relationship, status and run IDs. From pending background tasks keep only
  `kind` and `childThreadId`. Keep the bound run's ID, state, requested and
  transition times, and reported model IDs. Omit activity items, messages,
  titles, links, prompts, and provider or account identifiers.
- `projects` holds T3 `id` and `workspaceRoot` for the local projects needed
  by threads without a worktree. Use only same-environment records. If T3
  reports a delegation environment, supply the verified local environment as
  the top-level `environmentId` for comparison.

From the plugin root, run the local adapter and then the normal snapshot
command. Use absolute filenames in your private scratch directory.

```sh
node --input-type=module -e "
import { openRegistry, readLocalJson, writePrivate } from './tools/dashboard/registry.mjs'
import { reconcileT3Observations } from './tools/dashboard/t3-reconciliation.mjs'
const result = reconcileT3Observations(openRegistry(), readLocalJson(process.argv[1]), Date.now(), { includeUnbound: true })
writePrivate(process.argv[2], JSON.stringify(result))
" T3-EVIDENCE OBSERVATIONS
node tools/upshot.mjs dashboard snapshot --observations OBSERVATIONS
```

The adapter starts with the registered project's local publications. By default
`reconcileT3Observations(registry, input, now)` stays bound-only and strictly
read-only (writing zero observation files), attaching opaque `sessionKey` and
linked-worktree `worktreeKey` digests onto bound Tier 1 records. During an
ordinary explicit T3 chat refresh, pass `{ includeUnbound: true }` (or set
`input.includeUnbound = true`) to discover active and recent unbound ad-hoc T3
threads across registered repositories into a transient private
`--observations FILE` overlay with zero persistent observation writes. Unbound
discovery maps each fresh same-environment read to its unique registered
project via hardened local read-only Git metadata (`--no-optional-locks`,
`-c core.fsmonitor=false`, `-c protocol.allow=never`, `-c core.pager=cat`,
`GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`,
rejecting UNC paths before canonicalization and classifying linked worktrees by
`gitDir !== gitCommonDir`), excludes active bound child runs, waiting bound
coordinators, and waiting parents whose `pendingBackgroundTasks` subagent is
already represented in the same project, omits raw T3 thread titles completely,
and synthesizes strictly safe checkout labels (`"T3 · <safe-branch>"`,
`"T3 · <safe-worktree-label>"`, or `"T3 session"`).

It updates the same attempt by stable ID, retains terminal states and leaves
unchecked assignment times alone. It writes no coordinator ledger. To include
[Codex routing evidence](../references/providers/codex.md#capacity-and-cost) in the same
refresh, attach `result.capacity = codexCapacity(readLocalJson(capacityFile), Date.now())`
and `result.workspacePoolIds = result.capacity.pools.map(pool => pool.id)` before
writing `OBSERVATIONS` and running `dashboard snapshot --observations OBSERVATIONS`.
Remove all private scratch files when finished. Report the verified subset using
the snapshot's incomplete-coverage wording.

### Persist unbound T3 sessions (explicit request only)

Persistent syncing of unbound T3 sessions and any optional periodic
`schedule_task` refresh cadence run **only** when the member explicitly
requests persistent ad-hoc T3 syncing or explicitly approves the schedule—never
silently during an ordinary chat refresh.

```text
node <plugin-root>/tools/upshot.mjs dashboard t3-publish FILE
```

`dashboard t3-publish FILE` invokes `publishT3Sessions(registry, input, now)`,
persisting each affected project's sanitized unbound T3 sessions through locked
`publishObservation()` under a deterministic per-project UUID `runId` derived
from `sha256('upshot-t3-sessions-v1:' + project.id)` without mutating Upshot
Build or Review run files. When a previously recorded unbound thread's
`latestRunId` later matches a current binding in `input.bindings`,
`t3-publish` removes that bound run from the T3 sessions run file so ordinary
snapshots and live updates never keep a ghost unbound duplicate.
Subsequent refreshes settle finished runs to their terminal state; threads
deleted or omitted from later reads retain their prior `observedAt` and age out
to `activityEvidence: "stale"` after one hour. The command returns sanitized
project and session counts only.

## Supply current observations

If available, prepare a private local JSON object with `version: 1`,
`projects`, and `capacity` from verified local coordinator evidence. Pass
the file with `--observations` to replace persisted evidence for that
refresh, including its capacity input. Omit the option for the default store.
For T3 chat reconciliation, see [Reconcile T3 assignments](#reconcile-t3-assignments).
For Codex subscription capacity, see [Codex routing evidence](../references/providers/codex.md#capacity-and-cost).
The portable dashboard neither queries hosts nor launches work, and published
assignment rows carry pool references without publishing capacity readings.

- Each project record has its registered `id`, `observedAt` in epoch
  milliseconds, and the ordered `assignments` ledger and route `decisions`
  from [Build and Review](../references/model-routing.md#route-a-wave). Supply
  `candidates` from the same routing run so harness evidence joins by route.
  Supply the latest verified ledger for the project. Include
  `assignmentsComplete: false` when the ledger covers only part of the
  project. Omit `assignments` if the ledger is unavailable. Supply an empty
  array only for a verified ledger with no records. Assignment evidence at
  least one hour old appears as stale.
- Optional `tasks` join by assignment `id`. Include display-safe `title`,
  the canonical plan-tool `sliceRef`, epoch-millisecond `startedAt`,
  `endedAt`, `prOpenedAt`, and `ciGreenAt`, a display `subscription`, readable `rationale`, and opt-in
  `learning` with `summary` and `detail`. Optional project fields include
  `poolIds`, `milestones` (validated array of `{ kind, at, plan?, sliceRef?, prNumber?, label? }`
  with `kind` in `pr-opened`, `ci-green`, `pr-merged`, or `plan-finished`,
  timestamp `<= now`, references matching loaded plans/slices, positive integer
  `prNumber`, and display-safe `label <= 120` chars without control chars),
  `decision` with `title`, `detail`, and `checklist`, and
  `githubRepo` as `OWNER/REPO` for plan and PR links.
- Supply `capacity` as the [capacity helper's input evidence](../references/routing-fields.md#capacity-records),
  including `maxAgeMs`, pool definitions, and balance observations. The
  snapshot uses its refresh clock, collects holds from active attempts, and
  resolves aliases and parent pools. Include extra reservations only if they
  are separate from the supplied attempt records. Pool definitions may have
  display names. Each shared pool appears once with its applicable windows.

Limit the file to the selected evidence for registered projects. Leave out
credentials, prompts, private code, account identifiers, and undisclosed
learning details. Remove the private input file when it is no longer needed.

## Active-count snapshot contract

Version 1 snapshots provide `activeCount: { coverage, verified }` on each
project and on the workspace snapshot. `verified` is the number of current
reserved, pending, or started assignments after selecting the last ledger
entry per task ID. A project's coverage is `complete` when the ledger is
present, valid, complete, and observed less than an hour before the snapshot
clock, including the snapshot instant itself. Otherwise coverage is
`incomplete`. A fresh partial ledger contributes its valid current
assignments. Missing, invalidly dated, future-dated, and stale ledgers
contribute zero verified assignments.

Workspace `verified` sums project counts. Workspace coverage is complete
when at least one project is registered and every project's coverage is
complete. Only complete coverage gives an exact active count. Each task's
`active` reflects its recorded state, and `activityEvidence` is `current`,
`stale`, or `unverified`. Use both fields when counting active tasks. Use
`sources.assignmentsObservedAt` to date historical assignment evidence.

## Passive Git worktree inventory

Each registered project in a version 1 snapshot includes `worktrees` (an array
of linked Git worktree records) and `sources.worktrees` (`"available"` or
`"unavailable"`), plus `sources.worktreesTruncated: true` and
`sources.worktreesTotal` when a repository has more than 32 linked worktrees.
The inventory uses local read-only Git plumbing (`git worktree list --porcelain -z`,
`git rev-parse`, `git config`, `git status`, and `git rev-list`) with
`GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`,
`--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`,
`-c core.pager=cat`, `-c diff.external=`, stripped inherited `GIT_*` variables,
and bounded per-command timeouts.

Bare entries and Git's primary working tree (verified via
`gitDir === gitCommonDir`, even when a linked worktree root itself is
registered) are excluded. Non-local and UNC paths are rejected before any
filesystem canonicalization or `lstat` call (`dirty`, `ahead`, and `behind`
stay `null`). Before running `git status`, each linked worktree is verified to
still belong to the registered repository's Git common directory as a linked
worktree (preventing inspection of unrelated repositories at stale paths), and
clean/smudge/process/required filters are enumerated fail-closed (`git status`
is skipped with `dirty: null` if filter enumeration errors with exit code other
than `0` or `1`).

Each worktree entry emits strictly display-safe fields: `id` (64-character
lowercase SHA-256 hex digest), `label` (sanitized basename, max 80 characters,
fallback `"worktree"`), `branch` (sanitized short branch name without
`refs/heads/`, max 120 characters, or `null` when detached), `head` (abbreviated
8-character hex OID or `null`), `detached`, `locked`, `prunable` (booleans,
never raw lock or prune reason text), `dirty` (`boolean | null`), and `ahead` /
`behind` (non-negative integers or `null` relative to the local default ref).
Raw absolute paths, worktree paths, and `.git` paths are never emitted. Passive
worktrees represent local checkouts only and never increment
`project.activeCount.verified`, `snapshot.activeCount.verified`, reservations,
or pool aggregation.

## Plan and slice lifecycle timestamps and milestones

Dashboard snapshots include passive, offline-derived lifecycle timestamps on
`project.slices.plans[]` (`state`, `startedAt`, `completedAt`) and
`project.slices.slices[]` (`authorizedAt`, `startedAt`, `mergedAt`, `mergePr`),
alongside a deduplicated, chronologically sorted `project.milestones[]` array
(`pr-opened`, `ci-green`, `pr-merged`, `plan-finished`, with `plan`
standardized to the canonical plan filename such as `alpha.md`).

Historical transitions come from a bounded, read-only local Git pass anchored
strictly to a verified default-branch commit (`resolved.defaultOid` whenever a
remote-tracking default ref exists, or `headOid` in a local-only repository
only when `HEAD` is on `main`/`master` and `docs/plans*` is clean; feature
branches ahead of the default branch and dirty working-tree edits are never
scanned as verified merge evidence). The helper (`tools/dashboard/plan-history.mjs`)
runs `git rev-parse --is-shallow-repository`,
`git log -m --first-parent --max-count=500 --raw -z --no-abbrev --no-renames --no-textconv --no-ext-diff`,
and batched `git cat-file --batch` over regular top-level `docs/plans/*.md`
blobs (`100644`/`100755`, refusing symlinks and submodules) with offline Git
flags (`GIT_NO_LAZY_FETCH=1`, `GIT_OPTIONAL_LOCKS=0`, `GIT_TERMINAL_PROMPT=0`,
`--no-optional-locks`, `-c core.fsmonitor=false`, `-c protocol.allow=never`,
`-c core.pager=cat`, `-c diff.external=`, `-c diff.orderFile=/dev/null`,
`-c log.showSignature=false`, `-c log.showRoot=true`, and fail-closed filter
disabling), bounded timeouts and byte caps, and an in-memory LRU cache (32
entries keyed by canonical root and commit OID). Commit messages, author names,
author emails, and local filesystem paths are never read or emitted. Plan
completion (`plan.completedAt` and `plan-finished` milestones) requires both
the loaded plan and the verified default-branch anchor commit to meet the
completion condition.

Non-Git directories, shallow clones, partial clones with missing blobs, and
timed-out Git calls degrade cleanly to empty history without error, preserving
UTC-midnight `authorizedAt` fallback from `authorizedOn` and integer `mergePr`
(the highest PR number when multiple PRs are listed) for merged slices without
fabricating `startedAt`, `mergedAt`, or `completedAt`. Linked non-session observation attempts aggregate their earliest
verified `startedAt` into `slice.startedAt` (when not `proposed`) and
`plan.startedAt`, and project validated `prOpenedAt` and `ciGreenAt` timestamps
across retries onto tasks and `project.milestones[]`. Direct `--observations`
inputs and `buildDashboardSnapshot()` independently enforce the same milestone
sanitizer, stripping unsafe labels and dropping invalid/future timestamps,
unknown kinds, and foreign plan or slice references.
