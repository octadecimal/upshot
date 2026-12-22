export {
  clearCapacity, describePoolIdentity, listCapacity, mergeCapacityEvidence, normalizePoolId, readPersistedCapacity,
  saveCapacity, CAPACITY_PRUNE_AGE_MS,
} from "./capacity-store.ts";
export { runDashboard } from "./cli.ts";
export { CODEX_HOOK_EVENTS, deregisterCodexHooks, inspectCodexHooks, isUpshotCodexHookEntry, registerCodexHooks } from "./codex-hooks.ts";
export { HOOK_HARNESS_CONFIG, HOOK_HARNESSES, readHooksConfig, resolveHooksStatus, setActivityHooks, setClaudeActivityHook } from "./hooks-config.ts";
export {
  ASSIGNMENT_FRESH_MS, mergeAttempt, publishObservation, readHistoryRuns, readObservationRuns, readObservations, sanitizeAttempt,
  sanitizeMilestone, type ObservedAttempt,
} from "./observations.ts";
export { clearPlanHistoryCache, getPlanHistoryCacheStats, parseAuthorizedOnUtc, parseGitLogRawZ, prSetKey, readPlanHistory } from "./plan-history.ts";
export { isLocalPath, loadProjectPlans, readSummaryPlanTexts, resolveDisabledFilterConfigArgs, safePlanSource, type LoadedPlans } from "./plan-source.ts";
export { canonicalPath, linkedWorktreeKey, openRegistry, privateDirectory, readLocalJson, writePrivate } from "./registry.ts";
export { buildSliceSnapshot, renderSliceBrowser, runSliceBrowser, type SliceSnapshot } from "./slice-browser.ts";
export { sliceViewCode } from "./slice-view-code.ts";
export { buildDashboardInsights, buildDashboardSnapshot, summarizeLearningOutcomes, type DashboardSnapshot, type SnapshotMemory } from "./snapshot.ts";
export { explicitChildParent, publishT3Sessions, reconcileT3Observations, sampledSession, supervisesChild, t3SessionKey, t3AttemptId } from "./t3-reconciliation.ts";
export { DEFAULT_UI_PREFS, readUiPrefs, validateUiPrefs, writeUiPrefs } from "./ui-prefs.ts";
export { inspectProjectWorktrees, linkedCandidateProof, MAX_WORKTREES, parseWorktreePorcelainZ, refreshLinkedCandidates, verifyLinkedCandidate, type LinkedCandidate, type VerifiedWorktree } from "./worktrees.ts";
export { runGitText } from "../programs/index.ts";
export {
  allowanceCost, antigravityGroupFor, antigravityRoutingEvidence, codexRoutingEvidence, openLearningStore,
  parseRoutingPreferences,
} from "../routing/index.ts";
