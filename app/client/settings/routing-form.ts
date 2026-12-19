import { z } from "zod";

import type { RoutingValues } from "../../shared/settings.ts";

/** The routing preferences as the person types them. An empty text or null means that the file says nothing about it. */
export interface RoutingForm {
  strategy: string | null;
  pin: string;
  allow: string;
  prefer: string;
  allowMetered: boolean | null;
  maxCost: string;
  currency: string;
  timedStrategy: string | null;
  timedPin: string;
  timedAllow: string;
  timedPrefer: string;
  expiresAt: string;
}
type RuleField = "pin" | "allow" | "prefer" | "timedPin" | "timedAllow" | "timedPrefer";
export interface FormProblem {
  field: RuleField;
  problem: string;
}
type Json = RoutingValues["pin"];

export function formOf({ strategy, pin, allow, prefer, allowMetered, maxCost, override }: RoutingValues): RoutingForm {
  return {
    strategy, pin: ruleText(pin), allow: rulesText(allow), prefer: rulesText(prefer), allowMetered,
    maxCost: maxCost === null ? "" : String(maxCost.amount), currency: maxCost?.currency ?? "USD",
    timedStrategy: override?.strategy ?? null, timedPin: ruleText(override?.pin ?? null), timedAllow: rulesText(override?.allow ?? null),
    timedPrefer: rulesText(override?.prefer ?? null), expiresAt: override?.expiresAt ?? "",
  };
}

/** What the form says, for the server to check. Here only broken JSON is wrong, because the server knows the rules. */
export function valuesOf(form: RoutingForm): { values: RoutingValues } | FormProblem {
  try {
    const timed = {
      strategy: form.timedStrategy, pin: readField("timedPin", form.timedPin, readRule), allow: readField("timedAllow", form.timedAllow, readRules),
      prefer: readField("timedPrefer", form.timedPrefer, readRules), expiresAt: form.expiresAt.trim() === "" ? null : form.expiresAt.trim(),
    };
    const amount = form.maxCost.trim();
    return {
      values: {
        strategy: form.strategy, pin: readField("pin", form.pin, readRule), allow: readField("allow", form.allow, readRules), prefer: readField("prefer", form.prefer, readRules),
        allowMetered: form.allowMetered,
        maxCost: amount === "" ? null : { amount: Number.isFinite(Number(amount)) ? Number(amount) : amount, currency: form.currency.trim().toUpperCase() },
        override: Object.values(timed).every((value) => value === null) ? null : timed,
      },
    };
  } catch (error) {
    if (error instanceof BadField) return { field: error.field, problem: "This starts like JSON, and is not valid JSON." };
    throw error;
  }
}

class BadField extends Error {
  readonly field: RuleField;

  constructor(field: RuleField) {
    super();
    this.field = field;
  }
}

function readField(field: RuleField, text: string, read: (text: string) => Json): Json {
  try {
    return text.trim() === "" ? null : read(text.trim());
  } catch {
    throw new BadField(field);
  }
}

/** `host=codex, modelId=x`, or JSON. */
function readRule(text: string): Json {
  if (/^[[{"]/.test(text)) return z.json().parse(JSON.parse(text));
  return Object.fromEntries(text.split(",").map((pair) => pair.trim()).filter((pair) => pair !== "").map((pair) => {
    const [name = "", ...value] = pair.split("=");
    return [name.trim(), value.join("=").trim()];
  }));
}

/** One rule on each line, or a JSON array. */
function readRules(text: string): Json {
  if (/^[["]/.test(text)) return z.json().parse(JSON.parse(text));
  return text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "").map(readRule);
}

const pairsSchema = z.record(z.string(), z.string());

/** The short form of a rule, unless only JSON says the same. */
function ruleText(value: Json): string {
  if (value === null) return "";
  const pairs = pairsSchema.safeParse(value).data;
  const text = pairs === undefined ? "" : Object.entries(pairs).map(([name, one]) => `${name}=${one}`).join(", ");
  return text !== "" && isSame(text, readRule, value) ? text : JSON.stringify(value);
}

function rulesText(value: Json): string {
  if (value === null) return "";
  const text = Array.isArray(value) ? value.map(ruleText).join("\n") : "";
  return text !== "" && isSame(text, readRules, value) ? text : JSON.stringify(value);
}

function isSame(text: string, read: (text: string) => Json, value: Json): boolean {
  try {
    return JSON.stringify(read(text)) === JSON.stringify(value);
  } catch {
    return false;
  }
}
