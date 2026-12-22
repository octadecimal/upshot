import { type ReactNode, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";

import { type ProjectSection, taskMachineLabel, type Task } from "../../shared/project.ts";
import { reportIsRecent } from "../../shared/receiver-workspace.ts";
import { CheckStatus } from "../checks/index.tsx";
import { questionCountLabel, receiverQuestions, useActivityNow, useConnection, useIsConnected, useNow, useOverview, useProjects, useReceiverPlans, useVerifiedChild, useReceiverWorkspace } from "../data/index.ts";
import { linkTo, type Path, useIsPhone, useParameters, usePath } from "../frame/index.ts";
import { subagentWords, useRunningSubagents } from "../running/index.tsx";
import { clockTime, Icon, QuestionCoverage, shortDuration } from "../ui/index.ts";
import { companionActivity } from "./activity.ts";
import { AlertLink, AlertSettingsCard } from "./alerts.tsx";
import { ActionCards, FailedChecks, projectNames, selectActions } from "./blockers.tsx";
import { SinceLastLook } from "./changes.tsx";
import { Blank, FEEDS, FEED_NAV, FeedEmpty, FeedHeading, Jump, Notice, PhoneQuestions, Questions, Quota, ReadOnly } from "./cards.tsx";
import { PlanCards } from "./plans.tsx";

import "./styles.css";

const RUNNING = { path: "/companion", name: "Running", icon: "pulse" } as const;
const NAV = [RUNNING, ...Object.values(FEED_NAV)];
const PHONE_NAV = [FEED_NAV.questions, RUNNING, FEED_NAV.plans, FEED_NAV.quota];
const HEALTH = "/companion/receiver";

const ROLE = {
  Implementation: { name: "Building", icon: "build", color: "text-mint" },
  Review: { name: "Reviewing", icon: "review", color: "text-sky" },
  Planning: { name: "Planning", icon: "pencil", color: "text-sub" },
  Session: { name: "Session", icon: "pulse", color: "text-sub" },
} as const;
const WAIT = { ci: "Waiting for CI", approval: "Waiting for approval", dependency: "Waiting for a dependency" };

export function Companion() {
  const path = usePath();
  const { project } = useParameters();
  const view = path === HEALTH ? HEALTH : NAV.find(tab => tab.path === path)?.path ?? RUNNING.path;

  const connected = useIsConnected();
  const connection = useConnection();
  const overview = useOverview();
  const projects = useProjects();
  const summaries = useReceiverPlans(view === RUNNING.path || view === FEED_NAV.plans.path || view === FEED_NAV.questions.path);
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const activityNow = useActivityNow();
  const compact = useIsPhone();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const main = useRef<HTMLElement>(null);
  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    main.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [view]);

  const ready = connected && overview !== null;
  const listed = ready ? projects : [];
  const chosen = listed.filter(row => project === null || row.id === project);
  const activity = companionActivity(chosen);
  const subagents = useRunningSubagents(project);
  const allActivity = project === null ? activity : companionActivity(listed);
  const unavailableSelection = ready && project !== null && !overview.data.projects.some(row => row.id === project);
  const snapshots = ready ? workspace?.snapshots ?? [] : [];
  const plans = ready ? summaries.filter(row => chosen.some(one => one.id === row.project.id)) : [];
  const selection = receiverQuestions(ready ? workspace : null, listed, project, activityNow);
  const { reports: questions, actions, count: questionCount } = selection;
  const hasActions = actions.length > 0;
  const { blockers, others } = selectActions(actions, workspace, activityNow);
  const allBlockers = project === null ? blockers : selectActions(
    receiverQuestions(ready ? workspace : null, listed, null, activityNow).actions, workspace, activityNow,
  ).blockers;
  const outside = allBlockers.length - blockers.length;
  const names = projectNames(chosen, plans);
  const shownQuestions = hasActions ? questions.filter(row => row.snapshot.questions.length > 0) : questions;
  const quota = snapshots.filter(row => row.kind === "quota");
  const badge = questionCount > 0 ? questionCount : undefined;
  const QuestionCards = compact ? PhoneQuestions : Questions;
  const phoneProjects = [{ id: null, name: "All projects" }, ...listed];
  const prioritize = compact && !activity.current && questionCount > 0;
  const offFeeds = FEEDS.filter(feed => workspace?.availability[feed] === "off"
    && (feed !== "plans" || (view === HEALTH ? summaries : plans).every(row => row.source === null)));
  const activityOff = allActivity.off || (listed.length === 0 && offFeeds.length === FEEDS.length);
  const allOff = activityOff && offFeeds.length === FEEDS.length;
  const full = linkTo("/plans", { project: ready && !unavailableSelection ? project : null });

  const status = connected ? "Receiver online"
    : connection === "unreachable" ? "Receiver unreachable"
      : connection === "sign-in-needed" || connection === "signed-out" ? "Signed out"
        : connection === "connecting" || connection === "reconnecting" ? "Connecting to receiver" : "Receiver unavailable";
  const title = view === HEALTH ? "Receiver" : NAV.find(tab => tab.path === view)?.name ?? "Running";
  const projectPicker = ready && !allOff && !unavailableSelection && (view === RUNNING.path && (activity.sources.length > 0 || project !== null || blockers.length > 0)
    || view === FEED_NAV.plans.path && (plans.some(row => row.source !== null) || project !== null)
    || view === FEED_NAV.questions.path && listed.length > 0);
  const chipCount = (id: string | null) => {
    if (view === RUNNING.path) {
      const group = allActivity.groups.find(row => row.project.id === id);
      return id === null ? allActivity.count : group?.complete ? group.tasks.length : null;
    }
    if (view === FEED_NAV.plans.path) {
      const rows = summaries.filter(row => id === null ? listed.some(project => project.id === row.project.id) : row.project.id === id);
      if (rows.length > 0 && rows.every(row => row.status === "available")) {
        return rows.reduce((count, row) => count + row.plans.length, 0);
      }
    }
    if (view === FEED_NAV.questions.path) {
      if (allBlockers.length > 0) return allBlockers.filter(({ row }) => id === null || row.project === id).length || null;
      const selected = receiverQuestions(workspace, listed, id, activityNow);
      if (selected.coverage === "complete") return selected.count;
      if (selected.count > 0) return `${String(selected.count)} known`;
    }
    return null;
  };
  const subtitles: Partial<Record<Path, string>> = {
    "/companion/plans": "Shared plans, progress and dependencies.",
    ...(compact ? {} : { "/companion/needs-you": "Questions shared by your computers." }),
    "/companion/quota": "Shared allowances and their observation times.",
    "/companion/receiver": "Private connection · Paired viewer",
  };

  const receiverLink = <Link className="comp-status" aria-current={view === HEALTH ? "page" : undefined}
    to={linkTo(HEALTH, { project })}>
    <span className={`comp-dot ${connected ? "text-mint" : compact ? "text-amber" : "text-rose"}`} aria-hidden="true" />{status}{compact ? null : <Icon name="forward" />}
  </Link>;

  const nav = (compactNav: boolean) => <nav className={compactNav ? "comp-bottom" : "comp-upper"} aria-label="Workspace">
    {(compactNav ? PHONE_NAV : NAV).map(tab => <Link key={tab.path} aria-current={tab.path === view ? "page" : undefined} to={linkTo(tab.path, { project })}>
      <span className="comp-tab-icon"><Icon name={tab.icon} />
        {tab.path === FEED_NAV.questions.path && allBlockers.length > 0 ? <span className="comp-badge" aria-label={`${String(allBlockers.length)} blocked on you`}>
          {allBlockers.length}
        </span> : tab.path === FEED_NAV.questions.path && badge ? <span className="comp-badge comp-question-badge" aria-label={questionCountLabel(badge, selection.coverage)}>
          {badge}{selection.coverage === "complete" ? "" : " known"}
        </span> : null}
      </span>{tab.name}
    </Link>)}
  </nav>;
  const elsewhere = outside > 0 ? <Jump to="/companion/needs-you" project={null}>
    {outside} blocked on you in other {outside === 1 ? "project" : "projects"} · View
  </Jump> : null;

  let body: ReactNode;
  if (!connected) {
    const pending = connection === "connecting" || connection === "reconnecting";
    body = <div className="comp-offline"><Blank icon={pending ? "clock" : "offline"}
      title={pending ? "Verifying viewer access" : connection === "unreachable" ? "Cannot reach the receiver" : status}>
      {pending ? "Workspace data will appear after the receiver verifies this browser."
        : "Check your private connection. Computer status and saved workspace data cannot be verified from this browser."}
    </Blank></div>;
  } else if (!ready) {
    body = <Blank icon="clock" title="Waiting for reports">The receiver has connected. Workspace coverage is still unknown.</Blank>;
  } else if (view === HEALTH) {
    body = <ReceiverHealth activity={allActivity} activityOff={activityOff} offFeeds={offFeeds} now={now}
      workspace={workspace} questionCoverage={receiverQuestions(workspace, listed, null, activityNow).coverage}
      planStatus={summaries.some(row => row.status === "available") ? "Summary available"
        : summaries.some(row => row.status === "consent-required") ? "Consent required" : "Unknown"} />;
  } else if (allOff) {
    body = <><Blank icon="lock" title="Sharing is off">The receiver is reachable. No activity or snapshots are shared with this viewer.</Blank>
      <div className="comp-centered"><Jump to={HEALTH} project={null}>View sharing status</Jump></div></>;
  } else if (unavailableSelection && view !== FEED_NAV.quota.path) {
    body = <><Blank icon="document" title="Project unavailable">This project is no longer listed on the receiver.</Blank>
      <Jump to={view} project={null}>All projects</Jump></>;
  } else if (view === RUNNING.path) {
    body = <div className="comp-grid">
      <div className="comp-column">
        <ActionCards rows={blockers} names={names} now={activityNow} urgent />
        {elsewhere}
        <SinceLastLook projects={names} now={now} />
        {!activity.current ? <Notice icon={activity.off ? "lock" : "offline"} title={activity.off ? "Activity sharing is off" : "Current activity unknown"}>
          {activity.off ? "No activity is shared for this selection." : "No sources are reporting current activity for this selection. The receiver is online."}
        </Notice> : <>
          {subagents.coverage !== "unknown" ? <p className="comp-small">{subagentWords(subagents)}</p> : null}
          <Running activity={activity} now={now} compact={compact} names={names} />
        </>}
        {prioritize ? <ActionCards rows={others} names={names} now={activityNow} /> : null}
        {prioritize && shownQuestions.some(row => row.snapshot.questions.length > 0) ?
          <QuestionCards reports={shownQuestions.filter(row => row.snapshot.questions.length > 0)} project={project} now={now} overview /> : null}
        {!activity.current && plans.some(row => row.saved && row.plans.length > 0) ? <section className="comp-group">
          <div className="comp-between"><h2 className="label">Last known plans</h2><Jump to="/companion/plans" project={project}>View all slices</Jump></div>
          <PlanCards rows={plans.filter(row => row.saved)} now={now} overview />
        </section> : null}
        <ActivityGaps sources={activity.sources} now={now} />
      </div>
      <aside className="comp-side" aria-label="Workspace overview">
        {!prioritize ? <ActionCards rows={others} names={names} now={activityNow} /> : null}
        <FailedChecks names={names} />
        {!prioritize && shownQuestions.length > 0 ? <QuestionCards reports={shownQuestions} project={project} now={now} overview {...(badge === undefined ? {} : { badge })} /> : null}
        {workspace?.actionGaps?.some(id => project === null || id === project) ? <Notice title="Action coverage is incomplete">Some requests could not be confirmed.</Notice> : null}
        {selection.coverage === "incomplete" || selection.coverage === "unknown" && questionCount > 0
          ? <QuestionCoverage selection={selection} className="comp-card comp-pad" /> : null}
        {selection.coverage === "unknown" && !hasActions && questions.length === 0 && workspace?.availability.questions === "unknown" ? <section className="comp-card">
          <FeedHeading feed="questions" project={project} />
          <p className="comp-sidebody">No unexpired question snapshot is available. Current questions are unknown.</p>
        </section> : null}
        {quota.length > 0 ? <Quota rows={quota} project={project} now={now} overview /> : null}
        {offFeeds.length === 0 ? null : <section className="comp-card comp-pad">
          <h2 className="comp-line"><Icon name="lock" />Sharing off</h2>
          <p className="mt-2">{offFeeds.map(feed => FEED_NAV[feed].name).join(" · ")}</p>
          <p className="comp-small mt-2">Each feed needs separate permission to save a copy on the receiver.</p>
          <Jump to={HEALTH} project={project}>View sharing status</Jump>
        </section>}
      </aside>
    </div>;
  } else if (view === FEED_NAV.plans.path) {
    const hasSummary = plans.some(row => row.status === "available");
    const unavailable = plans.filter(row => row.status === "consent-required" || row.status === "read-failed"
      || (row.status === "unavailable" && (row.source !== null || hasSummary)));
    body = !hasSummary && unavailable.length === 0 ? <FeedEmpty feed="plans" workspace={workspace} project={project} />
      : <div className="comp-grid"><div className="comp-column">
        {hasSummary && plans.every(row => row.status !== "available" || row.saved) ? <Notice title="Last known plans">Plan states may have changed since the times shown.</Notice> : null}
        <PlanCards rows={plans} now={now} />
        {unavailable.map(({ project, label, source }) => <section key={project.id} className="comp-card comp-pad">
          <ProjectTitle project={project} /><p className="comp-small">{label}</p>
          {source === null ? null : <p className="comp-small">Source <bdi>{source}</bdi></p>}
        </section>)}
        {hasSummary && plans.every(row => row.plans.length === 0) ? <Blank icon="document" title="No shared plan keys">The available summaries contain no plan keys for this selection.</Blank> : null}
      </div><ReadOnly project={project}>Plan details are shown when permitted. A slice marked in progress may have no running worker.</ReadOnly></div>;
  } else if (view === FEED_NAV.questions.path) {
    const actionGap = workspace?.actionGaps?.some(id => project === null || id === project) ?? false;
    body = <div className="comp-grid"><div className="comp-column">
        <ActionCards rows={blockers} names={names} now={activityNow} urgent />
        {elsewhere}
        <AlertLink connected={connected} />
        <SinceLastLook projects={names} now={now} />
        {actionGap ? <Notice title="Action coverage is incomplete">Some requests could not be confirmed.</Notice> : null}
        <ActionCards rows={others} names={names} now={activityNow} />
        {shownQuestions.length === 0 && !hasActions && !actionGap && selection.coverage !== "incomplete"
          ? <FeedEmpty feed="questions" workspace={workspace} project={project} off={selection.coverage === "off"} /> : null}
        {shownQuestions.some(({ snapshot }) => snapshot.questions.length > 0 && !reportIsRecent(snapshot, activityNow))
          ? <Notice title="Last known questions">These questions may already have been answered.</Notice> : null}
        {!compact || selection.coverage !== "complete" ? <QuestionCoverage selection={selection} className="comp-card comp-pad" /> : null}
        {shownQuestions.length > 0 ? <QuestionCards reports={shownQuestions} project={project} now={now}
          {...(compact && selection.coverage === "complete" && { badge: questionCount })} /> : null}
        <FailedChecks names={names} />
        <ExplicitWaits activity={activity} now={now} compact={compact} />
      </div><ReadOnly project={project}>Reply on the source computer.</ReadOnly></div>;
  } else {
    body = quota.length === 0 ? <FeedEmpty feed="quota" workspace={workspace} project={project} />
      : <div className="comp-grid"><div className="comp-column">
        {!activity.current ? <Notice title="Last known quota">These percentages may have changed. Current capacity is unknown.</Notice> : null}
        <Quota rows={quota} project={project} now={now} />
      </div><ReadOnly project={project}>Each allowance shows its source and observation time. Provider settings stay on the source computer.</ReadOnly></div>;
  }

  return <div className="companion">
    <a href="#companion-title" className="comp-skip">Skip to the content</a>
    <header className="comp-header"><div className="comp-bar">
      <Link className="comp-brand" to={full} aria-label="Upshot, full dashboard">
        <svg aria-hidden="true" viewBox="0 0 512 512">
          <path d="M152 214V306a104 104 0 0 0 208 0V236" fill="none" stroke="currentColor" strokeWidth="48" strokeLinecap="round" />
          <circle className="fill-amber" cx="360" cy="132" r="54" />
        </svg>Upshot
      </Link>
      {nav(false)}
      {receiverLink}
    </div></header>
    <main className="comp-main" ref={main}>
      <div className="comp-heading">
        <div className="comp-title-row"><div className="comp-line"><h1 id="companion-title" tabIndex={-1} ref={heading}>{title}</h1>
          {view === RUNNING.path && activity.count !== null ? <span className="comp-count" aria-label={`${String(activity.count)} running`}>{activity.count}</span> : null}</div>
          <div className="comp-phone-status">{receiverLink}</div>
        </div>
        {projectPicker ? compact
          ? <div className="comp-filters" role="group" aria-label="Filter by project"
            aria-description={view === FEED_NAV.questions.path && allBlockers.length > 0 ? "Counts are confirmed blockers." : undefined}>
            {phoneProjects.map(row => {
              const count = chipCount(row.id);
              return <Link key={row.id ?? "all"} to={linkTo(view, { project: row.id })}
                aria-current={project === row.id ? "true" : undefined}>{row.name}
                {count === null ? null : <span className="comp-chip-count">{count}</span>}
              </Link>;
            })}
          </div>
          : <select className="comp-filter" aria-label="Filter by project" value={project ?? ""}
            onChange={event => { void navigate(linkTo(view, { project: event.target.value || null })); }}>
            <option value="">All projects</option>{listed.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select> : null}
        {ready && !allOff && !unavailableSelection ? view === RUNNING.path
          ? blockers.length === 0 ? <ReportingSources sources={activity.sources} now={now} /> : null
          : subtitles[view] === undefined ? null : <p className="comp-subtitle">{subtitles[view]}</p> : null}
      </div>
      {view === FEED_NAV.questions.path && (!ready || allOff || unavailableSelection) ? <AlertLink connected={connected} /> : null}
      {view === RUNNING.path || view === FEED_NAV.questions.path ? null : allBlockers.length > 0
        ? <Jump to="/companion/needs-you" project={null}>{allBlockers.length} blocked on you</Jump> : null}
      {body}
      <footer className="comp-footer"><span className="comp-line"><Icon name="lock" />Paired viewer · Read only</span>
        <Jump to="/plans" project={ready && !unavailableSelection ? project : null}>Full dashboard</Jump>
      </footer>
    </main>
    {nav(true)}
  </div>;
}

type Activity = ReturnType<typeof companionActivity>;

function Machine({ name }: { name: string }) {
  return <span className="comp-line comp-machine"><Icon name="computer" /><bdi>{name}</bdi></span>;
}

function sourceStatus(source: Activity["sources"][number], now: number) {
  const { status, lastRead, lastContact } = source;
  const current = status === "current";
  const reading = current || ["incomplete report", "T3 read failed", "T3 read pending"].includes(status);
  const read = reading ? lastRead ?? null : null;
  const time = read ?? (current ? lastContact : null);
  if (time === null) {
    if (current) return "Reporting";
    return lastContact === null ? status : `${status} · Last contact ${clockTime(lastContact, now)}`;
  }
  const age = Math.max(0, now - time);
  const elapsed = age < 60_000 ? `${String(Math.floor(age / 1000))}s` : shortDuration(age);
  if (!current) return `${status} · Last read ${elapsed} ago`;
  return `${read === null ? "Contact" : "Read"} ${elapsed} ago`;
}

function ReportingSources({ sources, now }: { sources: Activity["sources"]; now: number }) {
  const reporting = [...Map.groupBy(sources.filter(row => row.status === "current"), row => row.name).values()]
    .map(rows => rows.reduce((latest, row) => (row.lastRead ?? row.lastContact ?? 0) > (latest.lastRead ?? latest.lastContact ?? 0) ? row : latest));
  return reporting.length === 0 ? null : <div className="comp-health">
    {reporting.map(row => <div className="comp-computer" key={row.name}><Machine name={row.name} />
      <span className="comp-small">{sourceStatus(row, now)}</span>
    </div>)}
  </div>;
}

function ActivityGaps({ sources, now }: { sources: Activity["sources"]; now: number }) {
  const gaps = sources.filter(row => row.status !== "current");
  return gaps.length === 0 ? null : <section className="comp-card comp-pad">
    <h2 className="label">Activity coverage</h2>
    <ul className="comp-group comp-small mt-2 wrap-anywhere" aria-label="Activity coverage by project and computer">
      {gaps.map((row, index) => <li key={index}><bdi>{row.project.name}</bdi> · <bdi>{row.name}</bdi> · <span className="text-amber">{sourceStatus(row, now)}</span></li>)}
    </ul>
  </section>;
}

function Running({ activity, now, compact, names }: { activity: Activity; now: number; compact: boolean; names: ReturnType<typeof projectNames> }) {
  const tasks = activity.groups.filter(row => row.tasks.length > 0);
  return <>
    {!activity.complete ? <Notice title="Activity coverage is partial">The receiver shows verified reports. Some work may be missing.</Notice> : null}
    {tasks.length === 0 ? <Blank icon="pulse" title={activity.complete ? "Nothing is running" : "No running tasks were verified"}>Explicit waits appear separately.</Blank> : null}
    {compact ? <PhoneRunning tasks={tasks} complete={activity.complete} now={now} names={names} /> : tasks.map(row => <section key={row.project.id} className="comp-card">
      <div className="comp-cap"><ProjectTitle project={row.project} />
        {row.complete ? <span className="comp-small">{row.tasks.length} running</span> : null}</div>
      <ul className="comp-divided">{row.tasks.map(task => <WorkRow key={task.id} project={row.project.id} task={task} now={now}
        title={task.sliceRef === null ? undefined : names.get(row.project.id)?.titles.get(task.sliceRef)} />)}</ul>
    </section>)}
    <ExplicitWaits activity={activity} now={now} compact={compact} />
  </>;
}

function ExplicitWaits({ activity, now, compact }: { activity: Activity; now: number; compact: boolean }) {
  const waits = activity.groups.flatMap(row => row.waits.map(wait => ({ project: row.project, wait })));
  return waits.length === 0 ? null : <section className="comp-group">
      <h2 className="label">Waiting{activity.complete ? ` · ${String(waits.length)}` : ""}</h2>
      {compact ? waits.map(({ project, wait }) => <div className="comp-card comp-work comp-attention" key={`${project.id}/${wait.id}`}>
        <div className="comp-meta"><bdi>{project.name}</bdi><span className="comp-time">{reportAge(wait.at, now)}</span></div>
        <b className="comp-workname"><Reference value={wait.sliceRef} /></b>
        <div className="comp-meta"><span className="comp-line comp-role text-amber"><Icon name="clock" />{WAIT[wait.state]}</span>
          <Machine name={wait.machine} /></div>
      </div>)
        : waits.map(({ project, wait }) => <div className="comp-card comp-wait" key={`${project.id}/${wait.id}`}>
        <span className="hatched" aria-hidden="true" /><div><b><bdi>{project.name}</bdi> · <Reference value={wait.sliceRef} /></b>
          <p className="comp-small text-amber">{WAIT[wait.state]}</p></div>
        <Machine name={wait.machine} />
      </div>)}
    </section>;
}

function PhoneRunning({ tasks, complete, now, names }: { tasks: Activity["groups"]; complete: boolean; now: number; names: ReturnType<typeof projectNames> }) {
  const rows = tasks.flatMap(row => row.tasks.map(task => ({ project: row.project, task })));
  const sections = [
    { label: "Quiet too long", rows: rows.filter(row => row.task.quietSince !== null) },
    { label: "Running", rows: rows.filter(row => row.task.quietSince === null) },
  ];
  return sections.filter(section => section.rows.length > 0).map(section => <section className="comp-group" key={section.label}>
    <h2 className="label">{section.label}{complete ? ` · ${String(section.rows.length)}` : ""}</h2>
    <ul className="comp-task-list" aria-label={section.label === "Running" ? "Running tasks" : "Quiet tasks"}>
      {section.rows.map(({ project, task }) => <WorkCard key={`${project.id}/${task.id}`} project={project} task={task} now={now} title={task.sliceRef === null ? undefined : names.get(project.id)?.titles.get(task.sliceRef)} />)}
    </ul>
  </section>);
}

function Reference({ value }: { value: string }) {
  const split = value.lastIndexOf("/");
  return split < 0 ? <bdi>{value}</bdi> : <><bdi>{value.slice(0, split)}</bdi><span className="comp-ref">#{value.slice(split + 1)}</span></>;
}

function reportAge(at: number, now: number) {
  return now - at < 60_000 ? "<1m ago" : `${shortDuration(now - at)} ago`;
}

function WorkCard({ project, task, now, title }: { project: ProjectSection; task: Task; now: number; title: string | undefined }) {
  const child = useVerifiedChild(task);
  const role = ROLE[task.role];
  const machine = taskMachineLabel(task);
  const quiet = task.quietSince === null ? null : Date.parse(task.quietSince);
  return <li className={`comp-card comp-work${quiet === null ? "" : " comp-attention"}`}>
    <div className="comp-meta">
      <span className="comp-line"><Icon name={role.icon} className={role.color} /><bdi>{project.name}</bdi></span>
      {task.sliceRef === null ? null : <span className={`comp-role ${role.color}`}>{role.name}</span>}
      <span className={`comp-time${quiet === null ? "" : " text-amber"}`}>{task.startedAt === null ? "Start unknown" : reportAge(Date.parse(task.startedAt), now)}</span>
    </div>
    <b className="comp-workname">{title ?? (task.sliceRef === null ? task.title : <Reference value={task.sliceRef} />)}</b>
    {machine === null ? <span className="comp-machine">Machine unknown</span> : <Machine name={machine} />}
    {child ? <p className="comp-small">Verified subagent</p> : null}
    {task.sliceRef === null ? null : <div className="comp-check"><CheckStatus project={project.id} slice={task.sliceRef} /></div>}
    {quiet === null ? null : <p className="comp-small text-amber">Last checkpoint {reportAge(quiet, now)}</p>}
  </li>;
}

function WorkRow({ project, task, now, title }: { project: string; task: Task; now: number; title: string | undefined }) {
  const child = useVerifiedChild(task);
  const role = ROLE[task.role];
  const machine = taskMachineLabel(task);
  return <li className="comp-row">
    <div><p className="comp-workname">{title ?? (task.sliceRef === null ? <bdi>{task.title}</bdi> : <Reference value={task.sliceRef} />)}</p>
      {task.sliceRef === null ? null : <CheckStatus project={project} slice={task.sliceRef} />}</div>
    <span className={`comp-line comp-role ${role.color}`}><Icon name={role.icon} />{role.name}{child ? " · Subagent" : null}</span>
    {machine === null ? <span className="comp-machine">Machine unknown</span> : <Machine name={machine} />}
    <span className="comp-time">{task.startedAt === null ? "Start unknown" : shortDuration(Math.max(0, now - Date.parse(task.startedAt)))}</span>
  </li>;
}

function ProjectTitle({ project }: { project: ProjectSection }) {
  return <h2 className="comp-line"><span className="comp-symbol"><Icon name="document" /></span><bdi>{project.name}</bdi></h2>;
}

function ReceiverHealth({ activity, activityOff, offFeeds, workspace, now, questionCoverage, planStatus }: {
  activity: Activity; activityOff: boolean; offFeeds: typeof FEEDS[number][];
  workspace: ReturnType<typeof useReceiverWorkspace>; now: number; planStatus: string;
  questionCoverage: ReturnType<typeof receiverQuestions>["coverage"];
}) {
  const sources = activity.sources;
  return <div className="comp-grid">
    <div className="comp-column">
      <section className="comp-card comp-pad"><h2 className="comp-line"><Icon name="computer" />Private receiver</h2>
        <dl className="comp-divided mt-2.5">
          <Status label="This browser"><span className="text-mint">Connected</span></Status>
          <Status label="Access">Read-only viewer</Status>
          <Status label="Network">{location.protocol === "https:" ? "Private HTTPS" : "Local HTTP"}</Status>
        </dl>
      </section>
      <AlertSettingsCard />
      <section className="comp-card comp-pad"><h2>Source computers</h2>
        {sources.length === 0 ? <p className="mt-2.5">{activityOff ? "Activity sharing is off." : "No source reports are available."}</p>
          : <dl className="comp-divided mt-2.5">{sources.map((row, index) => <Status key={index}
            label={<span><bdi>{row.project.name}</bdi><Machine name={row.name} /></span>}>
            {sourceStatus(row, now)}
          </Status>)}</dl>}
      </section>
      <section className="comp-card comp-pad"><h2 className="comp-line"><Icon name="lock" />Receiver administration</h2>
        <p className="mt-2.5">Use the owner session through a verified SSH forward to manage paired viewers, machine grants and plan sources. Manage sharing on each PC in Settings → Machines.</p>
      </section>
    </div>
    <aside className="comp-card comp-pad"><h2>Shared with this viewer</h2>
      <dl className="comp-divided mt-2.5">
        <Status label="Activity">{activityOff ? "Off" : activity.complete ? "Live" : activity.current ? "Partial" : "No current reports"}</Status>
        {FEEDS.map(feed => <Status key={feed} label={FEED_NAV[feed].name}>
          {offFeeds.includes(feed) ? "Off" : feed === "questions" && questionCoverage === "incomplete"
            ? "Incomplete" : workspace?.availability[feed] === "last-known" ? "Snapshot available"
            : feed === "plans" ? planStatus : "Unknown"}
        </Status>)}
      </dl>
      <p className="comp-note">Each optional feed has separate permission. Saved snapshots and live activity expire independently.</p>
    </aside>
  </div>;
}

function Status({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className="comp-between comp-info"><dt>{label}</dt><dd>{children}</dd></div>;
}
