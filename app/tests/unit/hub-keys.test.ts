import assert from "node:assert/strict";
import { test } from "node:test";

import { keyMeans, readHubKeys, writeHubKeys } from "../../client/hub/keys-model.ts";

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

test("the letter keys can be turned off, which is kept in the browser and leaves Esc", () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  assert.equal(readHubKeys(storage), true);
  writeHubKeys(false, storage);
  assert.equal(readHubKeys(storage), false);
  // Sign-out removes what starts with "upshot.", so the choice must.
  assert.ok([...values.keys()].every((key) => key.startsWith("upshot.")));
  writeHubKeys(true, storage);
  assert.equal(readHubKeys(storage), true);

  const refused = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(readHubKeys(refused), true);
  assert.doesNotThrow(() => { writeHubKeys(false, refused); });

  for (const key of ["j", "k", "/", "n"]) assert.equal(keyMeans({ ...press, key }, false), null, key);
  assert.equal(keyMeans({ ...press, key: "Escape" }, false), "close");
});
