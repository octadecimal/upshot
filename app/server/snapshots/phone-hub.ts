import type { PhoneHubSection } from "../../shared/hub.ts";
import type { ProjectSection } from "../../shared/project.ts";
import type { PhoneHubBuild } from "../protocol/index.ts";

/**
 * A phone's Hub section, with the activity that its project section tells it about already. A title alone would not do,
 * because many sessions share one: an item needs the same task with the same title.
 */
export function phoneHubBeside({ section, activity }: PhoneHubBuild, project: ProjectSection | undefined): PhoneHubSection {
  if (section.status === "unavailable") return section;
  const told = [...project?.tasks ?? [], ...project?.state === "available" ? project.history ?? [] : []];
  const carried = new Set(told.map(({ id, title }) => JSON.stringify([id, title])));
  const items = activity.flatMap(({ task, item }) => carried.has(JSON.stringify([task, item.title])) ? [item] : []);
  return { ...section, activity: { ...section.activity, items } };
}
