import { useInbox, useProject, useProjects } from "../data/index.ts";
import { PAGE } from "../page/index.ts";
import { areaForPlan, areaForQuestion, hasProjectContent, listedArea, narrowInbox, narrowProject, UNPLACED } from "../../shared/project-entry.ts";
import { projectIn } from "../../shared/repository-projects.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import { linkTo, useIsPhone, useParameters } from "./links.ts";

export function entriesOf(section: AvailableProject, inbox: InboxSection | null): string[] {
  const entries = section.projects ?? [];
  if (!entries.length) return [];
  const unplaced = hasProjectContent(narrowProject(section, ""), inbox === null ? null : narrowInbox(inbox, section, ""));
  return unplaced ? [...entries, ""] : entries;
}

const areaColors = ["bg-area-1", "bg-area-2", "bg-area-3", "bg-area-4", "bg-area-5", "bg-area-6"];

export function areaMark(index: number): string {
  return `inline-block size-2 shrink-0 rounded-full ${areaColors[index % areaColors.length] ?? "bg-dim"}`;
}

export function areaName(area: string): string {
  return area === "" ? UNPLACED : area;
}

export function useRowArea(plan: string | null, sliceRef: string | null, label?: string, owner?: string): string | null {
  const { project } = useParameters();
  const section = useProject(owner ?? project)?.data;
  const area = useProjectArea();
  const isPhone = useIsPhone();
  return isPhone || (area !== null && (owner === undefined || owner === project)) || section?.state !== "available" || !section.projects?.length ? null
    : areaName(projectIn(section, { planKey: plan ?? undefined, sliceRef, project: label }) ?? "");
}

export function useProjectArea(): string | null {
  const { project, area } = useParameters();
  const section = useProject(project)?.data;
  const isPhone = useIsPhone();
  return !isPhone && !PAGE.isReceiver && !PAGE.isPhoneListener && area !== null
    && section?.state === "available" && listedArea(section, area) ? area : null;
}

/** Resolve the destination while the repository's full plan and question lists are still available. */
export function useProjectLink(): typeof linkTo {
  const params = useParameters();
  const projects = useProjects();
  const inbox = useInbox()?.data;
  const isPhone = useIsPhone();
  return (path, next) => {
    if (next === undefined) return linkTo(path);
    if (PAGE.isReceiver) return linkTo(path, next);
    const section = projects.find(({ id }) => id === next.project);
    if (section?.state !== "available" || !section.projects?.length) return linkTo(path, next);
    let area = next.area === undefined && next.project === params.project ? params.area : next.area;
    if (!isPhone && !PAGE.isPhoneListener && area !== null && area !== undefined) {
      const question = inbox?.questions.find(({ id }) => id === next.question);
      area = (question ? areaForQuestion(section, question) : areaForPlan(section, next.plan ?? null, next.slice ?? null)) ?? area;
    }
    return linkTo(path, { ...next, ...(area !== undefined && { area }) });
  };
}
