import { providerOf } from "../../shared/timeline/index.ts";
import type { Provider } from "../ui/index.ts";

const HOSTS: ReadonlyMap<string, string> = new Map([["claude-code", "Claude Code"], ["codex", "Codex"], ["antigravity", "Antigravity"]]);
const ROLES: ReadonlyMap<string, string> = new Map([
  ["planner", "Planner"], ["planner.deep", "Deep planner"], ["worker.narrow", "Narrow worker"], ["worker.routine", "Routine worker"], ["worker.difficult", "Difficult worker"],
]);
/** The order in which the hosts and their roles are listed. Others come after them. */
export const HOST_ORDER = [...HOSTS.keys()];
export const ROLE_ORDER = [...ROLES.keys()];

export function capitalized(text: string): string {
  return `${text.slice(0, 1).toUpperCase()}${text.slice(1)}`;
}

/** Whose model it is, by its name. */
export function modelProvider(model: string): Provider {
  return providerOf({ poolIds: [], harness: null, subscription: null, model, source: null });
}

export function hostName(host: string): string {
  return HOSTS.get(host) ?? host;
}

export function roleName(key: string): string {
  return ROLES.get(key) ?? key;
}
