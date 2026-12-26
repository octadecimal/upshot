import { useEffect, useState } from "react";

import { type HubKey, keyMeans, readHubKeys, writeHubKeys } from "./keys-model.ts";
import { QUIET_LINK } from "./start-parts.tsx";

/** Where a person types, or where a control takes letters and arrows as its own. */
const TYPING = "input, textarea, select, [role=textbox], [role=combobox], [role=listbox], [role=menu]";
/** A question, or a short task, over the page. */
const OVER_THE_PAGE = "dialog[open], :popover-open";

/**
 * The Hub's keys: one handler for the whole page. It reads the page as it stands: what `J` and `K` stop at carries
 * `data-hub-stop`, in the order of the page, and what `Esc` closes is a stop that says it is expanded.
 */
function useHubKeys(lettersOn: boolean): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const means = keyMeans(event, lettersOn);
      if (means === null || document.querySelector(OVER_THE_PAGE) !== null) return;
      const { target } = event;
      if (!(target instanceof HTMLElement) || target.isContentEditable || target.closest(TYPING) !== null) return;
      if (act(means, target)) event.preventDefault();
    };
    document.addEventListener("keydown", press);
    return () => { document.removeEventListener("keydown", press); };
  }, [lettersOn]);
}

/** Does what the key means from where the focus is, and says whether there was anything to do. */
function act(means: HubKey, from: HTMLElement): boolean {
  switch (means) {
    case "next": return focusOn(stops().find((stop) => !stop.contains(from) && follows(from, stop)));
    case "previous": return focusOn(stops().findLast((stop) => !stop.contains(from) && !follows(from, stop)));
    case "close": return close(from);
    case "filters": return focusOn(find("[data-hub-filter] [aria-current]") ?? find("[data-hub-filter] a") ?? find("[data-hub-still]"));
    case "box": {
      const box = find("[data-hub-box]");
      box?.focus({ preventScroll: true });
      box?.scrollIntoView({ block: "center" });
      return box !== null;
    }
  }
}

/** Closes the open plan or thread the way a click on its title does. With two open and the focus in neither, it does nothing. */
function close(from: HTMLElement): boolean {
  const open = stops().filter((stop) => stop.getAttribute("aria-expanded") === "true");
  const row = from.closest("li[data-plan], li[data-thread]");
  const here = open.find((stop) => stop.closest("li") === row);
  const [only] = open;
  const chosen = here ?? (open.length === 1 ? only : undefined);
  if (chosen === undefined) return false;
  focusOn(chosen);
  chosen.click();
  return true;
}

function focusOn(element: HTMLElement | null | undefined): boolean {
  if (element === null || element === undefined) return false;
  // A browser's own scroll to the focus can stop while a part is still outside.
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "nearest" });
  return true;
}

const find = (selector: string) => document.querySelector<HTMLElement>(`main ${selector}`);
const stops = () => [...document.querySelectorAll<HTMLElement>("main [data-hub-stop]")];
/** Whether `stop` comes after `from` in the page, which includes what `from` holds. */
const follows = (from: Node, stop: Node) => (from.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

/**
 * The line at the end of the page that names the keys, and turns the letter keys off and on. The page's one key handler lives
 * with it, so that both follow the same choice. `/` and `N` are named only where there is something for them to reach.
 */
export function KeyLine({ hasFilters, hasBox }: { hasFilters: boolean; hasBox: boolean }) {
  const [isOn, setOn] = useState(() => readHubKeys(localStorage));
  useHubKeys(isOn);
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-dim" data-hub-keys>
      {isOn ? (
        <>
          <span><Kbd>J</Kbd> and <Kbd>K</Kbd> move</span>
          <span><Kbd>Enter</Kbd> opens</span>
          <span><Kbd>Esc</Kbd> closes</span>
          {hasFilters ? <span><Kbd>/</Kbd> goes to the filters</span> : null}
          {hasBox ? <span><Kbd>N</Kbd> goes to the box</span> : null}
        </>
      ) : <span>Letter keys are off.</span>}
      {/* One button for both, so that the focus stays on it. */}
      <button
        className={QUIET_LINK} type="button"
        onClick={() => {
          setOn(!isOn);
          writeHubKeys(!isOn, localStorage);
        }}
      >
        {isOn ? "Turn keys off" : "Turn on"}
      </button>
    </p>
  );
}

export function Kbd({ children }: { children: string }) {
  return <kbd className="rounded border border-edge-strong px-1.5 font-mono text-2xs">{children}</kbd>;
}
