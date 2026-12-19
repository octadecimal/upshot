import {
  generalChangeSchema, learningChangeSchema, learningForgetSchema, learningResetSchema, readingChangeSchema, readingRemovalSchema, routingChangeSchema, routingCheckSchema,
  routingClearSchema,
} from "../../shared/settings.ts";
import { readRegistrations, storeFolder } from "../builder/index.ts";
import { noBody, type OpenArea, route } from "../http/index.ts";
import { FileChanges, watchedFiles } from "./changes.ts";
import { demoPlaces, seedDemo } from "./demo.ts";
import { GeneralSettings } from "./general.ts";
import { type Place, readInsights } from "./insights.ts";
import { LearningSettings } from "./learning.ts";
import { ReadingSettings } from "./readings.ts";
import { refusalOf } from "./refusals.ts";
import { RoutingSettings } from "./routing.ts";

/**
 * The routes of the Settings and Insights pages, all of them for this PC only, over the files that 3.x has. A change
 * answers the fresh state. Every open page hears through the section `server` that something changed.
 */
export const openSettings: OpenArea = ({ data, now, stop, log }) => {
  const { home, isDemo, sections } = data;
  const store = storeFolder(home);
  const general = new GeneralSettings(data.database, store);
  const routing = new RoutingSettings(home);
  const learning = new LearningSettings(home);
  const readings = new ReadingSettings(store);
  const places = (): Place[] => isDemo
    ? demoPlaces(home, sections)
    : readRegistrations(home).flatMap(({ id, name, path }) => path === null ? [] : [{ id, name, path }]);
  if (isDemo) seedDemo(home, store, places(), now());
  const insights = async () => {
    const read = places();
    paths = read.map(({ path }) => path);
    return readInsights(home, read, now());
  };

  let changes = 0;
  /** The projects of the last answer, whose own preferences may change too. */
  let paths: readonly string[] = [];
  const publish = () => {
    const server = sections.get("server");
    if (server?.name === "server") sections.set({ name: "server", data: { ...server.data, settings: { general: general.read().general, changes } } });
  };
  publish();
  const files = new FileChanges({
    files: () => watchedFiles(home, store, paths),
    isNeeded: () => sections.isFollowed,
    changed: () => {
      changes += 1;
      publish();
    },
  });
  stop.add("streams", () => { files.close(); });

  /** Runs a change, tells the open pages about it, and gives a reason that a page may show when it fails. */
  const change = <Answer>(event: string, run: () => Answer): Answer => {
    try {
      const answer = run();
      log(event);
      return answer;
    } catch (error) {
      throw refusalOf(error);
    } finally {
      files.look();
    }
  };
  /** Quota is built from the readings. A demo's is invented, so it stays. */
  const refreshQuota = () => { void data.refresh(); };

  return {
    routes: [
      route({ method: "GET", path: "/api/insights", body: noBody, handle: insights }),
      route({ method: "GET", path: "/api/settings/general", body: noBody, handle: () => general.read() }),
      route({
        method: "PUT", path: "/api/settings/general", body: generalChangeSchema,
        handle: ({ body }) => {
          const answer = change("general-saved", () => general.save(body.general, body.revision));
          // A view that only the database holds changed no file.
          publish();
          return answer;
        },
      }),
      route({ method: "GET", path: "/api/settings/routing", body: noBody, handle: () => routing.read() }),
      route({
        method: "POST", path: "/api/settings/routing/check", body: routingCheckSchema,
        handle: ({ body }) => change("routing-checked", () => {
          routing.check(body.values);
          return {};
        }),
      }),
      route({
        method: "PUT", path: "/api/settings/routing", body: routingChangeSchema,
        handle: ({ body }) => change("routing-saved", () => routing.save(body.values, body.revision)),
      }),
      route({
        method: "POST", path: "/api/settings/routing/clear", body: routingClearSchema,
        handle: ({ body }) => change("routing-cleared", () => routing.clear(body.revision)),
      }),
      route({
        method: "PUT", path: "/api/settings/learning", body: learningChangeSchema,
        handle: async ({ body }) => {
          change(body.enabled ? "learning-on" : "learning-off", () => { learning.setEnabled(body.enabled); });
          return (await insights()).learning;
        },
      }),
      route({
        method: "POST", path: "/api/settings/learning/forget", body: learningForgetSchema,
        handle: ({ body }) => change("learning-forgotten", () => ({ deleted: learning.forget(body.project) })),
      }),
      route({
        method: "POST", path: "/api/settings/learning/reset", body: learningResetSchema,
        handle: () => change("learning-reset", () => ({ deleted: learning.reset() })),
      }),
      route({ method: "GET", path: "/api/settings/readings", body: noBody, handle: () => readings.read(now()) }),
      route({
        method: "POST", path: "/api/settings/readings", body: readingChangeSchema,
        handle: ({ body }) => change("reading-saved", () => {
          readings.save(body, now());
          refreshQuota();
          return readings.read(now());
        }),
      }),
      route({
        method: "POST", path: "/api/settings/readings/remove", body: readingRemovalSchema,
        handle: ({ body }) => change("reading-removed", () => {
          readings.remove(body, now());
          refreshQuota();
          return readings.read(now());
        }),
      }),
    ],
  };
};
