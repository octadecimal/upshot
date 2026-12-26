import type { KeyboardEvent } from "react";

import { Icon, Popover } from "../ui/index.ts";

export interface RowChoice {
  label: string;
  /** A second line, which says more about the choice. */
  hint?: string | undefined;
  choose: () => void;
}

/** The choices of one Hub row, behind a button at its top right. Arrow keys move through them, and `Esc` closes. */
export function RowMenu({ name, choices }: { name: string; choices: readonly RowChoice[] }) {
  if (choices.length === 0) return null;
  const label = `Choices for ${name}`;
  return (
    <Popover
      button={<Icon className="size-4" name="more" />}
      buttonClass="absolute top-1.25 right-1.5 inline-grid size-7 cursor-pointer place-items-center rounded-md text-dim hover:bg-hover hover:text-ink aria-expanded:bg-hover aria-expanded:text-ink"
      buttonLabel={label}
      label={label}
      panelClass="w-60 p-1.5 text-compact text-ink"
      onOpened={(panel) => { panel.querySelector("button")?.focus(); }}
    >
      <div className="contents" onKeyDown={move}>
        {choices.map((choice, index) => (
          <button
            key={index}
            className="flex min-h-8 cursor-pointer flex-col items-start justify-center rounded-md px-2.5 py-1 text-left hover:bg-hover"
            type="button"
            onClick={(event) => {
              // Closing first gives the focus back to the menu's button, from where the choice moves it on.
              event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
              choice.choose();
            }}
          >
            {choice.label}
            {choice.hint === undefined ? null : <small className="text-2xs wrap-anywhere text-sub">{choice.hint}</small>}
          </button>
        ))}
      </div>
    </Popover>
  );
}

function move(event: KeyboardEvent<HTMLDivElement>): void {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  const all = [...event.currentTarget.querySelectorAll("button")];
  all[(all.findIndex((button) => button === event.target) + step + all.length) % all.length]?.focus();
}
