import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";

import { type Ending, LAUNCHED, readEnding } from "../ending/index.ts";

/** How long the browser opener has to report a failure. It may then live as long as the browser it became. */
const OPENER_DEADLINE = 2000;
/** How long a server that has closed everything may take to end, before the launcher ends it. */
const LINGER_LIMIT = 1000;
const TOOL_DEADLINE = 10_000;
const PRINTED_LIMIT = 64 * 1024;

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
  const child = spawn(process.execPath, [module], { cwd: folder, env: environment(home), detached: true, stdio: "ignore", windowsHide: true });
  let code: number | null | undefined;
  child.once("exit", (exitCode) => { code = exitCode; });
  child.once("error", () => { code = null; });
  child.unref();
  return { exitCode: () => code };
}

function environment(home: string): NodeJS.ProcessEnv {
  return { ...process.env, [process.platform === "win32" ? "USERPROFILE" : "HOME"]: home };
}

/**
 * Runs a server for the launcher until it ends. A server whose worker is stuck behind a program says how it
 * ended and then stays. Everything in it is closed by then, so it is ended after a moment.
 */
export function runServer(module: string, { folder, home }: { folder: string; home: string }): Promise<Ending> {
  const { promise, resolve } = Promise.withResolvers<Ending>();
  const child = spawn(process.execPath, [module, LAUNCHED], { cwd: folder, env: environment(home), stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  let printed = "";
  let lingering: NodeJS.Timeout | undefined;
  child.stdout.on("data", (part: Buffer) => {
    printed = (printed + part.toString()).slice(-PRINTED_LIMIT);
    const ending = readEnding(printed);
    if (ending === null || lingering !== undefined) return;
    lingering = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(ending);
    }, LINGER_LIMIT);
  });
  child.once("error", (error) => { resolve({ code: null, reason: "code" in error && typeof error.code === "string" ? error.code : error.name }); });
  child.once("exit", (code, signal) => {
    clearTimeout(lingering);
    const finish = () => { resolve(readEnding(printed) ?? { code, reason: signal ?? `exit-${String(code)}` }); };
    // What it printed can still be on its way. A program that it left behind may keep that pipe open.
    child.once("close", finish);
    setTimeout(finish, LINGER_LIMIT).unref();
  });
  return promise;
}

/** What a small program printed, and how it ended. `code` is null when it could not start or took too long. */
export interface ToolResult {
  readonly code: number | null;
  readonly printed: string;
}

/** Runs `reg.exe` from the system folder, which reads and changes this person's login entry. */
export function runRegistryTool(args: readonly string[], folder: string): Promise<ToolResult> {
  return runTool(systemProgram("reg.exe"), args, folder);
}

/** Runs the Python without a console that the login entry uses, at the full path where it was found. */
export function runPython(program: string, args: readonly string[], folder: string): Promise<ToolResult> {
  return runTool(program, ["-I", ...args], folder);
}

async function runTool(program: string, args: readonly string[], folder: string): Promise<ToolResult> {
  const { promise, resolve } = Promise.withResolvers<number | null>();
  const child = spawn(program, args, { cwd: folder, stdio: ["ignore", "pipe", "ignore"], windowsHide: true, signal: AbortSignal.timeout(TOOL_DEADLINE) });
  let printed = "";
  child.stdout.on("data", (part: Buffer) => { printed = (printed + part.toString("latin1")).slice(-PRINTED_LIMIT); });
  child.once("error", () => { resolve(null); });
  child.once("close", resolve);
  const code = await promise;
  return { code, printed };
}

function systemProgram(name: string, env: NodeJS.ProcessEnv = process.env): string {
  return join(env["SystemRoot"] ?? "C:\\Windows", "System32", name);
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
    return [systemProgram("rundll32.exe", env), "url.dll,FileProtocolHandler"];
  }
  if (platform === "darwin") return ["/usr/bin/open"];
  return env["DISPLAY"] === undefined && env["WAYLAND_DISPLAY"] === undefined ? null : ["xdg-open"];
}
