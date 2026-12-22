import { mkdirSync } from "node:fs";
import { join } from "node:path";

import type { FastifyInstance } from "fastify";

import type { DemoScenario, ReceiverDemo } from "../../demo/index.ts";
import { readBuildInfo } from "../../server/build-info/index.ts";
import { type DataCore, openDemoCore } from "../../server/data/index.ts";
import { Identity } from "../../server/identity/index.ts";
import { createServer } from "../../server/listener/index.ts";
import { type Log, noLog } from "../../server/log/index.ts";
import { HOST } from "../../server/port/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { Network } from "../../server/devices/index.ts";
import type { Section } from "../../shared/sections.ts";
import { TICKET_NAME } from "../../shared/sign-in.ts";

export interface DemoServer {
  readonly address: string;
  readonly data: DataCore;
  readonly server: FastifyInstance;
  readonly sessions: PcSessions;
  /** A link that signs one browser in. */
  link(): string;
  stop(): Promise<void>;
}

export interface DemoServerOptions {
  /** A temporary folder for the demo's database. */
  home: string;
  /** The folder of a build. */
  folder: string;
  scenario?: DemoScenario;
  receiverDemo?: ReceiverDemo;
  /** `false` lets the clock run in the page, as it does over real data. */
  isDemo?: boolean;
  network?: Network;
  /** Keep these to start the same server again, as a paired phone finds it. */
  port?: number;
  identity?: Identity;
  sessions?: PcSessions;
  log?: Log;
}

/** A server over invented data in this process, so that a test can change a section and end a session. */
export async function startDemoServer(options: DemoServerOptions): Promise<DemoServer> {
  const { home, folder, scenario = "busy", isDemo = true, port = 0, identity = new Identity(), sessions = new PcSessions(), log = noLog } = options;
  mkdirSync(home, { recursive: true });
  const { build, version } = readBuildInfo(folder);
  const data = { ...openDemoCore({ home, build, version, scenario,
    ...(options.receiverDemo === undefined ? {} : { receiverDemo: options.receiverDemo }) }), isDemo };
  const stop = new CleanStop();
  stop.add("database", data.close);
  const server = createServer({ folder, data, identity, sessions, stop, log, ...(options.network ? { network: options.network } : {}), run: runOf(data), now: data.now });
  const address = await server.listen({ host: HOST, port });
  let stopping: Promise<void> | undefined;
  return {
    address, data, server, sessions,
    link: () => `${address}/#${TICKET_NAME}=${sessions.createTicket()}`,
    stop: () => stopping ??= stop.run(server),
  };
}

function runOf({ sections }: DataCore): string {
  const section = sections.get("server");
  if (section?.name !== "server") throw new Error("The demo has no server section.");
  return section.data.runId;
}

/** The invented data of one scenario, as the PC gets it. */
export async function readDemo(home: string, scenario: DemoScenario = "busy"): Promise<Section[]> {
  const folder = join(home, scenario);
  mkdirSync(folder, { recursive: true });
  const core = openDemoCore({ home: folder, scenario, build: "000000000000", version: "4.0.0" });
  await core.close();
  return core.sections.list("pc");
}
