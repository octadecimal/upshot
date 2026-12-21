import { Link } from "react-router";

import type { SavedSnapshot } from "../../shared/receiver-workspace.ts";
import { useLastContact, useNow, useProjects, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { OpenCommand } from "../sign-in/index.tsx";
import { ReceiverReportTimeline } from "../timeline/index.tsx";
import { buttonClass, clockTime, EmptyState, providerName } from "../ui/index.ts";

export function OpenOnPC() {
  const { project } = useParameters();
  return <Link className={buttonClass("quiet") + " self-start"} to={linkTo("/open-on-pc", { project })}>Open on this PC</Link>;
}

export function OpenOnPCScreen() {
  const { project } = useParameters();
  return <Screen title="Open on this PC"><section className="max-w-3xl rounded-xl border border-edge bg-surface p-3.5">
    <h2 className="font-semibold">Open the local dashboard</h2>
    <p className="text-sub">On the PC that holds the original data, run <OpenCommand />. Select the project and view after the dashboard opens.</p>
    <Link className={buttonClass("quiet") + " mt-2"} to={linkTo("/plans", { project })}>Full dashboard</Link>
  </section></Screen>;
}

export function ReceiverTimeline() {
  return <Screen title="Timeline">
    <div className="flex flex-col gap-3">
      <section className="flex flex-col items-start gap-1">
        <h2 className="font-semibold">Timeline history is unavailable</h2>
        <p className="text-sub">See current reports and waits here. Open Timeline on the source PC for recorded history and milestones.</p>
        <OpenOnPC />
      </section>
      <ReceiverReportTimeline />
    </div>
  </Screen>;
}

export function CompanionUnavailable() {
  const { project } = useParameters();
  return <Screen title="Companion">
    <EmptyState icon="computer" title="Companion is unavailable" action={<Link className={buttonClass()} to={linkTo("/plans", { project })}>Full dashboard</Link>}>
      Open the full dashboard to browse shared data.
    </EmptyState>
  </Screen>;
}

export function ReceiverInsights() {
  return <Coverage title="Insights" heading="Insights are available on the source PC">
    Routing policy, learning and model history stay on the machine that recorded them.
  </Coverage>;
}

export function ReceiverSettings() {
  const contact = useLastContact();
  const now = useNow();
  return <Coverage title="Settings" heading="Receiver health">
    Connected with read-only viewer access.{contact === null ? null : ` Last contact ${clockTime(contact, now)}.`} Receiver administration uses the private owner channel.
  </Coverage>;
}

export function ReceiverNeedsYou() {
  const { project } = useParameters();
  const projects = useProjects();
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const snapshots = workspace?.snapshots.flatMap(row => {
    if (row.kind !== "questions" || (project !== null && row.project !== project)) return [];
    const owner = projects.find(one => one.id === row.project);
    return owner ? [{ row, owner }] : [];
  }) ?? [];
  return <Screen title="Needs you">
    <div className="flex max-w-3xl flex-col gap-3">
      {snapshots.length === 0 ? <EmptyState icon="inbox" title="No shared question reports">{availability(workspace?.availability.questions)}</EmptyState> : null}
      {snapshots.map(({ row, owner }, index) => <section key={index} className="rounded-xl border border-edge bg-surface p-3.5">
        <h2 className="font-semibold">{owner.name}</h2>
        <ReadAt row={row} />
        {row.questions.length === 0 ? <p className="mt-1">No open questions in this snapshot.</p> : (
          <ul className="mt-1 space-y-2">{row.questions.map(question => <li key={question.id} className="border-t border-hair pt-2">
            <p className="break-words">{question.text}</p>
            <p className="text-compact text-sub">Open at last report{question.deadline === null ? null : ` · Due ${clockTime(question.deadline, now)}`}</p>
          </li>)}</ul>
        )}
      </section>)}
      <OpenOnPC />
    </div>
  </Screen>;
}

export function ReceiverQuota() {
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const snapshots = workspace?.snapshots.filter(row => row.kind === "quota") ?? [];
  return <Screen title="Quota">
    <div className="flex max-w-3xl flex-col gap-3">
      {snapshots.length === 0 ? <EmptyState icon="gauge" title="No shared quota readings">{availability(workspace?.availability.quota)}</EmptyState> : null}
      {snapshots.map((row, index) => <section key={index} className="rounded-xl border border-edge bg-surface p-3.5">
        <h2 className="break-words font-semibold">{providerName(row.reading.provider)} · {row.window}</h2>
        <p><b className="font-mono">{row.reading.remainingPercent}%</b> left at last report · <span>{row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}`}</span></p>
        <ReadAt row={row} />
      </section>)}
      <OpenOnPC />
    </div>
  </Screen>;
}

function ReadAt({ row }: { row: SavedSnapshot }) {
  const now = useNow();
  return <p className="text-compact text-sub">Last known · <bdi>{row.source}</bdi> · Read {clockTime(row.lastRead, now)}{row.refresh === "unknown" ? " · Refresh unknown" : null}</p>;
}

function availability(state: "off" | "unknown" | "last-known" | undefined) {
  if (state === "off") return "Sharing is off for this viewer.";
  return "No permitted, unexpired data is available for this view.";
}

function Coverage({ title, heading, children }: { title: string; heading: string; children: React.ReactNode }) {
  return <Screen title={title}>
    <div className="flex max-w-3xl flex-col gap-3">
      <EmptyState icon="computer" title={heading}>{children}</EmptyState>
      <OpenOnPC />
    </div>
  </Screen>;
}
