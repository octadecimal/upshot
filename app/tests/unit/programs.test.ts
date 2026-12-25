import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { findProgram, gitRegistrationRoot, runGitBuffer, runGitText, runGitWorktreeRemoval, runProgram } from "../../server/programs/index.ts";
import { newHome } from "./fixtures.ts";
import { isRunning, npmProgramShim, npmShim, until } from "./provider-fixture.ts";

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

for (const name of ["codex", "codex.JS", "codex.cjs"]) {
  test(`on Windows an npm command whose script is called ${name} is started with this Node.js`, () => {
    const script = join(folderWith({ [`pkg/${name}`]: "" }), "pkg", name);
    const folder = join(script, "..", "..", "bin");
    mkdirSync(folder);
    writeFileSync(join(folder, "codex.cmd"), npmShim(`..\\pkg\\${name}`));
    assert.deepEqual(find("win32", folder), { command: [NODE, script], file: script });
  });
}

test("on Windows an npm command that starts a program leads to that program", () => {
  const folder = folderWith({ "codex.cmd": npmProgramShim("node_modules\\pkg\\codex.exe"), "node_modules/pkg/codex.exe": "" });
  const program = join(folder, "node_modules", "pkg", "codex.exe");
  assert.deepEqual(find("win32", folder), { command: [program], file: program });
});

for (const [what, files] of [
  ["a batch file of another kind", { "codex.cmd": "@echo off\r\ncall other.bat %*\r\n" }],
  ["an npm command whose script is gone", { "codex.cmd": npmShim("node_modules\\gone.js") }],
  ["a .bat file", { "codex.bat": "" }],
  ["an npm command that starts a script without Node.js", { "codex.cmd": npmProgramShim("helper.js"), "helper.js": "" }],
  ["an npm command that starts another batch file", { "codex.cmd": npmProgramShim("other.cmd"), "other.cmd": "" }],
  ["a file that runs another program", { "codex.cmd": '"C:\\Python\\python.exe" "%~dp0\\helper.js" %*\r\n', "helper.js": "" }],
  ["an npm command with a quoted argument for Node.js", { "codex.cmd": npmShim("cli.js").replace('"%_prog%"  ', '"%_prog%" "--no-deprecation" '), "cli.js": "" }],
  ["an npm command with an argument for Node.js", { "codex.cmd": npmShim("cli.js").replace('"%_prog%"  ', '"%_prog%" --no-deprecation '), "cli.js": "" }],
  ["an npm command for another interpreter", { "codex.cmd": npmShim("cli.js").replaceAll("node", "python"), "cli.js": "" }],
  ["an npm command that sets a variable", { "codex.cmd": npmShim("cli.js").replace("CALL :find_dp0\r\n", "CALL :find_dp0\r\n@SET MODE=1\r\n"), "cli.js": "" }],
  ["an npm command that somebody added to", { "codex.cmd": `${npmShim("cli.js")}call other.bat\r\n`, "cli.js": "" }],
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

test("Git reads enforce offline arguments and bounded deadlines, and only a command's reads may take longer than three seconds", t => {
  const stalled = Object.assign(new Error("Git stalled"), { code: "ETIMEDOUT" });
  const start = t.mock.method(childProcess, "execFileSync", () => { throw stalled; });
  syncBuiltinESMExports();
  t.after(() => { start.mock.restore(); syncBuiltinESMExports(); });
  const folder = newHome();
  for (const run of [
    () => runGitText(folder, ["status"]),
    () => runGitBuffer(folder, ["status"]),
    () => gitRegistrationRoot(folder),
    () => runGitText(folder, ["status"], [], { timeout: 50 }),
    () => runGitBuffer(folder, ["status"], undefined, [], { timeout: 1e9 }),
    () => runGitText(folder, ["status"], [], { isCommand: true }),
    () => runGitText(folder, ["status"], [], { isCommand: true, timeout: 50 }),
  ]) assert.throws(run, { code: "ETIMEDOUT" });
  const calls = start.mock.calls.map(({ arguments: args }) => z.tuple([
    z.literal("git"), z.array(z.string()), z.object({
      timeout: z.number().positive(),
      killSignal: z.literal("SIGKILL"),
      env: z.object({ GIT_NO_LAZY_FETCH: z.literal("1"), GIT_TERMINAL_PROMPT: z.literal("0") }),
    }),
  ]).parse(args));
  assert.deepEqual(calls.map(([, , options]) => options.timeout), [3000, 3000, 3000, 50, 3000, 60_000, 50]);
  for (const [, args] of calls) {
    assert.ok(args.includes("protocol.allow=never"));
    assert.ok(args.includes("--no-optional-locks"));
  }
});

test("a Git removal has an hour, room for many warnings and the same offline arguments", t => {
  const start = t.mock.method(childProcess, "execFileSync", () => "");
  syncBuiltinESMExports();
  t.after(() => { start.mock.restore(); syncBuiltinESMExports(); });
  runGitWorktreeRemoval("repo", "checkout", ["-c", "core.hooksPath=/dev/null"]);
  const [program, args, options] = z.tuple([z.string(), z.array(z.string()), z.object({
    env: z.record(z.string(), z.string()), timeout: z.number(), killSignal: z.string(), maxBuffer: z.number(),
  })])
    .parse(start.mock.calls[0]?.arguments);
  assert.equal(program, "git");
  assert.deepEqual(args.slice(-6), ["-C", "repo", "worktree", "remove", "--", "checkout"]);
  assert.ok(args.includes("protocol.allow=never") && args.includes("core.hooksPath=/dev/null") && !args.includes("--force"));
  assert.equal(options.env["GIT_CONFIG_GLOBAL"], "/dev/null");
  assert.deepEqual([options.timeout, options.killSignal, options.maxBuffer], [3_600_000, "SIGKILL", 32 * 1024 * 1024]);
});

test("the offline runner terminates a stalled Git executable that ignores SIGTERM", { skip: process.platform === "win32" }, t => {
  const folder = folderWith({ git: `#!${process.execPath}\nprocess.on("SIGTERM", () => {});\nsetInterval(() => {}, 1000);\n` });
  const previous = process.env["PATH"];
  process.env["PATH"] = folder;
  t.after(() => {
    if (previous === undefined) delete process.env["PATH"];
    else process.env["PATH"] = previous;
  });
  assert.throws(() => runGitText(folder, ["status"], [], { timeout: 250 }), { code: "ETIMEDOUT" });
});
