import type { z } from "zod";

import { startupChangeSchema } from "../../shared/startup.ts";
import { EXIT_CODES } from "../ending/index.ts";
import { emptyBody, noBody, type OpenArea, Problem, route, routeWithoutSession } from "../http/index.ts";
import { readState, removeInstalled } from "../installed/index.ts";
import { loginEntry, LoginRefused, readStartup, turnOn } from "../login/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";

/** Starting at login: the switch and the status that the Settings page shows, and making room for another build. */
export const openStartup: OpenArea = ({ process: { home, built, launched, login, stop: stopServer }, stop, log }) => {
  const open = () => {
    const folder = openPrivateFolder(home, { create: true });
    return { folder, entry: login ?? loginEntry(folder, home) };
  };
  const look = () => {
    const { folder, entry } = open();
    return readStartup(folder, entry, launched);
  };
  // The launcher needs the installed copy until this server stops. Whether anything still starts it is looked
  // up then, so the server that a crash or an update put in this one's place removes it too.
  stop.add("database", async () => {
    const folder = openPrivateFolder(home, { create: false });
    if (folder === null || readState(folder).current === null) return;
    const entry = login ?? loginEntry(folder, home);
    if (entry.unavailable === null) await removeInstalled(folder, async () => await entry.look() === "off");
  });

  const change = async (login: z.infer<typeof startupChangeSchema>["login"]) => {
    const { folder, entry } = open();
    if (entry.unavailable !== null) throw new Problem(409, "startup-unavailable", "Starting at login cannot be turned on here.");
    if (login === "off") {
      await entry.remove();
      log("login-off");
      return;
    }
    const verdict = await turnOn(folder, entry, built, { replace: false, retry: false });
    if (verdict === "failed") throw new Problem(409, "build-failed", "This version kept crashing before, so it does not start at login.");
    log("login-on");
  };

  return {
    routes: [
      route({ method: "GET", path: "/api/startup", body: noBody, handle: look }),
      route({
        method: "PUT", path: "/api/startup", body: startupChangeSchema,
        handle: async ({ body }) => {
          try {
            await change(body.login);
          } catch (error) {
            if (error instanceof LoginRefused) throw new Problem(409, "startup-refused", error.message);
            throw error;
          }
          return look();
        },
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/hand-over", access: "command", body: emptyBody,
        handle: () => {
          stopServer(EXIT_CODES.handedOver);
          return {};
        },
      }),
    ],
  };
};
