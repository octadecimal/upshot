import { expect, test } from "@playwright/test";

test("trial: a journey that fails @smoke", () => {
  expect("fails").toBe("on purpose");
});
