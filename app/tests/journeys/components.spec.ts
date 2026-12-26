import { join } from "node:path";

import { expect } from "@playwright/test";
import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";

import { boxOf, enlargeText, expectSound, test as base, WIDTHS } from "./checks.ts";

const ADDRESS = "http://gallery.invalid/";
/** As strict as the server's, for what a component could break. */
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'none'";

/** Opens the component gallery under the server's content policy. Nothing leaves the test: each file comes from memory. */
const test = base.extend<{ gallery: null }, { files: ReadonlyMap<string, string | Uint8Array> }>({
  files: [
    async ({}, use) => {
      const root = join(import.meta.dirname, "..", "..", "client");
      const built = await build({
        configFile: false, root, logLevel: "warn", plugins: [tailwindcss()],
        build: { write: false, minify: false, modulePreload: false, rolldownOptions: { input: join(root, "gallery.html"), onLog: () => undefined } },
      });
      const outputs = [built].flat().flatMap((one) => "output" in one ? one.output : []);
      await use(new Map(outputs.map((file) => [file.fileName, file.type === "chunk" ? file.code : file.source])));
    },
    { scope: "worker" },
  ],
  gallery: [
    async ({ page, files }, use) => {
      await page.route(`${ADDRESS}**`, async (route) => {
        const name = new URL(route.request().url()).pathname.slice(1);
        const body = files.get(name);
        const contentType = name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css" : "text/javascript";
        await route.fulfill(body === undefined ? { status: 404 } : { body: Buffer.from(body), contentType, headers: { "content-security-policy": POLICY } });
      });
      await page.goto(`${ADDRESS}gallery.html`);
      await expect(page.getByRole("heading", { name: "Shared components" })).toBeVisible();
      await use(null);
    },
    { auto: true },
  ],
});

test("every component is accessible and fits, also with larger text", async ({ page }, { project }) => {
  for (const width of WIDTHS[project.name] ?? []) {
    await page.setViewportSize({ width, height: 800 });
    await expectSound(page, `the gallery at ${String(width)}`);
  }
  await enlargeText(page);
  await expectSound(page, "the gallery with larger text");
});

for (const name of ["dialog", "sheet"] as const) {
  test(`a ${name} keeps the focus inside, stops the page behind it, and gives the focus back`, async ({ page }) => {
    const opener = page.getByRole("button", { name: `Open the ${name}` });
    await opener.click();
    const overlay = page.getByRole("dialog", { name: name === "dialog" ? "Delete the draft?" : "Details" });
    expect(await page.evaluate("document.activeElement.closest('dialog') !== null")).toBe(true);
    await expectSound(page, `an open ${name}`);
    for (let press = 0; press < 5; press++) {
      await page.keyboard.press("Tab");
      // Between its last and its first control the focus may be on the browser itself, and never on the page behind.
      expect(await page.evaluate("document.activeElement === document.body || document.activeElement.closest('dialog') !== null")).toBe(true);
    }
    await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
    await page.keyboard.press("Escape");
    await expect(overlay).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await page.mouse.click(5, 5);
    await expect(overlay).toBeHidden();
    await opener.click();
    await overlay.getByRole("button", { name: "Close" }).click();
    await expect(opener).toBeFocused();
  });
}

test("a popover opens below its button, or above without room below, and closes with Escape, a press outside and a link in it", async ({ page }) => {
  const opener = page.getByRole("button", { name: "Open the popover" });
  const link = page.getByRole("link", { name: "A link inside" });
  const width = page.viewportSize()?.width ?? 0;
  const start = await boxOf(opener, "the button");
  const openWithRoom = async (room: number) => {
    await page.setViewportSize({ width, height: Math.ceil(start.y + start.height) + room });
    await opener.click();
    await expect(opener).toHaveAttribute("aria-expanded", "true");
    return { button: await boxOf(opener, "the button"), panel: await boxOf(page.getByRole("group", { name: "The popover" }), "the panel") };
  };
  const above = await openWithRoom(10);
  expect(above.panel.y + above.panel.height).toBeLessThanOrEqual(above.button.y);
  await page.keyboard.press("Escape");
  const { button, panel } = await openWithRoom(300);
  expect(panel.y).toBeGreaterThanOrEqual(button.y + button.height);
  await expectSound(page, "an open popover");
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await expect(opener).toBeFocused();
  await opener.click();
  await page.mouse.click(5, 5);
  await expect(link).toBeHidden();
  await opener.click();
  await link.click();
  await expect(link).toBeHidden();
});

test("a popover has its content before the browser first draws it", async ({ page }) => {
  const text = await page.evaluate(`(async () => {
    const opener = [...document.querySelectorAll("button")].find((one) => one.textContent === "Open the popover");
    opener.click();
    await new Promise(queueMicrotask);
    return document.querySelector(":popover-open").textContent;
  })()`);
  expect(text).toBe("A link inside");
});

test("a form that is being sent is sent once, keeps its focus, and says how it went", async ({ page }) => {
  const save = page.getByRole("button", { name: "Save" });
  await save.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Sent 1 times")).toBeVisible();
  await expect(save).toBeFocused();
  await expect(save).toHaveAttribute("aria-busy", "true");
  const status = page.getByRole("status").filter({ hasText: /Saving|Saved|Not saved/ });
  await expect(status).toHaveText("Saving");
  await page.getByRole("button", { name: "Let it fail" }).click();
  await expect(status).toHaveText("Not saved. Your text is still here.");
  await save.click();
  await page.getByRole("button", { name: "Let it succeed" }).click();
  await expect(status).toHaveText("Saved");
});

test("a field's hint and error belong to its control", async ({ page }) => {
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("Only you see it. Write a name.");
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveAttribute("aria-invalid", "false");
});

test("the four states of a reply have their own words and shapes, without color", async ({ page }) => {
  const marks = page.getByText(/^(Waiting|Picked up|Done|Outdated)$/).filter({ has: page.locator("[aria-hidden]") });
  await expect(marks).toHaveText(["Waiting", "Picked up", "Done", "Outdated"]);
  const shapes = await Promise.all((await marks.all()).map(async (mark) => {
    const shape = mark.locator("> [aria-hidden]");
    return `${(await shape.getAttribute("class") ?? "").replace(/text-\S+/, "")} ${await shape.innerHTML()}`;
  }));
  expect(new Set(shapes).size).toBe(4);
});

test("nothing moves for a person who asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Open the sheet" }).click();
  expect(await page.evaluate("document.getAnimations().map((one) => one.animationName).filter((name) => name !== 'late')")).toEqual([]);
});
