import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { LightMyRequestResponse } from "fastify";
import type { z } from "zod";

import { openLearningStore } from "../../../tools/routing/learning.mjs";
import type { StartOptions } from "../../server/index.ts";
import { problemSchema } from "../../shared/sign-in.ts";
import { newHome, start } from "./fixtures.ts";
import { type Ask, signInTo } from "./sign-in-fixture.ts";

export interface SettingsHome {
  home: string;
  ask: Ask;
  /** Asks, and checks that the answer has the form that the page expects. */
  get: <Shape extends z.ZodType>(url: string, shape: Shape) => Promise<z.infer<Shape>>;
  /** Changes, and gives the fresh state. */
  change: <Shape extends z.ZodType>(method: "POST" | "PUT", url: string, payload: object, shape: Shape) => Promise<z.infer<Shape>>;
  file: (...path: string[]) => TextFile;
}

export interface TextFile {
  path: string;
  exists: () => boolean;
  read: () => string;
  write: (value: unknown) => void;
}

/** A server over a new home folder, and a signed-in page that asks it. `prepare` fills the home folder first. */
export async function openSettingsHome(options: StartOptions & { prepare?: (home: string) => void } = {}): Promise<SettingsHome> {
  const { home = newHome(), prepare, ...rest } = options;
  prepare?.(home);
  const ask = await signInTo(await start({ ...rest, home }), home);
  const good = (response: LightMyRequestResponse): unknown => {
    if (response.statusCode !== 200) throw new Error(`${String(response.statusCode)} ${response.body}`);
    return response.json();
  };
  return {
    home, ask,
    get: async (url, shape) => shape.parse(good(await ask("GET", url))),
    change: async (method, url, payload, shape) => shape.parse(good(await ask(method, url, payload))),
    file: (...path) => textFile(home, ...path),
  };
}

export function textFile(...parts: string[]): TextFile {
  const path = join(...parts);
  return {
    path,
    exists: () => existsSync(path),
    read: () => readFileSync(path, "utf8"),
    write: (value) => {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(path, typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    },
  };
}

/** The status and the reason of a refusal, as a page gets them. */
export function refused(response: LightMyRequestResponse): [status: number, code: string, message: string] {
  const { error } = problemSchema.parse(response.json());
  return [response.statusCode, error.code, error.message];
}

/** Records finished tasks of some models, of which the first ones were accepted at the first try. */
export function recordTasks(home: string, project: string, models: Readonly<Record<string, readonly [accepted: number, all: number]>>): void {
  const store = openLearningStore(home);
  store.setEnabled(true);
  for (const [modelRevision, [accepted, all]] of Object.entries(models)) {
    for (let task = 0; task < all; task += 1) {
      store.record({
        projectId: project, taskId: `${modelRevision.replace(/[^a-z0-9]/g, "-")}-${String(task)}`, role: "worker", taskClass: "implementation",
        difficulty: "routine", modelRevision, result: task < accepted ? "accepted" : "rejected", attempts: 1, rework: 0,
      });
    }
  }
}
