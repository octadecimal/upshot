import { useId } from "react";
import { Link } from "react-router";

import { approvalWords } from "../../shared/hub-replies.ts";
import type { HubThread, ThreadMessages, ThreadPull } from "../../shared/hub-threads.ts";
import { useProjectLink } from "../frame/index.ts";
import { buttonClass } from "../ui/index.ts";
import type { ReplyHandle } from "./replies-model.ts";
import { isApproving } from "./reply-box.ts";
import { cannotApprove, pullKey, REPLY_ASKING } from "./reply-words.ts";
import { QUIET_LINK } from "./start-parts.tsx";

interface ApprovalsProps {
  projectId: string;
  thread: HubThread;
  answer: ThreadMessages | null;
  handle: ReplyHandle;
  /** The thread rows of the page, among which another one can have the same pull request. */
  rows: readonly HubThread[];
  /** Whether T3 has threads that the page does not list. */
  hasMore: boolean;
  onOpen: (key: string) => void;
  threadArea?: ((key: string) => string) | undefined;
}

/**
 * "Tested, merge" for each pull request that T3 lists as open for an opened thread. It stands below the last messages, so the
 * person reads them first. The Hub knows no commit and no check, so nothing here says that anything is ready or merged.
 */
export function Approvals({ projectId, thread, answer, handle, rows, hasMore, onOpen, threadArea }: ApprovalsProps) {
  const open = (thread.pulls ?? []).filter(({ state }) => state === "open");
  if (open.length === 0) return null;
  const cannot = cannotApprove(answer);
  return (
    <section aria-label="Approve a tested pull request" className="flex max-w-[64ch] flex-col gap-3 rounded-lg border border-edge px-3.5 py-3 text-compact text-sub">
      {open.map((pull) => <Approval key={pullKey(pull)} cannot={cannot} handle={handle} hasMore={hasMore} projectId={projectId} pull={pull} rows={rows} thread={thread} onOpen={onOpen} threadArea={threadArea} />)}
      <p className="text-xs">
        T3 Code last saw {open.length === 1 ? "this pull request" : "these pull requests"} as open. The Hub has not looked at the commit or at any check, and does not ask
        GitHub. Each press sends the text shown, with a code that the thread can check, as a reply to this thread.
      </p>
    </section>
  );
}

function Approval({ projectId, pull, thread, cannot, handle, rows, hasMore, onOpen, threadArea }: Omit<ApprovalsProps, "answer"> & { pull: ThreadPull; cannot: string | null }) {
  const projectLink = useProjectLink();
  const { state, approve } = handle;
  const key = pullKey(pull);
  const id = useId();
  const isOwn = state.approval?.pull === key;
  const isSending = isOwn && isApproving(state);
  const outcome = isOwn ? state.approval?.outcome ?? null : null;
  const isHeld = cannot !== null || state.phase !== "ready";
  const others = rows.filter((one) => one.key !== thread.key && one.pulls?.some((theirs) => pullKey(theirs) === key) === true);
  const name = `#${String(pull.number)}`;
  return (
    <div className="flex flex-col items-start gap-2" data-pull={key}>
      <p className="text-ink" dir="auto">&ldquo;{approvalWords(pull.repository, pull.number)}&rdquo;</p>
      {/* The shared button has no held state, and a disabled one would lose the focus. */}
      <button
        aria-busy={isSending} aria-describedby={cannot === null ? undefined : id} aria-disabled={isHeld} className={`relative ${buttonClass()} ${isHeld && !isSending ? "opacity-50" : ""}`} type="button"
        onClick={() => { if (!isHeld) approve(pull); }}
        // A held Enter repeats its click, which must not send one after another.
        onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}
      >
        <span className={isSending ? "opacity-40" : ""}>Tested, merge {name}</span>
        {isSending ? <span aria-hidden="true" className="absolute size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" /> : null}
      </button>
      {cannot === null ? null : <p className="text-amber" id={id}>{cannot}</p>}
      {others.length === 0 && !hasMore ? null : (
        <p>
          {others.length === 0 ? null : (
            <>
              {others.length === 1 ? "Another thread listed here has" : "Other threads listed here have"} {name} too:{" "}
              {others.map((one, index) => (
                <span key={one.key}>
                  {index === 0 ? null : ", "}
                  {/* The address drops the filters, which could hide that thread. */}
                  <Link className={QUIET_LINK} to={projectLink("/hub", { project: projectId, ...(threadArea !== undefined && { area: threadArea(one.key) }) })} onClick={() => { onOpen(one.key); }}><bdi>{one.title === "" ? "Untitled thread" : one.title}</bdi></Link>
                </span>
              ))}
              . The Hub chooses none of them: this button sends to the thread that is open here.{" "}
            </>
          )}
          {hasMore ? `T3 Code has more threads than the Hub lists, and one of those may have ${name} too.` : null}
        </p>
      )}
      <p className={`-mt-2 not-empty:mt-0 ${outcome?.kind === "sent" ? "" : "text-amber"}`} role="status">
        {isSending ? state.phase === "asking" ? REPLY_ASKING.replace("your text", "this") : "Sending…" : outcome?.words}
      </p>
    </div>
  );
}
