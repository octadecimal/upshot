import { existsSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";

import { RECEIVER_DEMOS, receiverDemoOf, type ReceiverDemo } from "../../demo/index.ts";
import { createDemoHome, isDemoHome, removeDemoHome } from "../../server/demo-home/index.ts";
import { takeLock } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { type Command, type CommandContext, type CommandResult, failed, succeeded } from "../command/index.ts";
import { dashboardCommand } from "../dashboard/index.ts";

/** The file in the person's private folder that names the demo's home folder. */
const DEMO_HOME = "demo-home";
const STOP_DEADLINE = 10_000;
const LOOK_AGAIN = 100;

/**
 * `upshot dashboard --demo`, with `--no-open`, `status` and `stop`. It is the same server and the same page
 * over invented data, in a temporary home folder that goes away when the server stops. It runs beside the person's own.
 */
export const demoCommand: Command = (args, context) => {
  const selectors = args.filter(word => word.startsWith("--receiver="));
  const receiver = receiverDemoOf(selectors[0]?.slice("--receiver=".length) ?? "");
  if (selectors.length > 1 || (selectors.length === 1 && receiver === undefined)) {
    return Promise.resolve(failed(`Choose --receiver=CASE with --demo. Cases are ${RECEIVER_DEMOS.join(", ")}.`, 2));
  }
  const rest = args.filter(word => !word.startsWith("--receiver="));
  const marker = receiver === undefined ? DEMO_HOME : `${DEMO_HOME}-receiver-${receiver}`;
  switch (rest.join(" ")) {
    case "": case "--no-open": return open(rest, context, marker, receiver);
    case "status": return status(context, marker);
    case "stop": return stop(context, marker);
    default: return null;
  }
};

async function open(args: readonly string[], context: CommandContext, marker: string, receiver: ReceiverDemo | undefined): Promise<CommandResult> {
  const home = demoHome(context, marker) ?? createDemoHome(receiver);
  openPrivateFolder(context.home, { create: true }).write(marker, home);
  return inDemo(args, context, home);
}

async function status(context: CommandContext, marker: string): Promise<CommandResult> {
  const home = demoHome(context, marker);
  return home === null ? succeeded(NOT_RUNNING) : inDemo(["status"], context, home);
}

async function stop(context: CommandContext, marker: string): Promise<CommandResult> {
  const home = demoHome(context, marker);
  if (home === null) return succeeded(NOT_RUNNING);
  const release = takeLock(openPrivateFolder(home, { create: true }));
  if (release !== null) {
    // Its server was killed, so nobody deleted the folder.
    release();
    await removeDemoHome(home);
    return succeeded(NOT_RUNNING);
  }
  // The server deletes the folder that this command watches, so what the command says about it is not used.
  const answer = await inDemo(["stop"], context, home).catch(() => null);
  const end = performance.now() + STOP_DEADLINE;
  while (existsSync(home) && performance.now() < end) await pause(LOOK_AGAIN);
  if (!existsSync(home)) return succeeded("The demo's server stopped, and its data is deleted.");
  return answer?.code === 1 ? answer : failed(`The demo's server left its folder, which holds only invented data: ${home}`);
}

const NOT_RUNNING = "The demo's server is not running.";

async function inDemo(args: readonly string[], context: CommandContext, home: string): Promise<CommandResult> {
  const result = await dashboardCommand(args, { ...context, home });
  if (result === null) throw new Error("The demo has no such command.");
  return result;
}

/** The home folder of the demo that was started last, while it is there. */
function demoHome({ home }: CommandContext, marker: string): string | null {
  const saved = openPrivateFolder(home, { create: false })?.read(marker) ?? null;
  return saved !== null && isDemoHome(saved) ? saved : null;
}
