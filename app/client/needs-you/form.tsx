import { type ReactNode, useId } from "react";

import type { Question } from "../../shared/inbox.ts";
import { useConnection, useIsConnected } from "../data/index.ts";
import { Button, Field, SaveStatus } from "../ui/index.ts";
import { type Answer, canSend } from "./answer.ts";
import { AwayNote } from "./outcome.tsx";
import { Tag } from "./parts.tsx";
import type { Form } from "./situation.ts";

interface FormProps {
  id: string;
  question: Question;
  form: Form;
  answer: Answer;
}

const CHOICE = `group relative flex cursor-pointer items-start gap-3 rounded-xl border border-edge bg-bg px-3 py-2.5 hover:border-edge-strong
  has-checked:border-mint has-checked:bg-mint/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mint
  phone:min-h-12 phone:rounded-2xl phone:bg-surface phone:px-3.5 phone:py-3.5`;

/** The options and the note. Every change is kept as a draft at once. */
export function ReplyForm({ id, question: { options, allowText }, form: { draft }, answer }: FormProps) {
  const name = useId();
  const chosen = options.find((option) => option.id === draft?.option);
  return (
    <form
      className="flex flex-col gap-3.5"
      id={id}
      onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit(); }}
      onSubmit={(event) => {
        event.preventDefault();
        void answer.send();
      }}
    >
      {options.length === 0 ? null : (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="label mb-2">Choose one</legend>
          {options.map((option) => {
            const about = `${name}-${option.id}`;
            return (
              <label key={option.id} className={CHOICE}>
                <input
                  aria-describedby={`${about}-tag ${about}-effect`} aria-labelledby={`${about}-label`} checked={option === chosen} className="absolute inset-0 size-full cursor-pointer opacity-0" name={name} type="radio"
                  onChange={() => { answer.change({ option: option.id }); }}
                />
                <span aria-hidden="true" className="mt-px grid size-4 flex-none place-items-center rounded-full border-2 border-control group-has-checked:border-mint phone:size-5.5">
                  <span className="size-2 rounded-full bg-mint opacity-0 group-has-checked:opacity-100 phone:size-3" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold phone:text-base" id={`${about}-label`}>{option.label}</span>
                    <span id={`${about}-tag`}>{option.suggested ? <Tag tone="mint">Agent suggests</Tag> : null}</span>
                  </span>
                  <span className="block whitespace-pre-wrap text-sub phone:mt-0.5 phone:text-[0.9375rem]" id={`${about}-effect`}>{option.effect}</span>
                </span>
              </label>
            );
          })}
          {chosen === undefined || !allowText ? null : (
            <button
              className="self-start font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm" type="button"
              onClick={({ currentTarget }) => {
                // This button goes away, so the focus moves to what it was about.
                currentTarget.form?.querySelector("input")?.focus();
                answer.change({ option: null });
              }}
            >
              Choose none of them
            </button>
          )}
        </fieldset>
      )}
      {allowText ? (
        <Field label={options.length === 0 ? "Your answer" : "Add a note, or write your own answer"}>
          {(control) => (
            <textarea
              {...control} className={`${control.className} block field-sizing-content max-h-96 min-h-20 resize-y phone:min-h-24`} maxLength={4000}
              placeholder={options.length === 0 ? undefined : "Optional"} value={draft?.note ?? ""}
              onChange={({ currentTarget: { value } }) => { answer.change({ note: value }); }}
            />
          )}
        </Field>
      ) : null}
    </form>
  );
}

/** The button that sends, with how it went. */
export function SendBar({ id, question, form: { draft, isEdit }, answer: { save, isOnlyHere, discard }, delivery }: FormProps & { delivery: ReactNode }) {
  const isConnected = useIsConnected();
  const connection = useConnection();
  // A short gap only disables the button. The page says more once the server does not answer.
  const isAway = !isConnected && connection !== "connecting" && connection !== "reconnecting";
  return (
    <div className="flex flex-col gap-1.5">
      {isAway ? <AwayNote isOnlyHere={isOnlyHere} /> : null}
      {isOnlyHere && !isAway ? <p className="text-xs text-amber phone:text-compact">This browser has no room to keep your draft. It is in this page only, so send it before you leave.</p> : null}
      {save.state === "idle" ? null : <SaveStatus save={save} />}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 phone:flex-nowrap">
        {/* It stays busy until the saved reply arrives from the server and takes the form's place. */}
        <Button className="phone:flex-1" disabled={!isConnected || !canSend(question, draft)} form={id} pending={save.state === "saving" || save.state === "saved"} tone="primary" type="submit">
          {isEdit ? "Send the change" : "Send reply"}
        </Button>
        {isEdit ? <Button tone="quiet" onClick={discard}>Keep the old one</Button> : null}
        {delivery}
      </div>
    </div>
  );
}
