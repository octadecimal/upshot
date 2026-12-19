/** Every screen reads the dashboard's data through these, wherever it comes from. */
export { loadData } from "./demo.ts";
export {
  type Connection, type Progress, useConnection, useDevices, useInbox, useNow, useOverview, useProgress, useProject, useProjects, useQuota, useServer,
} from "./store.ts";
