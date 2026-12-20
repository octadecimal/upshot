// The installed exports are backed by the corresponding source modules.
declare module "*dist/cli.mjs" {
  export const CAPACITY_PRUNE_AGE_MS: typeof import("../../cli/index.ts").CAPACITY_PRUNE_AGE_MS;
  export const CODEX_HOOK_EVENTS: typeof import("../../cli/index.ts").CODEX_HOOK_EVENTS;
  export const DEFAULT_UI_PREFS: typeof import("../../cli/index.ts").DEFAULT_UI_PREFS;
  export const MAX_WORKTREES: typeof import("../../cli/index.ts").MAX_WORKTREES;
  export const buildDashboardInsights: typeof import("../../cli/index.ts").buildDashboardInsights;
  export const buildDashboardSnapshot: typeof import("../../cli/index.ts").buildDashboardSnapshot;
  export const buildSliceSnapshot: typeof import("../../cli/index.ts").buildSliceSnapshot;
  export const canonicalPath: typeof import("../../cli/index.ts").canonicalPath;
  export const clearCapacity: typeof import("../../cli/index.ts").clearCapacity;
  export const clearPlanHistoryCache: typeof import("../../cli/index.ts").clearPlanHistoryCache;
  export const deregisterCodexHooks: typeof import("../../cli/index.ts").deregisterCodexHooks;
  export const describePoolIdentity: typeof import("../../cli/index.ts").describePoolIdentity;
  export const getPlanHistoryCacheStats: typeof import("../../cli/index.ts").getPlanHistoryCacheStats;
  export const inspectCodexHooks: typeof import("../../cli/index.ts").inspectCodexHooks;
  export const inspectProjectWorktrees: typeof import("../../cli/index.ts").inspectProjectWorktrees;
  export const isUpshotCodexHookEntry: typeof import("../../cli/index.ts").isUpshotCodexHookEntry;
  export const linkedWorktreeKey: typeof import("../../cli/index.ts").linkedWorktreeKey;
  export const listCapacity: typeof import("../../cli/index.ts").listCapacity;
  export const loadProjectPlans: typeof import("../../cli/index.ts").loadProjectPlans;
  export const mergeAttempt: typeof import("../../cli/index.ts").mergeAttempt;
  export const mergeCapacityEvidence: typeof import("../../cli/index.ts").mergeCapacityEvidence;
  export const normalizePoolId: typeof import("../../cli/index.ts").normalizePoolId;
  export const openRegistry: typeof import("../../cli/index.ts").openRegistry;
  export const parseAuthorizedOnUtc: typeof import("../../cli/index.ts").parseAuthorizedOnUtc;
  export const parseGitLogRawZ: typeof import("../../cli/index.ts").parseGitLogRawZ;
  export const parseWorktreePorcelainZ: typeof import("../../cli/index.ts").parseWorktreePorcelainZ;
  export const prSetKey: typeof import("../../cli/index.ts").prSetKey;
  export const privateDirectory: typeof import("../../cli/index.ts").privateDirectory;
  export const publishObservation: typeof import("../../cli/index.ts").publishObservation;
  export const publishT3Sessions: typeof import("../../cli/index.ts").publishT3Sessions;
  export const readHooksConfig: typeof import("../../cli/index.ts").readHooksConfig;
  export const readLocalJson: typeof import("../../cli/index.ts").readLocalJson;
  export const readObservations: typeof import("../../cli/index.ts").readObservations;
  export const readPersistedCapacity: typeof import("../../cli/index.ts").readPersistedCapacity;
  export const readPlanHistory: typeof import("../../cli/index.ts").readPlanHistory;
  export const readUiPrefs: typeof import("../../cli/index.ts").readUiPrefs;
  export const reconcileT3Observations: typeof import("../../cli/index.ts").reconcileT3Observations;
  export const registerCodexHooks: typeof import("../../cli/index.ts").registerCodexHooks;
  export const renderSliceBrowser: typeof import("../../cli/index.ts").renderSliceBrowser;
  export const resolveDisabledFilterConfigArgs: typeof import("../../cli/index.ts").resolveDisabledFilterConfigArgs;
  export const resolveHooksStatus: typeof import("../../cli/index.ts").resolveHooksStatus;
  export const runDashboard: typeof import("../../cli/index.ts").runDashboard;
  export const runSliceBrowser: typeof import("../../cli/index.ts").runSliceBrowser;
  export const sanitizeAttempt: typeof import("../../cli/index.ts").sanitizeAttempt;
  export const sanitizeMilestone: typeof import("../../cli/index.ts").sanitizeMilestone;
  export const saveCapacity: typeof import("../../cli/index.ts").saveCapacity;
  export const setActivityHooks: typeof import("../../cli/index.ts").setActivityHooks;
  export const setClaudeActivityHook: typeof import("../../cli/index.ts").setClaudeActivityHook;
  export const sliceViewCode: typeof import("../../cli/index.ts").sliceViewCode;
  export const summarizeLearningOutcomes: typeof import("../../cli/index.ts").summarizeLearningOutcomes;
  export const validateUiPrefs: typeof import("../../cli/index.ts").validateUiPrefs;
  export const writePrivate: typeof import("../../cli/index.ts").writePrivate;
  export const writeUiPrefs: typeof import("../../cli/index.ts").writeUiPrefs;
}
declare module "*tools/routing/learning.mjs" {
  export const openLearningStore: typeof import("../../server/routing/learning.ts").openLearningStore;
}
declare module "*tools/routing/profiles.mjs" {
  export const PROFILES: typeof import("../../server/routing/profiles.ts").PROFILES;
}
declare module "*tools/routing/assignments.mjs" {
  export const reconcileAssignment: typeof import("../../server/routing/assignments.ts").reconcileAssignment;
  export const routeAssignments: typeof import("../../server/routing/assignments.ts").routeAssignments;
}
declare module "*tools/plans/cli.mjs" {
  export const loadPlans: typeof import("../../server/plan-tools/cli.ts").loadPlans;
}
