import { parseArgs } from "node:util";

import { type Force, judge, readBuild, readState, removeInstalled } from "../../server/installed/index.ts";
import { describeUnavailable, loginEntry, readStartup, turnOn } from "../../server/login/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { messagesOf, tryEach } from "../../server/steps/index.ts";
import { describeBuild } from "../../shared/build-info.ts";
import type { Startup } from "../../shared/startup.ts";
import { type Command, type CommandContext, type CommandResult, failed, succeeded } from "../command/index.ts";
import { stopServer } from "../dashboard/index.ts";
import { bringUp, describeVerdict, findServer, statusSchema, stopLegacy, unlessGone } from "../server/index.ts";

/** `upshot dashboard startup enable`, `startup disable` and `startup status`. */
export const startupCommand: Command = (args, context) => {
  const flag = { type: "boolean", default: false } as const;
  const { values, positionals } = parseArgs({ args: [...args], options: { replace: flag, retry: flag }, allowPositionals: true, strict: false });
  const { replace, retry, ...others } = values;
  const hasFlags = replace === true || retry === true;
  if (Object.keys(others).length > 0) return null;
  switch (positionals.join(" ")) {
    case "enable": return enable(context, { replace: replace === true, retry: retry === true });
    case "disable": return hasFlags ? null : disable(context);
    case "status": return hasFlags ? null : status(context);
    default: return null;
  }
};

async function enable(context: CommandContext, force: Force): Promise<CommandResult> {
  const problem = await stopLegacy(context.home);
  if (problem !== null) return failed(problem);
  const own = openPrivateFolder(context.home, { create: true });
  const entry = context.login ?? loginEntry(own, context.home);
  if (entry.unavailable !== null) return failed(describeUnavailable(entry.unavailable));

  const plugin = readBuild(context.folder);
  const running = await runningBuild(context.home);
  const state = readState(own);
  const before = running === null || state.current !== null ? "same" : judge(plugin, running, state, force);
  if (before === "older" || before === "different") {
    return failed(`${describeBuild(running ?? { ...plugin, ready: true })} runs now, and this plugin has ${plugin.version} (build ${plugin.build}). Nothing was changed. To start this one at login instead: upshot dashboard startup enable --replace`);
  }
  const verdict = await turnOn(own, entry, context.folder, force);
  if (verdict === "failed") return failed(`${describeVerdict(verdict, plugin, own) ?? ""}\nNothing was changed.`);

  const ready = await bringUp(context, { force, launched: true, use: () => Promise.resolve(true) });
  if ("problem" in ready) return failed(`Starting at login is on, but the server does not run.\n${ready.problem}`);
  return succeeded([
    `Starting at login is on. ${describeBuild(ready.running)} runs at ${ready.running.address}/`,
    describeVerdict(ready.verdict, plugin, own),
    "It starts again after a crash. Open it from the Start menu, or with: upshot dashboard",
  ].filter((line) => line !== null).join("\n"));
}

async function runningBuild(home: string) {
  const found = await findServer(home);
  return found.state === "running" ? unlessGone(() => found.server.get("/api/command/status", statusSchema)) : null;
}

async function disable(context: CommandContext): Promise<CommandResult> {
  const own = openPrivateFolder(context.home, { create: true });
  const entry = context.login ?? loginEntry(own, context.home);
  if (entry.unavailable !== null) return failed(describeUnavailable(entry.unavailable));
  let server = "";
  const failures = await tryEach(
    () => entry.remove(),
    async () => {
      const { code, stdout, stderr } = await stopServer(context);
      if (code !== 0) throw new Error(stderr);
      server = stdout;
    },
    () => removeInstalled(own),
  );
  if (failures.length > 0) return failed(`Not every part of starting at login could be turned off.\n${messagesOf(failures)}\n${server}`.trimEnd());
  return succeeded(`The dashboard does not start at login any more, and its installed copy is gone.\n${server}`);
}

async function status(context: CommandContext): Promise<CommandResult> {
  const own = openPrivateFolder(context.home, { create: false });
  const entry = context.login ?? loginEntry(own ?? openPrivateFolder(context.home, { create: true }), context.home);
  if (entry.unavailable !== null) return succeeded(describeUnavailable(entry.unavailable));
  const running = await runningBuild(context.home);
  return succeeded(describeStartup(await readStartup(own, entry, running?.launched ?? false), running !== null));
}

export function describeStartup({ login, problem, installed, restarts, lastCrash, failedBuilds, ended }: Startup, runs: boolean): string {
  const lines = [LOGIN[login]];
  if (problem !== null) lines.push(`${PROBLEMS[problem]} To repair it: upshot dashboard startup enable`);
  if (installed !== null) lines.push(`Installed: version ${installed.version} (build ${installed.build}).`);
  if (!runs) lines.push("The server is not running.");
  else lines.push(restarts ? "The server runs, and starts again after a crash." : "The server runs. It was started by hand, so it does not start again after a crash.");
  if (ended !== null) lines.push(`It stopped trying at ${ended.at}: ${ENDS[ended.reason]}`);
  if (lastCrash !== null) lines.push(`Last crash: ${lastCrash.at}, build ${lastCrash.build}, ${lastCrash.reason}.`);
  if (failedBuilds.length > 0) lines.push(`Kept crashing, and not started again: build ${failedBuilds.join(", build ")}.`);
  return lines.join("\n");
}

const LOGIN: Readonly<Record<Startup["login"], string>> = {
  on: "Starting at login is on.",
  off: "Starting at login is off.",
  blocked: "Starting at login is turned off in Windows, under Settings > Apps > Startup. Turn it on there, or with: upshot dashboard startup enable",
  broken: "Starting at login is on, and it cannot work.",
};
const PROBLEMS: Readonly<Record<NonNullable<Startup["problem"]>, string>> = {
  "python-missing": "The Python that starts it is gone.",
  "node-missing": "The Node.js that runs it is gone.",
  "files-missing": "Its installed files are gone.",
};
const ENDS: Readonly<Record<NonNullable<Startup["ended"]>["reason"], string>> = {
  crashed: "every installed build kept crashing.",
  damaged: "the installed copy is damaged.",
  "other-server": "another server of yours kept running.",
  "data-newer": "its data was written by a newer version of Upshot.",
  "data-unreadable": "its data file cannot be read.",
  "data-unsafe": "its data file is not a private file of its own.",
  unknown: "a newer version of Upshot knows the reason.",
};
