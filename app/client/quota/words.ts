import { type QuotaPool, type QuotaWindow, windowName } from "../../shared/quota.ts";
import { clockTime, longDuration } from "../ui/index.ts";
import { amount, limitOf } from "./pools.ts";

/** When a limit resets, or why its number may be wrong. It starts in lower case, for the middle of a line. */
export function noteOn(window: QuotaWindow, now: number): string {
  const { remaining, reserved, stale, observedAt, resetAt } = window;
  if (remaining === null) return hasReset(window, now) && resetAt !== null ? `reset at ${clockTime(Date.parse(resetAt), now)}, no reading since` : "no reading yet";
  if (stale) return `${observedAt === null ? "read at an unknown time" : readAge(observedAt, now)}, may have changed`;
  const held = reserved !== null && reserved > 0 ? `. Running tasks hold ${amount(reserved, window)}` : "";
  return `${remaining === 0 ? "used up, " : ""}${resetOf(window, now)}${held}`;
}

export function resetOf(window: QuotaWindow, now: number): string {
  const { resetAt } = window;
  if (resetAt === null) return "reset time not known";
  const clock = clockTime(Date.parse(resetAt), now);
  // The server marks such a reading as old. It says nothing while it is away.
  return hasReset(window, now) ? `was due to reset at ${clock}` : `resets in ${longDuration(Date.parse(resetAt) - now)} (${clock})`;
}

function hasReset({ resetAt }: QuotaWindow, now: number): boolean {
  return resetAt !== null && Date.parse(resetAt) <= now;
}

export function readAge(time: string, now: number): string {
  return `read ${longDuration(now - Date.parse(time))} ago`;
}

export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What is left of a limit once running tasks have what they hold. Null means that nobody knows. */
function roomIn({ available, remaining }: QuotaWindow): number | null {
  return available ?? remaining;
}

/** Why a pool cannot run although one of its limits shows something left. Null when the limits say it themselves. */
export function whyEmpty(pool: QuotaPool, now: number): string | null {
  const { state, window } = limitOf(pool);
  if (state !== "empty" || window === null) return null;
  const name = windowName(window.window);
  const end = hasReset(window, now) || window.resetAt === null ? "resets" : `resets in ${longDuration(Date.parse(window.resetAt) - now)}`;
  if ((window.remaining ?? 0) > 0) return `Running tasks hold all that is left of the ${name}. This pool can't run another task until one of them ends or the ${name} ${end}.`;
  const other = pool.windows.find((one) => one !== window && (roomIn(one) ?? 0) > 0);
  return other === undefined ? null : `The ${windowName(other.window)} has room, but the ${name} is used up. This pool can't run tasks until the ${name} ${end}.`;
}

/** Names the limit that binds, when it resets, and what the other limits have. */
export function bindingNote(pool: QuotaPool, now: number): string {
  const { state, window } = limitOf(pool);
  if (window === null) return "No reading yet";
  const name = capitalized(windowName(window.window));
  const others = pool.windows.filter((one) => one !== window).map((one) => {
    if (one.remaining === null) return `${windowName(one.window)} has no reading`;
    return `${windowName(one.window)} ${amount(one.remaining, one)}${state === "empty" && one.remaining > 0 ? " does not help" : ""}`;
  });
  if (state === "empty") return [`${name} ${(window.remaining ?? 0) > 0 ? "held by running tasks" : "used up"}`, ...others, resetOf(window, now)].join(" · ");
  const isKnown = window.remaining !== null;
  return [isKnown && others.length > 0 ? `${name} binds` : name, isKnown && !window.stale ? resetOf(window, now) : noteOn(window, now), ...others].join(" · ");
}
