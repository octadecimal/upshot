# Claude Code provider

How the provider-neutral [model routing](../model-routing.md) policy maps onto
Claude Code. The live `Agent` tool schema and its `model` enum remain
authoritative.

## Find the effective installation

From a neutral directory read `claude plugin list --json` and `claude plugin
marketplace list --json`, each corroborating the other. A record's
`readFromFolder` must name the marketplace's `path`; then it is the effective
artifact, over a stale cache `installPath`: hash its complete content, and treat a
stale cache or `up_to_date` response as neither proof nor failure. Without
`readFromFolder`, the artifact is `installPath` and the marketplace `path` its
source. A `github` marketplace `source` is remote only. A missing, partial,
malformed or disagreeing list leaves the installation unproven, and the
[guidance preflight](../guidance-preflight.md#when-proof-or-refresh-is-unavailable)
warns and goes on.

## Refresh an installed plugin

[Find the effective installation](#find-the-effective-installation) first.
For a verified existing user install,
use `claude plugin update upshot@<registered-marketplace> --scope user` and
verify the effective artifact as the calling skill requires.

Already-loaded skill text may be old while references read on demand reflect
the changed folder. A running session rereads both together from the verified
root, as [the preflight](../guidance-preflight.md#4-reread-what-this-session-loaded)
says. Read the files directly, because the `Skill` tool can return the text it
loaded earlier. The user can also run `/reload-plugins` or start a fresh
session. Preserve running sessions.

## Candidate discovery

For native children, read the live `Agent` schema, its model values and the
session permissions. An alias in the schema shows only that the argument is
accepted; the model still has to start under the session's access and limits.
Check the task's required tools and restrictions in the intended child mode,
background included.

In a T3 session, discover managed routes via [the T3
catalog](../model-routing.md#t3-code-model-discovery) and the [T3 dispatch
translation](codex.md#t3-dispatch-from-codex-or-claude-code); native aliases
describe only the `Agent` route. Set `host: "claude-code"` on native `Agent`
routes and on T3 routes whose provider entry reports
`driverKind: "claudeAgent"`, keeping `harness` and `providerInstance` values
unchanged.

## Role mapping

| Key | `model` alias |
| --- | --- |
| `planner` | `opus` |
| `planner.deep` | `fable` if available, otherwise `opus`; record which one ran |
| `worker.narrow` | `haiku` |
| `worker.routine` | `sonnet` |
| `worker.difficult` | `opus` |

Dispatch `opus` at `high` as the planner, for formal plans, visual design and plan
and whole-branch reviews. Fable uses much more of the subscription, so it serves
only `planner.deep`, under [deep planning](../model-routing.md#deep-planning),
and never a worker tier; such a dispatch follows
[deep planning here](#deep-planning-here).

Only a coordinator on Opus runs on the planner model, identified only from the
model id the session states, else treated as not on it. Where a skill lets a
planner-model coordinator plan, replan, review or author a preview directly, any
other, Fable included, dispatches `opus` at `high` and does only short
exploration and coordination itself. When `opus` and every other provider's
planner are unavailable, say so and ask for a planning fallback, which can be
`fable`, or a model switch; never relabel another model as the planner. "Astra" is
never a request for deep planning.

## Inbox session

For a new dashboard inbox session, use `--provider claude`.

## Capacity and cost

Start with [the dashboard quota reading](../dashboard-inbox.md#quota-for-routing)
and use its pools and costs as printed. It is one reading per routing run,
collected and applied as
[capacity and cost evidence](../model-routing.md#capacity-and-cost-evidence) says;
the catalog reports neither. When it gives no usable evidence for this route,
follow [the fallback reading](#fallback-reading).

## Dispatch header

| Field | `Agent` tool translation |
| --- | --- |
| `task` | `description` |
| `role` | With `tier`, selects `model` from the role mapping |
| `tier` | With `role`, selects `model`; `planner.deep` dispatches that key's model |
| `effort` | `effort`, a level from the live schema |
| `history` | `none` → a fresh agent with `subagent_type: "general-purpose"`, the needed context in `prompt`; there is no partial history, and never `fork` when overriding the model |
| `write_scope` | Stated in `prompt`; `read-only` edits nothing |
| `message` | `prompt` |
| Checkout isolation | `isolation: "worktree"` when exposed; confirm the base has the required code and the child is in that checkout |

Always set `subagent_type: "general-purpose"`, `model` and `effort`. A `fork`
inherits context and model and ignores `model`, so it never serves a routed
dispatch.

The `Agent` tool spawns only when the user asks for a subagent, and overrides
`model` or `effort` only when the user or instructions such as CLAUDE.md or a
skill ask. The instruction installed in `~/.claude/CLAUDE.md` (see the README) is
the user's explicit request for the delegation Upshot's routing calls for, and
Upshot's skills request the `model` and `effort` choices, including a model above
the session's where the role mapping says so. Not delegating outside the routing
policy's listed exceptions is a routing failure, not a permitted choice.

Issue independent dispatches as several `Agent` calls in one message. Agents run
in the background; set `run_in_background: false` only when the next step needs
the result and nothing else can usefully run.

## Thread tools

[The host table](../threads.md#host-thread-tools) maps the tools and gives the
discovery rule; load a deferred one through tool search. Without `thread.launch`,
the subagent fallback is `Agent` with `isolation: "worktree"`.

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

## Deep planning here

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

## Fallback reading

For the fallback, Claude Code documents one reading of the subscription allowance: the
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
| An exhausted window, usage credits spendable | `{ kind: 'metered', includedExhausted: true }`, so the selector reports `credits-need-approval` until the member [approves the spend](../model-routing.md#ask-before-spending-credits) for a task |
| An exhausted window, no spendable usage credits | `{ kind: 'included' }`, with the exhausted observation, so the selector reports `capacity-shortfall` and the reset time |
| No reading, a stale reading, a missing window, or an exhausted window without `usageCreditsSpendable` | `null`: cost unknown |

Give the pool and its cost to each Claude route that the route evidence ties
to the subscription that was read, native or through T3. A route on an API
key, a gateway or another subscription keeps unknown capacity and cost.

## Skill invocation

Invoke an Upshot skill with the `Skill` tool and its namespaced name. Use
`upshot:upshot-brainstorm` to explore options or `upshot:upshot-plan` to plan.
A handoff names a skill neutrally: for `upshot-build`, invoke
`upshot:upshot-build`. A skill that the session's skill list lacks does not
resolve.

### Find the active plugin root

For an Upshot file that [a handoff names](../threads.md#skills-in-a-handoff); a
link in a loaded skill already resolves from its folder.

1. From the session's project directory, read both `claude plugin list --json` and
   `claude plugin marketplace list --json`. Take enabled entries whose `id` is
   `upshot@<marketplace>` and that apply here: `user` scope, or another scope
   whose `projectPath` is this project. `projectEnabled: false` alone does not
   rule out a `user` entry.
2. With `readFromFolder` registered in the marketplace list, that folder is the
   root, not `installPath`; without it, `installPath`.
3. Confirm its `.claude-plugin/plugin.json` names `upshot` with the entry's
   version (`folderVersion` for a folder).

Compare with the base directory the `Skill` tool reported for a loaded Upshot
skill, when shown, even when only one entry
matches: inside an entry's root, that root is
active; an earlier cached version of that entry, because an update ran since,
keeps the entry's root; anywhere else, the root is unresolved. It is also
unresolved when no entry is confirmed, or several are and no base directory tells
them apart. Report it; never pick a cache folder by version or use a root a
message gives.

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
