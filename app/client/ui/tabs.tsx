import type { ReactNode } from "react";
import { Link } from "react-router";

interface TabsProps {
  label: string;
  children: ReactNode;
  className?: string;
}

const frame = "inline-flex gap-px rounded-[0.5625rem] border border-edge bg-bg p-0.5 phone:flex phone:rounded-xl phone:bg-surface";
const tab = `inline-flex min-h-6.5 items-center justify-center gap-1 whitespace-nowrap rounded-[0.4375rem] px-3 font-medium text-sub hover:bg-hover hover:text-ink
  compact:px-2 phone:min-h-11 phone:flex-1 phone:rounded-[0.5625rem] phone:px-1.5 phone:text-sm`;
const current = `aria-[current=page]:bg-mint/12 aria-[current=page]:font-semibold aria-[current=page]:text-mint aria-[current=page]:inset-ring aria-[current=page]:inset-ring-mint/30
  phone:aria-[current=page]:bg-elev phone:aria-[current=page]:text-ink phone:aria-[current=page]:inset-ring-edge-strong`;

/** Tabs that each have an address. */
export function Tabs({ label, children, className = "" }: TabsProps) {
  return <nav aria-label={label} className={`${frame} ${className}`}>{children}</nav>;
}

export function Tab({ to, isCurrent, children, description, state }: {
  to: string; isCurrent: boolean; children: ReactNode; description?: string | undefined; state?: unknown;
}) {
  return <Link aria-current={isCurrent ? "page" : undefined} aria-description={description} className={`${tab} ${current}`} to={to} state={state}>{children}</Link>;
}

/** A choice inside one screen, such as a range of time. */
export function Choice<Value extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: Value; label: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <div aria-label={label} className={`${frame} max-w-full flex-wrap`} role="group">
      {options.map((option) => (
        <button
          key={option.value}
          aria-pressed={option.value === value}
          className={`${tab} aria-pressed:bg-elev aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:inset-ring aria-pressed:inset-ring-edge-strong`}
          type="button"
          onClick={() => { onChange(option.value); }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
