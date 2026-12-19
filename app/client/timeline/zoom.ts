import { type RefObject, useEffect, useEffectEvent } from "react";

import { MINUTE, type Span, zoomedTo } from "../../shared/timeline/index.ts";
import { type Moment, useMomentNow } from "./moving.tsx";

/** A press that moves less than this is a click. */
const SLACK = 6;

/** Where the chart's column is on the screen. Every row and the axis share it. */
export function columnOf(panel: HTMLElement): DOMRect | null {
  return panel.querySelector("[data-column]")?.getBoundingClientRect() ?? null;
}

/** The moment under the pointer, also when it left the column. */
export function timeUnder(x: number, { left, width }: DOMRect, { window: { from, to } }: Moment): number {
  return from + (to - from) * Math.min(1, Math.max(0, (x - left) / width));
}

interface Drag {
  pointer: number;
  x: number;
  start: number;
  state: "pressed" | "dragging" | "cancelled";
}

/**
 * Drag across the axis or a row to look closer, and Escape or a double click on the axis to go back. The two ends
 * are held as times, so a live update in between changes nothing. `onZoom` gets `null` to follow now again.
 */
export function useDragToZoom(panel: RefObject<HTMLElement | null>, isZoomed: boolean, onZoom: (window: Span | null) => void): void {
  const momentNow = useMomentNow();
  const zoom = useEffectEvent(onZoom);
  const isZoomedNow = useEffectEvent(() => isZoomed);

  useEffect(() => {
    const root = panel.current;
    if (root === null) return undefined;
    const stop = new AbortController();
    const { signal } = stop;
    let drag: Drag | null = null;

    const draw = (span: { a: number; b: number } | null) => {
      if (span === null) {
        root.removeAttribute("data-dragging");
        return;
      }
      root.setAttribute("data-dragging", "");
      // On the marks themselves: from the chart, a move of the pointer would restyle every row.
      for (const mark of root.querySelectorAll<HTMLElement>(".tl-drag")) {
        mark.style.setProperty("--drag-a", String(Math.min(span.a, span.b)));
        mark.style.setProperty("--drag-b", String(Math.max(span.a, span.b)));
      }
    };
    /** Releasing over a row would press it. The click comes at once, or not at all. */
    const swallowClick = () => {
      const guard = new AbortController();
      root.addEventListener("click", (event) => {
        // A press of a key is a click too, and has nothing to do with the drag.
        if (event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      }, { capture: true, signal: guard.signal });
      setTimeout(() => { guard.abort(); }, 0);
    };

    root.addEventListener("pointerdown", (event) => {
      const column = columnOf(root);
      const isPlain = event.button === 0 && event.isPrimary && event.pointerType !== "touch";
      if (drag !== null || column === null || !isPlain || !(event.target instanceof Element)) return;
      if (event.target.closest("[data-track]") === null || event.target.closest("[data-pin]") !== null) return;
      const moment = momentNow();
      const isShortest = moment.window.to - moment.window.from <= MINUTE;
      if (event.clientX < column.left || event.clientX > column.right || isShortest) return;
      drag = { pointer: event.pointerId, x: event.clientX, start: timeUnder(event.clientX, column, moment), state: "pressed" };
    }, { signal });
    window.addEventListener("pointermove", (event) => {
      const column = columnOf(root);
      if (drag?.pointer !== event.pointerId || drag.state === "cancelled" || column === null) return;
      if (drag.state === "pressed" && Math.abs(event.clientX - drag.x) < SLACK) return;
      drag.state = "dragging";
      draw({ a: momentNow().minute(drag.start), b: momentNow().minute(timeUnder(event.clientX, column, momentNow())) });
    }, { signal });
    window.addEventListener("pointerup", (event) => {
      if (drag?.pointer !== event.pointerId) return;
      const { state, start } = drag;
      const column = columnOf(root);
      drag = null;
      draw(null);
      if (state === "pressed") return;
      swallowClick();
      if (state === "cancelled" || column === null) return;
      const moment = momentNow();
      zoom(zoomedTo(moment.window, start, timeUnder(event.clientX, column, moment), moment.now));
    }, { signal });
    window.addEventListener("pointercancel", () => {
      drag = null;
      draw(null);
    }, { signal });
    root.addEventListener("dblclick", (event) => {
      if (event.target instanceof Element && event.target.closest("[data-axis]") !== null && event.target.closest("[data-pin]") === null) zoom(null);
    }, { signal });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const isHere = event.target === document.body || (event.target instanceof Node && root.contains(event.target));
      if (!isHere || document.querySelector(":popover-open, dialog[open]") !== null) return;
      if (drag?.state === "dragging") {
        drag.state = "cancelled";
        draw(null);
      } else if (isZoomedNow()) {
        zoom(null);
      } else {
        return;
      }
      event.preventDefault();
    }, { signal });
    return () => {
      draw(null);
      stop.abort();
    };
  }, [panel, momentNow]);
}
