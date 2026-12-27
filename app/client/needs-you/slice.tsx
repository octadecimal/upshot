import { Link } from "react-router";

import type { Question, Reply } from "../../shared/inbox.ts";
import type { Slice } from "../../shared/project.ts";
import { useNow } from "../data/index.ts";
import { useProjectLink } from "../frame/index.ts";
import { buttonClass, clockTime, Icon, shortDuration, type Stage, StageMark } from "../ui/index.ts";
import { agentName, type Place } from "./parts.tsx";
import type { Presence } from "./words.ts";

interface SliceProps {
  question: Question;
  reply: Reply | null;
  place: Place;
  presence: Presence;
}

const STATES: Readonly<Record<Slice["state"], readonly [stage: Stage, text: string]>> = {
  proposed: ["planning", "Proposed"],
  authorized: ["not-started", "Ready to start"],
  "in progress": ["unknown", "In progress"],
  merged: ["merged", "Merged"],
  "not kept": ["not-started", "Not kept"],
  superseded: ["not-started", "Superseded"],
};

/** What the slice waits for, as far as this question says it. Otherwise its state in the plan. */
function statusOf(slice: Slice, { question, reply, presence }: SliceProps, now: number): { stage: Stage; text: string } {
  if (reply?.state === "waiting") return { stage: "waiting", text: "Waits until the agent reads your reply" };
  if (question.state === "open" && slice.state !== "merged") {
    if (question.answerIn === "chat") return { stage: "waiting", text: `Waiting on you in ${question.provider === "other" ? "the agent" : agentName(question.provider)}'s chat` };
    const time = shortDuration(now - Date.parse(question.askedAt));
    return { stage: "waiting", text: presence === "idle" ? `Waiting on you for ${time}, agent idle` : `Waiting on you for ${time}` };
  }
  const [stage, text] = STATES[slice.state];
  return { stage, text };
}

/** The slice that the question blocks, above it on a phone. */
export function SliceCard(props: SliceProps) {
  const linkTo = useProjectLink();
  const now = useNow();
  const { question: { projectId }, place: { slice } } = props;
  if (slice === null) return null;
  const { stage, text } = statusOf(slice, props, now);
  return (
    <Link className="flex min-h-14 items-center gap-3 rounded-2xl border border-edge bg-surface px-3.5 py-2.5 hover:bg-panel" to={linkTo("/slice", { project: projectId, slice: slice.ref })}>
      <StageMark stage={stage} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-semibold">#{slice.id} {slice.title}</span>
        <span className={`block text-sm ${stage === "waiting" ? "text-amber" : "text-sub"}`}>{text}</span>
      </span>
      <Icon className="size-5 text-dim" name="forward" />
    </Link>
  );
}

/** The same slice beside the question on a wide page, with what else is known about it. */
export function SliceAside(props: SliceProps) {
  const linkTo = useProjectLink();
  const now = useNow();
  const { question: { projectId }, place: { slice, plan } } = props;
  if (slice === null) return null;
  const { stage, text } = statusOf(slice, props, now);
  const { startedAt, merge, prs } = slice;
  const facts = [
    ...startedAt === null ? [] : [["Started", clockTime(Date.parse(startedAt), now)] as const],
    ...merge === null ? [] : [["Merge", merge === "on green" ? "when its checks pass" : "after your test"] as const],
    ...prs.length === 0 ? [] : [["Pull request", prs.map(({ number }) => `#${String(number)}`).join(", ")] as const],
  ];
  return (
    <aside aria-label="The slice" className="flex flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 compact:hidden">
      <p className="flex items-center gap-1.5 text-xs text-sub"><span className="truncate">{plan}</span><SliceNumber id={slice.id} /></p>
      <h2 className="text-sm/tight font-semibold">{slice.title}</h2>
      <p className={`flex items-center gap-1.75 font-semibold ${stage === "waiting" ? "text-amber" : "text-sub"}`}><StageMark stage={stage} />{text}</p>
      {facts.length === 0 ? null : (
        <dl className="flex flex-col gap-1.5">
          {facts.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-3"><dt className="text-dim">{name}</dt><dd className="text-right font-mono text-xs">{value}</dd></div>
          ))}
        </dl>
      )}
      <Link className={buttonClass()} to={linkTo("/plan", { project: projectId, plan: slice.plan, slice: slice.ref })}>Read this slice in the plan</Link>
    </aside>
  );
}

/** A slice's number in a box, at the end of a path. */
export function SliceNumber({ id }: { id: string }) {
  return <span className="flex-none rounded-md border border-edge-strong bg-elev px-1.5 text-xs font-semibold text-ink">#{id}</span>;
}
