import type { QuotaPool, QuotaSection } from "../shared/quota.ts";
import type { DevicesSection } from "../shared/server.ts";
import type { Minutes } from "./describe.ts";
import { idOf, timeAt } from "./project.ts";

const HOUR = 60;
const DAY = 24 * HOUR;

interface DemoWindow {
  window: "session" | "weekly";
  left: number | null;
  resets?: Minutes;
  /** How old the reading is, when that is too old to trust. */
  staleFor?: Minutes;
}

function pool(now: number, id: string, provider: QuotaPool["provider"], name: string, windows: readonly DemoWindow[]): QuotaPool {
  const at = timeAt(now);
  return {
    id, provider, name, subscription: provider === "claude" ? "Max" : null,
    windows: windows.map(({ window, left, resets, staleFor }) => ({
      window, remaining: left, reserved: null, available: left, unit: left === null ? null : "percent",
      observedAt: left === null ? null : at(-(staleFor ?? 4)), resetAt: resets === undefined ? null : at(resets), stale: staleFor !== undefined,
    })),
  };
}

/** The phone study's readings: one is low, one used up, one old and one missing. */
export function phoneQuota(now: number): QuotaSection {
  const monday = 2 * DAY + 8 * HOUR + 58;
  return {
    coverage: "partial",
    pools: [
      pool(now, "claude", "claude", "All models", [{ window: "session", left: 78, resets: 2 * HOUR + 10 }, { window: "weekly", left: 41, resets: monday }]),
      pool(now, "claude-opus", "claude", "Opus only", [{ window: "weekly", left: 12, resets: monday }]),
      pool(now, "codex", "codex", "All models", [{ window: "weekly", left: 64, resets: 3 * DAY + 3 * HOUR + 58 }]),
      pool(now, "antigravity-a", "antigravity", "Group A: Pro models", [{ window: "session", left: 100, resets: 3 * HOUR + 5 }, { window: "weekly", left: 0, resets: DAY + 6 * HOUR + 8 }]),
      pool(now, "antigravity-b", "antigravity", "Group B: Fast models", [{ window: "session", left: 55, resets: HOUR + 20, staleFor: 52 }, { window: "weekly", left: null }]),
    ],
  };
}

/** The Timeline study's readings. Codex's reader has trouble, and Antigravity's was never turned on. */
export function timelineQuota(now: number): QuotaSection {
  return {
    coverage: "partial",
    pools: [
      pool(now, "claude", "claude", "All models", [{ window: "session", left: 62, resets: 2 * HOUR + 22 }, { window: "weekly", left: 81, resets: 4 * DAY }]),
      pool(now, "codex", "codex", "All models", [{ window: "session", left: 36, resets: 3 * HOUR, staleFor: 47 }]),
      pool(now, "antigravity-a", "antigravity", "Group A: Pro models", []),
    ],
    readers: [
      { provider: "codex", state: "on", problem: "too-slow", needs: null, triedAt: timeAt(now)(-1), readAt: timeAt(now)(-47) },
      { provider: "claude", state: "on", problem: null, needs: null, triedAt: timeAt(now)(-1), readAt: timeAt(now)(-1) },
      { provider: "antigravity", state: "off", problem: null, needs: null, triedAt: null, readAt: null },
    ],
  };
}

export function pairedDevices(now: number): DevicesSection {
  const at = timeAt(now);
  return {
    devices: [
      { id: idOf(0xd1), name: "Pocket phone", kind: "phone", pairedAt: at(-7 * DAY), seenAt: at(0) },
      { id: idOf(0xd2), name: "Kitchen tablet", kind: "tablet", pairedAt: at(-16 * DAY), seenAt: at(-17 * HOUR - 18) },
      { id: idOf(0xd3), name: "Old phone", kind: "phone", pairedAt: at(-31 * DAY), seenAt: at(-22 * DAY) },
    ],
  };
}
