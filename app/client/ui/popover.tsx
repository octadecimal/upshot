import { type ReactNode, useId, useState } from "react";

interface PopoverProps {
  /** What the panel is about. */
  label: string;
  /** What the button shows. A part that is not words needs some for a screen reader, or the button has no name. */
  button: ReactNode;
  buttonClass: string;
  children: ReactNode;
}

/** A button with a small panel below it. Escape, a press outside and a link in the panel close it. */
export function Popover({ label, button, buttonClass, children }: PopoverProps) {
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const [isText, setText] = useState(false);
  return (
    <>
      <button aria-expanded={isOpen} className={buttonClass} popoverTarget={id} type="button">{button}</button>
      <div
        aria-label={label}
        className="below-button max-h-[70dvh] w-82 max-w-[calc(100vw-1.75rem)] flex-col gap-1.5 overflow-y-auto rounded-xl border border-edge-strong
          bg-elev p-2.5 text-xs text-sub shadow-2xl open:flex"
        id={id}
        popover="auto"
        role="group"
        // A long panel of only text scrolls too for a person who has only the keyboard.
        tabIndex={isText ? 0 : undefined}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a") !== null) event.currentTarget.hidePopover();
        }}
        // Filled before it shows, so that it is never drawn empty. Emptied after it closed, so that the focus can go back first.
        onBeforeToggle={({ newState }) => { if (newState === "open") setOpen(true); }}
        onToggle={({ newState, currentTarget }) => {
          setOpen(newState === "open");
          setText(currentTarget.querySelector("a, button") === null);
        }}
      >
        {isOpen ? children : null}
      </div>
    </>
  );
}
