import { useEffect, useLayoutEffect, useMemo, useState } from "react";

import type { KeptHandle } from "./keep-model.ts";
import { type ThreadWork, threadRow, workRow } from "./keep-work.ts";
import type { RepliesHandle } from "./replies-model.ts";

/** Keep something the person is using at its last visible place while new evidence arrives. */
export function useHeldPlaces(
  area: string | null, places: ReadonlyMap<string, string> | null, kept: KeptHandle, replies: RepliesHandle,
  projects: readonly { name: string }[], work: ReadonlyMap<string, ThreadWork>, picking: string | null, confirming: string | null,
): ReadonlyMap<string, string> | null {
  const [previous, setPrevious] = useState(() => new Map(replies.boxes.draftPlaces));
  const [menu, setMenu] = useState<string | null>(null);
  useEffect(() => {
    const onToggle = (event: Event) => {
      if (!(event instanceof ToggleEvent) || !(event.target instanceof HTMLElement) || !event.target.matches("[popover]")) return;
      const row = event.target.closest<HTMLElement>("main [data-hub-row]")?.dataset["hubRow"];
      if (row !== undefined) setMenu((open) => event.newState === "open" ? row : open === row ? null : open);
    };
    document.addEventListener("toggle", onToggle, true);
    return () => { document.removeEventListener("toggle", onToggle, true); };
  }, []);
  const groups = useMemo(() => {
    const byRow = new Map<string, readonly string[]>();
    for (const [key, { activity, oneOffs }] of work) {
      const rows = [threadRow(key), ...activity.map(({ id }) => workRow(id)), ...oneOffs.map(({ item }) => workRow(item.id))];
      for (const row of rows) byRow.set(row, rows);
    }
    return byRow;
  }, [work]);
  const valid = (name: string | undefined): name is string => name === "" || projects.some((project) => project.name === name);
  const marked = [...replies.marks.keys()].map(threadRow);
  const held = [...marked, ...kept.stays.keys(), ...kept.pending ?? [], ...kept.left];
  if (menu !== null) held.push(menu);
  if (picking !== null) held.push(picking);
  if (confirming !== null) held.push(confirming);
  const pins = new Map<string, string>();
  if (places !== null) {
    for (const row of held) {
      const was = previous.get(row);
      if (!valid(was) || !places.has(row) || pins.has(row)) continue;
      for (const part of groups.get(row) ?? [row]) pins.set(part, was);
    }
  }
  const placed = places !== null && [...pins].some(([row, at]) => places.get(row) !== at) ? new Map([...places, ...pins]) : places;
  useLayoutEffect(() => {
    const visible = new Map<string, string>();
    if (placed !== null) {
      for (const [row, was] of pins) visible.set(row, was);
      if (area !== null) {
        for (const element of document.querySelectorAll<HTMLElement>("main [data-hub-row]")) {
          const row = element.dataset["hubRow"];
          if (row !== undefined && placed.get(row) === area) {
            for (const part of groups.get(row) ?? [row]) visible.set(part, area);
          }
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
