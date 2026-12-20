import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import { z } from "zod";

import { generalAnswerSchema } from "../../shared/settings.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { fakeProviders } from "../unit/provider-fixture.ts";
import { BUILD, start, test } from "./built-server.ts";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const statusSchema = z.object({ status: z.string(), url: z.string().optional() });

/** Copies the plugin as a member gets it: the files that Git tracks, without an install step, and here with the fresh build. */
function install(folder: string): void {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0");
  for (const file of tracked.filter((name) => name !== "" && !name.startsWith("dist/") && existsSync(join(ROOT, name)))) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    cpSync(join(ROOT, file), join(folder, file));
  }
  cpSync(BUILD, join(folder, "dist"), { recursive: true });
}

/** The hash of each file below a folder. */
function hashes(folder: string, isWanted: (file: string) => boolean): Record<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/")).filter(isWanted).sort();
  return Object.fromEntries(files.map((file) => [file, createHash("sha256").update(readFileSync(join(folder, file))).digest("hex")]));
}

const V350 = "4cfdd3251fd2bdcb899889b221eb2a9b5810c4fa";
const PREVIEW = "9b1707fad624582b5b13d6a48c3e429474d7f0e9";

/** Read only committed files, using an index of our own. CI fetches these two commits. */
function previous(home: string, commit = PREVIEW): string {
  const folder = join(home, commit);
  mkdirSync(folder);
  const env = { ...process.env, GIT_INDEX_FILE: join(home, commit + ".index") };
  const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, windowsHide: true, env });
  git("read-tree", commit);
  git("checkout-index", "--all", "--prefix=" + folder.replaceAll("\\", "/") + "/");
  return join(folder, "tools", "upshot.mjs");
}

const prefs = { refreshIntervalSec: 300, timeZoneMode: "utc", defaultOpenOnly: false, defaultView: "board" };
const shared = (file: string) => !file.startsWith("app/") && !file.startsWith("preview/");

for (const layout of ["plugin", "installed"]) {
  test(`upgrade from v3.5.0 and return with Plan selected, from the ${layout} @smoke`, async ({ installation: { home } }) => {
    test.setTimeout(90_000);
    const plugin = join(home, "plugin");
    if (layout === "plugin") install(plugin);
    else {
      cpSync(join(ROOT, "tools"), join(plugin, "tools"), { recursive: true });
      cpSync(join(ROOT, "package.json"), join(plugin, "package.json"));
      cpSync(BUILD, join(plugin, "dist"), { recursive: true });
    }
    const legacy = previous(home, V350);
    const old = (...args: string[]) => start([legacy, "dashboard", ...args], home, {
      UPSHOT_PREVIEW_PORT: "0", UPSHOT_PREVIEW_HOST: "127.0.0.1", UPSHOT_PREVIEW_URL_HOST: "localhost",
    }).done;
    const current = (...args: string[]) => start([join(plugin, "tools", "upshot.mjs"), "dashboard", ...args], home).done;
    const store = join(home, ".upshot-dashboard");
    const preview = (action: string) => start([join(home, V350, "skills", "upshot-plan", "scripts", "start-server.cjs"), action, "--session-dir", join(store, "preview")], home,
      { UPSHOT_PREVIEW_PORT: "0", UPSHOT_PREVIEW_HOST: "127.0.0.1", UPSHOT_PREVIEW_URL_HOST: "localhost" }).done;
    const status = async () => statusSchema.parse(JSON.parse((await preview("status")).stdout));
    for (const name of ["Atlas", "Grove"]) {
      const root = join(home, name);
      cpSync(join(ROOT, "tests", "fixtures", "slice-browser"), root, { recursive: true });
      execFileSync("git", ["init", "-q", root], { windowsHide: true });
      const { id } = z.object({ id: z.string() }).parse(JSON.parse((await old("register", root)).stdout));
      const work = join(home, name + ".json");
      writeFileSync(work, JSON.stringify({ version: 1, projectId: id, runId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", observedAt: Date.now(),
        assignments: [{ id: name, attemptId: "one", state: "started", title: name + " work" }] }));
      expect(await old("publish", work)).toMatchObject({ code: 0, stderr: "" });
    }
    const file = join(home, "capacity.json");
    writeFileSync(file, JSON.stringify({ version: 1, subscription: "demo", observedAt: Date.now(), source: "telemetry",
      rateLimits: { five_hour: { used_percentage: 35, resets_at: Math.floor(Date.now() / 1000) + 7200 }, seven_day: { used_percentage: 20, resets_at: Math.floor(Date.now() / 1000) + 86400 } } }));
    expect(await old("capacity", "save", "--provider", "claude", file)).toMatchObject({ code: 0 });
    const preferences = (write: boolean) => start(["--input-type=module", "-e", `
      import { readUiPrefs, writeUiPrefs } from "./${V350}/tools/dashboard/ui-prefs.mjs";
      const store = ".upshot-dashboard";
      if (${String(write)}) writeUiPrefs(store, ${JSON.stringify(prefs)});
      console.log(JSON.stringify(readUiPrefs(store).prefs));`], home).done;
    expect((await preferences(true)).stdout.trim()).toEqual(JSON.stringify(prefs));
    const before = hashes(store, shared);
    const check = async (command: typeof old) => {
      const snapshot = z.object({ snapshot: z.object({ projects: z.array(z.object({ name: z.string(), tasks: z.array(z.object({ title: z.string() })) })), pools: z.array(z.object({ remaining: z.number() })) }) });
      const data = snapshot.parse(JSON.parse((await command("snapshot")).stdout)).snapshot;
      data.projects.sort((a, b) => a.name.localeCompare(b.name));
      expect(data).toEqual({
        projects: ["Atlas", "Grove"].map((name) => ({ name, tasks: [{ title: name + " work" }] })), pools: [{ remaining: 65 }, { remaining: 80 }],
      });
    };
    await check(old);
    expect(await old("snapshot", "--stage")).toMatchObject({ code: 0 });
    let serving = preview("start");
    try {
      await expect.poll(async () => (await status()).status === "running", { timeout: 20_000 }).toBe(true);
      const result = await current("serve", "--no-open");
      expect(result).toMatchObject({ code: 0, stderr: "" });
      const link = new URL(/^http:\S+$/m.exec(result.stdout)?.[0] ?? "");
      expect((await status()).status === "running").toBe(false);
      await serving;
      expect(hashes(store, shared)).toEqual(before);
      await check(current);
      const ask = async (method: string, path: string, body: object | null, token?: string) => {
        const response = await fetch(new URL("/api/" + path, link), {
          method, body: body === null ? null : JSON.stringify(body),
          headers: { origin: link.origin, ...(body === null ? {} : { "content-type": "application/json" }), ...(token ? { authorization: "Bearer " + token } : {}) },
        });
        expect(response.status).toBe(200);
        return response.json();
      };
      const { token } = signInSchema.parse(await ask("POST", "sign-in", { ticket: link.hash.slice(8) }));
      const { general, revision } = generalAnswerSchema.parse(await ask("GET", "settings/general", null, token));
      expect(general).toEqual({ view: "board", timeZone: "utc", openOnly: false });
      const saved = generalAnswerSchema.parse(await ask("PUT", "settings/general", { general: { ...general, view: "plan" }, revision }, token));
      expect(saved.general.view).toBe("plan");
      await expect.poll(() => reports(join(store, "app", "dashboard.sqlite"))).toHaveLength(2);
      expect(await current("stop")).toMatchObject({ code: 0 });
      const ours = hashes(store, (name) => name.startsWith("app/"));
      expect(await old("snapshot", "--stage")).toMatchObject({ code: 0 });
      serving = preview("start");
      await expect.poll(async () => (await status()).status === "running", { timeout: 20_000 }).toBe(true);
      const { url = "" } = await status();
      expect((await fetch(url.replace("localhost", "127.0.0.1"))).status).toBe(200);
      await check(old);
      expect((await preferences(false)).stdout.trim()).toEqual(JSON.stringify(prefs));
      expect(hashes(store, (name) => name.startsWith("app/"))).toEqual(ours);
    } finally {
      await preview("stop");
      await serving;
      await current("stop");
    }
  });
}

function reports(file: string): unknown[] {
  const sql = new DatabaseSync(file, { readOnly: true, timeout: 1000 });
  try {
    return sql.prepare("SELECT project FROM reports").all();
  } finally {
    sql.close();
  }
}

test("preview 7 keeps its enabled reader and saved quota through the first start @smoke", async ({ installation }) => {
  const { home } = installation;
  const fakes = fakeProviders(home);
  fakes.set("claude", {
    version: "2.1.353 (Claude Code)",
    reply: { type: "result", is_error: false, num_turns: 0, total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 }, modelUsage: {},
      result: "You are currently using your subscription to power your Claude Code usage\n\nCurrent week (all models): 0% used\n" },
  });
  const enabled = await start([previous(home), "quota", "enable", "claude", "--credits", "off"], home, fakes.env).done;
  expect(enabled).toMatchObject({ code: 0, stdout: expect.stringContaining("week 100% left") });
  const saved = () => {
    const db = new DatabaseSync(join(home, ".upshot-dashboard", "app", "dashboard.sqlite"), { readOnly: true });
    try {
      return db.prepare("SELECT provider, state, scope, credits, credits_at, reading FROM quota_readers").all();
    } finally {
      db.close();
    }
  };
  const before = saved();
  expect(before).toHaveLength(1);
  expect(await installation.next(["serve", "--no-open"], fakes.env)).toMatchObject({ code: 0, stderr: "" });
  expect(saved()).toEqual(before);
  expect((await installation.next("quota", fakes.env)).stdout).toContain("Claude: on");
});
