import { type ReactNode, useId, useLayoutEffect, useRef } from "react";

import { IconButton } from "./button.tsx";

interface OverlayProps {
  title: string;
  /** Called for Escape, the close button and a press outside. Whoever shows the overlay then stops showing it. */
  onClose: () => void;
  children: ReactNode;
  /** Actions that stay in view while the content scrolls. */
  footer?: ReactNode;
}

/** A question or a short task in the middle of the page. */
export function Dialog(props: OverlayProps) {
  return <Overlay {...props} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl" />;
}

/** Details that rise from the bottom of a phone. On a wider page it is as narrow as a phone. */
export function Sheet(props: OverlayProps) {
  return <Overlay {...props} className="mx-auto mt-auto w-full mb-0 max-w-140 rounded-t-2xl motion-safe:animate-rise" />;
}

/**
 * The browser's own modal dialog. It keeps the focus inside, makes the page behind it inert and gives the focus back,
 * and it needs no style element, which the content policy would block.
 */
function Overlay({ title, onClose, children, footer = null, className }: OverlayProps & { className: string }) {
  const overlay = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = overlay.current;
    if (dialog === null) return;
    dialog.showModal();
    // A screen reader then says the title and starts at the content, and the arrow keys scroll it.
    content.current?.focus();
    return () => { dialog.close(); };
  }, []);
  return (
    <dialog
      ref={overlay}
      aria-labelledby={titleId}
      className={`flex-col overflow-hidden border border-edge-strong bg-panel text-ink shadow-2xl
        backdrop:bg-scrim open:flex max-h-[90dvh] ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      // A browser may close it without asking, on a second press of Escape.
      onClose={({ currentTarget }) => { if (currentTarget.isConnected && !currentTarget.open) onClose(); }}
    >
      <header className="flex flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 className="min-w-0 flex-1 text-base font-bold phone:text-[1.0625rem]" id={titleId}>{title}</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      <div ref={content} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.125rem+env(safe-area-inset-bottom))] -outline-offset-2" tabIndex={0}>
        {children}
      </div>
      {footer === null ? null : (
        <footer className="flex flex-none flex-wrap justify-end gap-2 border-t border-edge px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</footer>
      )}
    </dialog>
  );
}
