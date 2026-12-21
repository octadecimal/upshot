import { z } from "zod";

import { hashSchema } from "../../shared/values.ts";
import { type Area, emptyBody, Problem, route, routeWithoutSession } from "../http/index.ts";
import { Access, type Context } from "./access.ts";

export { type Listener as PhoneListener } from "./access.ts";
export { Pairing } from "./pairing.ts";
export { inspect, localNetwork, machine, type Network, PathCheck, reason } from "./tailscale.ts";

const request = z.strictObject({ action: z.enum(["on", "off", "status", "cancel"]), confirm: z.int().optional() });

/** Only PC commands or a signed-in PC browser may configure Serve, issue codes or remove phones. */
export function openDevices(context: Context): Area & { address: () => string | null } {
  const access = new Access(context);
  const act = ({ body }: { body: z.infer<typeof request> }) => access.act(body.action, body.confirm);
  return {
    address: () => access.status.address,
    routes: [
      routeWithoutSession({ method: "POST", path: "/api/command/phone", access: "command", body: request, handle: act }),
      route({ method: "POST", path: "/api/devices/access", body: request, handle: act }),
      route({
        method: "POST", path: "/api/devices/code", body: emptyBody,
        handle: () => {
          if (!access.status.online) throw new Problem(409, "access-off", "Turn phone access on before pairing.");
          access.paired.issue();
          return {};
        },
      }),
      route({
        method: "POST", path: "/api/devices/cancel", body: emptyBody,
        handle: () => { access.paired.cancel(); return {}; },
      }),
      route({
        method: "POST", path: "/api/devices/remove", body: z.strictObject({ id: hashSchema }),
        handle: ({ body }) => { access.paired.remove(body.id); return {}; },
      }),
    ],
  };
}
