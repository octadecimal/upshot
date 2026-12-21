import { type ReactNode, type Ref, useId, useState } from "react";

import { useIsConnected } from "../data/index.ts";
import { Button, Dialog, Icon } from "../ui/index.ts";
import type { Draft } from "./draft.ts";
import type { Sending } from "./sending.ts";

interface PartProps {
  title: string;
  about?: ReactNode;
  /** What became of a switch in it, which shows beside the title. */
  sending?: Sending;
  children: ReactNode;
}

/** One subject in a section, which a line separates from the one before it. */
export function Part({ title, about = null, sending, children, headingRef }: PartProps & { headingRef?: Ref<HTMLHeadingElement> }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex max-w-[51.25rem] flex-col gap-3.5 border-t border-edge pt-4.5">
      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 className="text-sm font-semibold" id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h3>
          {sending === undefined ? null : <Outcome sending={sending} />}
        </div>
        {about === null ? null : <p className="mt-0.5 max-w-[84ch] text-sub">{about}</p>}
      </header>
      {children}
    </section>
  );
}

/** A choice with its name before it and its consequence below. */
export function Line({ name, about = null, children }: { name: string; about?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="min-w-0 flex-[1_1_16rem]">
        <p className="font-semibold">{name}</p>
        {about === null ? null : <p className="max-w-[76ch] text-xs text-dim">{about}</p>}
      </div>
      {children}
    </div>
  );
}

/** On or off, which takes effect at once. The word beside it says the state too. */
export function Switch({ label, isOn, pending, disabled = false, onChange }: { label: string; isOn: boolean; pending: boolean; disabled?: boolean; onChange: (isOn: boolean) => void }) {
  const isConnected = useIsConnected();
  return (
    <button
      aria-busy={pending}
      aria-checked={isOn}
      aria-label={label}
      className="inline-flex min-h-8 flex-none items-center gap-2 rounded-lg px-1.5 font-semibold text-sub hover:text-ink disabled:text-dim phone:min-h-11"
      disabled={disabled || !isConnected}
      role="switch"
      type="button"
      onClick={() => { if (!pending) onChange(!isOn); }}
    >
      <span aria-hidden="true">{isOn ? "On" : "Off"}</span>
      <span aria-hidden="true" className={`flex h-5 w-9 items-center rounded-full border px-0.5 ${isOn ? "justify-end border-mint bg-mint/25" : "border-control bg-bg"} ${pending ? "animate-live" : ""}`}>
        <span className={`size-3.5 rounded-full ${isOn ? "bg-mint" : "bg-control"}`} />
      </span>
    </button>
  );
}

/** What became of the last press. It keeps its place while it is empty, so nothing moves when it speaks. */
export function Outcome({ sending: { outcome }, connected }: { sending: Sending; connected?: boolean }) {
  const isConnected = useIsConnected();
  const waits = outcome.kind === "none" && !(connected ?? isConnected);
  return (
    <p className="flex min-h-5 min-w-0 items-start gap-1.5 text-xs" role="status">
      {waits ? <span className="text-amber">Your PC does not answer, so nothing can be saved now.</span> : null}
      {outcome.kind === "done" ? <span className="inline-flex items-start gap-1 text-mint"><Icon className="mt-0.5" name="check" />{outcome.text}</span> : null}
      {outcome.kind === "failed" ? <span className="inline-flex items-start gap-1 text-rose"><Icon className="mt-0.5" name="warning" />{outcome.text}</span> : null}
    </p>
  );
}

/** The buttons of a form, and the choice when somebody else changed it meanwhile. */
export function SaveBar<Form>({ draft, children = null }: { draft: Draft<Form>; children?: ReactNode }) {
  const isConnected = useIsConnected();
  const { isChanged, isConflict, sending, save, takeTheirs, applyMine } = draft;
  const isBusy = (what: string) => sending.outcome.kind === "busy" && sending.outcome.what === what;
  if (isConflict) {
    return (
      <section className="max-w-[51.25rem] rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3" role="alert">
        <h3 className="flex items-center gap-2 font-semibold text-amber"><Icon name="warning" />This was changed somewhere else</h3>
        <p className="mt-1">What you entered is still here, and nothing of it is saved. You can drop it and look at what is saved now, or save yours over it.</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button disabled={!isConnected} pending={isBusy("reload")} onClick={takeTheirs}>Reload</Button>
          <Button disabled={!isConnected} pending={isBusy("save")} tone="primary" onClick={applyMine}>Apply mine again</Button>
        </div>
      </section>
    );
  }
  return (
    <div className="flex max-w-[51.25rem] flex-wrap items-center gap-2">
      <Button disabled={!isConnected || !isChanged} pending={isBusy("save")} tone="primary" onClick={save}>Save</Button>
      {children}
      <Outcome sending={sending} />
    </div>
  );
}

interface AskedFirstProps {
  /** The words on the button, which the question repeats as its title. */
  name: string;
  question: ReactNode;
  confirm: string;
  sending: Sending;
  /** Does it, and gives the words for its success. */
  work: () => Promise<string>;
  disabled?: boolean;
}

/** A button that deletes something, which asks first. */
export function AskedFirst({ name, question, confirm, sending, work, disabled = false }: AskedFirstProps) {
  const isConnected = useIsConnected();
  const [isAsking, setAsking] = useState(false);
  const { outcome } = sending;
  return (
    <>
      <Button disabled={!isConnected || disabled} pending={outcome.kind === "busy" && outcome.what === name} tone="danger" onClick={() => { setAsking(true); }}>{name}</Button>
      {isAsking ? (
        <Dialog
          footer={(
            <div className="flex justify-end gap-2">
              <Button onClick={() => { setAsking(false); }}>Cancel</Button>
              <Button
                disabled={!isConnected}
                tone="danger"
                onClick={() => {
                  setAsking(false);
                  void sending.run(name, work);
                }}
              >
                {confirm}
              </Button>
            </div>
          )}
          title={name}
          onClose={() => { setAsking(false); }}
        >
          {question}
        </Dialog>
      ) : null}
    </>
  );
}
