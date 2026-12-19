import type { ComponentProps } from "react";

import { Icon, type IconName } from "./icon.tsx";

const TONES = {
  primary: "border-mint bg-mint text-on-fill hover:brightness-110",
  secondary: "border-edge-strong bg-panel text-ink hover:bg-elev",
  quiet: "border-transparent text-mint hover:bg-hover",
  danger: "border-rose bg-transparent text-rose hover:bg-rose/10",
} as const;
type Tone = keyof typeof TONES;

/** The look of a button, for a link that stands where a button would. */
export function buttonClass(tone: Tone = "secondary"): string {
  return `inline-flex min-h-8 items-center justify-center gap-2 rounded-lg border px-3 text-center font-semibold
    phone:min-h-12 phone:rounded-xl phone:px-4 disabled:border-edge disabled:bg-panel disabled:text-dim aria-disabled:cursor-default ${TONES[tone]}`;
}

interface ButtonProps extends ComponentProps<"button"> {
  tone?: Tone;
  /** Set while the press is being carried out. The button keeps its size and focus, and ignores another press. */
  pending?: boolean;
}

export function Button({ tone = "secondary", pending = false, className = "", children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      aria-busy={pending}
      aria-disabled={pending}
      className={`relative ${buttonClass(tone)} ${className}`}
      onClick={(event) => {
        // This also stops a form from being sent twice.
        if (pending) event.preventDefault();
        else onClick?.(event);
      }}
    >
      <span className={`inline-flex items-center gap-2 ${pending ? "opacity-40" : ""}`}>{children}</span>
      {pending ? <span aria-hidden="true" className="absolute size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" /> : null}
    </button>
  );
}

export const iconButtonClass = `inline-grid size-7 flex-none place-items-center rounded-md text-sub hover:bg-hover hover:text-ink
  aria-[current=page]:bg-mint/10 aria-[current=page]:text-mint phone:size-11 phone:rounded-xl`;

export function IconButton({ icon, label, className = "", ...rest }: { icon: IconName; label: string } & ComponentProps<"button">) {
  return (
    <button type="button" {...rest} aria-label={label} className={`${iconButtonClass} ${className}`} title={label}>
      <Icon className="size-4 phone:size-5.5" name={icon} />
    </button>
  );
}
