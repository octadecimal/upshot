import assert from "node:assert/strict";
import { test } from "node:test";

import { z } from "zod";

import { Problem } from "../../server/http/index.ts";
import { reasonOf, refusalOf } from "../../server/settings/refusals.ts";

/** What a schema of this app throws for data that the 3.x check let through. Its message is a list in JSON. */
const mismatch = z.object({ scope: z.string() }).safeParse({ scope: 1 }).error;

test("stored data in another form than this app expects is unreadable, in words for a person", () => {
  assert.ok(mismatch !== undefined);
  assert.equal(reasonOf(mismatch), "The file could not be read.");
  assert.equal(reasonOf(new Error("Unknown provider.")), "Unknown provider.");
});

test("only a store's own check is a refusal, and an answer that this app cannot read stays an internal error", () => {
  assert.equal(refusalOf(mismatch), mismatch);
  const refusal = refusalOf(new TypeError("Remaining must be from 0 to 100."));
  assert.ok(refusal instanceof Problem);
  assert.equal(refusal.message, "Remaining must be from 0 to 100.");
});
