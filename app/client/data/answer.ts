import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";

import { ask, ConnectionProblem } from "../connection/index.ts";
import { useIsConnected } from "./store.ts";

/** What the server said to a question of one screen. */
export interface Answer<Data> {
  data: Data | null;
  /** Why the last question has no answer. `data` is then the one before it. */
  problem: ConnectionProblem | null;
  /** Asks again, and gives the new answer, or null without one. */
  reload: () => Promise<Data | null>;
  /** Takes what the server answered to a change. */
  accept: (data: Data) => void;
}

/**
 * Asks for what no section has, such as settings that only this PC may see. It asks when the screen opens, after each
 * reconnect, and when `version` changes. The answer is gone with the screen, because it is no copy to keep.
 */
export function useAnswer<Data>(path: `/api/${string}`, schema: z.ZodType<Data>, version: number,
  /** `optional` keeps an answer that cannot be read from restarting the live data. */
  report?: "optional"): Answer<Data> {
  const isConnected = useIsConnected();
  const [held, setHeld] = useState<Pick<Answer<Data>, "data" | "problem">>({ data: null, problem: null });
  // An answer that arrives late does not replace a newer one.
  const asked = useRef(0);
  const reload = useCallback(async (): Promise<Data | null> => {
    asked.current += 1;
    const own = asked.current;
    try {
      const data = await ask("GET", path, schema, undefined, undefined, report);
      if (own === asked.current) setHeld({ data, problem: null });
      return data;
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      if (own === asked.current) setHeld(({ data }) => ({ data, problem: error }));
      return null;
    }
  }, [path, schema, report]);
  const accept = useCallback((data: Data) => {
    asked.current += 1;
    setHeld({ data, problem: null });
  }, []);
  useEffect(() => { if (isConnected) void reload(); }, [isConnected, reload, version]);
  return { ...held, reload, accept };
}
