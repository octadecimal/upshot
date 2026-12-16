# Antigravity worker dispatch

This guide covers an explicitly requested worker trial. Use a disposable
repository with synthetic inputs, a bounded brief and an account with included
model quota. Keep the repository, raw tool output and session records local.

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
cancellation and follow-up. The successful trial ran to completion in one turn,
so cancellation and follow-up remain unverified in execution.
