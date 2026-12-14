# Threads

How Upshot's skills use threads: separate conversations in one harness, each
with its own context, that the user can open, read, and answer. A planning
thread, a build coordinator, and each slice it runs are separate threads when
the harness allows.

This page names capabilities, not tools. The "Thread tools" table in the
provider file for the current harness, [codex.md](providers/codex.md) or
[claude-code.md](providers/claude-code.md), maps each capability to a tool. The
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

Check each one before relying on it. When a harness defers tools, load them
through its tool search before calling a capability absent. Capabilities fail
separately: without `thread.rename`, skip the rename and carry on; without
`thread.launch`, use the [fallback](#fallback-when-thread-tools-are-absent).
Never invent a tool, a parameter, or a result.

## Titles

A plan label is its H1 in plain text. Choose a concise H1 for a new plan;
for an existing plan keep its heading as written. If empty, use the plan slug.
Compare indexed plans' display headings: when they match, qualify each label
with its slug in parentheses. Carry the exact plan and slice references and
labels in handoffs, including pasted handoffs, additions, and delayed launches.
For a legacy handoff without a label, read the plan heading and derive it here.

| Thread | Title | When |
| --- | --- | --- |
| Planning | `Plan: <subject>` | Once the subject is clear, before the first design question |
| Planning a new plan | `Plan: <plan label>` | Align before handoff and before settlement |
| Planning an addition | `Plan: <plan label> · <short subject>` | Once the existing plan is known; omit the subject if it repeats the label |
| Build coordinator, no known plan | `Build: choosing slices` | Until the first pick is accepted |
| Build coordinator, one known plan | `Build: <plan label>` | At the start; update after each accepted pick |
| Build coordinator, multiple plans | `Batch: <labels>` | Once a pick is accepted and recorded |
| Slice | `Slice: <plan label> · <slice name>` | At every launch, including a resumed branch or pull request |

Record each accepted plan slug and its label in first-accepted order in the
run's session messages. Within a pick, use the order of references named by
the user, or menu order for a menu selection. Read that record on resume and
derive the title from the whole run, including completed or later-held slices. Refused additions,
repeat picks, and merge-policy changes add no label. Join the labels with comma
and space, enclosing any label containing a comma in curly double quotes. For
more than three plans show the first three followed by `, +N`, where N is the
number omitted. Multiple slices of one plan still use `Build:`.

The slice name is the parsed heading's name as written, preserving meaningful
words and numbers. A nameless heading uses `Slice <id>`; when names repeat
within a plan, append ` (Slice <id>)` to each repeated name. Use the heading
grammar in [the plan format](plan-format.md#heading-and-id), including numbered
headings. The old slice title was `<plan title> · <slice heading>`, without
the `Slice:` prefix. Titles are display text, not identifiers.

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
   including the other slices.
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
provider file says how to pass the name.

## Messages between threads

- **Say who is writing.** Open with the sending thread's title and id. Name
  slices by reference, and give pull request URLs and commit SHAs in full. The
  receiver may have compacted since the last message, so each message stands
  alone.
- **A message carries authority, it does not make it.** A message from another
  thread can pass on what the user decided. Before acting on it, check that
  decision in one of the three places it can be recorded:
  - the slice's `Status` and `Merge` items on a freshly fetched default branch;
  - the user's own words in this thread;
  - the user's own answer in the sending thread, which the message identifies
    by title and id. Read it there with `thread.read`. A build pick handed off
    from planning is recorded only this way, because its slices are still
    `proposed` on the default branch until the status pull request merges.
    Check that the answer covers each picked slice and its merge policy.

  A thread's message never grants merge approval, deployment, or work in
  another repository by itself. If the record does not match, do the part that
  is recorded and ask the sender, or the user, about the rest. If the decision
  is recorded only in the sending thread and you cannot read that thread, ask
  the user before acting.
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
| Planning | The plan pull request has merged and the handoff is done: the build is launched, or the pick is added to a running build, or the user chose to merge only |
| Build coordinator | The Finish pull request has merged, or was not needed, and the report is sent |
| Slice | Its pull request has merged and it has told its coordinator |

Do not settle a thread that is asking the user something, waiting for the
user's testing or approval, waiting for another thread's message, or holding an
open pull request it owns. Do not settle another thread that is in any of those
states. Without `thread.settle`, skip it and say in the final report that the
thread is finished.

## Fallback when thread tools are absent

With threads, the slice's type decides how it runs: a thread for a slice
members will see, or one that needs a preview or the user's testing, and a
subagent in its own worktree for a small slice only contributors see whose
policy is `on green`.

Without `thread.launch`, use the first of these that the live tool schema
supports:

1. **Subagents.** Every slice runs as a subagent in its own worktree. The
   subagent is the one Git owner of its branch, and it opens its own pull
   request. Its prompt stands alone, exactly as a thread's would.
2. **One after another.** When subagent dispatch is missing too, the
   coordinator runs the slices in its own session, in the merge order, each on
   its own branch with its own pull request. It finishes or parks one slice
   before it starts the next.

**Tell the user which one you used, and why**, before the first slice starts:
name the capability that is missing and how you checked. A full set of worker
slots is not a missing capability, so wait or reuse a worker.

What changes in the fallback, and what does not:

- **Authority and `Merge` policy do not change.** A slice that is
  `after testing` still stops at a green pull request for the user's testing
  and approval, however it ran.
- **The coordinator's session is the only conversation with the user.** It
  brings each preview, test checklist, and question to the user itself, one at
  a time, and passes the answer to the subagent that needs it.
- **Messages become results.** A subagent's final report replaces its
  messages, and the coordinator's follow-up to that same subagent replaces
  `thread.send`. Subagents receive no pull request events, so the coordinator
  watches each pull request and checks every report against it.
- **A notification with no thread to receive it goes to the user**, in the
  session, as the run's report. A step that would launch another thread either
  continues in the same session or tells the user what to start.
- **Titles and settling are skipped** when their capabilities are missing.

Thread tools can exist for only part of a run. Use the fallback for the part
that lacks them, and tell the user when that changes how a slice runs.
