import { disableReaderSchema, enableReaderSchema } from "../../shared/quota.ts";
import { noBody, type OpenArea, Problem, route } from "../http/index.ts";
import { Quota } from "./quota.ts";

/** Reads the providers that the person turned on, and lets a page on this PC turn them on and off. */
export const openQuota: OpenArea = ({ data, log, stop, now }) => {
  const { database, home, isDemo, sections } = data;
  const quota = new Quota({ database, home, env: process.env, now, log });
  const isWorking = () => {
    const overview = sections.get("overview");
    return overview?.name === "overview" && overview.data.activeCount.verified > 0;
  };
  if (!isDemo) stop.add("writes", quota.collect(() => sections.isFollowed || isWorking()).close);
  const refuseInDemo = () => {
    if (isDemo) throw new Problem(409, "demo", "A demo shows invented quota and reads no provider.");
  };
  return {
    routes: [
      route({ method: "GET", path: "/api/quota/readers", body: noBody, handle: () => quota.settings() }),
      route({
        method: "POST", path: "/api/quota/enable", body: enableReaderSchema,
        handle: ({ body }) => {
          refuseInDemo();
          const chosen = quota.enable(body);
          if ("choices" in chosen) {
            throw new Problem(409, "scope-needed", `Readings of several subscriptions are stored. Choose one of them: ${chosen.choices.join(", ")}.`);
          }
          return quota.settings();
        },
      }),
      route({
        method: "POST", path: "/api/quota/disable", body: disableReaderSchema,
        handle: ({ body }) => {
          refuseInDemo();
          quota.disable(body.provider);
          return quota.settings();
        },
      }),
    ],
  };
};
