import assert from "node:assert/strict";

export function present<T>(value: T): NonNullable<T> {
  assert.ok(value != null, "Expected a value in the test fixture");
  return value;
}
