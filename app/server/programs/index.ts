import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

export { findProgram, type FoundProgram, type MissingProgram } from "./find.ts";

/** How long the browser opener has to report a failure. It may then live as long as the browser it became. */
const OPENER_DEADLINE = 2000;
/** More than any reply that Upshot reads. */
const OUTPUT_LIMIT = 1024 * 1024;
/** How long a program may stay after its input closed, and how long its output may stay open after it ended. */
const LEAVE_DEADLINE = 2000;
const isWindows = process.platform === "win32";

export interface StartedServer {
  /** The exit code once the process ended, and undefined while it runs. */
  exitCode(): number | null | undefined;
}

/**
 * Starts a server with this Node.js that outlives the command. It has no deadline, because it is the one
 * program that is meant to keep running. Its folder is not the plugin's, which a host must be able to delete.
 * It finds the command's home folder as its own, so a command with a test's home folder never starts a server
 * that uses the person's.
 */
export function startServerProcess(module: string, { folder, home }: { folder: string; home: string }): StartedServer {
  const env = { ...process.env, [isWindows ? "USERPROFILE" : "HOME"]: home };
  const child = spawn(process.execPath, [module], { cwd: folder, env, detached: true, stdio: "ignore", windowsHide: true });
  let code: number | null | undefined;
  child.once("exit", (exitCode) => { code = exitCode; });
  child.once("error", () => { code = null; });
  child.unref();
  return { exitCode: () => code };
}

/** Opens an address in the default browser. False means that this system has no opener, or that it failed. */
export async function openBrowser(address: string, folder: string): Promise<boolean> {
  const opener = browserOpener(process.platform, process.env);
  if (opener === null) return false;
  const [program, ...args] = opener;
  const child = spawn(program, [...args, address], { cwd: folder, detached: true, stdio: "ignore", windowsHide: true });
  const opened = await hasNotFailed(child);
  child.unref();
  return opened;
}

async function hasNotFailed(child: ChildProcess): Promise<boolean> {
  const result = Promise.withResolvers<boolean>();
  const deadline = setTimeout(() => { result.resolve(true); }, OPENER_DEADLINE);
  child.once("error", () => { result.resolve(false); });
  child.once("exit", (code) => { result.resolve(code === 0); });
  const opened = await result.promise;
  clearTimeout(deadline);
  return opened;
}

/** The program that opens the default browser, with the arguments before the address. */
export function browserOpener(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): [string, ...string[]] | null {
  if (platform === "win32") {
    return [windowsProgram("rundll32.exe", env), "url.dll,FileProtocolHandler"];
  }
  if (platform === "darwin") return ["/usr/bin/open"];
  return env["DISPLAY"] === undefined && env["WAYLAND_DISPLAY"] === undefined ? null : ["xdg-open"];
}

/** A program of Windows by its full path, so that nothing with its name elsewhere is started. */
function windowsProgram(name: string, env: NodeJS.ProcessEnv = process.env): string {
  return join(env["SystemRoot"] ?? "C:\\Windows", "System32", name);
}

export interface ProgramRun {
  command: readonly [program: string, ...args: string[]];
  /** What the program gets. Windows adds its own few names when they are not here, such as the system's folder. */
  env: Readonly<Record<string, string>>;
  folder: string;
  /** Ends the program together with everything that it started. The caller keeps its deadline here. */
  signal: AbortSignal;
  /** What to write first, and what to do with each line that the program prints. Without it the program gets no input. */
  conversation?: { opening: string; hear: (line: string, input: ProgramInput) => void };
}

export interface ProgramInput {
  send(text: string): void;
  /** Closes the input, after which the program has a moment to end. */
  end(): void;
}

export interface ProgramResult {
  ended: "exited" | "cut-off" | "not-started";
  code: number | null;
  /** What the program printed. Its error output is not read, because it can hold anything. */
  output: string;
}

/** Runs a program without a shell until it ends by itself or is cut off. */
export async function runProgram({ command: [program, ...args], env, folder, signal, conversation }: ProgramRun): Promise<ProgramResult> {
  if (signal.aborted) return { ended: "cut-off", code: null, output: "" };
  // Elsewhere than on Windows, a group of its own lets one signal reach everything that the program starts.
  const child = spawn(program, args, { cwd: folder, env, detached: !isWindows, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  const { stdin, stdout } = child;
  const result = Promise.withResolvers<ProgramResult>();
  const timers: NodeJS.Timeout[] = [];
  const parts: Buffer[] = [];
  let size = 0;
  let isCut = false;
  const cut = () => {
    if (isCut) return;
    isCut = true;
    endTree(child, folder);
    timers.push(setTimeout(() => { stdout.destroy(); }, LEAVE_DEADLINE));
  };
  signal.addEventListener("abort", cut, { once: true });
  stdout.on("data", (part: Buffer) => {
    size += part.length;
    if (size > OUTPUT_LIMIT) cut();
    else parts.push(part);
  });
  child.once("error", () => { if (child.pid === undefined) result.resolve({ ended: "not-started", code: null, output: "" }); });
  // Something that the program left behind can hold its output open.
  child.once("exit", () => { timers.push(setTimeout(() => { stdout.destroy(); }, LEAVE_DEADLINE)); });
  child.once("close", (code) => {
    result.resolve({ ended: isCut ? "cut-off" : "exited", code, output: Buffer.concat(parts).toString("utf8") });
  });
  // A program that ends early closes its input, which is not an error here.
  stdin.on("error", () => undefined);
  const end = () => {
    stdin.end();
    timers.push(setTimeout(cut, LEAVE_DEADLINE));
  };
  if (conversation === undefined) {
    stdin.end();
  } else {
    const input: ProgramInput = { send: (text) => { stdin.write(text); }, end };
    createInterface({ input: stdout }).on("line", (line) => { if (!isCut) conversation.hear(line, input); });
    input.send(conversation.opening);
  }
  const ended = await result.promise;
  signal.removeEventListener("abort", cut);
  for (const timer of timers) clearTimeout(timer);
  return ended;
}

function endTree(child: ChildProcess, folder: string): void {
  const { pid } = child;
  if (pid === undefined) return;
  if (!isWindows) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
    return;
  }
  const killer = spawn(windowsProgram("taskkill.exe"), ["/PID", String(pid), "/T", "/F"], { cwd: folder, stdio: "ignore", windowsHide: true });
  killer.once("error", () => { child.kill(); });
  killer.once("exit", (code) => { if (code !== 0) child.kill(); });
}
