import { type ReactNode, useState } from "react";

import { type HubThread, type LookAnswer, lookAnswerSchema, THREADS_PATH } from "../../shared/hub-threads.ts";
import { ask, ConnectionProblem } from "../connection/index.ts";
import { useNow } from "../data/index.ts";
import { Button, clockTime } from "../ui/index.ts";
import { QUIET_LINK } from "./start-parts.tsx";
import type { StartsHandle } from "./starts-model.ts";
import { STATE_WORDS, UNREAD_WORDS } from "./threads-words.ts";

/** `lost` is a look whose answer did not arrive. */
type Looked = LookAnswer | { state: "lost" } | { state: "refused"; why: string };

/**
 * Looks in T3 for the thread of a start that may have started. It only reads T3, and starts nothing. `children` are the row's other
 * choices, which stand between the button and what the look found.
 */
export function LookFor({ press, handle, children }: { press: string; handle: StartsHandle; children: ReactNode }) {
  const [looked, setLooked] = useState<Looked | null>(null);
  const [isLooking, setLooking] = useState(false);
  const look = async (thread?: string) => {
    if (isLooking) return;
    setLooking(true);
    let answer: Looked;
    try {
      answer = await ask("POST", `${THREADS_PATH}/starts/look`, lookAnswerSchema, { project: handle.project, press, ...(thread === undefined ? {} : { thread }) });
    } catch (error) {
      if (!(error instanceof ConnectionProblem)) throw error;
      answer = error.reason === "refused" ? { state: "refused", why: error.message } : { state: "lost" };
    }
    setLooking(false);
    setLooked(answer);
    if (answer.state === "record") {
      handle.found(answer.start);
      if (answer.start.state === "started") {
        handle.box.say("Found the thread, and linked it to that start.");
        handle.field.current?.focus();
      }
    }
    if (answer.state === "gone") {
      handle.box.drop(press);
      handle.refresh();
    }
  };
  return (
    <>
      <Button className="mb-3 ml-2.5" pending={isLooking} onClick={() => { void look(); }}>Look for it in T3 Code</Button>
      {children}
      <div className="flex basis-full flex-col gap-2 px-2.5 pb-3 empty:hidden" role="status">
        {looked === null || looked.state === "record" ? null
          : looked.state === "several" ? <Choices matches={looked.matches} onChoose={(key) => { void look(key); }} />
          : <p className="max-w-[64ch] text-amber">{looked.state === "refused" ? looked.why : words(looked.state)}</p>}
      </div>
    </>
  );
}

function words(state: Exclude<Looked["state"], "record" | "several" | "refused">): string {
  switch (state) {
    case "none": return "No such thread was found. T3 Code lists none for this project with this title, made since you pressed Enter, that another start doesn't have. That doesn't show that nothing started.";
    case "gone": return "This start is no longer remembered.";
    case "lost": return "Your PC did not answer. Look again.";
    case "off": return "T3 actions are off, so the Hub didn't look.";
    case "closed": return "T3 Code isn't running on this PC, so the Hub couldn't look.";
    case "unsupported": return UNREAD_WORDS.unsupported;
    case "unreadable": return "T3 Code gave no list that can be read, so the Hub couldn't look.";
  }
}

/** The threads that could be the start's. The person says which one is. */
function Choices({ matches, onChoose }: { matches: readonly HubThread[]; onChoose: (key: string) => void }) {
  const now = useNow();
  return (
    <>
      <p className="max-w-[64ch]">
        {matches.length === 1
          ? "This thread has the same title, but another start here could have made it. Choose it only if it is this one's."
          : "These threads could each be from this start. Choose the one that is."}
      </p>
      <ul aria-label="Threads that could be from this start" className="flex flex-col gap-1.5">
        {matches.map(({ key, title, state, startedAt, link }) => (
          <li key={key} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <bdi className="min-w-0 font-medium wrap-anywhere">{title}</bdi>
            <span className="text-xs text-sub">made {clockTime(Date.parse(startedAt), now)} · {STATE_WORDS[state]}</span>
            {link === null ? null : <a className={`text-xs text-sub ${QUIET_LINK}`} href={link} rel="noreferrer" target="_blank">Open in T3 Code <span aria-hidden="true">↗</span></a>}
            <button className={`text-xs ${QUIET_LINK}`} type="button" onClick={() => { onChoose(key); }}>This is it</button>
          </li>
        ))}
      </ul>
    </>
  );
}
