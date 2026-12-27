import { hookstate, useHookstate } from "@hookstate/core";

import { expireProjectActivity, overviewOf, type ProjectSection } from "../../shared/project.ts";
import type { HeldPlanDetails } from "./detail-reader.ts";
import type { WorkspaceView } from "../../shared/receiver-workspace.ts";
import { isPhoneHubSection, type Section, type SectionName } from "../../shared/sections.ts";
import { DEFAULT_GENERAL, type General } from "../../shared/settings.ts";
import type { HistoryCopy, HistorySourceStatus } from "../../shared/timeline-history.ts";
import { showTimesIn } from "../zone/index.ts";

/** What the event stream does now. `unreadable` means that its data is in a form that this page does not know. */
export type StreamState =
  | "connecting" | "live" | "reconnecting" | "unreachable" | "unreadable" | "unverified" | "different-server" | "sign-in-needed" | "signed-out";

/**
 * How the page stands with its server. `demo` and `updated` are live too: the first shows invented data, and the
 * second comes from another build than the page. The last three leave no app to show.
 */
export type Connection = Exclude<StreamState, "unreadable"> | "demo" | "updated";
export type Progress = "loading" | "ready" | "failed";

export interface Held {
  stream: StreamState;
  isDemo: boolean;
  /** Whether the server comes from another build than this page. */
  isUpdated: boolean;
  /** Why the server refused the stream, in its own words. */
  refusal: string | null;
  /** The server's clock. */
  now: number;
  /** Server time advanced monotonically for expiring machine reports. */
  activityNow: number;
  /** When the server was last heard, by its clock. */
  contactAt: number | null;
  sections: Readonly<Partial<Record<string, Section>>>;
  workspace: WorkspaceView | null;
  planDetails: HeldPlanDetails | null;
  history: readonly HistoryCopy[];
  historySources: readonly HistorySourceStatus[] | null;
}

/** New each time, because Hookstate changes the object that it was given. */
const nothing = (stream: StreamState): Held => ({ stream, isDemo: false, isUpdated: false, refusal: null, now: 0, activityNow: 0, contactAt: null, sections: {}, workspace: null, planDetails: null, history: [], historySources: null });

/** The one copy of the server's data in this page. Only this area changes it. */
const held = hookstate<Held>(nothing("connecting"));

export function currentData(): Held {
  return held.get({ noproxy: true });
}

export function show(changes: Partial<Omit<Held, "sections">>): void {
  held.merge(changes);
}

/** Puts a whole set of sections in place of the earlier one. */
export function replaceAll(sections: readonly Section[]): void {
  const server = sections.find(({ name }) => name === "server");
  if (server !== undefined) applyZone(server);
  held.sections.set(Object.fromEntries(sections.map((section) => [section.name, section])));
}

/** Puts one section in place of the earlier one. A project that a new overview does not list is gone. */
export function replaceOne(section: Section): void {
  if (section.name !== "overview") {
    applyZone(section);
    held.sections.merge({ [section.name]: section });
    return;
  }
  const listed = new Set<string>(section.data.projects.map(({ id }) => id));
  const others = currentSections().filter(({ name }) => {
    if (name === "overview") return false;
    if (name.startsWith("project:")) return listed.has(name.slice("project:".length));
    if (name.startsWith("hub:")) return listed.has(name.slice("hub:".length));
    if (name.startsWith("phone-hub:")) return listed.has(name.slice("phone-hub:".length));
    return true;
  });
  replaceAll([...others, section]);
}

function applyZone(section: Section): void {
  if (section.name === "server") showTimesIn(section.data.settings?.general.timeZone ?? DEFAULT_GENERAL.timeZone);
}

export function currentSections(): Section[] {
  return Object.values(currentData().sections).filter((section) => section !== undefined);
}

const forgetting = new Set<() => void>();

/** Calls back when the page forgets everything, for text that a screen keeps outside of this copy. */
export function onForget(forget: () => void): void {
  forgetting.add(forget);
}

/** Forgets everything, as after a sign-out. Only whether it was the demo stays, because the page says how to open it again. */
export function clear(stream: StreamState): void {
  for (const forget of forgetting) forget();
  held.set({ ...nothing(stream), isDemo: currentData().isDemo });
}

export function useConnection(): Connection {
  const stream = useHookstate(held.stream).get();
  const isDemo = useHookstate(held.isDemo).get();
  const isUpdated = useHookstate(held.isUpdated).get();
  // Data that the page cannot read comes from another version, so the same step helps.
  if (stream === "unreadable") return "updated";
  if (stream !== "live") return stream;
  if (isUpdated) return "updated";
  return isDemo ? "demo" : "live";
}

/** Whether something can be sent now. While this is false, a screen keeps what the person typed and says so. */
export function useIsConnected(): boolean {
  return useHookstate(held.stream).get() === "live";
}

export function useReceiverWorkspace(): WorkspaceView | null {
  return useHookstate(held.workspace).get({ noproxy: true });
}

export function useHeldPlanDetails(): HeldPlanDetails | null {
  return useHookstate(held.planDetails).get({ noproxy: true });
}

export function useTimelineHistory(): readonly HistoryCopy[] {
  return useHookstate(held.history).get({ noproxy: true });
}

export function useHistorySources(): readonly HistorySourceStatus[] | null {
  return useHookstate(held.historySources).get({ noproxy: true });
}

/** Whether the data is invented, also while the server is away. */
export function useIsDemo(): boolean {
  return useHookstate(held.isDemo).get();
}

export function useRefusal(): string | null {
  return useHookstate(held.refusal).get();
}

/** The current time, for ages and clocks. The demo's stands still. Whoever shows a clock is drawn again when the person chooses another zone. */
export function useNow(): number {
  useGeneral();
  return useHookstate(held.now).get();
}

/** The receiver's time for activity expiry, including between display clock ticks. */
export function useActivityNow(): number {
  return useHookstate(held.activityNow).get();
}

/** When the server was last heard, or null before the first time. */
export function useLastContact(): number | null {
  return useHookstate(held.contactAt).get();
}

/** The moment up to which the data is known: now, or the last contact while the server is away. What runs is drawn up to here. */
export function useDataTime(): number {
  const now = useNow();
  const contact = useLastContact();
  return useIsConnected() || contact === null ? now : contact;
}

/** Whether there is any data, live or from the copy that this browser kept. */
export function useHasData(): boolean {
  return useHookstate(held.sections).keys.length > 0;
}

/** The overview arrives once every project was read. A server that tried them all and has no overview could not. */
export function useProgress(): Progress {
  const overview = useOverview();
  const server = useServer();
  if (overview !== null) return "ready";
  return server?.data.ready === true ? "failed" : "loading";
}

type Named<Name> = Extract<Section, { name: Name }>;
/** A section as the server sent it, with its time and whether it is stale. `null` means that it has not arrived, or is gone. */
type Found<Name> = Named<Name> | null;

function useSection(name: SectionName): Section | null {
  return useHookstate(held.sections).nested(name).get({ noproxy: true }) ?? null;
}

export function useOverview(): Found<"overview"> {
  const section = useSection("overview");
  const sections = useHookstate(held.sections);
  const now = useHookstate(held.activityNow).get();
  if (section?.name !== "overview") return null;
  const projects = section.data.projects.flatMap(({ id }) => {
    const one = sections.nested(`project:${id}`).get({ noproxy: true });
    return one && isProject(one) ? [one.data] : [];
  });
  const current = projects.map(project => expireProjectActivity(project, now));
  return current.length === section.data.projects.length && current.some((project, i) => project !== projects[i])
    ? { ...section, data: overviewOf(current) } : section;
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

/** How the person wants the screens to show things: the zone of every clock, the view that a project opens in, and whether lists begin without what is merged. */
export function useGeneral(): General {
  return useServer()?.data.settings?.general ?? DEFAULT_GENERAL;
}

/** Changes when the settings, the preferences or the learning results did, in whatever program. */
export function useSettingsVersion(): number {
  return useServer()?.data.settings?.changes ?? 0;
}

export function useProject(id: string | null): Found<`project:${string}`> {
  const section = useProjectSnapshot(id);
  const now = useHookstate(held.activityNow).get();
  if (section === null) return null;
  const data = expireProjectActivity(section.data, now);
  return data === section.data ? section : { ...section, data };
}

/** The published project section, without changing live task counts as time passes. */
export function useProjectSnapshot(id: string | null): Found<`project:${string}`> {
  const section = useSection(`project:${id ?? ""}`);
  return section !== null && isProject(section) ? section : null;
}

export function useHub(id: string | null): Found<`hub:${string}`> {
  const section = useSection(`hub:${id ?? ""}`);
  return section !== null && isHub(section) ? section : null;
}

/** The sections of every listed project, in the overview's order. */
export function useProjects(): ProjectSection[] {
  const overview = useOverview();
  const sections = useHookstate(held.sections);
  const now = useHookstate(held.activityNow).get();
  return (overview?.data.projects ?? []).flatMap(({ id }) => {
    const section = sections.nested(`project:${id}`).get({ noproxy: true });
    return section !== undefined && isProject(section) ? [expireProjectActivity(section.data, now)] : [];
  });
}

/** The listed projects that could not be read again, each with the time that its data is from. */
export function useOldProjects(): { id: string; name: string; since: string }[] {
  const overview = useOverview();
  const sections = useHookstate(held.sections);
  return (overview?.data.projects ?? []).flatMap(({ id, name }) => {
    const stale = sections.nested(`project:${id}`).get({ noproxy: true })?.stale ?? null;
    return stale === null ? [] : [{ id, name, since: stale.since }];
  });
}

/** A paired phone's own part of the Hub. The PC's page never has it. */
export function usePhoneHub(id: string | null): Found<`phone-hub:${string}`> {
  const section = useSection(`phone-hub:${id ?? ""}`);
  return section !== null && isPhoneHubSection(section) ? section : null;
}

function isProject(section: Section): section is Named<`project:${string}`> {
  return section.name.startsWith("project:");
}

function isHub(section: Section): section is Named<`hub:${string}`> {
  return section.name.startsWith("hub:");
}
