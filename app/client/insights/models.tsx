import type { Profile } from "../../shared/insights.ts";
import { modelName } from "../../shared/timeline/index.ts";
import { ProviderMark } from "../ui/index.ts";
import { Card, Tag } from "./card.tsx";
import { HOST_ORDER, hostName, ROLE_ORDER, roleName } from "./names.ts";

/** The models that Upshot's routing knows, by the program and the role they are for. */
export function ModelProfiles({ profiles }: { profiles: readonly Profile[] }) {
  return (
    <Card about="The models that Upshot suggests for each role. A higher quality number is better. Your rules and the quota left decide which one is used." title="Model profiles">
      {grouped(profiles, ({ host }) => host, HOST_ORDER).map(([host, ofHost]) => (
        <section key={host} className="border-t border-edge pt-3.5">
          <h3 className="font-semibold">{hostName(host)}</h3>
          <dl className="mt-2 grid gap-x-4 gap-y-2.5 min-[480px]:grid-cols-[7.5rem_minmax(0,1fr)]">
            {grouped(ofHost, ({ role }) => role, ROLE_ORDER).map(([role, ofRole]) => (
              <div key={role} className="contents max-[479px]:block">
                <dt className="text-sub">{roleName(role)}</dt>
                <dd className="flex min-w-0 flex-col gap-1.5">
                  {[...ofRole].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.quality - a.quality).map(({ family, provider, quality, isDefault }) => (
                    <span key={`${provider} ${family}`} className="flex flex-wrap items-center gap-2">
                      <ProviderMark provider={provider} />{modelName(family)}<span className="text-xs text-dim">Quality {quality}</span>{isDefault ? <Tag tone="good">Default</Tag> : null}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Card>
  );
}

/** Groups in a fixed order. What the order does not have comes last. */
function grouped<Item>(items: readonly Item[], keyOf: (item: Item) => string, order: readonly string[]): [string, Item[]][] {
  const place = (key: string) => order.includes(key) ? order.indexOf(key) : order.length;
  return [...Map.groupBy(items, keyOf)].sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b));
}
