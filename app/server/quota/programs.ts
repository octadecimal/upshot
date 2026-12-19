import { statSync } from "node:fs";

import { findProgram, type ProgramResult, type ProgramRun, runProgram } from "../programs/index.ts";
import type { NoReading } from "./reading.ts";

export interface ReaderContext {
  home: string;
  /** An empty folder to run in, so that no project's settings apply. */
  folder: string;
  scope: string;
  env: NodeJS.ProcessEnv;
  now: () => number;
  /** Ends the run. The caller keeps the deadline. */
  signal: AbortSignal;
}

/**
 * Everything that a provider's program may know of this environment. The rest stays out, above all an API key,
 * with which a program would no longer speak for the subscription.
 */
const PASSED_ON = [
  "PATH", "SystemRoot", "SystemDrive", "windir", "ComSpec", "PATHEXT", "TEMP", "TMP", "TMPDIR", "APPDATA", "LOCALAPPDATA",
  "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "USERNAME", "USER", "LOGNAME", "LANG", "LC_ALL", "TZ",
  "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "all_proxy", "no_proxy",
  "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "CODEX_HOME", "CLAUDE_CONFIG_DIR",
];
/** Upshot's own hooks record nothing about a run that the dashboard started. */
const HOOKS_OFF = { UPSHOT_CLAUDE_ACTIVITY_HOOK: "0", UPSHOT_CODEX_ACTIVITY_HOOK: "0", UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: "0" };
const isWindows = process.platform === "win32";

function environment({ env, home }: ReaderContext): Record<string, string> {
  const keyOf = (name: string) => isWindows ? name.toUpperCase() : name;
  const given = new Map(Object.entries(env).map(([name, value]) => [keyOf(name), value]));
  const names = new Map(PASSED_ON.toReversed().map((name) => [keyOf(name), name]));
  const passed = [...names].flatMap(([key, name]) => {
    const value = given.get(key);
    return value === undefined ? [] : [[name, value] as const];
  });
  return { ...Object.fromEntries(passed), ...HOOKS_OFF, [isWindows ? "USERPROFILE" : "HOME"]: home };
}

interface Question {
  /** The program's name on the search path. */
  program: string;
  args: readonly string[];
  /** The oldest version that has what the reader needs. */
  oldest?: string;
  conversation?: ProgramRun["conversation"];
}

/** Runs a provider's program once, and gives what it printed or why it was not run to its end. */
export async function askProgram(context: ReaderContext, { program, args, oldest, conversation }: Question): Promise<(ProgramResult & { problem?: never }) | NoReading> {
  const env = environment(context);
  const found = findProgram(program, env["PATH"]);
  if ("problem" in found) return found;
  const { command, file } = found;
  const run = (more: readonly string[]) => runProgram({ command: [...command, ...more], env, folder: context.folder, signal: context.signal });
  if (oldest !== undefined) {
    const version = await versionOf(file, () => run(["--version"]));
    if (context.signal.aborted) return { problem: "too-slow" };
    if (version === null) return { problem: "unknown-version" };
    if (isOlder(version, oldest)) return { problem: "old-version", needs: oldest, stop: true };
  }
  const result = conversation === undefined
    ? await run(args)
    : await runProgram({ command: [...command, ...args], env, folder: context.folder, signal: context.signal, conversation });
  return result.ended === "not-started" ? { problem: "failed" } : result;
}

/** The version of each program file that was asked for it. A changed file is asked again. */
const versions = new Map<string, string>();

async function versionOf(file: string, ask: () => Promise<ProgramResult>): Promise<string | null> {
  const { ino, size, mtimeMs } = statSync(file);
  const key = [file, ino, size, mtimeMs].join("|");
  const known = versions.get(key);
  if (known !== undefined) return known;
  const { ended, code, output } = await ask();
  const [version] = ended === "exited" && code === 0 ? /\d+\.\d+\.\d+/.exec(output) ?? [] : [];
  if (version !== undefined) versions.set(key, version);
  return version ?? null;
}

function isOlder(version: string, oldest: string): boolean {
  return version.localeCompare(oldest, "en", { numeric: true }) < 0;
}

/** Text as JSON, or undefined when it is something else. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
