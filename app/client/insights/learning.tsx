import { Link } from "react-router";

import type { Candidate, Learning, LearningGroup } from "../../shared/insights.ts";
import { modelName } from "../../shared/timeline/index.ts";
import { linkTo } from "../frame/index.ts";
import { buttonClass, EmptyState, Notice, ProviderMark } from "../ui/index.ts";
import { describeCandidate, groupName } from "./candidates.ts";
import { Card, Tag } from "./card.tsx";
import { hostName, modelProvider } from "./names.ts";

/** The results that agents recorded on this PC. They are not which model runs now or may run next. */
export function LearningResults({ learning }: { learning: Learning }) {
  const { enabled, chosen, total, groups, problem } = learning;
  const state = problem !== null ? <Tag tone="waiting">Cannot be read</Tag>
    : enabled ? <Tag tone="good">Recording</Tag> : <Tag tone="plain">{chosen ? "Paused" : "Not turned on"}</Tag>;
  return (
    <Card
      about="How often each model's work was accepted at the first try. Models are compared only within the same kind of work. This does not say which model can run now."
      aside={<>{state}<span className="text-xs text-dim">{total === 1 ? "1 result" : `${String(total)} results`}</span></>}
      title="Learning results"
    >
      {problem === null ? null : <Notice icon="warning" title="The results could not be read">{problem}</Notice>}
      {groups.map((group) => <Group key={[group.role, group.taskClass, group.difficulty, group.host ?? ""].join("\n")} group={group} learning={learning} />)}
      {groups.length === 0 && problem === null ? <NoResults enabled={enabled} /> : null}
    </Card>
  );
}

function NoResults({ enabled }: { enabled: boolean }) {
  return (
    <EmptyState action={enabled ? null : <Link className={buttonClass()} to={linkTo("/settings", { section: "learning" })}>Open the learning settings</Link>} icon="insights" title="No results yet">
      {enabled ? "They appear here once agents finish tasks and say how those went." : "Nothing is recorded until you turn it on. The results stay on this PC."}
    </EmptyState>
  );
}

function Group({ group, learning }: { group: LearningGroup; learning: Learning }) {
  return (
    <section className="border-t border-edge pt-3.5">
      <h3 className="flex flex-wrap items-baseline gap-x-2 font-semibold">{groupName(group)}{group.host === null ? null : <span className="text-xs font-normal text-dim">{hostName(group.host)}</span>}</h3>
      <ul className="mt-1 divide-y divide-hair">
        {group.candidates.map((candidate) => <Model key={candidate.model} candidate={candidate} group={group} learning={learning} />)}
      </ul>
    </section>
  );
}

function Model({ candidate, group, learning }: { candidate: Candidate; group: LearningGroup; learning: Learning }) {
  const { model, samples, accepted, interval, cancelled, broken } = candidate;
  const { label, tone, note, share, range } = describeCandidate(candidate, group, learning);
  const others = [...(cancelled === 0 ? [] : [`${String(cancelled)} cancelled`]), ...(broken === 0 ? [] : [`${String(broken)} ended by a broken tool`])].join(", ");
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_[verdict]_auto] items-center gap-x-4 gap-y-1.5 py-3">
      <span className="flex min-w-0 items-center gap-2 font-semibold" title={model}><ProviderMark provider={modelProvider(model)} /><span className="min-w-0">{modelName(model)}</span></span>
      <Tag tone={tone}>{label}</Tag>
      {interval === null ? null : (
        <svg aria-hidden="true" className="col-span-2 h-3 w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 12">
          <rect className="fill-edge" height="4" rx="1" width="100" x="0" y="4" />
          <rect className={tone === "good" ? "fill-mint/55" : "fill-dim/55"} height="8" width={Math.max(0.5, (interval.upper - interval.lower) * 100)} x={interval.lower * 100} y="2" />
          <rect className="fill-ink" height="12" width="0.6" x={Math.min(99.4, accepted / samples * 100)} y="0" />
        </svg>
      )}
      <p className="col-span-2 flex flex-wrap gap-x-3 text-xs text-sub">
        <span>{share}</span>
        {range === null ? null : <span title="A 95% confidence interval">The true share is likely between {range.replace(" to ", " and ")}</span>}
        {others === "" ? null : <span className="text-dim">{others}</span>}
      </p>
      <p className="col-span-2 text-xs text-dim">{note}</p>
    </li>
  );
}
