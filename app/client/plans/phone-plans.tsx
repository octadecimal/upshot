import { isRunning, runningNow } from "../../shared/timeline/index.ts";
import { Link } from "react-router";

import { type NeedsYou, needsYou } from "../../shared/attention.ts";
import type { PlanVersion } from "../../shared/plan.ts";
import type { AvailableProject, ProjectSection } from "../../shared/project.ts";
import { useInbox, useProjects } from "../data/index.ts";
import { linkTo, ProjectFilter, Screen, useParameters } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { Icon, Notice } from "../ui/index.ts";
import { Pips, plural, Tag } from "./marks.tsx";
import { RecentStrip } from "./recent.tsx";
import { type SliceStatus, sliceStatus } from "./slices.ts";
import { coverageOf } from "./work.ts";
import { Decision, NoProjects, unavailableReason } from "./workspace.tsx";

/** Every project with its plans, on a phone. */
export function PhonePlans() {
  const projects = useProjects();
  const { project: chosen } = useParameters();
  const countOf = (id: string | null) => projects.reduce((sum, project) => (
    project.state === "available" && (id === null || id === project.id) ? sum + plansOf(project).length : sum
  ), 0);
  return (
    <Screen title="Plans">
      <ProjectFilter countOf={countOf} path="/plans" />
      <div className="mt-3 flex flex-col gap-6">
        {projects.length === 0 ? <NoProjects /> : projects.filter(({ id }) => chosen === null || id === chosen).map((project) => <Project key={project.id} project={project} />)}
      </div>
    </Screen>
  );
}

/** Every version of one plan, with the one to open first. */
type Versions = [PlanVersion, ...PlanVersion[]];

function plansOf({ planVersions }: AvailableProject): Versions[] {
  return [...Map.groupBy(planVersions, ({ plan }) => plan).values()].flatMap(([first, ...others]): Versions[] => first === undefined ? [] : [[first, ...others]]);
}

const HEADER_LINK = "inline-flex min-h-11 items-center gap-1 font-semibold text-mint";

function Project({ project }: { project: ProjectSection }) {
  const { id, name } = project;
  if (project.state === "unavailable") {
    return <section><h2 className="mb-2 text-lg font-bold">{name}</h2><Notice icon="warning" title="Could not be read">{unavailableReason(project)}</Notice></section>;
  }
  return (
    <section className="flex flex-col gap-2.5">
      <header className="flex flex-wrap items-center gap-x-4">
        <h2 className="min-w-0 flex-auto text-lg font-bold wrap-anywhere">{name}</h2>
        {PAGE.isPhoneListener ? (
          <Link className={HEADER_LINK} to={linkTo("/hub", { project: id })}>Hub<span className="sr-only"> of {name}</span><Icon name="forward" /></Link>
        ) : null}
        {project.slices.length === 0 ? null : (
          <Link className={HEADER_LINK} to={linkTo("/list", { project: id })}>Slices<span className="sr-only"> of {name}</span><Icon name="forward" /></Link>
        )}
      </header>
      {project.decision === null ? null : <Decision decision={project.decision} />}
      <RecentStrip project={project} />
      {coverageOf(project).gaps.map((gap) => <p key={gap} className="text-compact text-amber">{gap}.</p>)}
      <Plans project={project} />
    </section>
  );
}

function Plans({ project }: { project: AvailableProject }) {
  const inbox = useInbox()?.data;
  const needs = inbox === undefined ? null : needsYou(inbox, [project], project.id);
  const commentsOn = (plan: string) => inbox?.replies.filter(({ target }) => target.kind === "paragraph" && target.projectId === project.id && target.plan === plan).length ?? 0;
  const all = plansOf(project);
  const over = all.filter(([{ state }]) => state === "complete" || state === "superseded");
  const card = (versions: Versions) => <PlanCard key={versions[0].plan} comments={commentsOn(versions[0].plan)} needs={needs} project={project} versions={versions} />;
  if (all.length === 0) return <p className="text-sub">No plans yet.</p>;
  return (
    <>
      {all.filter((versions) => !over.includes(versions)).map(card)}
      {over.length === 0 ? null : (
        <details>
          <summary className="min-h-11 py-2.5 font-semibold text-sub">{plural(over.length, "finished plan")}</summary>
          <div className="flex flex-col gap-2.5">{over.map(card)}</div>
        </details>
      )}
    </>
  );
}

interface PlanCardProps {
  project: AvailableProject;
  versions: Versions;
  needs: NeedsYou | null;
  comments: number;
}

function PlanCard({ project, versions: [version, ...others], needs, comments }: PlanCardProps) {
  const { plan, title, state, source } = version;
  const slices = source.kind === "default" ? project.slices.filter((slice) => slice.plan === plan) : [];
  const refs = new Set<string | null>(slices.map(({ ref }) => ref));
  const count = (status: SliceStatus) => slices.filter((slice) => sliceStatus(slice) === status).length;
  const { count: active, isComplete } = runningNow(project, plan);
  const progress = state === "proposed" ? "Proposed · not started" : `${String(count("merged"))} of ${String(slices.length)} merged${active === 0 && isComplete ? "" : ` · ${String(active)}${isComplete ? "" : "+"} running`}`;
  const questions = needs?.questions.filter((question) => question.plan === plan).length ?? 0;
  const isNew = needs?.plans.some((one) => one.plan === plan) ?? false;
  const isQuiet = project.tasks.some((task) => isRunning(task) && task.quietSince !== null && refs.has(task.sliceRef));
  return (
    <Link className="flex flex-col gap-2 rounded-[1.25rem] border border-edge bg-surface px-4 py-3.5" to={linkTo("/plan", { project: project.id, plan, worktree: source.kind === "worktree" ? source.id : null })}>
      <h3 className="font-semibold">{title}</h3>{" "}
      <span className="flex items-center gap-2.5 text-compact text-sub"><Pips project={project} slices={slices} /><span className="flex-1">{progress}</span><Icon className="size-4 text-dim" name="forward" /></span>{" "}
      <span className="flex flex-wrap gap-1.5 empty:hidden">
        {isNew ? <Tag tone="border-sky/45 text-sky">New plan</Tag> : null}
        {questions === 0 ? null : <Tag tone="border-amber/45 text-amber">{plural(questions, "question")}</Tag>}
        {isQuiet ? <Tag tone="border-amber/45 text-amber">Quiet task</Tag> : null}
        {comments === 0 ? null : <Tag>{plural(comments, "comment")}</Tag>}
        {source.kind === "worktree" ? <Tag>{`Only in ${branchOf(version)}`}</Tag> : others.length === 0 ? null : <Tag>{`Also in ${others.map(branchOf).join(", ")}`}</Tag>}
      </span>
    </Link>
  );
}

function branchOf({ source }: PlanVersion): string {
  return source.kind === "default" ? "the default branch" : source.branch ?? "a worktree";
}
