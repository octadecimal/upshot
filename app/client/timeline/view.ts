import { hookstate, useHookstate } from "@hookstate/core";

import type { Choice, Range } from "../../shared/timeline/index.ts";
import type { ColorMode } from "./colors.ts";
import type { Zone } from "./words.ts";

/** How the person looks at a project. It lasts while the page is open, also when they visit another screen. */
export interface ViewChoice extends Choice {
  zone: Zone;
  layout: "plans" | "flat";
  color: ColorMode;
  showsMerged: boolean;
}

const FIRST: ViewChoice = { range: "30m", custom: null, zone: "local", layout: "plans", color: "status", showsMerged: false };

/** By the project's ID. It holds nothing of the project's data, so a sign-out has nothing to clear here. */
const views = hookstate<Readonly<Partial<Record<string, ViewChoice>>>>({});

/** The zone of every time on the phone's Timeline, its sheet and the slice screen. A wide page has its own choice for each project. */
export function useZone(): Zone {
  return "local";
}

/** Whether a wide page shows the inspector beside the chart. */
const inspector = hookstate(true);

export function useInspectorShown(): [boolean, (isShown: boolean) => void] {
  return [useHookstate(inspector).get(), (isShown) => { inspector.set(isShown); }];
}

/** A phone's choices. It shows every project in one window, so they belong to none of them. */
export interface PhoneChoice {
  range: Exclude<Range, "all">;
  showsMerged: boolean;
}

const phone = hookstate<PhoneChoice>({ range: "2h", showsMerged: false });

export function usePhoneView(): [PhoneChoice, (changes: Partial<PhoneChoice>) => void] {
  return [useHookstate(phone).get({ noproxy: true }), (changes) => { phone.merge(changes); }];
}

export function useView(projectId: string): [ViewChoice, (changes: Partial<ViewChoice>) => void] {
  const state = useHookstate(views);
  const view = state.nested(projectId).get({ noproxy: true }) ?? FIRST;
  // From the latest state, because two changes can come before the next render.
  return [view, (changes) => { views.merge((all) => ({ [projectId]: { ...FIRST, ...all[projectId], ...changes } })); }];
}
