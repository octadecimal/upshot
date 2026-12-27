import type { ReactNode } from "react";
import { Link } from "react-router";

import type { NeedsYou, ProjectPlan } from "../../shared/attention.ts";
import { hasNoResult, type Question } from "../../shared/inbox.ts";
import type { ProjectSection } from "../../shared/project.ts";
import { useNow } from "../data/index.ts";
import { useProjectLink } from "../frame/index.ts";
import { clockTime, Icon, ProviderMark, ReplyMark, shortDuration } from "../ui/index.ts";
import { CloseButton } from "./outcome.tsx";
import { agentName, commentLink, placeOf, questionLink, replyText, Tag, Where } from "./parts.tsx";
import { changedAt, type Listed } from "./situation.ts";
import { agentPresence, inOrder } from "./words.ts";

/** What a phone's card and a desktop's row show of one thing that waits for the person. */
interface Need {
  key: string;
  to: string;
  kind: "question" | "changed" | "plan" | "chat";
  where: ReactNode;
  text: string;
  time: string | null;
  isUrgent: boolean;
  foot: string;
  action: string;
}

type LinkOf = (question: Question) => string;

function useNeeds({ questions, plans, chat }: NeedsYou, projects: readonly ProjectSection[], linkOf: LinkOf): { title: string; needs: Need[] }[] {
  const linkTo = useProjectLink();
  const now = useNow();
  const ofQuestion = (question: Question): Need => {
    const { id, provider, previous, text, answerIn } = question;
    const agent = agentName(provider);
    const isIdle = agentPresence(question, projects.find((project) => project.id === question.projectId)) === "idle";
    const age = now - Date.parse(question.askedAt);
    const common = { key: id, to: linkOf(question), text, time: age < 60_000 ? "now" : shortDuration(age), where: <><ProviderMark provider={provider} /><Where place={placeOf(question, projects)} /></> };
    if (answerIn === "chat") return { ...common, kind: "chat", isUrgent: false, foot: `Answer in ${provider === "other" ? "the agent" : agent}'s chat`, action: "Read" };
    const foot = isIdle ? `${agent} is idle and reads it at its next run` : `${agent} waits for your answer`;
    return previous === null ? { ...common, kind: "question", isUrgent: !isIdle, foot, action: "Answer" } : { ...common, kind: "changed", isUrgent: !isIdle, foot, action: "Read again" };
  };
  const ofPlan = ({ projectId, plan, title, source }: ProjectPlan): Need => {
    const to = linkTo("/plan", { project: projectId, plan, worktree: source.kind === "worktree" ? source.id : null });
    const { project } = placeOf({ projectId, plan: null, sliceRef: null }, projects);
    return {
      key: to, to, kind: "plan", text: title, time: null, isUrgent: false, action: "Read",
      where: <><Icon className="size-3.5 flex-none" name="document" /><Where place={{ project, plan: "New plan", sliceId: null }} /></>,
      foot: source.kind === "default" ? "On the default branch" : source.branch === null ? "In a worktree without a branch" : `On branch ${source.branch}`,
    };
  };
  return [
    { title: "Questions", needs: inOrder(questions, projects).map(ofQuestion) },
    { title: "Plans to read", needs: plans.map(ofPlan) },
    { title: "Waiting in chat", needs: chat.map(ofQuestion) },
  ].filter(({ needs }) => needs.length > 0);
}

const STRIPES: Readonly<Record<Need["kind"], string>> = { question: "hatched", changed: "bg-rose", plan: "bg-sky", chat: "bg-dim" };
const DOTS: Readonly<Record<Need["kind"], string>> = { question: "border-amber hatched", changed: "border-rose bg-rose/45", plan: "border-sky", chat: "border-dim" };

/** A part of a phone's screen, under its own small heading. */
export function Group({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="label mb-2.5">{title} {count === undefined ? null : <span className="text-ink">{count}</span>}</h2>
      {children}
    </section>
  );
}

/** What waits for the person, as a phone's cards. */
export function NeedCards({ needs: all, projects }: { needs: NeedsYou; projects: readonly ProjectSection[] }) {
  return useNeeds(all, projects, questionLink).map(({ title, needs }) => (
    <Group key={title} count={needs.length} title={title}>
      <ul className="flex flex-col gap-2.5">
        {needs.map(({ key, to, kind, where, text, time, isUrgent, foot, action }) => (
          <li key={key}>
            <Link className="relative block overflow-hidden rounded-2xl border border-edge bg-surface py-3 pr-3.5 pl-5 hover:bg-panel" to={to}>
              <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.25 ${STRIPES[kind]}`} />
              <span className="flex items-center gap-2 text-sm text-sub">{where}{time === null ? null : <span className={`flex-none font-mono text-compact font-semibold ${isUrgent ? "text-amber" : "text-dim"}`}>{time}</span>}</span>
              {kind === "changed" ? <span className="mt-1.5 block"><Tag tone="rose">Question changed</Tag></span> : null}
              <span className="mt-1.5 line-clamp-6 text-[1.0625rem]/snug font-semibold">{text}</span>
              <span className="mt-2 flex items-center justify-between gap-3 text-sm text-sub">
                <span className="min-w-0">{foot}</span>
                <span className="flex flex-none items-center gap-1 text-[0.9375rem] font-semibold text-mint">{action}<Icon name="forward" /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Group>
  ));
}

const ROW = `flex gap-3 border-l-2 border-transparent px-3.5 py-3 -outline-offset-2 hover:bg-hover
  aria-[current=true]:border-mint aria-[current=true]:bg-mint/10`;

/** The same as the rows of the desktop's list. */
export function NeedRows({ needs: all, projects, selected, linkOf }: { needs: NeedsYou; projects: readonly ProjectSection[]; selected: string | null; linkOf: LinkOf }) {
  return useNeeds(all, projects, linkOf).map(({ title, needs }) => (
    <RowGroup key={title} title={title}>
      <ul className="divide-y divide-edge">
        {needs.map(({ key, to, kind, where, text, time, isUrgent, foot }) => (
          <li key={key}>
            <NeedRow {...{ to, kind, where, text, time, isUrgent, foot }} selected={key === selected} />
          </li>
        ))}
      </ul>
    </RowGroup>
  ));
}

export function NeedRow({ to, kind, where, text, time, isUrgent, foot, selected }: Omit<Need, "key" | "action"> & { selected: boolean }) {
  return <Link preventScrollReset aria-current={selected ? "true" : undefined} className={ROW} to={to}>
    <span aria-hidden="true" className={`mt-0.5 size-3.25 flex-none rounded-full border-[1.5px] ${DOTS[kind]}`} />
    <span className="min-w-0 flex-1">
      <span className="line-clamp-3 font-semibold wrap-anywhere">{text}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-sub">{where}</span>
      <span className={`block text-xs ${kind === "changed" ? "text-rose" : "text-dim"}`}>{kind === "changed" ? "Question changed" : foot}</span>
    </span>
    {time === null ? null : <span className={`flex-none font-mono text-xs ${isUrgent ? "text-amber" : "text-dim"}`}>{time}</span>}
  </Link>;
}

export function RowGroup({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-edge"><h2 className="label px-3.5 pt-3 pb-1.5">{title}</h2>{children}</section>;
}

interface ReplyRowsProps {
  listed: readonly Listed[];
  projects: readonly ProjectSection[];
  /** The ID of the question that is open beside the list. */
  selected?: string | null;
  linkOf?: LinkOf;
}

/** What the person sent, with its state. A comment leads to its paragraph. */
export function ReplyRows({ listed, projects, selected = null, linkOf = questionLink }: ReplyRowsProps) {
  const linkTo = useProjectLink();
  const now = useNow();
  return (
    <ul className="divide-y divide-edge overflow-hidden phone:rounded-2xl phone:border phone:border-edge phone:bg-surface">
      {listed.map(({ reply, question }) => {
        const { target, state } = reply;
        const { title } = replyText(reply);
        const isStuck = hasNoResult(reply, now);
        const about = target.kind === "paragraph" ? `On: ${target.excerpt}` : `You: ${title}`;
        const place = question !== null ? placeOf(question, projects) : target.kind === "paragraph" ? placeOf({ ...target, sliceRef: null }, projects) : null;
        return (
          <li key={reply.id}>
            <Link preventScrollReset={question !== null} aria-current={question?.id === selected ? "true" : undefined} className={ROW} to={question === null ? commentLink(reply, linkTo) : linkOf(question)}>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-semibold phone:text-[0.9375rem]">{question?.text ?? title}</span>
                <span className="mt-0.5 line-clamp-1 text-sub phone:text-sm">{about}</span>
                {place === null ? null : <span className="flex items-center gap-1 text-xs text-dim phone:text-sm">{question === null ? <span className="flex-none">Comment ·</span> : null}<Where place={place} /></span>}
              </span>
              <span className="flex flex-none flex-col items-end gap-0.5">
                <ReplyMark state={state} />
                {isStuck ? <span className="text-xs text-amber">no result</span> : null}
                <span className="font-mono text-2xs text-dim phone:text-xs">{clockTime(Date.parse(changedAt(reply)), now)}</span>
              </span>
            </Link>
            {question === null && isStuck ? <div className="px-3.5 pb-3"><CloseButton reply={reply} /></div> : null}
          </li>
        );
      })}
    </ul>
  );
}
