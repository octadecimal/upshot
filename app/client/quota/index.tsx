import type { ReactNode } from "react";

import { type QuotaPool, type QuotaWindow, windowName } from "../../shared/quota.ts";
import { snapshotViewKey } from "../../shared/receiver-workspace.ts";
import { useConnection, useLastContact, useNow, useQuota, useReceiverWorkspace } from "../data/index.ts";
import { OpenOnPC, Screen } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { clockTime, EmptyState, isLow, Meter, type Provider, ProviderMark, providerName, SnapshotReadAt } from "../ui/index.ts";
import { OldReadings, StaleTag } from "./notes.tsx";
import { amount, fullPoolName, isShare, limitOf, poolName, type ProviderQuota, quotaByProvider, summaryOf } from "./pools.ts";
import { ReaderNote } from "./reader.tsx";
import { capitalized, noteOn, readAge, whyEmpty } from "./words.ts";

export { CapacityMeters, CapacityPanel } from "./capacity.tsx";

/** What is left of each provider's limits, and when they reset. */
export function QuotaScreen() {
  const quota = useQuota();
  return <Screen title="Quota">{PAGE.isReceiver ? <SharedCapacity /> : quota === null
    ? <NoReadings title="Quota has not arrived yet" /> : <Providers pools={quota.data.pools} providers={quotaByProvider(quota.data)} />}</Screen>;
}

function SharedCapacity() {
  const workspace = useReceiverWorkspace();
  const now = useNow();
  const snapshots = workspace?.snapshots.filter(row => row.kind === "quota") ?? [];
  return <div className="flex flex-col gap-3.5">
    {snapshots.length === 0 ? <EmptyState icon="gauge" title="No shared quota readings">
      {workspace?.availability.quota === "off" ? "Sharing is off for this viewer." : "No permitted, unexpired quota reading is available."}
    </EmptyState> : (
      <CapacityGrid>{snapshots.map(row => <QuotaCard key={snapshotViewKey(row)} provider={row.reading.provider}>
        <div className="grid grid-cols-[1fr_2fr_auto] items-center gap-2">
          <h3 className="font-semibold wrap-anywhere">{row.window}</h3>
          <Meter className="w-full" isStale={row.refresh === "unknown"} label={providerName(row.reading.provider) + " " + row.window} left={row.reading.remainingPercent} />
          <span className="font-mono font-semibold">{row.reading.remainingPercent}% <small className="font-sans text-sub">left</small></span>
        </div>
        <div>
          <SnapshotReadAt row={row} />
          <p className="text-compact text-sub">{row.reading.resetAt === null ? "Reset unknown" : `Resets ${clockTime(row.reading.resetAt, now)}`}
            {" · "}Reading expires {clockTime(row.expiresAt, now)}</p>
        </div>
      </QuotaCard>)}</CapacityGrid>
    )}
    <OpenOnPC />
  </div>;
}

function CapacityGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-2.5">{children}</div>;
}

function NoReadings({ title }: { title: string }) {
  return <EmptyState icon="gauge" title={title}>What is left of each provider&apos;s limits shows here once it was read.</EmptyState>;
}

function Providers({ pools, providers }: { pools: readonly QuotaPool[]; providers: readonly ProviderQuota[] }) {
  if (providers.length === 0) return <NoReadings title="No quota readings" />;
  return (
    <div className="flex flex-col gap-3.5">
      <Summary pools={pools} />
      <OldReadings />
      <CapacityGrid>
        {providers.map((one) => <ProviderCard key={one.provider} quota={one} />)}
      </CapacityGrid>
      <Source />
    </div>
  );
}

const names = new Intl.ListFormat("en");

function nameOf(pool: QuotaPool): string {
  return fullPoolName(pool, providerName(pool.provider));
}

function Summary({ pools }: { pools: readonly QuotaPool[] }) {
  const { empty, isCertain, lowest } = summaryOf(pools);
  const uncertain = pools.length === 0 ? "No limit was read yet." : "Some readings are old or missing.";
  return (
    <p className="text-sub phone:text-[0.9375rem]">
      {empty.length > 0 ? <b className="text-rose">{names.format(empty.map(nameOf))} can&apos;t run tasks.</b> : pools.length > 0 && isCertain ? "Every pool can run tasks." : uncertain}
      {lowest === null ? null : ` Lowest usable: ${nameOf(lowest.pool)} at ${amount(lowest.left, limitOf(lowest.pool).window)}.`}
    </p>
  );
}

/** Where the numbers come from. */
function Source() {
  const contact = useLastContact();
  const now = useNow();
  const isAway = useConnection() === "unreachable";
  return (
    <p className="text-compact text-dim">
      {isAway && contact !== null ? `Readings as of ${clockTime(contact, now)}.` : `Readings come from ${PAGE.isPhoneListener ? "your" : "this"} PC's background check.`}{" "}
      A pool is only as usable as its emptiest limit.
    </p>
  );
}

function ProviderCard({ quota: { provider, pools, reader } }: { quota: ProviderQuota }) {
  const now = useNow();
  const readAt = reader?.state === "on" ? reader.readAt : null;
  return <QuotaCard provider={provider} age={readAt === null ? null : capitalized(readAge(readAt, now))}>
    {pools.map((pool) => <Pool key={pool.id} pool={pool} />)}
    {reader === null ? null : <div className="text-compact text-sub empty:hidden"><ReaderNote hasPools={pools.length > 0} reader={reader} /></div>}
  </QuotaCard>;
}

function QuotaCard({ provider, age = null, children }: { provider: Provider; age?: string | null; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5 rounded-2xl border border-edge bg-surface p-3.5">
      <header className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="inline-flex"><ProviderMark provider={provider} /></span>
        <h2 className="text-base font-bold phone:text-[1.0625rem]">{providerName(provider)}</h2>
        {age === null ? null : <span className="ml-auto text-xs text-dim">{age}</span>}
      </header>
      {children}
    </section>
  );
}

const TAG = "ml-auto rounded-md border px-1.75 py-1 font-mono text-2xs/none font-semibold whitespace-nowrap uppercase";

function Pool({ pool }: { pool: QuotaPool }) {
  const now = useNow();
  const { state, left, window } = limitOf(pool);
  const reason = whyEmpty(pool, now);
  const low = state === "available" && left !== null && window !== null && isShare(window) && isLow(left);
  return (
    <div className="flex flex-col gap-2.25 border-hair not-first-of-type:border-t not-first-of-type:pt-3.25">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold phone:text-[0.9375rem]">{poolName(pool, providerName(pool.provider))}</h3>
        {state === "empty" ? <span className={`${TAG} border-rose/50 bg-rose/8 text-rose`}>Can&apos;t run</span> : null}
        {low ? <span className={`${TAG} border-amber/45 bg-amber/8 text-amber`}>Low</span> : null}
      </div>
      {pool.windows.length === 0
        ? <p className="text-compact text-sub">No reading yet</p>
        : <ul className="flex flex-col gap-2.25">{pool.windows.map((one, index) => <Limit key={one.window ?? index} pool={pool} window={one} />)}</ul>}
      {reason === null ? null : <p className="rounded-xl border border-rose/45 bg-rose/7 px-3 py-2.25 text-sm text-rose">{reason}</p>}
    </div>
  );
}

function Limit({ pool, window }: { pool: QuotaPool; window: QuotaWindow }) {
  const now = useNow();
  const { remaining, stale } = window;
  const name = windowName(window.window);
  const note = capitalized(noteOn(window, now));
  if (remaining === null) {
    return <li className="grid grid-cols-[4.6rem_1fr] gap-x-2.5 text-sm"><span className="text-sub">{capitalized(name)}</span><span className="text-compact text-sub">{note}</span></li>;
  }
  return (
    <li className="grid grid-cols-[4.6rem_1fr_auto] items-center gap-x-2.5 gap-y-0.75 text-sm">
      <span className="text-sub">{capitalized(name)}</span>
      {isShare(window) ? <Meter className="w-full" isStale={stale} label={`${nameOf(pool)}, ${name}`} left={remaining} /> : <span />}
      <span className={`text-right font-mono font-semibold whitespace-nowrap phone:text-[0.9375rem] ${colorOf(window, remaining)}`}>
        {amount(remaining, window)}<small className="font-sans text-xs font-medium text-sub"> left</small>
      </span>
      <span className="col-start-2 -col-end-1 text-compact text-dim">{stale ? <StaleTag /> : null}{note}</span>
    </li>
  );
}

function colorOf(window: QuotaWindow, remaining: number): string {
  if (window.stale) return "text-ink";
  if (remaining === 0) return "text-rose";
  return isShare(window) && isLow(remaining) ? "text-amber" : "text-ink";
}
