import type { HubActivityItem, HubPlan } from "../../shared/hub.ts";
import type { HubStart, HubThread, HubThreads } from "../../shared/hub-threads.ts";
import { type OneOff, workRow } from "./keep-work.ts";
import { groupByDay, type HubDay, orderHubPlans } from "./model.ts";

export type HubType = "plan" | "oneoff" | "activity" | "thread";

export type HubEntry<Plan = HubPlan> =
  | { kind: "plan"; key: string; time: string | null; name: string; plan: Plan }
  | { kind: "activity"; key: string; time: string | null; name: string; item: HubActivityItem }
  | { kind: "oneoff"; key: string; time: string | null; name: string; oneOff: OneOff }
  | { kind: "thread"; key: string; time: string; name: string; thread: HubThread }
  /** A start of the Hub that is no thread in T3's list. It counts as one here. */
  | { kind: "start"; key: string; time: string; name: string; start: HubStart };

/**
 * Plans, recent activity and T3 threads in one timeline, newest start first and then by name, with the items that have
 * no recorded start after them. `type` keeps one kind, and besides it every start without a thread and every thread in
 * `marked`, because the person has to know of those. Activity and one-offs in `stays` stay too, after a choice took them
 * out of the kind that is shown.
 */
export function hubTimeline<Plan extends Pick<HubPlan, "name" | "firstSeenAt">>(
  plans: readonly Plan[], activity: readonly HubActivityItem[], type: HubType | null, timeZone: string | undefined, now: number,
  threads: readonly HubThread[] = [], starts: readonly HubStart[] = [], marked: ReadonlyMap<string, unknown> = new Map(),
  oneOffs: readonly OneOff[] = [], stays: ReadonlyMap<string, unknown> = new Map(),
): { days: HubDay<HubEntry<Plan>>[]; undated: HubEntry<Plan>[] } {
  const { dated, undated } = orderHubPlans(plans);
  const entries: HubEntry<Plan>[] = [
    ...type !== null && type !== "plan" ? [] : [...dated, ...undated].map((plan): HubEntry<Plan> => (
      { kind: "plan", key: `plan:${plan.name}`, time: plan.firstSeenAt, name: plan.name, plan })),
    ...activity.map((item): HubEntry<Plan> => ({ kind: "activity", key: workRow(item.id), time: item.startedAt, name: item.title, item }))
      .filter(({ key }) => type === null || type === "activity" || stays.has(key)),
    ...oneOffs.map((oneOff): HubEntry<Plan> => (
      { kind: "oneoff", key: workRow(oneOff.item.id), time: oneOff.item.startedAt, name: oneOff.item.title, oneOff }))
      .filter(({ key }) => type === null || type === "oneoff" || stays.has(key)),
    ...threads.filter(({ key }) => type === null || type === "thread" || marked.has(key)).map((thread): HubEntry<Plan> => (
      { kind: "thread", key: `thread:${thread.key}`, time: thread.startedAt, name: thread.title, thread })),
    ...starts.filter(({ state }) => type === null || type === "thread" || state !== "started").map((start): HubEntry<Plan> => (
      { kind: "start", key: `start:${start.press}`, time: start.pressedAt, name: start.title, start })),
  ];
  const byName = (a: HubEntry<Plan>, b: HubEntry<Plan>) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  const timed = entries.filter((entry) => entry.time !== null)
    .sort((a, b) => Date.parse(b.time ?? "") - Date.parse(a.time ?? "") || byName(a, b));
  return {
    days: groupByDay(timed, (entry) => entry.time, timeZone, now),
    undated: entries.filter((entry) => entry.time === null).sort(byName),
  };
}

/** How many plans, one-offs and threads and how much activity a day holds. */
export function hubEntryWords(entries: readonly { kind: HubEntry["kind"] }[]): string {
  const plans = entries.filter((entry) => entry.kind === "plan").length;
  const oneOffs = entries.filter((entry) => entry.kind === "oneoff").length;
  const threads = entries.filter((entry) => entry.kind === "thread" || entry.kind === "start").length;
  const activity = entries.length - plans - oneOffs - threads;
  return [
    ...plans === 0 ? [] : [`${String(plans)} ${plans === 1 ? "plan" : "plans"}`],
    ...oneOffs === 0 ? [] : [`${String(oneOffs)} ${oneOffs === 1 ? "one-off" : "one-offs"}`],
    ...threads === 0 ? [] : [`${String(threads)} ${threads === 1 ? "thread" : "threads"}`],
    ...activity === 0 ? [] : [`${String(activity)} recent`],
  ].join(" · ");
}

/**
 * The type filter that the page applies. An address can still name threads when T3 actions are off, or when the first list
 * failed. Plans and activity then stay in view, beside the line that says why there are no threads.
 */
export function shownType(type: HubType | null, list: HubThreads | null, isStale: boolean): HubType | null {
  const hasNone = list === null ? isStale : list.state === "off";
  return type === "thread" && hasNone ? null : type;
}
