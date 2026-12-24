# Claude Code tool guidance

The actual tool schema, models, permissions and repository instructions are
authoritative. Never edit global model or billing settings or enable paid API
fallbacks to make this workflow run. Read
[model routing](../../../references/model-routing.md) before edits, and the
[provider file](../../../references/providers/claude-code.md) for dispatch,
follow-up and skill invocation.

- Never invent `subagent_type`, model or lifecycle parameters absent from the
  live schema. `SendMessage` and the stop tool may be deferred: load them through
  tool search before calling follow-up or stopping unavailable. Stopping does not
  undo edits.
- Before an allowed fallback from delegation or model selection, keep the tool,
  model-enum or dispatch evidence. Never claim planner work without an available
  planner model, and honor a hard model requirement before dependent work.
- Before creating branches or moving work, inspect ownership (`git rev-parse
  --git-dir` and `--git-common-dir`, `git worktree list`,
  `git branch --show-current`); a detached HEAD alone proves no sandbox limit.
- If a permission or tool constraint blocks branch, push or PR operations, finish
  permitted verification and report the remaining action and evidence. Do not
  invent UI controls or commit unrelated files to manufacture a handoff.
- Preview UI with native visualization or browser tools or the bundled companion,
  and report what was rendered and exercised, separating HTTP checks from browser
  layout and interaction checks.
