import type { FastifyReply } from "fastify";

import { type DetailIndex, PLAN_DETAIL_EVENTS } from "../../shared/plan-detail.ts";
import { maySee, type Section, type StreamEvent } from "../../shared/sections.ts";
import { type Area, type AreaContext, noBody, Problem, route } from "../http/index.ts";
import type { Session } from "../sessions/index.ts";
import { EventStream } from "./stream.ts";

const HEARTBEAT_MS = 15_000;
const MOST_STREAMS = 20;

interface Context extends AreaContext {
  /** Names this run of the server. */
  run: string;
  /** The build that answers, so that a page can tell when it is from another one. */
  build: string;
  available?: () => boolean;
  workspaceKeys?: (viewers: readonly string[]) => ReadonlyMap<string, WorkspaceVisibility>;
  planDetailIndices?: (viewers: readonly string[]) => ReadonlyMap<string, DetailIndex>;
}

type Response = FastifyReply["raw"];

interface WorkspaceVisibility {
  visible: readonly string[];
  questionRevision: string;
  actionRevision?: string;
  questionCopies: readonly (readonly [key: string, generations: string])[];
}

export function workspaceNotice(previous: WorkspaceVisibility | undefined, next: WorkspaceVisibility | undefined):
Extract<StreamEvent, { event: "workspace" }> | undefined {
  if (next && JSON.stringify(previous) === JSON.stringify(next)) return undefined;
  const before = new Map(previous?.questionCopies);
  const after = new Map(next?.questionCopies);
  // The browser can reuse only copies whose server-side approval binding still matches.
  const visible = (next?.visible ?? []).filter(key => !after.has(key) || after.get(key) === before.get(key));
  return { event: "workspace", visible, questionCoverageUnchanged:
    next !== undefined && previous?.questionRevision === next.questionRevision && visible.length === next.visible.length };
}

interface Open {
  stream: EventStream;
  session: Session;
  close: () => Promise<void>;
  workspace: WorkspaceVisibility | undefined;
  planDetail: string | undefined;
}

/**
 * `GET /api/events`: the current state, then each change to it. There is no replay. A page that lost its stream
 * opens another and gets the current state again.
 */
export function openEvents({ data, log, stop, run, build, available, workspaceKeys, planDetailIndices }: Context) {
  const streams = new Set<Open>();
  let heartbeat: NodeJS.Timeout | null = null;
  // Every stream gets the same words, so each section is written as text once.
  const texts = new WeakMap<Section, string>();
  const textOf = (section: Section) => {
    const text = texts.get(section) ?? toText({ event: "section", section });
    texts.set(section, text);
    return text;
  };
  const send = (open: Open, text: string) => {
    if (available?.() === false) {
      void open.close();
      return;
    }
    if (open.stream.send(text)) return;
    log("stream-behind");
    void open.close();
  };
  const beat = () => {
    for (const open of streams) {
      // Nothing happens at the moment that a session runs out, so this is where it is noticed.
      if (open.session.isOpen()) send(open, HEARTBEAT);
      else void open.close();
    }
  };
  function workspaceFor(viewers: readonly string[]) {
    try { return workspaceKeys?.(viewers); }
    catch { return undefined; }
  }

  function activeViewers() {
    return [...streams].flatMap(open => {
      const viewer = open.session.deviceId;
      return viewer !== undefined && open.session.isOpen() ? [{ open, viewer }] : [];
    });
  }

  const start = (response: Response, session: Session, readsDetails: boolean) => {
    const first = data.sections.list(session.audience).map((section) => () => textOf(section));
    const hello = toText({ event: "hello", runId: run, build, now: new Date(data.now()).toISOString(), isDemo: data.isDemo });
    const stream = new EventStream(response, [() => hello, ...first, () => READY]);
    const leave = data.sections.subscribe((section) => { if (maySee(session.audience, section.name)) send(open, textOf(section)); });
    const closers = [leave];
    const open: Open = {
      stream, session, workspace: session.deviceId === undefined ? undefined : workspaceFor([session.deviceId])?.get(session.deviceId),
      planDetail: readsDetails ? "" : undefined,
      close: () => {
        streams.delete(open);
        for (const close of closers.splice(0)) close();
        if (streams.size === 0 && heartbeat !== null) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        return stream.close();
      },
    };
    streams.add(open);
    heartbeat ??= setInterval(beat, HEARTBEAT_MS).unref();
    response.once("close", () => { void open.close(); });
    closers.push(session.onEnd(() => { void open.close(); }), stop.add("streams", open.close));
  };

  return {
    disconnect: () => { for (const open of streams) void open.close(); },
    refreshWorkspace: () => {
      if (!workspaceKeys) return;
      const viewers = activeViewers();
      const byViewer = workspaceFor([...new Set(viewers.map(({ viewer }) => viewer))]);
      for (const { open, viewer } of viewers) {
        const workspace = byViewer?.get(viewer);
        const notice = workspaceNotice(open.workspace, workspace);
        open.workspace = workspace;
        if (notice) send(open, toText(notice));
      }
    },
    refreshPlanDetails: () => {
      if (!planDetailIndices) return;
      const viewers = activeViewers().filter(({ open }) => open.planDetail !== undefined);
      if (!viewers.length) return;
      let indices: ReadonlyMap<string, DetailIndex>;
      try { indices = planDetailIndices([...new Set(viewers.map(({ viewer }) => viewer))]); }
      catch {
        // A failed scope read cannot confirm access.
        for (const { open } of viewers) void open.close();
        return;
      }
      for (const { open, viewer } of viewers) {
        const index = indices.get(viewer);
        if (!index) continue;
        const revision = JSON.stringify(index.projects);
        if (revision === open.planDetail) continue;
        open.planDetail = revision;
        send(open, toText({ event: "plan-detail", index }));
      }
    },
    routes: [
      route({
        method: "GET", path: "/api/events", audience: "pc-and-phone", body: noBody,
        handle: ({ reply, request, session }) => {
          if (available?.() === false) throw new Problem(503, "receiver-access", "Private access verification is pending.");
          if (!session.isOpen()) throw new Problem(401, "sign-in-needed", "Sign in to read the dashboard.");
          if (streams.size >= MOST_STREAMS) throw new Problem(429, "too-many-streams", "The dashboard is open in too many places. Close one of them, then try again.");
          // The checks put their headers on the reply, which Fastify does not send for a stream that this module writes itself.
          reply.hijack();
          reply.raw.writeHead(200, { ...headersOf(reply.getHeaders()), "content-type": "text/event-stream; charset=utf-8" });
          start(reply.raw, session, request.headers.accept === PLAN_DETAIL_EVENTS);
        },
      }),
    ],
  } satisfies Area & { disconnect: () => void; refreshWorkspace: () => void; refreshPlanDetails: () => void };
}

function toText(event: StreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

const READY = toText({ event: "ready" });
const HEARTBEAT = toText({ event: "heartbeat" });

function headersOf(headers: Readonly<Record<string, string | number | string[] | undefined>>): Record<string, string | number | string[]> {
  return Object.fromEntries(Object.entries(headers).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
}
