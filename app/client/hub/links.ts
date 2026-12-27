import { createContext, useContext, useMemo } from "react";

import { areaForPlan } from "../../shared/project-entry.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { linkTo } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";

export const HubLinks = createContext(linkTo);

/** Hub rows share one resolver and do not subscribe to changing activity counts. */
export function useHubLink(): typeof linkTo {
  return useContext(HubLinks);
}

export function useHubLinkResolver(section: ProjectSection | undefined, area: string | null, isPhone: boolean): typeof linkTo {
  return useMemo(() => (path, next) => {
    if (section?.state !== "available" || !section.projects?.length || next?.project !== section.id) return linkTo(path, next);
    const entry = next.area === undefined ? area : next.area;
    const destination = entry !== null && !isPhone && !PAGE.isPhoneListener
      ? areaForPlan(section, next.plan ?? null, next.slice ?? null) ?? entry
      : entry;
    return linkTo(path, { ...next, area: destination });
  }, [section, area, isPhone]);
}
