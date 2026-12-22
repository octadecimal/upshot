import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { findServer } from "../../cli/server/index.ts";
import type { Network } from "../../server/devices/index.ts";
import { Identity, randomText } from "../../server/identity/index.ts";
import { MachineStore, peerId, REPORT_CONSENT, SnapshotApprovals } from "../../server/machines/index.ts";
import { accessStatus, startReceiver } from "../../server/receiver/index.ts";
import { SUMMARY_CONSENT } from "../../shared/plan-summary.ts";
import { receiverMachinesPath, receiverTicket } from "../../shared/receiver-admin.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { receiverConsentPath } from "../../shared/snapshot-consent.ts";
import { expectSound } from "./checks.ts";

const host = "fixture.example.ts.net:8443";
const origin = "https://" + host;
const owner = "owner@example.test";
const headers = { host, origin, "tailscale-user-login": owner };

test("the SSH admin page changes scoped sources and viewer access, then locks on disconnect @smoke", async ({ page }) => {
  test.slow();
  const home = mkdtempSync(join(tmpdir(), "upshot-receiver-journey-"));
  const reservation = createServer();
  await new Promise<void>(resolve => { reservation.listen(0, "127.0.0.1", resolve); });
  const address = reservation.address();
  if (!address || typeof address === "string") throw new Error("No free IPv4 loopback port.");
  await new Promise<void>((resolve, reject) => { reservation.close(error => error ? reject(error) : resolve()); });

  let proxy = false;
  let site: Awaited<ReturnType<typeof startReceiver>> | undefined;
  let snapshots: SnapshotApprovals | undefined;
  const network: Network = {
    originOf: () => origin,
    program: args => Promise.resolve().then(() => {
      const command = args.join(" ");
      if (command === "status --json") return JSON.stringify({
        BackendState: "Running", Self: { DNSName: "fixture.example.ts.net.", UserID: 1 },
        User: { "1": { LoginName: owner } }, CertDomains: ["fixture.example.ts.net"],
      });
      if (command !== "serve status --json") throw new Error("Unexpected program.");
      return JSON.stringify(proxy ? { TCP: { "8443": { HTTPS: true } }, Web: { [host]: { Handlers: { "/": { Proxy: "http://127.0.0.1:800" } } } } } : {});
    }),
    async probe(_origin, marker) {
      if (!site) throw new Error("The synthetic receiver has not started.");
      const response = await site.device.inject({ method: "POST", url: "/api/proof", headers: { ...headers, "x-upshot-check": marker }, payload: { challenge: marker } });
      return response.json();
    },
  };
  try {
    site = await startReceiver({
      home, built: join(import.meta.dirname, "..", "..", ".build"), adminPort: address.port, devicePort: 800,
      network, socket: () => ({ host: "127.0.0.1", port: 0 }),
      snapshotOwners: (store, pairing) => snapshots = new SnapshotApprovals(store, "receive", {
        compatibility: () => "ready", viewers: () => pairing.list(),
      }),
    });
    const command = async () => {
      const found = await findServer(home);
      if (found.state !== "running") throw new Error("The synthetic receiver did not prove itself.");
      return found.server;
    };
    const store = new MachineStore(home);
    const fingerprint = "a".repeat(64);
    const project = { id: "b".repeat(64), generation: randomUUID(), fingerprint };
    const actors = ["Desktop", "Laptop"].map(label => ({ label, key: new Identity().publicKey, grant: randomUUID() }));
    store.change(state => {
      state.label = "Demo VPS";
      for (const actor of actors) {
        state.peers.push({ key: actor.key, label: actor.label, role: "receive", origin, relationship: randomUUID(), revoked: false, notify: false });
        state.grants.push({
          id: actor.grant, peer: actor.key, sender: { ...project, generation: randomUUID() }, receiver: project,
          approval: randomUUID(), consentVersion: REPORT_CONSENT, revoked: false, notify: false,
          summaryPermission: { enabled: true, revision: 1, consentVersion: SUMMARY_CONSENT },
        });
      }
      state.receiverProjects?.push({ ...project, label: "Atlas", senders: actors.map(actor => peerId(actor.key)) });
    });
    const preview = await (await command()).tell("/api/command/receiver-access", accessStatus, { action: "preview", owner, acknowledged: true });
    expect(preview.change).toBeTruthy();
    proxy = true;
    expect((await (await command()).tell("/api/command/receiver-access", accessStatus, { action: "confirm" })).address).toBe(origin);

    const oldPcSignIn = JSON.stringify({ token: randomText(), publicKey: new Identity().publicKey });
    await page.addInitScript(saved => { localStorage.setItem("upshot.sign-in", saved); }, oldPcSignIn);
    const errors: string[] = [];
    page.on("pageerror", error => { errors.push(error.message); });
    page.on("console", message => {
      if (message.type() === "error" && message.text().includes("Content Security Policy")) errors.push(message.text());
    });
    await page.goto(`http://127.0.0.1:${String(address.port)}/`);
    const input = page.getByLabel("Receiver admin ticket");
    await expect(input).toHaveAttribute("type", "password");
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toHaveCount(0);
    await expectSound(page, "receiver sign-in");
    const { ticket } = await (await command()).tell("/api/command/receiver-admin-ticket", receiverTicket);
    await input.fill(ticket);
    await input.press("Enter");
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toBeVisible();
    const settings = page.getByRole("navigation", { name: "Settings" });
    await expect(settings.getByRole("link", { name: "Machines" })).toHaveAttribute("aria-current", "page");
    await expectSound(page, "receiver administration");
    expect(await page.evaluate("({local: {...localStorage}, session: {...sessionStorage}, hash: location.hash})")).toEqual({
      local: { "upshot.sign-in": oldPcSignIn }, session: {}, hash: "",
    });
    const source = page.getByLabel("Plan source for Atlas");
    const switchTo = async (label: string) => {
      await source.selectOption({ label: await source.locator("option").filter({ hasText: label }).innerText() });
      await page.getByRole("button", { name: "Review plan source" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(label);
      await dialog.getByRole("button", { name: "Confirm plan source" }).click();
      await expect(page.getByText(`Waiting for a successful source read · ${label}`)).toBeVisible();
    };
    await switchTo("Desktop");
    const first = store.read().receiverProjects?.[0]?.summarySource;
    expect(first?.grant).toBe(actors[0]?.grant);
    await source.selectOption({ label: await source.locator("option").filter({ hasText: "Laptop" }).innerText() });
    await page.getByRole("button", { name: "Review plan source" }).click();
    store.change(state => { state.label = "Renamed on the receiver"; });
    await page.getByRole("dialog").getByRole("button", { name: "Confirm plan source" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Review the latest settings" })).toBeVisible();
    expect(store.read().receiverProjects?.[0]?.summarySource).toEqual(first);
    await switchTo("Laptop");
    expect(store.read().receiverProjects?.[0]?.summarySource?.generation).not.toBe(first?.generation);
    const laptop = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Laptop", exact: true }) });
    await laptop.getByRole("button", { name: "Remove sender" }).click();
    await expect(page.getByRole("dialog")).toContainText("Plan summaries that will be cleared");
    await page.getByRole("dialog").getByRole("link", { name: "Paired viewers" }).click();
    await expect(page.getByRole("heading", { name: "Paired viewers" })).toBeFocused();
    await expect(page).toHaveURL(/\?section=devices$/);
    const machinesLink = settings.getByRole("link", { name: "Machines" });
    const devicesLink = settings.getByRole("link", { name: "Devices" });
    await machinesLink.press("Enter");
    await expect(machinesLink).toBeFocused();
    await devicesLink.click();
    await expect(devicesLink).toBeFocused();
    await page.goBack();
    await expect(machinesLink).toHaveAttribute("aria-current", "page");
    await expect(devicesLink).toBeFocused();
    await devicesLink.press("Enter");
    await expect(devicesLink).toBeFocused();
    await page.getByRole("button", { name: "Generate viewer code" }).click();
    const code = page.getByLabel("One-time viewer code");
    await expect(code).toBeVisible();
    const paired = await site.device.inject({ method: "POST", url: "/api/pair", headers, payload: { code: await code.innerText(), name: "Fixture viewer" } });
    expect(paired.statusCode).toBe(200);
    const { token } = signInSchema.parse(paired.json());
    const viewer = page.getByRole("region", { name: "Paired viewers" }).getByText("Fixture viewer");
    await expect(viewer).toBeVisible({ timeout: 10_000 });
    await expect(code).toHaveCount(0);
    const peer = store.read().peers.find(peer => peer.label === "Laptop");
    if (!snapshots || !peer) throw new Error("The stub source was not initialized.");
    const offer = { id: randomUUID(), relationship: peer.relationship, disclosureVersion: 1,
      target: { feed: "quota", pool: "a".repeat(64), window: "weekly" } };
    snapshots.receiveOffer(peer.key, offer);
    const sharing = page.getByRole("region", { name: "Snapshot sharing" });
    await sharing.getByRole("checkbox", { name: /Fixture viewer/ }).check({ timeout: 10_000 });
    await sharing.getByRole("button", { name: "Review selection" }).click();
    await expect(page.getByRole("dialog")).toContainText("Fixture viewer");
    await page.getByRole("button", { name: "Save permission" }).click();
    await expect(sharing.getByText("Snapshot permission saved.")).toBeVisible();
    const selection = snapshots.changesFor(peer.key).find(row => row.offer.id === offer.id)?.selection;
    if (!selection) throw new Error("The receiver did not save the audience.");
    snapshots.receiveConfirmation(peer.key, offer.id, selection);
    await expect(sharing.getByText(/Quota · Active/)).toBeVisible({ timeout: 10_000 });
    const machineState = store.read();
    for (const actor of actors) {
      const source = machineState.peers.find(candidate => candidate.key === actor.key);
      const grant = machineState.grants.find(candidate => candidate.id === actor.grant);
      if (!source || !grant?.receiver) throw new Error("The synthetic project grant is missing.");
      snapshots.receiveOffer(source.key, { id: randomUUID(), relationship: source.relationship, disclosureVersion: 1, target: {
        feed: "questions", grant: grant.id, project: grant.receiver.id, senderGeneration: grant.sender.generation,
        receiverGeneration: grant.receiver.generation,
      } });
    }
    for (const actor of actors) {
      const card = sharing.getByRole("article").filter({ has: page.getByText("Open questions", { exact: true }) })
        .filter({ has: page.getByText(actor.label, { exact: true }) });
      await card.getByRole("checkbox", { name: /Fixture viewer/ }).check({ timeout: 10_000 });
      await card.getByRole("button", { name: "Review selection" }).click();
      await expect(page.getByRole("dialog")).not.toContainText("The previous source");
      await page.getByRole("button", { name: "Save permission" }).click();
      await expect(card.getByText("Selected audience", { exact: true })).toBeVisible();
    }
    for (const actor of actors) {
      expect(snapshots.changesFor(actor.key).find(row => row.offer.target.feed === "questions")?.selection).toBeTruthy();
    }
    for (const method of ["GET", "POST"] as const) {
      expect((await site.device.inject({ method, url: receiverConsentPath, headers: { ...headers, authorization: "Bearer " + token },
        ...(method === "POST" ? { payload: { action: "withdraw", id: offer.id, revision: snapshots.settings().revision } } : {}),
      })).statusCode).toBe(404);
    }
    await page.getByRole("button", { name: "Remove viewer", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove viewer", exact: true }).click();
    await expect(viewer).toHaveCount(0);
    await expect(sharing.getByText(/Quota · Withdrawal pending/)).toBeVisible();
    expect((await site.device.inject({ url: "/api/session", headers: { ...headers, authorization: "Bearer " + token } })).statusCode).toBe(401);
    expect(store.read().receiverProjects?.[0]?.summarySource?.grant).toBe(actors[1]?.grant);

    let refuseRefresh = true;
    await page.route("**" + receiverMachinesPath, async route => {
      if (route.request().method() !== "GET" || !refuseRefresh) {
        await route.continue();
        return;
      }
      await route.fulfill({ status: 503, json: { error: { code: "fixture-refresh", message: "Synthetic refresh unavailable." } } });
    });
    const refreshError = page.getByRole("alert").filter({ hasText: "Synthetic refresh unavailable." });
    await expect(refreshError).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Generate viewer code" })).toBeDisabled();
    refuseRefresh = false;
    await expect(refreshError).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Generate viewer code" })).toBeEnabled();

    const projectName = page.getByLabel("Project name");
    await settings.getByRole("link", { name: "Machines" }).focus();
    await page.keyboard.press("Enter");
    await projectName.fill("Undelivered draft");
    await page.goBack();
    await expect(settings.getByRole("link", { name: "Devices" })).toHaveAttribute("aria-current", "page");
    await page.goForward();
    await expect(projectName).toHaveValue("Undelivered draft");
    store.change(state => { state.label = "Receiver refreshed"; });
    await expect(page.getByText("Private VPS receiver · Receiver refreshed", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(projectName).toHaveValue("Undelivered draft");
    await laptop.getByRole("button", { name: "Remove sender" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove sharing" }).click();
    const atlas = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Atlas", exact: true }) });
    await atlas.getByText("Expected senders", { exact: true }).click();
    await expect(atlas.getByText(/Laptop .* removed/i)).toBeVisible();
    await atlas.getByRole("button", { name: "Update expected senders for Atlas" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save project" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Receiver project saved." })).toBeVisible();
    await expect(page.locator(":focus")).toContainText("Receiver project saved.");
    await devicesLink.press("Enter");
    await expect(devicesLink).toBeFocused();
    await page.goBack();
    await expect(machinesLink).toHaveAttribute("aria-current", "page");
    await expect(devicesLink).toBeFocused();
    expect(store.read().receiverProjects?.[0]?.senders).toEqual(actors.slice(0, 1).map(actor => peerId(actor.key)));
    await expect(projectName).toHaveValue("Undelivered draft");
    await page.getByLabel("Origin fingerprint", { exact: true }).fill("c".repeat(64));
    await page.getByRole("group", { name: "Choose expected senders" }).last().getByRole("checkbox", { name: /Desktop/ }).check();
    await page.getByRole("button", { name: "Add receiver project" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save project" }).click();
    const additional = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Undelivered draft", exact: true }) });
    await expect(additional).toBeVisible();
    await additional.getByRole("button", { name: "Remove receiver project" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove project" }).click();
    await expect(additional).toHaveCount(0);
    await expect(atlas).toBeVisible();

    site.admin.server.closeAllConnections();
    await expect(input).toBeVisible();
    await expect(input).toHaveValue("");
    await expect(page.getByText(/admin session ended/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Machines", exact: true })).toHaveCount(0);
    await expect(settings).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    try { await page.close(); }
    finally {
      await site?.stop();
      rmSync(home, { recursive: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});
