import { parseArgs } from "node:util";

import { z } from "zod";

import { changeState, type Force, readBuild, readState } from "../../server/installed/index.ts";
import { receiverConfigured } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { openBrowser } from "../../server/programs/index.ts";
import { describeBuild } from "../../shared/build-info.ts";
import { randomTextSchema, TICKET_NAME } from "../../shared/sign-in.ts";
import { type Command, type CommandContext, type CommandResult, failed, succeeded } from "../command/index.ts";
import { bringUp, describeVerdict, findServer, type Found, hasStopped, noAnswerFrom, nothing, statusSchema, stopLegacy, unlessGone, unlessStopping } from "../server/index.ts";

const ticketSchema = z.object({ ticket: randomTextSchema });

/** `upshot dashboard`, `dashboard status`, `dashboard stop` and `dashboard sign-out`. */
export const dashboardCommand: Command = (args, context) => {
  switch (args.join(" ")) {
    case "status": return status(context);
    case "stop": return stopServer(context);
    case "sign-out": return signOut(context);
    default: return openWith(args, context);
  }
};

function openWith(args: readonly string[], context: CommandContext): Promise<CommandResult> | null {
  const flag = { type: "boolean", default: false } as const;
  const { values, positionals } = parseArgs({ args: [...args], options: { "no-open": flag, replace: flag, retry: flag }, allowPositionals: true, strict: false });
  const { "no-open": noOpen, replace, retry, ...others } = values;
  if (positionals.length > 0 || Object.keys(others).length > 0) return null;
  return open(context, { replace: replace === true, retry: retry === true }, noOpen === true ? () => Promise.resolve(false) : openBrowser);
}

async function open(context: CommandContext, force: Force, show: typeof openBrowser): Promise<CommandResult> {
  const folder = openPrivateFolder(context.home, { create: false });
  if (folder && receiverConfigured(folder)) return failed("This home is configured for the private receiver. Use dashboard receiver status.");
  const problem = await stopLegacy(context.home);
  if (problem !== null) return failed(problem);
  const ready = await bringUp(context, { force, use: (server) => unlessGone(() => server.tell("/api/command/ticket", ticketSchema)) });
  if ("problem" in ready) return failed(ready.problem);
  const { running, result: { ticket }, verdict } = ready;
  const own = openPrivateFolder(context.home, { create: true });
  const link = `${running.address}/#${TICKET_NAME}=${ticket}`;
  const opened = await show(link, own.emptyFolder());
  const lines = [
    `${describeBuild(running)} runs at ${running.address}/`,
    describeVerdict(verdict, readBuild(context.folder), own),
    opened ? "It is open in your browser." : `Open this link within 30 seconds. It works once:\n${link}`,
  ];
  return succeeded(lines.filter((line) => line !== null).join("\n"));
}

async function status({ home }: CommandContext): Promise<CommandResult> {
  const found = await findServer(home);
  if (found.state !== "running") return notRunning(found);
  const info = await found.server.get("/api/command/status", statusSchema);
  return succeeded(`${describeBuild(info)} runs at ${found.server.address}/ as process ${String(found.server.pid)}.`);
}

/** Stops the server, and the launcher with it, also when that one is waiting to start the next server. */
export async function stopServer({ home }: CommandContext): Promise<CommandResult> {
  const folder = openPrivateFolder(home, { create: false });
  if (folder !== null && readState(folder).current !== null) await changeState(folder, (state) => ({ ...state, wanted: false }));
  const found = await findServer(home);
  if (found.state !== "running" && found.state !== "stopping") return notRunning(found);
  if (found.state === "running") await unlessStopping(() => found.server.tell("/api/command/stop", nothing));
  const { pid } = found.state === "running" ? found.server : found;
  return await hasStopped(home)
    ? succeeded("The dashboard's server stopped. Every sign-in on this PC ended with it.")
    : failed(`The dashboard's server was asked to stop and has not yet. It is process ${String(pid)}.`);
}

async function signOut({ home }: CommandContext): Promise<CommandResult> {
  const found = await findServer(home);
  if (found.state !== "running") return notRunning(found);
  const { ended } = await found.server.tell("/api/command/sign-out", z.object({ ended: z.int() }));
  return succeeded(`Signed out of ${String(ended)} browser ${ended === 1 ? "session" : "sessions"}.`);
}

function notRunning(found: Exclude<Found, { state: "running" }>): CommandResult {
  switch (found.state) {
    case "stopped": return succeeded("The dashboard's server is not running.");
    case "stopping": return succeeded("The dashboard's server is stopping. Every sign-in on this PC ends with it.");
    case "stranger": return succeeded(`The dashboard's server is not running. Another program answers at ${found.address}/, so do not use that address.`);
    case "silent": return failed(noAnswerFrom(found));
  }
}
