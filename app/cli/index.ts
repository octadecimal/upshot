import { homedir } from "node:os";

import { readBuildInfo } from "../server/build-info/index.ts";
import { describeBuild } from "../shared/build-info.ts";
import { type Command, type CommandContext, type CommandResult, failed, succeeded } from "./command/index.ts";
import { demoCommand } from "./demo/index.ts";
import { hubSentCommand } from "./hub-sent/index.ts";
import { hubCommand } from "./hub/index.ts";
import { sessionCommand } from "./session/index.ts";
import { devicesCommand } from "./devices/index.ts";
import { inboxCommand } from "./inbox/index.ts";
import { machinesCommand } from "./machines/index.ts";
import { dashboardCommand } from "./dashboard/index.ts";
import { privateReceiver } from "./receiver/index.ts";
import { quotaCommand } from "./quota/index.ts";
import { removeCommand } from "./remove/index.ts";
import { reviewAnswerCommand } from "./review-answer/index.ts";
import { routeCommand } from "./route/index.ts";
import { t3SyncCommand } from "./t3-sync/index.ts";
import { startupCommand } from "./startup/index.ts";
import { worktreesCommand } from "./worktrees/index.ts";

export * from "../server/routing/index.ts";

const version: Command = (args, { folder }) => (args.length === 0 ? Promise.resolve(succeeded(describeBuild(readBuildInfo(folder)))) : null);

/** The bare command opens the browser. A server command prints a sign-in link unless asked to open it. */
async function dashboard(args: readonly string[], context: CommandContext): Promise<CommandResult> {
  const serve = args[0] === "serve";
  const words = serve ? args.slice(1) : args;
  if (words[0] === "next") return failed("The preview ended. Use upshot dashboard.", 2);
  for (const word of words) {
    const flag = word.split("=")[0] ?? "";
    if (["--project", "--observations", "--codex-capacity"].includes(flag)) {
      return failed(`${flag} is for JSON only. Use upshot dashboard snapshot ${flag} VALUE.`, 2);
    }
    if (["--stage", "--allow-downgrade", "--idle-timeout-minutes"].includes(flag)) {
      return failed(`${flag} was removed. Use upshot dashboard serve${flag === "--allow-downgrade" ? " --replace" : ""}.`, 2);
    }
  }
  const synthetic = words.includes("--synthetic");
  const demo = synthetic || words.includes("--demo");
  const open = words.includes("--open");
  const rest = words.filter((word) => !["--synthetic", "--demo", "--open"].includes(word));
  if (open && rest.includes("--no-open")) return failed("Choose --open or --no-open.", 2);
  if ((serve || open) && rest.some((word) => !word.startsWith("--"))) return failed("Use upshot dashboard serve [--demo] [--open].", 2);
  if (serve && !open && !rest.includes("--no-open")) rest.push("--no-open");
  const result = await (demo ? demoCommand : dashboardCommand)(rest, context);
  if (result === null) return failed(`${describeBuild(readBuildInfo(context.folder))} does not have \`upshot dashboard ${args.join(" ")}\`.`, 2);
  return synthetic ? { ...result, stderr: "Use --demo in place of --synthetic." + (result.stderr ? "\n" + result.stderr : "") } : result;
}

/** Every command by its words, with the longest first. Each later slice fills the module of its own area. */
const COMMANDS: readonly (readonly [words: string, command: Command])[] = [
  ["dashboard --version", version],
  ["dashboard t3-sync", t3SyncCommand],
  ["dashboard hub-sent", hubSentCommand],
  ["dashboard quota", quotaCommand],
  ["dashboard startup", startupCommand],
  ["dashboard receiver", privateReceiver],
  ["dashboard phone", devicesCommand],
  ["dashboard machines", machinesCommand],
  ["dashboard session", sessionCommand],
  ["dashboard remove", removeCommand],
  ["dashboard", dashboard],
  ["hub", hubCommand],
  ["inbox", inboxCommand],
  ["quota", quotaCommand],
  ["review-answer", reviewAnswerCommand],
  ["route", routeCommand],
  ["worktrees", worktreesCommand],
];

/** Runs a command that `tools/upshot.mjs` hands over, given every argument after `upshot`. */
export async function run(args: readonly string[], changes: Partial<CommandContext> = {}): Promise<CommandResult> {
  const context = { folder: import.meta.dirname, home: homedir(), ...changes };
  for (const [words, command] of COMMANDS) {
    const name = words.split(" ");
    if (!name.every((word, index) => args[index] === word)) continue;
    try {
      const result = await command(args.slice(name.length), context);
      if (result !== null) return result;
    } catch (error) {
      return failed(error instanceof Error ? error.message : String(error));
    }
    break;
  }
  return failed(`${describeBuild(readBuildInfo(context.folder))} does not have \`upshot ${args.join(" ")}\`.`, 2);
}

export {
  CAPACITY_PRUNE_AGE_MS, CODEX_HOOK_EVENTS, DEFAULT_UI_PREFS, MAX_WORKTREES, buildDashboardInsights, buildDashboardSnapshot,
  buildSliceSnapshot, canonicalPath, clearCapacity, clearPlanHistoryCache, deregisterCodexHooks, describePoolIdentity,
  getPlanHistoryCacheStats, inspectCodexHooks, inspectProjectWorktrees, isUpshotCodexHookEntry, linkedWorktreeKey, listCapacity, loadProjectPlans,
  mergeAttempt, mergeCapacityEvidence, normalizePoolId, openRegistry, parseAuthorizedOnUtc, parseGitLogRawZ,
  parseWorktreePorcelainZ, prSetKey, privateDirectory, publishObservation, publishT3Sessions, readHooksConfig,
  readLocalJson, readObservations, readPersistedCapacity, readPlanHistory, readUiPrefs, reconcileT3Observations,
  registerCodexHooks, renderSliceBrowser, resolveDisabledFilterConfigArgs, resolveHooksStatus, runDashboard,
  runSliceBrowser, sanitizeAttempt, sanitizeMilestone, saveCapacity, setActivityHooks, setClaudeActivityHook,
  sliceViewCode, summarizeLearningOutcomes, validateUiPrefs, writePrivate, writeUiPrefs,
} from "../server/library/index.ts";
