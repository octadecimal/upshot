import { type ReactNode, useEffect } from "react";

import { useIsConnected, useProject, useProjects } from "../data/index.ts";
import { IconButton } from "../ui/index.ts";
import { ConnectionBanner, ConnectionLink } from "./connection.tsx";
import { parentOf, useGoBack, useIsPhone, useParameters, usePath } from "./links.ts";

import { areaName, useProjectArea } from "./project-entry.ts";

interface ScreenProps {
  title: string;
  /** Where the screen belongs, such as its project. Only a phone shows it, below the title. */
  place?: string | null;
  /** Icon buttons at the end of a phone's top bar. */
  actions?: ReactNode;
  /** What stays above the scrolling part, such as a phone's tabs inside a screen. */
  top?: ReactNode;
  /** What stays at the bottom, such as the button that sends a reply. */
  bottom?: ReactNode;
  /** The page shows the plan that the address names, so a phone's Back closes it before it leaves. */
  openPlan?: boolean;
  children: ReactNode;
}

/** The frame that every screen draws itself in. On a phone it has a title bar, with Back on a screen that another led to. */
export function Screen({ title, place = null, actions = null, top = null, bottom = null, openPlan = false, children }: ScreenProps) {
  const isPhone = useIsPhone();
  const { project } = useParameters();
  const area = useProjectArea();
  const repository = useProject(project)?.data.name;
  const path = usePath();
  const showArea = area !== null && ["/plan", "/list", "/board", "/graph", "/timeline", "/running", "/needs-you", "/question", "/replies", "/slice"].includes(path ?? "");
  useEffect(() => { document.title = `${title} · Upshot`; }, [title]);
  if (!isPhone) {
    return (
      <main className="flex flex-1 flex-col gap-3 px-3.5 pt-3 pb-7">
        {showArea ? <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-xl font-semibold tracking-tight" tabIndex={-1}>{title}</h1>
          <p className="text-sm text-sub"><strong className="font-semibold text-ink">{areaName(area)}</strong>{repository === undefined ? null : ` in ${repository}`}</p>
        </div> : <h1 className="sr-only" tabIndex={-1}>{title}</h1>}
        <LocalOnly />
        {top}
        <div className="flex-1">{children}</div>
        {bottom}
      </main>
    );
  }
  return (
    <main className="flex flex-1 flex-col">
      <div className="sticky top-0 z-10 bg-bg pt-[env(safe-area-inset-top)]">
        <ConnectionBanner />
        <PhoneTitle actions={actions} openPlan={openPlan} place={place} title={title} />
        <LocalOnly />
        {top === null ? null : <div className="px-4 pb-2">{top}</div>}
      </div>
      <div className="flex-1 px-4 pt-1.5 pb-7">{children}</div>
      {bottom === null ? null : (
        <div className="sticky bottom-0 z-10 border-t border-edge bg-surface px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">{bottom}</div>
      )}
    </main>
  );
}

function PhoneTitle({ title, place, actions, openPlan }: { title: string; place: string | null; actions: ReactNode; openPlan: boolean }) {
  const path = usePath();
  const goBack = useGoBack(openPlan);
  if (path !== null && parentOf(path) === null) {
    return (
      <header className="flex items-center gap-2.5 px-4 pt-2.5 pb-1.5">
        <h1 className="min-w-0 flex-1 text-[1.75rem]/[1.15] font-bold tracking-tight outline-none max-[372px]:text-2xl" tabIndex={-1}>{title}</h1>
        <ConnectionLink />
      </header>
    );
  }
  return (
    <header className="flex min-h-13 items-center gap-0.5 border-b border-edge px-1.5 py-1">
      <IconButton icon="back" label="Back" onClick={goBack} />
      <div className="min-w-0 flex-1 px-1">
        <h1 className="truncate text-base font-semibold outline-none" tabIndex={-1}>{title}</h1>
        {place === null ? null : <p className="truncate text-xs text-dim">{place}</p>}
      </div>
      {actions}
    </header>
  );
}

function LocalOnly() {
  const projects = useProjects();
  const connected = useIsConnected();
  const sender = projects.find(project => project.sharing?.localOnly)?.sharing;
  if (!sender) return null;
  return (
    <p className="px-2 py-1 text-compact text-sub phone:px-4">
      <b>Local only</b>
      {connected && sender.receiver ? <> · <a className="underline underline-offset-2" href={sender.receiver.origin}>Open combined dashboard</a></> : null}
    </p>
  );
}
