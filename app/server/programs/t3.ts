import { lstatSync, realpathSync } from "node:fs";
import { dirname, join, normalize, parse } from "node:path";

import type { ProgramRun } from "./index.ts";

export type ThreadCommand = { list: string } | { show: string };

/** Refuse device paths, alternate streams, links and junctions at every level, before descending. */
export function localWindowsPath(path: string, file = false): string {
  if (!/^[a-z]:[\\/]/i.test(path) || /[:\p{Cc}]/u.test(path.slice(2)) ||
    path.split(/[\\/]/).some(part => /[. ]$/.test(part))) throw new Error("Unsafe local path.");
  const absolute = normalize(path);
  const root = parse(absolute).root;
  if (absolute === root) throw new Error("Expected a folder below a drive.");
  let current = root;
  for (const part of absolute.slice(root.length).split(/[\\/]/)) {
    current = join(current, part);
    const status = lstatSync(current);
    const valid = file && current === absolute ? status.isFile() && status.nlink === 1 : status.isDirectory();
    if (!valid || status.isSymbolicLink() || realpathSync.native(current).toLowerCase() !== current.toLowerCase()) {
      throw new Error("Unsafe local path.");
    }
  }
  return absolute;
}

/** Only Electron can open the member inside server.asar. Never look it up as an ordinary file. */
export function t3Launch(home: string, query: ThreadCommand, signal: AbortSignal, env = process.env): ProgramRun {
  const local = localWindowsPath(env["LOCALAPPDATA"] ?? "");
  const install = join(local, "Programs", "t3code");
  const executable = localWindowsPath(join(install, "T3 Code (Beta).exe"), true);
  const archive = localWindowsPath(join(install, "resources", "server.asar"), true);
  const entry = join(archive, "apps", "server", "dist", "bin.mjs");
  const system = localWindowsPath(env["SystemRoot"] ?? "C:\\Windows");
  if ("show" in query && !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(query.show)) throw new Error("Invalid thread.");
  const args = "list" in query ? ["list", "--project", localWindowsPath(query.list), "--json"]
    : ["show", "--messages", "0", "--json", query.show];
  return {
    command: [executable, entry, "thread", ...args], folder: dirname(executable), signal,
    env: { SystemRoot: system, ELECTRON_RUN_AS_NODE: "1", T3CODE_DESKTOP_CLI_LAUNCHER: "1", T3CODE_HOME: localWindowsPath(home) },
  };
}
