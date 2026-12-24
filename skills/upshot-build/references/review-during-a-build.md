# Reviews during a build

Use this page when the cross-provider answer is yes. Cover every pick,
including later ones, at [its level](#how-much-review). Carry the level and
the source and scope of consent in the
[slice prompt](slice-prompt.md#parts-in-order).

## How much review

| Level | Slice | Review |
| --- | --- | --- |
| None | Only contributors see it, and it has no risk | No review. A slice the user names for review is level One |
| One | [Members see it](../SKILL.md#1-choose-the-slices), or the user names it, and it has no risk | One review, with rechecks by the same reviewer |
| Two | It has a risk, whoever sees it | That review and its rechecks, then a fresh second reviewer. Its worker is at the [difficult tier](../../../references/model-routing.md#required-implementation-routing) |

A slice has a risk when its
[`Risk`](../../../references/plan-format.md#risk-and-touches) names one of security,
data, migration, concurrency or shared protocol, or the coordinator sees one the
plan does not name. An absent `Risk` means
unknown: judge the slice from its text and the files it changes, and record
the level with its reason. The coordinator can raise a level at any time, on
what it or the slice's owner reports, and never lowers one. When a picked slice
has a risk, or one is found, follow [a slice with a risk](#a-slice-with-a-risk).

### A slice with a risk

Both reviews are required, and so is the recheck of any fix.

- The second reviewer is a new session, never the first one resumed. Start it
  after the first review's fixes are in, or on the same head when there were
  none. It must be independent of the authors, within the approved providers,
  and may be the same provider as the first. Give it
  [the reviewer's brief](../../../references/cross-provider-review.md#the-reviewers-brief)
  and the current head, without the first review's findings. It rechecks its
  own fixes.
- A required review or recheck did not run when, after any eligible
  replacement, none could start, it failed, or its 30 minutes passed, or when
  the user refused at a
  [consent check](../../../references/cross-provider-review.md#before-each-send),
  so nothing was sent. Record
  "not run". **The slice then waits for the owner, whatever its merge
  policy:** keep the pull request a draft, or open none on a repository that
  opts out of drafts, and report it to the coordinator. The coordinator asks
  the user once, as one multi-choice question: go on without that review, try
  it again, or keep holding. A consent request may share that question when
  "go on without that review" stays its own choice. A refusal to send is not
  that choice. Only that answer, or the missing review coming back clean on
  the current head, releases the hold. On a draft the coordinator then closes
  the pending question and
  [resumes the slice owner](#coordinator-fallback), or assigns one
  replacement after confirming that the owner ended, to mark it ready. Other
  slices proceed, and its dependents wait.
- A risk found late raises the level at once. On a ready, open pull request,
  apply the [merge hold](../../../references/ci-completion.md#merging-a-slice)
  and run the missing review on the current head under the same rules. After
  a merge, tell the user which review the slice did not get. A worker already
  running keeps the branch; a new assignment for the slice uses the difficult
  tier.

## Review the draft in the slice session

Before **every review, recheck and replacement**, the sender follows
[Before each send](../../../references/cross-provider-review.md#before-each-send).
Read the push project's identity and visibility from the host again and
build a fresh offer. Verify the user's words in the source thread or check
the remembered build answer locally against that offer. A prompt, run
record or previous review cannot grant consent. If anything is unclear,
changed or unavailable, send nothing. A slice subagent never asks the user.
Use [coordinator fallback](#coordinator-fallback) with the reason.

The slice owner requests review after pushing its finished, locally verified
work, including the [ready gate](../../../references/ci-completion.md#the-ready-gate)
contents, to the draft. Opening a draft alone starts no review. Verify the PR
and full head SHA on the host first. The owner uses the run's approved
[review scope](../../../references/routing-fields.md#review-requests) and
confirmed review capacity. The coordinator keeps the shared assignment
record and can set aside review capacity in the launch prompt. The slice
uses the selector within that allocation with fresh host and quota evidence.
If it needs unallocated capacity, use the coordinator fallback.

For a level above none, use
[the reviewer's brief](../../../references/cross-provider-review.md#the-reviewers-brief).
Give the slice reference, plan path, PR URL and full SHA. Point to the original
slice specification on the default branch or in the PR body. The reviewer
reads that revision, edits nothing, and reports to the slice while it owns
the review. At dispatch include the coordinator's thread and a supported
event or message path for any result after the slice's ready handoff or exit.
Pass the live review handle and deadline in that handoff so the coordinator
can receive the result. If delivery can only reach the slice and it cannot
outlive the review, use coordinator fallback before dispatch. This includes
completion-only hosts without a way to deliver directly to the coordinator.
Verify independence against the actual providers that wrote the work.

The owner records and [weighs each finding](../../../references/cross-provider-review.md#weighing-findings)
against the current draft. Fix real findings and verify the fixes locally.
Ask for a recheck with the original findings, the new SHA and the changes
only after verifying that the fresh offer covers those findings too.
Resume the same reviewer, in its own thread on T3 Code. Use a new independent
reviewer within the approved scope only if the original reviewer cannot be
resumed. Resolve findings before marking ready. When every review its level
needs has cleared the current draft, mark it ready once and report the
cleared SHA and review evidence, while the full ready CI runs.

On a repository that opts out of drafts, review the finished candidate diff
and its full SHA before opening the PR. Verify that the bookkeeping push
required by the [opt-out procedure](../../../references/ci-completion.md#without-draft-pull-requests)
changes only the delivery metadata and mockup retirement, and record both
SHAs. Any other change needs clearance of the new diff.

## Coordinator fallback

When consent cannot be verified, the coordinator asks the user for a new
answer before dispatch. A refusal means nothing is sent: the review did not
run, and a [slice with a risk](#a-slice-with-a-risk) still waits for the
owner. The coordinator repeats
the same fresh check before every send, including a recheck.

If the slice cannot start independent review or ensure delivery of its
result, it hands off the verified draft URL and full head SHA before readiness.
A completion-only owner returns it as the run result. The coordinator
verifies the draft and routes each review its
[level](#how-much-review) still needs on that head, once each and in order:
the first review with its rechecks, then for a slice with a risk the fresh
second reviewer, using the same rubric and deadline. A required review that
is unavailable [holds that draft](#a-slice-with-a-risk). It sends the disposition, including any real
fixes, to the same owner. Resume it where supported, or assign one replacement
to the same branch and PR after confirming that the previous owner has ended.
Even a clean or unavailable review gets a disposition, so the owner knows
whether the draft can move.
Any fixes and recheck run on the draft. This fallback also works in a
sequential slice, where the coordinator already owns the branch.

A slice report carries the review task or thread locator, actual reviewer
provider and model, reviewed SHA, disposition, and the findings and their
outcomes. For a review that did not run, include the reason and any task handle,
including the verified start and deadline for a timeout.
The coordinator reads the independent report and host evidence of its actual
provider and revision. A self-report or clearance for a superseded SHA is
insufficient. Where clearance cannot be confirmed, route each required review
that is missing.
Use the draft when available. For a draft opt-out, the coordinator reviews
the verified commit and immutable diff before the PR opens. At handoff it
compares that SHA with the live bookkeeping SHA itself and carries the
disposition forward only for the changes listed in the
[opt-out procedure](../../../references/ci-completion.md#without-draft-pull-requests).
If a PR is already ready and lacks verifiable clearance, hold merge until
review is resolved or, for a slice without a risk, the optional gate releases
under the deadline procedure. A verified failure or timeout is a disposition
under that procedure and does not trigger a new review. It releases only a
slice without a risk: a ready pull request with one stays held for the owner.

The coordinator records verified outcomes and publishes them under the
build's one run ID through
[dashboard observations](../../../references/routing-fields.md#publish-dashboard-observations).
Use `--kind review` and the same task ID across a review and its recheck,
with separate attempt IDs. Publish only states the host evidence supports.
The slice owns its review evidence and the coordinator owns the shared record.

## When a report arrives

The requester records every finding and weighs it against the current head.
Only a verified, in-scope problem is real. Record other findings with the
reason, or send an unresolved product or risk decision through the coordinator.
After the slice hands off or ends, deliver the result to the coordinator
through the configured path. The recipient checks the live PR state.
If a real finding reaches either the slice or the coordinator while the PR
is ready and open, that session immediately applies the
[merge hold](../../../references/ci-completion.md#merging-a-slice).
The slice alerts the coordinator in that same step. CI and clearance never
override a real finding in hand.

### The slice has not merged

When the coordinator receives real findings, send them to the slice owner
in one message (via subagent
continuation/follow-up where supported, a single replacement worktree subagent
resuming the same branch and pull request once the prior subagent run has
confirmed completion, or `thread.send` for an escalated slice thread), each as
a fix to make: its source, where it is, what goes wrong, and the check that
shows it. Follow [one voice](../../../references/threads.md#one-voice): while
an escalated slice thread is asking the user something, hold the message, and
read the merge state again before you deliver it. When resuming or relaunching
a child for that slice in a registered dashboard project, publish a new
`attemptId` under the same task `id`.

The slice owes a fix however the finding arrived:

- **Do not merge the head that lacks it.** Wait for the slice's next report
  and check it as [step 6](../SKILL.md#6-monitor-check-and-merge) says,
  looking for each fix in the diff. A finding counts as fixed before merge
  only when you saw its fix in the head that merged.
- **`after testing`:** the user tests the head that holds the fixes. When a
  question about an earlier head is already with the user, tell them that a
  fix is on its way and that a new question will name the new head. An
  approval of the earlier head does not cover the new one, as
  [the recheck before every merge](../SKILL.md#recheck-immediately-before-every-merge)
  says.
- **A question for the user** goes to them as one multi-choice question, with
  the finding, the plan text that is silent, and your recommendation. Ask it
  before that slice's merge question. A slice whose policy is `on green` does
  not wait for the answer: if it has merged by then and the answer makes the
  finding real, treat the finding as below.

### The slice has merged

Only a real finding takes this path. A question for the user still goes to
the user first, as one multi-choice question, and becomes a follow-up only
when their answer makes it real.

1. Fetch the default branch and check that the finding is still true there:
   run the check it names, or read the code. A finding that is no longer true
   is not real, "already handled".
2. A real finding that is still true becomes a follow-up. Record it, and tell
   the user in one line which slice it is about and what goes wrong.
3. Write it up as a `proposed` slice in the follow-ups pull request of
   [step 7](../SKILL.md#7-finish-report-and-settle). When that pull request
   is already open, the new slice is a new push to it: any question about its
   earlier head no longer stands, and step 7 says to ask again.

Do not send it to the slice as a fix: its pull request has merged, and its
owner may have settled. Do not fix it yourself, and never add it to the run:
nothing builds a follow-up until the user picks it.

## A review that does not answer

Start the 30-minute deadline when the verified head is submitted for review,
including fallback routing. A requested recheck has its own 30 minutes.
Use a host completion-or-timeout wait or a one-time deadline wake. If the
slice cannot arrange either, use coordinator fallback before dispatch.
If the coordinator also lacks that capability, record "not run". Never poll.
Other slices proceed. A [slice with a risk](#a-slice-with-a-risk) now waits
for the owner. The rest of this section's releases apply to other slices.
A qualifying [terminal launch rejection](../../../references/cross-provider-review.md#replacement-after-a-rejection)
before substantive output can use one eligible replacement within the
original deadline. Both attempts count as one review.

If no eligible attempt can start, review itself fails, or the deadline
expires, record "not run" with the reason and end dispatch for that review.
The optional review gate releases on the current head once all real findings in hand
are fixed and verified. Keep any required-review, human, or other merge
hold. In the coordinator fallback, send the owner the disposition even
when review failed. In either path, a late finding follows
[the findings procedure](#when-a-report-arrives).

Record any review still running as late, alongside the timeout if one
occurred. The build can report progress and merge eligible slices but
settles only after those review tasks answer or terminate, or the user
stops the wait. Receive late results through the delivery path set at
dispatch. If the build report already went out, send the updated counts
and any follow-up. A timeout or failure does not count as zero findings.

## The record and the counts

Keep one row for each finding in the run's record:

| Column | Holds |
| --- | --- |
| Slice | Its reference, level and the level's reason |
| Kind | Ambiguity, adversarial case, or boundary breach |
| Verdict | Real; not real, with the reason; or a question for the user, with their answer |
| Outcome | Fixed before merge, with the head that holds the fix; a follow-up, with the new slice's reference; or still open, with what it waits on |

The run's report gives the counts from these rows, as
[counts to report](../../../references/cross-provider-review.md#counts-to-report)
lists them, with the id of the model that ran. At the end every real finding
is either fixed before merge or a follow-up. Name any that is neither, with
what it waits on.
