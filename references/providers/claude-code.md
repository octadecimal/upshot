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

Already-loaded skill text may be old while references read on demand reflect
the changed folder. A fresh session or `/reload-plugins` loads a consistent
refreshed context; preserve running sessions.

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

## Role mapping

| Key | `model` alias |
| --- | --- |
| `planner` | `fable` if available, otherwise `opus`; record which one ran |
| `worker.narrow` | `haiku` |
| `worker.routine` | `sonnet` |
| `worker.difficult` | `opus` |

`fable` is available when it is present in the live `model` enum and a dispatch
with it succeeds. When the default selection cannot use Fable, use eligible
`opus` as the planner and record the fallback. An explicit model pin still
binds the selection.
Once a `fable` dispatch fails as unavailable (for example, an HTTP 429 that
requires usage credits), keep using `opus` as the planner for the rest of the
session and record it; do not retry `fable` on each dispatch. If an existing
`fable` planner fails mid-session on a follow-up, start an `opus` planner, pass it
the prior planner's recorded decisions, and record the switch.
Opus is a defined planner fallback, not a relabel. A coordinator runs on the
planner model only when it runs on the model this selection picks. Identify the
coordinator's own model only from the model id the session states (for example
in its system or environment information); if no model id is stated, treat the
coordinator as not running on the planner model. Only when neither `fable` nor
`opus` is available is the planner unavailable: explain the limitation and ask
for a planning fallback or a model switch; never relabel another model as the
planner. Fable is never used for a worker tier.

"Astra" in a request or instruction means the planner role, which resolves to the
selection above.

## Dispatch header

| Field | `Agent` tool translation |
| --- | --- |
| `task` | `description` |
| `role` | With `tier`, selects `model` from the role mapping |
| `tier` | With `role`, selects `model` from the role mapping |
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
| `thread.launch` | `t3_thread_launch` with explicit `title`, `message`, `generateTitle: false` for build and slice launches when the live schema supports it, and a `workspaceStrategy` of `type: "worktree"`, `baseRef` set to the remote default branch, `startFromOrigin: true`, and `branch` set to the exact branch name. The host uses a passed `branch` exactly as given. It adds the user's branch prefix only to a branch it names itself, when `branch` is left out |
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
