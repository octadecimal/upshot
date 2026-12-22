/** Every screen reads the dashboard's data through these, wherever it comes from. */
export { type Answer, useAnswer } from "./answer.ts";
export { endData, forgetData, setHistoryProject, startLive, tryAgain } from "./start.ts";
export {
  type Connection, type Progress, useActivityNow, useConnection, useDataTime, useDevices, useGeneral, useHasData, useInbox, useIsConnected, useIsDemo, useLastContact, useNow, useOldProjects,
  useHistorySources, useOverview, useProgress, useProject, useProjects, useQuota, useReceiverWorkspace, useRefusal, useServer, useSettingsVersion, useTimelineHistory,
} from "./store.ts";
export { questionCountLabel, receiverQuestions, useReceiverQuestions, useReceiverSummaries } from "./receiver.ts";
