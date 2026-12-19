import { type ReactNode, useRef, useState } from "react";

import type { Question, Reply } from "../../shared/inbox.ts";
import { useIsConnected, useNow } from "../data/index.ts";
import { Button, clockTime, Icon, ProviderMark, shortDuration } from "../ui/index.ts";
import type { Answer } from "./answer.ts";
import { ConfirmDismiss } from "./confirm.tsx";
import { ReplyForm, SendBar } from "./form.tsx";
import { closedTitle, Delivery, KeptText, keptTitle, Result, SentReply, Track, trackWords } from "./outcome.tsx";
import { agentName, replyText, useFocusKept } from "./parts.tsx";
import { askedAt, changedWords, type Presence } from "./words.ts";

interface QuestionProps {
  /** Ties the button that sends to the form. On a phone the two are in different parts of the screen. */
  formId: string;
  question: Question;
  presence: Presence;
  answer: Answer;
}

/** One question with everything that belongs to it. `actions` is what comes right below the reply. */
export function QuestionView({ formId, question, presence, answer, actions }: QuestionProps & { actions: ReactNode }) {
  const now = useNow();
  const isConnected = useIsConnected();
  const [isDismissing, setDismissing] = useState(false);
  const outcome = useRef<HTMLDivElement>(null);
  const { situation } = answer;
  const { show, reply, earlier } = situation;
  useFocusKept(outcome, `${show} ${reply?.state ?? ""}`);

  const { previous, provider, text, detail } = question;
  const isChanged = previous !== null && question.state === "open" && reply === null;
  const [start, changed, end] = isChanged ? changedWords(previous.text, text) : [text, "", ""];
  // A reply that was not used shows with the change. Without a change to show, it stands where the reply would.
  const shown = reply ?? (isChanged ? null : earlier);
  return (
    <>
      <p className="sr-only" role="status">{announcementOf(question, answer, presence, now)}</p>
      {isChanged ? <Changed answer={answer} earlier={earlier} question={question} /> : null}
      <p className="flex items-center gap-1.5 text-sub phone:text-sm">
        <ProviderMark provider={provider} />
        <span><b className="font-semibold text-ink">{agentName(provider)}</b> {isChanged ? "asks now" : "asked"} · {clockTime(Date.parse(isChanged ? askedAt(question) : question.askedAt), now)}</span>
      </p>
      <h2 className="text-xl/snug font-semibold whitespace-pre-wrap phone:-mt-1.5 phone:text-[1.375rem]/snug phone:font-bold">
        {start}{changed === "" ? null : <ins className="rounded-sm bg-mint/15 decoration-mint decoration-2 underline-offset-4">{changed}</ins>}{end}
      </h2>
      {detail === null ? null : <p className="max-w-[75ch] text-sm/relaxed whitespace-pre-wrap text-sub phone:-mt-1.5 phone:text-[0.9375rem]/relaxed">{detail}</p>}
      <div ref={outcome} className="flex flex-col gap-3.5 outline-none" tabIndex={-1}>
        {show === "chat" ? <ChatOnly question={question} /> : null}
        {show === "closed" ? <h3 className="text-sm font-semibold phone:text-base">{closedTitle(question)}</h3> : null}
        {show === "kept" ? (
          <KeptText
            because={situation.because} draft={situation.draft} question={question} reply={reply}
            onDiscard={answer.discard} onUse={reply?.state === "waiting" ? () => { answer.edit(reply, situation.draft); } : null}
          />
        ) : null}
        {show === "form" ? <ReplyForm answer={answer} form={situation} id={formId} question={question} /> : null}
        {show === "form" || shown === null ? null : (
          <>
            <SentReply reply={shown} />
            <Track presence={presence} question={question} reply={shown} />
            <Result question={question} reply={shown} />
          </>
        )}
        {actions}
      </div>
      {question.state === "open" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-edge pt-3.5 phone:mt-2">
          <Button disabled={!isConnected} tone="danger" onClick={() => { setDismissing(true); }}>Dismiss question</Button>
          <p className="min-w-50 flex-1 text-xs text-dim phone:text-compact">For a question that needs no answer any more, for example because its agent is gone.</p>
        </div>
      ) : null}
      {isDismissing ? <ConfirmDismiss hasWaitingReply={reply?.state === "waiting"} question={question} onClose={() => { setDismissing(false); }} /> : null}
    </>
  );
}

/** What can be done with the reply now, or null when that is nothing. On a phone it stays at the bottom of the screen. */
export function actionsOf({ formId, question, presence, answer }: QuestionProps, isPhone: boolean): ReactNode {
  const { situation } = answer;
  if (situation.show === "form") return <SendBar answer={answer} delivery={isPhone ? null : <Delivery presence={presence} question={question} />} form={situation} id={formId} question={question} />;
  const { reply } = situation;
  if (situation.show !== "reply" || reply?.state !== "waiting") return null;
  return <div className="flex"><Button className="phone:flex-1" onClick={() => { answer.edit(reply); }}>Change reply</Button></div>;
}

/** Says once, to a screen reader, what is there now. The form speaks for itself. */
function announcementOf(question: Question, { situation }: Answer, presence: Presence, now: number): string {
  const { show, reply } = situation;
  if (show === "kept") return keptTitle(question, situation.because, reply);
  if (show === "closed") return closedTitle(question);
  return show === "reply" && reply !== null ? trackWords(question, reply, presence, now).head : "";
}

function Changed({ question: { previous, provider, allowText }, earlier, answer }: { question: Question; earlier: Reply | null; answer: Answer }) {
  const now = useNow();
  if (previous === null) return null;
  const { situation } = answer;
  const changed = `${agentName(provider)} changed the question ${shortDuration(now - Date.parse(previous.changedAt))} ago`;
  const old = earlier === null ? null : replyText(earlier);
  const asNote = old === null ? null : [old.title, old.note].filter((part) => part !== null).join("\n\n");
  const hasNote = situation.show !== "form" || (situation.draft?.note ?? "") !== "";
  return (
    <section aria-labelledby="changed" className="rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3 phone:rounded-2xl">
      <h2 className="flex items-center gap-2 font-semibold text-rose phone:text-[1.0625rem]" id="changed"><Icon name="warning" />The question changed</h2>
      <p className="mt-1 phone:text-[0.9375rem]">{earlier === null ? `${changed}.` : `You answered the earlier wording at ${clockTime(Date.parse(earlier.sentAt), now)}. ${changed}, so your reply was not used.`}</p>
      <details className="group mt-1">
        <summary className="inline-flex items-center gap-1.5 font-semibold text-sub phone:min-h-11 phone:text-sm">
          <Icon className="size-3.5 group-open:rotate-90" name="forward" />{earlier === null ? "Earlier question" : "Earlier question and your reply"}
        </summary>
        <dl className="mt-1.5 flex flex-col gap-2 [&_dd]:whitespace-pre-wrap [&_dt]:text-xs [&_dt]:text-sub">
          <div><dt>Earlier question</dt><dd>{previous.text}</dd></div>
          {old === null ? null : <div><dt>Your reply</dt><dd>{old.title}</dd>{old.note === null ? null : <dd>{old.note}</dd>}</div>}
          {previous.reason === null ? null : <div><dt>Why it changed</dt><dd>{previous.reason}</dd></div>}
        </dl>
      </details>
      {asNote === null || hasNote || !allowText ? null : <div className="mt-2"><Button onClick={() => { answer.change({ note: asNote.slice(0, 4000) }); }}>Use my earlier reply as the note</Button></div>}
    </section>
  );
}

function ChatOnly({ question: { provider } }: { question: Question }) {
  return (
    <section className="rounded-xl border border-edge-strong bg-panel px-3.5 py-3 phone:rounded-2xl">
      <h3 className="flex items-center gap-2 font-semibold phone:text-base"><Icon className="size-4 text-sub" name="message" />{`Answer this in ${provider === "other" ? "the agent" : agentName(provider)}'s chat`}</h3>
      <p className="mt-1 text-sub phone:text-[0.9375rem]">It is here so that you know about it. A reply from here would not reach the agent, so there is nothing to fill in.</p>
    </section>
  );
}
