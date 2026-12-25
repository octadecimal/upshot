import { type RefObject, useEffect, useRef } from "react";

import { type HubStart, hubStartsSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { onForget, useAnswer, useServer } from "../data/index.ts";
import { StartBox } from "./start-box.ts";
import { type ThreadsHandle, useLook } from "./threads-model.ts";

const boxes = new Map<string, StartBox>();
// The next person who signs in on this page gets none of it, in whatever tab this one signed out. A restart of the server keeps it.
onForget(() => { boxes.clear(); });

/** The one box of a project in this page. It outlives the Hub's screen, so that looking at another one loses no text. */
function startBoxOf(project: string): StartBox {
  const box = boxes.get(project) ?? new StartBox(project);
  boxes.set(project, box);
  return box;
}

/** How long the page waits between its questions while a thread starts. */
const STARTING_PERIOD = 1000;

export interface StartsHandle {
  project: string;
  /** What the Hub started, newest first, or null while the server has not said or T3 actions are off. */
  starts: readonly HubStart[] | null;
  box: StartBox;
  /** Where the person types. The focus goes there when what had it goes away. */
  field: RefObject<HTMLTextAreaElement | null>;
  /** Starts what the box holds. */
  press: () => void;
  /** Starts a failed one again, while the page has its text. */
  again: (press: string) => void;
  /** Starts another from the text of one that may have started, while the page has it. */
  another: (press: string) => void;
  /** Takes what the server now says of one start, such as the thread that was found for it. */
  found: (start: HubStart) => void;
  /** Asks the server for its starts again. */
  refresh: () => void;
  /** Removes a record, and gives the reason when it may still be there. The thread stays in T3. */
  remove: (press: string) => Promise<string | null>;
}

/** The threads that the Hub started in a project. The records are the server's, so a reload shows the same. */
export function useHubStarts(project: string, { list, reload: reloadThreads }: ThreadsHandle): StartsHandle {
  const isOff = list?.state === "off";
  const { data, reload, accept } = useAnswer(`${THREADS_PATH}/starts?project=${project}`, hubStartsSchema, isOff ? 0 : 1);
  const run = useServer()?.data.runId ?? "";
  const box = startBoxOf(project);
  const field = useRef<HTMLTextAreaElement>(null);
  const starts = !isOff && data?.state === "read" ? data.starts : null;
  const isStarting = starts?.some(({ state }) => state === "starting") === true;
  useLook(reload);
  useEffect(() => {
    if (!isStarting) return;
    // Each question waits for the answer before it, because a newer question makes the page ignore an older one.
    let timer: ReturnType<typeof setTimeout>;
    const askSoon = () => { timer = setTimeout(() => { void reload().then(() => { if (isWatching) askSoon(); }); }, STARTING_PERIOD); };
    let isWatching = true;
    askSoon();
    return () => {
      isWatching = false;
      clearTimeout(timer);
    };
  }, [isStarting, reload]);
  // The thread of a start that ended is in T3's list, which the page read before it.
  const wasStarting = useRef(false);
  useEffect(() => {
    if (wasStarting.current && !isStarting) reloadThreads();
    wasStarting.current = isStarting;
  }, [isStarting, reloadThreads]);
  useEffect(() => {
    if (starts !== null) void box.settle(starts, reload);
  }, [starts, box, reload]);

  const newest = useRef<readonly HubStart[]>([]);
  useEffect(() => { newest.current = starts ?? []; }, [starts]);
  const page = {
    run,
    accepted: (start: HubStart, replaced: string | null) => {
      accept({ state: "read", starts: [start, ...newest.current.filter(({ press }) => press !== start.press && press !== replaced)] });
      // The answer was late, so nothing else here sees this start end.
      if (start.state !== "starting") reloadThreads();
      if (replaced !== null) field.current?.focus();
    },
  };
  return {
    project, starts, box, field,
    refresh: () => { void reload(); },
    press: () => { void box.press(page); },
    again: (press) => { void box.again(press, page); },
    another: (press) => { void box.another(press, page); },
    found: (start) => {
      accept({ state: "read", starts: newest.current.map((one) => one.press === start.press ? start : one) });
      reloadThreads();
    },
    remove: async (press) => {
      try {
        accept(await ask("POST", `${THREADS_PATH}/starts/remove`, hubStartsSchema, { project, press }));
        box.drop(press);
        reloadThreads();
        return null;
      } catch (error) {
        if (!(error instanceof ConnectionProblem)) throw error;
        return error.reason === "refused" ? error.message : "Your PC did not answer, so this may not be removed.";
      }
    },
  };
}
