import { useState } from "react";
import { Link } from "react-router";

import { narrowInbox, narrowProject, runningWords, unplacedThings } from "../../shared/project-entry.ts";
import { needsYou } from "../../shared/attention.ts";
import type { AvailableProject, OverviewSection, ProjectSection } from "../../shared/project.ts";
import { providerOf } from "../../shared/timeline/index.ts";
import { useInbox, useNow, useOverview, useProject, useProjects, useQuota } from "../data/index.ts";
import { areaMark, areaName, entriesOf, linkTo, Screen, useFirstView } from "../frame/index.ts";
import { Choice, clockTime, Meter, Popover, type Provider, ProviderMark } from "../ui/index.ts";
import { plural, ProgressBar } from "./marks.tsx";
import { allocation, coverageOf, nameOf, runningTasks, worktreeSummary } from "./work.ts";
import { Decision, NoProjects, unavailableReason } from "./workspace.tsx";

const box = "rounded-xl border border-edge bg-surface";
type Filter = "all" | "active" | "waiting";
type OverviewRow = OverviewSection["projects"][number];
interface Entry { row: OverviewRow; area: string | null; needs: number; decision: boolean }

/** All projects on a wide page: what waits for the person, how far each project is, and which models work. */
export function Overview() {
  const overview = useOverview()?.data;
  const projects = useProjects();
  const inbox = useInbox()?.data ?? null;
  const [filter, setFilter] = useState<Filter>("all");
  if (overview === undefined || overview.projects.length === 0) return <Screen title="All projects"><NoProjects /></Screen>;
  const needsOf = (id: string) => inbox === null ? 0 : needsYou(inbox, projects, id).count;
  const decisions = projects.flatMap((project) => project.state === "available" && project.decision !== null ? [{ id: project.id, name: project.name, decision: project.decision }] : []);
  const groups = overview.projects.map((row) => {
    const repository = projects.find(project => project.id === row.id);
    const whole: Entry = { row, area: null, needs: needsOf(row.id), decision: decisions.some(one => one.id === row.id) };
    const children: Entry[] = repository?.state !== "available" ? [] : entriesOf(repository, inbox).map(area => {
      const entry = narrowProject(repository, area);
      const needs = inbox === null ? 0 : needsYou(narrowInbox(inbox, repository, area), [entry], row.id).count;
      return { row: { ...row, name: areaName(area), progress: entry.progress, activeCount: entry.activeCount }, area, needs, decision: entry.decision !== null };
    });
    return { whole, children };
  });
  const all = groups.flatMap(({ whole, children }) => [whole, ...children]);
  const rows: Record<Filter, Entry[]> = {
    all, active: all.filter(({ row }) => row.activeCount.verified > 0),
    waiting: all.filter(({ needs, decision }) => needs > 0 || decision),
  };
  const hasGroups = groups.some(({ children }) => children.length > 0);
  const projectTotal = groups.reduce((sum, { children }) => sum + (children.length === 0 ? 1 : children.filter(({ area }) => area !== "").length), 0);
  const least = overview.activeCount.coverage === "incomplete" || all.some(({ row }) => row.activeCount.coverage === "incomplete") ? "+" : "";
  return (
    <Screen title="All projects">
      <div className="flex flex-col gap-3">
        {decisions.map(({ id, name, decision }) => <Decision key={id} decision={decision} name={name} to={linkTo("/list", { project: id })} />)}
        <section aria-labelledby="projects" className={box}>
          <header className="flex flex-wrap items-center gap-3 border-b border-hair px-3.5 py-2.5">
            <h2 className="text-sm font-semibold" id="projects">{hasGroups ? "All projects" : plural(overview.projects.length, "project")}</h2>
            {hasGroups ? <p className="text-sub">{plural(groups.length, "repository", "repositories")}, {plural(projectTotal, "project")}</p> : null}
            <p className="flex-1 text-sub">{runningWords(overview.activeCount)}</p>
            <Choice
              label="Which projects"
              options={[
                { value: "all", label: `All ${String(rows.all.length)}` },
                { value: "active", label: `Active ${String(rows.active.length)}${least}` },
                { value: "waiting", label: `Waiting ${String(rows.waiting.length)}` },
              ]}
              value={filter}
              onChange={setFilter}
            />
          </header>
          {rows[filter].length === 0
            ? <p className="px-3.5 py-6 text-center text-sub">{filter === "active" ? "No project has a task that surely runs." : "Nothing waits for you."}</p>
            : <ul className="divide-y divide-hair">{groups.map(({ whole, children }) => {
              const visible = children.filter(entry => rows[filter].includes(entry));
              const showWhole = rows[filter].includes(whole);
              if (!showWhole && visible.length === 0) return null;
              if (children.length === 0) return <Row key={whole.row.id} {...whole} />;
              return <li key={whole.row.id}><ul aria-label={whole.row.name} className="divide-y divide-hair">
                {showWhole ? <Row {...whole} grouped /> : <li className="px-3.5 py-2 text-xs font-semibold text-sub">{whole.row.name}</li>}
                {visible.map(entry => <Row key={entry.area} {...entry} grouped />)}
              </ul></li>;
            })}</ul>}
        </section>
        <Models projects={projects} running={overview.activeCount} />
      </div>
    </Screen>
  );
}

function Row({ row: { id, name, progress, activeCount }, needs, area, grouped = false }: Entry & { grouped?: boolean }) {
  const section = useProject(id);
  const now = useNow();
  const inbox = useInbox()?.data ?? null;
  const first = useFirstView();
  const project = section?.data.state === "available" ? narrowProject(section.data, area) : null;
  const worktrees = project === null ? null : worktreeSummary(project);
  const runningTone = activeCount.verified === 0 ? "text-sub" : "font-medium";
  return (
    <li className="grid grid-cols-[minmax(12rem,1.2fr)_minmax(12rem,1fr)_minmax(12rem,1.2fr)_minmax(9rem,0.7fr)] items-center gap-x-5 gap-y-1 px-3.5 py-2.5 max-[900px]:grid-cols-2">
      <div className={area === null ? "min-w-0" : "ml-3 min-w-0 border-l border-edge pl-3"}>
        {area === null || area === "" ? null : <span aria-hidden="true" className={`mr-2 ${areaMark(project?.projects?.indexOf(area) ?? -1)}`} />}
        <Link className="text-sm font-semibold underline-offset-2 hover:underline" to={linkTo(first, { project: id, area })}>{name}</Link>
        {grouped && area === null ? <span className="ml-2 text-xs text-dim">whole repository, {plural(project?.projects?.length ?? 0, "project")}</span> : null}
        {worktrees === null ? null : <p className="text-xs text-dim">{`${worktrees.count} linked worktree${worktrees.count === "1" ? "" : "s"}${worktrees.changed === 0 ? "" : ` · ${String(worktrees.changed)} with changes`}`}</p>}
      </div>
      <div>
        {area === "" && project !== null && (progress?.total ?? 0) === 0 ? <span className="text-sub">{plural(unplacedThings(project, inbox), "thing")}</span> : progress === null ? <span className="text-sub">{project === null ? "Progress not known" : "No plans"}</span> : (
          <>
            <p className="flex flex-wrap items-center gap-x-2.5"><ProgressBar done={progress.completed} total={progress.total} />{`${String(progress.completed)} of ${String(progress.total)} merged`}</p>
            {progress.inProgress === 0 ? null : <p className="text-xs text-mint">{plural(progress.inProgress, "slice")} in progress</p>}
          </>
        )}
      </div>
      <div>
        {area === null ? <p className={runningTone}>{runningWords(activeCount)}</p>
          : <Link className={`underline-offset-2 hover:underline ${runningTone}`} to={linkTo("/running", { project: id, area })}>{runningWords(activeCount)}</Link>}
        {project === null ? null : <RunningModels project={project} />}
      </div>
      <div className="flex flex-col items-start gap-0.5 text-xs">
        {needs === 0 ? null : <Link className="font-semibold text-amber underline-offset-2 hover:underline" to={linkTo("/needs-you", { project: id, area })}>{plural(needs, "thing needs you", "things need you")}</Link>}
        {area === null ? <Coverage project={section?.data ?? null} /> : null}
        {section === null || section.stale === null ? null : <span className="text-amber">{`Not read since ${clockTime(Date.parse(section.stale.since), now)}`}</span>}
      </div>
    </li>
  );
}

function RunningModels({ project }: { project: AvailableProject }) {
  const models = [...new Map(runningTasks([project]).map((task) => [task.model, task])).values()];
  if (models.length === 0) return null;
  return (
    <ul className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-sub">
      {models.map((task) => <li key={task.model} className="inline-flex items-center gap-1.25" title={task.model ?? undefined}><ProviderMark provider={providerOf(task)} />{nameOf(task.model)}</li>)}
    </ul>
  );
}

/** Whether Upshot knows all that happens in a project. Pressing it says what is missing. */
function Coverage({ project }: { project: ProjectSection | null }) {
  if (project === null) return <span className="text-dim">Not read yet</span>;
  const gaps = project.state === "unavailable" ? [unavailableReason(project)] : coverageOf(project).gaps.map((gap) => `${gap}.`);
  if (gaps.length === 0) return <span className="text-dim">Everything read</span>;
  return (
    <Popover
      button={<>{project.state === "unavailable" ? "Could not be read" : "Not everything is known"}<span className="sr-only"> about {project.name}</span></>}
      buttonClass="min-h-6 text-left font-semibold text-amber underline decoration-dotted underline-offset-2"
      label={`What is not known about ${project.name}`}
    >
      {gaps.map((gap) => <p key={gap}>{gap}</p>)}
    </Popover>
  );
}

const COLORS: Readonly<Record<Provider, string>> = { claude: "bg-amber", codex: "bg-sky", antigravity: "bg-violet", other: "bg-sub" };

/** Which models the running tasks use, with what is left for each. */
function Models({ projects, running }: { projects: readonly ProjectSection[]; running: OverviewSection["activeCount"] }) {
  const models = allocation(runningTasks(projects), useQuota()?.data.pools ?? []);
  return (
    <section aria-labelledby="models" className={`${box} px-3.5 py-2.5`}>
      <header className="flex flex-wrap items-baseline gap-3"><h2 className="text-sm font-semibold" id="models">Models at work</h2><p className="text-sub">{runningWords(running)}</p></header>
      {models.length === 0 ? <p className="mt-2 text-sub">No running task has reported its model.</p> : (
        <>
          <div aria-hidden="true" className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full">{models.map(({ model, provider, count }) => <i key={model} className={COLORS[provider]} style={{ flexGrow: count }} />)}</div>
          <ul className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-x-6 gap-y-1.5">
            {models.map(({ model, name, provider, count, left, isStale }) => (
              <li key={model} className="flex items-center gap-2" title={model ?? undefined}>
                <ProviderMark provider={provider} />
                <span className="min-w-0 flex-1"><b className="font-semibold">{name}</b> <span className="text-sub">{plural(count, "task")}</span></span>
                <Meter isStale={isStale} label={`Capacity for ${name}`} left={left} />
                <span className="w-24 text-right text-xs text-sub">{left === null ? "No reading" : `${String(Math.round(left))}% left${isStale ? ", old" : ""}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
