import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

import { openRegistry, publishObservation } from "../../server/library/index.ts";
import { repository } from "./git-fixture.ts";

export interface Store {
  /** Makes a repository in the home folder and registers it. */
  register: (name: string) => { id: string; root: string };
  /** Reports the state of one task, now. */
  publish: (projectId: string, state: string, more?: Readonly<Record<string, unknown>>) => void;
}

/** The 3.x files of a new home folder, written by the 3.x code. */
export function openStore(home: string): Store {
  mkdirSync(home, { recursive: true });
  const registry = openRegistry(home);
  const runId = randomUUID();
  return {
    register: (name) => {
      const root = repository(home, name.toLowerCase());
      return { id: registry.register(root, name).id, root };
    },
    publish: (projectId, state, more = {}) => {
      const observedAt = Date.now();
      const assignment = { id: "backfill", attemptId: "a1", state, title: "Backfill the shards", ...more };
      publishObservation(registry, { version: 1, projectId, runId, observedAt, assignments: [assignment] }, observedAt);
    },
  };
}
