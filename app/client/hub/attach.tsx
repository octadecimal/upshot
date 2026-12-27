import { useId, useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { useHubLink } from "./links.ts";

import type { HubPlan } from "../../shared/hub.ts";
import type { HubItem } from "../../shared/hub-items.ts";
import { useNow } from "../data/index.ts";
import { replacingState } from "../frame/index.ts";
import { Field } from "../ui/index.ts";
import { shownZone } from "../zone/index.ts";
import { areaOf } from "./area-model.ts";
import { findPlans, planFacts, planKey, shortDay } from "./attach-model.ts";
import type { AttachHandle } from "./attach-state.ts";
import { CHOICE_WORDS, type KeptHandle } from "./keep-model.ts";
import { Kbd } from "./keys.tsx";
import { OPENED_HERE } from "./plan-waves.tsx";
import type { RowChoice } from "./row-menu.tsx";
import { QUIET_LINK } from "./start-parts.tsx";

const LINKED = "text-left font-medium text-ink underline-offset-2 hover:underline";

/** The menu's choices about the plan of an item, or of activity, which has none. */
export function attachChoices(attach: AttachHandle, kept: KeptHandle, { id, title, plan, declined = null }: Pick<HubItem, "id" | "title" | "plan"> & Partial<Pick<HubItem, "declined">>, row: string, hint?: string): RowChoice[] {
  return [
    ...attach.plans?.some(({ name }) => name !== plan) !== true ? [] : [{
      id: `attach:${id}`, label: plan === null ? "Attach to a plan\u2026" : "Attach to another plan\u2026", hint, choose: () => { attach.open(row, id, plan); },
    }],
    ...plan !== null || declined === null ? [] : [{
      id: `again:${id}`, label: "Suggest a plan again", hint,
      choose: () => { kept.choose({ action: "attach", id, title, row, suggestions: { before: declined, after: null }, words: "The Hub can suggest a plan for this again." }); },
    }],
    ...plan === null ? [] : [{
      id: `detach:${id}`, label: "Detach", hint,
      choose: () => { kept.choose({ action: "attach", id, plan: null, was: plan, title, row, suggestions: { before: declined, after: "all" }, words: CHOICE_WORDS.detach }); },
    }],
  ];
}

/** The field in a row that finds a plan by words of its name. The arrow keys mark one, and `Enter` attaches the item to it. */
export function AttachField({ attach, row }: { attach: AttachHandle; row: string }) {
  return attach.picking?.row === row && attach.plans !== null ? <OpenField attach={attach} picking={attach.picking} plans={attach.plans} /> : null;
}

function OpenField({ attach, picking, plans }: { attach: AttachHandle; picking: NonNullable<AttachHandle["picking"]>; plans: readonly HubPlan[] }) {
  const id = useId();
  const now = useNow();
  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const found = findPlans(plans, picking.words, picking.plan);
  const at = Math.max(0, found.findIndex(({ name }) => name === picking.marked));
  const marked = found[at];
  // The field opens from the row's menu. Its row can also be drawn anew, for example when another window kept the item.
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body && section.current?.closest("li")?.contains(active) !== true) return;
    field.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const move = (step: number) => {
    const next = found[(at + step + found.length) % found.length];
    if (next === undefined) return;
    attach.mark(next.name);
    document.getElementById(optionId(id, found.indexOf(next)))?.scrollIntoView({ block: "nearest" });
  };
  return (
    <section
      ref={section}
      aria-label={`Attach ${picking.title} to a plan`}
      className="flex flex-col gap-2 px-2.5 pt-0.5 pb-3 text-compact"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        attach.cancel();
      }}
    >
      <Field isLabelHidden label="Find a plan to attach to">
        {(control) => (
          <input
            {...control}
            ref={field}
            aria-activedescendant={marked === undefined ? undefined : optionId(id, at)}
            aria-autocomplete="list"
            aria-controls={`${id}-plans`}
            aria-describedby={`${id}-keys`}
            aria-expanded
            autoComplete="off"
            placeholder="Find a plan&hellip;"
            role="combobox"
            value={picking.words}
            onChange={({ target }) => { attach.write(target.value); }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
              if (step !== 0) {
                event.preventDefault();
                move(step);
              } else if (event.key === "Enter") {
                event.preventDefault();
                // The key that opened the field can still be held.
                if (!event.repeat && marked !== undefined) attach.attach(marked);
              }
            }}
          />
        )}
      </Field>
      <ul aria-label="Plans" className="flex max-h-53 flex-col overflow-y-auto overscroll-contain rounded-lg border border-edge bg-bg p-1" id={`${id}-plans`} role="listbox">
        {found.length === 0 ? (
          <li aria-disabled="true" aria-selected="false" className="px-2.5 py-2 wrap-anywhere text-sub" role="option">No plan has &ldquo;{picking.words}&rdquo; in its name.</li>
        ) : found.map((plan, index) => (
          <li
            key={plan.name}
            aria-selected={index === at}
            className="flex min-h-8 shrink-0 cursor-pointer flex-wrap items-baseline gap-x-2.5 rounded-md px-2.5 py-1.5 hover:bg-hover aria-selected:bg-elev"
            id={optionId(id, index)}
            role="option"
            onClick={() => { attach.attach(plan); }}
            // The focus stays in the field.
            onMouseDown={(event) => { event.preventDefault(); }}
          >
            <i aria-hidden="true" className={`size-2 shrink-0 rounded-[2px] ${plan.state === "superseded" ? "border-[1.5px] border-dim" : "bg-sky"}`} />
            <span className={`min-w-0 flex-1 basis-40 wrap-anywhere ${plan.state === "superseded" ? "text-sub" : "font-medium text-ink"}`}>{plan.title}</span>
            <span className="text-xs text-sub">{planFacts(plan, attach.isArchived(plan.name), shownZone(), now)}</span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-sub">
        <span id={`${id}-keys`}><Kbd>Enter</Kbd> attaches it to the marked plan. You can undo that.</span>
        <button className={QUIET_LINK} type="button" onClick={attach.cancel}>Cancel</button>
      </p>
    </section>
  );
}

const optionId = (id: string, index: number) => `${id}-plan-${String(index)}`;

/** The plan that an item is attached to, by its name. One that the Hub's commit does not have is named as not found. */
export function AttachedTo({ attach, name }: { attach: AttachHandle; name: string }) {
  const plan = attach.plans?.find((one) => one.name === name);
  if (attach.plans !== null && plan === undefined) return <span>Plan not found: <span className="font-mono wrap-anywhere">{planKey(name)}</span></span>;
  return (
    <span className="inline-flex flex-wrap gap-x-1.5">
      <span>Attached to</span>
      {plan === undefined ? <span className="font-mono wrap-anywhere">{planKey(name)}</span> : <PlanLink attach={attach} plan={plan} />}
    </span>
  );
}

/** Opens the plan in the timeline, with the list of what is attached to it. */
export function PlanLink({ attach, plan }: { attach: AttachHandle; plan: HubPlan }) {
  const projectLink = useHubLink();
  const location = useLocation();
  const state: unknown = location.state;
  const { projectId, type, selectedPlan, areas, goToPlan } = attach;
  // The other filters show no plan, and only the view of what is archived has an archived one.
  const isArchived = attach.isArchived(plan.name);
  const shownIn = type === "plan" && !isArchived ? type : null;
  const to = projectLink("/hub", { project: projectId, plan: plan.name, type: shownIn, only: isArchived ? "archived" : null });
  const across = new URLSearchParams(location.search).get("area") !== new URLSearchParams(to.split("?")[1]).get("area");
  const history = across || isArchived || shownIn !== type ? {}
    : selectedPlan === plan.name ? { replace: true, state }
    : attach.plans?.some(({ name }) => name === selectedPlan) === true ? { replace: true, state: replacingState(location, state) }
    : { state: OPENED_HERE };
  return (
    <Link
      {...history}
      className={`${LINKED} wrap-anywhere`}
      preventScrollReset
      to={to}
      onClick={({ button, metaKey, ctrlKey, shiftKey, altKey }) => { if (button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey) goToPlan(plan.name); }}
    >
      <i aria-hidden="true" className={`mr-1.5 inline-block size-2 rounded-[2px] ${areas === null ? "bg-sky" : `bg-current ${areaOf(plan, areas).color ?? "text-dim"}`}`} />
      {plan.title}
    </Link>
  );
}

/** How many one-offs are attached to a plan, and which, with ways back to them. They change nothing about the plan. */
export function AttachedList({ attach, plan }: { attach: AttachHandle; plan: string }) {
  const now = useNow();
  const items = attach.attachedTo(plan);
  if (items.length === 0) return null;
  return (
    <details className="pt-0.5 text-xs text-sub open:basis-full" data-hub-attached>
      <summary className="cursor-pointer rounded select-none hover:text-ink">{String(items.length)} {items.length === 1 ? "one-off" : "one-offs"} attached</summary>
      <ul className="mt-1.5 mb-1 flex flex-col gap-1 border-l border-edge pl-3">
        {items.map(({ id, title, startedAt }) => (
          <li key={id} className="flex flex-wrap items-baseline gap-x-2">
            <button className={`inline cursor-pointer wrap-anywhere ${LINKED}`} type="button" onClick={() => { attach.goToItem(id); }}>{title}</button>
            <span>{shortDay(startedAt, shownZone(), now)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
