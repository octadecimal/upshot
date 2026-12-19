import { join } from "node:path";
import { test } from "node:test";

import { openDataCore } from "../../server/data/index.ts";
import { createServer } from "../../server/listener/index.ts";
import { HOST } from "../../server/port/index.ts";
import { PcSessions } from "../../server/sessions/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { StreamEvent } from "../../shared/sections.ts";
import { build, newHome, stopAtEnd } from "./fixtures.ts";
import { plan, write } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";
import { openStream } from "./stream-fixture.ts";

test("a change in a file and one by a command reach an open page a tenth of a second after the event", async (context) => {
  const home = newHome();
  const { register, publish } = openStore(home);
  const { id, root } = register("Atlas");
  // Only the test moves this clock. The worker and the connections are real, and take the time that they take.
  context.mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: Date.UTC(2026, 11, 19, 14, 32) });
  let changed: () => void = () => undefined;
  const data = openDataCore({
    home, build: "0123456789ab", version: "4.0.0", workerFile: join(import.meta.dirname, "fake-worker.ts"),
    watchFolders(notify) {
      changed = notify;
      return { follow: () => undefined, close: () => undefined };
    },
  });
  const [sessions, stop] = [new PcSessions(), new CleanStop()];
  stop.add("database", data.close);
  const server = createServer({ data, sessions, stop, folder: build, process: { home, built: build, launched: false, stop: () => undefined } });
  stopAtEnd({ stop: () => stop.run(server) });
  const address = await server.listen({ host: HOST, port: 0 });
  await data.refresh();
  const stream = await openStream(address, sessions.trade(sessions.createTicket()) ?? "");
  await stream.until(({ event }) => event === "ready");

  const project = (event: StreamEvent) => event.event === "section" && "state" in event.section.data && event.section.data.state === "available" ? event.section.data : null;
  publish(id, "started");
  changed();
  context.mock.timers.tick(100);
  await stream.until((event) => project(event)?.tasks.length === 1);

  write(root, { "docs/plans/sync.md": plan("Offline sync, again", "active") });
  changed();
  context.mock.timers.tick(100);
  await stream.until((event) => project(event)?.planVersions.some(({ title }) => title === "Offline sync, again") === true);
  stream.leave();
});
