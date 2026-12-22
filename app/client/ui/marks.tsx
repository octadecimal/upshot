import type { Reply } from "../../shared/inbox.ts";
import type { QuotaPool } from "../../shared/quota.ts";

export type Provider = QuotaPool["provider"];

const PROVIDERS: Readonly<Record<Provider, { name: string; color: string; shape: React.ReactNode }>> = {
  claude: { name: "Claude", color: "text-amber", shape: <path d="M8 1.6v12.8M1.6 8h12.8M3.5 3.5l9 9M12.5 3.5l-9 9" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /> },
  codex: { name: "Codex", color: "text-sky", shape: <><circle cx="8" cy="8" fill="none" r="5.6" stroke="currentColor" strokeWidth="1.7" /><circle cx="8" cy="8" fill="currentColor" r="2" /></> },
  antigravity: { name: "Antigravity", color: "text-violet", shape: <path d="M8 1 9.9 6.1 15 8 9.9 9.9 8 15 6.1 9.9 1 8 6.1 6.1z" fill="currentColor" /> },
  other: { name: "Another agent", color: "text-sub", shape: <rect fill="none" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.7" width="10" x="3" y="3" /> },
};

export function providerName(provider: Provider): string {
  return PROVIDERS[provider].name;
}

/** Which provider's agent it is. Each has its own shape. */
export function ProviderMark({ provider }: { provider: Provider }) {
  const { name, color, shape } = PROVIDERS[provider];
  return <svg aria-label={name} className={`inline-block size-3 flex-none phone:size-[0.9375rem] ${color}`} role="img" viewBox="0 0 16 16">{shape}</svg>;
}

export type Stage = "not-started" | "queued" | "unknown" | "failed" | "planning" | "implementation" | "review" | "waiting" | "merged";
const STAGES: Readonly<Record<Stage, { name: string; color: string; look: string }>> = {
  "not-started": { name: "Not started", color: "text-dim", look: "" },
  queued: { name: "Queued", color: "text-sub", look: "border-dashed" },
  unknown: { name: "Unknown", color: "text-dim", look: "" },
  failed: { name: "Failed", color: "text-rose", look: "" },
  planning: { name: "Planning", color: "text-sky", look: "bg-conic from-current from-25% to-transparent to-0%" },
  implementation: { name: "Building", color: "text-mint", look: "bg-conic from-current from-50% to-transparent to-0%" },
  review: { name: "Reviewing", color: "text-violet", look: "bg-conic from-current from-75% to-transparent to-0%" },
  waiting: { name: "Waiting", color: "text-amber", look: "hatched" },
  merged: { name: "Merged", color: "text-merged", look: "bg-current" },
};
const circle = "inline-grid size-3.25 flex-none place-items-center rounded-full border-[1.5px] border-current phone:size-[0.9375rem]";
const tick = <span className="h-[3px] w-1.5 -translate-y-px -rotate-45 border-b-[1.5px] border-l-[1.5px] border-bg" />;

export function stageName(stage: Stage): string {
  return STAGES[stage].name;
}

/** How far a slice is: a circle that fills, stripes while it waits, and a check once it merged. */
export function StageMark({ stage }: { stage: Stage }) {
  const { name, color, look } = STAGES[stage];
  return <span aria-label={name} className={`${circle} ${color} ${look}`} role="img">{stage === "merged" ? tick : null}</span>;
}

const REPLIES: Readonly<Record<Reply["state"], { name: string; color: string; look: string }>> = {
  waiting: { name: "Waiting", color: "text-amber", look: "hatched" },
  "picked-up": { name: "Picked up", color: "text-mint", look: "bg-conic from-current from-50% to-transparent to-0%" },
  done: { name: "Done", color: "text-sub", look: "bg-current" },
  outdated: { name: "Outdated", color: "text-rose", look: "" },
};

/** The state of a reply or a comment, in the same words and shapes everywhere. The shape alone tells the four apart. */
export function ReplyMark({ state }: { state: Reply["state"] }) {
  const { name, color, look } = REPLIES[state];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`}>
      <span aria-hidden="true" className={`${circle} ${look}`}>
        {state === "done" ? tick : null}
        {state === "outdated" ? <span className="h-[1.5px] w-2 -rotate-45 bg-current" /> : null}
      </span>
      {name}
    </span>
  );
}

const LOW = 20;

/** Whether little is left of a limit, in percent. One that is used up is worse than low. */
export function isLow(left: number): boolean {
  return left > 0 && left <= LOW;
}

/** How much of a limit is left, in percent. `null` means that nobody knows, which is not the same as none. */
export function Meter({ label, left, isStale = false, className = "w-8.5" }: { label: string; left: number | null; isStale?: boolean; className?: string }) {
  const size = `block h-1 flex-none overflow-hidden rounded-full phone:h-2 ${className}`;
  if (left === null) return <span aria-label={`${label}: no reading`} className={`${size} border border-dashed border-dim`} role="img" />;
  const value = Math.min(100, Math.max(0, left));
  const color = value <= LOW ? "bg-amber" : "bg-mint";
  return (
    <span aria-label={label} aria-valuemax={100} aria-valuemin={0} aria-valuenow={value} aria-valuetext={`${String(value)}% left`} className={`${size} ${value === 0 ? "bg-rose/45" : "bg-edge-strong"}`} role="meter">
      <span className={`block h-full ${color} ${isStale ? "opacity-45" : ""}`} style={{ width: `${String(value)}%` }} />
    </span>
  );
}

/** Beside a number of running tasks. It rests while nothing runs. */
export function LiveDot({ isLive = true }: { isLive?: boolean }) {
  return <span aria-hidden="true" className={`size-1.75 flex-none rounded-full ${isLive ? "bg-mint motion-safe:animate-live" : "bg-dim"}`} />;
}
