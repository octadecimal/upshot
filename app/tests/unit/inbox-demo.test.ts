import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { openDemoCore } from "../../server/data/index.ts";
import { Inbox, openInbox } from "../../server/inbox/index.ts";
import { noLog } from "../../server/log/index.ts";
import { CleanStop } from "../../server/stop/index.ts";
import type { InboxSection } from "../../shared/inbox.ts";
import { temporaryFolder } from "./git-fixture.ts";
import { openStore } from "./store-fixture.ts";

const home = join(temporaryFolder(), "home");
openStore(home);

const byId = ({ questions, replies, readPlans }: InboxSection) => ({
  questions: questions.toSorted((a, b) => a.id < b.id ? -1 : 1), replies: replies.toSorted((a, b) => a.id < b.id ? -1 : 1), readPlans,
});

test("a server over the demo shows the demo's inbox, and a person can act on it", async () => {
  const core = openDemoCore({ home, build: "0123456789ab", version: "4.0.0" });
  const shown = () => {
    const section = core.sections.get("inbox");
    assert.ok(section?.name === "inbox");
    return section.data;
  };
  const invented = shown();
  const server = core.sections.get("server");
  assert.ok(server?.name === "server");
  const now = Date.parse(server.data.startedAt);
  openInbox({ data: core, log: noLog, stop: new CleanStop(), now: () => now, process: { home, built: "", launched: false, stop: () => undefined } });
  assert.deepEqual(byId(shown()), byId(invented));
  const open = invented.questions.find(({ state, answerIn }) => state === "open" && answerIn === "dashboard");
  assert.ok(open !== undefined);
  new Inbox(core.database, () => now).dismiss(open.id);
  assert.equal(shown().questions.find(({ id }) => id === open.id)?.state, "dismissed");
  await core.close();
});
