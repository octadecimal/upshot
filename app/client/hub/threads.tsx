import { useEffect, useRef } from "react";

import { type DemoT3, type HubThread, type ThreadMessage } from "../../shared/hub-threads.ts";
import { useIsDemo } from "../data/index.ts";
import { Button, Loading } from "../ui/index.ts";
import { Approvals } from "./approval.tsx";
import { AttachField } from "./attach.tsx";
import type { AttachHandle } from "./attach-state.ts";
import type { KeptHandle } from "./keep-model.ts";
import { type ThreadWork, threadRow } from "./keep-work.ts";
import { rowLook, ThreadLines, ThreadMenu } from "./keep.tsx";
import { type RepliesHandle, useReply } from "./replies-model.ts";
import { MARK_WORDS } from "./reply-words.ts";
import { ReplyField } from "./reply.tsx";
import { KindWord, QUIET_LINK, RAIL_PLUS, RemoveStart, ThreadMark } from "./start-parts.tsx";
import { kindOf } from "./start-words.ts";
import type { StartsHandle } from "./starts-model.ts";
import { type ThreadsHandle, useDemoT3, useThreadMessages } from "./threads-model.ts";
import { AUTHORS, moreWords, STATE_WORDS, UNREAD_WORDS, unreadMessagesWords, waitingWords } from "./threads-words.ts";

/**
 * The switch for T3 actions, at the top of the timeline, and what it says about T3 while it is on. `showsThreads` is false
 * while a filter hides every thread, when words about the rows would describe nothing. `isBelowBox` is set while the box has the
 * place at the very top.
 */
export function ThreadsSwitch({ handle, showsThreads, isBelowBox }: { handle: ThreadsHandle; showsThreads: boolean; isBelowBox: boolean }) {
  const { list, isStale, isSwitching, switchProblem, turn, reload } = handle;
  const isDemo = useIsDemo();
  return (
    <section aria-label="T3 actions" className="relative mb-6 px-2.5 text-compact text-sub">
      {isBelowBox ? null : <span aria-hidden="true" className={`top-0.5 ${RAIL_PLUS}`}>+</span>}
      {list === null ? (
        <p className="min-h-5">{isStale ? <>Your PC did not say whether T3 actions are on. <button className={QUIET_LINK} type="button" onClick={reload}>Try again</button></> : null}</p>
      ) : list.state === "off" ? (
        <div className="flex flex-col items-start gap-2.5">
          <h3 className="text-sm font-semibold text-ink">T3 actions are off</h3>
          <p className="max-w-[64ch]">
            With them on, the Hub can show this PC&apos;s T3 Code threads and their messages, start threads with <b className="font-medium text-ink">full access</b>, and
            send replies and approvals to them. That is for every project here, and only on this PC&apos;s own page. It is separate from local T3 sync.
          </p>
          <Button pending={isSwitching} onClick={() => { turn(true); }}>Turn on T3 actions</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            <span>T3 actions are on.</span>
            <button aria-disabled={isSwitching} className={QUIET_LINK} type="button" onClick={() => { turn(false); }}>Turn off</button>
          </p>
          {list.state === "read" ? null : <p className="max-w-[64ch] text-amber" role="status">{UNREAD_WORDS[list.state]}</p>}
          {showsThreads && list.state === "read" && moreWords(list.more) !== null ? <p className="max-w-[64ch]">{moreWords(list.more)}</p> : null}
          {isStale ? <p className="text-amber" role="status">Your PC did not answer, so this is from an earlier read.</p> : null}
          {isDemo ? <DemoBehavior changed={reload} /> : null}
        </div>
      )}
      {switchProblem === null ? null : <p className="mt-2 text-rose" role="alert">{switchProblem}</p>}
    </section>
  );
}

const BEHAVIORS: readonly (readonly [DemoT3, string])[] = [
  ["answers", "answers"], ["closed", "is closed"], ["quiet", "goes quiet"], ["unsure", "confirms no start"], ["lost", "loses a start's answer"],
];

/** Only the demo has this. Its T3 is invented, so it can be closed without closing anything. */
function DemoBehavior({ changed }: { changed: () => void }) {
  const { t3, behave } = useDemoT3(changed);
  return (
    <div aria-label="How the invented T3 Code behaves" className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 self-start rounded-lg border border-dashed border-edge-strong px-2.5 py-1.5 text-xs" role="group">
      <span>Demo. These threads are invented, and T3 Code</span>
      <span className="inline-flex rounded-lg border border-edge p-0.5">
        {BEHAVIORS.map(([value, words]) => (
          <button
            key={value}
            aria-pressed={t3 === value}
            className="min-h-6 cursor-pointer rounded-md px-2.5 hover:text-ink aria-pressed:bg-elev aria-pressed:text-ink"
            type="button"
            onClick={() => { behave(value); }}
          >
            {words}
          </button>
        ))}
      </span>
    </div>
  );
}

interface ThreadRowProps {
  projectId: string;
  thread: HubThread;
  isOpen: boolean;
  onToggle: () => void;
  byArea: boolean;
  starts: StartsHandle;
  /** Set when the box points to this row, which then takes the focus and calls `onSought`, so that it happens once. */
  sought: number | null;
  onSought: () => void;
  replies: RepliesHandle;
  /** Whether T3 has threads that the page does not list. */
  hasMore: boolean;
  /** Opens another thread's row, and moves the focus to it. */
  onOpen: (key: string) => void;
  kept: KeptHandle;
  attach: AttachHandle;
  /** The activity and one-offs that this row stands for. */
  work?: ThreadWork | undefined;
  unplaced?: boolean;
  project?: string | undefined;
}

/** One T3 thread. Opening it asks for its last messages. */
export function ThreadRow({ projectId, thread, isOpen, onToggle, byArea, starts, sought, onSought, replies, hasMore, onOpen, kept, attach, work, unplaced = false, project }: ThreadRowProps) {
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sought === null) return;
    toggle.current?.focus();
    onSought();
  }, [sought, onSought]);
  const kind = thread.start === undefined ? null : kindOf(thread.start.kind);
  // An opened thread shows the text and its result itself.
  const mark = isOpen ? null : replies.marks.get(thread.key) ?? null;
  const title = thread.title === "" ? "Untitled thread" : thread.title;
  return (
    <li className={rowLook(attach, threadRow(thread.key), isOpen ? "bg-violet/5 ring-1 ring-violet/40" : undefined, work?.oneOffs.some((one) => one.suggestion !== undefined))} data-hub-row={threadRow(thread.key)} data-thread={thread.key}>
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center">
        <ThreadMark byArea={byArea} kind={kind} />
      </span>
      <button ref={toggle} aria-expanded={isOpen} data-hub-stop className={`flex min-h-9.5 w-full cursor-pointer flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl py-2 pl-2.5 text-left ${work === undefined ? "pr-2.5" : "pr-10.5"}`} type="button" onClick={onToggle}>
        <span className={`inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${byArea ? "text-sub" : "text-violet"}`}>Thread</span>
        {kind === null ? null : <KindWord kind={kind} />}
        <bdi className="min-w-0 text-sm font-medium wrap-anywhere text-ink">{title}</bdi>
        {project === undefined ? null : <span className="text-xs text-sub">{project}</span>}
        {mark === null ? null : <span className={`text-xs ${mark === "draft" || mark === "sending" ? "text-sub" : "text-amber"}`}>{MARK_WORDS[mark]}</span>}
        <span className={`ml-auto inline-flex items-baseline gap-1.5 text-xs ${thread.state === "waiting" ? "text-amber" : "text-sub"}`}>
          {thread.state === "working" ? <i aria-hidden="true" className="block size-1.5 self-center rounded-full bg-sky motion-safe:animate-live" /> : null}
          {STATE_WORDS[thread.state]}
        </span>
        {unplaced ? <span className="basis-full text-xs text-sub">No single project from its plans, pull requests or activity.</span> : null}
      </button>
      {work === undefined ? null : <ThreadMenu attach={attach} kept={kept} name={title} thread={thread.key} work={work} />}
      <ThreadLines attach={attach} kept={kept} thread={thread.key} work={work} />
      <AttachField attach={attach} row={threadRow(thread.key)} />
      {isOpen ? <OpenedThread hasMore={hasMore} projectId={projectId} replies={replies} thread={thread} onOpen={onOpen} /> : null}
      {isOpen && thread.start !== undefined ? (
        <RemoveStart focusNext={() => { toggle.current?.focus(); }} press={thread.start.press} starts={starts}>
          The Hub started this thread and remembers that. Removing the record leaves the thread alone.
        </RemoveStart>
      ) : null}
    </li>
  );
}

function OpenedThread({ projectId, thread, replies, hasMore, onOpen }: Pick<ThreadRowProps, "projectId" | "thread" | "replies" | "hasMore" | "onOpen">) {
  const answer = useThreadMessages(projectId, thread);
  const { data, problem, reload } = answer;
  const reply = useReply(replies.boxes, thread, answer);
  const waiting = waitingWords(thread.state, data);
  return (
    <div className="flex flex-col gap-3 px-2.5 pt-1 pb-3.5 text-sm">
      {waiting === null ? null : <p className="rounded-lg bg-amber/8 px-3.5 py-2.5 text-ink ring-1 ring-amber/40">{waiting}</p>}
      {data === null ? problem === null ? <Loading>Reading the last messages</Loading> : null
        : data.state === "read" ? <Messages messages={data.messages} /> : <p className="text-sub" role="status">{unreadMessagesWords(data.state)}</p>}
      {problem === null ? null : (
        <p className="text-amber" role="status">
          Your PC did not answer{data === null ? "" : ", so these are from an earlier read"}.{" "}
          <button className={QUIET_LINK} type="button" onClick={() => { void reload(); }}>Try again</button>
        </p>
      )}
      <Approvals answer={data} handle={reply} hasMore={hasMore} projectId={projectId} rows={replies.rows} thread={thread} onOpen={onOpen} threadArea={replies.threadArea} />
      <ReplyField answer={data} handle={reply} thread={thread} />
      {thread.link === null ? <p className="text-compact text-sub">T3 Code gave no link for this thread that can be used here.</p> : (
        <a className={`inline-flex items-center gap-1.5 self-start text-compact text-sub ${QUIET_LINK}`} href={thread.link} rel="noreferrer" target="_blank">
          {thread.state === "working" ? "Open in T3 Code, also to stop it" : "Open in T3 Code"} <span aria-hidden="true">↗</span>
        </a>
      )}
    </div>
  );
}

/** Plain text only. Nothing in a message becomes markup or a link. */
function Messages({ messages }: { messages: readonly ThreadMessage[] }) {
  if (messages.length === 0) return <p className="text-sub">This thread has no messages yet.</p>;
  return (
    <ol aria-label="Last messages" className="flex flex-col gap-3">
      {messages.map(({ from, text }, index) => (
        <li key={index} className={`max-w-[64ch] border-l-2 pl-3 ${from === "sent" ? "border-violet" : "border-edge-strong"}`}>
          <p className="text-2xs text-sub">{AUTHORS[from]}</p>
          <p className="whitespace-pre-wrap wrap-anywhere text-ink" dir="auto">{text}</p>
        </li>
      ))}
    </ol>
  );
}
