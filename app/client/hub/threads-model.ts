import { useEffect, useRef, useState } from "react";

import { type DemoT3, demoT3Schema, type HubThread, type HubThreads, hubThreadsSchema, type ThreadMessages, THREADS_PATH, threadMessagesSchema, threadsSwitchSchema } from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { type Answer, useAnswer } from "../data/index.ts";
import { contradicts } from "./threads-words.ts";

const PERIOD = 30_000;

/** Asks again whenever the window comes to the front, and while it is visible. */
export function useLook(reload: () => Promise<unknown>): void {
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") void reload(); };
    const timer = setInterval(look, PERIOD);
    addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [reload]);
}

export interface ThreadsHandle {
  /** What T3 last gave, or null before the first answer. */
  list: HubThreads | null;
  /** Whether the newest question to the server failed. `list` is then an earlier answer. */
  isStale: boolean;
  isSwitching: boolean;
  /** Set when the switch may not have changed. */
  switchProblem: string | null;
  turn: (isOn: boolean) => void;
  reload: () => void;
}

/** The project's T3 threads. They are read again whenever the window comes to the front, and while it is visible. */
export function useHubThreads(project: string): ThreadsHandle {
  const { data, problem, reload, accept } = useAnswer(`${THREADS_PATH}?project=${project}`, hubThreadsSchema, 0);
  const [isSwitching, setSwitching] = useState(false);
  const [switchProblem, setSwitchProblem] = useState<string | null>(null);
  useLook(reload);
  const turn = async (isOn: boolean) => {
    setSwitching(true);
    setSwitchProblem(null);
    try {
      const saved = await ask("PUT", `${THREADS_PATH}/switch`, threadsSwitchSchema, { isOn });
      if (saved.isOn) await reload();
      else accept({ state: "off" });
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      setSwitchProblem(error.reason === "refused" ? error.message : "Your PC did not answer, so the switch may not have changed.");
    }
    setSwitching(false);
  };
  return {
    list: data, isStale: problem !== null, isSwitching, switchProblem,
    turn: (isOn) => { if (!isSwitching) void turn(isOn); },
    reload: () => { void reload(); },
  };
}

/**
 * The last messages of one opened thread. They are gone when the component that asks is. They are read again when the thread
 * changed, and when a newer list contradicts this answer.
 */
export function useThreadMessages(project: string, thread: HubThread): Answer<ThreadMessages> {
  const answer = useAnswer(`${THREADS_PATH}/messages?project=${project}&thread=${thread.key}`, threadMessagesSchema, Date.parse(thread.changedAt));
  const { data, reload } = answer;
  const held = useRef<ThreadMessages | null>(null);
  useEffect(() => { held.current = data; }, [data]);
  // Each read of the list gives new objects, so this looks once for each.
  useEffect(() => {
    if (contradicts(thread.state, held.current)) void reload();
  }, [thread, reload]);
  return answer;
}

/** How the demo's invented T3 behaves, and what changes it. */
export function useDemoT3(changed: () => void): { t3: DemoT3 | null; behave: (t3: DemoT3) => void } {
  const { data, accept } = useAnswer(`${THREADS_PATH}/demo`, demoT3Schema, 0);
  const pressed = useRef(0);
  return {
    t3: data?.t3 ?? null,
    behave: (t3) => {
      pressed.current += 1;
      const own = pressed.current;
      void ask("PUT", `${THREADS_PATH}/demo`, demoT3Schema, { t3 }).then((saved) => {
        if (own !== pressed.current) return;
        accept(saved);
        changed();
      }, () => undefined);
    },
  };
}
