import { type ReactNode, useId } from "react";

interface Control {
  id: string;
  className: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

interface FieldProps {
  label: string;
  /** Set where a placeholder and the place say the same, as for a search. A screen reader still reads the label. */
  isLabelHidden?: boolean;
  /** What to write, or what will happen with it. */
  hint?: string | null;
  /** What is wrong with the value, and how to fix it. */
  error?: string | null;
  /** Draws the `input`, `textarea` or `select`, with these props on it. */
  children: (control: Control) => ReactNode;
}

/** A label, a control and what belongs to it. On a phone the text is 16px, so that iOS does not zoom in. */
export function Field({ label, isLabelHidden = false, hint = null, error = null, children }: FieldProps) {
  const id = useId();
  const described = [...(hint === null ? [] : [`${id}-hint`]), ...(error === null ? [] : [`${id}-error`])].join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label className={isLabelHidden ? "sr-only" : "font-semibold text-sub phone:text-sm"} htmlFor={id}>{label}</label>
      {children({ id, className: control, "aria-invalid": error !== null, ...(described === "" ? {} : { "aria-describedby": described }) })}
      {hint === null ? null : <p className="text-xs text-dim phone:text-compact" id={`${id}-hint`}>{hint}</p>}
      {error === null ? null : <p className="text-xs text-rose phone:text-compact" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

const control = `w-full rounded-lg border border-control bg-bg px-3 py-2 text-ink placeholder:text-dim focus:border-mint
  aria-invalid:border-rose disabled:text-dim phone:min-h-12 phone:rounded-xl phone:px-3.5 phone:text-base`;
