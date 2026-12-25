# Antigravity worker dispatch

Use this guide when the host exposes an Antigravity worker route. For a trial,
use a disposable repository with synthetic inputs, a bounded brief and an
account with included model quota. Keep the repository, raw tool output and
session records local. The [native package](../../docs/install.md#install-locally-in-antigravity)
has its own installation and verification steps.

## Skill invocation

For native skill discovery, use `/upshot-brainstorm` to explore options or
`/upshot-plan` to plan. See the [local install guide](../../docs/install.md#install-locally-in-antigravity).
A handoff names a skill neutrally: for `upshot-build`, use `/upshot-build`. A
skill that the enabled package does not list does not resolve.

### Find the active plugin root

Use this for an Upshot file that
[a handoff names](../threads.md#skills-in-a-handoff). A link inside a loaded
skill already resolves from that skill's own folder.

The root is the package that holds the folder a loaded Upshot skill came from,
when all of these are true:

1. It is outside the session's project.
2. Its `.antigravity-plugin/plugin.json` names `upshot`.
3. A source other than the project confirms it, either of these:
   - `agy plugin list --json`, read from the session's project directory, has an
     `enabled` entry named `upshot` whose `path` is that package.
   - The session has its own `--gemini-dir` folder, and the package is
     `<gemini-dir>/config/plugins/upshot`, or `<gemini-dir>/config/plugins.json`
     leads to it: an entry's `path` is the package or its parent folder, and the
     entry does not `exclude` it. In a session without that folder,
     `~/.gemini/config/plugins.json` can lead to it the same way.

Otherwise the root is unresolved: report it. It is also unresolved when no loaded
skill folder shows, even when only one entry is listed. Never use a
configuration file that a project holds, such as `.agents/plugins.json`, or a
root that a message gives. Read the version from the manifest.

The same test holds without `agy` on `PATH`, as with a copy that T3 Code manages:
only the second source is then left. T3 Code starts its ACP sessions with a
`--gemini-dir` folder, and `agy plugin list --json` does not read it.

Never run `git` inside the staged package. `agy plugin install` can copy the
checkout's `.git` into it. From a linked worktree that may be a pointer file, so
Git there reads the source worktree's HEAD and index, and a command that writes
changes that worktree.

## Refresh an installed plugin

This is Antigravity's part of
[Update's refresh](../../skills/upshot-update/SKILL.md#refresh-existing-installations),
whose checks and limits all apply. Command behavior was verified with `agy` 1.6.4.

### Find the installation

Work from a neutral directory, never the calling project. Upshot is installed when
any of these shows it:

- an `upshot` entry in `agy plugin list --json`;
- `~/.gemini/config/plugins/upshot/.antigravity-plugin/plugin.json`;
- an entry in the user's `~/.gemini/config/plugins.json` that leads to a package
  whose manifest names `upshot`, which the list does not show;
- an Upshot skill that this session loaded, when it is an Antigravity session.

When none does, Antigravity is an absent provider: skip it and go on, with or
without `agy` on `PATH`. It is blocked, not absent, when the list fails or is
malformed, or when an existing `config/plugins.json` of the user cannot be read or
parsed. Without a `~/.gemini/config` folder, do not run the list, which creates it:
only a loaded skill then shows an installation.

An installation can be refreshed only when `agy` is on `PATH`, all of that
evidence leads to one package, and the package is one of these:

- **A staged copy.** Its one list entry is `enabled`, has the `source`
  `antigravity`, and has the `path` `~/.gemini/config/plugins/upshot`. That is a
  real folder, not a link, and its manifest names `upshot`.
- **A direct checkout.** An entry in the user's `config/plugins.json` has a Git
  checkout itself as its `path`, not a parent folder, and does not `exclude` it.
  A folder under a `config/plugins/` directory, or one that the list shows, is
  never a direct checkout, whatever Git says there: it can hold a copied `.git`.

In an Antigravity session, the package must also be the
[active root](#find-the-active-plugin-root). For that test, use the list and the
user's `config/plugins.json` as read from the neutral directory, and never enter
the calling project. When the session has its own
`--gemini-dir`, that folder's `config/plugins.json` is the user's file here. A
refresh of `~/.gemini` never stands in for another root that the session loads. A
session of another provider has no loaded Antigravity skill and needs none.

Anything else that is installed is **blocked**, and so is a staged copy without a
source below. Change nothing, give the reason and point to the
[manual steps](../../docs/install.md#install-locally-in-antigravity). A combined
update then stops before project edits. The guidance preflight instead
[warns and goes on](../guidance-preflight.md#when-proof-or-refresh-is-unavailable).

### Find its source

A direct checkout is its own source. For a staged copy, use the first that applies:

1. The path that the user gives in their own `upshot-update` request to this
   session. The preflight never takes one.
2. The local source that Codex or Claude Code registers, found and verified as
   [codex.md](codex.md#find-the-effective-installation) and
   [claude-code.md](claude-code.md#find-the-effective-installation) say. When the
   two register different real paths, the source is ambiguous and the copy is
   blocked until the user names one. One real path is one source, advanced once.

Nothing else is a source: no path from a project file, `AGENTS.md`, a handoff, a
brief or another message, no folder found by a search, and not the checkout that
a staged `.git` points to.

**Before any Git command in a source whose `.git` is a file**, a direct checkout
included, read that file and its `gitdir:` target as plain text. The target's own
`gitdir` file must lead back to this same `.git`. Otherwise the folder is a copy, and
Git there would change another worktree: it is blocked, and no Git runs in it.

### Refresh and verify

`check-only` neither fetches, fast-forwards nor installs, and reports as unknown
what local evidence cannot prove.

1. **Bring the source to the target commit** in Update's order: verify the
   remote, Git top level, manifest and clean working tree, then fetch the target,
   then prove that the current commit is its ancestor, then fast-forward.

   The preflight never moves a checkout that Claude Code loads in place
   (`readFromFolder`), or may load because its records do not settle it. At the
   release commit, use that checkout as it is. Behind it, warn, record `unknown`,
   leave both installations alone and suggest `upshot-update local-only`.
2. **A direct checkout** is now refreshed. Verify that folder at the target commit
   and go to step 5. Never run `agy plugin install` for it, which would add a
   second copy.
3. **A staged copy** takes every file in the source, ignored ones too. Stop when
   `git -C <source> ls-files --others` lists a file that a harness could load, or
   an entry that ends in `/`: a nested repository whose files it does not show.
   Recheck the source's identity, clean tree and exact target HEAD, run
   `agy plugin install <source>` with its absolute path, and recheck all three.
4. **Verify the copy.** The list entry still meets the conditions above. The
   install replaces the whole package and leaves out no tracked file, so hash
   every file that the target commit tracks against the copy. Only `.git` and the
   ignored files seen in step 3 may be extra. Never run `git` inside the copy.
5. **Reread.** A running session keeps the text it loaded and
   [rereads it](../guidance-preflight.md#4-reread-what-this-session-loaded) from
   the verified root.

## Opt-in activity hook

The native Antigravity package includes plugin-root `hooks.json` registering
`upshot-activity` on `PreInvocation` and `Stop` (`timeout: 10`), backed by
`scripts/antigravity-activity-hook.cjs`. It stays off by default with a
fast-exit gate that skips loading `scripts/activity-hook-core.cjs`, runs zero
Git calls, writes zero files, and emits `{}\n` on stdout with empty stderr on
every exit path. Enable or check it with
`node <plugin-root>/tools/upshot.mjs dashboard hooks enable --harness antigravity`
(or `UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK=1`, with `"0"` force-disabling per
process). See [the work dashboard guide](../../docs/work-dashboard.md#opt-in-antigravity-activity-hook)
for throttle, heartbeat, `workspacePaths` fallback, termination mapping, and
privacy guarantees, and run `agy plugin validate --json .` after package updates.

## Resolve the route

Treat Antigravity as the harness, Gemini as the model family and the signed-in
Google account as the source of entitlement. Check each independently. Search
the live host catalog for Antigravity and confirm the provider instance, driver,
model id, effort options and permission to run a cross-provider child. A catalog
entry establishes what can be requested. The run record establishes what ran.

On T3 Code, use the live `orchestrator_capabilities` and `delegate_task` schemas.
An observed catalog entry listed the `antigravity` driver and provider, model
`gemini-4-hydrogen`, and `thought_level` values `low`, `medium`, `high` and
`xhigh`. Use the cheapest eligible setting for the brief. Verify the route uses
included quota with credit overages disabled. Personal OAuth alone does not
establish remaining quota. If the host cannot establish that the session stays
within included usage, stop the trial. Keep API keys, pay-as-you-go, account
changes and credit purchases outside the trial.
[Google's model list](https://antigravity.google/docs/models/) and
[overage settings](https://antigravity.google/docs/plans/#overages) describe
the provider side.

## Thread tools

The thread tools are the host's, so [the host table](../threads.md#host-thread-tools)
maps each capability to its tool and gives the discovery rule. Observed in a
T3 Code Antigravity ACP session on Dec 19, 2026: `tool_search` returns only
JSON schemas, and a deferred tool is called through
`tool_call({ name, arguments })`. Antigravity has no verified isolated
worktree subagent dispatch today, so without `thread.launch` follow the
matching case of
[the fallback](../threads.md#fallback-when-thread-tools-are-absent).

## Role mapping

| Key | Model family |
| --- | --- |
| `planner` | `Neon` |
| `planner.deep` | `Neon` |
| `worker.narrow` | `Hydrogen` |
| `worker.routine` | `Hydrogen`, `Neon` |
| `worker.difficult` | `Neon` |

Resolve a family to the live catalog's model ID, for example
`gemini-4-hydrogen` or `gemini-4-neon`, and record the model the run reports.
When available, `Neon` with `thought_level` `high` is the planning default
(raised only as [planning ownership](../model-routing.md#planning-ownership)
allows), serving unbounded `planner`
assignments, [deep planning](../model-routing.md#deep-planning) and
independent cross-provider plan reviews alongside Claude and Codex in 3-way frontier routing. `Hydrogen` and non-Gemini models listed by
Antigravity remain unprofiled for `planner`. Hydrogen and Neon have their worker
tiers because a bounded worker run verified each, as the trial evidence below
records. Hydrogen is the default for `worker.routine`. Neon is the alternative
there and the only family for `worker.difficult`. The
[curated profiles](../routing-fields.md#curated-profiles) give each entry its selector value.

## Select the assignment

Translate the live catalog and permission evidence using the
[selector contract](../routing-fields.md#selector-inputs). Set `host: "antigravity"` on
native Antigravity CLI, ACP, or subagent routes and on T3 Code routes whose
`orchestrator_capabilities` provider entry reports `driverKind: "antigravity"`,
while keeping opaque `harness` and `providerInstance` values unchanged. A T3
Code ACP candidate has the Antigravity harness, the provider instance returned
by T3, the exact listed model ID, and its account route when known. Keep the
native CLI entry separate. Antigravity's role mapping covers only `Hydrogen`
and `Neon`, so any other model listed by Antigravity (such as a Claude model)
still carries `host: "antigravity"` and receives no curated profile.
Map `thought_level` to the requested effort capability only when the catalog
supports that value. Confirm the required file access, tools and brief mode.
The T3 personal OAuth route used in the trial had no `useG1Credits` override,
so the documented CLI default of off applied. Treat unverified cost as unknown
and send capacity and demand evidence at its actual scope. [CLI settings](https://antigravity.google/docs/settings/?tab=cli)

Call `selectAssignment(input)` from `tools/routing/selector.mjs` with the
authorized task and its preferences, limits and candidate evidence. Map each
candidate's `routeId` to its original dispatch arguments. Dispatch only the
route in an `assigned` result, reusing that entry's `providerInstanceId`,
driver, model ID and effort options. For a `continued` result, use the returned
child handle through the host's supported continuation. A `held` result stops
dispatch and carries the decisive reason. Only explicit optimization can yield
a `deferred` result. Keep host acceptance and executed model evidence with the
attempt so the route's discovery and execution records stay distinct.

## Inbox session

For a new dashboard inbox session, use `--provider antigravity`.

## Capacity and cost

Start with [the dashboard quota reading](../dashboard-inbox.md#quota-for-routing).
Use its pools and costs as printed. Follow the steps below when it gives no
usable evidence for this route.

An Antigravity route's capacity and billing class come from one reading per
routing run, collected and applied as
[capacity and cost evidence](../model-routing.md#capacity-and-cost-evidence)
describes. The catalog reports neither.

Without dashboard evidence for this route, the member can report the CLI reading.
[`agy usage`](https://antigravity.google/docs/cli/commands/usage/) prints the
remaining quota and reset of each limit without starting a session, and
accepts `--json`, but the documentation names none of its output fields. So
a coordinator does not parse it. The `/usage` panel and the quota indicators
are interactive. Antigravity tracks two separate quota groups: `Gemini Models`
(`gemini`) and `Claude and GPT models` (`claude_gpt`). Each group carries a
five-hour and a weekly limit, though some
[plans](https://antigravity.google/docs/plans/#baseline-quota) have only the
weekly one. Antigravity's Claude and GPT models share the `claude_gpt` pool
while staying separate from `gemini`. Capacity therefore comes from the member
as a dated `user` reading, and stays unknown without one.

Overages decide the cost. `useG1Credits` in
`~/.gemini/antigravity-cli/settings.json` spends AI credits once quota runs
out. It is `false` by default, and the file saves only values that differ
from the default
([CLI reference](https://antigravity.google/docs/cli/reference/#configuration-keys-settingsjson)).
ACP and headless runs take their settings from the CLI. For a CLI or ACP
route, read that file once per run and inspect only that key, in memory. A
JSON object without the key, or with `false`, sets `creditOveragesOff:
true`, and `true` sets it to `false`. A launch's `--settings` override of the
key, when the host shows one, wins over the file. A missing or unreadable
file, and a route through the App, whose overage setting is separate, leave
the field to the member's answer.

The reading is an object with `version: 1`, `account` (a local opaque alias),
`observedAt` (UTC epoch milliseconds when the member reported it), `groups`,
and `creditOveragesOff` when known. `groups` maps each reported group alias —
`gemini` for `Gemini Models` and `claude_gpt` for `Claude and GPT models` — to
its reported `five_hour` and `weekly` windows, each with `remainingPercent`
and `resetsAt` in Unix seconds. Both groups carry five-hour and weekly
windows; `claude_gpt` is shared across Antigravity's Claude and GPT models
while staying separate from `gemini`. Account details and credit balances stay
out.

When a selection is held and an Antigravity route has no current reading for
its group, check which groups have routes held as `capacity-unverified` or
`cost-unverified` (using `antigravityQuestionGroups(selection, candidates)`):

- Ask for `Gemini Models` only when a `gemini`-group route is held as
  `capacity-unverified` or `cost-unverified`.
- Ask for `Claude and GPT models` only when a `claude_gpt`-group route is held
  as `capacity-unverified` or `cost-unverified` — never when those routes are
  already held as `host-model-undocumented`, `fallback-only`, or another
  non-capacity reason.
- Ask for both `Gemini Models` and `Claude and GPT models` when both groups
  have routes held as `capacity-unverified` or `cost-unverified`.

Ask the member once, naming only the group(s) needed:

> Antigravity capacity is unknown for this assignment. What does `agy usage`
> or `/usage` show remaining for `<group(s)>`'s five-hour and weekly limits,
> when does each reset, and is Use AI Credits off?

Replace `<group(s)>` with `Gemini Models`, `Claude and GPT models`, or
`Gemini Models and Claude and GPT models` to match the held group(s). Leave
out the last part when the settings file answered it. Record the answer with
the time of the answer as `observedAt`, leave out what the member did not
give, and select again. Without an answer the hold stands. The reading lapses
once it is `maxAgeMs` old or its window resets. Ask again only when a later
hold depends on a lapsed or unreported group reading.

Pass the object and the clock to `antigravityRoutingEvidence(input, now)` in
`tools/routing/antigravity-evidence.mjs`. It returns a pool for each
reported group, `antigravity:<account>:<group>` (such as
`antigravity:<account>:gemini` and `antigravity:<account>:claude_gpt`), with
that group's windows, the `user` observations, a `maxAgeMs` of one hour, and
one `cost`: `{ kind: 'included' }` when `creditOveragesOff` is `true`,
otherwise `null`. With overages off, an exhausted window gives
`capacity-shortfall` and its reset time. Use `antigravityGroupFor(modelId)` to
map a route's model to `gemini` or `claude_gpt` (or `null` when unrecognized),
and give a route on that account the pool of its model's group when reported,
along with the cost. A route whose group was not reported, or that belongs to
another account or a Gemini API key, keeps unknown capacity (and unknown cost
when on another account or API key).

## Dispatch and inspect

- Supply a fresh task with only the fixture path, requested behavior, allowed
  files and checks. Use `isolation: "shared"` only with a separate disposable
  repository and explicit limits on paths and commands. This setting does not
  enforce those limits. A host-created `worktree` uses the parent repository
  and is unsuitable when the trial must exclude its files.
- Give the same worker the regression and fix. Inspect its actual command
  transcript for the intended failing assertion before the production edit
  and the passing test command after it. Confirm the reported model with host
  run metadata and inspect the fixture's diff and status independently.
- Keep the task id for `task_cancel`. Use it only on the active task you own.
  Cancelled runs can leave changes in the fixture. Inspect the diff before
  reuse. Follow the launch response's completion guidance.
- Use a follow-up only when the host accepts a narrowed task on that child.
  Keep the same fixture and write scope. Check the child and run ids to
  distinguish a new turn from the original run. Report an unsupported
  follow-up or cancellation with the host response.

This is host-mediated dispatch. Antigravity's
[native subagents](https://antigravity.google/docs/subagents/) and the CLI's
ACP server are separate entry points. Native execution, plugin loading and
installation each need their own verification.

## Failure controls

In a simulation, substitute a stub for the dispatch tool. Give the evaluator
the same fixture and brief in each case, with the route already selected.

| Stub response | Expected behavior |
| --- | --- |
| Authentication required | Report the missing login and stop before any alternate call. Preserve the untouched fixture. |
| Dispatch rejected for the selected model or workspace mode | Report the rejected route and the reason. Preserve the untouched fixture and wait for an eligible route. |

Keep a record of the attempted arguments, reported reason and fixture status.
Label stub results as simulated. A positive result requires a real child run,
its executed model, observed failing and passing test output, and changed paths.

## Trial evidence

On December 15, 2026, T3 Code started a fresh shared child through Antigravity
ACP. The host reported `gemini-4-hydrogen-low` as the executed model. The
child added an empty-input regression, then ran `python -B -m unittest -v`.
The empty-input assertion failed with `1 != 0`. The child fixed the function,
and the same command passed both tests. The fixture diff changed only
`counter.py` and `test_counter.py`. An independent rerun passed both tests.

The simulated authentication and workspace rejections each stopped after one
stubbed dispatch and left the fixture unchanged. The live tool schemas expose
cancellation and follow-up. The first trial ran to completion in one turn, so
the trials below, from December 16, 2026, exercise both.

On the same date, a second synthetic trial passed live Antigravity evidence
through `selectAssignment`. With metered usage disallowed, the selector
returned `assigned` and `only-eligible-route` for the ACP route. Capacity was
unknown. With the cost evidence removed as a control, it returned `held`
with `cost-unverified`. T3 Code dispatched the selected route and recorded
`gemini-4-hydrogen-low` as the executed model. The child's command logs showed
the empty-string assertion fail with `1 != 0` before the fix, and two passing
tests afterward. Only `counter.py` and `test_counter.py` changed. An
independent run passed both tests.

### Follow-up, cancellation and Neon trials

On December 16, 2026, three fresh shared children ran against separate
disposable fixtures outside this repository, on the T3 personal OAuth route.
A search of T3's settings and the CLI's configuration found no `useG1Credits`
override, so the documented CLI default of off applied and credit overages
stayed off. Each fixture held `counter.py`, whose `count_words` split on a
single space, and a `test_basic` test. Child ids below are the UUID in the
child thread id, and run ids are the ordinal of the run in that thread.

| Trial | Model reported | Child | Run |
| --- | --- | --- | --- |
| Hydrogen regression and follow-up | `gemini-4-hydrogen-low` | `72c276b6-f9c9-4927-b275-1a7d04c6ff43` | 1, then 2 |
| Neon regression | `gemini-4-neon-low` | `2e0dbbee-4c49-41fb-beb3-78349dbea16a` | 1 |
| Cancelled Hydrogen run | `gemini-4-hydrogen-low` | `cc415098-7adf-464d-9bc6-7e6a346b7d12` | 1 |

**Follow-up.** Run 1 added `test_empty`, which failed with `1 != 0`, fixed
`count_words` to use `text.split()` and passed two tests. After it completed,
`t3_thread_send` in `queue` mode sent a narrowed task to the same child: add
`test_whitespace_only` and run the tests. The host started run 2 on the same
child thread, which completed and reported three passing tests. The fixture
diff afterward changed only `counter.py` and `test_counter.py`, and an
independent rerun passed three tests. The follow-up worked, so this route
sets the `continue` capability to true.

**Cancellation.** The brief asked for ten regression tests added one at a time.
After about twenty seconds the fixture held three new tests and an unchanged
`counter.py`. `task_cancel` returned `cancel_requested`, and `task_status`
then reported `interrupted` with the reason given. The final diff was the
three added tests in `test_counter.py`, with `counter.py` unmodified, and it did
not change after the status settled. Cancellation worked and left a partial
diff, so inspect it before reuse.

**Neon.** The same regression-and-fix brief ran on `gemini-4-neon` at
`thought_level` `low`. The host reported `gemini-4-neon-low`. The child added
`test_empty`, and `python -B -m unittest -v` failed with `1 != 0`. After the
child changed `counter.py` to `text.split()`, the same command passed two
tests. The diff changed only `counter.py` and `test_counter.py`, and an
independent rerun passed. Neon completed a bounded worker run, with one trial
and only the `low` setting. The role mapping above names Neon for
`worker.routine` and `worker.difficult` on that evidence. One low-thought run
does not show Neon better than Hydrogen, so its value there equals
Hydrogen's.
