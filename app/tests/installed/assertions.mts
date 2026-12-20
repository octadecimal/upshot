import assert from "node:assert/strict";

export function present<T>(value: T | undefined | null): T {
  assert.ok(value !== undefined && value !== null, "Expected a value");
  return value;
}

export function field(value: unknown, name: PropertyKey, ...path: PropertyKey[]): unknown {
  let current = value;
  for (const key of [name, ...path]) {
    assert.ok(typeof current === "object" && current !== null, `Expected an object at ${String(key)}`);
    current = Reflect.get(current, key);
  }
  return current;
}

export function list(value: unknown): unknown[] {
  assert.ok(Array.isArray(value), "Expected an array");
  return value;
}

export function textValue(value: unknown): string {
  if (typeof value !== "string") throw new TypeError("Expected a string");
  return value;
}

export function numberValue(value: unknown): number {
  if (typeof value !== "number") throw new TypeError("Expected a number");
  return value;
}

export function invoke(value: unknown, name: PropertyKey, ...args: unknown[]): unknown {
  const fn = field(value, name);
  if (typeof fn !== "function") throw new TypeError("Expected a callable export");
  const result: unknown = Reflect.apply(fn, value, args);
  return result;
}

export function decode(value: string): unknown {
  const result: unknown = JSON.parse(value);
  return result;
}


export function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  const entries: [string, unknown][] = Object.entries(value);
  return Object.fromEntries(entries);
}
