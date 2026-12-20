# Cross-machine activity report

The version 1 report is a grant-scoped snapshot from local observation files
and verified live samples. An authorized caller supplies the receiver's
32-byte project correlation key and active grant ID. Key material stays in
the caller. Generate a fresh report for each read and stop generating and
accepting reports when the grant is revoked. A report cannot supply inputs
to another report.

Each opaque key is lower-case hex HMAC-SHA-256. Encode the domain tag and
each field in order as a four-byte unsigned big-endian byte length followed
by its UTF-8 bytes. Use the same project key across the accepted participants
for that receiver. Different projects and receivers use independently issued
keys.

| Domain tag | Fields |
| --- | --- |
| `upshot/activity/v1/assignment` | Coordinator run ID, original task ID, attempt ID |
| `upshot/activity/v1/t3-attempt` | Existing exact T3 thread/run digest, including its `t3-` prefix |
| `upshot/activity/v1/environment` | Verified execution environment ID |
| `upshot/activity/v1/coordinator-run` | Coordinator run ID |

The application fixtures include fixed vectors for all four domains, a
multibyte field, and adjacent field boundaries. Execution is carried
separately from attempt identity. A verified environment key can be matched
only to the same environment key. Reporter-relative execution refers to the
authenticated sender of that report. With unknown execution, require one
unique exact T3 match before attributing an assignment to a sample's machine.
Unmatched work retains its verified phase and the identity of its reporter.
Plan and slice references come only from the original publication.

For a current exact match, count one assignment and keep its verification
time and phase. An assignment otherwise expires one hour after verification.
For one further hour a started assignment with a plan or slice reference
and an exact T3 match key may supply a binding, including when its coordinator
sees no sample. Count only a current exact sample and label the bound phase
“last reported”. The binding carries the original observation time and no
current state. A reset retires the binding from its own coordinator run and
slice using the attempt's first observation. A later heartbeat on that
attempt cannot restore the reference or phase after the reset. Receivers
can still count a freshly verified, exact sample as independent work at
project level. A terminal assignment can suppress its exact sample, and
contributes no work itself. A retry or follow-up is another attempt even
within the same thread.

Samples have their own evidence times and expire after 60 seconds. They
carry no session keys or checkout metadata. Coordinator transitions have
their own clock. Each run and slice contributes its latest transition and
the last effective reset time, even after a later transition. An assignment
heartbeat and a coordinator wait have independent evidence times. An
unreadable publication leaves the other runs available with partial read
health.

`sampleHealth` describes the local T3 sampler independently. It is
`disabled` when sampling consent is off, `unread` before the first poll
completes, `ok` after a successful poll including an empty one, or
`failed` after an incomplete or failed poll. A failed poll can retain
samples that are still current. Disabled and unread sampling carry no
samples.
