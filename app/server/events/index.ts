import type { FastifyReply } from "fastify";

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
  workspaceKeys?: (viewer: string) => string[];
}

type Response = FastifyReply["raw"];

interface Open {
  stream: EventStream;
  session: Session;
  close: () => Promise<void>;
  workspace: string;
}

/**
 * `GET /api/events`: the current state, then each change to it. There is no replay. A page that lost its stream
 * opens another and gets the current state again.
 */
export function openEvents({ data, log, stop, run, build, workspaceKeys }: Context) {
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
  function workspaceOf(session: Session) {
    try { return session.deviceId === undefined || !session.isOpen() ? [] : workspaceKeys?.(session.deviceId) ?? []; }
    catch { return []; }
  }

  const start = (response: Response, session: Session) => {
    const first = data.sections.list(session.audience).map((section) => () => textOf(section));
    const hello = toText({ event: "hello", runId: run, build, now: new Date(data.now()).toISOString(), isDemo: data.isDemo });
    const stream = new EventStream(response, [() => hello, ...first, () => READY]);
    const leave = data.sections.subscribe((section) => { if (maySee(session.audience, section.name)) send(open, textOf(section)); });
    const closers = [leave];
    const open: Open = {
      stream, session, workspace: JSON.stringify(workspaceOf(session)),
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
      const byViewer = new Map<string, string[]>();
      for (const open of streams) {
        if (open.session.deviceId === undefined || !open.session.isOpen()) continue;
        const visible = byViewer.get(open.session.deviceId) ?? workspaceOf(open.session);
        byViewer.set(open.session.deviceId, visible);
        const signature = JSON.stringify(visible);
        if (open.workspace === signature) continue;
        open.workspace = signature;
        send(open, toText({ event: "workspace", visible }));
      }
    },
    routes: [
      route({
        method: "GET", path: "/api/events", audience: "pc-and-phone", body: noBody,
        handle: ({ reply, session }) => {
          if (streams.size >= MOST_STREAMS) throw new Problem(429, "too-many-streams", "The dashboard is open in too many places. Close one of them, then try again.");
          // The checks put their headers on the reply, which Fastify does not send for a stream that this module writes itself.
          reply.hijack();
          reply.raw.writeHead(200, { ...headersOf(reply.getHeaders()), "content-type": "text/event-stream; charset=utf-8" });
          start(reply.raw, session);
        },
      }),
    ],
  } satisfies Area & { disconnect: () => void; refreshWorkspace: () => void };
}

function toText(event: StreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

const READY = toText({ event: "ready" });
const HEARTBEAT = toText({ event: "heartbeat" });

function headersOf(headers: Readonly<Record<string, string | number | string[] | undefined>>): Record<string, string | number | string[]> {
  return Object.fromEntries(Object.entries(headers).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
}
