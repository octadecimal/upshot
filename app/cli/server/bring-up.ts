import { join } from "node:path";

import type { z } from "zod";

import { type Build, buildOf, changeState, hasFailed, installBuild, judge, nameOf, readBuild, readState, type StartupState, type Force, type Verdict } from "../../server/installed/index.ts";
import { EXIT_CODES } from "../../server/instance/index.ts";
import { takeLock } from "../../server/lock/index.ts";
import { openPrivateFolder, type PrivateFolder } from "../../server/private-folder/index.ts";
import { type StartedServer, startServerProcess } from "../../server/programs/index.ts";
import type { CommandContext } from "../command/index.ts";
import { findServer, noAnswerFrom, nothing, type Server, statusSchema, unlessGone, waitFor } from "./connection.ts";

import { stopLegacy } from "./legacy.ts";

const START_DEADLINE = 15_000;
/** A new build may crash five times before the launcher goes back to the one before it, which takes about 20 seconds. */
const LAUNCHER_DEADLINE = 40_000;
/** A server that stops keeps the lock for a moment after its port closed, so a refused start is tried again. */
const START_AGAIN = 1000;

export const NO_FORCE: Force = { replace: false, retry: false };

export interface Ready<Result> {
  result: Result;
  running: z.infer<typeof statusSchema> & { address: string };
  /** What the rules say about this plugin's build, next to the one that runs. */
  verdict: Verdict;
}

interface Wishes<Result> {
  force: Force;
  /** Whether a server that was started by hand must make room for one that starts again after a crash. */
  launched?: boolean;
  /** Uses the server once it is the right one. Null means that it is gone, and the command looks again. */
  use: (server: Server) => Promise<Result | null>;
}

interface Started {
  at: number;
  byLauncher: boolean;
  process: StartedServer;
}

/**
 * Makes sure that this person's server runs, with the build that the rules choose, and uses it. Only opening
 * the dashboard and `startup enable` call this, so nothing else offers a plugin's build to a running server.
 *
 * With an installed copy the launcher starts the server, and the pointer says which build that is. Without one
 * the command starts this plugin's build itself. Another command may do the same at the same moment. So each
 * round decides again from what is there then, and whichever server gets the lock serves every command.
 *
 * A launcher that is at work starts each next server itself, so the command only waits for it. When it gives
 * up meanwhile, the command says why and starts no other.
 */
export async function bringUp<Result>(context: CommandContext, { force, launched = false, use }: Wishes<Result>): Promise<Ready<Result> | { problem: string }> {
  const { home, folder } = context;
  const problem = await stopLegacy(home);
  if (problem !== null) return { problem };
  const own = openPrivateFolder(home, { create: true });
  const plugin = readBuild(folder);
  const begin = Date.now();
  const before = readState(own);
  if (before.current !== null) await installBuild(own, folder, force, { node: process.execPath });

  let { replace } = force;
  let started: Started | null = null;
  const hasGivenUp = ({ ended }: StartupState) => ended !== null && ended.at >= begin;
  // A build that failed again just now was tried, and the person must learn that it failed.
  const verdictOn = (info: Build, state: StartupState) =>
    judge(plugin, info, state, { replace: false, retry: force.retry && !state.failed.some(({ build, at }) => build === plugin.build && at >= begin) });
  const start = (byLauncher: boolean): Started => ({
    at: performance.now(), byLauncher,
    process: startServerProcess(byLauncher ? own.file("launcher.mjs") : join(folder, "serve.mjs"), { folder: own.emptyFolder(), home }),
  });

  const result = await waitFor<Ready<Result> | { problem: string }>(before.current === null ? START_DEADLINE : LAUNCHER_DEADLINE, async () => {
    const found = await findServer(home);
    const state = readState(own);
    if (found.state === "running") {
      const info = await unlessGone(() => found.server.get("/api/command/status", statusSchema));
      if (info === null) return null;
      const isRight = state.current === null
        ? judge(plugin, info, state, { replace, retry: force.retry }) !== "newer"
        : nameOf(info) === state.current && (info.launched || !launched);
      if (isRight) return useServer(home, { ...info, address: found.server.address }, verdictOn(info, state), use);
      // Only once, or two commands that both insist would take turns for ever.
      replace = false;
      started = null;
      await handOver(home);
      return null;
    }

    const byLauncher = state.current !== null;
    if (started !== null && started.byLauncher !== byLauncher) started = null;
    if (byLauncher && hasGivenUp(state)) return { problem: describeEnd(state, own) };
    if (started !== null) {
      const code = started.process.exitCode();
      if (code === undefined || performance.now() - started.at < START_AGAIN) return null;
      // Another server has the lock, or had it and made room. A launcher ends with 0 when another one is at work.
      const isRefused = code === EXIT_CODES.alreadyRunning || code === EXIT_CODES.handedOver || code === EXIT_CODES.stopped;
      if (!isRefused) return { problem: notStarted(code, own) };
    }
    if (byLauncher) {
      // A launcher says that it gave up before it lets go of its lock, so the state is read after the lock.
      if (launcherWorks(own) || hasGivenUp(readState(own))) return null;
    } else if (hasFailed(state, plugin.build)) {
      if (!force.retry) return { problem: describeFailed(plugin, state) };
      await changeState(own, (latest) => ({ ...latest, failed: latest.failed.filter(({ build }) => build !== plugin.build) }));
    }
    started = start(byLauncher);
    return null;
  });
  if (result !== null) return result;
  const found = await findServer(home);
  return { problem: found.state === "silent" ? noAnswerFrom(found) : notStarted(null, own) };
}

function launcherWorks(own: PrivateFolder): boolean {
  const release = takeLock(own, "launcher.lock");
  release?.();
  return release === null;
}

async function useServer<Result>(home: string, running: Ready<Result>["running"], verdict: Verdict, use: Wishes<Result>["use"]): Promise<Ready<Result> | null> {
  // The connection that gave the status closed after it.
  const found = await findServer(home);
  if (found.state !== "running") return null;
  const result = await use(found.server);
  return result === null ? null : { result, running, verdict };
}

async function handOver(home: string): Promise<void> {
  const found = await findServer(home);
  if (found.state === "running") await unlessGone(() => found.server.tell("/api/command/hand-over", nothing));
}

/** What to tell a person whose plugin has a build that does not run, or null when it does. */
export function describeVerdict(verdict: Verdict, plugin: Build, own: PrivateFolder): string | null {
  switch (verdict) {
    case "same":
    case "newer": return null;
    case "older": return `This plugin has the older version ${plugin.version}. To run that one instead: upshot dashboard --replace`;
    case "different": return `This plugin has another build of that version, ${plugin.build}. To run that one instead: upshot dashboard --replace`;
    case "failed": return describeFailed(plugin, readState(own));
  }
}

function describeFailed({ version, build }: Build, { failed }: StartupState): string {
  const reason = failed.find((failure) => failure.build === build)?.reason ?? "unknown";
  return `Version ${version} (build ${build}) kept crashing (${reason}), so it does not start again by itself. To try it once more: upshot dashboard --retry`;
}

function describeEnd(state: StartupState, own: PrivateFolder): string {
  const current = state.current === null ? null : buildOf(state.current);
  switch (state.ended?.reason) {
    case "crashed": return current === null ? notStarted(null, own) : describeFailed(current, state);
    case "damaged": return "The installed copy of the dashboard is damaged. To install it again: upshot dashboard startup enable";
    case "data-newer": return notStarted(EXIT_CODES.newer, own);
    case "data-unreadable": return notStarted(EXIT_CODES.unreadable, own);
    case "data-unsafe": return notStarted(EXIT_CODES.unsafe, own);
    case undefined:
    default: return notStarted(null, own);
  }
}

/** Why a server's process ended, by its exit code. */
function notStarted(code: number | null, own: PrivateFolder): string {
  const file = own.file("dashboard.sqlite");
  switch (code) {
    case EXIT_CODES.newer:
      return "The dashboard's data was written by a newer version of Upshot, so this version left it as it is. Update Upshot, then try again.";
    case EXIT_CODES.unreadable:
      return `The dashboard's data file cannot be read: ${file}\nTry again. If that does not help, move it and the files beside it with the same name somewhere else. The dashboard then starts with an empty one.`;
    case EXIT_CODES.unsafe:
      return `The dashboard's data file is not a private file of its own: ${file}\nMove it and the files beside it with the same name somewhere else, then try again.`;
    case null:
    default:
      return `The dashboard's server did not start. Its log is ${own.file("server.log")}`;
  }
}
