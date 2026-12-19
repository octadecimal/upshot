import { useState } from "react";

import { CLOSED_BY_PERSON, hasNoResult, type Question, type Reply } from "../../shared/inbox.ts";
import { useIsConnected, useNow } from "../data/index.ts";
import { Button, clockTime, Icon, ProviderMark, shortDuration } from "../ui/index.ts";
import { ConfirmClose } from "./confirm.tsx";
import { bodyOf, type Draft } from "./drafts.ts";
import { agentName, EARLIER_OPTION, HERE, replyText } from "./parts.tsx";
import type { Blocked } from "./situation.ts";
import type { Presence } from "./words.ts";

/** When the agent will read an answer. Only a report of the agent itself tells whether it runs. */
export function deliveryText({ provider }: Question, presence: Presence): string {
  const agent = agentName(provider);
  switch (presence) {
    case "running": return `${agent} reads your answer at its next checkpoint. You can change it until then.`;
    case "idle": return `${agent}'s session is idle. It reads your answer when the session next runs. Starting it stays in chat on your PC.`;
    case "unknown": return `${agent} reads your answer at its next checkpoint, or when its session next runs. You can change it until then.`;
  }
}

/** The same beside the button that sends. An idle agent is worth knowing about before the person waits for it. */
export function Delivery({ question, presence }: { question: Question; presence: Presence }) {
  const isIdle = presence === "idle";
  return (
    <p className={`flex min-w-50 flex-1 items-start gap-2 text-xs phone:text-sm ${isIdle ? "text-amber" : "text-sub"}`}>
      {isIdle ? <Icon name="clock" /> : null}<span>{deliveryText(question, presence)}</span>
    </p>
  );
}

/** Why a reply or comment was not used. */
export function unusedText({ outdatedBecause }: Reply, provider: Question["provider"]): string {
  const agent = agentName(provider);
  switch (outdatedBecause) {
    case "question-changed": return `${agent} changed the question after your reply, so it was not used.`;
    case "answered-in-chat": return "The question was answered in chat, so your reply was not used.";
    case "withdrawn": return `${agent} withdrew the question before it read your reply.`;
    case "dismissed": return "The question was dismissed, so your reply was not used.";
    case "paragraph-changed": return "The paragraph changed before an agent read your comment.";
    case "version-gone": return "That version of the plan is gone, and no agent read your comment.";
    case undefined: return "What it was about changed, so it was not used.";
  }
}

const box = "rounded-xl border px-3.5 py-3 phone:rounded-2xl";

/** The person's own words, as they were sent. */
export function SentReply({ reply }: { reply: Reply }) {
  const now = useNow();
  const { title, note } = replyText(reply);
  const { from, sentAt } = reply;
  return (
    <section aria-label="Your reply" className={`${box} max-w-130 self-start rounded-br-sm border-edge-strong bg-elev phone:w-full phone:max-w-none`}>
      <p className="text-xs text-sub phone:text-compact">Your reply · {clockTime(Date.parse(sentAt), now)}{from.kind === "device" ? ` · ${from.name}` : null}</p>
      <p className="mt-1 text-sm font-semibold whitespace-pre-wrap phone:text-base">{title}</p>
      {note === null ? null : <p className="mt-0.5 whitespace-pre-wrap text-sub phone:text-[0.9375rem]">{note}</p>}
    </section>
  );
}

const STEPS = [["Saved", "sentAt"], ["Picked up", "pickedUpAt"], ["Done", "doneAt"]] as const;
const reached = "border-mint bg-mint";

/** How far the reply is, and what happens next. */
export function Track({ question, reply, presence }: { question: Question; reply: Reply; presence: Presence }) {
  const now = useNow();
  const isStuck = hasNoResult(reply, now);
  const { head, text } = trackWords(question, reply, presence, now);
  const current = { waiting: 1, "picked-up": 2, done: 3, outdated: 1 }[reply.state];
  return (
    <section aria-label="What became of it" className={`${box} max-w-130 border-edge bg-bg phone:max-w-none phone:bg-surface`}>
      <ol className="mb-3 grid grid-cols-3">
        {STEPS.map(([name, field], index) => {
          const time = reply[field];
          const look = index < current ? reached : index > current ? "border-edge-strong bg-bg" : reply.state === "waiting" ? "border-amber hatched" : "border-mint bg-conic from-mint from-50% to-transparent to-0%";
          return (
            <li key={name} className={`relative flex flex-col items-center gap-1 text-xs font-semibold phone:text-compact ${index < current ? "text-ink" : index === current ? "text-sub" : "text-dim"}`}>
              {index === 0 ? null : <span aria-hidden="true" className={`absolute top-2 right-1/2 h-0.5 w-full ${index <= current ? "bg-mint" : "bg-edge-strong"}`} />}
              <span aria-hidden="true" className="relative z-1 grid size-4.5 place-items-center rounded-full bg-bg">
                <span className={`grid size-4.5 place-items-center rounded-full border-2 ${look}`}>
                  {index < current ? <span className="h-1 w-2 -translate-y-px -rotate-45 border-b-2 border-l-2 border-on-fill" /> : null}
                </span>
              </span>
              {name}
              <span className="min-h-4 font-mono text-2xs font-medium text-dim phone:text-xs">{time === null ? <span className="sr-only">not yet</span> : clockTime(Date.parse(time), now)}</span>
            </li>
          );
        })}
      </ol>
      <h3 className="text-sm font-semibold phone:text-base">{head}</h3>
      <p className="mt-0.5 text-sub phone:text-[0.9375rem]">{text}</p>
      {isStuck ? <CloseButton reply={reply} /> : null}
    </section>
  );
}

export function trackWords(question: Question, reply: Reply, presence: Presence, now: number): { head: string; text: string } {
  const agent = agentName(reply.pickedUpBy ?? question.provider);
  const ago = (time: string | null) => time === null ? "some time" : shortDuration(now - Date.parse(time));
  switch (reply.state) {
    case "waiting": return { head: presence === "idle" ? "Saved. The agent is idle" : `Waiting for ${agent === "The agent" ? "the agent" : agent} to read it`, text: deliveryText(question, presence) };
    case "picked-up": return hasNoResult(reply, now)
      ? { head: "Picked up, no result", text: `${agent} read this ${ago(reply.pickedUpAt)} ago and has not said what it did. Ask in chat, or close it.` }
      : { head: `${agent} picked it up`, text: `Read ${ago(reply.pickedUpAt)} ago. To change course now, tell the agent in chat.` };
    case "done": return reply.result === CLOSED_BY_PERSON
      ? { head: CLOSED_BY_PERSON, text: `${agent} read it and never said what it did.` }
      : { head: "Done", text: `Finished ${ago(reply.doneAt)} ago. Nothing more is needed from you here.` };
    case "outdated": return { head: "Not used", text: unusedText(reply, question.provider) };
  }
}

/** Offers to give up on something that was picked up and has no result. */
export function CloseButton({ reply }: { reply: Reply }) {
  const [isAsking, setAsking] = useState(false);
  const isConnected = useIsConnected();
  return (
    <>
      <Button className="mt-2.5" disabled={!isConnected} onClick={() => { setAsking(true); }}>Close without a result</Button>
      {isAsking ? <ConfirmClose reply={reply} onClose={() => { setAsking(false); }} /> : null}
    </>
  );
}

/** What the agent said that it did. */
export function Result({ question, reply }: { question: Question; reply: Reply }) {
  const now = useNow();
  if (reply.state !== "done" || reply.result === null || reply.result === CLOSED_BY_PERSON) return null;
  const provider = reply.pickedUpBy ?? question.provider;
  return (
    <section aria-label="What the agent did" className={`${box} ml-4 max-w-126 border-edge bg-bg phone:max-w-none`}>
      <p className="flex items-center gap-1.5 text-xs text-sub phone:text-compact"><ProviderMark provider={provider} /><b className="font-semibold text-ink">{agentName(provider)}</b>{reply.doneAt === null ? null : ` · ${clockTime(Date.parse(reply.doneAt), now)}`}</p>
      <p className="mt-1 whitespace-pre-wrap phone:text-[0.9375rem]">{reply.result}</p>
    </section>
  );
}

interface KeptProps {
  question: Question;
  draft: Draft;
  because: Blocked;
  reply: Reply | null;
  /** Makes the text a change of the reply that waits, which then replaces it. */
  onUse: (() => void) | null;
  onDiscard: () => void;
}

/** Text that was not sent, because somebody else was first. The person can copy it. */
export function KeptText({ question, draft, because, reply, onUse, onDiscard }: KeptProps) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const { note } = bodyOf(draft);
  const label = draft.revision === question.revision ? question.options.find(({ id }) => id === draft.option)?.label : undefined;
  const text = [draft.option === null ? null : label ?? EARLIER_OPTION, note].filter((part) => part !== null).join("\n\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <section aria-labelledby="kept" className={`${box} border-amber/40 bg-amber/8`}>
      <h3 className="flex items-center gap-2 font-semibold text-amber phone:text-base" id="kept"><Icon name="warning" />{keptTitle(question, because, reply)}</h3>
      <p className="mt-1">{because === "picked-up" || because === "closed" ? "What you wrote was not sent. Copy it if you still need it, for example for the chat." : "What you wrote was not sent. It can take the place of the reply below until an agent reads that."}</p>
      <blockquote className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-edge bg-bg px-3 py-2 whitespace-pre-wrap select-text" tabIndex={0}>{text}</blockquote>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Button onClick={() => { void copy(); }}>Copy text</Button>
        {onUse === null ? null : <Button onClick={onUse}>Use it instead</Button>}
        <Button tone="danger" onClick={onDiscard}>Delete it</Button>
        <span className="text-sub" role="status">{copied === "yes" ? "Copied." : copied === "failed" ? "The browser did not allow that. Select the text to copy it." : null}</span>
      </div>
    </section>
  );
}

export function keptTitle(question: Question, because: Blocked, reply: Reply | null): string {
  switch (because) {
    case "picked-up": return `${agentName(reply?.pickedUpBy ?? question.provider)} already picked this up`;
    case "edited": return `This reply was changed ${fromWhere(reply)}`;
    case "replied": return `A reply was already sent ${fromWhere(reply)}`;
    case "closed": return closedTitle(question);
  }
}

function fromWhere(reply: Reply | null): string {
  return reply?.from.kind === "device" ? `from ${reply.from.name}` : "on your PC";
}

/** What happened to a question that nobody can answer any more. */
export function closedTitle({ state, provider }: Question): string {
  return state === "dismissed" ? "This question was dismissed" : state === "withdrawn" ? `${agentName(provider)} withdrew this question` : "This question was answered";
}

/** Says why nothing can be sent. The draft is safe. */
export function AwayNote({ isOnlyHere }: { isOnlyHere: boolean }) {
  return (
    <p className="flex items-start gap-2 text-xs text-amber phone:text-compact">
      <Icon name="offline" />
      <span>{`Can't send while ${HERE.server} does not answer. ${isOnlyHere ? "Your draft is in this page only." : `Your draft stays ${HERE.place}.`}`}</span>
    </p>
  );
}
