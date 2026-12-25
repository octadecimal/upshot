import { useId } from "react";
import { Link } from "react-router";

import { type HubThread, type ThreadMessages, titleOf } from "../../shared/hub-threads.ts";
import { linkTo } from "../frame/index.ts";
import type { ReplyHandle } from "./replies-model.ts";
import { isApproving } from "./reply-box.ts";
import { cannotReply, enterWords, REPLY_ASKING, tooLong } from "./reply-words.ts";
import { QUIET_LINK } from "./start-parts.tsx";
import { Key } from "./start.tsx";
import { enterMeans } from "./start-words.ts";

/**
 * Where a person replies to an opened thread. While no reply is possible there is only the reason, but what was written before
 * stays in view.
 */
export function ReplyField({ thread, answer, handle }: { thread: HubThread; answer: ThreadMessages | null; handle: ReplyHandle }) {
  const { box, state, press } = handle;
  const { text, outcome } = state;
  // While an approval is on its way the box waits, and the words about it stand beside its button.
  const phase = isApproving(state) ? "ready" : state.phase;
  const id = useId();
  const isReady = state.phase === "ready";
  const isEmpty = titleOf(text) === "";
  const cannot = cannotReply(answer);
  // Who clears a text here keeps the field, and can go on in it.
  if (cannot !== null && isEmpty && phase === "ready" && outcome === null && !box.isHeld) {
    return answer?.state === "read" || answer?.state === "unreadable" ? <p className="max-w-[64ch] text-compact text-sub">{cannot}</p> : null;
  }
  const waiting = answer?.state === "read" ? answer.waiting : null;
  const isAnswer = waiting !== null && waiting.questions > 0;
  const blocked = cannot ?? tooLong(text);
  return (
    <section aria-label="Reply">
      <textarea
        aria-describedby={`${id}-enter`}
        aria-label={isAnswer ? "Your answer to this thread" : "Reply to this thread"}
        autoComplete="off"
        className="peer block field-sizing-content max-h-80 min-h-7 w-full resize-none bg-transparent pb-1.5 text-[1.0625rem] leading-snug text-ink outline-none placeholder:text-dim read-only:text-sub"
        placeholder={isAnswer ? "Answer in your own words…" : "Reply…"}
        readOnly={!isReady}
        rows={1}
        value={text}
        onChange={({ currentTarget: { value } }) => { box.write(value, waiting); }}
        onKeyDown={(event) => {
          const means = enterMeans(event.nativeEvent);
          if (means === "other") return;
          event.preventDefault();
          if (means === "send" && blocked === null) press();
        }}
      />
      <span aria-hidden="true" className="block h-px bg-edge-strong" />
      <span aria-hidden="true" className="-mt-px block h-0.5 origin-left scale-x-0 bg-mint transition-transform duration-300 peer-focus:scale-x-100 motion-reduce:transition-none" />
      <div className="mt-2 flex max-w-[64ch] flex-col gap-1.5 text-compact text-sub">
        <p className={blocked === null ? undefined : "text-amber"} id={`${id}-enter`}>
          {blocked ?? (waiting === null ? null : <><Key /> {enterWords(thread.state, waiting)}</>)}
        </p>
        <p className={`-mt-1.5 not-empty:mt-0 ${phase === "ready" && outcome?.kind !== "sent" ? "text-amber" : ""}`} role="status">
          {phase === "sending" ? "Sending…" : phase === "asking" ? REPLY_ASKING : outcome?.words}
        </p>
        <p className="text-xs">
          T3 Code may tell the agent that this was not typed in its chat, so the agent may ask you there again for an approval. A
          question from Upshot&apos;s inbox is not here but in <Link className={QUIET_LINK} to={linkTo("/needs-you")}>Needs you</Link>.
        </p>
      </div>
    </section>
  );
}
