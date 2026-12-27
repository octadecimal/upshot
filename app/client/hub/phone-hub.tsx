import type { MouseEvent } from "react";
import { Link, useLocation } from "react-router";
import { useHubLink } from "./links.ts";

import type { PhoneHubActivityItem, PhoneHubSection } from "../../shared/hub.ts";
import { useConnection, useGeneral, useNow, useOverview, usePhoneHub } from "../data/index.ts";
import { replacingState, Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { loadNewVersion } from "../page/index.ts";
import { Button, buttonClass, clockTime, EmptyState, Loading, Notice } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import { hubEntryWords, type HubEntry, hubTimeline } from "./activity-model.ts";
import { TypeMark } from "./activity.tsx";
import { ChooseProject } from "./choose-project.tsx";
import { computeHubDependencyReach } from "./dependency-reach.ts";
import { countHubPlanSlices, historyMessage, hubProjectOpenSummary, staleReason, unavailableHubMessage } from "./model.ts";
import { PhonePlanRow } from "./phone-plan.tsx";
import { PhoneSliceSheet } from "./phone-slice.tsx";
import { usePlanToggle } from "./plan-waves.tsx";

type AvailablePhoneHub = Extract<PhoneHubSection, { status: "available" }>;
type PhoneType = "plan" | "activity" | null;
type Entry = HubEntry<AvailablePhoneHub["plans"][number]>;

/**
 * The Hub of one project on a paired device, to read only. It is drawn from the phone's own section, which has nothing about
 * T3 threads, so it has no box, no reply and no other control that changes something.
 */
export function PhoneHubScreen() {
  const projectLink = useHubLink();
  const { project: id, plan, type: named } = useParameters();
  // A phone has no threads and no one-offs, so an address that names them shows everything.
  const type: PhoneType = named === "thread" || named === "oneoff" ? null : named;
  const section = usePhoneHub(id);
  const listed = useOverview()?.data.projects.find((one) => one.id === id)?.name ?? null;
  const connection = useConnection();
  if (id === null) return <ChooseProject />;
  const hub = section?.data;
  const showsPlan = hub?.status === "available" && type !== "activity" && hub.plans.some(({ name }) => name === plan);
  return (
    <Screen openPlan={showsPlan} place={hub?.name ?? listed} title="Hub">
      {/* A word that is wider than the screen, in a wide font or at large text, breaks instead of pushing the page sideways. */}
      <div className="mx-auto flex w-full max-w-140 flex-col gap-4 pt-1.5 wrap-anywhere">
        {hub === undefined ? (
          connection === "updated" ? <Updated /> : connection === "unreachable" ? (
            <EmptyState
              action={<Link className={buttonClass()} to={projectLink("/plans", { project: id })}>Plans</Link>}
              icon="offline"
              title="The Hub is not kept on this phone"
            >
              It opens by itself when your PC answers again.
            </EmptyState>
          ) : <Loading>Loading this project</Loading>
        ) : hub.status === "unavailable" ? (
          <EmptyState icon="warning" title="Plans unavailable">{unavailableHubMessage(hub.reason)}</EmptyState>
        ) : <Timeline hub={hub} stale={section?.stale ?? null} type={type} />}
      </div>
    </Screen>
  );
}

/** The words and the step that the app has for this elsewhere. The service worker gets the new files before the page loads again. */
function Updated() {
  return (
    <EmptyState action={<Button tone="primary" onClick={() => { void loadNewVersion(); }}>Reload the page</Button>} icon="retry" title="Upshot was updated">
      This page is from another version than its server. Reload it to use the server&apos;s version. Drafts stay.
    </EmptyState>
  );
}

/** Recent work has no ID on a phone, so its key is made of what it shows, with a number for equal ones. */
function keyed(items: readonly PhoneHubActivityItem[]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const facts = JSON.stringify([item.title, item.role, item.startedAt]);
    const count = seen.get(facts) ?? 0;
    seen.set(facts, count + 1);
    return { ...item, id: `${facts}${String(count)}` };
  });
}

function Timeline({ hub, stale, type }: { hub: AvailablePhoneHub; stale: { since: string; reason: "timeout" | "crash" | "error" } | null; type: PhoneType }) {
  const { plan: selected } = useParameters();
  const isPhone = useIsPhone();
  const now = useNow();
  useGeneral();
  const activity = keyed(hub.activity.items);
  const { days, undated } = hubTimeline(hub.plans, activity, type, shownZone(), now);
  const groups = [...days, ...undated.length === 0 ? [] : [{ key: "undated", label: "Start date unknown", items: undated }]];
  const counts = new Map(hub.plans.map((plan) => [plan.name, countHubPlanSlices(plan, hub.slices)]));
  const reach = computeHubDependencyReach(hub.plans, hub.slices);
  const open = hubProjectOpenSummary([...counts.values()].map((one) => ({ counts: one })));
  const planCount = hub.plans.length;
  const openShown = groups.some(({ items }) => items.some((entry) => entry.kind === "plan" && entry.plan.name === selected));
  const openWords = open.open > 0 || open.atLeast
    ? `${open.atLeast ? "at least " : ""}${String(open.open)} ${open.open === 1 ? "slice" : "slices"} still open`
    : planCount > 0 ? "none still open" : null;

  const rowOf = (entry: Entry) => {
    if (entry.kind === "plan") {
      const { name } = entry.plan;
      return (
        <PhonePlanRow
          key={entry.key} anotherIsOpen={openShown && selected !== name} counts={counts.get(name) ?? countHubPlanSlices(entry.plan, hub.slices)}
          hub={hub} plan={entry.plan} reach={reach.get(name)?.summary ?? null} selected={selected === name}
        />
      );
    }
    return entry.kind === "activity" ? <ActivityRow key={entry.key} item={entry.item} /> : null;
  };

  return (
    <>
      <p className="text-compact text-sub">
        {isPhone ? null : <><b className="text-ink">{hub.name}</b> · </>}
        {String(planCount)} {planCount === 1 ? "plan" : "plans"}
        {openWords === null ? null : <> · {openWords}</>}
        <br />
        <span className="font-mono text-xs text-dim">{hub.branch} @ {hub.commit.slice(0, 7)}</span> · as last fetched
      </p>
      {stale === null ? null : (
        <Notice icon="warning" level={2} title="Showing an earlier read">
          The latest Hub snapshot could not be read ({staleReason(stale.reason)}), so this view is from {clockTime(Date.parse(stale.since), now)}.
        </Notice>
      )}
      {hub.history === "available" ? null : (
        <Notice icon="clock" level={2} title="Some start dates are unknown">{historyMessage(hub.history)}</Notice>
      )}
      <TypeFilter activityCount={activity.length} planCount={planCount} projectId={hub.id} type={type} />
      <p className="text-compact text-sub">
        T3 threads show only on your PC, so none are listed or counted here.
        {type === "plan" ? null : " Older recent activity may be missing."}
      </p>
      {groups.length === 0 ? null : (
        <div className="relative ml-1.5 border-l border-edge pl-6">
          {groups.map(({ key, label, items }) => (
            <section key={key} aria-label={label} className="mb-6 last:mb-0">
              <div className="relative mb-1.5 flex flex-wrap items-center gap-x-3 px-2.5">
                <span aria-hidden="true" className="absolute top-1/2 -left-[1.8125rem] h-px w-2.5 bg-dim" />
                <h2 className={`label ${key === "undated" ? "text-sub" : "text-ink"}`}>{label}</h2>
                <span className="text-xs text-dim">{hubEntryWords(items)}</span>
              </div>
              <ul className="flex flex-col gap-1">{items.map(rowOf)}</ul>
            </section>
          ))}
        </div>
      )}
      {planCount === 0 && (type === "plan" || (type === null && activity.length === 0)) ? (
        <EmptyState icon="document" title="This project has no plans">
          No plans were found on <span className="font-mono">{hub.branch}</span> as last fetched.
        </EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState icon="list" title="No recent activity">No record that reaches this phone is without a plan of this commit.</EmptyState>
      ) : null}
      <PhoneSliceSheet hub={hub} />
    </>
  );
}

function TypeFilter({ projectId, type, planCount, activityCount }: { projectId: string; type: PhoneType; planCount: number; activityCount: number }) {
  const projectLink = useHubLink();
  const choices = [
    { value: null, label: "All", count: planCount + activityCount },
    { value: "plan", label: "Plans", count: planCount },
    { value: "activity", label: "Recent activity", count: activityCount },
  ] as const;
  const { plan } = useParameters();
  const location = useLocation();
  // Pressing the filter that is on closes the open plan, as its row does, and without one it does nothing.
  const close = usePlanToggle(projectId, plan ?? "", true, false);
  const stay = (event: MouseEvent) => {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) event.preventDefault();
  };
  return (
    <nav aria-label="Filter by type" className="flex flex-wrap gap-2">
      {choices.map(({ value, label, count }) => (
        <Link
          key={label}
          aria-current={value === type ? "true" : undefined}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub aria-[current]:border-edge-strong aria-[current]:bg-elev aria-[current]:text-ink"
          preventScrollReset
          onClick={value !== type ? undefined : plan === null ? stay : "onClick" in close ? close.onClick : undefined}
          replace={value === type}
          state={value === type ? replacingState(location, null) : undefined}
          to={projectLink("/hub", { project: projectId, type: value })}
        >
          {value === null ? null : <TypeMark byArea={false} type={value} />}
          {label}
          <b className="font-mono text-xs font-semibold text-dim">{count}</b>
        </Link>
      ))}
    </nav>
  );
}

function ActivityRow({ item }: { item: PhoneHubActivityItem }) {
  return (
    <li className="relative rounded-xl">
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-10 w-5 place-items-center">
        <i className="block h-1 w-2.75 rounded-xs bg-dim ring-[3px] ring-bg" />
      </span>
      <div className="flex min-h-11 flex-col gap-1 px-2.5 py-2">
        <span className="text-base/snug font-medium text-ink">{item.title}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-sub">
          <span>Recent activity</span>
          <span className="inline-flex min-w-0 items-center rounded-full border border-edge px-2 py-px text-xs leading-5">{item.role}</span>
          <span>{item.notFound === null ? "No plan recorded" : <>Plan not found: <span className="font-mono text-xs">{item.notFound}</span></>}</span>
        </span>
      </div>
    </li>
  );
}
