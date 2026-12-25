import { join } from "node:path";

import { chromium } from "@playwright/test";

import { idOf } from "../demo/project.ts";
import { Installation, opened } from "./journeys/built-server.ts";

/** Take the seven documentation images from the built demo, always in a new home. */
const screens = [
  ["overview", "plans"],
  ["project", "timeline"],
  ["board", "board"],
  ["graph", "graph"],
  ["insights", "insights"],
  ["settings", "settings"],
  // Last, because it turns on the demo's T3 actions, which act only on invented threads.
  ["hub", "hub"],
] as const;
const destination = join(import.meta.dirname, "../../assets/readme");
const installation = new Installation();
try {
  const { stdout, stderr } = await installation.next(["--demo", "--no-open"]);
  const link = /^http:\/\/127\.0\.0\.1:\d+\/#ticket=\S+$/m.exec(stdout)?.[0];
  if (!link) throw new Error(stderr || "No demo link");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC", reducedMotion: "reduce" });
    await page.goto(link);
    await opened(page);
    for (const [name, screen] of screens) {
      const url = new URL(`/${screen}`, link);
      if (screen === "board" || screen === "graph" || screen === "timeline" || screen === "hub") {
        url.searchParams.set("project", idOf(0xa1));
        if (screen === "timeline") url.searchParams.set("slice", "sync/3");
        else url.searchParams.set("plan", "sync.md");
      }
      await page.goto(url.href);
      await opened(page);
      switch (screen) {
        case "insights": await page.getByRole("region", { name: "Learning results" }).waitFor(); break;
        case "settings": await page.getByText("Default view", { exact: true }).waitFor(); break;
        case "plans": await page.getByText("Models at work", { exact: true }).waitFor(); break;
        case "board": case "graph": case "timeline": await page.locator("main").getByText(/Merge rules for records/).first().waitFor(); break;
        case "hub": {
          await page.getByRole("button", { name: "Turn on T3 actions" }).click();
          await page.getByText("A weekly digest of what merged").waitFor();
          await page.getByRole("list", { name: "Wave 4" }).waitFor();
          // The threads above the open plan and all its waves fit in one picture from here.
          const today = await page.getByRole("heading", { name: "Today" }).boundingBox();
          if (!today) throw new Error("No Today heading");
          await page.evaluate(`window.scrollBy(0, ${String(today.y - 72)})`);
          // Away from the rows, so that none shows as hovered.
          await page.mouse.move(0, 0);
          break;
        }
      }
      await page.evaluate("document.fonts.ready");
      await page.screenshot({ path: join(destination, `atlas-${name}.png`), animations: "disabled" });
    }
  } finally {
    await browser.close();
  }
} finally {
  const stopped = await installation.next(["--demo", "stop"]);
  await installation.remove();
  if (stopped.code !== 0) throw new Error(stopped.stderr);
}
