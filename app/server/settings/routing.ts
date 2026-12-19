import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { type RoutingAnswer, type RoutingValues, routingValuesSchema } from "../../shared/settings.ts";
import { canonicalPath, parseRoutingPreferences } from "../library/index.ts";
import { removeFile, replace } from "../private-folder/index.ts";
import { ChangedElsewhere, reasonOf, UnsafePath } from "./refusals.ts";

const ONLY_THE_OWNER = 0o077;
const isWindows = process.platform === "win32";
const objectSchema = z.record(z.string(), z.unknown());
type Raw = z.infer<typeof objectSchema>;

/** The person's own routing preferences, in `~/.upshot-routing/preferences.json`. Routing reads that file itself, and so does 3.x. */
export class RoutingSettings {
  readonly #folder: string;
  readonly #file: string;

  constructor(home: string) {
    this.#folder = join(canonicalPath(home), ".upshot-routing");
    this.#file = join(this.#folder, "preferences.json");
  }

  read(): RoutingAnswer {
    let text: string | null;
    try {
      text = this.#readText();
    } catch (error) {
      return { values: valuesOf({}), exists: true, revision: null, problem: reasonOf(error) };
    }
    const revision = revisionOf(text);
    if (text === null) return { values: valuesOf({}), exists: false, revision, problem: null };
    let raw: unknown;
    try {
      raw = parseJson(text);
      parseRoutingPreferences(raw, "personal");
      return { values: valuesOf(raw), exists: true, revision, problem: null };
    } catch (error) {
      // What can be read of it is shown, so that the person can correct it here.
      return { values: valuesOf(raw), exists: true, revision, problem: raw === undefined ? "The file is not valid JSON. Saving replaces it." : reasonOf(error) };
    }
  }

  /** Checks what a save would write, and writes nothing. */
  check(values: RoutingValues): void {
    parseRoutingPreferences(merged(this.#readRaw(), values), "personal");
  }

  save(values: RoutingValues, revision: string | null): RoutingAnswer {
    this.#checkRevision(revision);
    const preferences = merged(this.#readRaw(), values);
    parseRoutingPreferences(preferences, "personal");
    this.#write(`${JSON.stringify(preferences, null, 2)}\n`);
    return this.read();
  }

  /** Deletes the file, so that only project files and defaults count. */
  clear(revision: string | null): RoutingAnswer {
    this.#checkRevision(revision);
    removeFile(this.#file);
    return this.read();
  }

  #checkRevision(revision: string | null): void {
    if (revisionOf(this.#readText()) !== revision) throw new ChangedElsewhere();
  }

  #readText(): string | null {
    const folder = fs.lstatSync(this.#folder, { throwIfNoEntry: false });
    if (folder === undefined) return null;
    if (!folder.isDirectory()) throw new UnsafePath();
    const file = fs.lstatSync(this.#file, { throwIfNoEntry: false });
    if (file === undefined) return null;
    if (!file.isFile() || file.nlink !== 1) throw new UnsafePath();
    return fs.readFileSync(this.#file, "utf8");
  }

  #readRaw(): Raw {
    try {
      return objectSchema.parse(parseJson(this.#readText() ?? "{}"));
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof z.ZodError) return {};
      throw error;
    }
  }

  #write(text: string): void {
    fs.mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
    if (!isWindows && (fs.lstatSync(this.#folder).mode & ONLY_THE_OWNER) !== 0) fs.chmodSync(this.#folder, 0o700);
    const pending = `${this.#file}.${randomUUID()}.tmp`;
    try {
      fs.writeFileSync(pending, text, { mode: 0o600, flag: "wx" });
      replace(pending, this.#file);
    } finally {
      removeFile(pending);
    }
  }
}

/** Puts what the page knows into what the file has. Anything else in the file stays, also inside `limits` and `override`. */
export function merged(raw: Raw, { strategy, pin, allow, prefer, allowMetered, maxCost, override }: RoutingValues): Raw {
  return changed(raw, {
    version: 1, strategy, pin, allow, prefer,
    limits: filled(changed(inner(raw["limits"]), { allowMetered, maxCost })),
    override: override === null ? null : changed(inner(raw["override"]), override),
  });
}

/** A change to null takes the field away. */
function changed(raw: Raw, changes: Raw): Raw {
  return Object.fromEntries(Object.entries({ ...raw, ...changes }).filter(([name]) => changes[name] !== null));
}

function filled(raw: Raw): Raw | null {
  return Object.keys(raw).length === 0 ? null : raw;
}

function inner(value: unknown): Raw {
  return objectSchema.safeParse(value).data ?? {};
}

/** The fields that the page knows. One that has an impossible form is left out, and the file's problem says so. */
function valuesOf(value: unknown): RoutingValues {
  const raw = inner(value);
  const limits = inner(raw["limits"]);
  const { shape } = routingValuesSchema;
  const rulesOf = (from: Raw) => ({
    strategy: shape.strategy.safeParse(from["strategy"]).data ?? null, pin: jsonOf(from["pin"]), allow: jsonOf(from["allow"]), prefer: jsonOf(from["prefer"]),
  });
  const override = objectSchema.safeParse(raw["override"]).data;
  return {
    ...rulesOf(raw),
    allowMetered: shape.allowMetered.safeParse(limits["allowMetered"]).data ?? null,
    maxCost: shape.maxCost.safeParse(limits["maxCost"]).data ?? null,
    override: override === undefined ? null : { ...rulesOf(override), expiresAt: z.string().safeParse(override["expiresAt"]).data ?? null },
  };
}

function jsonOf(value: unknown): RoutingValues["pin"] {
  return z.json().safeParse(value).data ?? null;
}

function parseJson(text: string): unknown {
  return JSON.parse(text.replace(/^\uFEFF/, ""));
}

function revisionOf(text: string | null): string | null {
  return text === null ? null : createHash("sha256").update(text).digest("hex");
}
