import { type ReactNode, useId } from "react";

/** One subject of the page, with the line that says what it is about. */
export function Card({ title, about, aside = null, children }: { title: string; about: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border border-edge bg-surface px-5 pt-4.5 pb-5 phone:px-4">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-base font-bold tracking-tight" id={id}>{title}</h2>
          {aside}
        </div>
        <p className="mt-1 max-w-[90ch] text-sub">{about}</p>
      </header>
      {children}
    </section>
  );
}

const TONES = { good: "border-mint/40 bg-mint/10 text-mint", waiting: "border-amber/40 bg-amber/10 text-amber", plain: "border-edge-strong text-sub" } as const;

/** A word about the state of something. */
export function Tag({ tone, children }: { tone: keyof typeof TONES; children: string }) {
  return <span className={`inline-flex flex-none items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${TONES[tone]}`}>{children}</span>;
}
