import type { ReactNode } from "react";

import type { Policy } from "../../shared/insights.ts";
import { useNow } from "../data/index.ts";
import { linkTo, useParameters } from "../frame/index.ts";
import { longDuration, Notice, Tab, Tabs } from "../ui/index.ts";
import { Card, Tag } from "./card.tsx";
import { type EffectivePolicy, policyFor, type Source } from "./policy.ts";

/** The rules that choose who does a task, from a project's tracked file and the person's own. */
export function RoutingPolicy({ policy }: { policy: Policy }) {
  const { project: chosen } = useParameters();
  const now = useNow();
  const effective = policyFor(policy, chosen, now);
  const { project } = effective;
  return (
    <Card about={project === null ? "Your own rules. Choose a project to see its rules with them." : `What counts in ${project.name}: the project's rules, then yours.`} title="Routing policy">
      {policy.projects.length < 2 ? null : (
        <Tabs className="flex-wrap self-start" label="Rules of">
          <Tab isCurrent={project === null} to={linkTo("/insights")}>Only yours</Tab>
          {policy.projects.map(({ id, name }) => <Tab key={id} isCurrent={id === project?.id} to={linkTo("/insights", { project: id })}><span className="max-w-[min(16rem,60vw)] truncate" title={name}>{name}</span></Tab>)}
        </Tabs>
      )}
      {policy.personal.problem === null ? null : <Notice icon="warning" title="Your rules count for nothing now">{policy.personal.problem}</Notice>}
      {project === null || project.problem === null ? null : <Notice icon="warning" title="The project's rules count for nothing now">{project.problem}</Notice>}
      <Rules effective={effective} />
      <p className="text-xs text-dim">
        {project === null ? null : <>{project.layer === null ? "The project has no" : "The project's rules are in its"} <code className="font-mono">.upshot-routing.json</code>. </>}
        {policy.personal.layer === null ? "You have no rules of your own." : <>Yours are in <code className="font-mono">~/.upshot-routing/preferences.json</code>.</>}
      </p>
    </Card>
  );
}

function Rules({ effective: { strategy, pins, allowed, preferred, timed, paid, maxCost } }: { effective: EffectivePolicy }) {
  return (
    <dl className="grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[7.5rem_minmax(0,1fr)]">
      <Row name="Strategy"><b className="font-semibold">{strategy.name}</b> <From>{strategy.from}</From></Row>
      <Row name="Timed rules">
        {timed.length === 0 ? "None" : timed.map(({ from, left }) => (
          <p key={from}>{left === null ? <><Tag tone="plain">Ended</Tag> <From>{from}</From></> : <><Tag tone="waiting">{`${longDuration(left)} left`}</Tag> <From>{from}</From></>}</p>
        ))}
      </Row>
      <Row name="Must match"><Sources none="Nothing" sources={pins} /></Row>
      <Row name="Allowed"><Sources none="Every route" sources={allowed} /></Row>
      <Row name="Preferred"><Sources none="No order" sources={preferred} /></Row>
      <Row name="Paid use">{paid}</Row>
      <Row name="Highest cost">{maxCost}</Row>
    </dl>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="contents max-[479px]:block">
      <dt className="text-sub">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Sources({ sources, none }: { sources: readonly Source[]; none: string }) {
  if (sources.length === 0) return none;
  return sources.map(({ from, rules }) => (
    <div key={from}>
      <ol className="font-mono text-xs/[1.7]">{rules.map((rule, number) => <li key={number}>{rule}</li>)}</ol>
      <From>{from}</From>
    </div>
  ));
}

function From({ children }: { children: string }) {
  return <span className="text-xs text-dim">{children}</span>;
}
