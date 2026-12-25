import assert from "node:assert/strict";
import { test } from "node:test";

import { keyMeans } from "../../client/hub/keys-model.ts";

const press = { key: "j", repeat: false, isComposing: false, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, defaultPrevented: false };

test("each of the Hub's keys has one meaning, also with Caps Lock on", () => {
  for (const [key, means] of [["j", "next"], ["J", "next"], ["k", "previous"], ["K", "previous"], ["Escape", "close"], ["/", "filters"], ["n", "box"], ["N", "box"]] as const) {
    assert.equal(keyMeans({ ...press, key }), means, key);
  }
  for (const key of ["Enter", "Tab", " ", "ArrowDown", "Process", "?", "х"]) assert.equal(keyMeans({ ...press, key }), null, key);
});

test("no key acts with a modifier held, while a character is composed, or when something else took it", () => {
  for (const held of ["ctrlKey", "altKey", "metaKey", "shiftKey", "isComposing", "defaultPrevented"] as const) {
    for (const key of ["j", "k", "Escape", "/", "n"]) assert.equal(keyMeans({ ...press, key, [held]: true }), null, `${held} ${key}`);
  }
});

test("only moving repeats while a key is held", () => {
  assert.equal(keyMeans({ ...press, repeat: true }), "next");
  assert.equal(keyMeans({ ...press, key: "k", repeat: true }), "previous");
  for (const key of ["Escape", "/", "n"]) assert.equal(keyMeans({ ...press, key, repeat: true }), null, key);
});
