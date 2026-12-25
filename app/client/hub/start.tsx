import { useHookstate } from "@hookstate/core";
import { useId } from "react";

import type { HubSection } from "../../shared/hub.ts";
import { type ChoiceKind, choiceKindSchema, type HubStart, type HubThreads, type StartKind, titleOf } from "../../shared/hub-threads.ts";
import { Button } from "../ui/index.ts";
import type { Known } from "./already-here.ts";
import { AlreadyHere } from "./already-here-line.tsx";
import { LookFor } from "./look.tsx";
import { KindMark, KindWord, QUIET_LINK, RAIL_PLUS, RemoveStart, ThreadMark } from "./start-parts.tsx";
import { ASKING, blockedWords, buildCaution, editedWords, enterMeans, KIND_WORDS, kindOf, kindOfBox, START_WORDS, startNote } from "./start-words.ts";
import type { StartsHandle } from "./starts-model.ts";

/** Where a person types an idea, a fix or a question, and Enter starts a thread with it. */
export function StartField({ hub, handle, known, onThread }: {
  hub: HubSection;
  handle: StartsHandle;
  /** The plans and threads that the line under the box can point to. */
  known: readonly Known[];
  onThread: (key: string) => void;
}) {
  const { box, field, press, starts } = handle;
  const { text, chosen, request, phase, from, notice } = useHookstate(box.state).get({ noproxy: true });
  const id = useId();
  const kind = kindOfBox({ text, chosen, request });
  const isEmpty = titleOf(text) === "";
  const blocked = isEmpty ? null : blockedWords(text, kind, hub, request);
  const newest = starts?.[0];
  return (
    <section aria-label="Start a thread" className="relative mb-6 px-2.5">
      <span aria-hidden="true" className={`top-1.5 ${RAIL_PLUS}`}>+</span>
      <textarea
        ref={field}
        aria-describedby={`${id}-enter`}
        aria-label="An idea, a fix or a question that starts a thread"
        data-hub-box
        autoComplete="off"
        className="peer block field-sizing-content max-h-80 min-h-8 w-full resize-none bg-transparent pb-2 text-xl leading-snug text-ink outline-none placeholder:text-dim read-only:text-sub"
        placeholder="Add an idea, a bug, a question…"
        readOnly={phase !== "ready"}
        rows={1}
        value={text}
        onChange={({ currentTarget: { value } }) => { box.write(value); }}
        onKeyDown={(event) => {
          const means = enterMeans(event.nativeEvent);
          if (means === "other") return;
          event.preventDefault();
          if (means === "send" && blocked === null) press();
        }}
      />
      <span aria-hidden="true" className="block h-px bg-edge-strong" />
      <span aria-hidden="true" className="-mt-px block h-0.5 origin-left scale-x-0 bg-mint transition-transform duration-300 peer-focus:scale-x-100 motion-reduce:transition-none" />
      <div className="mt-2.5 flex flex-col gap-2 text-compact text-sub">
        {isEmpty ? null : kind === "build" ? (
          <p className="flex items-center gap-1.5 self-start rounded-full border border-sky bg-sky/14 px-2.5 text-xs leading-6 text-ink"><KindMark kind="build" />{KIND_WORDS.build}</p>
        ) : <Kinds kind={kind} onChoose={(next) => { box.choose(next); field.current?.focus(); }} />}
        <p className={blocked === null ? undefined : "text-amber"} id={`${id}-enter`}>
          {blocked ?? (isEmpty ? <><Key /> starts a thread in this project.</> : <WhatEnterDoes hub={hub} kind={kind} />)}
          {blocked !== null || isEmpty || request === null ? null : kind === "build" ? (
            <> The Hub adds a code, so that the thread can check that you pressed this. {buildCaution(hub, request)} Any change makes it an ordinary message, without a code.</>
          ) : <> {editedWords(request)}</>}
        </p>
        {isEmpty ? null : <AlreadyHere known={known} projectId={hub.id} text={text} onThread={onThread} />}
        <p className={`-mt-2 not-empty:mt-0 ${phase === "ready" ? "text-amber" : ""}`} role="status">
          {from !== null ? null : phase === "sending" ? "Sending…" : phase === "asking" ? ASKING : notice}
        </p>
      </div>
      <p className="sr-only" role="status">{newest === undefined ? null : `${newest.title}: ${START_WORDS[newest.state]}`}</p>
    </section>
  );
}

export function Key() {
  return <kbd className="rounded border border-edge-strong px-1.5 font-mono text-2xs">Enter</kbd>;
}

const CHOSEN: Readonly<Record<ChoiceKind, string>> = {
  idea: "aria-pressed:border-amber aria-pressed:bg-amber/14", fix: "aria-pressed:border-rose aria-pressed:bg-rose/14", question: "aria-pressed:border-mint aria-pressed:bg-mint/14",
};

function Kinds({ kind, onChoose }: { kind: StartKind; onChoose: (kind: ChoiceKind) => void }) {
  return (
    <div aria-label="Kind" className="flex flex-wrap gap-1.5" role="group">
      {choiceKindSchema.options.map((one) => (
        <button
          key={one}
          aria-pressed={one === kind}
          className={`inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-full border border-edge px-2.5 text-xs hover:text-ink aria-pressed:text-ink ${CHOSEN[one]}`}
          type="button"
          onClick={() => { onChoose(one); }}
        >
          <KindMark kind={one} />
          {KIND_WORDS[one]}
        </button>
      ))}
    </div>
  );
}

/** What Enter grants, before it is pressed. The branch is the one that the Hub verified. Without one T3's own setting decides. */
function WhatEnterDoes({ hub, kind }: { hub: HubSection; kind: StartKind }) {
  const strong = "font-medium text-ink";
  return (
    <>
      <Key /> starts it now in{" "}
      {(kind === "fix" || kind === "build") && hub.status === "available"
        ? <><b className={strong}>its own worktree</b> from <span className="font-mono text-xs">{hub.branch}</span>, as last fetched</>
        : <><b className={strong}>the project folder</b>, or in a new worktree if T3 Code is set to that</>}
      , with the project&apos;s default model and <b className={strong}>full access</b>.
    </>
  );
}

/** A start that is no thread in T3's list: it still starts, it failed, or the Hub does not know. */
export function StartRow({ start, byArea, handle, list }: { start: HubStart; byArea: boolean; handle: StartsHandle; list: HubThreads | null }) {
  const { press, title, state } = start;
  const { kept, phase, from, notice } = useHookstate(handle.box.state).get({ noproxy: true });
  const kind = kindOf(start.kind);
  const isKept = press in kept;
  const isOwn = from === press;
  // While a thread starts, or this row's own press is on its way, another one waits.
  const isHeld = (isOwn && phase !== "ready") || handle.starts?.some((one) => one.state === "starting") === true;
  const note = startNote(start, isKept, list?.state === "read" && list.unlisted?.includes(press) === true);
  const isTrouble = state === "not-started" || state === "unclear";
  const again = () => { handle.again(press); };
  const choices = (
    <>
      {state === "not-started" && isKept ? <Button className="mb-3 ml-2.5" pending={isOwn && phase !== "ready"} onClick={again}>Try again</Button> : null}
      {state === "unclear" && isKept ? (
        <button
          aria-disabled={isHeld} className={`mb-3 ml-2.5 text-compact text-sub aria-disabled:opacity-40 ${QUIET_LINK}`} type="button"
          onClick={() => { if (!isHeld) handle.another(press); }}
          // A held Enter repeats its click, which must not start one after another.
          onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}
        >
          Start another anyway
        </button>
      ) : null}
      <RemoveStart focusNext={() => { handle.field.current?.focus(); }} press={press} starts={handle} />
    </>
  );
  return (
    <li className={`relative rounded-xl ${isTrouble ? "" : "transition-colors hover:bg-hover"}`} data-start={press}>
      <span aria-hidden="true" className="pointer-events-none absolute top-0 -left-[2.15625rem] grid h-9.5 w-5 place-items-center">
        <ThreadMark byArea={byArea} kind={kind} />
      </span>
      {/* It opens nothing, and `J` and `K` can still stop at it. */}
      <div className="flex min-h-9.5 flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2" data-hub-stop tabIndex={-1}>
        <span className={`inline-flex shrink-0 items-center rounded-md border border-edge px-1.5 py-px text-2xs font-medium ${byArea ? "text-sub" : "text-violet"}`}>Thread</span>
        {kind === null ? null : <KindWord kind={kind} />}
        <bdi className="min-w-0 text-sm font-medium wrap-anywhere text-ink">{title}</bdi>
        <span className={`ml-auto inline-flex items-baseline gap-1.5 text-xs ${isTrouble ? "text-amber" : "text-sub"}`}>
          {state === "starting" ? <i aria-hidden="true" className="block size-1.5 self-center rounded-full bg-sky motion-safe:animate-live" /> : null}
          {START_WORDS[state]}
        </span>
      </div>
      {note === null ? null : isTrouble ? (
        <div className="mx-2.5 mb-2.5 flex flex-col gap-2.5 rounded-lg bg-amber/8 pt-2.5 text-compact text-ink ring-1 ring-amber/40">
          <p className="max-w-[64ch] px-3.5">{note}</p>
          <div className="flex flex-wrap items-baseline gap-x-1 px-1">
            {state === "unclear" ? <LookFor handle={handle} press={press}>{choices}</LookFor> : choices}
          </div>
          {isOwn && (phase === "asking" || notice !== null) ? <p className="max-w-[64ch] px-3.5 pb-3 text-amber" role="status">{phase === "asking" ? ASKING : notice}</p> : null}
        </div>
      ) : <RemoveStart focusNext={() => { handle.field.current?.focus(); }} press={press} starts={handle}>{note}</RemoveStart>}
    </li>
  );
}
