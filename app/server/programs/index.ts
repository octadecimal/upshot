import childProcess, { type ChildProcess, type ExecFileSyncOptions, spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { type Ending, LAUNCHED, readEnding } from "../ending/index.ts";

export { isT3Id, localWindowsPath, NotLaunched, type SendCommand, type StartCommand, type T3Command, t3Installation, t3Launch, T3Unavailable, type ThreadCommand } from "./t3.ts";
export { findProgram, type FoundProgram, type MissingProgram } from "./find.ts";

/** How long the browser opener has to report a failure. It may then live as long as the browser it became. */
const OPENER_DEADLINE = 2000;
/** How long a server that has closed everything may take to end, before the launcher ends it. */
const LINGER_LIMIT = 1000;
const TOOL_DEADLINE = 10_000;
const PRINTED_LIMIT = 64 * 1024;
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
  const child = spawn(process.execPath, [module], { cwd: folder, env: environment(home), detached: true, stdio: "ignore", windowsHide: true });
  let code: number | null | undefined;
  child.once("exit", (exitCode) => { code = exitCode; });
  child.once("error", () => { code = null; });
  child.unref();
  return { exitCode: () => code };
}

function environment(home: string): NodeJS.ProcessEnv {
  return { ...process.env, [isWindows ? "USERPROFILE" : "HOME"]: home };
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
  return runTool(windowsProgram("reg.exe"), args, folder);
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
  /** The program's whole input. It then runs on for as long as `signal` lets it. Without it or a conversation the program gets no input. */
  input?: string;
  /** What to write first, and what to do with each line that the program prints. */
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
export async function runProgram({ command: [program, ...args], env, folder, signal, input: text, conversation }: ProgramRun): Promise<ProgramResult> {
  if (signal.aborted) return { ended: "cut-off", code: null, output: "" };
  // Elsewhere than on Windows, a group of its own lets one signal reach everything that the program starts.
  const launch = () => spawn(program, args, { cwd: folder, env, detached: !isWindows, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  let child: ReturnType<typeof launch>;
  try {
    child = launch();
  } catch {
    // Node throws some refusals of the system, such as that of a file that is no program, instead of reporting them.
    return { ended: "not-started", code: null, output: "" };
  }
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
    if (text === undefined) stdin.end();
    else stdin.end(text, "utf8");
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


export interface GitOptions {
  maxBuffer?: number;
  timeout?: number;
  repositoryOnly?: boolean;
  /** A person waits for this read of a command that records or removes, so a slow disk gets more time than elsewhere. */
  isCommand?: boolean;
}

const OFFLINE_GIT = [
  "--no-optional-locks",
  "-c", "core.fsmonitor=false",
  "-c", "protocol.allow=never",
  "-c", "core.pager=cat",
];
const GIT_BUFFER = 32 * 1024 * 1024;
/** How long the dashboard waits for one read, and a command that only reads. */
const GIT_DEADLINE = 3000;
const GIT_COMMAND_DEADLINE = 60_000;
/** For a Git that hangs, not for a slow one: ending a removal midway leaves half a checkout. */
const GIT_REMOVAL_DEADLINE = 3_600_000;

function gitEnvironment(repositoryOnly = false): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  env["GIT_NO_LAZY_FETCH"] = "1";
  env["GIT_OPTIONAL_LOCKS"] = "0";
  env["GIT_TERMINAL_PROMPT"] = "0";
  if (repositoryOnly) {
    env["GIT_CONFIG_NOSYSTEM"] = "1";
    env["GIT_CONFIG_GLOBAL"] = "/dev/null";
    env["GIT_ALLOW_PROTOCOL"] = "";
  }
  return env;
}

function gitOptions(input: Buffer | undefined, options: GitOptions): ExecFileSyncOptions {
  const { maxBuffer = GIT_BUFFER, timeout } = options;
  const limit = options.isCommand === true ? GIT_COMMAND_DEADLINE : GIT_DEADLINE;
  return {
    env: gitEnvironment(options.repositoryOnly),
    ...(input === undefined ? {} : { input }),
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "ignore"],
    windowsHide: true,
    maxBuffer,
    killSignal: "SIGKILL",
    timeout: timeout !== undefined && Number.isFinite(timeout) && timeout > 0 ? Math.min(timeout, limit) : limit,
  };
}

/** Reads a local Git checkout with filters supplied by the caller and network protocols disabled. */
export function runGitText(root: string, args: readonly string[], config: readonly string[] = [], options: GitOptions = {}): string {
  return childProcess.execFileSync("git", [...OFFLINE_GIT, ...config, "-C", root, ...args], { ...gitOptions(undefined, options), encoding: "utf8" });
}

/**
 * Runs ordinary `git worktree remove`, with a long deadline of its own. Its error holds what Git said, and has
 * neither an exit status nor a signal when Git never began.
 */
export function runGitWorktreeRemoval(root: string, checkout: string, config: readonly string[] = []): void {
  childProcess.execFileSync("git", [...OFFLINE_GIT, ...config, "-C", root, "worktree", "remove", "--", checkout], {
    env: gitEnvironment(true), stdio: ["ignore", "ignore", "pipe"], windowsHide: true, encoding: "utf8",
    maxBuffer: GIT_BUFFER, killSignal: "SIGKILL", timeout: GIT_REMOVAL_DEADLINE,
  });
}

export function runGitTextAsync(root: string, args: readonly string[], options: GitOptions = {}): Promise<string> {
  const { env, maxBuffer, timeout } = gitOptions(undefined, options);
  return new Promise((resolve, reject) => {
    childProcess.execFile("git", [...OFFLINE_GIT, "-C", root, ...args], {
      env, maxBuffer, timeout, killSignal: "SIGKILL", windowsHide: true, encoding: "utf8",
    }, (error, stdout) => {
      if (error) reject(error instanceof Error ? error : new Error("Git failed."));
      else resolve(stdout);
    });
  });
}

export function runGitBuffer(root: string, args: readonly string[], input?: Buffer, config: readonly string[] = [], options: GitOptions = {}): Buffer {
  return childProcess.execFileSync("git", [...OFFLINE_GIT, ...config, "-C", root, ...args], { ...gitOptions(input, options), encoding: "buffer" });
}

/** Identifies the registration root using only Git's checkout metadata. */
export function gitRegistrationRoot(path: string): string {
  return runGitText(path, ["rev-parse", "--show-toplevel"], [], { maxBuffer: 1024 * 1024 });
}
