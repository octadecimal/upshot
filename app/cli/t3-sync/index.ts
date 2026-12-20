import { isDemoHome } from "../../server/demo-home/index.ts";
import { consent, syncStatus } from "../../server/t3-sync/index.ts";
import { type Command, failed, succeeded } from "../command/index.ts";
import { findServer } from "../server/index.ts";

const NOTICE = "On Windows this reads local T3 runtime and environment metadata and lists threads for registered Git projects every 30 seconds. It requests zero messages and keeps only live activity in memory.";

export const t3SyncCommand: Command = async (args, { home }) => {
  const [action] = args;
  if (args.length !== 1 || (action !== "status" && action !== "enable" && action !== "disable")) {
    return failed(NOTICE + "\nUse dashboard t3-sync status, enable or disable.", 2);
  }
  if (isDemoHome(home)) return failed("T3 sync is unavailable in the demo.");
  try {
    const enabled = consent(home, action === "status" ? undefined : action === "enable");
    const found = await findServer(home);
    if (found.state === "running") {
      const status = await found.server.tell("/api/command/t3-sync", syncStatus);
      if (!status.enabled) return succeeded("T3 sync disabled. " + NOTICE);
      const last = status.lastSuccess === null ? "No successful poll yet." : "Last successful poll " + new Date(status.lastSuccess).toISOString() + ".";
      return succeeded("T3 sync enabled. " + last + (status.failed ? " Poll failed. Check the local T3 installation and running server." : ""));
    }
    if (found.state === "silent") return failed("Dashboard server did not respond. Check t3-sync status again.");
    return succeeded(enabled ? "T3 sync enabled. Dashboard server stopped." : "T3 sync disabled. " + NOTICE);
  } catch {
    return failed("Could not confirm T3 sync. Check the private dashboard folder and server version.");
  }
};
