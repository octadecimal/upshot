import { hookstate, useHookstate } from "@hookstate/core";

import type { Choice, Range } from "../../shared/timeline/index.ts";
import { useGeneral } from "../data/index.ts";
import type { ColorMode } from "./colors.ts";
import type { Zone } from "./words.ts";

/** How the person looks at a project. It lasts while the page is open, also when they visit another screen. */
export interface ViewChoice extends Choice {
  zone: Zone;
  layout: "plans" | "flat";
  color: ColorMode;
  showsMerged: boolean;
}

const FIRST: Omit<ViewChoice, "zone" | "showsMerged"> = { range: "30m", custom: null, layout: "plans", color: "status" };

/** What the person chose here, by the project's ID. The rest is as the settings say. It holds nothing of the project's data, so a sign-out has nothing to clear here. */
const views = hookstate<Readonly<Partial<Record<string, Partial<ViewChoice>>>>>({});

/** The zone of every time on the phone's Timeline, its sheet and the slice screen. A wide page has its own choice for each project. */
export function useZone(): Zone {
  return useGeneral().timeZone;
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

const phone = hookstate<Partial<PhoneChoice>>({});

export function usePhoneView(): [PhoneChoice, (changes: Partial<PhoneChoice>) => void] {
  const { openOnly } = useGeneral();
  return [{ range: "2h", showsMerged: !openOnly, ...useHookstate(phone).get({ noproxy: true }) }, (changes) => { phone.merge(changes); }];
}

export function useView(projectId: string, receiver = false): [ViewChoice, (changes: Partial<ViewChoice>) => void] {
  const state = useHookstate(views);
  const { timeZone, openOnly } = useGeneral();
  const key = receiver ? "receiver:" + projectId : projectId;
  const view = { ...FIRST, ...(receiver && { range: "6h" as const }), zone: timeZone, showsMerged: !openOnly, ...state.nested(key).get({ noproxy: true }) };
  // From the latest state, because two changes can come before the next render.
  return [view, (changes) => { views.merge((all) => ({ [key]: { ...all[key], ...changes } })); }];
}
