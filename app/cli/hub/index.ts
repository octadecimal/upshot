import { failed, succeeded, type CommandResult } from "../command/index.ts";
import { planMap, planMapText } from "../../server/plan-tools/index.ts";

const usage = "Usage: upshot hub status [--json]";

export function runHubCommand(args: readonly string[], root = process.cwd()): CommandResult {
  const [command, ...rest] = args;
  if (command !== "status" || rest.some((word) => word !== "--json")) return failed(usage, 2);
  try {
    const map = planMap(root);
    if ("error" in map) return failed(map.error, 2);
    return succeeded(rest.length > 0 ? JSON.stringify(map, null, 2) : planMapText(map));
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error), 2);
  }
}
