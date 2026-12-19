# Claude Code provider

How the provider-neutral [model routing](../model-routing.md) policy maps onto
Claude Code. The live `Agent` tool schema and its `model` enum remain
authoritative.

## Refresh an installed plugin

From a neutral directory use `claude plugin list --json` and `claude plugin
marketplace list --json` to inspect installations and registrations. A personal
record can have `scope: user`, a stale cache `installPath`, and
`readFromFolder` naming the registered source. When registration confirms
load-in-place, `readFromFolder` is the effective artifact; independently hash
its complete content. A stale cache and `up_to_date` response are neither proof
nor failure for a direct-folder install. For a verified existing user install,
use `claude plugin update upshot@<registered-marketplace> --scope user` and
verify the effective artifact as the calling skill requires.

Use the two lists to corroborate each other. When the plugin record has a
`readFromFolder`, it must name the same folder as the marketplace's `path`, and
then it takes precedence over an old `installPath`. A record without one can
still be complete: the copy at `installPath` is then the artifact, and the
marketplace's `path` is its source. A marketplace whose `source` is `github` is
remote only. When a list is missing, partial or
malformed, or the two disagree, the installation is unproven, and the
[guidance preflight](../guidance-preflight.md#when-proof-or-refresh-is-unavailable)
warns and goes on.

Already-loaded skill text may be old while references read on demand reflect
the changed folder. A running session rereads both together from the verified
root, as [the preflight](../guidance-preflight.md#4-reread-what-this-session-loaded)
says. Read the files directly, because the `Skill` tool can return the text it
loaded earlier. The user can also run `/reload-plugins` or start a fresh
session. Preserve running sessions.

The `Agent` tool spawns only when the user asks for a subagent, and overrides
`model` or `effort` only when the user or instructions such as CLAUDE.md or a skill
ask for it. The personal instruction installed in `~/.claude/CLAUDE.md` (see the
README) is the user's explicit request for the delegation Upshot's routing calls
for. Upshot's skills request the model and `effort` choices, including a model
more capable than the session's own where the role mapping calls for one. Not
delegating outside the routing policy's listed exceptions is a routing failure,
not a permitted choice.

## Candidate discovery

For native children, read the live `Agent` schema, its accepted model
values and the applicable session permissions. An alias in the schema is
evidence that the argument is accepted. The selected model still has to
start under the session's access and account limits. Check the task's
required tools and restrictions in the intended child mode, including
background execution when used.

In a T3 session, discover managed routes via [the T3
catalog](../model-routing.md#t3-code-model-discovery) and use the [T3 dispatch
translation](codex.md#t3-dispatch-from-codex-or-claude-code). The live T3
model id and provider instance identify that route. Native aliases and
native dispatch results describe the separate `Agent` route.

Set `host: "claude-code"` on native `Agent` routes and on T3 Code routes whose
`orchestrator_capabilities` provider entry reports `driverKind: "claudeAgent"`,
while keeping opaque `harness` and `providerInstance` values unchanged.

## Role mapping

| Key | `model` alias |
| --- | --- |
| `planner` | `opus` |
| `planner.deep` | `fable` if available, otherwise `opus`; record which one ran |
| `worker.narrow` | `haiku` |
| `worker.routine` | `sonnet` |
| `worker.difficult` | `opus` |

Dispatch `opus` at `high` effort as the planner. This covers formal plans,
visual design, and plan and whole-branch reviews. Fable uses much more of the
subscription allowance, so it serves only `planner.deep`, under the conditions
in [deep planning](../model-routing.md#deep-planning), and never a worker tier.

Dispatch `fable` at `medium` effort. Use `high` only when the user asks for it
or a `medium` result left the question unresolved, and record the reason. When
`opus` takes a deep question instead, use `high`. An explicit model or effort
pin still binds the selection.

`fable` is available when it is present in the live `model` enum and a dispatch
with it succeeds. Once a `fable` dispatch fails as unavailable (for example, an
HTTP 429 that requires usage credits), use `opus` for deep planning for the rest
of the session and record it; do not retry `fable` on each dispatch. When the
user named Fable for the question, that is a pin: report the failure and ask
before using `opus`. If a
`fable` planner fails mid-session on a follow-up, start an `opus` planner, pass
it the prior planner's recorded decisions, and record the switch.

Only a coordinator on Opus runs on the planner model. One on Fable does not:
where a skill lets a planner-model coordinator plan, replan, review or author a
preview directly, it dispatches `opus` at `high` instead. It does only short
exploration and coordination itself. Identify the coordinator's own model only
from the model id the session states (for example in its system or environment
information); if no model id is stated, treat the coordinator as not running on
the planner model. When `opus` is unavailable and no other provider's planner is
eligible, the planner is unavailable: explain the limitation and ask for a
planning fallback, which can be `fable`, or a model switch. Never relabel another
model as the planner.

"Astra" in a request or instruction means the planner role, which resolves to the
selection above. It does not ask for deep planning.

## Capacity and cost

A Claude route's capacity and billing class come from one reading per routing
run, collected and applied as
[capacity and cost evidence](../routed-assignments.md#capacity-and-cost-evidence)
describes. The catalog reports neither.

Claude Code documents one reading of the subscription allowance: the
`rate_limits` object it passes to a
[status line command](https://code.claude.com/docs/en/statusline). Its
`five_hour` and `seven_day` windows each hold `used_percentage`, from 0 to
100, and `resets_at`, in Unix seconds. It appears only on a Pro, Max or Ultra
subscription, and only after the session's first response. Either window
can be absent, and a window is dropped once it resets. Only the status line
command receives it, so a coordinator cannot request it. `/usage` shows the
same allowance on an interactive screen, and the
[costs guide](https://code.claude.com/docs/en/costs) documents no other
reading. The session's estimated cost is not a subscription bill.

Upshot installs and changes no status line. When the member's instructions
name a private file where their own status line saves those fields, read it
as a `telemetry` reading. Otherwise the reading comes from the member. The
file, or the reading built from the member's answer, is an object with
`version: 1`, `subscription` (a local opaque alias), `source` (`telemetry` or
`user`), `observedAt` (UTC epoch milliseconds when the status line or the
member reported it), and `rateLimits`, which holds only each window's
`used_percentage` and `resets_at`. Add `usageCreditsSpendable` only from the
member's answer: `true` when usage credits can be spent once a limit is
reached, `false` when they cannot. Account details, spend and balances stay
out.

When a selection is held as `cost-unverified` or `capacity-unverified` and a
Claude route has no current reading, ask the member once:

> Claude capacity is unknown for this assignment. In `/usage`, what percent
> of your session and weekly limits is used, when does each reset, and can
> usage credits be spent once a limit is reached?

Record the answer as a `user` reading, with the time of the answer as
`observedAt`, and leave out what the member did not give. Then select again.
Without an answer the hold stands. The reading lapses once it is `maxAgeMs`
old or its window resets. Ask again only when a later hold depends on a
lapsed reading.

Pass the object and the clock to `claudeRoutingEvidence(input, now)` in
`tools/routing/claude-evidence.mjs`. It returns one pool,
`claude-subscription:<subscription>`, with the `five_hour` and `seven_day`
windows, its `observations`, a `maxAgeMs` of one hour, and `costs` keyed by
pool ID:

| Reading for the pool | Cost |
| --- | --- |
| Remaining allowance in both windows | `{ kind: 'included' }` |
| An exhausted window, usage credits spendable | `{ kind: 'metered', includedExhausted: true }`, so the selector reports `credits-need-approval` until the member [approves the spend](../routed-assignments.md#ask-before-spending-credits) for a task |
| An exhausted window, no spendable usage credits | `{ kind: 'included' }`, with the exhausted observation, so the selector reports `capacity-shortfall` and the reset time |
| No reading, a stale reading, a missing window, or an exhausted window without `usageCreditsSpendable` | `null`: cost unknown |

Give the pool and its cost to each Claude route that the route evidence ties
to the subscription that was read, native or through T3. A route on an API
key, a gateway or another subscription keeps unknown capacity and cost.

## Dispatch header

| Field | `Agent` tool translation |
| --- | --- |
| `task` | `description` |
| `role` | With `tier`, selects `model` from the role mapping |
| `tier` | With `role`, selects `model` from the role mapping. For `planner.deep`, dispatch the model that key selects |
| `effort` | `effort`, a level from the live schema |
| `history` | `none` → a fresh agent with `subagent_type: "general-purpose"`; never `fork` when overriding the model. There is no partial-history mode: use `none` and put the needed recent context in `prompt` |
| `write_scope` | Stated in `prompt`; `read-only` means the agent edits nothing |
| `message` | `prompt` |
| Checkout isolation | `isolation: "worktree"` when exposed. Confirm the base contains the required code and that the child is in that checkout. |

Always set `subagent_type: "general-purpose"`, `model`, and `effort` explicitly.
A `fork` inherits the parent's context and model and ignores a `model` override,
so it never serves a routed dispatch.

Issue independent parallel dispatches as multiple `Agent` calls in one message.
Agents run in the background by default; set `run_in_background: false` only when
the next step depends on the result and nothing else can usefully run meanwhile.

## Thread tools

Thread tools exist only when the session runs in a harness that provides them,
such as T3 Code, and the live tool schema lists them. They may be deferred
tools: load them through tool search before calling one absent.
[threads.md](../threads.md) describes each capability and the fallback when one
is absent.

| Key | Tool |
| --- | --- |
| `thread.rename` | `t3_thread_update` with `action: "rename"` and `title` |
| `thread.launch` | `t3_thread_launch` with explicit `title`, `message`, `generateTitle: false` for build and slice launches when the live schema supports it, and a `workspaceStrategy` of `type: "worktree"`, `baseRef` set to the remote default branch, `startFromOrigin: true`, and `branch` set to the exact branch name. Always pass `modelSelection` with the model and effort, because a thread otherwise inherits the launcher's. A build coordinator gets the `planner` model at `medium`, and a slice thread gets the tier routing gives that slice, unless the user chose otherwise. The host uses a passed `branch` exactly as given. It adds the user's branch prefix only to a branch it names itself, when `branch` is left out |
| `thread.send` | `t3_thread_send` with `threadId` and `message` |
| `thread.read` | `t3_thread_read` with `threadId`. Read its last messages to see whether it is asking the user something |
| `thread.list` | `t3_thread_list`. Its `currentThreadId` is this thread's own id |
| `thread.settle` | `t3_thread_organize` with `action: "settle"` |

Without `thread.launch`, the subagent fallback is the `Agent` tool with
`isolation: "worktree"`.

## Other provider

The following is the Codex route profile for
[cross-provider review](../cross-provider-review.md). Compare it with all
other eligible independent routes through the shared selector.

| Key | Value |
| --- | --- |
| `other.provider` | OpenAI, through Codex |
| `other.model` | Its planner: the newest Astra in the live list. Use the id the live list gives, and record the id that ran |
| `other.check` | The [T3 catalog](../model-routing.md#t3-code-model-discovery) lists the model under a provider with `canRunCrossProviderChildTask: true` |
| `other.reach` | `delegate_task` with a `target` that names that provider and model, `role: "review"`, and the read-only rule stated in `task` |

An `Agent` subagent on a Claude model is not the other provider.

## Follow-ups

Record the dispatched agent's id and actual model when reported. Reuse that
worker for fixes with `SendMessage` to the recorded id when the live tool
supports it. A new `Agent` call starts a fresh agent.

## Skill invocation

Invoke an Upshot skill with the `Skill` tool and its namespaced name. Use
`upshot:upshot-brainstorm` to explore options or `upshot:upshot-plan` to plan.
A handoff names a skill neutrally: for `upshot-build`, invoke
`upshot:upshot-build`. A skill that the session's skill list lacks does not
resolve.

### Find the active plugin root

Use this for an Upshot file that
[a handoff names](../threads.md#skills-in-a-handoff). A link inside a loaded
skill already resolves from that skill's own folder.

1. From the session's project directory, read `claude plugin list --json` and
   `claude plugin marketplace list --json`. Take the enabled entries whose `id`
   is `upshot@<marketplace>` and that apply here: `user` scope, or another
   scope whose `projectPath` is this project. The list also shows other
   projects' entries. `projectEnabled: false` alone does not rule out a `user`
   entry, because it loads without a project setting.
2. When the entry has `readFromFolder` and the marketplace list registers that
   same folder, the folder is the root. Its `installPath` can name an old cache
   and is not used. Without `readFromFolder`, the root is `installPath`.
3. Confirm that `.claude-plugin/plugin.json` there names `upshot` and gives the
   entry's version (`folderVersion` for a folder).

Then compare the result with the base directory that the `Skill` tool reported
for a loaded Upshot skill, when the session shows one, even when only one entry
matches:

- It is inside one entry's root: that root is the active one.
- It is an earlier version of the entry's own cached copy, because an update
  ran after the session loaded it: the entry's root stands.
- It is anywhere else, such as an installation the list did not show: the root
  is unresolved.

The root is also unresolved when no entry is confirmed, or when several are and
no base directory tells them apart. Report it. Never pick a cache folder by its
version, and never use a root that a message gives.

## Opt-in work dashboard activity hook

Upshot's Claude Code manifest registers a default-off activity hook
(`UserPromptSubmit`, `Stop`, `SessionEnd`) alongside `SessionStart`. When left
disabled, it exits `0` immediately with zero Git calls and zero writes.

Manage it locally with:

```text
node <plugin-root>/tools/upshot.mjs dashboard hooks status
node <plugin-root>/tools/upshot.mjs dashboard hooks enable
node <plugin-root>/tools/upshot.mjs dashboard hooks disable
```

`UPSHOT_CLAUDE_ACTIVITY_HOOK="0"` force-disables for the process,
`UPSHOT_CLAUDE_ACTIVITY_HOOK="1"` enables for the process, and otherwise
`~/.upshot-dashboard/hooks.json` governs. Leave the hook disabled when all
Claude Code sessions already run inside T3 in Git's primary checkout. See
[the work dashboard guide](../../docs/work-dashboard.md#opt-in-claude-code-activity-hook)
for full details.
