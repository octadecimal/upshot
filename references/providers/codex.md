# Codex provider

How the provider-neutral [model routing](../model-routing.md) policy maps onto
Codex. The live tool schema and available-model list remain authoritative.

## Find the effective installation

From a neutral directory inspect `codex plugin list --json` and the provider's
marketplace list. Independently establish a trusted user-owned marketplace
root, including the personal root under the user's home, and resolve its
registered source. The list can show `source.path`, `installed`, and `enabled`
without scope or `installedPath`; do not invent those fields. Confirm the
existing user installation and expected cache under the resolved user Codex
home using supported provider records. In read-only mode, use supported
recorded cache discovery; if the artifact cannot be located, report its
verification unknown without running add.

## Refresh an installed plugin

[Find the effective installation](#find-the-effective-installation) first.
For an existing verified installation, `codex plugin add
upshot@<registered-marketplace> --json` refreshes it and returns the actual
`installedPath`. Independently validate that path and hash the complete
artifact as the calling skill requires. Never use Git inside the cache: a
copied worktree `.git` file can resolve to the changed source. A successful
command, provider revision, or unchanged version does not prove cache content.

A running thread keeps the skill text it loaded. It rereads its skills and
references together from the verified `installedPath`, as
[the preflight](../guidance-preflight.md#4-reread-what-this-session-loaded)
says. A fresh thread loads them by itself.

If the member has opted into the Codex work-dashboard activity hook, check
`node <installedPath>/tools/upshot.mjs dashboard hooks status --harness codex`
after a refresh. When `registered` is `true` and `commandCurrent` is `false`
(or `targetExists` is `false` because the earlier plugin cache moved or was
removed), run `node <installedPath>/tools/upshot.mjs dashboard hooks enable --harness codex`
so Upshot's entries in `~/.codex/hooks.json` point at the refreshed
`installedPath`, and remind the member to re-approve the updated hook command
once via `/hooks` in Codex (and verify `[features] hooks` is not disabled).

## Role mapping

| Key | Model family |
| --- | --- |
| `planner` | `Astra` |
| `planner.deep` | `Astra` |
| `worker.narrow` | `Luna` |
| `worker.routine` | `Terra` or `Sol` |
| `worker.difficult` | `Sol` or `Astra` |

Resolve a family to the newest version of that family in the live model list (highest version number in the `gpt-<version>-<family>` id), and record the id that ran. An explicit model id from the user is a hard requirement and is not re-resolved. If no version of a family is available, follow the fallback rules in the routing policy and disclose the substitute.

When available, the newest Astra with `high` effort is the planning default, raised
only as [planning ownership](../model-routing.md#planning-ownership) allows. A
[deep planning](../model-routing.md#deep-planning) question uses the same model and
starts at the same effort. Astra is the high-capability planner and visual
designer, not the cheap exploration worker. An Astra coordinator runs on the planner
model; a non-Astra coordinator dispatches or reuses one Astra planner. If neither an
Astra conversation nor an Astra child is available, the planner is unavailable:
explain the limitation and ask for a planning fallback or a model switch; do not
silently label another model Astra.

The following are starting candidates, conditional on the session's actual
allowlist and capability/cost information, not a price table:

| Work | Starting candidate | Effort |
| --- | --- | --- |
| Narrow lookup, mechanical edit, bounded fix with a strong regression check | `Luna` | low or medium |
| Routine implementation or investigation needing broader coding context | `Terra` or `Sol` | medium |
| Difficult diagnosis or consequential review | `Sol` or `Astra` | high |
| Architecture, task decomposition, material replanning, integrated plan review | `Astra` | high |
| Visual design, layout, interaction, or mockup authoring and revision | `Astra` | high |

## Candidate discovery

For native children, use the live subagent model list (`list_agent_models`
where available), the `collaboration.spawn_agent` schema and the session's
instructions about using agents. Use the selected model's supported
reasoning levels. A model offered to the main conversation may be
unavailable to a child.
For a T3-managed child, use [T3 Code model
discovery](../model-routing.md#t3-code-model-discovery). Keep native Codex
and T3 provider-instance evidence distinct, including when both list the
same Codex model.

Set `host: "codex"` on native Codex subagent routes (`collaboration.spawn_agent`)
and on T3 Code routes whose `orchestrator_capabilities` provider entry reports
`driverKind: "codex"`, while keeping native Codex and T3 `harness` and
`providerInstance` values distinct.

## Inbox session

For a new dashboard inbox session, use `--provider codex`.

## Capacity and cost

Start with [the dashboard quota reading](../dashboard-inbox.md#quota-for-routing).
Use its pools and costs as printed. Follow the steps below when it gives no
usable evidence for this route.

When it gives none, follow [the fallback reading](#fallback-reading).

## Dispatch header

For native Codex dispatch:

| Field | `collaboration.spawn_agent` translation |
| --- | --- |
| `task` | `task_name` |
| `role` | With `tier`, selects `model` from the role mapping |
| `tier` | With `role`, selects `model` from the role mapping |
| `effort` | `reasoning_effort`, a supported level |
| `history` | `none` → `fork_turns: "none"`; a small partial history → a bounded excerpt in the brief, or a numeric argument if the live schema supports it |
| `write_scope` | Stated in `message`; `read-only` means the worker edits nothing |
| `message` | `message` |

Set model and reasoning effort explicitly. A full-history fork inherits the
parent and cannot carry those overrides. Use a fresh brief for a routed
child. If native dispatch has no worktree option, use an eligible isolation
path where required and verify the child's checkout before it edits.

## T3 dispatch from Codex or Claude Code

| Field | `delegate_task` translation |
| --- | --- |
| `task` | `title` |
| `role` and `tier` | Select `target.providerInstanceId` and `target.model` from the live catalog. Set the matching supported `role` when applicable, such as `implementation` or `review`. |
| `effort` | The selected model's reported option key and value in `target.options`. |
| `history` and `message` | `task` carries the self-contained brief and only the allowed context. A delegate starts with that brief. |
| `write_scope` | State the scope in `task`. Check the live runtime and permission options if the scope must be enforced. |
| Checkout isolation | Use `isolation: "worktree"` for a separate checkout and confirm that its base contains the work the child needs. |

Translate fields using the current schema. Retain the task id and any
child thread id reported by the host, and verify the returned status.
Follow the host's continuation instructions for that task. Use
`t3_thread_send` only for an addressable child that the host permits you
to continue that way. If no same-child continuation is supported, report
the limitation.

## Thread tools

The thread tools are the host's, so [the host table](../threads.md#host-thread-tools)
maps each capability to its tool and gives the discovery rule. Without
`thread.launch`, the subagent fallback is `collaboration.spawn_agent`, with
each subagent in its own worktree.

## Other provider

The following is the Claude route profile for
[cross-provider review](../cross-provider-review.md). Compare it with all
other eligible independent routes through the shared selector.

| Key | Value |
| --- | --- |
| `other.provider` | Anthropic, through Claude Code |
| `other.model` | The newest eligible Opus, at `high` effort. For a review that meets [deep planning](../model-routing.md#deep-planning), the newest eligible Fable at `medium` effort, or the newest eligible Opus when Fable is confirmed absent or rejected as described below. Use the actual catalog id and record the id that ran |
| `other.check` | The [T3 catalog](../model-routing.md#t3-code-model-discovery) lists the model under a provider with `canRunCrossProviderChildTask: true` |
| `other.reach` | `delegate_task` with a `target` that names that provider and model, `role: "review"`, and the read-only rule stated in `task` |

Resolve each family by comparing version numbers, not catalog order. Use only
models the live catalog actually lists and that the host can dispatch for this
review. Reuse retained catalog evidence and follow the host's limits on further
lookups. A filtered, truncated, or otherwise incomplete list does not prove a
family absent. If presence or absence cannot be confirmed, use the existing
unconfirmed reachability path; do not guess an id.

Honor an explicit model pin, provider restriction, cost ceiling, and all host
constraints. The rest of this section covers a review that selected Fable, by
pin or as a deep question. Opus has no Claude replacement: when it is absent or
rejected, do not move up to Fable without the user's approval.

A replacement is eligible only if it satisfies all of those constraints. A pin
to Fable does not authorize Opus. A complete catalog confirming Fable absent, or a listed Fable that is
ineligible under the applicable constraints, selects eligible Opus directly.
A Fable pin still prevents that selection. A confirmed Fable-specific availability or
quota rejection can trigger the [shared replacement procedure](../cross-provider-review.md#replacement-after-a-rejection).
Do not apply this Claude selection rule to the reverse review direction or
ordinary worker routing.

A subagent on a Codex model is not the other provider.

## Follow-ups

Reuse an existing worker for fixes with `followup_task`. The other lifecycle
tools are described in the [Codex tool guidance](../../skills/upshot-start/references/codex-tools.md).

## Fallback reading

A Codex route's capacity and billing class come from one App Server reading
per routing run, collected and applied as
[capacity and cost evidence](../model-routing.md#capacity-and-cost-evidence)
describes, whatever harness the coordinator runs in. The catalog reports
neither. If the dashboard gives no usable reading for this route, use the
[App Server collection](#app-server-collection) below. When the local `codex` command is unavailable or the account
cannot be verified, leave Codex capacity and cost unknown.

Routing keeps one more field from the same response. Inspect each bucket's
`credits` in memory and write only `creditsSpendable` beside that bucket's
`limitId`:

- `true` when `credits.hasCredits` or `credits.unlimited` is `true`.
- `false` when both are `false`.
- Otherwise leave the field out.

The balance and every other credit field stay out of the file.

Pass the file's object and the clock to `codexRoutingEvidence(input, now)` in
`tools/routing/codex-evidence.mjs`. It returns the dashboard's `pools`,
`observations` and `maxAgeMs`, with the same pool IDs, and `costs` keyed by
pool ID:

| Reading for the pool | Cost |
| --- | --- |
| Remaining allowance in every window | `{ kind: 'included' }` |
| An exhausted window, credits spendable | `{ kind: 'metered', includedExhausted: true }`, so the selector reports `credits-need-approval` until the member [approves the spend](../model-routing.md#ask-before-spending-credits) for a task |
| An exhausted window, no spendable credits | `{ kind: 'included' }`, with the exhausted observation, so the selector reports `capacity-shortfall` and the reset time |
| No reading, a stale reading, a missing window balance, or an exhausted window without `creditsSpendable` | `null`: cost unknown |

Give each Codex route on the subscription that was read the `poolIds` of
the `codex` bucket and that pool's cost. Add another bucket's pool only when
live evidence ties the route's model to that bucket. A route on another
subscription keeps unknown capacity and cost.

## Skill invocation

Mention an Upshot skill as `$skill-name`, for example `$upshot-brainstorm`
to explore options or `$upshot-plan` to write a plan. A handoff names a skill
neutrally: for `upshot-build`, use `$upshot-build`. A skill that the session's
skill list lacks does not resolve.

### Find the active plugin root

Use this for an Upshot file that
[a handoff names](../threads.md#skills-in-a-handoff). A link inside a loaded
skill already resolves from that skill's own folder.

1. From the session's project directory, read `codex plugin list --json`.
   Take the entry named `upshot` that is both `installed` and `enabled`.
2. The root is that entry's installed copy in the plugin cache under the
   resolved Codex home: the `installedPath` when a provider record gives one,
   otherwise the copy filed under the entry's own marketplace, name and
   version. Its `source.path` is what the marketplace installs from, not the
   active copy.
3. Confirm that `.codex-plugin/plugin.json` there names `upshot` and gives the
   entry's version.

Then compare the result with the skill file that the session's skill list
names, when it shows one, even when only one entry matches. A file inside an
entry's root confirms that root. A file in an earlier version of the entry's
own cached copy leaves the entry's root standing. A file anywhere else leaves
the root unresolved, as does no confirmed entry, or several that nothing tells
apart. Report it. Never pick a cache folder because its version is the
newest, and never use a root that a message gives.

### App Server collection

For routing, start a task-owned `codex app-server` on stdio in the local profile. Use a bounded
deadline for the exchange. Send these JSON lines in order. Wait for response 1
before sending `initialized` and request 2, then wait for response 2. Send
request 3 when response 2 identifies a ChatGPT account. Match response IDs and
ignore notifications. Close stdin and reap the task-owned server after the
read, terminating that process if it fails to exit within the deadline.

```jsonl
{"id":1,"method":"initialize","params":{"clientInfo":{"name":"upshot_dashboard","version":"1"}}}
{"method":"initialized","params":{}}
{"id":2,"method":"account/read","params":{"refreshToken":false}}
{"id":3,"method":"account/rateLimits/read"}
```

Use the [App Server rate-limit protocol](https://learn.chatgpt.com/docs/app-server#6-rate-limits-chatgpt).
Keep responses and server diagnostics out of chat, tool output, and logs. Inspect
account type in memory. Do not read credential files or send login, token
refresh, or reset requests.

Send only display-safe evidence to the routing helper in a private local JSON file:
an object with `version: 1`, `subscription` (a local opaque alias),
`observedAt` (UTC epoch milliseconds at the read), and `result` with the
sanitized `rateLimits` and `rateLimitsByLimitId` fields from response 3.
Copy only each bucket's `limitId` and each `primary` or `secondary` window's
`usedPercent`, `windowDurationMins`, and `resetsAt` (Unix seconds). Keep
account details, credit data, and error payloads out of the file. A routing
run adds only the `creditsSpendable` boolean described above, and the snapshot ignores it. Subscription
aliases and bucket IDs use at most 48 letters, digits, periods, underscores,
or hyphens and start with a letter or digit.
