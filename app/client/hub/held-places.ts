import { useEffect, useLayoutEffect, useState } from "react";

import type { KeptHandle } from "./keep-model.ts";
import { threadRow } from "./keep-work.ts";
import type { RepliesHandle } from "./replies-model.ts";

/** Keep something the person is using at its last visible place while new evidence arrives. */
export function useHeldPlaces(
  area: string | null, places: ReadonlyMap<string, string> | null, kept: KeptHandle, replies: RepliesHandle,
): ReadonlyMap<string, string> | null {
  const [previous, setPrevious] = useState(() => new Map(replies.boxes.draftPlaces));
  const [menu, setMenu] = useState<string | null>(null);
  useEffect(() => {
    const onToggle = (event: Event) => {
      if (!(event instanceof ToggleEvent) || !(event.target instanceof HTMLElement)) return;
      const row = event.target.closest<HTMLElement>("main [data-hub-row]")?.dataset["hubRow"];
      if (row !== undefined) setMenu((open) => event.newState === "open" ? row : open === row ? null : open);
    };
    document.addEventListener("toggle", onToggle, true);
    return () => { document.removeEventListener("toggle", onToggle, true); };
  }, []);
  let placed = places;
  const marked = [...replies.marks.keys()].map(threadRow);
  const held = [...marked, ...kept.stays.keys(), ...kept.pending ?? [], ...kept.left];
  if (menu !== null) held.push(menu);
  if (placed !== null) {
    for (const row of held) {
      const was = previous.get(row);
      if (was === undefined || !places?.has(row) || places.get(row) === was) continue;
      placed = new Map(placed).set(row, was);
    }
  }
  useLayoutEffect(() => {
    const visible = new Map<string, string>();
    if (placed !== null) {
      for (const row of held) {
        const was = previous.get(row);
        if (was !== undefined && placed.has(row)) visible.set(row, was);
      }
      if (area !== null) {
        for (const element of document.querySelectorAll<HTMLElement>("main [data-hub-row]")) {
          const row = element.dataset["hubRow"];
          if (row !== undefined && placed.get(row) === area) visible.set(row, area);
        }
      }
    }
    replies.boxes.draftPlaces.clear();
    for (const row of marked) {
      const was = visible.get(row);
      if (was !== undefined) replies.boxes.draftPlaces.set(row, was);
    }
    if (visible.size === previous.size && [...visible].every(([row, at]) => previous.get(row) === at)) return;
    // Record the committed DOM before a later update can move anything the person is using.
    let current = true;
    queueMicrotask(() => { if (current) setPrevious(visible); });
    return () => { current = false; };
  });
  return placed;
}
