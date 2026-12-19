import type { Provider } from "../ui/index.ts";

const HOSTS: Readonly<Record<string, string>> = { "claude-code": "Claude Code", codex: "Codex", antigravity: "Antigravity" };
const ROLES: Readonly<Record<string, string>> = {
  planner: "Planner", "planner.deep": "Deep planner", "worker.narrow": "Narrow worker", "worker.routine": "Routine worker", "worker.difficult": "Difficult worker",
};
/** The order in which the hosts and their roles are listed. Others come after them. */
export const HOST_ORDER = Object.keys(HOSTS);
export const ROLE_ORDER = Object.keys(ROLES);

/** Families that the profiles name in small letters. */
const FAMILIES = new Set(["opus", "sonnet", "haiku", "fable", "astra", "terra", "luna", "sol", "neon", "hydrogen", "carbon", "gemini", "claude", "codex"]);

const PREFIX = /^(?:openai|anthropic|google|codex|claude|antigravity):/i;
const PROVIDERS: readonly (readonly [Provider, RegExp])[] = [
  ["codex", /\b(?:codex|openai|chatgpt|astra|terra|luna|sol)\b|gpt[-_ ]?\d/i],
  ["claude", /\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b/i],
  ["antigravity", /\b(?:antigravity|gemini|google|neon|hydrogen|carbon)\b/i],
];

/** A model's name for people: `anthropic:claude-opus-5-5-20261101` is "Claude Opus 5.5". */
export function modelName(revision: string): string {
  const name = revision.trim().replace(PREFIX, "");
  if (name === "") return "Unknown model";
  if (!/[-_]/.test(name)) return FAMILIES.has(name) ? capitalized(name) : name;
  return name.replace(/[-_]\d{8}$/, "").replaceAll("_", "-")
    .replace(/(\d)-(?=\d)/g, "$1.")
    .replace(/\bgpt-(?=\d)/gi, "GPT_")
    .split("-").filter((word) => word !== "")
    .map((word) => word.startsWith("GPT_") ? word.replace("_", "-") : word === "gpt" ? "GPT" : capitalized(word))
    .join(" ");
}

export function capitalized(text: string): string {
  return `${text.slice(0, 1).toUpperCase()}${text.slice(1)}`;
}

/** Whose model it is, by its name. */
export function modelProvider(revision: string): Provider {
  return PROVIDERS.find(([, pattern]) => pattern.test(revision))?.[0] ?? "other";
}

export function hostName(host: string): string {
  return HOSTS[host] ?? host;
}

export function roleName(key: string): string {
  return ROLES[key] ?? key;
}
