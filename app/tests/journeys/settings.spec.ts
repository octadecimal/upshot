import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, mergeTests, type Request } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { machineAction, machineAnswer, type MachineSettings, machineSettingsPath } from "../../shared/machines.ts";
import type { ReaderSettings } from "../../shared/quota.ts";
import type { Startup } from "../../shared/startup.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { enlargeText, expectSound, test as checked, WIDTHS } from "./checks.ts";
import { test as withDemo } from "./demo-site.ts";

/** Each test starts signed in to a server of its own, which outlives the page. */
const test = mergeTests(withDemo, checked).extend({
  baseURL: async ({ demo }, use) => { await use(demo.address); },
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
const SECTIONS = ["general", "routing", "learning", "providers", "startup", "machines"];
const rulesFile = ({ data: { home } }: DemoServer) => join(home, ".upshot-routing", "preferences.json");

/** The browser reports each refusal as an error. These were expected, so anything else still fails the test. */
function forgive(problems: string[], expected: RegExp): void {
  const others = problems.filter((problem) => !expected.test(problem));
  problems.splice(0, problems.length, ...others);
}

test("every section and the insights are sound at each width, also with large text", async ({ page }, { project }) => {
  test.slow();
  await page.goto("/insights");
  for (const width of WIDTHS[project.name] ?? []) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/insights");
    await expect(page.getByRole("heading", { name: "Model profiles" })).toBeVisible();
    await expectSound(page, `the insights at ${String(width)}`);
    for (const section of SECTIONS) {
      await page.goto(`/settings?section=${section}`);
      await expect(page.getByRole("navigation", { name: "Settings" }).locator("[aria-current=page]")).toHaveText(new RegExp(section, "i"));
      await expect(page.getByText(/^Loading/)).toHaveCount(0);
      await expectSound(page, `${section} at ${String(width)}`);
      if (width === WIDTHS[project.name]?.[0]) {
        await enlargeText(page);
        await expectSound(page, `${section} with large text`);
      }
    }
  }
});

test("machine codes stay in the open Machines page and can be cancelled @smoke", async ({ page, context, demo }) => {
  test.slow();
  await page.goto("/settings?section=machines");
  const settings = page.getByRole("region", { name: "Machines" });
  const snapshots = page.getByRole("region", { name: "Snapshot sharing" });
  await expect(snapshots.getByText("Snapshot offers are unavailable until a compatible receiver connects.")).toBeVisible();
  await expect(snapshots.getByRole("button", { name: "Offer quota window" })).toBeDisabled();
  await settings.getByRole("button", { name: "Host on this desktop" }).click();
  const generate = settings.getByRole("button", { name: "Generate machine code" });
  await settings.getByLabel("This PC’s name").fill("Demo desktop");
  await generate.focus();
  await page.keyboard.press("Enter");
  const code = settings.getByLabel("One-time machine code");
  await expect(code).toBeVisible();
  const generated = await code.innerText();
  expect(generated).toMatch(/^[\w-]+$/);
  await expectSound(page, "machine code on the receiver");
  const browserData: unknown = await page.evaluate(
    "(async () => ({ local: {...localStorage}, session: {...sessionStorage}, caches: await caches.keys(), url: location.href }))()",
  );
  expect(JSON.stringify(browserData)).not.toContain(generated);
  await settings.getByRole("button", { name: "Hide code" }).click();
  await expect(code).toHaveCount(0);
  const another = await context.newPage();
  await another.goto(demo.address + "/settings?section=machines");
  await expect(another.getByText("A code is active. Cancel it to issue another.")).toBeVisible();
  await expect(another.getByLabel("One-time machine code")).toHaveCount(0);
  await another.close();

  await page.bringToFront();
  await settings.getByRole("button", { name: "Cancel machine code" }).click();
  await generate.click();
  await expect(code).toBeVisible();
  await page.getByRole("link", { name: "General", exact: true }).click();
  await page.getByRole("link", { name: "Machines", exact: true }).click();
  await expect(settings.getByText("A code is active. Cancel it to issue another.")).toBeVisible();
  await expect(code).toHaveCount(0);
  await settings.getByRole("button", { name: "Cancel machine code" }).click();
  await settings.getByRole("button", { name: "Send to a receiver" }).click();
  const input = settings.getByLabel("Machine code");
  await expect(input).toHaveAttribute("type", "password");
  await input.fill(generated);
  await settings.getByLabel("This PC’s name").fill("Demo laptop");
  await settings.getByRole("button", { name: "Review pairing" }).click();
  const dialog = page.getByRole("dialog", { name: "Confirm machine identities" });
  await expect(dialog).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await expectSound(page, "confirming machine identities");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(settings.getByRole("button", { name: "Review pairing" })).toBeDisabled();

  await page.route("**" + machineSettingsPath, async route => {
    const request = route.request();
    if (request.method() !== "POST" || machineAction.parse(request.postDataJSON()).action !== "invite") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const answer = machineAnswer.parse(await response.json());
    if (answer.kind !== "invitation") throw new Error("The demo did not issue a machine code.");
    await route.fulfill({ response, json: { ...answer, invitation: { ...answer.invitation, expiresAt: Date.now() + 2_000 } } });
  });
  await settings.getByRole("button", { name: "Host on this desktop" }).click();
  await generate.click();
  await expect(settings.getByText("The machine code expired. Generate a new one.")).toBeVisible({ timeout: 10_000 });
  await expect(code).toHaveCount(0);
});

test("a peer card returns focus to its section after approval and removal @smoke", async ({ page }) => {
  const laptop = "a".repeat(64);
  const project = "b".repeat(64);
  const fingerprint = "c".repeat(64);
  const id = "4eb0c904-54c9-4ecf-91aa-93b8e6bc8f43";
  let revision = "d".repeat(64);
  let state: MachineSettings["peers"][number]["grants"][number]["state"] = "approve-here";
  let removed = false;
  await page.route("**" + machineSettingsPath, async route => {
    if (route.request().method() === "GET") {
      const answer: MachineSettings = {
        revision, mode: "host", label: "Desktop", identity: "e".repeat(64), canHost: true, demo: false,
        invitation: null, projects: [{ id: project, name: "Atlas" }], receiver: null, otherPendingRemovals: 0,
        peers: [{ id: laptop, label: "Laptop", destination: null, lastContact: Date.now(), health: removed ? "revoked" : "connected", notify: removed,
          grants: removed ? [] : [{ id, project: state === "approved" ? "Atlas" : null, fingerprint, state, notify: false, activity: "awaiting-report" }] }],
      };
      await route.fulfill({ json: answer });
      return;
    }
    const action = machineAction.parse(route.request().postDataJSON());
    if (action.action === "inspect-project") { await route.fulfill({ json: { kind: "project", fingerprint } }); return; }
    if (action.action === "approve") { state = "approved"; revision = "1".repeat(64); }
    if (action.action === "revoke") { removed = true; revision = "2".repeat(64); }
    await route.fulfill({ json: { kind: "ok" } });
  });
  await page.goto("/settings?section=machines");
  await expectSound(page, "a machine with a pending grant");
  await page.getByRole("button", { name: "Review project approval" }).click();
  const approve = page.getByRole("dialog", { name: "Review project approval" });
  await approve.getByLabel("Registered project").selectOption(project);
  await approve.getByRole("button", { name: "Review disclosure" }).click();
  await approve.getByRole("button", { name: "Approve project" }).click();
  const heading = page.getByRole("heading", { name: "Paired computers" });
  await expect(heading).toBeFocused();
  await expect(page.getByText("Approved on both machines", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Remove Laptop", exact: true }).click();
  const remove = page.getByRole("dialog", { name: "Remove Laptop" });
  await expect(remove.getByRole("list", { name: "Affected projects" })).toHaveText("Atlas");
  await remove.getByRole("button", { name: "Remove machine" }).click();
  await expect(heading).toBeFocused();
  await expect(page.getByText("Removed locally · notification pending")).toBeVisible();
});

test("sender pairing announces success after the form closes and removal restores focus @smoke", async ({ page }) => {
  const desktop = "a".repeat(64);
  const previous = "b".repeat(64);
  const current = "c".repeat(64);
  const grantId = "a4f3cb7f-56fc-48c1-990a-9011da10b64f";
  const origin = "https://new.example.ts.net:8443";
  let revision = "1".repeat(64);
  let receiver: MachineSettings["receiver"] = null;
  let pending = 1;
  await page.route("**" + machineSettingsPath, async route => {
    if (route.request().method() === "GET") {
      const answer: MachineSettings = {
        revision, mode: "send", label: "Source desktop", identity: desktop, canHost: false, demo: false,
        invitation: null, projects: [], receiver, otherPendingRemovals: pending, peers: [],
      };
      await route.fulfill({ json: answer });
      return;
    }
    const action = machineAction.parse(route.request().postDataJSON());
    if (action.action === "inspect-code") { await route.fulfill({ json: { kind: "identity", identity: current, origin } }); return; }
    if (action.action === "pair") {
      expect(action.identity).toBe(current);
      expect(action.identity).not.toBe(previous);
      expect(action.revision).toBe(revision);
      receiver = {
        id: current, label: "New VPS", destination: origin, lastContact: Date.now(), health: "offline", notify: false,
        grants: [{
          id: grantId, project: "Atlas", fingerprint: "d".repeat(64), state: "renew-approval", notify: false, activity: "awaiting-report",
          summary: { allowed: true, status: "consent-required" },
        }],
      };
      revision = "2".repeat(64);
    }
    if (action.action === "summary-revoke") {
      expect(action.grant).toBe(grantId);
      expect(action.revision).toBe(revision);
      if (!receiver) throw new Error("The synthetic receiver has not paired.");
      receiver = { ...receiver, grants: receiver.grants.map(grant => ({
        ...grant, summary: { allowed: false, status: "withdrawal-pending" },
      })) };
      revision = "5".repeat(64);
    }
    if (action.action === "revoke") {
      expect(action.id).toBe(current);
      if (!receiver) throw new Error("The synthetic receiver has not paired.");
      receiver = { ...receiver, health: "revoked", notify: true };
      pending = 1;
      revision = "3".repeat(64);
    }
    await route.fulfill({ json: { kind: "ok" } });
  });
  await page.goto("/settings?section=machines");
  await expect(page.getByText("Other removals are saved locally", { exact: false })).toBeVisible();
  await page.getByLabel("Machine code").fill("synthetic-code");
  await page.getByRole("button", { name: "Review pairing" }).click();
  await page.getByRole("button", { name: "Identities match · Pair" }).click();
  await expect(page.getByLabel("Machine code")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Machine paired. Choose the projects to share." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Receiver", exact: true })).toBeFocused();
  await expect(page.getByRole("region", { name: "Receiver", exact: true }).getByText("Offline", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Renew plan summary consent" })).toBeDisabled();
  await page.getByRole("button", { name: "Withdraw plan summary consent" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Withdraw consent" }).click();
  await expect(page.getByText(/withdrawn locally · receiver acknowledgement pending/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow plan summaries" })).toBeDisabled();
  await page.getByRole("button", { name: "Remove New VPS" }).click();
  await expect(page.getByRole("dialog")).toContainText("Paired browsers keep their access");
  await page.getByRole("dialog").getByRole("button", { name: "Remove machine" }).click();
  await expect(page.getByRole("heading", { name: "Sharing mode" })).toBeFocused();
  await expect(page.getByText("Removed locally · notification pending")).toBeVisible();
  await expect(page.getByText("Machine paired. Choose the projects to share.")).toHaveCount(0);
  receiver = null;
  pending = 0;
  revision = "4".repeat(64);
  await expect(page.getByRole("heading", { name: "Receiver", exact: true })).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByRole("heading", { name: "Sharing mode" })).toBeFocused();
  await expect(page.getByLabel("Machine code")).toBeVisible();
});

test("a choice counts at once in the whole page, and after a reload @smoke", async ({ page }, { project }) => {
  await page.goto("/settings");
  const settings = page.getByRole("region", { name: "General" });
  await settings.getByRole("group", { name: "Default view" }).getByRole("button", { name: "Plan" }).click();
  await settings.getByRole("group", { name: "Time zone" }).getByRole("button", { name: "UTC" }).click();
  await settings.getByRole("button", { name: "Save" }).click();
  await expect(settings.getByRole("status")).toHaveText("Saved");
  // The demo's readings are from a known moment, which is another hour in most zones.
  await page.getByRole("link", { name: "Providers" }).click();
  await expect(page.getByText("Typed 14:32.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Typed 14:32.")).toBeVisible();
  if (project.name === "desktop") {
    await page.getByRole("button", { name: /^Project/ }).click();
    await page.getByRole("link", { name: "Atlas" }).first().click();
    await expect(page).toHaveURL(/\/plan\?project=/);
    await page.goto("/plans");
    await page.getByRole("main").getByRole("link", { name: "Atlas", exact: true }).click();
    await expect(page).toHaveURL(/\/plan\?project=/);
  }
});

test("the Timeline and the List begin as the settings say, and a choice there goes before them", async ({ page }, { project }) => {
  test.skip(project.name === "phone", "The phone's Timeline has no such choices.");
  const general = page.getByRole("region", { name: "General" });
  const onTimeline = page.getByRole("group", { name: "Time zone" });
  await page.goto("/settings");
  await general.getByRole("button", { name: "UTC" }).click();
  await general.getByRole("button", { name: "Include merged" }).click();
  await general.getByRole("button", { name: "Save" }).click();
  await expect(general.getByRole("status")).toHaveText("Saved");
  await page.goto(`/timeline?project=${idOf(0xa1)}`);
  await expect(onTimeline.getByRole("button", { name: "UTC" })).toHaveAttribute("aria-pressed", "true");
  const merged = page.getByRole("button", { name: /^Merged/ });
  await expect(merged).toHaveAttribute("aria-pressed", "true");
  const slices = page.getByRole("group", { name: /slices/i });
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "List" }).click();
  await expect(slices.getByRole("button", { name: "Include merged" })).toHaveAttribute("aria-pressed", "true");
  await slices.getByRole("button", { name: "Open only" }).click();
  await expect(slices.getByRole("button", { name: "Open only" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Timeline" }).click();
  await onTimeline.getByRole("button", { name: "Local" }).click();
  await expect(onTimeline.getByRole("button", { name: "Local" })).toHaveAttribute("aria-pressed", "true");
  await expect(merged).toHaveAttribute("aria-pressed", "true");
});

test.describe("in another zone", () => {
  test.use({ timezoneId: "Asia/Tokyo" });
  test("the phone's Timeline has the zone and the merged slices of the settings", async ({ page }, { project }) => {
    test.skip(project.name !== "phone", "A wide page has a Timeline with choices of its own.");
    const now = page.locator(".tl-now-mark");
    const merged = page.getByRole("main").getByRole("button", { name: /^Merged/ });
    await page.goto("/timeline");
    await expect(now).toHaveText("Now: 23:32");
    await expect(merged).toHaveAttribute("aria-pressed", "false");
    await page.goto("/settings");
    const general = page.getByRole("region", { name: "General" });
    await general.getByRole("button", { name: "UTC" }).click();
    await general.getByRole("button", { name: "Include merged" }).click();
    await general.getByRole("button", { name: "Save" }).click();
    await expect(general.getByRole("status")).toHaveText("Saved");
    await page.goto("/timeline");
    await expect(now).toHaveText("Now: 14:32");
    await expect(merged).toHaveAttribute("aria-pressed", "true");
    await merged.click();
    await expect(merged).toHaveAttribute("aria-pressed", "false");
  });
});

test("what was typed survives a change from elsewhere, and the person chooses which one counts @smoke", async ({ page, demo, problems }) => {
  await page.goto("/settings?section=routing");
  const routing = page.getByRole("region", { name: "Routing" });
  const mustMatch = routing.getByRole("textbox", { name: "Must match", exact: true });
  await mustMatch.fill("host=codex");
  writeFileSync(rulesFile(demo), JSON.stringify({ version: 1, strategy: "quality" }));
  await routing.getByRole("button", { name: "Save" }).click();
  const conflict = routing.getByRole("alert");
  await expect(conflict).toContainText("This was changed somewhere else");
  await expect(mustMatch).toHaveValue("host=codex");
  await expectSound(page, "the conflict");
  await conflict.getByRole("button", { name: "Apply mine again" }).click();
  await expect(conflict).toHaveCount(0);
  expect(JSON.parse(readFileSync(rulesFile(demo), "utf8"))).toMatchObject({ strategy: "balanced", pin: { host: "codex" } });

  await mustMatch.fill("host=claude-code");
  writeFileSync(rulesFile(demo), JSON.stringify({ version: 1, strategy: "manual", pin: { host: "antigravity" } }));
  await routing.getByRole("button", { name: "Save" }).click();
  await conflict.getByRole("button", { name: "Reload" }).click();
  await expect(mustMatch).toHaveValue("host=antigravity");
  await expect(routing.getByRole("group", { name: "Strategy", exact: true }).getByRole("button", { name: "manual" })).toHaveAttribute("aria-pressed", "true");
  forgive(problems, /status of 409/);
});

test("a rule that is wrong is explained, and a draft waits while another section is open", async ({ page, problems }) => {
  await page.goto("/settings?section=routing");
  const routing = page.getByRole("region", { name: "Routing" });
  const mustMatch = routing.getByRole("textbox", { name: "Must match", exact: true });
  await mustMatch.fill("{broken");
  await routing.getByRole("button", { name: "Check" }).click();
  await expect(mustMatch).toHaveAccessibleDescription(/not valid JSON/);
  await mustMatch.fill("planet=mars");
  await routing.getByRole("button", { name: "Check" }).click();
  await expect(routing.getByRole("status")).toContainText("unknown field \"pin.planet\"");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Learning" }).click();
  await expect(routing).toBeHidden();
  await page.goBack();
  await expect(mustMatch).toHaveValue("planet=mars");
  forgive(problems, /status of 400/);
});

test("deleting asks first, and a cancelled question deletes nothing", async ({ page }) => {
  await page.goto("/settings?section=learning");
  const learning = page.getByRole("region", { name: "Learning" });
  const remove = learning.getByRole("button", { name: "Delete all results" });
  await remove.click();
  const question = page.getByRole("dialog", { name: "Delete all results" });
  await expect(question).toContainText("68 results");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(remove).toBeFocused();
  await expect(learning).toContainText("Recorded so far: 68 results.");
  await remove.click();
  await question.getByRole("button", { name: "Delete all" }).click();
  await expect(learning).toContainText("Deleted 68 results.");
  await expect(remove).toBeDisabled();
  await page.goto("/insights");
  await expect(page.getByRole("heading", { name: "No results yet" })).toBeVisible();
});

test("recording is turned off and on with one press, and the insights say so", async ({ page }) => {
  await page.goto("/settings?section=learning");
  const learning = page.getByRole("region", { name: "Learning" });
  const recording = learning.getByRole("switch", { name: "Record how models do their work" });
  await expect(recording).toBeChecked();
  await recording.click();
  await expect(recording).not.toBeChecked();
  await expect(learning).toContainText("Nothing is recorded any more. The results so far stay.");
  await page.goto("/insights");
  await expect(page.getByRole("region", { name: "Learning results" })).toContainText("Nothing is compared while recording is off.");
  await expect(page.getByRole("heading", { name: "Routine worker, implementation" })).toBeVisible();
});

test("a device that may not see them is told where they are", async ({ page, problems }) => {
  // A listener for phones does not have these routes.
  const missing = { status: 404, json: { error: { code: "not-found", message: "There is nothing at this address." } } };
  await page.route(/\/api\/(insights|settings)/, (route) => route.fulfill(missing));
  await page.goto("/insights");
  await expect(page.getByRole("heading", { name: "Only on your PC" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("region", { name: "General" }).getByRole("heading", { name: "Only on your PC" })).toBeVisible();
  forgive(problems, /status of 404/);
});

test("a reading is typed, shown and removed, and a wrong one is explained", async ({ page }) => {
  await page.goto("/settings?section=providers");
  const form = page.getByRole("region", { name: "Type a reading" });
  const stored = page.getByRole("region", { name: "Stored readings" });
  await form.getByRole("button", { name: "Save the reading" }).click();
  await expect(form.getByRole("textbox", { name: "Subscription" })).toHaveAccessibleDescription(/Use letters/);
  await form.getByRole("textbox", { name: "Subscription" }).fill("acct-a");
  const week = form.getByRole("group", { name: "week" });
  await week.getByRole("textbox", { name: "Percent left" }).fill("88");
  await week.getByRole("textbox", { name: "Resets" }).fill("soon");
  await form.getByRole("button", { name: "Save the reading" }).click();
  await expect(week.getByRole("textbox", { name: "Resets" })).toHaveAccessibleDescription(/how long from now/);
  await week.getByRole("textbox", { name: "Resets" }).fill("+2d");
  await form.getByRole("button", { name: "Save the reading" }).click();
  await expect(stored.getByText(/^week: 88% left/i)).toBeVisible();
  await stored.getByRole("button", { name: "Remove the reading of codex-chatgpt:acct-a:codex" }).click();
  await expect(stored.getByText(/^week: 88% left/i)).toHaveCount(0);
  await expect(stored.getByText(/^week: 64% left/i)).toBeVisible();
});

test("without an answer from the PC, what was typed stays, and nothing can be sent", async ({ page, demo, problems }) => {
  const proofUrl = new URL("/api/proof", demo.address).href;
  const inFlight = new Set<Request>();
  const isProof = (request: Request) => request.url() === proofUrl && request.method() === "POST";
  page.on("request", (request) => { if (isProof(request)) inFlight.add(request); });
  const finished = (request: Request) => { inFlight.delete(request); };
  page.on("requestfinished", finished);
  page.on("requestfailed", finished);
  await page.goto("/settings?section=routing");
  const routing = page.getByRole("region", { name: "Routing" });
  const mustMatch = routing.getByRole("textbox", { name: "Must match", exact: true });
  await mustMatch.fill("host=codex");
  expect(problems, "page errors before stopping the server").toEqual([]);
  // Give reconnects a consistent refusal while the demo exits, and let any proof already sent finish first.
  await page.route(proofUrl, (route) => isProof(route.request()) ? route.abort("connectionrefused") : route.fallback());
  await expect.poll(() => inFlight.size, { message: "proof requests settle before stopping the demo" }).toBe(0);
  await demo.stop();
  await expect(routing.getByText("Your PC does not answer, so nothing can be saved now.")).toBeVisible({ timeout: 20_000 });
  await expect(mustMatch).toHaveValue("host=codex");
  await expect(routing.getByRole("button", { name: "Save" })).toBeDisabled();
  await routing.getByRole("link", { name: "See what counts" }).first().click();
  await expect(page.getByRole("heading", { name: "The insights cannot be shown now" })).toBeVisible();
  forgive(problems, /ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_INCOMPLETE_CHUNKED_ENCODING|Failed to fetch|NetworkError/);
});

test("markup in a rule is text, on both screens", async ({ page, demo }) => {
  const markup = "<img src=x onerror=document.title='broken'>";
  writeFileSync(rulesFile(demo), JSON.stringify({ version: 1, pin: { modelId: markup } }));
  await page.goto("/insights");
  await expect(page.getByText(`modelId=${markup}`).first()).toBeVisible();
  await page.goto("/settings?section=routing");
  // It has an equals sign in its value, which the short form keeps.
  await expect(page.getByRole("textbox", { name: "Must match", exact: true })).toHaveValue(`modelId=${markup}`);
  await expect(page.locator("main img")).toHaveCount(0);
  await expect(page).toHaveTitle("Settings · Upshot");
});

const claude: ReaderSettings["readers"][number] = {
  provider: "claude", state: "on", problem: null, needs: null, triedAt: "2026-12-18T14:30:00.000Z", readAt: "2026-12-18T14:30:00.000Z", scope: "default", scopes: ["default"], credits: null,
};

test("Claude's question says how long an answer counts and for what, and an old answer counts for nothing", async ({ page }) => {
  let reader = claude;
  const sent: unknown[] = [];
  await page.route("**/api/quota/readers", (route) => route.fulfill({ json: { readers: [reader] } }));
  await page.route("**/api/quota/enable", (route) => {
    sent.push(route.request().postDataJSON());
    reader = { ...claude, credits: { canSpend: false, at: "2026-12-18T14:32:00.000Z", until: "2027-01-17T14:32:00.000Z" } };
    return route.fulfill({ json: { readers: [reader] } });
  });
  await page.goto("/settings?section=providers");
  const readers = page.getByRole("region", { name: "Read the quota" });
  const question = readers.getByRole("group", { name: /spend usage credits/ });
  await expect(readers).toContainText("Your answer counts for 30 days, and only for the subscription default.");
  await expect(readers).toContainText("Until you answer, a used-up limit holds work, because what it would cost is not known.");
  await question.getByRole("button", { name: "No", exact: true }).click();
  await expect(readers).toContainText(/You answered .* and it counts until/);
  expect(sent).toEqual([{ provider: "claude", scope: "default", canSpendCredits: false }]);
  await expectSound(page, "the answered question");

  reader = { ...claude, credits: { canSpend: false, at: "2026-11-01T10:00:00.000Z", until: "2026-12-01T10:00:00.000Z" } };
  await page.reload();
  await expect(readers).toContainText("Your last answer is too old to count.");
  await expect(question.getByRole("button", { name: "Not answered" })).toHaveAttribute("aria-pressed", "true");
  reader = { ...claude, state: "stopped", problem: "unproven" };
  await page.reload();
  await expect(readers).toContainText("It turned itself off.");
  await expect(readers).toContainText("Claude Code did not show that its answer was free.");
});

test("every state of starting at login has its words, also one that this version does not know", async ({ page }) => {
  const off: Startup = { unavailable: null, login: "off", problem: null, installed: null, restarts: false, lastCrash: null, failedBuilds: [], ended: null };
  let state: Startup = off;
  const sent: unknown[] = [];
  await page.route("**/api/startup", (route) => {
    if (route.request().method() === "PUT") {
      sent.push(route.request().postDataJSON());
      state = { ...off, login: "on", installed: { version: "4.0.0", build: "0123456789ab" } };
    }
    return route.fulfill({ json: state });
  });
  await page.goto("/settings?section=startup");
  const startup = page.getByRole("region", { name: "Startup" });
  const login = startup.getByRole("switch", { name: "Start the dashboard at login" });
  await expect(login).not.toBeChecked();
  await login.click();
  await expect(login).toBeChecked();
  await expect(startup).toContainText("Upshot dashboard 4.0.0 (build 0123456789ab)");
  expect(sent).toEqual([{ login: "on" }]);
  const at = "2026-12-18T09:00:00.000Z";
  for (const [changes, words] of [
    [{ login: "blocked" }, "Windows does not start it"],
    [{ login: "broken", problem: "python-missing" }, "The Python that starts it was removed or moved."],
    [{ login: "on", ended: { at, reason: "unknown" } }, "The reason comes from another version of Upshot"],
    [{ login: "on", lastCrash: { at, build: "0123456789ab", reason: "exit-1" }, failedBuilds: ["aaaaaaaaaaaa"] }, "These builds kept crashing: aaaaaaaaaaaa."],
    [{ unavailable: "unsupported" }, "on Windows only"],
  ] as const satisfies readonly (readonly [Partial<Startup>, string])[]) {
    state = { ...off, ...changes };
    await page.reload();
    await expect(startup).toContainText(words);
    await expectSound(page, words);
  }
});
