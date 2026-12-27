import { type ReactNode, useLayoutEffect, useRef } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { useHubLink } from "./links.ts";

import type { PhoneHubSection } from "../../shared/hub.ts";
import { replacingState, useSheet } from "../frame/index.ts";
import { dependencyGraph } from "../plans/index.tsx";
import { buttonClass, Sheet } from "../ui/index.ts";
import { cellTone } from "./plan-waves.tsx";
import { dependencyWords, planWaves } from "./waves.ts";

type AvailablePhoneHub = Extract<PhoneHubSection, { status: "available" }>;
type PhoneHubSlice = AvailablePhoneHub["slices"][number];

const MERGE_WORDS = { "on green": "When its checks pass", "after testing": "After you test it" } as const;

/** A slice in a wave. A press opens its sheet, which the address holds, so Back closes it. */
export function PhoneSliceCell({ slice }: { slice: PhoneHubSlice }) {
  const { link, state } = useSheet(slice.ref);
  return (
    <li className="flex" data-slice={slice.ref}>
      <Link className={`flex min-h-14 w-full min-w-0 flex-col gap-1 rounded-lg border px-2.5 py-2 text-sm ${cellTone(slice.state)}`} preventScrollReset state={state} to={link}>
        <span><b className="mr-1 font-mono font-medium text-sky">{slice.id}</b>{slice.title}</span>
        <span className="mt-auto text-xs text-sub">
          {slice.state}
          {slice.prs.map(({ number }) => <span key={number}> · <span className="font-mono">#{number}</span></span>)}
        </span>
      </Link>
    </li>
  );
}

/** The sheet of the slice that the address names, if the Hub has it. */
export function PhoneSliceSheet({ hub }: { hub: AvailablePhoneHub }) {
  const [search] = useSearchParams();
  const ref = search.get("sheet");
  const slice = hub.slices.find((one) => one.ref === ref);
  return slice === undefined ? null : <SliceDetails hub={hub} slice={slice} />;
}

function SliceDetails({ hub, slice }: { hub: AvailablePhoneHub; slice: PhoneHubSlice }) {
  const projectLink = useHubLink();
  const { close } = useSheet(slice.ref);
  const content = useRef<HTMLDivElement>(null);
  const shown = useRef(slice.ref);
  // A link in the sheet shows another slice in it. It starts at its top, with the focus, as a sheet that opens does.
  useLayoutEffect(() => {
    if (shown.current === slice.ref) return;
    shown.current = slice.ref;
    // The sheet's body, which holds the content and scrolls.
    const body = content.current?.parentElement;
    body?.scrollTo({ top: 0 });
    body?.focus();
  }, [slice.ref]);
  const waves = planWaves(dependencyGraph(hub, { plan: slice.plan, showsMerged: true }), hub.slices.filter((one) => one.plan === slice.plan));
  const wave = waves.findIndex((one) => one.some(({ ref }) => ref === slice.ref)) + 1;
  const neededBy = hub.slices.filter((one) => one.dependsOn.some(({ target }) => target === slice.ref));
  const needs = slice.dependsOn.map(({ text, target }) => ({ text, found: hub.slices.find((one) => one.ref === target) }));
  return (
    <Sheet title={slice.ref} onClose={close}>
      <div ref={content} className="flex flex-col gap-3 text-base wrap-anywhere">
        <div className="flex flex-col gap-1.5">
          <h3 className="font-semibold">{slice.title}</h3>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] text-sub">
            <span className={`inline-flex items-center rounded-md border px-2 text-sm leading-6 ${cellTone(slice.state).replace("line-through", "")}`}>{slice.state}</span>
            <span>{hub.plans.find((one) => one.name === slice.plan)?.title ?? slice.plan}</span>
          </p>
        </div>
        <dl className="divide-y divide-hair border-y border-hair text-[0.9375rem]">
          <Fact name="Wave">{wave === 0 ? "Unknown" : `${String(wave)} of ${String(waves.length)}`}</Fact>
          <Fact name="Pull request">
            {slice.prs.length === 0 ? "None named" : <span className="font-mono text-sm">{slice.prs.map(({ number }) => `#${String(number)}`).join(", ")}</span>}
          </Fact>
          {slice.merge === null ? null : <Fact name="Merge">{MERGE_WORDS[slice.merge]}</Fact>}
          {slice.gates === null ? null : <Fact name="Gates">{slice.gates}</Fact>}
          <Fact name="Depends on">
            {needs.length === 0 ? "Nothing" : (
              <span className="flex flex-col gap-1.5">
                {needs.map(({ text, found }, index) => found === undefined ? <span key={index}>{dependencyWords(text)}</span> : <Other key={index} slice={found} />)}
              </span>
            )}
          </Fact>
          <Fact name="Needed by">
            {neededBy.length === 0 ? "Nothing" : <span className="flex flex-col gap-1.5">{neededBy.map((one) => <Other key={one.ref} slice={one} />)}</span>}
          </Fact>
        </dl>
        <Link className={buttonClass()} state={{ defaultOnly: true }} to={projectLink("/plan", { project: hub.id, plan: slice.plan, slice: slice.ref })}>Read it in the plan</Link>
      </div>
    </Sheet>
  );
}

/** Another slice that this one names. Its sheet takes this one's place, so that one Back press still closes it. */
function Other({ slice }: { slice: PhoneHubSlice }) {
  const { link } = useSheet(slice.ref);
  const location = useLocation();
  return (
    <span className="block">
      <Link className="inline-block min-h-6 text-mint underline underline-offset-2" preventScrollReset replace state={replacingState(location, location.state)} to={link}>{slice.ref} · {slice.title}</Link>
      {" "}<span className="text-sub">{slice.state}</span>
    </span>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,6.25rem)_minmax(0,1fr)] gap-x-2 py-2 max-[21rem]:grid-cols-1">
      <dt className="text-sub">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
