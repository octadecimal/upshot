import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { slugify } from "../src/slug.mjs";

describe("slugify", () => {
  it("lowercases and joins words with hyphens", () => {
    assert.equal(slugify("Hello, World!"), "hello-world");
  });

  it("folds accents", () => {
    assert.equal(slugify("Crème brûlée"), "creme-brulee");
  });

  it("trims separators and collapses runs", () => {
    assert.equal(slugify("  --a   b--  "), "a-b");
  });

  it("returns an empty string when nothing is left", () => {
    assert.equal(slugify("***"), "");
  });
});
