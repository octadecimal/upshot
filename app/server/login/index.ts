import fs from "node:fs";

import type { Startup } from "../../shared/startup.ts";
import { buildOf, changeState, END_REASONS, type Force, hasCopy, installBuild, readState, removeInstalled, type Verdict } from "../installed/index.ts";
import type { PrivateFolder } from "../private-folder/index.ts";
import { tryEach } from "../steps/index.ts";
import { joined, type LoginEntry, noLoginEntry } from "./entry.ts";
import { windowsLoginEntry } from "./windows.ts";

export { type LoginEntry, LoginRefused } from "./entry.ts";

/** The login entry of this system, for a home folder. */
export function loginEntry(folder: PrivateFolder, home: string): LoginEntry {
  return process.platform === "win32" ? windowsLoginEntry(folder, home) : noLoginEntry;
}

/**
 * Installs a build and makes it start at login. Only `startup enable` and the switch on the Settings page
 * call this. Nothing is added when the build may not take the place of the one that is there.
 */
export async function turnOn(folder: PrivateFolder, entry: LoginEntry, built: string, force: Force): Promise<Verdict> {
  if (entry.unavailable !== null) throw new Error(describeUnavailable(entry.unavailable));
  const wasInstalled = readState(folder).current !== null;
  const program = await entry.findProgram();
  const install = () => installBuild(folder, built, force, { node: fs.realpathSync.native(process.execPath), python: program });
  const verdict = await install();
  if (verdict === "failed") return verdict;
  const [failure] = await tryEach(() => entry.add(program, folder.file("login.pyw")));
  if (failure !== undefined) throw joined([failure, ...(wasInstalled ? [] : await tryEach(() => removeInstalled(folder)))]);
  // A server that stopped meanwhile found no entry yet, and removed the copy. From now on it finds one.
  if ((await changeState(folder, (state) => state)).current === null) await install();
  return verdict;
}

export function describeUnavailable(reason: NonNullable<LoginEntry["unavailable"]>): string {
  return reason === "unsupported"
    ? "Starting at login is not supported yet on this system. You can still run the dashboard by hand: upshot dashboard next"
    : "Starting at login belongs to your Windows account, and this command runs with another home folder.";
}

/** What starts at login, and how it went. It only looks. */
export async function readStartup(folder: PrivateFolder | null, entry: LoginEntry, restarts: boolean): Promise<Startup> {
  const state = folder === null ? null : readState(folder);
  const { current, lastCrash, ended } = state ?? { current: null, lastCrash: null, ended: null };
  const found = entry.unavailable === null ? await entry.look() : "off";
  const problem = folder === null || state === null || found === "off" ? null : problemOf(folder, state);
  const time = (at: number) => new Date(at).toISOString();
  return {
    unavailable: entry.unavailable,
    login: found === "on" && problem !== null ? "broken" : found,
    problem,
    installed: current === null ? null : buildOf(current),
    restarts,
    lastCrash: lastCrash === null ? null : { at: time(lastCrash.at), build: lastCrash.build, reason: lastCrash.reason },
    failedBuilds: state?.failed.map(({ build }) => build) ?? [],
    ended: ended === null ? null : { at: time(ended.at), reason: END_REASONS.find((reason) => reason === ended.reason) ?? "unknown" },
  };
}

function problemOf(folder: PrivateFolder, state: ReturnType<typeof readState>): Startup["problem"] {
  const isGone = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false }) === undefined;
  if (state.current === null || !hasCopy(folder, state.current) || isGone(folder.file("login.pyw")) || isGone(folder.file("launcher.mjs"))) return "files-missing";
  if (isGone(state.python)) return "python-missing";
  return isGone(state.node) ? "node-missing" : null;
}

