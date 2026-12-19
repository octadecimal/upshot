import { spawn } from "node:child_process";
import { appendFileSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";

import { z } from "zod";

/*
 * Stands in for `codex`, `claude` and `agy`. `<home>/fake-<name>.json` says what it does, and it adds each start
 * to `<home>/fake-<name>.log`. Like the real programs, it runs hooks and saves a session unless it is told not to.
 */
export const behaviorSchema = z.object({
  version: z.string().default("9.9.9"),
  /** What it prints. For `codex`, the answer to each method. */
  reply: z.unknown(),
  code: z.number().default(0),
  /** Starts a child that keeps its output open, says so in `<home>/fake-pids`, and never ends. */
  hang: z.boolean().default(false),
  /** `codex` stays when its input closes. */
  stays: z.boolean().default(false),
});
export type Behavior = z.input<typeof behaviorSchema>;

const [, script = "", ...args] = process.argv;
const name = basename(script).replace(/\.\w+$/, "");
const home = homedir();
const behavior = behaviorSchema.parse(JSON.parse(readFileSync(join(home, `fake-${name}.json`), "utf8")));
const record = (entry: object) => { appendFileSync(join(home, `fake-${name}.log`), `${JSON.stringify(entry)}\n`); };
const forever = "setInterval(() => undefined, 1000)";

if (args.includes("--version")) {
  console.log(behavior.version);
} else {
  record({ args, env: process.env, cwd: process.cwd() });
  if (behavior.hang) {
    const child = spawn(process.execPath, ["-e", forever], { stdio: ["ignore", "inherit", "ignore"], windowsHide: true });
    // Renamed into place, so that a test never reads half of it.
    writeFileSync(join(home, "fake-pids.new"), JSON.stringify([process.pid, child.pid]));
    renameSync(join(home, "fake-pids.new"), join(home, "fake-pids"));
    setInterval(() => undefined, 1000);
  } else if (name === "codex") {
    converse();
  } else {
    if (name === "claude") leaveTraces();
    process.stdout.write(typeof behavior.reply === "string" ? behavior.reply : JSON.stringify(behavior.reply));
    process.exitCode = behavior.code;
  }
}

function leaveTraces(): void {
  const settings = z.object({ disableAllHooks: z.boolean() }).safeParse(JSON.parse(args[args.indexOf("--settings") + 1] ?? "{}")).data;
  if (!args.includes("--safe-mode") || settings?.disableAllHooks !== true) writeFileSync(join(home, "hook-ran"), "");
  if (!args.includes("--no-session-persistence")) writeFileSync(join(home, "session-saved"), "");
}

function converse(): void {
  const answers = z.record(z.string(), z.object({}).loose()).parse(behavior.reply);
  const lines = createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    const message = z.object({ id: z.number().optional(), method: z.string() }).parse(JSON.parse(line));
    record({ received: line });
    console.log(JSON.stringify({ method: "remote/status", params: {} }));
    const answer = answers[message.method];
    if (message.id !== undefined && answer !== undefined) console.log(JSON.stringify({ id: message.id, ...answer }));
  });
  if (behavior.stays) setInterval(() => undefined, 1000);
}
