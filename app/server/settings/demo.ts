import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { SectionStore } from "../sections/index.ts";
import type { Place } from "./insights.ts";
import { LearningSettings, type Outcome } from "./learning.ts";
import { ReadingSettings } from "./readings.ts";

const HOUR = 3600_000;

/** Where the demo's projects would be. Only the first one has a folder, with the rules that its team tracks. */
export function demoPlaces(home: string, sections: SectionStore): Place[] {
  const overview = sections.get("overview");
  if (overview?.name !== "overview") return [];
  // 3.x reads no project whose path is a link or a short form, and Windows can name its temporary folder by a short form.
  const folder = join(realpathSync.native(home), "projects");
  return overview.data.projects.map(({ id, name }, number) => ({ id, name, path: join(folder, String(number + 1)) }));
}

/** Fills a demo's own home folder with invented rules, results and one reading, unless an earlier server of it did. */
export function seedDemo(home: string, store: string, places: readonly Place[], now: number): void {
  const own = join(home, ".upshot-routing", "preferences.json");
  if (existsSync(own)) return;
  write(own, {
    version: 1, strategy: "balanced", prefer: [{ modelProvider: "openai" }, { modelProvider: "google" }], limits: { allowMetered: false },
    override: { strategy: "conserve", expiresAt: new Date(now + 5 * HOUR).toISOString() },
  });
  const [first] = places;
  if (first !== undefined) write(join(first.path, ".upshot-routing.json"), { version: 1, strategy: "quality", allow: [{ host: "claude-code" }, { host: "codex" }] });
  new LearningSettings(home).fill(OUTCOMES.flatMap(outcomesOf));
  new ReadingSettings(store).save({
    allowance: { provider: "antigravity", scope: "default", group: "claude_gpt" }, windows: [{ window: "weekly", remaining: 64, resetAt: new Date(now + 60 * HOUR).toISOString() }],
  }, now);
}

function write(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: "wx" });
}

type Work = Pick<Outcome, "projectId" | "role" | "taskClass" | "difficulty" | "modelRevision"> & { accepted: number; others: number; broken?: number };

const worker = { projectId: "atlas", role: "worker", taskClass: "implementation", difficulty: "routine" };
const hard = { projectId: "lantern", role: "worker", taskClass: "implementation", difficulty: "difficult" };
const planner = { projectId: "lantern", role: "planner", taskClass: "planning", difficulty: "difficult" };
const OUTCOMES: readonly Work[] = [
  { ...worker, modelRevision: "openai:gpt-6-sol", accepted: 19, others: 1 },
  { ...worker, modelRevision: "google:gemini-4-flash", accepted: 7, others: 9, broken: 2 },
  { ...hard, modelRevision: "anthropic:claude-opus-5-5", accepted: 11, others: 3 },
  { ...hard, modelRevision: "openai:gpt-6-sol", accepted: 8, others: 4 },
  { ...planner, modelRevision: "anthropic:claude-opus-5-5", accepted: 4, others: 0 },
];

function outcomesOf({ accepted, others, broken = 0, ...work }: Work): Outcome[] {
  return Array.from({ length: accepted + others + broken }, (_, number) => ({
    ...work, taskId: `${work.taskClass}-${work.difficulty}-${work.modelRevision.replace(/[^a-z0-9]/g, "-")}-${String(number)}`,
    result: number < accepted ? "accepted" : number < accepted + others ? "rejected" : "infrastructure-failure", attempts: 1, rework: 0,
  }));
}
