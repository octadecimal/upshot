import { lstatSync, realpathSync } from "node:fs";
import { dirname, join, normalize, parse } from "node:path";

import type { ProgramRun } from "./index.ts";

/** A thread comes without its messages, or with its last six. */
export type ThreadCommand = { list: string } | { show: string; messages?: 6 };

/**
 * Starts a thread in a new worktree from `worktree`. Without one, T3's own setting decides between the project's folder and a new
 * worktree, and the command has no option for that. T3 takes no request ID, so a start is never repeated.
 */
export interface StartCommand {
  start: string;
  title: string;
  /** The first message, which T3 reads from its input. */
  text: string;
  worktree?: string | undefined;
}

/**
 * Queues a message for a thread's next turn, or answers the one question that waits there. T3 decides which of the two when it
 * gets the message, and takes no request ID, so a send is never repeated.
 */
export interface SendCommand {
  send: string;
  /** The message, which T3 reads from its input. */
  text: string;
}
export type T3Command = ThreadCommand | StartCommand | SendCommand;

/** T3's program was certainly not run. Any other failure of a command says nothing about what it did. */
export class NotLaunched extends Error {}

/** T3 Code cannot be asked at all: this PC has no supported installation of it, or it does not run. */
export class T3Unavailable extends NotLaunched {
  readonly reason: "unsupported" | "closed";

  constructor(reason: T3Unavailable["reason"]) {
    super(reason === "closed" ? "T3 Code is not running." : "Unsupported installation.");
    this.reason = reason;
  }
}

/** T3 embeds escaped command IDs in thread IDs and escapes them again in run IDs.
 * Keep the original bytes for both the CLI argument and the session and attempt hashes. */
export function isT3Id(value: string): boolean {
  return value.length <= 1024 && /^[a-zA-Z0-9](?:[a-zA-Z0-9_.:-]|%[a-fA-F0-9]{2})*$/.test(value);
}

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

/** The desktop installation on this PC. Only Electron can open `entry` inside server.asar. Never look it up as an ordinary file. */
export interface T3Installation {
  readonly executable: string;
  readonly entry: string;
}

export function t3Installation(env: NodeJS.ProcessEnv): T3Installation {
  try {
    const install = join(localWindowsPath(env["LOCALAPPDATA"] ?? ""), "Programs", "t3code");
    const archive = localWindowsPath(join(install, "resources", "server.asar"), true);
    return { executable: localWindowsPath(join(install, "T3 Code (Beta).exe"), true), entry: join(archive, "apps", "server", "dist", "bin.mjs") };
  } catch {
    throw new T3Unavailable("unsupported");
  }
}

export function t3Launch({ executable, entry }: T3Installation, home: string, query: T3Command, signal: AbortSignal, env = process.env): ProgramRun {
  const system = localWindowsPath(env["SystemRoot"] ?? "C:\\Windows");
  const thread = "show" in query ? query.show : "send" in query ? query.send : null;
  if (thread !== null && !isT3Id(thread)) throw new Error("Invalid thread.");
  const args = "start" in query ? startArguments(query)
    : "send" in query ? ["send", query.send, "-", "--json"]
    : "list" in query ? ["list", "--project", localWindowsPath(query.list), "--json"]
    : ["show", "--messages", query.messages === 6 ? "6" : "0", "--json", query.show];
  return {
    command: [executable, entry, "thread", ...args], folder: dirname(executable), signal,
    env: { SystemRoot: system, ELECTRON_RUN_AS_NODE: "1", T3CODE_DESKTOP_CLI_LAUNCHER: "1", T3CODE_HOME: localWindowsPath(home) },
    ...("text" in query ? { input: query.text } : {}),
  };
}

/** The equals signs keep a title or a branch that starts with a dash from reading as an option. */
function startArguments({ start, title, worktree }: StartCommand): string[] {
  return ["start", localWindowsPath(start), "-", "--json", `--title=${title}`, ...(worktree === undefined ? [] : [`--worktree=${worktree}`])];
}
