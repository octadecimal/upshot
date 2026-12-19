import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test as base } from "@playwright/test";

/** The widths of a phone and of a desktop that the design shows. */
export const WIDTHS: Readonly<Record<string, readonly number[]>> = { phone: [360, 390, 430], desktop: [1100, 1440] };

/** A test that fails when the page reports an error, such as something that the content policy blocked. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      page.on("pageerror", (error) => { problems.push(error.message); });
      await use(problems);
      expect(problems, "errors that the page reported").toEqual([]);
    },
    { auto: true },
  ],
});

/** Fails on an accessibility violation, and on anything wider than the page. */
export async function expectSound(page: Page, where: string): Promise<void> {
  // A part that appears late is half transparent until then, which would count as low contrast.
  // One that goes away before that, such as a notice that something loads, never finishes.
  await page.evaluate("Promise.allSettled(document.getAnimations().filter((one) => one.effect.getComputedTiming().iterations === 1).map((one) => one.finished))");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]), where).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"), `${where} scrolls sideways`).toBeLessThanOrEqual(0);
}

/** Where a control is. One that is gone or hidden has no place, which is not the same as a size of 0. */
export async function boxOf(control: Locator, where: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await control.boundingBox();
  if (box === null) throw new Error(`${where}: the control is gone or hidden, so it has no size.`);
  return box;
}

/** Text at 125%, as a person sets it in the browser or the phone. */
export async function enlargeText(page: Page): Promise<void> {
  await page.evaluate("document.documentElement.style.fontSize = '125%'");
}
