# Continue until the authorized stopping point

Before a coordinator's final response, check: **Is there authorized, unblocked
work remaining toward this task's agreed outcome?** If yes, perform it. A plan,
completed preview, worker report, local pass, or pending CI is not the end of an
implementation task.

End the turn when the requested outcome is complete, a genuine human decision or
testing checkpoint is reached, the user asks to stop, or a concrete blocker
stops every authorized action; explain the decision or blocker and what it
prevents. Follow host limits and higher-priority instructions: this grants no
new authority and no unlimited retries or busy polling. Full worker slots mean
reuse or wait, not a new approval. At a pause, say what the user must do and
which action their answer unlocks. At a forced handoff, preserve the checkpoint
and say exactly what remains. A status update is not an approval request.

Before calling the outcome complete, compare it with the original request and
later explicit scope decisions, not just the execution plan or worker tasks.
Honor explicit exclusions and continue any omitted authorized work; a
requirement disappearing from a plan is not a scope reduction.

## Resolve approvals in context

Before requesting a decision, record the pending question, artifact/revision,
options, existing authorization, and the action each answer unlocks in the
[delivery checkpoint](delivery-checkpoint.md), and say what the user is reviewing
and what happens after approval. Read "ok", "looks good" or "option B" against
that question; when it resolves it, record the answer and source, clear the
pending decision, and execute the next authorized task in the same turn, without
asking for another acknowledgement.

After compaction, reconcile the question and revision with the latest reply and
live state. If several are pending, the artifact changed materially, or the reply
cannot be mapped unambiguously, clarify only that decision and continue
independent work. Never invent an approval from a stale checkpoint. A visual
choice does not override design-only or plan-only instructions, or
[delivery authority](ci-completion.md#delivery-authority).

## Keep worker handoffs internal

When a worker returns, inspect its diff and verification evidence, then accept it
or send a focused repair back to that worker, and continue without waiting for
the user to acknowledge it. A dispatched worker may end when its assignment is
done; the coordinator's completion check covers the whole authorized task. A
worker's claim is not verified success. Waiting for workers is ongoing work: use
notifications or bounded waits, do independent work, and follow the
[progress guidance](ci-completion.md#progress-without-repetition).

## Ask only questions that change the outcome

Use repository conventions and reasonable defaults for reversible details. Ask
when the answer materially affects scope, acceptance, a meaningful design choice,
safety, external commitments, or missing authority, and evidence cannot settle
it; a required human design review remains a valid pause. Give a recommendation
when justified, name the dependent work, and continue independent work. Silence
is not approval: never proceed with the dependent action without a required
answer. Existing authorization persists across phases.

## Learn from real tasks

During the next few user-assigned tasks, record in the local checkpoint each
stop a user had to nudge past despite existing authority. Keep notes local and
secret-free. Count only a nudge needed despite existing authority and no
blocker: a required review, new instruction or status question is none. Add no
telemetry and start no unrelated task to collect them. Add a workflow rule only
for a demonstrated miss, with its regression case.