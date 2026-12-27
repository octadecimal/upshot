import childProcess, { execFileSync, type ExecFileSyncOptions } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { parentPort, workerData } from "node:worker_threads";

import { answer } from "../../server/builder/index.ts";
import { builtProjectSchema, questionSchema, workerDataSchema } from "../../server/protocol/index.ts";

/*
 * A snapshot worker that does what `<home>/behavior` says for one project, or for every scan:
 * `<project or "scan"> hang|crash|fail|wait|program`. A worker that waits, itself or for a program as it does for
 * Git, goes on when `<home>/go` is there. Each question adds its subject to `<home>/asked`.
 */
const { home } = workerDataSchema.parse(workerData);
const WAITS_FOR_FILE = `const { existsSync, writeFileSync } = require("node:fs");
writeFileSync("started", "");
setInterval(() => { if (existsSync("go")) process.exit(); }, 10);`;
const forever = new Int32Array(new SharedArrayBuffer(4));
const exec = execFileSync;

function withCheckoutProbe(path: string, timeout: boolean, build: () => unknown): unknown {
  Object.defineProperty(childProcess, "execFileSync", { value: (file: string, args: string[], options: ExecFileSyncOptions) => {
    if (file === "git" && args[args.indexOf("-C") + 1] === path) {
      appendFileSync(join(home, "checkout-probes"), JSON.stringify({ args: args.slice(args.indexOf("-C") + 2), timeout: options.timeout }) + "\n");
      if (timeout && args.includes("--show-toplevel")) throw Object.assign(new Error("Git timed out."), { code: "ETIMEDOUT" });
    }
    return exec(file, args, options);
  } });
  syncBuiltinESMExports();
  try {
    return build();
  } finally {
    Object.defineProperty(childProcess, "execFileSync", { value: exec });
    syncBuiltinESMExports();
  }
}

parentPort?.on("message", (message: unknown) => {
  const { number, request } = questionSchema.parse(message);
  const file = join(home, "behavior");
  const [subject, behavior] = existsSync(file) ? readFileSync(file, "utf8").split(" ") : [];
  const asked = request.ask === "scan" ? "scan" : request.id;
  appendFileSync(join(home, "asked"), `${asked}\n`);
  if (subject === asked) {
    if (behavior === "hang") Atomics.wait(forever, 0, 0);
    if (behavior === "crash") process.exit(1);
    while (behavior === "wait" && !existsSync(join(home, "go"))) Atomics.wait(forever, 0, 0, 5);
    if (behavior === "program") execFileSync(process.execPath, ["-e", WAITS_FOR_FILE], { cwd: home, windowsHide: true });
    if (behavior === "fail") {
      parentPort?.postMessage({ type: "failed", number });
      return;
    }
  }
  const build = () => answer(home, request);
  const probe = join(home, "checkout-probe");
  const result = request.ask === "project" && existsSync(probe)
    ? withCheckoutProbe(readFileSync(probe, "utf8"), existsSync(join(home, "checkout-timeout")), build)
    : build();
  if (subject === asked && behavior === "complete-count") {
    // Local observations are partial. Seed a complete build reply to test later coverage transitions.
    const project = builtProjectSchema.parse(result);
    if (project.section.state === "available") project.section.activeCount.coverage = "complete";
    parentPort?.postMessage({ type: "answer", number, answer: project });
    return;
  }
  parentPort?.postMessage({ type: "answer", number, answer: result });
});
