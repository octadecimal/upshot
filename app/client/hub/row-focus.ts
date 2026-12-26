import { useEffect, useLayoutEffect, useRef } from "react";

const rowOf = (element: Element) => element.closest("[data-hub-row]")?.getAttribute("data-hub-row") ?? null;

/**
 * Keeps the focus on the page when what had it goes, as after another window's change: it moves to what now stands at the row's
 * place, or else to the row after it. After the last row, and from a control that leaves a narrowed view, it moves to the filters.
 * A line that takes a row's place without a choice here also keeps the row's height, so that nothing moves under the pointer.
 */
export function useRowFocus(): void {
  const held = useRef<{ element: Element; row: string | null; isNarrow: boolean } | null>(null);
  const before = useRef<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    const take = ({ target }: FocusEvent) => {
      held.current = target instanceof Element ? { element: target, row: rowOf(target), isNarrow: target.closest("[data-hub-narrow]") !== null } : null;
    };
    // A press beside every control takes the focus away on purpose. One on what has the focus leaves it there, and no event says so.
    const drop = ({ target }: PointerEvent) => {
      if (!(target instanceof Node) || held.current?.element.contains(target) !== true) held.current = null;
    };
    document.addEventListener("focusin", take);
    document.addEventListener("pointerdown", drop, true);
    return () => {
      document.removeEventListener("focusin", take);
      document.removeEventListener("pointerdown", drop, true);
    };
  }, []);
  useLayoutEffect(() => {
    const rows = new Map([...document.querySelectorAll<HTMLElement>("main [data-hub-row]")].map((row) => [row.getAttribute("data-hub-row") ?? "", row]));
    for (const [row, element] of rows) {
      const height = before.current.get(row);
      if (element.dataset["hubLeft"] === "elsewhere" && height !== undefined) element.style.minHeight = `${String(height)}px`;
    }
    const was = held.current;
    if (was !== null && !was.element.isConnected) {
      held.current = null;
      if (document.activeElement === null || document.activeElement === document.body) targetOf(was, rows, [...before.current.keys()])?.focus();
    }
    before.current = new Map([...rows].map(([row, element]) => [row, element.offsetHeight]));
  });
}

function targetOf({ row, isNarrow }: { row: string | null; isNarrow: boolean }, rows: ReadonlyMap<string, Element>, order: readonly string[]): HTMLElement | null {
  const find = (selector: string) => document.querySelector<HTMLElement>(`main ${selector}`);
  const filters = () => find("[data-hub-filter] [aria-current]") ?? find("[data-hub-filter] a") ?? find("[data-hub-still]");
  if (isNarrow) return filters();
  if (row === null) return null;
  const at = order.indexOf(row);
  const next = [row, ...order.slice(at + 1), ...order.slice(0, Math.max(at, 0)).toReversed()].find((one) => rows.has(one));
  if (next === undefined) return filters();
  const found = rows.get(next);
  return found?.querySelector<HTMLElement>("[data-hub-line]") ?? found?.querySelector<HTMLElement>("[data-hub-stop]") ?? null;
}
