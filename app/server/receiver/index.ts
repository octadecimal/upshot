import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import { ALERT_PATH, alertRequest } from "../../shared/alerts.ts";
import { CHECKS_PATH, checkSelection, checkSummaries, checkView } from "../../shared/checks.ts";
import { COMPANION_CHANGES, changePage, changeRead } from "../../shared/companion-changes.ts";
import { SUMMARY_CONSENT, summaryView } from "../../shared/plan-summary.ts";
import { type ReceiverMachineAction, receiverMachineAction, receiverMachinesPath, type ReceiverViewerAction, receiverViewerAction, receiverViewersPath } from "../../shared/receiver-admin.ts";
import { QUESTION_ACTIONS, QUESTION_COVERAGE, snapshotViewKey, WORKSPACE_PATH, workspaceViewerView, workspaceView } from "../../shared/receiver-workspace.ts";
import { PLAN_DETAIL_PATH, PLAN_DETAIL_STATUS, detailCopy, detailIndex, detailSelection } from "../../shared/plan-detail.ts";
import { HISTORY_DETAILS, HISTORY_PATH, historyCopy, historyIndex, historySelection } from "../../shared/timeline-history.ts";
import { receiverConsentPath } from "../../shared/snapshot-consent.ts";
import { devicesSectionSchema } from "../../shared/server.ts";
import { hashSchema, lineSchema } from "../../shared/values.ts";
import { readBuildInfo } from "../build-info/index.ts";
import { type Database, openDatabase } from "../database/index.ts";
import type { DataCore } from "../data/index.ts";
import { type Network, Pairing } from "../devices/index.ts";
import { openEvents } from "../events/index.ts";
import { emptyBody, noBody, Problem, route, routeWithoutSession } from "../http/index.ts";
import { openIdentity, randomText } from "../identity/index.ts";
import { hasServerRecord, receiverConfigured, takeLock, writeRecord } from "../instance/index.ts";
import { createServer } from "../listener/index.ts";
import { openLog } from "../log/index.ts";
import { Checks, GitHub, type GitHubSend, label, MachineStore, machineSenderRoutes, peerId, Receiver, REPORT_CONSENT, resetOutstanding, SharingConflict, sharingStatus, summarySource, SharingUnavailable, type SnapshotAuthority } from "../machines/index.ts";
import { SnapshotApprovals, snapshotOwnerRoutes } from "../machines/index.ts";
import { HOST } from "../port/index.ts";
import { openPrivateFolder } from "../private-folder/index.ts";
import { SectionStore } from "../sections/index.ts";
import { CleanStop } from "../stop/index.ts";
import { ACCESS_REFRESH_MS, accessRequest, accessStatus, ExternalAccess, loadReceiver } from "./access.ts";
import { machineSettings } from "./admin-machines.ts";
import { receiverAdminSession } from "./admin-session.ts";
import { Alerts } from "./alerts.ts";
import { companionChangeSources } from "./change-sources.ts";
import { CompanionChanges } from "./changes.ts";
import type { PreparePush } from "./push.ts";
import { deviceSocket, ports } from "./socket.ts";
import { combinedView } from "./view.ts";

export { accessRequest, accessStatus, ports };
export { deviceSocket } from "./socket.ts";

const projectStatus = z.strictObject({
  id: hashSchema, generation: z.uuid(), fingerprint: hashSchema, label: lineSchema(64), senders: z.array(hashSchema),
  summarySource: summarySource.optional(), summary: summaryView.omit({ plans: true }).optional(),
});
export const receiverStatus = z.object({ access: accessStatus, machines: sharingStatus, projects: z.array(projectStatus) });
export const receiverCommandBody = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("viewer-code") }),
  z.strictObject({ action: z.literal("viewer-cancel") }),
  z.strictObject({ action: z.literal("viewer-list") }),
  z.strictObject({ action: z.literal("viewer-revoke"), id: hashSchema }),
  z.strictObject({ action: z.literal("invite"), label }),
  z.strictObject({ action: z.literal("invite-cancel") }),
  z.strictObject({ action: z.literal("revoke"), id: z.union([hashSchema, z.uuid()]) }),
  z.strictObject({ action: z.literal("project-add"), label, fingerprint: hashSchema, senders: z.array(hashSchema).min(1).max(32) }),
  z.strictObject({ action: z.literal("project-expect"), id: hashSchema, senders: z.array(hashSchema).min(1).max(32) }),
  z.strictObject({ action: z.literal("project-remove"), id: hashSchema }),
  z.strictObject({ action: z.literal("approve"), grant: z.uuid(), project: hashSchema, fingerprint: hashSchema, consentVersion: z.literal(REPORT_CONSENT) }),
  z.strictObject({ action: z.literal("summary-select"), grant: z.uuid(), project: hashSchema, previous: z.uuid().nullable(),
    consentVersion: z.literal(SUMMARY_CONSENT) }),
  z.strictObject({ action: z.literal("summary-revoke"), project: hashSchema, previous: z.uuid() }),
]);
export const receiverResult = z.object({
  code: z.string().optional(), identity: hashSchema.optional(), project: hashSchema.optional(),
  viewers: devicesSectionSchema.shape.devices.optional(), error: z.string().optional(),
});

interface Options extends z.infer<typeof ports> {
  home: string;
  built: string;
  network?: Network;
  github?: GitHubSend;
  push?: PreparePush;
  now?: () => number;
  tick?: () => number;
  snapshotAuthority?: SnapshotAuthority;
  snapshotOwners?: (store: MachineStore, pairing: Pairing) => SnapshotApprovals;
  /** The kernel socket attachment is the local test boundary. */
  socket?: () => { host: typeof HOST; port: number };
}

export async function startReceiver(options: Options) {
  const { home, built, adminPort, devicePort, now = Date.now } = options;
  const requested = ports.parse({ adminPort, devicePort });
  const inherited = options.socket ? options.socket() : { fd: deviceSocket(home, devicePort), host: HOST };
  const folder = openPrivateFolder(home, { create: true });
  const launcher = takeLock(folder, "launcher.lock");
  if (!launcher) throw new Error("Stop the dashboard launcher before running the private receiver.");
  const release = takeLock(folder);
  if (!release) {
    launcher();
    throw new Error("This account already runs a dashboard or receiver.");
  }
  const stop = new CleanStop();
  let opened: Database | undefined;
  let admin: ReturnType<typeof createServer> | undefined;
  let device: ReturnType<typeof createServer> | undefined;
  try {
    if (resetOutstanding(folder)) throw new Error("The previous sharing reset is incomplete.");
    const config = loadReceiver(folder, requested);
    const log = openLog(folder);
    const store = new MachineStore(home, log);
    const saved = store.read();
    if (hasServerRecord(folder) && (!receiverConfigured(folder) || saved.receiverProjects === undefined)) {
      throw new Error("Use a dedicated home without PC dashboard state.");
    }
    if (saved.receiverProjects === undefined && (saved.mode !== undefined || saved.label !== null || saved.peers.length || saved.grants.length || saved.correlations.length)) {
      throw new Error("Use a dedicated home without PC machine sharing state.");
    }
    const database = opened = openDatabase(folder.path);
    stop.add("database", () => database.close());
    if (database.read(sql => sql.prepare("SELECT settings FROM phone_access").get())) {
      throw new Error("This home has PC device access settings. Use a separate dedicated account.");
    }
    const [run, control] = [randomUUID(), randomText()];
    const { build, version, ready } = readBuildInfo(built);
    const identity = openIdentity(folder);
    const sections = new SectionStore(now);
    const paired = new Pairing(database, now, () => undefined, "the receiver");
    const approvals = options.snapshotOwners?.(store, paired) ?? new SnapshotApprovals(store, "receive", {
      now, viewers: () => paired.list(), compatibility: peer => receiver.workspaceCompatibility(peer.relationship),
    });
    const checks = new Checks(store, now, () => paired.list().map(row => row.id),
      options.github ? new GitHub(now, options.github, () => undefined) : new GitHub(now));
    const receiver: Receiver = new Receiver(store, identity, now, undefined, options.tick, options.snapshotAuthority, approvals, checks, log);
    const refreshActivity = combinedView(receiver, sections, now);
    const changes = new CompanionChanges();
    const changeTick = options.tick ?? (() => performance.now());
    let changeTime = now(), priorChangeTick = changeTick();
    function changeNow() {
      const tick = changeTick();
      changeTime = Math.max(now(), changeTime + Math.max(0, tick - priorChangeTick));
      priorChangeTick = tick;
      return Math.floor(changeTime);
    }
    function sampleChanges(only?: string) {
      try {
        const state = store.read();
        const at = changeNow();
        const viewers = new Set(paired.list().map(viewer => viewer.id));
        changes.retainViewers(viewers);
        const selected = only === undefined ? viewers : new Set(viewers.has(only) ? [only] : []);
        for (const [viewer, lanes] of companionChangeSources(receiver, state, viewers, selected)) {
          changes.sample(viewer, lanes, at);
        }
      } catch {
        changes.clear();
      }
    }
    function refresh(discard = false) {
      events.refreshPlanDetails();
      refreshActivity(discard);
      events.refreshWorkspace();
      void alerts.refresh().catch(() => undefined);
      if (access.ready()) sampleChanges();
    }
    const access = new ExternalAccess(folder, config, {
      run, identity, paired, resume: () => refresh(),
      suspend: () => {
        receiver.suspend();
        changes.noteGap(changeNow());
        refresh();
      },
      disconnect: () => {
        receiver.disconnect();
        changes.clear();
        refresh(true);
      },
    }, home, options.network);
    const alerts = new Alerts(database, now, access.ready, () => paired.list().map(row => row.id),
      viewer => receiver.workspace(viewer, true, true).actions ?? [], options.push);
    stop.add("streams", () => alerts.close());
    const online = () => {
      if (!access.ready()) throw new Error("Verify private Serve access first.");
      return access.origin;
    };
    const data: DataCore = {
      home, isDemo: false, database, sections, now, plan: () => null, isRegistered: () => false,
      refresh: () => Promise.resolve(), close: () => Promise.resolve(),
    };
    const stopped = Promise.withResolvers<undefined>();
    let closing: Promise<void> | undefined;
    const shared = {
      folder: built, data, identity, run, control, stop, now, log,
      process: { home, built, launched: false, stop: () => { void stopOnce(); } },
    };
    const events = openEvents({ ...shared, build, available: access.ready, planDetailIndices: viewers => receiver.planDetailIndices(viewers), workspaceKeys: viewers => new Map(
      [...receiver.workspaces(viewers)].map(([viewer, view]) => {
        const visible = view.snapshots.map(snapshotViewKey).sort();
        const actions = view.actions?.map(row => [row.project, row.source, row.id, row.revision, row.state, row.confirmedUntil > view.now]);
        const actionRevision = createHash("sha256").update(JSON.stringify([actions, view.actionGaps, view.actionAliases])).digest("hex");
        return [viewer, { visible, questionRevision: view.questionRevision, questionCopies: view.questionCopies, actionRevision }];
      }),
    ) });
    const senderRoutes = machineSenderRoutes(receiver, online, () => refresh(), true);
    device = createServer({ ...shared, listener: "phone", phone: {
      receiver: true, get owner() { return access.owner; }, get origin() { return access.origin; },
      ready: access.ready, observe: access.observe, paired, routes: [...events.routes, ...senderRoutes,
        route({ method: "GET", path: ALERT_PATH, body: noBody, audience: "pc-and-phone", handle: ({ session }) => {
          if (!session.deviceId || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser first.");
          return alerts.settings(session.deviceId);
        } }),
        route({ method: "POST", path: ALERT_PATH, body: alertRequest, audience: "pc-and-phone", handle: ({ session, body }) => {
          if (!session.deviceId || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser first.");
          if (body.action === "resolve") return alerts.resolve(session.deviceId, body.ref);
          const result = alerts.change(session.deviceId, body);
          void alerts.refresh().catch(() => undefined);
          return result;
        } }),
        route({ method: "POST", path: COMPANION_CHANGES, body: changeRead, audience: "pc-and-phone", handle: ({ session, body, reply }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          reply.header("Cache-Control", "no-store");
          // Recheck the original audience and all three authorities even when the live stream is quiet.
          sampleChanges(session.deviceId);
          return changePage.nullable().parse(changes.read(session.deviceId, body.project, body.cursor));
        } }),
        route({ method: "GET", path: WORKSPACE_PATH, body: noBody, audience: "pc-and-phone", handle: ({ session, request, reply }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          reply.header("Vary", "Accept");
          const actions = request.headers.accept === QUESTION_ACTIONS;
          return actions || request.headers.accept === QUESTION_COVERAGE ? workspaceViewerView.parse(receiver.workspace(session.deviceId, true, actions))
            : workspaceView.parse(receiver.workspace(session.deviceId));
        } }),
        route({ method: "POST", path: CHECKS_PATH, body: checkSelection, audience: "pc-and-phone", handle: ({ session, body }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          return checkView.parse(checks.view(body.project, body.ref, session.deviceId));
        } }),
        route({ method: "GET", path: CHECKS_PATH, body: noBody, audience: "pc-and-phone", handle: ({ session }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          return checkSummaries.parse(checks.summaries(session.deviceId));
        } }),
        route({ method: "GET", path: PLAN_DETAIL_PATH, body: noBody, audience: "pc-and-phone", handle: ({ session, request, reply }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          reply.header("Vary", "Accept");
          return detailIndex.parse(receiver.planDetailIndex(session.deviceId, request.headers.accept === PLAN_DETAIL_STATUS));
        } }),
        route({ method: "POST", path: PLAN_DETAIL_PATH, body: detailSelection, audience: "pc-and-phone", handle: ({ session, body }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          return detailCopy.nullable().parse(receiver.planDetailCopy(session.deviceId, body.project, body.revision));
        } }),
        route({ method: "GET", path: HISTORY_PATH, body: noBody, audience: "pc-and-phone", handle: ({ session, request }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          return historyIndex.parse(receiver.history(request.headers.accept === HISTORY_DETAILS));
        } }),
        route({ method: "POST", path: HISTORY_PATH, body: historySelection, audience: "pc-and-phone", handle: ({ session, body }) => {
          if (session.deviceId === undefined || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Pair this browser to read the receiver.");
          return historyCopy.nullable().parse(receiver.historyCopy(body.scope, body.revision));
        } }),
        route({ method: "GET", path: "/api/session", body: noBody, audience: "pc-and-phone", handle: () => ({ build, version, ready }) }),
        route({ method: "POST", path: "/api/sign-out", body: emptyBody, audience: "pc-and-phone", handle: ({ session }) => {
          const viewer = session.deviceId;
          session.signOut();
          if (viewer) { checks.forget(viewer); changes.forget(viewer); }
          return {};
        } }),
      ],
    } });
    const deviceServer = device;
    stop.add("streams", async () => {
      access.disconnect();
      deviceServer.server.closeAllConnections();
      await deviceServer.close();
    });
    const adminSessions = receiverAdminSession(run, identity, options.tick ?? (() => performance.now()));
    stop.add("streams", adminSessions.close);
    const id = peerId(identity.publicKey);
    function change(body: z.infer<typeof receiverCommandBody> | ReceiverMachineAction | ReceiverViewerAction, source: "page" | "command" = "command"): z.infer<typeof receiverResult> {
      const expected = "revision" in body && typeof body.revision === "string" ? body.revision : undefined;
      if ("revision" in body && typeof body.revision === "number") {
        // A read can expire a code; compare after updating that state.
        const active = paired.state.kind === "active";
        if (body.revision !== paired.revision || (body.action === "viewer-code" && active)) {
          throw new Problem(409, "viewer-code-changed", "The viewer code changed. Review its current status.");
        }
      }
      try {
        switch (body.action) {
          case "viewer-code": online(); return { code: paired.issue() };
          case "viewer-cancel": paired.cancel(); break;
          case "viewer-revoke": approvals.reconcileViewers(body.id); paired.remove(body.id); checks.forget(body.id); changes.forget(body.id); break;
          case "viewer-list": return { viewers: paired.list() };
          case "invite":
            if (expected && receiver.invitation()) throw new Error("Cancel the active machine code before issuing another.");
            return { code: receiver.invite(online(), body.label, expected), identity: id };
          case "invite-cancel": receiver.cancelInvitation("invitation" in body ? body.invitation : undefined); break;
          case "revoke": store.revoke(body.id, expected, source); break;
          case "project-add": return { project: receiver.addProject(body.label, body.fingerprint, body.senders, expected) };
          case "project-expect": receiver.expectSenders(body.id, body.senders, expected); break;
          case "project-remove": receiver.removeProject(body.id, expected); break;
          case "approve": receiver.approve(body.grant, body.project, expected, body.fingerprint); break;
          case "summary-select": receiver.summaries.select(body.project, body.grant, body.previous, expected); break;
          case "summary-revoke": receiver.summaries.select(body.project, null, body.previous, expected); break;
        }
        return {};
      } finally { refresh(); }
    }
    function messageOf(error: unknown): string {
      return error instanceof Error && !(error instanceof z.ZodError) && !("code" in error)
        ? error.message : "The private receiver refused the change.";
    }
    function browserChange(body: ReceiverMachineAction | ReceiverViewerAction) {
      try { return change(body, "page"); }
      catch (error) {
        if (error instanceof Problem) throw error;
        if (error instanceof SharingConflict) throw new Problem(409, "receiver-settings-changed", "Receiver settings changed. Review the latest settings and try again.");
        if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
        throw new Problem(409, "receiver-change-refused", messageOf(error));
      }
    }
    function viewerCodeState() {
      const state = paired.state;
      return { revision: paired.revision, expiresAt: state.kind === "active" ? Date.parse(state.expires) : null };
    }
    admin = createServer({ ...shared, listener: "receiver-admin", adminSessions, routes: [
      ...adminSessions.routes,
      ...snapshotOwnerRoutes(receiverConsentPath, approvals, session => { adminSessions.requireConnected(session); }, refresh),
      route({ method: "GET", path: receiverMachinesPath, body: noBody, handle: ({ session }) => {
        adminSessions.requireConnected(session);
        try { return machineSettings(store, receiver, access, id, now()); }
        catch (error) {
          if (error instanceof SharingUnavailable) throw new Problem(503, "machine-sharing-unreadable", error.message);
          throw error;
        }
      } }),
      route({ method: "POST", path: receiverMachinesPath, body: receiverMachineAction, handle: ({ body, session }) => {
        adminSessions.requireConnected(session);
        const result = browserChange(body);
        const invitation = receiver.invitation();
        return result.code && invitation ? { code: result.code, invitation } : {};
      } }),
      route({ method: "GET", path: receiverViewersPath, body: noBody, handle: ({ session }) => {
        adminSessions.requireConnected(session);
        return { address: access.status.address, ...viewerCodeState(), viewers: paired.list() };
      } }),
      route({ method: "POST", path: receiverViewersPath, body: receiverViewerAction, handle: ({ body, session }) => {
        adminSessions.requireConnected(session);
        const result = browserChange(body);
        const { revision, expiresAt } = viewerCodeState();
        return result.code && expiresAt !== null ? { code: result.code, revision, expiresAt } : {};
      } }),
      routeWithoutSession({
        method: "GET", path: "/api/command/status", access: "command", body: noBody,
        handle: () => ({ build, version, ready, launched: false }),
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/stop", access: "command", body: emptyBody,
        handle: () => { void stopOnce(); return {}; },
      }),
      routeWithoutSession({
        method: "GET", path: "/api/command/receiver", access: "command", body: noBody,
        handle: () => {
          const verified = access.status;
          void access.recheck();
          const saved = store.read();
          const state = store.status(saved);
          const projects = (saved.receiverProjects ?? []).map(project => {
            const { coverage, source, lastRead, expiresAt } = receiver.summaries.view(saved, project);
            return { ...project, summary: { coverage, source, lastRead, expiresAt } };
          });
          return { access: verified, machines: { ...state, identity: peerId(identity.publicKey) }, projects };
        },
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/receiver-access", access: "command", body: accessRequest,
        handle: async ({ body }) => {
          try { return await access.act(body); }
          catch (error) { throw new Problem(409, "receiver-access", error instanceof Error ? error.message : "Receiver access refused."); }
        },
      }),
      routeWithoutSession({
        method: "POST", path: "/api/command/receiver", access: "command", body: receiverCommandBody,
        handle: ({ body }): z.infer<typeof receiverResult> => {
          try { return change(body); }
          catch (error) { return { error: messageOf(error) }; }
        },
      }),
    ] });
    const adminServer = admin;
    await adminServer.listen({ host: HOST, port: adminPort });
    await deviceServer.listen(inherited);
    const address = deviceServer.server.address();
    if (!address || typeof address === "string" || address.address !== HOST || (!options.socket && address.port !== devicePort)) {
      throw new Error("The device listener must use the configured IPv4 loopback socket.");
    }
    access.persist();
    store.change(state => { state.receiverProjects ??= []; });
    sections.set({ name: "server", data: { runId: run, version, build, ready, startedAt: new Date(now()).toISOString() } });
    refresh();
    checks.start(access.ready);
    stop.add("streams", () => checks.close());
    const health = setInterval(() => { void access.recheck(); }, ACCESS_REFRESH_MS).unref();
    const activity = setInterval(refresh, 5000).unref();
    stop.add("streams", () => { clearInterval(health); clearInterval(activity); });
    async function finish() {
      try {
        await stop.run(adminServer);
        writeRecord(folder, { port: adminPort, run: null });
        log("stopped");
      } finally {
        release?.();
        launcher?.();
        stopped.resolve(undefined);
      }
    }
    const stopOnce = () => closing ??= finish();
    writeRecord(folder, { port: adminPort, run: { id: run, pid: process.pid, control } });
    log("started");
    void access.recheck();
    return { admin: adminServer, device: deviceServer, stop: stopOnce, stopped: stopped.promise };
  } catch (error) {
    try {
      if (admin) await stop.run(admin);
      else {
        await device?.close();
        opened?.close();
      }
    } finally {
      release();
      launcher();
    }
    throw error;
  }
}
