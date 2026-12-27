import { expect } from "@playwright/test";

import { idOf } from "../../demo/project.ts";
import { opened } from "./built-server.ts";
import { test } from "./demo-site.ts";

const repository = idOf(0xa6);
test.use({ scenario: "combined" });

const place = `project=${repository}`;

test("Lantern groups projects, keeps their addresses across views and follows a dependency @smoke", async ({ page, demo }, info) => {
  test.skip(info.project.name !== "desktop", "Desktop project picker");
  await page.goto(demo.link());
  await opened(page);
  const main = page.getByRole("main");
  const lantern = main.getByRole("list", { name: "Lantern", exact: true });
  await expect(lantern.getByRole("link", { name: "Beacon", exact: true })).toBeVisible();
  await expect(lantern).toContainText("At least 1 running");
  await expect(lantern).toContainText("Running tasks not known");
  await expect(lantern.getByRole("link", { name: "Not in a project" })).toHaveAttribute("href", /area=$/);

  await page.getByRole("button", { name: /All projects/ }).click();
  const picker = page.getByRole("group", { name: "Choose a project" });
  await picker.getByRole("link", { name: "Beacon", exact: true }).click();
  await expect(page).toHaveURL(/area=Beacon/);
  const views = page.getByRole("navigation", { name: "Views" });
  for (const name of ["Plan", "List", "Board", "Graph", "Timeline", "Hub"]) {
    await views.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(/area=Beacon/);
    if (name !== "Hub") {
      await expect(main.getByText("Tide charts", { exact: true })).toHaveCount(0);
      const links = await main.locator(`a[href*="${place}"]`).all();
      for (const link of links) await expect(link).toHaveAttribute("href", /[?&]area=(?:Beacon|Shared|Tidewater|Quarry|)(?:&|#|$)/);
    }
  }
  await expect(page.getByText("Showing the whole repository’s Hub for Lantern.")).toBeVisible();
  await views.getByRole("link", { name: "List", exact: true }).click();
  await main.locator('a[data-slice="beacon-map-layers/4"]').first().click();
  const dependency = main.getByRole("link", { name: /shared-parts\/3.*Shared/ });
  await expect(dependency).toHaveAttribute("href", /area=Shared/);
  await dependency.click();
  await expect(page).toHaveURL(/area=Shared/);
  await page.goBack();
  await expect(page).toHaveURL(/area=Beacon/);

  await page.getByRole("button", { name: /running/i }).click();
  await page.getByRole("link", { name: "Open Running" }).click();
  await expect(page).toHaveURL(/running\?.*area=Beacon/);
  await expect(main.getByText("Check the repository setup")).toHaveCount(0);
  const attention = page.getByRole("link", { name: /need you|Nothing needs you/i }).first();
  await attention.click();
  await expect(page).toHaveURL(/needs-you\?.*area=Beacon/);
});

test("project addresses fall back honestly and correct a cross-project slice @smoke", async ({ page, demo }, info) => {
  await page.goto(demo.link());
  await opened(page);
  const go = (path: string) => page.goto(new URL(path, demo.address).href);
  await go(`/list?${place}&area=Beacon`);
  if (info.project.name === "phone") {
    await expect(page.getByText(/Showing the whole repository, Lantern/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tide charts" })).toBeVisible();
    return;
  }
  await go(`/list?${place}&area=Moved`);
  await expect(page.getByText("Moved is unavailable. Showing the whole repository, Lantern.")).toBeVisible();
  await go(`/list?${place}&area=Beacon&slice=shared-parts%2F3`);
  await expect(page).toHaveURL(/area=Shared/);
  await expect(page.getByRole("heading", { name: "Color scales" })).toBeVisible();
  await go(`/list?${place}&area=&show=merged`);
  await expect(page.getByRole("heading", { name: "Repository scripts" })).toBeVisible();
});
