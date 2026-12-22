import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { type AgentSession, Inbox } from "../../server/inbox/index.ts";
import { opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound } from "./checks.ts";
import { serveBrowser, test } from "./demo-site.ts";

test.use({ launchOptions: serveBrowser, reducedMotion: "reduce" });

async function settings(page: Page, link: string): Promise<void> {
  await page.goto(link);
  await opened(page);
  await page.goto(new URL("/settings?section=devices", link).href);
  await expect(page.getByRole("heading", { name: "Devices", exact: true })).toBeVisible();
}

test("pair on the private network, see a live change and lose access on removal @smoke", async ({ startDemo, page, context }, { project }) => {
  test.skip(project.name !== "phone");
  test.setTimeout(90_000);
  const demo = await startDemo({ listener: "phone", access: false });
  const pc = await context.newPage();
  await pc.setViewportSize({ width: 1440, height: 950 });
  await settings(pc, demo.link());
  await pc.getByRole("button", { name: "Turn on phone access" }).click();
  await expect(pc.getByText(/tailscale serve --bg.* off$/)).toBeVisible();
  await pc.getByRole("button", { name: "Confirm change" }).click();
  await pc.getByRole("button", { name: "Pair a device" }).waitFor();
  await page.goto(demo.address);
  await page.getByLabel("Pairing code").fill("000000");
  await page.getByRole("button", { name: "Pair", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Ask for a new code");
  await pc.getByRole("button", { name: "Pair a device" }).click();
  const code = (await pc.getByLabel("One-time code").innerText()).replaceAll(" ", "");
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  await expect(pc.getByRole("img", { name: /address/ })).toBeVisible();
  const urls: string[] = [];
  page.on("request", (request) => { urls.push(request.url()); });
  await page.goto(demo.address);
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expectSound(page, "pairing at " + String(width));
    const box = await boxOf(page.getByLabel("Pairing code"), "code");
    expect(box.height).toBeGreaterThanOrEqual(64);
  }
  await enlargeText(page);
  await expectSound(page, "large pairing text");
  await page.getByLabel("Pairing code").fill(code);
  await page.getByLabel("Name for this phone").fill("<b>Pocket</b>");
  await page.getByRole("button", { name: "Pair", exact: true }).click();
  await opened(page);
  const token = await page.evaluate("JSON.parse(localStorage.getItem('upshot.sign-in')).token");
  expect(urls.some((url) => url.includes(code) || url.includes(String(token)))).toBe(false);
  const pairedRequests = urls.length;
  await page.goto(new URL("/settings?section=machines", demo.address).href);
  await expect(page.getByText("Manage settings on the source PC.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Settings", includeHidden: true })).toHaveCount(0);
  await expect(page.getByRole("switch", { includeHidden: true })).toHaveCount(0);
  const settingsReads = urls.slice(pairedRequests).map(url => new URL(url)).filter(url => url.pathname.startsWith("/api/"));
  const phoneReads = [new URL("/api/events", demo.address).href, new URL("/api/proof", demo.address).href];
  expect(settingsReads.map(url => url.href)).toContain(phoneReads[0]);
  expect(settingsReads.map(url => url.href).filter(url => !phoneReads.includes(url))).toEqual([]);
  const inbox = new Inbox(demo.data.database, demo.data.now);
  const agent: AgentSession = { id: randomUUID(), provider: "claude" };
  inbox.addSession(agent, randomUUID());
  inbox.ask(agent, { projectId: idOf(0xa1), plan: "sync.md", sliceRef: "sync/3", text: "Which record should we keep?", detail: null, options: [], allowText: true, answerIn: "dashboard" });
  await page.goto(new URL("/needs-you", demo.address).href);
  await page.getByRole("link", { name: /Which record should we keep/ }).click();
  await page.getByRole("textbox", { name: "Your answer" }).fill("Keep both records.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("region", { name: "Your reply" })).toContainText("Keep both records.");
  const taken = inbox.take(agent, null).replies;
  expect(taken).toMatchObject([{ reply: { body: { note: "Keep both records." } } }]);
  expect(inbox.take(agent, null).replies).toEqual([]);
  for (const { reply } of taken) inbox.finish(agent, reply.id, "Both saved.");
  await expect(page.getByRole("region", { name: "What the agent did" })).toContainText("Both saved.");
  await page.goto(new URL("/needs-you", demo.address).href);
  await opened(page);
  const overview = demo.data.sections.get("overview");
  if (overview?.name !== "overview") throw new Error("No overview");
  demo.data.sections.set({ name: "overview", data: { ...overview.data, activeCount: { coverage: "complete", verified: 33 } } });
  await expect(page.getByRole("link", { name: "Running 33" })).toBeVisible();
  await page.evaluate("localStorage.setItem('upshot.draft', 'words')");
  for (const width of [1100, 1440]) {
    await pc.setViewportSize({ width, height: 950 });
    await expectSound(pc, "devices at " + String(width));
    const result = pc.getByRole("status").filter({ hasText: "Phone access is on" });
    expect((await boxOf(result, "access confirmation")).height).toBeLessThan(44);
  }
  await pc.getByRole("button", { name: "Remove <b>Pocket</b>" }).click();
  await expectSound(pc, "removal");
  await pc.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("heading", { name: "You are signed out" })).toBeVisible();
  expect(await page.evaluate("Object.keys(localStorage)")).toEqual([]);
  await expect(pc.getByRole("heading", { name: "Paired <b>Pocket</b>" })).toHaveCount(0);
  await pc.getByRole("button", { name: "Turn off phone access" }).click();
  await expect(pc.getByText(/tailscale serve --bg.* off$/)).toBeVisible();
  await pc.getByRole("button", { name: "Confirm change" }).click();
  await expect(pc.getByRole("button", { name: "Turn on phone access" })).toBeVisible();
  await pc.close();
});

test("devices waits for data and disables changes while offline", async ({ page, demo }, { project }) => {
  test.skip(project.name !== "desktop");
  await settings(page, demo.link());
  await page.getByRole("button", { name: "Turn on phone access" }).click();
  await expect(page.getByText(/own home folder/)).toBeVisible();
  demo.data.sections.remove("devices");
  await settings(page, demo.link());
  await expect(page.getByText(/Waiting for device/)).toBeVisible();
  demo.data.sections.set({ name: "devices", data: { devices: [], pairing: { kind: "expired" },
    phone: { online: true, enabled: true, address: "https://pc.example.ts.net:8443", problem: null, change: null } } });
  await expect(page.getByText("The code expired")).toBeVisible();
  await expectSound(page, "expired code");
  await demo.stop();
  await expect(page.getByRole("button", { name: "Show a new code" })).toBeDisabled();
});
