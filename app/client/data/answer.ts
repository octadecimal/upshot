import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";

import { ask, ConnectionProblem } from "../connection/index.ts";
import { useIsConnected } from "./store.ts";

/** What the server said to a question of one screen. */
export interface Answer<Data> {
  data: Data | null;
  /** Why the last question has no answer. `data` is then the one before it. */
  problem: ConnectionProblem | null;
  /**
   * Asks again, and gives the new answer, or null without one. If a newer question started meanwhile, it gives the answer to that
   * one, because the page shows no other.
   */
  reload: () => Promise<Data | null>;
  /** Takes what the server answered to a change. */
  accept: (data: Data) => void;
}

/**
 * Asks for what no section has, such as settings that only this PC may see. It asks when the screen opens, after each
 * reconnect, and when `version` changes. The answer is gone with the screen, because it is no copy to keep.
 */
export function useAnswer<Data>(path: `/api/${string}`, schema: z.ZodType<Data>, version: number): Answer<Data> {
  const isConnected = useIsConnected();
  const [held, setHeld] = useState<Pick<Answer<Data>, "data" | "problem">>({ data: null, problem: null });
  // The newest question. An answer that arrives late does not replace its answer, nor what the server answered to a change.
  const asked = useRef<Promise<Data | null> | null>(null);
  const reload = useCallback((): Promise<Data | null> => {
    const question = async (): Promise<Data | null> => {
      let data: Data | null = null;
      let problem: ConnectionProblem | null = null;
      try {
        data = await ask("GET", path, schema);
      } catch (error) {
        if (!(error instanceof ConnectionProblem)) throw error;
        problem = error;
      }
      if (asked.current === own) setHeld((before) => ({ data: problem === null ? data : before.data, problem }));
      else if (asked.current !== null) return asked.current;
      return data;
    };
    const own = question();
    asked.current = own;
    return own;
  }, [path, schema]);
  const accept = useCallback((data: Data) => {
    asked.current = null;
    setHeld({ data, problem: null });
  }, []);
  useEffect(() => { if (isConnected) void reload(); }, [isConnected, reload, version]);
  return { ...held, reload, accept };
}
