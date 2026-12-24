import { readFileSync as readFile } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { checkPlanDocs, confirmedMerges, loadPlans, parsePlans, readDefaultPlanHistory, sliceFields } from "../../server/plan-tools/index.ts";
import { failed, succeeded, type CommandResult } from "../command/index.ts";

import { buildOrderSchema, buildRecordSchema, type BuildOrder } from "./order-schema.ts";
import { planBuild } from "./order.ts";
import { promptContextSchema, renderPrompt, staleOrder } from "./prompt.ts";

const usage = [
  "Usage: upshot build plan <plan | plan/id>... [--record FILE] [--merged <plan/id>@<commit>]... [--json]",
  "       upshot build prompt <plan/id>... --order FILE [--context FILE] [--json]",
].join("\n");

function readJson(root: string, path: string): unknown {
  return JSON.parse(readFile(resolve(root, path), "utf8"));
}

function tableCell(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll("|", "&#124;").replace(/\r?\n/g, " ");
}

function markdown(order: BuildOrder): string {
  const waveByRef = new Map(order.waves.flatMap((wave, index) => wave.map((ref) => [ref, index + 1] as const)));
  const rows = order.slices.map((slice) => [
    slice.id, slice.ref, slice.heading, slice.merge,
    slice.disposition === "scheduled" ? `Wave ${String(waveByRef.get(slice.ref))}` : slice.disposition,
    slice.reasons.join("; "),
  ]);
  return [
    "| Slice | Reference | Heading | Merge policy | Build order | Reason |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.map(tableCell).join(" | ")} |`),
    "",
    "Merge predecessors",
    ...order.mergeOrder.map(({ before, after, reason }) => `- ${before} before ${after} (${reason})`),
    ...(order.mergeOrder.length === 0 ? ["- None recorded."] : []),
    "",
    "Shared paths",
    ...order.overlaps.flatMap((pair) => pair.status === "shared"
      ? [`- ${pair.first} and ${pair.second} share ${pair.paths.map(([a, b]) => a === b ? a : `${a} ∩ ${b}`).join(", ")}`]
      : []),
    ...(order.overlaps.some((pair) => pair.status === "unknown")
      ? ["- Overlap is unknown for pairs with missing paths. Confirm their paths before assigning parallel work."]
      : []),
    ...(order.overlaps.every((pair) => pair.status === "none") ? ["- No shared paths reported."] : []),
  ].join("\n");
}

function orderCommand(args: readonly string[], root: string): CommandResult {
  const { values, positionals } = parseArgs({
    args: [...args], allowPositionals: true,
    options: { json: { type: "boolean" }, record: { type: "string" }, merged: { type: "string", multiple: true } },
  });
  if (positionals.length === 0) return failed(usage, 2);
  const loaded = loadPlans(root);
  if (loaded.error !== undefined) return failed(loaded.error, 2);
  const options = { fields: sliceFields(loaded.indexText).fields };
  const checked = checkPlanDocs(loaded.indexText, loaded.plans, options);
  if (checked.problems.length > 0) return failed("The plans do not pass the status check. Run upshot plans check first.");
  const record = buildRecordSchema.parse(values.record === undefined ? {} : readJson(root, values.record));
  const order = planBuild(
    parsePlans(loaded.plans, options), positionals, record, readDefaultPlanHistory(root), confirmedMerges(values.merged ?? []),
  );
  return succeeded(values.json ? JSON.stringify(order, null, 2) : markdown(order));
}

function promptCommand(args: readonly string[], root: string): CommandResult {
  const { values, positionals } = parseArgs({
    args: [...args], allowPositionals: true,
    options: { json: { type: "boolean" }, order: { type: "string" }, context: { type: "string" } },
  });
  if (positionals.length === 0 || values.order === undefined) return failed(usage, 2);
  const order = buildOrderSchema.parse(readJson(root, values.order));
  const context = promptContextSchema.parse(values.context === undefined ? {} : readJson(root, values.context));
  const loaded = loadPlans(root);
  if (loaded.error !== undefined) return failed(staleOrder, 2);
  const result = renderPrompt(order, positionals, context, loaded.indexText, loaded.plans, readDefaultPlanHistory(root));
  const stdout = values.json ? JSON.stringify(result, null, 2)
    : result.complete ? result.prompt : `INCOMPLETE\n\n${result.prompt}`;
  return { code: result.complete ? 0 : 1, stdout, stderr: "" };
}

const commands = new Map([["plan", orderCommand], ["prompt", promptCommand]]);

export function runBuildCommand(args: readonly string[], root = process.cwd()): CommandResult {
  const [command, ...rest] = args;
  const handler = command === undefined ? undefined : commands.get(command);
  if (handler === undefined) return failed(usage, 2);
  try {
    return handler(rest, root);
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error), 2);
  }
}
