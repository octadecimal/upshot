import { phoneStatus } from "../../shared/server.ts";
import { type Command, failed, succeeded } from "../command/index.ts";
import { findServer } from "../server/index.ts";

/** A second invocation confirms the local port shown by the first. The server checks the settings again. */
export const devicesCommand: Command = (args, { home }) => {
  const [action, flag, port] = args;
  if (action !== "on" && action !== "off" && action !== "status") return null;
  if (args.length !== 1 && (action === "status" || args.length !== 3 || flag !== "--confirm" || !/^3\d{4}$/.test(port ?? ""))) return null;
  return findServer(home).then(async (found) => {
    if (found.state !== "running") return failed("Open the dashboard on this PC before managing phone access.");
    const status = await found.server.tell("/api/command/phone", phoneStatus, { action, ...(port ? { confirm: Number(port) } : {}) });
    if (status.problem) return failed(status.problem);
    if (status.change && action !== "status") {
      const local = /127\.0\.0\.1:(\d+)/.exec(status.change)?.[1];
      if (!local) return failed("Could not read the proposed change.");
      return succeeded(`Review this change to Tailscale Serve before continuing. Use only a PC you trust.\n${status.change}\nTo confirm, run upshot dashboard next phone ${action} --confirm ${local}`);
    }
    return succeeded(status.online ? `Phone access is on. Open ${status.address ?? ""} on your private network.` : "Phone access is off.");
  });
};
