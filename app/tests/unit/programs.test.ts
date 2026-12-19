import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { findProgram, runProgram } from "../../server/programs/index.ts";
import { newHome } from "./fixtures.ts";
import { isRunning, npmShim, until } from "./provider-fixture.ts";

const NODE = process.execPath;
process.env["NOT_FOR_PROGRAMS"] = "of this process";
const never = new AbortController().signal;

/** A folder with these files, each of them a program. */
function folderWith(files: Readonly<Record<string, string>>): string {
  const folder = join(newHome(), "has a space");
  mkdirSync(folder);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(folder, name, ".."), { recursive: true });
    writeFileSync(join(folder, name), text);
    chmodSync(join(folder, name), 0o755);
  }
  return folder;
}
const find = (platform: NodeJS.Platform, ...folders: string[]) => findProgram("codex", folders.join(delimiter), platform);

test("on Windows a real program is started directly", () => {
  const folder = folderWith({ "codex.exe": "" });
  assert.deepEqual(find("win32", newHome(), folder), { command: [join(folder, "codex.exe")], file: join(folder, "codex.exe") });
});

test("on Windows an npm command is started through the script behind it, with this Node.js", () => {
  const folder = folderWith({ "codex.cmd": npmShim("node_modules\\@openai\\codex\\bin\\codex.js"), "node_modules/@openai/codex/bin/codex.js": "" });
  const script = join(folder, "node_modules", "@openai", "codex", "bin", "codex.js");
  assert.deepEqual(find("win32", folder), { command: [NODE, script], file: script });
});

test("on Windows an npm command that starts a program leads to that program", () => {
  const shim = '@ECHO off\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%dp0%\\node_modules\\pkg\\codex.exe"   %*\r\n';
  const folder = folderWith({ "codex.cmd": shim, "node_modules/pkg/codex.exe": "" });
  const program = join(folder, "node_modules", "pkg", "codex.exe");
  assert.deepEqual(find("win32", folder), { command: [program], file: program });
});

for (const [what, files] of [
  ["a batch file of another kind", { "codex.cmd": "@echo off\r\ncall other.bat %*\r\n" }],
  ["an npm command whose script is gone", { "codex.cmd": npmShim("node_modules\\gone.js") }],
  ["a .bat file", { "codex.bat": "" }],
] as const) {
  test(`on Windows ${what} is not supported, because it needs a shell`, () => {
    assert.deepEqual(find("win32", folderWith(files), folderWith({ "codex.exe": "" })), { problem: "unsupported-install" });
  });
}

test("a program is looked for only in whole paths, and never in the current folder", () => {
  for (const platform of ["win32", "linux"] as const) {
    for (const path of [undefined, "", ".", "bin"]) assert.deepEqual(findProgram("codex", path, platform), { problem: "not-installed" });
    assert.deepEqual(find(platform, newHome()), { problem: "not-installed" });
  }
});

test("elsewhere the first file that may run is the program", { skip: process.platform === "win32" }, () => {
  const [plain, folder] = [folderWith({ codex: "" }), folderWith({ codex: "" })];
  chmodSync(join(plain, "codex"), 0o644);
  assert.deepEqual(find("linux", plain, folder), { command: [join(folder, "codex")], file: join(folder, "codex") });
});

const run = (script: string, more: Partial<Parameters<typeof runProgram>[0]> = {}) => {
  const folder = newHome();
  return runProgram({ command: [NODE, "-e", script, "/usage", 'a "b" c'], env: { ONLY: "this" }, folder, signal: never, ...more });
};

test("a program gets exactly its arguments, its environment and its folder, and no input", async () => {
  const folder = newHome();
  const { ended, code, output } = await run(
    'process.stdin.on("end", () => { console.log(JSON.stringify({ args: process.argv.slice(1), only: process.env.ONLY, more: process.env.NOT_FOR_PROGRAMS ?? null, cwd: process.cwd() })); process.exit(3); }).resume()',
    { folder },
  );
  assert.deepEqual([ended, code], ["exited", 3]);
  assert.deepEqual(JSON.parse(output), { args: ["/usage", 'a "b" c'], only: "this", more: null, cwd: folder });
});

test("a program that does not exist is not started", async () => {
  assert.deepEqual(await run("", { command: [join(newHome(), "absent")] }), { ended: "not-started", code: null, output: "" });
});

test("a conversation answers each line, and closing the input ends the program", async () => {
  const echo = 'require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => console.log("got " + line))';
  const heard: string[] = [];
  const { ended, output } = await run(echo, {
    conversation: {
      opening: "one\n",
      hear: (line, input) => {
        heard.push(line);
        if (line === "got one") input.send("two\n");
        else input.end();
      },
    },
  });
  assert.deepEqual([ended, heard, output], ["exited", ["got one", "got two"], "got one\ngot two\n"]);
});

test("a program that is cut off ends together with what it started", async () => {
  const folder = newHome();
  const cut = new AbortController();
  const script = `const { spawn } = require("node:child_process");
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: ["ignore", "inherit", "ignore"], windowsHide: true });
    console.log(JSON.stringify([process.pid, child.pid]));
    setInterval(() => {}, 1000);`;
  const pids: number[] = [];
  const result = await run(script, {
    folder, signal: cut.signal,
    conversation: { opening: "", hear: (line) => {
      pids.push(...z.array(z.number()).parse(JSON.parse(line)));
      cut.abort();
    } },
  });
  assert.equal(result.ended, "cut-off");
  assert.equal(pids.length, 2);
  await until(() => !pids.some(isRunning), "both processes are gone");
});

test("a program that was cut off before it began is not started", async () => {
  const folder = newHome();
  const { ended } = await run('require("node:fs").writeFileSync("started", "")', { folder, signal: AbortSignal.abort() });
  assert.equal(ended, "cut-off");
  assert.throws(() => readFileSync(join(folder, "started")), { code: "ENOENT" });
});

test("a program that prints without end is cut off", async () => {
  const { ended } = await run('const more = () => process.stdout.write("x".repeat(65536), more); more()');
  assert.equal(ended, "cut-off");
});
