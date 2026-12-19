import { expect } from "@playwright/test";
import { z } from "zod";

import { readerSettingsSchema } from "../../shared/quota.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { fakeProviders, isRunning } from "../unit/provider-fixture.ts";
import { test } from "./built-server.ts";

const USED_NOTHING = { type: "result", is_error: false, num_turns: 0, total_cost_usd: 0, usage: { input_tokens: 0, output_tokens: 0 }, modelUsage: {} };
const CLAUDE = {
  version: "2.1.353 (Claude Code)",
  reply: { ...USED_NOTHING, result: "You are currently using your subscription to power your Claude Code usage\n\nCurrent week (all models): 0% used\n" },
};
const printedSchema = z.object({ pools: z.array(z.object({ id: z.string() })), costs: z.record(z.string(), z.object({ kind: z.string() })) });

test("the built command reads a provider that was turned on, and no other @smoke", async ({ installation }) => {
  const fakes = fakeProviders(installation.home);
  for (const provider of ["codex", "antigravity"] as const) fakes.set(provider, { reply: "" });
  fakes.set("claude", CLAUDE);
  expect(await installation.next("quota", fakes.env)).toMatchObject({ code: 0, stdout: expect.stringContaining("Claude: off") });
  expect(await installation.next(["quota", "enable", "claude", "--credits", "off"], fakes.env)).toMatchObject({ code: 0, stdout: expect.stringContaining("week 100% left") });
  const { stdout } = await installation.next(["quota", "read", "--max-age", "60"], fakes.env);
  expect(printedSchema.parse(JSON.parse(stdout))).toEqual({ pools: [{ id: "claude-subscription:default" }], costs: { "claude-subscription:default": { kind: "included" } } });
  expect(fakes.starts("claude")).toHaveLength(1);
  expect([...fakes.starts("codex"), ...fakes.starts("antigravity")]).toEqual([]);
});

test("the server reads a provider that a page turns on, and its stop ends one that hangs @smoke", async ({ installation }) => {
  const fakes = fakeProviders(installation.home);
  fakes.set("claude", CLAUDE);
  fakes.set("codex", { reply: "", hang: true });
  const { stdout } = await installation.next("--no-open", fakes.env);
  const [, origin = "", ticket = ""] = /^(http:\S+)\/#ticket=(\S+)$/m.exec(stdout) ?? [];
  const ask = async (path: string, body: object | null, token?: string) => {
    const response = await fetch(`${origin}${path}`, {
      method: body === null ? "GET" : "POST", body: body === null ? null : JSON.stringify(body),
      headers: { origin, ...(body === null ? {} : { "content-type": "application/json" }), ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) },
    });
    return response.json();
  };
  const { token } = signInSchema.parse(await ask("/api/sign-in", { ticket }));
  await ask("/api/quota/enable", { provider: "claude" }, token);
  await expect.poll(async () => readerSettingsSchema.parse(await ask("/api/quota/readers", null, token)).readers[1]?.readAt).not.toBeNull();
  expect(fakes.starts("claude")).toHaveLength(1);
  await ask("/api/quota/enable", { provider: "codex" }, token);
  const pids = await fakes.hanging();
  expect(await installation.next("stop")).toMatchObject({ code: 0, stderr: "" });
  await expect.poll(() => pids.filter(isRunning)).toEqual([]);
  expect((await installation.next("quota", fakes.env)).stdout).toMatch(/Codex: on.* Nothing was read yet\./);
});
