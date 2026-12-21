import { stdin, stdout } from "node:process";
import { parseArgs } from "node:util";

import { z } from "zod";

import { SUMMARY_CONSENT, summaryDisclosure } from "../../shared/plan-summary.ts";
import { receiverTicket } from "../../shared/receiver-admin.ts";
import { RECEIVER_FILE, receiverConfigured } from "../../server/instance/index.ts";
import { consent, MachineStore, REPORT_CONSENT, SnapshotApprovals } from "../../server/machines/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { accessRequest, accessStatus, ports, receiverCommandBody, receiverResult, receiverStatus, startReceiver } from "../../server/receiver/index.ts";
import { describeBuild } from "../../shared/build-info.ts";
import { type Command, type CommandContext, failed, succeeded } from "../command/index.ts";
import { confirmMachineChange, snapshotCommand } from "../machines/index.ts";
import { findServer, hasStopped, nothing, statusSchema } from "../server/index.ts";

export const privateReceiver: Command = (args, context) => execute(args, context);

const HELP = "Use dashboard receiver serve --admin-port PORT --device-port PORT, status, stop, reset --confirm, preview OWNER --acknowledge-outbound, confirm, off, viewer-code, viewer-cancel, viewer-list, viewer-revoke ID, invite NAME, invite-cancel, revoke ID, project-add LABEL FINGERPRINT SENDER_ID..., project-expect PROJECT_ID SENDER_ID..., project-remove ID or approve GRANT PROJECT FINGERPRINT --confirm-consent.";
const SUMMARY_HELP = "Use dashboard receiver summary-select PROJECT GRANT or summary-revoke PROJECT.";
const ADMIN_HELP = "Use dashboard receiver admin-ticket in a private terminal on the receiver.";

// The CLI supplies the actual terminal state. Tests use the same proof and command exchange on synthetic loopback.
export async function issueReceiverAdminTicket(home: string, configuration: string | null, terminal: { input: boolean; output: boolean }) {
  if (!terminal.input || !terminal.output) return failed(ADMIN_HELP);
  let saved: unknown;
  try { saved = JSON.parse(configuration ?? "null"); }
  catch { return failed("The private receiver port configuration is unreadable."); }
  const configured = z.object(ports.shape).safeParse(saved);
  if (!configured.success) return failed("The private receiver port configuration is unreadable.");
  const found = await findServer(home);
  if (found.state !== "running") return failed("The command could not verify the running private receiver. Check its status before issuing a ticket.");
  const { server } = found;
  if (server.address !== `http://127.0.0.1:${String(configured.data.adminPort)}`) {
    return failed("The running command listener does not match the configured receiver admin port.");
  }
  const { ticket } = await server.tell("/api/command/receiver-admin-ticket", receiverTicket);
  return succeeded(`Receiver admin at ${server.address}/ through the verified SSH forward. Enter this ticket within 30 seconds:\n${ticket}`);
}

async function execute(args: readonly string[], { home, folder }: CommandContext) {
  const [action, first, second, third, fourth] = args;
  if (action === "serve") {
    const { values } = parseArgs({ args: args.slice(1), options: { "admin-port": { type: "string" }, "device-port": { type: "string" } } });
    const requested = ports.safeParse({ adminPort: Number(values["admin-port"]), devicePort: Number(values["device-port"]) });
    if (!requested.success) return failed("Choose an admin port from 1024–65535 except 8443 and a device port from 1–1023.", 2);
    const live = await startReceiver({ home, built: folder, ...requested.data });
    const stop = () => { void live.stop(); };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    try { await live.stopped; }
    finally {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    }
    return succeeded("The private receiver stopped.");
  }
  const privateFolder = openPrivateFolder(home, { create: false });
  if (!privateFolder || !receiverConfigured(privateFolder)) return failed("This home has no private receiver configuration.");
  const snapshots = snapshotCommand(new SnapshotApprovals(new MachineStore(home), "receive"), args);
  if (snapshots) return snapshots;
  if (action === "admin-ticket" && args.length === 1) {
    return issueReceiverAdminTicket(home, privateFolder.read(RECEIVER_FILE), { input: stdin.isTTY, output: stdout.isTTY });
  }
  if (action === "reset" && first === "--confirm" && args.length === 2) {
    new MachineStore(home).reset();
    return succeeded("The receiver identity, projects, machine grants and viewer pairings were reset. Revoke the old identity on its peers and pair afresh.");
  }
  const found = await findServer(home);
  if (found.state !== "running") return action === "status" && args.length === 1
    ? succeeded("The private receiver is stopped or unreachable.") : failed("Start the private receiver before using its admin commands.");
  const { server } = found;
  const status = () => server.get("/api/command/receiver", receiverStatus);
  if (action === "status" && args.length === 1) {
    const { access, machines, projects } = await status();
    const verified = await findServer(home);
    if (verified.state !== "running" || verified.server.pid !== server.pid) return failed("The receiver changed during the status check.");
    const running = await verified.server.get("/api/command/status", statusSchema);
    return succeeded([
      `${describeBuild(running)} command listener at ${server.address} (PID ${String(server.pid)})`,
      ...describeAccess(access),
      "Local receiver identity: " + (machines.identity ?? "unknown"),
      ...projects.flatMap(project => [
        `Project ${project.label} | ${project.id} | fingerprint ${project.fingerprint} | expected senders ${project.senders.join(", ")}`,
        `  Plan summaries ${project.summary?.coverage ?? "off"}${project.summary?.source ? " | " + project.summary.source : ""}`
          + (project.summary?.lastRead == null ? "" : " | last read " + new Date(project.summary.lastRead).toISOString()),
      ]),
      ...machines.peers.flatMap(peer => [
        `Sender ${peer.label} | ${peer.id}${peer.revoked ? " | revoked" : ""}`,
        ...peer.grants.map(grant => `  ${grant.id} | ${grant.revoked ? "revoked" : grant.receiver ? "approved" : "pending"} | fingerprint ${grant.sender.fingerprint}`
          + (grant.summaryConsent ? " | PC consented to plan summaries" : "")),
      ]),
    ].join("\n"));
  }
  if (action === "stop" && args.length === 1) {
    await server.tell("/api/command/stop", nothing);
    return await hasStopped(home) ? succeeded("The private receiver stopped.") : failed("The private receiver has not finished stopping.");
  }
  const setup = accessRequest.safeParse(
    action === "preview" && second === "--acknowledge-outbound" && args.length === 3
      ? { action, owner: first, acknowledged: true } : args.length === 1 ? { action } : null,
  );
  if (setup.success) {
    const access = await server.tell("/api/command/receiver-access", accessStatus, setup.data);
    const lines = describeAccess(access);
    if (setup.data.action === "preview") {
      lines.unshift("Other VPS processes may reach tailnet services as this owner. Review outbound restrictions before enabling access.");
      if (access.change) lines.push("An administrator must recheck availability and apply only the displayed rule, then run dashboard receiver confirm.");
    }
    return access.problem ? failed(lines.join("\n")) : succeeded(lines.join("\n"));
  }
  if (action === "preview") return failed("Review outbound restrictions. Other VPS processes may reach tailnet services as its owner. Then use dashboard receiver preview OWNER --acknowledge-outbound.", 2);
  if (action === "summary-select" || action === "summary-revoke") {
    if (!first || (action === "summary-select" ? args.length !== 3 : args.length !== 2)) return failed(SUMMARY_HELP, 2);
    const { projects, machines } = await status();
    const project = projects.find(one => one.id === first);
    if (!project) return failed("Choose a project from receiver status.");
    const previous = project.summarySource?.generation ?? null;
    if (action === "summary-select") {
      const peer = machines.peers.find(one => !one.revoked && one.grants.some(grant =>
        grant.id === second && !grant.revoked && grant.receiver?.id === first && grant.summaryConsent));
      if (!peer) return failed("Choose an approved grant with plan summary consent on its PC.");
      await confirmMachineChange(summaryDisclosure + "\nSource: " + peer.label + "\nSender identity: " + peer.id
        + "\nProject fingerprint: " + project.fingerprint + (previous ? "\nThe current source and its summary will be removed." : ""));
    } else if (!previous) return succeeded("Plan summaries are off for this project.");
    const body = receiverCommandBody.parse(action === "summary-select"
      ? { action, project: first, grant: second, previous, consentVersion: SUMMARY_CONSENT }
      : { action, project: first, previous });
    const result = await server.tell("/api/command/receiver", receiverResult, body);
    return result.error ? failed(result.error) : succeeded("The private receiver accepted the plan summary change.");
  }
  const command = receiverCommandBody.safeParse(
    action === "project-add" ? { action, label: first, fingerprint: second, senders: args.slice(3) }
      : action === "project-expect" ? { action, id: first, senders: args.slice(2) }
      : action === "approve" && fourth === "--confirm-consent" && args.length === 5
        ? { action, grant: first, project: second, fingerprint: third, consentVersion: REPORT_CONSENT }
        : args.length === 1 ? { action }
          : args.length === 2 ? { action, ...(action === "invite" ? { label: first } : { id: first }) } : null,
  );
  if (!command.success) return failed((action === "approve" ? consent + "\n" : "") + HELP + "\n" + SUMMARY_HELP + "\n" + ADMIN_HELP, 2);
  const sendsCode = command.data.action === "viewer-code" || command.data.action === "invite";
  if (sendsCode && (!stdin.isTTY || !stdout.isTTY)) return failed("Issue codes only in a private interactive terminal.");
  const result = await server.tell("/api/command/receiver", receiverResult, command.data);
  if (result.error) return failed(result.error);
  if (result.code) return succeeded(result.identity ? `Verify the receiver identity on the sender: ${result.identity}\n${result.code}` : result.code);
  if (result.viewers) return succeeded(result.viewers.map(viewer => `${viewer.name} | ${viewer.id} | last seen ${viewer.seenAt ?? "unknown"}`).join("\n") || "No paired viewers.");
  return succeeded(result.project ? `Project added: ${result.project}` : "The private receiver accepted the change.");
}

function describeAccess(access: z.infer<typeof accessStatus>): string[] {
  return [
    access.address ? `Private viewer address: ${access.address}` : access.enabled ? "Private access is blocked pending verification." : "Private access is off.",
    ...(access.keyExpiry ? [`Tailscale node key expires at ${access.keyExpiry}.`] : []),
    ...[access.change, access.cleanup, access.problem].filter(line => line !== null),
  ];
}
