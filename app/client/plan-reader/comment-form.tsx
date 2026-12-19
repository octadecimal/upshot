import { useIsPhone } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { useIsConnected } from "../data/index.ts";
import { Button, Field } from "../ui/index.ts";
import type { Comment } from "./comments.ts";
import type { DraftPlace } from "./drafts.ts";
import { paragraphId } from "./outline.ts";
import { type Composer, useComposer } from "./use-composer.ts";
import { blockOf, type View } from "./view.ts";

interface CommentFormProps {
  view: View;
  /** Where the draft is kept: by the paragraph's ID, or by that of the comment whose words change. */
  place: DraftPlace;
  /** The comment whose words change, or null for a new one. */
  comment?: Comment | null;
  onCancel?: (() => void) | null;
  onSent?: () => void;
}

const BUTTONS = { send: "Send", "send-new": "Send as a new comment", save: "Save", replace: "Replace it" } as const satisfies Record<Composer["action"], string>;

/** Writes a comment or changes one that waits. The text is never lost: not by a refusal, a lost answer or a reload. */
export function CommentForm({ view, place, comment = null, onCancel = null, onSent = () => undefined }: CommentFormProps) {
  const isConnected = useIsConnected();
  const isPhone = useIsPhone();
  const { address: { projectId, plan }, source, outline } = view;
  // What the comment was about may have changed. New words are then about the place where it shows.
  const block = blockOf(view, place.paragraph) ?? blockOf(view, view.selection.open) ?? outline.title ?? outline.document.blocks[0] ?? null;
  const paragraph = comment?.state === "waiting" ? comment.target.paragraph : block?.paragraph ?? EMPTY;
  const composer = useComposer({ place, comment, comments: view.comments, onSent, target: { kind: "paragraph", projectId, plan, source, paragraph } });
  const { action, isEmpty, isOnlyHere, problem, progress, text } = composer;
  const isWhole = outline.title !== null && block === outline.title;
  return (
    <form
      className="flex w-full flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (isConnected && !isEmpty && problem === null) void composer.send();
      }}
    >
      {action === "replace" && comment !== null ? <p className="rounded-lg border border-amber/40 bg-amber/8 px-2.5 py-2">This was changed somewhere else since. It says now: <q className="whitespace-pre-wrap">{comment.body.note}</q></p> : null}
      <Field error={progress.state === "failed" ? progress.reason : problem} label={comment !== null ? "Change your comment" : isWhole ? "Comment on the whole plan" : "Write a comment"}>
        {(control) => (
          <textarea
            {...control}
            className={`${control.className} max-h-[40dvh] min-h-19 field-sizing-content`}
            readOnly={progress.state === "sending"}
            rows={3}
            value={text}
            onChange={({ target }) => { composer.write(target.value); }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-40 text-xs text-sub phone:text-compact" role="status">
          {isConnected ? hintFor(progress.state, isOnlyHere, isPhone) : `You can't send this until ${PAGE.isPhoneListener ? "your PC" : "the server"} is back. The draft stays ${PAGE.isPhoneListener ? "on this phone" : "in this browser"}.`}
        </p>
        {onCancel === null ? null : <Button onClick={() => { composer.drop(); onCancel(); }}>Cancel</Button>}
        <Button disabled={isEmpty || problem !== null || !isConnected} pending={progress.state === "sending"} tone="primary" type="submit">{BUTTONS[action]}</Button>
      </div>
    </form>
  );
}

const EMPTY = { headings: [], heading: 0, hash: "0".repeat(64), copy: 0 };

function hintFor(state: Composer["progress"]["state"], isOnlyHere: boolean, isPhone: boolean): string {
  if (state === "sending") return "Sending";
  if (state === "sent") return "Sent. An agent reads it when it next checks for comments.";
  if (isOnlyHere) return "This browser has no room to keep the draft. It is lost when you leave this page.";
  return `${isPhone ? "" : "Ctrl+Enter sends it. "}Agents see it when they next check for comments.`;
}

/** Where the draft of a new comment on a paragraph is kept. */
export function placeOf({ address, outline }: View, id: string | null): DraftPlace | null {
  const paragraph = id ?? (outline.title === null ? null : paragraphId(outline.title.paragraph));
  return paragraph === null ? null : { ...address, paragraph };
}
