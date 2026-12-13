// Reads the optional root waypoint.json. The key and the file are both optional. Plain JavaScript,
// no dependencies. `sliceFields` is the only key; it becomes the `options.fields` the checker and
// queries take. The file's presence is what skills look for.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const CONFIG_FILE = "waypoint.json";
const KEYS = ["sliceFields"];
const REMOVED = { branchPrefix: "A branch prefix is a personal setting and does not belong in this file: remove the key." };
const FIELD_KEYS = ["pattern"];
/** Fields the format already defines. */
const BUILT_IN = ["Status", "Merge", "Depends on", "Gates"];

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const fail = (message) => ({ error: `${CONFIG_FILE}: ${message}` });
const list = (names) => names.join(", ");

function parseField(name, field) {
  const key = `sliceFields.${name}`;
  if (name === "" || name !== name.trim() || /[*:]/.test(name)) {
    return fail(`${key} is not a usable field name; a name is written as - **Name:** value, so it cannot be empty, start or end with a space, or hold * or :.`);
  }
  if (BUILT_IN.includes(name)) return fail(`${key} is already a built-in field (${list(BUILT_IN)}); configure only extra fields.`);
  if (!isObject(field)) return fail(`${key} must be an object, such as { "pattern": "^[A-Z]\\\\d+$" }.`);
  for (const inner of Object.keys(field)) {
    if (!FIELD_KEYS.includes(inner)) return fail(`${key}.${inner} is not a key. Keys are ${list(FIELD_KEYS)}.`);
  }
  if (field.pattern === undefined) return { field: {}, option: {} };
  if (typeof field.pattern !== "string") return fail(`${key}.pattern must be a string holding a regular expression.`);
  try {
    return { field: { pattern: field.pattern }, option: { pattern: new RegExp(field.pattern) } };
  } catch (error) {
    return fail(`${key}.pattern is not a valid regular expression: ${field.pattern} (${error.message}).`);
  }
}

/** Validates the file's text. Returns `{ config, options }` or `{ error }`; `options` is what the checker takes. */
export function parseConfig(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    return fail(`malformed JSON: ${error.message}`);
  }
  if (!isObject(data)) return fail(`the file must hold one JSON object, such as { "sliceFields": {} }.`);
  for (const key of Object.keys(data)) {
    if (Object.hasOwn(REMOVED, key)) return fail(`${key} is no longer a key. ${REMOVED[key]} Keys are ${list(KEYS)}.`);
    if (!KEYS.includes(key)) return fail(`${key} is not a key. Keys are ${list(KEYS)}.`);
  }
  const sliceFields = data.sliceFields === undefined ? {} : data.sliceFields;
  if (!isObject(sliceFields)) return fail('sliceFields must be an object, such as { "Parity": { "pattern": "^[A-Z]\\\\d+$" } }.');
  const config = { sliceFields: {} };
  const fields = {};
  for (const [name, field] of Object.entries(sliceFields)) {
    const parsed = parseField(name, field);
    if (parsed.error !== undefined) return parsed;
    config.sliceFields[name] = parsed.field;
    fields[name] = parsed.option;
  }
  return { config, options: { fields } };
}

/** Loads `waypoint.json` from `root`. No file means the defaults. */
export function loadConfig(root) {
  let text;
  try {
    text = readFileSync(join(root, CONFIG_FILE), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return parseConfig("{}");
    return fail(`cannot read the file: ${error.message}`);
  }
  return parseConfig(text);
}
