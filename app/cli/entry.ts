import { run as runMeasureCommand } from "../server/measure/index.ts";
import { run as runPlanCommand } from "../server/plan-tools/index.ts";
import { runBuildCommand } from "./build/index.ts";
import type { CommandContext, CommandResult } from "./command/index.ts";

export {
  checkPlanDocs, headingAnchor, indexProblems, loadPlans, namedRef, namedSlice, parsePlans, planProblems,
  readySlices, runQuery, sliceFields, statusSlices, USAGE, usage,
} from "../server/plan-tools/index.ts";

export { runBuildCommand, runMeasureCommand, runPlanCommand };

/**
 * The commands that left this small file for `./index.ts`, by their words. `tools/upshot.mjs` reads this list, so
 * that a committed build without it, or without a command in it, still answers the old way.
 */
export const movedCommands: readonly string[] = ["hub", "dashboard session", "dashboard remove"];

/** Runs the dashboard command only after a caller requests it. */
export async function run(args: readonly string[], changes?: Partial<CommandContext>): Promise<CommandResult> {
  return (await import("./index.ts")).run(args, changes);
}

const entry = process.argv[1];
if (entry !== undefined && pathToFileURL(entry).href === import.meta.url) {
  const cliArgs = process.argv.slice(2);
  const { stdout, stderr, code } = cliArgs[0] === "build" ? runBuildCommand(cliArgs.slice(1))
    : cliArgs[0] === "route" || cliArgs[0] === "review-answer" || movedCommands.some((words) => words.split(" ").every((word, index) => cliArgs[index] === word))
      ? await run(cliArgs)
    : cliArgs[0] === "measure" ? runMeasureCommand(cliArgs) : runPlanCommand(cliArgs);
  if (stdout !== "") console.log(stdout);
  if (stderr !== "") console.error(stderr);
  process.exitCode = code;
}
import { pathToFileURL } from "node:url";
