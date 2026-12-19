import { type ReactNode, useState } from "react";

import { Button } from "./button.tsx";
import { Icon, type IconName } from "./icon.tsx";

/** Shown only after a short wait, so that a quick answer does not flash. */
export function Loading({ children }: { children: string }) {
  return (
    <p className="flex animate-late items-center justify-center gap-2.5 p-10 text-sub" role="status">
      <span aria-hidden="true" className="size-4 rounded-full border-2 border-dim border-t-transparent motion-safe:animate-spin" />
      {children}
    </p>
  );
}

interface StateProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

/** Nothing to show, with the reason and what would put something here. */
export function EmptyState({ icon, title, children, action = null }: StateProps & { icon: IconName }) {
  return (
    <section className="flex flex-col items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-10 text-center phone:rounded-[1.25rem] phone:py-8">
      <span className="mb-2 grid size-12 place-items-center rounded-full border-2 border-edge-strong text-sub"><Icon className="size-6" name={icon} /></span>
      <h2 className="text-base font-bold tracking-tight phone:text-[1.375rem]">{title}</h2>
      <div className="max-w-[42ch] text-sub phone:text-[0.9375rem]">{children}</div>
      {action === null ? null : <div className="mt-3">{action}</div>}
    </section>
  );
}

/** Something that the person has to know about, such as data that is old. Nothing failed, so it does not interrupt. */
export function Notice({ icon, title, level = 3, children }: Omit<StateProps, "action"> & { icon: IconName; /** 2 directly below a screen's title. */ level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className="w-full rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3">
      <Heading className="flex items-center gap-2 font-semibold text-amber phone:text-base"><Icon name={icon} />{title}</Heading>
      <p className="mt-1 text-ink">{children}</p>
    </section>
  );
}

/** Something went wrong. `children` says what is safe and what to do, and `onRetry` does it again. The button waits for a promise. */
export function ErrorState({ title, children, onRetry }: Omit<StateProps, "action"> & { onRetry?: () => void | Promise<void> }) {
  const [isRetrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    await onRetry?.();
    setRetrying(false);
  };
  return (
    <section className="rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3" role="alert">
      <h2 className="flex items-center gap-2 font-semibold text-rose phone:text-base"><Icon name="warning" />{title}</h2>
      <div className="mt-1 phone:text-[0.9375rem]">{children}</div>
      {onRetry === undefined ? null : <Button className="mt-2.5" pending={isRetrying} onClick={() => { void retry(); }}>Try again</Button>}
    </section>
  );
}

export type SaveState = { state: "idle" | "saving" | "saved" } | { state: "failed"; reason: string };

/** How a save went. It keeps its place while it is empty, so nothing moves when it speaks. */
export function SaveStatus({ save }: { save: SaveState }) {
  return (
    <p className="flex min-h-5 items-center gap-1.5 text-xs phone:text-compact" role="status">
      {save.state === "saving" ? <span className="animate-late text-sub">Saving</span> : null}
      {save.state === "saved" ? <span className="inline-flex items-center gap-1 text-mint"><Icon name="check" />Saved</span> : null}
      {save.state === "failed" ? <span className="inline-flex items-center gap-1 text-rose"><Icon name="warning" />{save.reason}</span> : null}
    </p>
  );
}
