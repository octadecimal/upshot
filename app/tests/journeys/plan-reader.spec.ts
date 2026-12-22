import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";
import { z } from "zod";

import type { PlanSource } from "../../shared/plan.ts";
import { serveBrowser, openDemoPage } from "./demo-site.ts";
import { opened } from "./built-server.ts";
import { boxOf, enlargeText, expectSound, WIDTHS } from "./checks.ts";
import { addressOf, open, openThread, panel, plan, projectNamed, row, setPlan, test, writing } from "./plan-site.ts";

const PLANS = join(import.meta.dirname, "..", "..", "..", "docs", "plans");
const REPORT = plan("## Goal\n\nSend a report each night.\n\n## Rules\n\nOne mail for each team.\n\nNo mail on a holiday.");

const DEEP = `${">".repeat(60)} deep quote\n\n${Array.from({ length: 300 }, (_, depth) => `${"  ".repeat(depth)}- level ${String(depth)}`).join("\n")}`;
const HOSTILE = plan(`
<script>window.hacked = 1</script>

<img src="https://evil.example/a.png" onerror="window.hacked = 2">

Inline <img src=x onerror="window.hacked = 3"> and <b onclick="window.hacked = 4">bold</b>.

<iframe src="https://evil.example/frame"></iframe>

<style>body { display: none }</style>

![a picture](https://evil.example/b.png) ![local](/icon-192.png)

[run it](javascript:window.hacked=5) [data](data:text/html,<script>window.hacked=6</script>) [plain](http://evil.example/) [file](../../secrets.env) [mockup](mockups/a/1.html)

[https://good.example](https://evil.example/login) [a place](#ticket=${"a".repeat(43)}) [&#x202E;reversed](https://evil.example/r)

<a id="plan-goal" name="root" href="https://evil.example/">anchor</a>

## Goal <script>window.hacked = 7</script>

| <svg onload="window.hacked = 8"> | b |
| --- | --- |
| ![c](https://evil.example/c.png) | <form action="https://evil.example/"><input name=password></form> |

\`\`\`html
<script>window.hacked = 9</script>
\`\`\`

${DEEP}

The last words.`, "active", "Hostile <img src=x onerror=window.hacked=10>");

test("a hostile plan is only text: nothing in it runs, loads or leads anywhere unexpected", async ({ demo, page }) => {
  const requests: string[] = [];
  page.on("request", (request) => { requests.push(request.url()); });
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  setPlan(demo, "hostile.md", HOSTILE);
  await open(page, demo, "hostile.md");
  await expect(row(page, "The last words.")).toBeVisible();
  const article = page.locator("article");
  for (const shown of ["<script>window.hacked = 1</script>", "onerror=\"window.hacked = 3\"", "Image: a picture", "(file secrets.env)", "(file docs/plans/mockups/a/1.html)", "(evil.example)", "level 299", "deep quote"]) {
    await expect(article).toContainText(shown);
  }
  expect(await article.locator("img, script, style, iframe, object, embed, form, input, video, audio, link, base, image").count()).toBe(0);
  expect(await page.evaluate("[...document.querySelectorAll('article *')].flatMap((one) => [...one.attributes]).filter(({ name }) => /^(on.*|src|srcdoc|srcset|style|name)$/.test(name)).map(({ name }) => name)")).toEqual([]);
  const links = await attributes(page, "article a", "href", "rel", "target");
  const outside = links.filter(([href]) => href?.startsWith("/plan") === false);
  expect(outside).toEqual([["https://evil.example/login", "noopener noreferrer", "_blank"], ["https://evil.example/r", "noopener noreferrer", "_blank"]]);
  expect(links.some(([href]) => href?.includes("#ticket=") === true)).toBe(false);
  await expectSound(page, "the hostile plan");
  expect(await page.evaluate("window.hacked")).toBeUndefined();
  expect(dialogs).toEqual([]);
  expect(requests.filter((url) => new URL(url).origin !== demo.address)).toEqual([]);
});

test("a plan that nests without end opens as its source", async ({ demo, page }) => {
  setPlan(demo, "hostile.md", plan(`${">".repeat(5000)} deep <img src=x onerror="window.hacked = 1">`));
  await open(page, demo, "hostile.md");
  await expect(page.locator("article pre, article p").filter({ hasText: "**Status:** active" })).toContainText("deep <img src=x");
  await expectSound(page, "the source of a plan");
  expect(await page.evaluate("window.hacked")).toBeUndefined();
});

test("every plan of this repository opens with all of its text", async ({ demo, page }) => {
  test.slow();
  const documents = readdirSync(PLANS).filter((name) => name.endsWith(".md")).map((name) => setPlan(demo, name, readFileSync(join(PLANS, name), "utf8")));
  expect(documents.length).toBeGreaterThan(5);
  for (const { plan: name, title, blocks, slices } of documents) {
    await open(page, demo, name);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("article dl"), name).toHaveCount(slices.length);
    // The title and its state, a rule, and up to three fields of each slice are not rows of their own.
    const others = blocks.filter(({ type }) => type === "rule").length + 2 + slices.length * 3;
    expect(await page.locator("article [data-paragraph]").count(), name).toBeGreaterThanOrEqual(blocks.length - others);
    expect(await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  await open(page, demo, "dashboard-4.md");
  await expectSound(page, "the longest plan");
});

test("the reader names the version it shows, starts with the default branch, and keeps the one that a link names", async ({ demo, page }) => {
  const tree: PlanSource = { kind: "worktree", id: "c".repeat(64), branch: "report-2" };
  setPlan(demo, "report.md", plan("The text in the branch."), tree);
  setPlan(demo, "report.md", plan("The text on main.\n\nSee [the goal](#goal) and [the hooks](hooks.md).\n\n## Goal\n\nIt."));
  await open(page, demo, "report.md");
  const versions = page.getByRole("navigation", { name: "Versions of this plan" });
  await expect(versions).toContainText("This plan has 2 versions. You are reading Default branch.");
  expect(await versions.getByRole("link").allTextContents()).toEqual(["Default branch", "report-2"]);
  await page.getByRole("link", { name: "the goal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Goal" })).toBeFocused();
  await versions.getByRole("link", { name: "report-2" }).click();
  await expect(row(page, "The text in the branch.")).toBeVisible();
  await expect(versions).toContainText("You are reading report-2.");
  await page.reload();
  await expect(row(page, "The text in the branch.")).toBeVisible();
  setPlan(demo, "report.md", null, tree);
  await expect(page.getByRole("heading", { name: "This version is gone" })).toBeVisible();
  await page.getByRole("link", { name: "Default branch" }).click();
  await expect(row(page, "The text on main.")).toBeVisible();
  await expect(versions).toBeHidden();
  await page.getByRole("link", { name: "the hooks", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Webhook delivery retries");
});

test("a plan marked as read in one session is read in another, until its text changes", async ({ demo, page, browser }) => {
  const context = await browser.newContext({ viewport: page.viewportSize() });
  const other = await context.newPage();
  setPlan(demo, "report.md", plan("The whole plan.", "proposed"));
  await other.goto(demo.link());
  await opened(other);
  for (const one of [page, other]) await open(one, demo, "report.md");
  await page.getByRole("button", { name: "Mark as read" }).click();
  for (const one of [page, other]) {
    await expect(one.getByText("You marked this plan as read.")).toBeVisible();
    await expect(one.getByRole("button", { name: "Mark as read" })).toBeHidden();
  }
  await expect(page.getByText("You marked this plan as read.")).toBeFocused();
  setPlan(demo, "report.md", plan("The whole plan, and more.", "proposed"));
  for (const one of [page, other]) await expect(one.getByRole("button", { name: "Mark as read" })).toBeVisible();
  await context.close();
});

test("a slice shows its state, its rules and its open question, and links lead to its heading and back", async ({ demo, page }) => {
  await page.goto(`${demo.address}/plan?project=${projectNamed(demo, "Atlas").id}&plan=sync.md&slice=sync%2F3`);
  const heading = page.locator("article").getByRole("heading", { name: /^Slice 3 / });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const card = row(page, /Slice 3 /).filter({ has: page.locator("dl") });
  await expect(card.getByRole("img", { name: "Waiting" })).toBeVisible();
  await expect(card.getByText("Depends on")).toBeVisible();
  expect(await page.evaluate("scrollY")).toBeGreaterThan(0);
  const { y } = await boxOf(heading, "the heading");
  await card.getByRole("link", { name: "Open question" }).click();
  await expect(page).toHaveURL(/\/question\?project=.+&question=/);
  await page.goBack();
  await expect(heading).toBeInViewport();
  await expect.poll(async () => Math.abs((await boxOf(heading, "the heading")).y - y)).toBeLessThanOrEqual(2);
});

test("while the server is away, the text and a draft stay, and nothing of the plan is in the browser's storage", async ({ demo, page, problems }) => {
  setPlan(demo, "report.md", REPORT);
  await open(page, demo, "report.md");
  await openThread(page, "One mail for each team.");
  await writing(page).fill("My own words.");
  // The stream closes before the listener. Make the reconnect probe reach a closed port.
  const stopped = Promise.withResolvers<undefined>();
  await page.route(demo.address + "/api/proof", async route => {
    await stopped.promise;
    await route.continue();
  });
  await demo.stop().finally(() => { stopped.resolve(undefined); });
  await expect(panel(page).getByText(/You can't send this until .+ is back\./)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Send" })).toBeDisabled();
  await expect(writing(page)).toHaveValue("My own words.");
  await expect(page.locator("article")).toContainText("One mail for each team.");
  await expectSound(page, "a thread while the server is away");
  const kept = await page.evaluate("JSON.stringify([{ ...localStorage }, { ...sessionStorage }])");
  expect(kept).toContain("My own words.");
  expect(kept).not.toContain("One mail for each team");
  expect(kept).not.toContain("No mail on a holiday");
  // The browser reports each request to a server that is away.
  expect(problems.splice(0).filter((text) => !text.includes("ERR_"))).toEqual([]);
});

test.use({ launchOptions: serveBrowser });

test("the phone app names the plan while the PC is away, and says that its text is not kept", async ({ startDemo, context }, { project }) => {
  test.skip(project.name !== "phone", "Only a phone has the installed app.");
  const demo = await startDemo({ listener: "phone" });
  setPlan(demo, "report.md", REPORT);
  const page = await context.newPage();
  await openDemoPage(page, demo);
  await opened(page);
  await open(page, demo, "report.md");
  await page.evaluate("navigator.serviceWorker.ready.then(() => undefined)");
  await demo.stop();
  await expect(page.getByRole("link", { name: /^Can't reach your PC\./ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nightly report");
  await expect(page.getByText("The text of a plan is not kept on this phone.")).toBeVisible();
  await expectSound(page, "a plan without its text");
});

test("before the text arrives the page names the plan, and a refusal gives a way on", async ({ demo, page, problems }) => {
  setPlan(demo, "report.md", REPORT);
  let answer: () => void = () => undefined;
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route("**/api/plan-text?*", async (route) => {
    await held;
    await route.fulfill({ status: 404, json: { error: { code: "plan-gone", message: "This version of the plan is gone." } } });
  });
  await page.goto(addressOf(demo, "report.md"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nightly report");
  await expect(page.getByRole("status").filter({ hasText: "Loading the plan" })).toBeVisible();
  answer();
  await expect(page.getByRole("alert")).toContainText("This version of the plan is gone.");
  await page.unroute("**/api/plan-text?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(row(page, "One mail for each team.")).toBeVisible();
  expect(problems.splice(0).filter((text) => !text.includes("404"))).toEqual([]);
});

test("the keyboard alone reads, comments and returns, and a screen reader hears the plan in its order", async ({ demo, page }, { project }) => {
  setPlan(demo, "report.md", plan("## Goal\n\nSend a report each night.\n\n1. Read.\n2. Send.\n\n   - To teams.\n\n## Rules\n\n| Team | Mail |\n| --- | --- |\n| A | One |\n\n```sh\nnpm run report\n```", "proposed"));
  await open(page, demo, "report.md");
  await expect(page.locator("article")).toMatchAriaSnapshot(`
    - article:
      - heading "Goal" [level=2]
      - paragraph: Send a report each night.
      - list:
        - listitem: Read.
        - listitem:
          - text: Send.
          - list:
            - listitem: To teams.
      - heading "Rules" [level=2]
      - group "Table":
        - table:
          - rowgroup:
            - row "Team Mail"
          - rowgroup:
            - row "A One"
      - group "Code, sh"
      - region "The end of the plan"
  `);
  // Each paragraph's button comes after its words and before the next ones.
  const order = (await attributes(page, "article [data-thread]", "aria-label")).flat();
  expect(order).toEqual(["Goal", "Send a report each night.", "Read.", "Send.", "To teams.", "Rules", "Team | Mail A | One", "npm run report"].map((text) => `Comment on “${text}”`));

  await page.locator("article [data-thread]").first().focus();
  await page.keyboard.press("Tab");
  const link = page.getByRole("link", { name: "Comment on “Send a report each night.”" });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press("Enter");
  if (project.name === "phone") {
    // A sheet starts at its content. The field is the next thing after it.
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Tab");
  }
  await expect(writing(page)).toBeFocused();
  await page.keyboard.type("At what time?");
  await page.keyboard.press("Control+Enter");
  await expect(panel(page).getByRole("listitem")).toContainText("At what time?");
  await expect(writing(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "1 comment · Waiting on “Send a report each night.”" })).toBeFocused();
});

test("the reader is sound at every width and with larger text, and a phone's controls are large enough", async ({ demo, page }, { project }) => {
  test.slow();
  const isPhone = project.name === "phone";
  for (const width of [...WIDTHS[project.name] ?? [], ...(isPhone ? [] : [900])]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, demo, "hooks.md");
    await expectSound(page, `the plan at ${String(width)}`);
    if (isPhone) await expectLarge(page, "main");
    await page.getByRole("link", { name: /^1 comment · Waiting on “A worker picks up/ }).click();
    await expect(panel(page).getByRole("heading", { name: "Comments on this paragraph" })).toBeVisible();
    await panel(page).getByRole("button", { name: "Edit" }).click();
    await expectSound(page, `a thread at ${String(width)}`);
    if (isPhone) await expectLarge(page, "dialog");
    await panel(page).getByRole("button", { name: "Cancel" }).click();
    await page.keyboard.press("Escape");
    if (width >= 1280) continue;
    await page.getByRole(isPhone ? "link" : "button", { name: "Contents" }).click();
    const contents = isPhone ? page.getByRole("dialog") : page.getByRole("group", { name: "Contents" });
    await expect(contents).toBeVisible();
    await expectSound(page, `the contents at ${String(width)}`);
    await contents.getByRole("link", { name: /3\. Endpoint pause/ }).click();
    await expect(page.locator("article").getByRole("heading", { name: /^Slice 3 / })).toBeInViewport();
    await expect(contents).toBeHidden();
  }
  await enlargeText(page);
  await expectSound(page, "the plan with larger text");
});

/** The named attributes of each element, in the order of the page. */
async function attributes(page: Page, selector: string, ...names: string[]): Promise<(string | null)[][]> {
  const found = await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((one) => ${JSON.stringify(names)}.map((name) => one.getAttribute(name)))`);
  return z.array(z.array(z.string().nullable())).parse(found);
}

/** A link in a sentence has the size of its words, and a control for a screen reader only has none. Every other control is 44px. */
async function expectLarge(page: Page, inside: string): Promise<void> {
  const found = await page.evaluate(`[...document.querySelectorAll('${inside} :is(a, button, textarea)')]
    .filter((one) => one.checkVisibility() && one.clientWidth > 1 && getComputedStyle(one).display !== 'inline')
    .map((one) => { const { width, height } = one.getBoundingClientRect(); return [one.getAttribute('aria-label') ?? one.textContent, Math.min(width, height)]; })`);
  const sizes = z.array(z.tuple([z.string(), z.number()])).parse(found);
  expect(sizes.length).toBeGreaterThan(2);
  expect(sizes.filter(([, size]) => size < 43.9), `small controls in ${inside}`).toEqual([]);
}
