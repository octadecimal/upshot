import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";
import { useParameters } from "../frame/index.ts";
import { useHubLink } from "./links.ts";
import type { HubType } from "./activity-model.ts";
import { planRow } from "./archive-model.ts";
import { attachedByPlan, findPlans } from "./attach-model.ts";
import { type KeptHandle, rowElement } from "./keep-model.ts";
import { type ThreadWork, threadRow, workRow } from "./keep-work.ts";

/** The open field of one row: what the person typed, and the plan that Enter takes. */
interface Picking {
  row: string;
  id: string;
  words: string;
  marked: string | null;
  view: string;
}

/** What the open field attaches: a kept item, or activity, which is then kept too. */
interface Subject {
  title: string;
  plan: string | null;
  isKept: boolean;
  declined: HubItem["declined"];
}

export interface AttachHandle {
  projectId: string;
  /** The plans of the Hub's commit. Null where they cannot be read, so nothing can be attached or called missing. */
  plans: readonly HubPlan[] | null;
  /** The areas, while color stands for area. */
  areas: readonly string[] | null;
  type: HubType | null;
  selectedPlan: string | null;
  isArchived: (plan: string) => boolean;
  attachedTo: (plan: string) => readonly HubItem[];
  /** The field that is open, and what it is about. One is open at a time. */
  picking: (Picking & Subject) | null;
  confirming: string | null;
  confirm: (row: string | null) => void;
  open: (row: string, id: string, current: string | null) => void;
  /** Takes what the person typed, and marks the first plan that fits. */
  write: (words: string) => void;
  mark: (plan: string) => void;
  /** Closes the field without a choice. */
  cancel: () => void;
  attach: (plan: HubPlan) => void;
  /** The row that a link of a plan pointed to last. `isLit` goes with the next press. */
  found: { row: string; isLit: boolean } | null;
  goToItem: (id: string) => void;
  goToPlan: (plan: string) => void;
}

export interface AttachFacts {
  projectId: string;
  kept: KeptHandle;
  plans: readonly HubPlan[] | null;
  areas: readonly string[] | null;
  /** The activity that is not kept. */
  recent: readonly HubActivityItem[];
  work: ReadonlyMap<string, ThreadWork>;
  type: HubType | null;
  isNarrowed: boolean;
  selectedPlan: string | null;
  itemArea?: ((id: string) => string) | undefined;
}

/** How long a row that a link points to may take to show, in milliseconds. */
const SEEK_FOR = 3_000;
const NOTHING: readonly HubItem[] = [];

/** The field that attaches an item to a plan, and the ways between a plan and what is attached to it. */
export function useAttach({ projectId, kept, plans, areas, recent, work, type, isNarrowed, selectedPlan, itemArea }: AttachFacts): AttachHandle {
  const projectLink = useHubLink();
  const { area } = useParameters();
  const navigate = useNavigate();
  const view = JSON.stringify([area, type, isNarrowed]);
  const [held, setHeld] = useState<Picking | null>(null);
  const [confirmation, setConfirmation] = useState<{ row: string; view: string } | null>(null);
  if (confirmation !== null && confirmation.view !== view) setConfirmation(null);
  const [found, setFound] = useState<{ id: string; isLit: boolean } | null>(null);
  const isTimeline = type === null && !isNarrowed;
  const threadOfWork = (id: string) => [...work].find(([, { activity, oneOffs }]) => activity.some((one) => one.id === id) || oneOffs.some(({ item }) => item.id === id))?.[0];
  /** The row that shows the work. In the timeline of everything that is its thread's, if it has one. */
  const rowOf = (id: string) => {
    const thread = isTimeline ? threadOfWork(id) : undefined;
    return thread === undefined ? workRow(id) : threadRow(thread);
  };
  const subject = held?.view !== view || rowOf(held.id) !== held.row || kept.archived.has(workRow(held.id)) ? null : subjectOf(held.id, kept.items ?? [], recent);
  // The field goes with its view, with its item, with its row, with the plans, and when the item is archived.
  if (held !== null && (subject === null || plans === null)) setHeld(null);
  const picking = held === null || subject === null || plans === null ? null : { ...held, ...subject };

  // What a link pointed to can come into view only after the address has changed.
  const sought = useRef<{ item: string; since: number } | { plan: string; since: number } | null>(null);
  useLayoutEffect(() => {
    if (sought.current === null) return;
    if (performance.now() - sought.current.since > SEEK_FOR) {
      sought.current = null;
      return;
    }
    if ("item" in sought.current && !isTimeline) return;
    const row = rowElement("plan" in sought.current ? planRow(sought.current.plan) : rowOf(sought.current.item));
    // A line can stand at its place in the view that the link leaves.
    if (row === null || row.dataset["hubLeft"] !== undefined) return;
    const list = "plan" in sought.current ? row.querySelector<HTMLDetailsElement>("details[data-hub-attached]") : null;
    if (list !== null) list.open = true;
    sought.current = null;
    row.querySelector<HTMLElement>("[data-hub-stop]")?.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  });
  const isLit = found?.isLit === true;
  useEffect(() => {
    if (!isLit) return;
    const dim = () => { setFound((before) => before === null ? null : { ...before, isLit: false }); };
    document.addEventListener("click", dim, { capture: true, once: true });
    return () => { document.removeEventListener("click", dim, { capture: true }); };
  }, [isLit]);

  const byPlan = attachedByPlan(kept.items ?? [], kept.archived);
  const isArchived = (plan: string) => kept.archived.has(planRow(plan));
  const first = (words: string, current: string | null) => findPlans(plans ?? [], words, current)[0]?.name ?? null;
  return {
    projectId, plans, areas, type, selectedPlan, picking,
    confirming: confirmation?.view === view && kept.canRemove ? confirmation.row : null,
    confirm: (row) => { setConfirmation(row === null ? null : { row, view }); },
    found: found === null ? null : { row: rowOf(found.id), isLit: found.isLit },
    isArchived,
    attachedTo: (plan) => byPlan.get(plan) ?? NOTHING,
    open: (row, id, current) => { setHeld({ row, id, words: "", marked: first("", current), view }); },
    write: (words) => { if (picking !== null) setHeld({ ...picking, words, marked: first(words, picking.plan) }); },
    mark: (marked) => { if (picking !== null) setHeld({ ...picking, marked }); },
    cancel: () => {
      setHeld(null);
      if (picking !== null) focusMenu(picking.row);
    },
    attach: ({ name, title }) => {
      if (picking === null) return;
      const { row, id, plan: was, isKept } = picking;
      setHeld(null);
      // The field goes at once, and the line with the Undo comes with the answer.
      focusMenu(row);
      const words = `Attached to ${title}.`;
      const suggestions = { before: picking.declined, after: picking.declined };
      kept.choose(isKept ? { action: "attach", suggestions, id, plan: name, was, title: picking.title, row, words } : { action: "keep", id, plan: name, title: picking.title, row, words });
    },
    goToItem: (id) => {
      sought.current = { item: id, since: performance.now() };
      setFound({ id, isLit: true });
      // The timeline does not have an archived plan that is open, so that one closes.
      const plan = selectedPlan !== null && isArchived(selectedPlan) ? null : selectedPlan;
      const destination = itemArea?.(id);
      if (!isTimeline || (destination !== undefined && destination !== area)) {
        void navigate(projectLink("/hub", { project: projectId, plan: destination === undefined || destination === area ? plan : null,
          ...(destination !== undefined && { area: destination }) }), { preventScrollReset: true });
      }
    },
    goToPlan: (plan) => { sought.current = { plan, since: performance.now() }; },
  };
}

function subjectOf(id: string, items: readonly HubItem[], recent: readonly HubActivityItem[]): Subject | null {
  const item = items.find((one) => one.id === id);
  if (item !== undefined) return { title: item.title, plan: item.plan, declined: item.declined, isKept: true };
  const activity = recent.find((one) => one.id === id);
  return activity === undefined ? null : { title: activity.title, plan: null, declined: null, isKept: false };
}

/** Gives the focus to the button of a row's menu, from where the field was opened. */
function focusMenu(row: string): void {
  const found = rowElement(row);
  (found?.querySelector<HTMLElement>("[popovertarget]") ?? found?.querySelector<HTMLElement>("[data-hub-stop]"))?.focus({ preventScroll: true });
}
