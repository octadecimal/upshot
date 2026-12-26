import { type ReactNode, useId, useState } from "react";

interface PopoverProps {
  /** What the panel is about. */
  label: string;
  /** What the button shows. A part that is not words needs some for a screen reader, or the button has no name. */
  button: ReactNode;
  buttonClass: string;
  children: ReactNode;
  /** The button's name, where what it shows is only a mark. */
  buttonLabel?: string;
  /** The panel's size and text, in place of the usual ones. */
  panelClass?: string;
  /** Called with the panel once it shows. */
  onOpened?: (panel: HTMLElement) => void;
  /** Called after the panel closed. */
  onClosed?: () => void;
}

/** A button with a small panel below it. Escape, a press outside and a link in the panel close it. */
export function Popover({
  label, button, buttonClass, children, buttonLabel, panelClass = "max-h-[70dvh] w-82 gap-1.5 overflow-y-auto p-2.5 text-xs text-sub", onOpened, onClosed,
}: PopoverProps) {
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const [isText, setText] = useState(false);
  return (
    <>
      <button aria-expanded={isOpen} aria-label={buttonLabel} className={buttonClass} popoverTarget={id} title={buttonLabel} type="button">{button}</button>
      <div
        aria-label={label}
        className={`below-button max-w-[calc(100vw-1.75rem)] flex-col rounded-xl border border-edge-strong bg-elev shadow-2xl open:flex ${panelClass}`}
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
          if (newState === "open") onOpened?.(currentTarget);
          else onClosed?.();
        }}
      >
        {isOpen ? children : null}
      </div>
    </>
  );
}
