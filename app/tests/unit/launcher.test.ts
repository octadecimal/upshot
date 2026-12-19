import assert from "node:assert/strict";
import { test } from "node:test";

import { EXIT_CODES, type Ending } from "../../server/ending/index.ts";
import type { StartupState } from "../../server/installed/index.ts";
import { keepRunning } from "../../server/launcher/index.ts";

const ONE = "4.1.0-111111111111";
const TWO = "4.2.0-222222222222";
const THREE = "4.3.0-333333333333";
const crash: Ending = { code: 1, reason: "TypeError" };
const stopped: Ending = { code: EXIT_CODES.stopped, reason: "stopped" };
const handedOver: Ending = { code: EXIT_CODES.handedOver, reason: "stopped" };

interface Turn {
  ending: Ending;
  /** How long the server ran. */
  after?: number;
  /** What a command changes while it runs. */
  change?: Partial<StartupState>;
}

/** Runs the launcher over servers that end as a list says. The clock moves only when it pauses or a server runs. */
async function launch(turns: Turn[], changes: Partial<StartupState> = {}, damaged: string[] = []) {
  let state: StartupState = {
    current: TWO, previous: ONE, wanted: true, node: "node", python: "python", failed: [], lastCrash: null, ended: null, ...changes,
  };
  let clock = 1_000_000;
  const starts: string[] = [];
  const pauses: number[] = [];
  await keepRunning({
    read: () => state,
    change: (change) => Promise.resolve(state = change(state)),
    isIntact: (copy) => !damaged.includes(copy),
    run: (copy) => {
      starts.push(copy);
      const turn = turns.shift();
      if (turn === undefined) throw new Error("The launcher started a server too many.");
      clock += turn.after ?? 0;
      state = { ...state, ...turn.change };
      return Promise.resolve(turn.ending);
    },
    pause: (length) => { pauses.push(length); clock += length; return Promise.resolve(); },
    now: () => clock,
    log: () => undefined,
  });
  return { state, starts, pauses, unused: turns.length };
}
const times = (count: number, turn: Turn): Turn[] => Array.from({ length: count }, () => ({ ...turn }));

test("a server that was asked to stop ends the launcher too", async () => {
  const { starts, pauses, state } = await launch([{ ending: stopped }]);
  assert.deepEqual([starts, pauses, state.lastCrash, state.ended], [[TWO], [], null, null]);
});

test("a server that hands over makes room for the copy that the pointer names then, without a pause", async () => {
  const { starts, pauses } = await launch([{ ending: handedOver, change: { current: THREE, previous: TWO } }, { ending: stopped }]);
  assert.deepEqual([starts, pauses], [[TWO, THREE], []]);
});

test("a crash starts the server again after a pause that grows, and the reason is kept", async () => {
  const { starts, pauses, state } = await launch([...times(3, { ending: crash }), { ending: stopped }]);
  assert.deepEqual([starts, pauses], [[TWO, TWO, TWO, TWO], [1000, 2000, 4000]]);
  assert.deepEqual(state.lastCrash && [state.lastCrash.build, state.lastCrash.reason], ["222222222222", "TypeError"]);
  assert.deepEqual(state.failed, []);
});

test("five crashes in ten minutes give the build up, and the previous copy runs", async () => {
  const { starts, state } = await launch([...times(5, { ending: crash }), { ending: stopped }]);
  assert.deepEqual(starts, [...Array<string>(5).fill(TWO), ONE]);
  assert.deepEqual(state.failed.map(({ build, reason }) => [build, reason]), [["222222222222", "TypeError"]]);
  assert.deepEqual([state.current, state.previous, state.ended], [ONE, null, null]);
});

test("crashes that are further apart than ten minutes never give a build up", async () => {
  const { pauses, state } = await launch([...times(12, { ending: crash, after: 3 * 60 * 1000 }), { ending: stopped }]);
  assert.deepEqual(state.failed, []);
  assert.equal(Math.max(...pauses), 8000);
});

test("when the previous copy keeps crashing too, the launcher ends and says why", async () => {
  const { starts, state, unused } = await launch(times(12, { ending: crash }));
  assert.equal(starts.length, 10);
  assert.equal(unused, 2);
  assert.deepEqual(state.failed.map(({ build }) => build), ["222222222222", "111111111111"]);
  assert.equal(state.ended?.reason, "crashed");
});

test("a build that failed is not started at the next login", async () => {
  const failed = [{ at: 1, build: "222222222222", reason: "exit-1" }];
  const back = await launch([{ ending: stopped }], { failed });
  assert.deepEqual([back.starts, back.state.current], [[ONE], ONE]);
  const none = await launch([], { failed, previous: null });
  assert.deepEqual([none.starts, none.state.ended?.reason], [[], "crashed"]);
});

test("a damaged copy is not started and not blamed", async () => {
  const back = await launch([{ ending: stopped }], {}, [TWO]);
  assert.deepEqual([back.starts, back.state.failed], [[ONE], []]);
  const none = await launch([], {}, [TWO, ONE]);
  assert.deepEqual([none.starts, none.state.ended?.reason, none.state.failed], [[], "damaged", []]);
});

test("a build that a command installs during a crash loop starts with a clean record", async () => {
  const { starts, state } = await launch([
    ...times(3, { ending: crash }), { ending: crash, change: { current: THREE, previous: TWO } }, ...times(4, { ending: crash }), { ending: stopped },
  ]);
  assert.deepEqual(starts, [...Array<string>(4).fill(TWO), ...Array<string>(5).fill(THREE)]);
  assert.deepEqual(state.failed, []);
});

for (const [name, reason] of [["newer", "data-newer"], ["unreadable", "data-unreadable"], ["unsafe", "data-unsafe"]] as const) {
  test(`a database that is ${name} ends the launcher, and no build is blamed for it`, async () => {
    const { starts, state } = await launch(times(5, { ending: { code: EXIT_CODES[name], reason: name } }));
    assert.equal(starts.length, 5);
    assert.deepEqual([state.current, state.failed, state.ended?.reason], [TWO, [], reason]);
  });
}

test("another server that holds the lock is waited for, is no crash, and does not keep the launcher for ever", async () => {
  const taken: Ending = { code: EXIT_CODES.alreadyRunning, reason: "already-running" };
  const waited = await launch([...times(20, { ending: taken }), { ending: stopped }]);
  assert.deepEqual([waited.starts.length, waited.state.lastCrash], [21, null]);
  const ended = await launch(times(60, { ending: taken }));
  assert.deepEqual([ended.state.ended?.reason, ended.state.failed], ["other-server", []]);
});

test("a stop between two starts ends the launcher", async () => {
  const { starts, state } = await launch([{ ending: crash, change: { wanted: false } }]);
  assert.deepEqual([starts, state.ended], [[TWO], null]);
});

test("a launcher whose copies were removed ends and writes nothing back", async () => {
  const { starts, state } = await launch([{ ending: crash, change: { current: null, previous: null } }]);
  assert.deepEqual([starts, state.lastCrash], [[TWO], null]);
});

test("a data error of a build that a command replaced meanwhile does not end the launcher", async () => {
  const unreadable: Ending = { code: EXIT_CODES.unreadable, reason: "unreadable" };
  const { starts, state } = await launch([
    ...times(4, { ending: unreadable }), { ending: unreadable, change: { current: THREE, previous: TWO } }, { ending: stopped },
  ]);
  assert.deepEqual([starts.at(-1), state.ended], [THREE, null]);
});

test("a stop during the last try is not recorded as giving up", async () => {
  const unreadable: Ending = { code: EXIT_CODES.unreadable, reason: "unreadable" };
  const { state } = await launch([...times(4, { ending: unreadable }), { ending: unreadable, change: { wanted: false } }]);
  assert.equal(state.ended, null);
});
