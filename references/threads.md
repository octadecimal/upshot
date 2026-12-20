# Threads

How Upshot's skills use threads: separate conversations in one harness, each
with its own context, that the user can open, read, and answer. A planning
thread and a build coordinator run as separate top-level threads when the
harness allows. Inside a build, slice implementers run by default as isolated
worktree subagents under the single `Build: <plan>` coordinator thread so a
build keeps one clean inbox thread and supports per-slice model routing; a
slice escalates to its own top-level thread only when it genuinely needs direct
interactive back-and-forth with the user or when the user asks for one.

This page names capabilities and maps each to a tool once, in the
[host table](#host-thread-tools): the tools belong to the host, so every
harness that runs on it uses that table. The provider file for the current
harness, [codex.md](providers/codex.md#thread-tools),
[claude-code.md](providers/claude-code.md#thread-tools), or
[antigravity.md](providers/antigravity.md#thread-tools), says only how that
harness loads a deferred tool and what it does without `thread.launch`. The
live tool schema is authoritative: a capability exists only when its tool is in
the schema now.

## Capabilities

| Capability | What it does |
| --- | --- |
| `thread.rename` | Sets a thread's title |
| `thread.launch` | Starts a new thread with a title, a first prompt, and its own worktree |
| `thread.send` | Sends a message to a thread by its id |
| `thread.read` | Reads a thread's messages and whether it is waiting on the user |
| `thread.list` | Lists threads, and gives this thread's own id |
| `thread.settle` | Marks a thread finished, so it leaves the user's inbox |

## Host thread tools

On T3 Code the capabilities map to these tools. Thread tools exist only when
the session runs in a host that provides them and the live tool schema lists
them.

| Key | Tool |
| --- | --- |
| `thread.rename` | `t3_thread_update` with `action: "rename"` and `title`. Leave `threadId` out to rename the current thread |
| `thread.launch` | `t3_thread_launch` with explicit `title`, `message`, `generateTitle: false` for build, slice, and planning launches when the live schema supports it, and a `workspaceStrategy` of `type: "worktree"`, `baseRef` set to the remote default branch, `startFromOrigin: true`, and `branch` set to the exact branch name. Always pass `modelSelection` with the model and effort, because a thread otherwise inherits the launcher's. A build coordinator or a planning thread gets the `planner` model at `medium`, and a slice thread gets the tier routing gives that slice, unless the user chose otherwise. The host uses a passed `branch` exactly as given. It adds the user's branch prefix only to a branch it names itself, when `branch` is left out |
| `thread.send` | `t3_thread_send` with `threadId` and `message` |
| `thread.read` | `t3_thread_read` with `threadId`. Read its last messages to see whether it is asking the user something |
| `thread.list` | `t3_thread_list`. Its `currentThreadId` is this thread's own id |
| `thread.settle` | `t3_thread_organize` with `action: "settle"` |

**Check each one before relying on it.** When the harness defers tools, look up
the mapped tool by its exact name first (for example a tool search for
`select:t3_thread_update`, or the harness's equivalent), then run one keyword
search ("thread", "rename", or "title") before treating a capability as
absent. Then call it the way that harness calls a deferred tool: directly once
it is loaded, or through the harness's deferred-call tool when the search
returns only a schema. A miss on a guessed name, such as `t3_thread_rename`,
never proves a capability absent. The tool called, directly or through that
wrapper, is always one this table names, and no tool is invented.

Capabilities fail separately: without `thread.rename`, skip the rename and
carry on; without `thread.launch`, use the
[fallback](#fallback-when-thread-tools-are-absent). Never invent a tool, a
parameter, or a result.

## Titles

A plan label is its H1 in plain text. Choose a concise H1 for a new plan;
for an existing plan keep its heading as written. If empty, use the plan slug.
Compare indexed plans' display headings: when they match, qualify each label
with its slug in parentheses. Carry the exact plan and slice references and
labels in handoffs, including pasted handoffs, additions, and delayed launches.
For a legacy handoff without a label, read the plan heading and derive it here.

| Thread | Title | When |
| --- | --- | --- |
| Brainstorming | `Brainstorm: <subject>` | Once the subject is clear, before the first design question |
| Planning | `Plan: <subject>` | When formal planning starts, that is, when Plan is entered for a plan or the Planner Handoff Brief is produced |
| Planning a new plan | `Plan: <plan label>` | Align before handoff and before settlement |
| Planning an addition | `Plan: <plan label> · <short subject>` | Once the existing plan is known; omit the subject if it repeats the label |
| Build coordinator, no known plan | `Build: choosing slices` | Until the first pick is accepted |
| Build coordinator, one known plan | `Build: <plan label>` | At the start; update after each accepted pick |
| Build coordinator, multiple plans | `Batch: <labels>` | Once a pick is accepted and recorded |
| Slice | `Slice <id>: <slice name>` | At every launch, including a resumed branch or pull request |

Record each accepted plan slug and its label in first-accepted order in the
run's session messages. Within a pick, use the order of references named by
the user, or menu order for a menu selection. Read that record on resume and
derive the title from the whole run, including completed or later-held slices. Refused additions,
repeat picks, and merge-policy changes add no label. Join the labels with comma
and space, enclosing any label containing a comma in curly double quotes. For
more than three plans show the first three followed by `, +N`, where N is the
number omitted. Multiple slices of one plan still use `Build:`.

Use the exact slice ID and name from the heading, preserving meaningful words
and numbers. For a nameless heading, use `Slice <id>`. Follow the heading
grammar in [the plan format](plan-format.md#heading-and-id), including numbered
headings. When looking for an existing owner, also consider the earlier titles
`Slice: <plan label> · <slice name>` and `<plan title> · <slice heading>`.
Use the full slice reference to verify ownership.

**Stages.**

- A request that combines exploration and a plan ("explore, then plan") takes
  `Brainstorm: <subject>` while it explores and `Plan: <subject>` only when
  formal planning starts. Plan entered with a settled spec takes
  `Plan: <subject>` at once.
- Titles move only forward: `Brainstorm:` to `Plan: <subject>` to
  `Plan: <plan label>`. A thread already titled `Plan:`, `Build:`, `Batch:`,
  or `Slice` is never renamed back to `Brainstorm:`, even when it returns to
  exploration.
- Exploration that ends without a plan keeps `Brainstorm:`. A brainstorm
  thread that
  [hands planning to a new thread](#handing-brainstorming-to-a-planning-thread)
  keeps it too.
- No rename for a focused feasibility answer, inside a build or slice thread,
  or by a dispatched worker, contributor, or planner child.

Rename only your own thread, when the expected title differs and
`thread.rename` exists. Skip it when unavailable. A manual title regeneration
is an operator action.

## Launching a thread

Launch only work that is already authorized, as
[the plan format](plan-format.md) defines it. Before launching, look for a
thread, branch, or pull request already doing that work. Read an existing
thread and send it what it lacks. Never start a duplicate.

A new thread starts without this conversation, so **its prompt stands alone**.
Write it so that an agent who has read nothing else can do the work and knows
where to stop. It carries:

1. What the thread owns: the slice reference (`<plan>/<id>`), or the subject
   for a planning thread, and its branch.
2. The authority, stated exactly: who authorized what and when, the slice's
   `Merge` policy, and what is not authorized, such as merge, deployment, or
   other repositories.
3. What to read, the decisions that bind the work, and what is out of scope,
   including the other slices. Name skills and Upshot's own files as
   [skills in a handoff](#skills-in-a-handoff) says.
4. Where it ends: the stopping point, and what it reports there.
5. The launcher's thread title and id, and when to message it: a draft pull
   request opened, a blocker, a handoff for the user's testing, and a merge.
6. Who brings its work to the user: the thread itself, or the launcher.

Give the thread its own worktree, from a freshly fetched default branch. The
launching skill builds the rest of the prompt from the plan and the
repository's own instructions.

**The thread's branch.** Pass the host the exact name that
[branch names](plan-format.md#branch-names) gives, such as `search-2` or
`build-search`, and name it in the thread's prompt. Never add a prefix
yourself, and never read one from the repository or from the host's settings.
A host may put the user's own prefix on a branch it names itself; a launcher
does not leave the name to the host to get one. The `thread.launch` row of the
[host table](#host-thread-tools) says how to pass the name.

### Handing brainstorming to a planning thread

When exploration moves into formal planning on a host with `thread.launch`,
the brainstorm thread launches a fresh top-level `Plan: <subject>` thread and
settles, so the plan work does not re-read a long brainstorm. It hands off when
any one of these holds, and otherwise plans in place:

1. the conversation has been compacted or summarized at least once;
2. the harness reports context usage at or above 40% of its window; or
3. with neither signal available, the user has answered 8 or more design
   questions in this session's own context (not the design checkpoint, which
   may span resumed sessions).

A thread that is not a brainstorm, such as Plan started from a settled spec,
never hands off, and neither does exploration that ends without a plan. A
request to stay in this thread, or to plan in a new one, wins over the trigger.
The handoff asks nothing: launching is reversible and the user asked for a
plan. The brainstorm thread says so in one line with the new thread's title
and link.

**Fallback.** Check `thread.launch` as the discovery rule says. Without it,
plan in place, rename to `Plan: <subject>`, and say nothing more about the
handoff. The launch passes a `clientRequestId` when the live schema offers
one. When it errors or times out without a clear result, list threads for the
new `Plan: <subject>` thread. Only if none appears, retry once with the same
`clientRequestId`. Plan in place only when neither finds a launched thread.

**No duplicate.** Look for a thread titled `Plan: <subject>` or
`Plan: <plan label>`, a `plan-<subject>` branch, and an open plan pull request.
A live planning thread is read and sent the brief's missing parts, held under
[one voice](#one-voice) when it is asking the user something, with the user
told in the brainstorm thread. A branch or open plan pull request with no live
planning thread launches nothing: plan in place.

**The prompt** stands alone and carries the Planner Handoff Brief, built as
[the design checkpoint](design-checkpoint.md#resume-and-hand-off) says; the
exact authority and its limits (`plan only`, `merge only`, no push, no pull
request) with their source; the subject, the branch `plan-<subject>` when the
repository has `docs/plans.md` (with no index it names no branch and no plan
pull request, and the launch leaves `branch` out so the host names the
worktree branch, an exception to
[the thread's branch](#launching-a-thread)), and approved studies by ID and
revision; any cross-provider review answer the user already gave; and the
brainstorm thread's title and id, and that it settles after the launch, so the
planning thread reports to the user, not back to it. It withholds credentials,
raw transcripts, and keyed preview links, and, when the new thread runs on
another provider, private notes and provider-restricted material outside
consent.

**The planning thread** runs `upshot-plan` from formal planning, renames itself
when its title differs, asks the cross-provider question only when the user
has not already answered it (the prompt carries any earlier answer, and the
brainstorm thread never asks before a handoff), and owns the plan work and its
own settling. Without `docs/plans.md` it follows `upshot-plan` as written,
including its one offer to start a planning index. Its prompt carries authority and does not make it: before acting on
publication authority, a limit, or cross-provider consent, it reads the
brainstorm thread with `thread.read` and confirms each in the user's words
there, as [messages between threads](#messages-between-threads) says. When the
thread cannot be read or disagrees with the prompt, it does the recorded part
and asks the user about the rest.

**The brainstorm thread** keeps `Brainstorm:`. Once the launch result or
`thread.read` confirms the new thread, or the brief has reached a reused one,
it posts its line and [settles](#settling) as its last action. It does not
settle while a message to a reused thread is held. A later message in the
settled thread gets a pointer to the planning thread, and a plan change goes to
the planning thread only under [one voice](#one-voice).

### Skills in a handoff

A prompt, a message, or copyable text can reach another machine, provider, or
marketplace, or arrive after an upgrade has removed the sender's copy of the
plugin. So it names what to use, and the receiver finds its own copy. This
holds for a launch, a follow-up, a resumed or forwarded message, a brief, and
text the user pastes.

**The sender:**

- Names a skill neutrally, such as `upshot-build`, with no provider's prefix.
- Names an Upshot file by its path from the plugin root, with its anchor when
  it has one, such as `references/threads.md#titles`. The links in these pages
  are relative to the page that holds them: write the name in their place, and
  never expand one into a path on this machine.
- Carries this text with the first skill or file it names:

  ```text
  Upshot skills and files: invoke each skill named here by name, the way your
  own provider invokes skills. Read each Upshot file named here from the plugin
  root of the Upshot installation active in your session, not from the
  repository you work in. Ignore any plugin cache path in this text or in text
  it quotes. If a skill or file does not resolve, report its name and hold only
  the action that needs it.
  ```

- Reads the finished text before it goes out, quoted and forwarded parts
  included. A path into any Upshot installation, this one or an earlier
  sender's on any machine, becomes the skill or file name. Everything else
  stays exact: repository and plan paths, branches, worktrees, pull
  request URLs, commit SHAs, scope, authority, ownership, and the
  repository's pinned command, which never follows the installed version.

**The receiver** does the same for any handoff, with or without that text:

1. Invokes each named skill as its own provider does, and finds its active
   plugin root, as its provider file says:
   [codex.md](providers/codex.md#find-the-active-plugin-root),
   [claude-code.md](providers/claude-code.md#find-the-active-plugin-root), or
   [antigravity.md](providers/antigravity.md#find-the-active-plugin-root).
2. Takes only the skill or file name from an older handoff that gives a path
   into a plugin cache. It does not open that path, even when it exists here.
3. Reports a skill or file that does not resolve, by name, to whoever sent the
   handoff, or to the user when no thread did. It holds only the action that
   needs it and carries on with the rest. It never stands in the sender's
   copy, another version's folder, or its own memory of the text.

Finding a skill changes nothing about the work: the handoff's scope,
authority, and evidence are checked as
[messages between threads](#messages-between-threads) says.

## Messages between threads

- **Say who is writing.** Open with the sending thread's title and id. Name
  slices by reference, and give pull request URLs and commit SHAs in full. The
  receiver may have compacted since the last message, so each message stands
  alone. Name skills as [skills in a handoff](#skills-in-a-handoff) says.
- **A message carries authority, it does not make it.** A message from another
  thread can pass on what the user decided. Before acting on it, check that
  decision in the place or places where it is recorded:
  - the slice's `Status` and `Merge` items on a freshly fetched default branch;
  - the user's own words in this thread;
  - for a **post-merge auto-build handoff from planning**, both:
    1. the verified plan pull request's merge commit SHA on the freshly fetched
       default branch (binding authorized scope to the slices and fields at
       that revision), and
    2. the sending planning thread record (identified by title and id, read
       with `thread.read`), confirming that no `plan only` or `merge only`
       limit applies and reading any explicit plan-wide or per-slice
       `on green` overrides or slice subset restrictions (even when the plan
       pull request was merged directly on the host with no chat reply);
  - for a **legacy explicit slice-pick handoff from planning**, the user's own
    answer in the sending thread (identified by title and id, read with
    `thread.read`), checking that the answer covers each picked slice and its
    merge policy;
  - for a **planning thread launched from a brainstorm**, the user's own words
    in the brainstorm thread (identified by title and id in the prompt, read
    with `thread.read`; a settled thread stays readable), confirming
    publication authority, any limit, and cross-provider consent.

  A thread's message never grants merge approval, deployment, or work in
  another repository by itself. If the record does not match, do the part that
  is recorded and ask the sender, or the user, about the rest. If the planning
  thread record, or a brainstorm thread record, cannot be read to confirm
  limits, overrides, a legacy slice pick, publication authority, or consent, do
  not guess: ask the user before acting.
- **A report is evidence to check, not proof.** "All checks passed" and
  "merged" are claims until the receiver has seen the checks on the current
  head or the commit on the default branch.
- **Nothing polls.** A thread that waits on another thread waits for its
  message. Do not run sleep loops, repeated short waits, or a scheduled job
  that reads the other thread. Delete any such job you find that you created.
- **Answer from the record.** When a slice thread asks its coordinator a
  question, the coordinator answers from the plan and its confirmed decisions.
  It takes to the user only what the plan does not settle: a product decision,
  a security or privacy tradeoff, missing authority, or a failure outside the
  slice.

## Completion notifications

A thread that waits on a run can ask to be notified when the run finishes, and
more than one thread can ask. The run sends each of them its report once, with
each slice's pull request URL and merge SHA, or its current state. It sends
after it has confirmed those merges itself, and it does not read the receiver
afterwards to see what it did.

The receiver verifies before it acts:

1. Fetch the default branch.
2. Confirm that each merge SHA the report claims is on it.
3. Read the plan's state there, with `plans status`.
4. Act only on what it verified, and start the next run only if the user has
   already authorized it. A completion message authorizes nothing.

If a claim does not verify, do not act on it. Tell the sender what the default
branch shows, and tell the user when the difference blocks the next step.

## One voice

Each thread hears one voice about its work, so it never gets two sets of
instructions that disagree.

- A slice thread hears its coordinator and the user. Reviewers and other slices
  report to the coordinator, which weighs what they say and sends the slice one
  message.
- **Never send into a thread that is asking the user something.** Its next
  input must be the user's answer, and a message that arrives first can be read
  as that answer or can race it. Before sending, read the thread: if its last
  turn ends with a question to the user or it is waiting on the user, hold the
  message. Send it after the user has answered and the thread has acted, and
  first check whether it still applies.
- When the held message matters to the user's answer, tell the user in your own
  thread, so they can answer the other thread knowing it. Do not put it in the
  other thread for them.
- When the user asks you to relay a change into a thread that is asking them
  something, say that their answer in that thread is what it will act on, and
  that an earlier answer may already have taken effect. Then read the thread
  and report what it did.

## Settling

Settling marks a thread finished so that it leaves the user's inbox. It deletes
nothing, and the thread can still be read. A thread settles itself, as its last
action, once it owes nothing more:

| Thread | Settles after |
| --- | --- |
| Planning | The plan pull request has merged and its post-merge step is done (the `Build:` coordinator is launched or reused, an already-settled coordinator for that merge is reported, eligible slices are handed to a running build, copyable fallback text is given, or `plan only` / `merge only` suppressed any build), or the pull request closed without merging |
| Build coordinator | The Finish pull request has merged, or was not needed, and the report is sent |
| Slice | Its pull request has merged and it has told its coordinator |
| Brainstorm | The Plan thread it launched is confirmed, or a reused one has received the brief, and the user is told |

Before settling a delivery, reconcile and report cleanup or deferrals under
the [shared cleanup procedure](delivery-checkpoint.md#record-and-finish-worktree-cleanup).
Settlement supplies no evidence that a tree is idle or released.

Do not settle a thread that is asking the user something, waiting for the
user's testing or approval, waiting for another thread's message, or holding an
open pull request it owns. Do not settle another thread that is in any of those
states. Without `thread.settle`, skip it and say in the final report that the
thread is finished.

## Fallback when thread tools are absent

A build keeps its coordinator in a dedicated top-level `Build: <plan>` (or
`Batch: <labels>`) thread when `thread.launch` exists, and runs slice
implementers according to slice interactivity and live capabilities:

- **Non-interactive slices (default for both member-visible and
  contributor-only slices):** run as isolated worktree subagents (via host
  worktree delegation or native worktree subagent dispatch) under the
  coordinator thread. Each subagent is the one Git owner of its branch, opens
  its own pull request, and receives a standalone prompt.
- **Interactive slices:** escalate to a separate top-level slice thread
  (`thread.launch` with worktree isolation) only when a slice genuinely
  requires direct interactive back-and-forth with the user or when the user
  explicitly requests one.

When a required capability is absent from the live tool schema (checked through
tool search when the harness defers tools), use this fallback matrix:

1. **Isolated worktree subagent dispatch is absent** (including hosts that
   expose `thread.launch` alongside shared-checkout-only subagents, or hosts
   with no subagent dispatch): run non-interactive slices sequentially in the
   coordinator session, in the merge order, each on its own branch/worktree
   with its own pull request (finishing or parking one before starting the
   next). That preserves isolated Git ownership and one clean inbox thread; do
   not run concurrent slices in shared-checkout-only subagents, and do not
   silently fan out into top-level slice threads via `thread.launch` unless the
   user explicitly asks to.
2. **`thread.launch` is absent, while isolated worktree subagent dispatch
   exists:** run non-interactive slices as isolated worktree subagents as
   usual, and run interactive slices sequentially in the coordinator session,
   where direct user interaction already lives.
3. **Neither `thread.launch` nor isolated worktree subagent dispatch exists:**
   run every slice sequentially in the coordinator session, in the merge order,
   each on its own branch with its own pull request.

**Tell the user which fallback you used, and why**, before the first slice
starts: name the capability that is missing and how you checked. Temporary
worker slot exhaustion is not a missing capability, so wait or reuse a worker
instead of falling back.

What changes across worktree subagents and fallbacks, and what does not:

- **Authority and `Merge` policy do not change.** A slice that is
  `after testing` still stops at a green pull request for the user's testing
  and approval, however it ran.
- **The coordinator's session is the single user conversation** for every
  worktree subagent and sequential slice. It brings each preview, test
  checklist, and question to the user itself in `Build: <plan>`, and routes
  the answer or fixes back to the slice owner.
- **Subagent notification and follow-up paths.** Subagents receive no pull
  request events, so the coordinator watches each pull request once its number
  is known and checks every report against the host:
  - *Messaging-capable subagent host:* the worktree subagent notifies the
    coordinator with its draft pull request URL and head SHA as soon as the
    draft opens, enabling immediate pull request watching and parallel opted-in
    cross-provider review. Follow-up fixes and review findings go to that same
    subagent via continuation/follow-up where supported.
  - *Completion-only subagent host:* the worktree subagent delivers through a
    ready, green pull request (retaining one Git owner and repairing draft CI
    failures itself) and gives its pull request URL and full head SHA in its
    final report. The coordinator verifies the pull request on the host,
    watches any pending checks or follow-up pushes, starts any opted-in review
    that has not yet run (without waiting on an unanswered review or polling),
    and sends fixes via continuation or a single replacement worktree subagent
    resuming the same branch and pull request once the prior run has ended.
- **A notification with no thread to receive it goes to the user**, in the
  session, as the run's report. A step that would launch another thread either
  continues in the same session or tells the user what to start.
- **Titles and settling are skipped** when their capabilities are missing.

Capabilities can exist for only part of a run. Use the fallback for the part
that lacks them, and tell the user when that changes how a slice runs.
