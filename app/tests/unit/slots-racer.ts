import fs from "node:fs";

import { releaseSlot, takeSlot } from "../../server/slots/index.ts";

/*
 * One of several processes that change the slots at the same moment. It is given a home folder and its run, and then
 * one step at a time, and answers with the outcome.
 */
const [, , home = "", run = ""] = process.argv;

async function act([what = "", slice = ""]: readonly string[]): Promise<string> {
  // Dies with the new text beside the file and the lock in its hand.
  if (what === "die") {
    fs.renameSync = () => {
      process.kill(process.pid, "SIGKILL");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
    };
  }
  try {
    const claim = { run, slice };
    return (await (what === "release" ? releaseSlot(home, claim, Date.now) : takeSlot(home, { ...claim, project: null }, null, Date.now))).outcome;
  } catch (error) {
    return `error ${String(error)}`;
  }
}

process.on("message", (step) => { void act(String(step).split(" ")).then((answer) => process.send?.(answer)); });
process.on("disconnect", () => { process.exit(); });
process.send?.("ready");
