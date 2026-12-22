import { QUESTION_ACTIONS, WORKSPACE_PATH, workspaceViewerView } from "../../shared/receiver-workspace.ts";
import { HISTORY_DETAILS, HISTORY_PATH, historyCopy, historyIndex } from "../../shared/timeline-history.ts";
import { detailCopy, detailIndex, PLAN_DETAIL_EVENTS, PLAN_DETAIL_PATH, PLAN_DETAIL_STATUS } from "../../shared/plan-detail.ts";
import { ask, events, isSignedIn, onTrouble } from "../connection/index.ts";
import { PAGE } from "../page/index.ts";
import { LiveData } from "./live.ts";
import { SavedData } from "./saved.ts";

let streamReadsDetails = false;
const live = new LiveData({ events: signal => {
  streamReadsDetails = PAGE.isReceiver && location.pathname.split("/")[1] !== "companion";
  return events(signal, streamReadsDetails ? PLAN_DETAIL_EVENTS : undefined);
},
  build: PAGE.build, saved: new SavedData(localStorage, isSignedIn, PAGE.isReceiver),
  ...(PAGE.isReceiver && {
    workspace: (signal: AbortSignal) => ask("GET", WORKSPACE_PATH, workspaceViewerView, undefined, signal, "optional", QUESTION_ACTIONS),
    details: {
      index: (signal: AbortSignal) => ask("GET", PLAN_DETAIL_PATH, detailIndex, undefined, signal, "optional", PLAN_DETAIL_STATUS),
      copy: (project: string, revision: string, signal: AbortSignal) =>
        ask("POST", PLAN_DETAIL_PATH, detailCopy.nullable(), { project, revision }, signal, "optional"),
    },
    history: {
      index: (signal: AbortSignal) => ask("GET", HISTORY_PATH, historyIndex, undefined, signal, "optional", HISTORY_DETAILS),
      copy: (scope: string, revision: string, signal: AbortSignal) => ask("POST", HISTORY_PATH, historyCopy.nullable(), { scope, revision }, signal, "optional"),
    },
  }),
});
let isStarted = false;

export function watchPlanDetails(): (() => void) | undefined {
  const release = live.watchPlanDetails();
  if (release && !streamReadsDetails && location.pathname.split("/")[1] !== "companion") live.reconnectForPlanDetails();
  return release;
}

export function setHistoryProject(project: string | null | undefined): void {
  live.setHistoryProject(project);
}

/** Shows the last data that this browser kept, and then the server's, for as long as the page is open. */
export function startLive(): void {
  if (isStarted) {
    void live.connect();
    return;
  }
  isStarted = true;
  onTrouble((reason) => { live.report(reason); });
  document.addEventListener("visibilitychange", () => { live.setVisible(!document.hidden); });
  addEventListener("online", () => { live.wake(); });
  if (PAGE.isReceiver) {
    addEventListener("offline", () => { live.report("unreachable"); });
    addEventListener("pageshow", event => { if (event.persisted) live.wake(); });
  }
  live.start();
  if (document.hidden) live.setVisible(false);
}

/** Another tab of this browser signed out, or found out that the server ended the sign-in. */
export function endData(): void {
  live.report("sign-in-needed");
}

/** Asks the server again now. The promise ends when the answer is known, and `useConnection` then has it. */
export function tryAgain(): Promise<void> {
  return live.connect();
}

/** Deletes the data from the page and from the browser, as a sign-out must. */
export function forgetData(): void {
  live.forget();
}
