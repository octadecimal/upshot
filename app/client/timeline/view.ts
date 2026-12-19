import { hookstate, useHookstate } from "@hookstate/core";

import type { Choice } from "../../shared/timeline/index.ts";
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

export function useView(projectId: string): [ViewChoice, (changes: Partial<ViewChoice>) => void] {
  const state = useHookstate(views);
  const { timeZone, openOnly } = useGeneral();
  const view = { ...FIRST, zone: timeZone, showsMerged: !openOnly, ...state.nested(projectId).get({ noproxy: true }) };
  // From the latest state, because two changes can come before the next render.
  return [view, (changes) => { views.merge((all) => ({ [projectId]: { ...all[projectId], ...changes } })); }];
}
