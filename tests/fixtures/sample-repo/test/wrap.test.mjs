import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { wrap } from "../src/wrap.mjs";

describe("wrap", () => {
  it("fills each line up to the width", () => {
    assert.deepEqual(wrap("the quick brown fox jumps", 10), ["the quick", "brown fox", "jumps"]);
  });

  it("keeps a word longer than the width on its own line", () => {
    assert.deepEqual(wrap("a extraordinarily b", 5), ["a", "extraordinarily", "b"]);
  });

  it("returns no lines for empty text", () => {
    assert.deepEqual(wrap("   ", 10), []);
  });

  it("rejects a width below one", () => {
    assert.throws(() => wrap("x", 0), RangeError);
  });
});
