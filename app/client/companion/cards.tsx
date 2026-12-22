import type { ReactNode } from "react";
import { Link } from "react-router";

import type { SavedSnapshot, WorkspaceView } from "../../shared/receiver-workspace.ts";
import { linkTo, type Path } from "../frame/index.ts";
import { clockTime, Icon, type IconName, providerName, shortDuration } from "../ui/index.ts";

export const FEEDS = ["plans", "questions", "quota"] as const;
export type Feed = (typeof FEEDS)[number];

export const FEED_NAV = {
  plans: { path: "/companion/plans", name: "Plans", icon: "document" },
  questions: { path: "/companion/needs-you", name: "Needs you", icon: "inbox" },
  quota: { path: "/companion/quota", name: "Quota", icon: "gauge" },
} as const;

const EMPTY_FEED = {
  plans: ["Plan summaries", "No shared plan summaries are available for this selection."],
  questions: ["Questions", "No unexpired question snapshot is available. Current questions are unknown."],
  quota: ["Quota readings", "No unexpired quota readings are available. Current capacity is unknown."],
} as const;

export function Jump({ to, project, children }: { to: Path; project: string | null; children: ReactNode }) {
  return <Link className="comp-jump" to={linkTo(to, { project })}>{children}<Icon name="forward" /></Link>;
}

export function FeedHeading({ feed, project, count }: { feed: Feed; project: string | null; count?: number | undefined }) {
  const { path, name, icon } = FEED_NAV[feed];
  return <h2><Link className="comp-card-link" to={linkTo(path, { project })}>
    <span className="comp-line"><Icon name={icon} />{name}{count === undefined || count === 0 ? null : <span className="comp-badge">{count}</span>}</span><Icon name="forward" />
  </Link></h2>;
}

export function ReadOnly({ children, project }: { children: ReactNode; project: string | null }) {
  return <aside className="comp-card comp-pad">
    <h2 className="comp-line"><Icon name="lock" />Read-only view</h2>
    <p className="mt-2">{children}</p>
    <Jump to="/companion/receiver" project={project}>View sharing status</Jump>
  </aside>;
}

export function Blank({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return <section className="comp-card comp-blank">
    <Icon name={icon} /><h2>{title}</h2><p>{children}</p>
  </section>;
}

export function Notice({ icon = "clock", title, children }: { icon?: IconName; title: string; children: ReactNode }) {
  return <section className="comp-notice"><Icon name={icon} /><div><h2>{title}</h2><p>{children}</p></div></section>;
}

export function FeedEmpty({ feed, workspace, project, off = workspace?.availability[feed] === "off" }: {
  feed: Feed; workspace: WorkspaceView | null; project: string | null; off?: boolean;
}) {
  const [name, message] = EMPTY_FEED[feed];
  return <>
    <Blank icon={off ? "lock" : FEED_NAV[feed].icon} title={off ? `${name} are not shared` : `${name} unavailable`}>
      {off ? "This feed requires its own permission. No saved copy is available to this viewer."
        : workspace === null ? "The receiver has not verified access to this feed." : message}
    </Blank>
    <Jump to="/companion/receiver" project={project}>View sharing status</Jump>
  </>;
}

export function SourceTime({ source, at, saved, now, refresh }: {
  source: string; at: number; saved: boolean; now: number; refresh?: SavedSnapshot["refresh"];
}) {
  return <p className={`comp-source ${saved ? "text-amber" : ""}`}><Icon name="clock" />
    <span><bdi>{source}</bdi> · {saved ? "Last known at" : "Read at"} {clockTime(at, now)}
      {refresh === "unknown" ? " · Refresh unknown" : null}</span>
  </p>;
}

export interface QuestionReport {
  snapshot: Extract<SavedSnapshot, { kind: "questions" }>;
  name: string;
}

export function Questions({ reports, project, now, overview = false, badge }: {
  reports: readonly QuestionReport[]; project: string | null; now: number; overview?: boolean; badge?: number;
}) {
  return <section className="comp-card">
    {overview ? <FeedHeading feed="questions" project={project} count={badge} /> : null}
    <div className={overview ? "comp-sidebody" : "comp-pad"}>
      <div className="comp-divided">{reports.map(({ snapshot, name }, index) => (
        <div key={index} className="comp-reading">
          {snapshot.questions.length === 0 ? <><p><bdi>{name}</bdi></p><p>No open questions in this snapshot.</p></>
            : <ul className="comp-divided">{snapshot.questions.map(question =>
              <li key={question.id} className="comp-reading">
                <p className="comp-small text-amber">Open at last report · <bdi>{name}</bdi></p>
                <p className="comp-question">{question.text}</p>
                {!overview && question.deadline !== null ? <p className="comp-small">Due {clockTime(question.deadline, now)}</p> : null}
              </li>,
            )}</ul>}
          <SourceTime source={snapshot.source} at={snapshot.lastRead} saved now={now} refresh={snapshot.refresh} />
          {!overview && snapshot.questions.length > 0 ? <p className="comp-note">Open the original conversation on <bdi>{snapshot.source}</bdi> to check and reply.</p> : null}
        </div>
      ))}</div>
    </div>
  </section>;
}

export function PhoneQuestions({ reports, project, now, overview = false, badge }: {
  reports: readonly QuestionReport[]; project: string | null; now: number; overview?: boolean; badge?: number;
}) {
  return <section className="comp-group" aria-label="Shared questions">
    {overview ? <FeedHeading feed="questions" project={project} count={badge} />
      : <h2 className="label">Questions{badge === undefined ? "" : ` · ${String(badge)}`}</h2>}
    <div className="comp-group">
      {reports.map(({ snapshot, name }) => snapshot.questions.length === 0
        ? <div className="comp-card comp-pad" key={`${snapshot.project}/${snapshot.source}`}>
          <p><bdi>{name}</bdi></p>
          <p>No open questions in this snapshot.</p>
          <SourceTime source={snapshot.source} at={snapshot.lastRead} saved now={now} refresh={snapshot.refresh} />
        </div>
        : <ul className="comp-group" key={`${snapshot.project}/${snapshot.source}`}>
          {snapshot.questions.map(question => <li key={question.id} className="comp-card comp-work comp-attention">
            <div className="comp-meta">
              <span className="comp-line"><Icon name="inbox" className="text-amber" /><bdi>{name}</bdi></span>
              {question.askedAt === undefined ? null : <span className="comp-time">{shortDuration(Math.max(0, now - question.askedAt))} ago</span>}
            </div>
            <p className="comp-question">{question.text}</p>
            <div className="comp-meta">
              <span className="text-amber">Open at last report</span>
              {question.plan === undefined ? null : <bdi>{question.plan}{question.slice === undefined ? "" : ` #${question.slice}`}</bdi>}
              {!overview && question.deadline !== null ? <span>Due {clockTime(question.deadline, now)}</span> : null}
            </div>
            <SourceTime source={snapshot.source} at={snapshot.lastRead} saved now={now} refresh={snapshot.refresh} />
            {!overview ? <p className="comp-small">Open the original conversation on <bdi>{snapshot.source}</bdi> to check and reply.</p> : null}
          </li>)}
        </ul>)}
    </div>
  </section>;
}

export function Quota({ rows, project, overview = false, now }: {
  rows: Extract<SavedSnapshot, { kind: "quota" }>[]; project: string | null; overview?: boolean; now: number;
}) {
  const first = rows[0];
  const commonSource = overview && first !== undefined && rows.every(row =>
    row.source === first.source && row.lastRead === first.lastRead && row.refresh === first.refresh) ? first : null;
  const commonWindow = first !== undefined && rows.every(row => row.window === first.window) ? first.window : null;
  return <section className="comp-card">
    {overview ? <FeedHeading feed="quota" project={project} /> : null}
    <div className={overview ? "comp-sidebody" : "comp-pad"}>
      <div className="comp-between label mb-3.5"><span>Last known{commonWindow === null ? null : ` · ${commonWindow}`}</span><span>Remaining</span></div>
      <div className="comp-pools">{rows.map(row => {
        const provider = providerName(row.reading.provider);
        const remaining = row.reading.remainingPercent;
        return <div className="comp-pool" key={`${row.pool}/${row.window}`}>
          <div className="comp-between"><b>{provider}{commonWindow !== null ? "" : ` · ${row.window}`}</b>
            <span className="font-mono text-amber">{remaining}%</span></div>
          <progress className="comp-meter" aria-label={`${provider} · ${row.window} remaining at last report`} max={100} value={remaining} />
          {!overview || row.reading.resetAt === null ? <p className="comp-small">
            {row.reading.resetAt === null ? "Reset unknown" : `Reported reset · ${clockTime(row.reading.resetAt, now)}`}
          </p> : null}
          {commonSource === null ? <SourceTime source={row.source} at={row.lastRead} saved now={now} refresh={row.refresh} /> : null}
        </div>;
      })}</div>
      {commonSource === null ? null : <div className="mt-4">
        <SourceTime source={commonSource.source} at={commonSource.lastRead} saved now={now} refresh={commonSource.refresh} />
      </div>}
    </div>
  </section>;
}
