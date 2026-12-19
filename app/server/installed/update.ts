import fs from "node:fs";
import { join } from "node:path";

import { type PrivateFolder, removeFile } from "../private-folder/index.ts";
import { messagesOf, tryEach } from "../steps/index.ts";
import { type Build, buildOf, copyFolder, installCopy, keepCopies, nameOf, readBuild } from "./copies.ts";
import { changeState, hasFailed, STATE_FILE, type StartupState } from "./state.ts";
import { compareVersions } from "./versions.ts";

/** What the person asked for beyond the rules: another build although it is not newer, or one that kept crashing. */
export interface Force {
  readonly replace: boolean;
  readonly retry: boolean;
}

/**
 * Whether a plugin's build takes the place of the one that runs.
 * - `same`: it is the one that runs, and `newer`: it takes its place.
 * - `older` and `different`: it does so only when the person asks, so that several hosts settle on the highest.
 * - `failed`: it kept crashing before.
 */
export type Verdict = "same" | "newer" | "older" | "different" | "failed";

export function judge(plugin: Build, current: Build, state: StartupState, { replace, retry }: Force): Verdict {
  if (hasFailed(state, plugin.build) && !retry) return "failed";
  const order = compareVersions(plugin.version, current.version);
  if (order === 0 && plugin.build === current.build) return "same";
  if (order > 0 || replace) return "newer";
  return order < 0 ? "older" : "different";
}

/** The files that stay in one place beside the copies, because the login entry names them. */
const STABLE = ["launcher.mjs", "login.pyw"];

/**
 * Makes a plugin's build the one that starts, when the rules allow it. Its files are copied and checked before
 * the pointer changes, and the launcher comes from that checked copy. `programs` are the paths for the login entry, and only `enable` gives Python's.
 */
export async function installBuild(folder: PrivateFolder, source: string, force: Force, programs: { node: string; python?: string }): Promise<Verdict> {
  const plugin = readBuild(source);
  let verdict: Verdict = "newer";
  await changeState(folder, async (before) => {
    // A current copy that kept crashing starts no more, so it holds no other build back.
    const runs = before.current === null || hasFailed(before, buildOf(before.current).build) ? plugin : buildOf(before.current);
    verdict = judge(plugin, runs, before, force);
    if (verdict === "failed") return before;
    const state = { ...before, node: fs.existsSync(before.node) && programs.python === undefined ? before.node : programs.node, python: programs.python ?? before.python, wanted: true };
    const current = nameOf(plugin);
    if (verdict === "older" || verdict === "different") return state;
    await installCopy(folder, source);
    for (const file of STABLE) {
      const text = fs.readFileSync(join(copyFolder(folder, current), file), "utf8");
      if (folder.read(file) !== text) folder.write(file, text);
    }
    const previous = before.current === current ? before.previous : before.current;
    const kept = previous === null || hasFailed(before, buildOf(previous).build) ? null : previous;
    return { ...state, current, previous: kept, failed: before.failed.filter(({ build }) => build !== plugin.build), ended: null };
  }, ({ current, previous }) => keepCopies(folder, [current, previous]));
  return verdict;
}

/**
 * Deletes what `installBuild` made, when `isUnused` still says so once nobody else can change it. Only the names
 * of builds that kept crashing stay, when there are any.
 */
export async function removeInstalled(folder: PrivateFolder, isUnused: () => Promise<boolean> = () => Promise.resolve(true)): Promise<void> {
  await changeState(
    folder,
    async (state) => (await isUnused() ? { ...state, current: null, previous: null, wanted: false, node: "", python: "", lastCrash: null, ended: null } : state),
    async ({ failed }) => {
      const failures = await tryEach(
        () => keepCopies(folder, []),
        ...(failed.length === 0 ? [...STABLE, STATE_FILE] : STABLE).map((file) => () => { removeFile(folder.file(file)); }),
      );
      if (failures.length > 0) throw new Error(messagesOf(failures));
    },
  );
}
