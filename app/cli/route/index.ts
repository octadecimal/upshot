import { parseArgs } from "node:util";

import { z } from "zod";

import { effectiveRoutePreference, loadRoutingPreferences, PROFILE_KEYS, ROUTING_SCOPES, selectAssignment } from "../../server/routing/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";
import { routeInput } from "./input.ts";

const USAGE = "Use upshot route <planner|planner.deep|worker.narrow|worker.routine|worker.difficult|reviewer> [--project ABSOLUTE_PATH] [--input].";
const MAX_INPUT_BYTES = 1024 * 1024;

function parseOptions(args: readonly string[]) {
  return parseArgs({ args: [...args], allowPositionals: true, options: { project: { type: "string" }, input: { type: "boolean" } } });
}

async function readInput() {
  if (process.stdin.isTTY) throw new Error("Pipe the live routing evidence to --input as JSON.");
  let input = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) {
    input += String(chunk);
    if (Buffer.byteLength(input) > MAX_INPUT_BYTES) throw new Error("Routing input exceeds 1 MiB.");
  }
  return input;
}

export const routeCommand: Command = async (args, { home, input }) => {
  let words: ReturnType<typeof parseOptions>;
  try {
    words = parseOptions(args);
  } catch {
    return failed(USAGE, 2);
  }
  const [key] = words.positionals;
  if (words.positionals.length !== 1 || key === undefined || (key !== "reviewer" && !PROFILE_KEYS.includes(key))) return failed(USAGE, 2);
  let data: z.infer<typeof routeInput>;
  try {
    const raw: unknown = words.values.input ? JSON.parse(input ?? await readInput()) : {};
    data = routeInput.parse(raw);
  } catch (error) {
    return failed(error instanceof z.ZodError ? z.prettifyError(error) : error instanceof Error ? error.message : String(error), 2);
  }
  const { session, candidates, capacity = { now: Date.now(), maxAgeMs: 60_000, pools: [] } } = data;
  const [role, tier] = key.split(".");
  const task = { ...data.task, role, difficulty: tier ?? data.task.difficulty, authorized: true };
  const appliedRole = key === "planner" && task.difficulty === "deep" ? "planner.deep" : key;
  if (key === "reviewer" && candidates.length && !task.independentOf.length) {
    return failed("Live review routes require task.independentOf with the author’s model provider.", 2);
  }
  const loaded = loadRoutingPreferences({ home, projectRoot: words.values.project ?? process.cwd(), session, now: capacity.now });
  const preferences = ROUTING_SCOPES.flatMap(scope => {
    const stored = loaded.preferences[scope];
    if (!stored) return [];
    const preference = effectiveRoutePreference(stored, task, capacity.now);
    const { prefer, source } = preference;
    const rule = source === "rule" ? { role: preference.rule.role, reason: preference.rule.reason, expiresAt: preference.rule.expiresAt } : undefined;
    return source !== "preference" || stored.prefer !== undefined ? [{ scope, source, prefer, rule }] : [];
  });
  const result = candidates.length ? selectAssignment({ ...loaded, task, candidates, capacity, learningHome: home }) : null;
  const eligible = new Set(result?.eligibleRouteIds);
  const held = result?.alternatives.flatMap(({ routeId, decision }) => eligible.has(routeId) ? [] : [{ routeId, decision }]) ?? [];
  const evidence = result?.alternatives.map(({ routeId, modelRevision, decision, demand }) => ({ routeId, modelRevision,
    decision, windows: demand?.map(({ poolId, window, source, observedAt, resetAt, available, unit, fit }) =>
      ({ poolId, window, source, observedAt, resetAt, available, unit, fit })) ?? [],
  })) ?? [];
  return succeeded(JSON.stringify({
    role: appliedRole, availability: result ? "supplied" : "unknown", status: result?.status ?? "unknown",
    routeId: result?.routeId ?? null, decisive: result?.decisive ?? null, orderedRoutes: result?.eligibleRouteIds ?? [],
    held, evidence, preferences, notes: loaded.notes,
  }, null, 2));
};
