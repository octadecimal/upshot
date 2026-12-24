import { run as runMeasureCommand } from "../server/measure/index.ts";
import { run as runPlanCommand } from "../server/plan-tools/index.ts";
import { runBuildCommand } from "./build/index.ts";
import { runHubCommand } from "./hub/index.ts";
import type { CommandContext, CommandResult } from "./command/index.ts";

export {
  checkPlanDocs, headingAnchor, indexProblems, loadPlans, namedRef, namedSlice, parsePlans, planProblems,
  readySlices, runQuery, sliceFields, statusSlices, USAGE, usage,
} from "../server/plan-tools/index.ts";

export { runBuildCommand, runHubCommand, runMeasureCommand, runPlanCommand };

/** Runs the dashboard command only after a caller requests it. */
export async function run(args: readonly string[], changes?: Partial<CommandContext>): Promise<CommandResult> {
  return (await import("./index.ts")).run(args, changes);
}

const entry = process.argv[1];
if (entry !== undefined && pathToFileURL(entry).href === import.meta.url) {
  const cliArgs = process.argv.slice(2);
  const { stdout, stderr, code } = cliArgs[0] === "build" ? runBuildCommand(cliArgs.slice(1))
    : cliArgs[0] === "hub" ? runHubCommand(cliArgs.slice(1))
    : cliArgs[0] === "route" || cliArgs[0] === "review-answer" ? await run(cliArgs)
    : cliArgs[0] === "measure" ? runMeasureCommand(cliArgs) : runPlanCommand(cliArgs);
  if (stdout !== "") console.log(stdout);
  if (stderr !== "") console.error(stderr);
  process.exitCode = code;
}
import { pathToFileURL } from "node:url";
