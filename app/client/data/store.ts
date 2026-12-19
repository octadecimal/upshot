import { hookstate, useHookstate } from "@hookstate/core";

import type { ProjectSection } from "../../shared/project.ts";
import type { Section, SectionName } from "../../shared/sections.ts";

/** Where the sections come from, and whether that still works. */
export type Connection = "demo";
export type Progress = "loading" | "ready" | "failed";

interface Held {
  progress: Progress;
  connection: Connection;
  now: number;
  sections: Readonly<Partial<Record<string, Section>>>;
}

/** The one copy of the server's data in this page. Only this area changes it. */
const held = hookstate<Held>({ progress: "loading", connection: "demo", now: 0, sections: {} });

/** Puts a whole set of sections in place of the earlier one. */
export function replaceAll(sections: readonly Section[], now: number): void {
  held.merge({ progress: "ready", now, sections: Object.fromEntries(sections.map((section) => [section.name, section])) });
}

export function setProgress(progress: Progress): void {
  held.progress.set(progress);
}

export function useProgress(): Progress {
  return useHookstate(held.progress).get();
}

export function useConnection(): Connection {
  return useHookstate(held.connection).get();
}

/** The current time for ages and durations. The demo's clock stands still. */
export function useNow(): number {
  return useHookstate(held.now).get();
}

type Named<Name> = Extract<Section, { name: Name }>;
/** A section as the server sent it, with its time and whether it is stale. `null` means that it has not arrived, or is gone. */
type Found<Name> = Named<Name> | null;

function useSection(name: SectionName): Section | null {
  return useHookstate(held.sections).nested(name).get({ noproxy: true }) ?? null;
}

export function useOverview(): Found<"overview"> {
  const section = useSection("overview");
  return section?.name === "overview" ? section : null;
}

export function useQuota(): Found<"quota"> {
  const section = useSection("quota");
  return section?.name === "quota" ? section : null;
}

export function useInbox(): Found<"inbox"> {
  const section = useSection("inbox");
  return section?.name === "inbox" ? section : null;
}

export function useDevices(): Found<"devices"> {
  const section = useSection("devices");
  return section?.name === "devices" ? section : null;
}

export function useServer(): Found<"server"> {
  const section = useSection("server");
  return section?.name === "server" ? section : null;
}

export function useProject(id: string | null): Found<`project:${string}`> {
  const section = useSection(`project:${id ?? ""}`);
  return section !== null && isProject(section) ? section : null;
}

/** The sections of every listed project, in the overview's order. */
export function useProjects(): ProjectSection[] {
  const overview = useOverview();
  const sections = useHookstate(held.sections);
  return (overview?.data.projects ?? []).flatMap(({ id }) => {
    const section = sections.nested(`project:${id}`).get({ noproxy: true });
    return section !== undefined && isProject(section) ? [section.data] : [];
  });
}

function isProject(section: Section): section is Named<`project:${string}`> {
  return section.name.startsWith("project:");
}
