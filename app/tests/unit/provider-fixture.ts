import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

import { z } from "zod";

import type { ReaderProvider } from "../../shared/quota.ts";
import type { Behavior } from "./fake-provider.ts";
import { newHome } from "./fixtures.ts";

const FAKE = new URL("fake-provider.ts", import.meta.url).href;
const isWindows = process.platform === "win32";
export const PROGRAMS = { codex: "codex", claude: "claude", antigravity: "agy" } as const;

const SHIM_START = "@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n";
/** The `.cmd` file that npm writes on Windows for a package's command that Node.js runs. */
export function npmShim(target: string): string {
  return `${SHIM_START}\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\n\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\${target}" %*\r\n`;
}

/** The one that it writes for a command that names no program to run it with. */
export function npmProgramShim(target: string): string {
  return `${SHIM_START}"%dp0%\\${target}"   %*\r\n`;
}

const entrySchema = z.object({ args: z.array(z.string()), env: z.record(z.string(), z.string()), cwd: z.string() });
export type Start = z.infer<typeof entrySchema>;

export interface FakeProviders {
  home: string;
  /** The search path that holds only the fake programs, and on Linux the Node.js that runs them. */
  env: { PATH: string };
  /** Installs a program, or changes what an installed one does. */
  set: (provider: ReaderProvider, behavior: Behavior) => void;
  /** Each start of a program, apart from a question about its version. */
  starts: (provider: ReaderProvider) => Start[];
  /** The lines that the program got as its input. */
  received: () => unknown[];
  has: (file: string) => boolean;
  /** The processes of a program that hangs, once both run. */
  hanging: () => Promise<number[]>;
}

/** Waits for something that another process does. The limit is only for a test that would never end. */
export async function until(condition: () => boolean, what: string): Promise<void> {
  const limit = performance.now() + 15_000;
  while (!condition()) {
    assert.ok(performance.now() < limit, `Waited too long until ${what}.`);
    await pause(10);
  }
}

export function isRunning(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

/** A home folder whose path has spaces, with fake provider programs installed the way npm does it. */
export function fakeProviders(home: string = newHome()): FakeProviders {
  const bin = join(home, "the bin");
  mkdirSync(bin, { recursive: true });
  const log = (provider: ReaderProvider) => {
    const file = join(home, `fake-${PROGRAMS[provider]}.log`);
    return existsSync(file) ? readFileSync(file, "utf8").trimEnd().split("\n").map((line): unknown => JSON.parse(line)) : [];
  };
  return {
    home,
    env: { PATH: isWindows ? bin : `${bin}:${dirname(process.execPath)}` },
    set: (provider, behavior) => {
      const name = PROGRAMS[provider];
      writeFileSync(join(home, `fake-${name}.json`), JSON.stringify(behavior));
      const file = isWindows ? join(bin, "node_modules", "fake", `${name}.js`) : join(bin, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `#!/usr/bin/env node\nimport(${JSON.stringify(FAKE)});\n`);
      if (isWindows) writeFileSync(join(bin, `${name}.cmd`), npmShim(`node_modules\\fake\\${name}.js`));
      else chmodSync(file, 0o755);
    },
    starts: (provider) => log(provider).flatMap((entry) => entrySchema.safeParse(entry).data ?? []),
    received: () => log("codex").flatMap((entry) => {
      const line = z.object({ received: z.string() }).safeParse(entry).data?.received;
      const message: unknown = line === undefined ? null : JSON.parse(line);
      return message === null ? [] : [message];
    }),
    has: (file) => existsSync(join(home, file)),
    hanging: async () => {
      const file = join(home, "fake-pids");
      await until(() => existsSync(file), "the program hangs");
      return z.array(z.number()).length(2).parse(JSON.parse(readFileSync(file, "utf8")));
    },
  };
}
