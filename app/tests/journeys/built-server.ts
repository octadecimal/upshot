import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { expect, type Locator, type Page, test as base } from "@playwright/test";

export const BUILD = join(import.meta.dirname, "..", "..", ".build");
const RUN = `const { run } = await import(process.argv[1]);
const { stdout, stderr, code } = await run(process.argv.slice(2));
process.stdout.write(stdout);
process.stderr.write(stderr);
process.exitCode = code;`;

export interface Result {
  code: number | null;
  stdout: string;
  stderr: string;
}

/** A temporary home folder, with the built command to run in it. */
export class Installation {
  readonly home = mkdtempSync(join(tmpdir(), "upshot journey "));

  /** Runs `upshot ...` from the fresh build, as `tools/upshot.mjs` does. */
  upshot(args: readonly string[], variables: NodeJS.ProcessEnv = {}): Promise<Result> {
    const command = pathToFileURL(join(BUILD, "command.mjs")).href;
    return start(["--input-type=module", "-e", RUN, command, ...args], this.home, variables).done;
  }

  /** Runs `upshot dashboard next ...`. */
  next(args: string | readonly string[], variables: NodeJS.ProcessEnv = {}): Promise<Result> {
    return this.upshot(["dashboard", "next", ...[args].flat()], variables);
  }

  /** Starts the server when there is none, and gives a link that signs in once. */
  async link(): Promise<string> {
    const { stdout, stderr } = await this.next("--no-open");
    const link = /^http:\/\/127\.0\.0\.1:\d+\/#ticket=\S+$/m.exec(stdout);
    if (link === null) throw new Error(`The command gave no link: ${stdout}${stderr}`);
    return link[0];
  }

  file(name: string): string {
    return readFileSync(join(this.home, ".upshot-dashboard", "app", name), "utf8");
  }

  async remove(): Promise<void> {
    await this.next("stop");
    // Windows keeps the folder that a process started in until that process is gone, a moment after it stopped.
    await expect(() => { rmSync(this.home, { recursive: true }); }).toPass({ timeout: 10_000 });
  }
}

/** Starts Node.js with a home folder of its own, and collects what it prints. */
export function start(args: readonly string[], home: string, variables: NodeJS.ProcessEnv = {}): { done: Promise<Result> } {
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...variables };
  // A home folder of its own keeps the test away from the person's dashboard.
  const child = spawn(process.execPath, args, { cwd: home, env, windowsHide: true });
  const result = { stdout: "", stderr: "" };
  child.stdout.on("data", (part: Buffer) => { result.stdout += part.toString(); });
  child.stderr.on("data", (part: Buffer) => { result.stderr += part.toString(); });
  const done = new Promise<Result>((resolve, reject) => {
    child.once("error", reject).once("close", (code) => { resolve({ code, ...result }); });
  });
  return { done };
}

/** What opens the connection's panel, which has the build and Sign out. A signed-in page always shows it. */
export function connection(page: Page): Locator {
  return page.locator("a, button").filter({ hasText: /^Connection:/ });
}

/**
 * Waits until a page that just opened is signed in. On a phone it then has its projects too, or says why not.
 * A browser's first page can take seconds on a cold machine. The wait is longer than the 10 seconds that the
 * page gives a request, so one that hangs shows its own message. A failure here says what the page shows.
 */
export async function opened(page: Page): Promise<void> {
  await connection(page).waitFor({ timeout: 15_000 }).catch(async () => {
    throw new Error(`The page did not open. It shows: ${await page.locator("body").innerText()}`);
  });
}

/** A test with its own installation, whose server stops when the test ends. `app` is a page that is signed in to it. */
export const test = base.extend<{ installation: Installation; app: Page }>({
  installation: async ({}, use) => {
    const installation = new Installation();
    await use(installation);
    await installation.remove();
  },
  app: async ({ installation, page }, use) => {
    await page.goto(await installation.link());
    await opened(page);
    await use(page);
  },
});
