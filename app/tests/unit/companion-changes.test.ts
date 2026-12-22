import assert from "node:assert/strict";
import { test } from "node:test";

import { CHANGE_AGE, type ChangeFact, type ChangeLane, changePage } from "../../shared/companion-changes.ts";
import { CompanionChanges } from "../../server/receiver/changes.ts";

const now = 1_800_000_000_000;
const project = "atlas";
const action = "ee3bd45c-09c6-4e74-8972-2c3f65ab09c7";
const ref = "offline-maps/Aa";
const lane = (scope: string, facts: ChangeFact[], complete = true): ChangeLane => ({ scope, project, complete, facts });
function read(log: CompanionChanges, viewer: string, cursor: string | null = null) {
  return changePage.parse(log.read(viewer, project, cursor));
}

test("positions are per viewer and project and reads leave events untouched", () => {
  const log = new CompanionChanges();
  log.sample("phone", [lane("questions", [])], now);
  log.sample("tablet", [lane("questions", [])], now);
  const phone = read(log, "phone");
  const tablet = read(log, "tablet");
  assert.notEqual(phone.cursor, tablet.cursor);
  const fact = { kind: "action", action, state: "request", ref, revision: 1, at: now + 1, askedAt: now + 1 } as const;
  for (const viewer of ["phone", "tablet"]) {
    log.sample(viewer, [lane("questions", [fact])], now + 1);
    log.sample(viewer, [lane("questions", [fact])], now + 2);
    for (const [index, state] of (["answered", "picked-up", "resumed"] as const).entries()) {
      log.sample(viewer, [lane("questions", [{ ...fact, state, at: now + 3 + index }])], now + 3 + index);
    }
  }
  const first = read(log, "phone", phone.cursor);
  assert.deepEqual(first.rows.map(row => row.kind), ["request", "answered", "picked-up", "resumed"]);
  assert.deepEqual(read(log, "phone", phone.cursor), first);
  assert.equal(read(log, "phone", first.cursor).rows.length, 0);
  assert.equal(read(log, "tablet", tablet.cursor).rows.length, 4);
  assert.equal(read(log, "tablet", first.cursor).gap, true);
  assert.equal(read(log, "phone").rows.length, 0);
  assert.equal(log.read("phone", "mosaic", phone.cursor), null);
});

test("live expiry retains observations, revocation purges its audience, and retention expires at 24 hours", () => {
  const log = new CompanionChanges();
  const before = { kind: "slice", ref, state: "in progress", at: now } as const;
  log.sample("phone", [lane("summary", [before]), lane("questions", [])], now);
  const cursor = read(log, "phone").cursor;
  const nextAt = now + 1;
  log.sample("phone", [lane("summary", [{ ...before, state: "merged", at: nextAt }]), lane("questions", [{
    kind: "action", action, state: "request", revision: 1, ref, at: nextAt, askedAt: nextAt,
  }])], nextAt);
  log.sample("phone", [lane("summary", [], false), lane("questions", [], false)], now + 61_000);
  const expired = read(log, "phone", cursor);
  assert.deepEqual(expired.rows.map(row => row.kind), ["slice", "request"]);
  assert.equal(expired.partial, true);
  assert.equal(expired.gap, false);
  log.sample("phone", [lane("summary", [], false)], now + 120_000);
  assert.deepEqual(read(log, "phone", cursor).rows.map(row => row.kind), ["slice"]);
  log.sample("new phone", [lane("summary", [], false)], now + 120_000);
  assert.equal(read(log, "new phone", cursor).rows.length, 0);
  log.sample("phone", [lane("summary", [], false)], nextAt + CHANGE_AGE);
  assert.equal(read(log, "phone", cursor).rows.length, 0);
  assert.equal(read(log, "phone", cursor).gap, true);
  log.retainViewers(new Set(["new phone"]));
  assert.equal(log.read("phone", project, cursor), null);
});

test("an already seen change becomes the new floor after a quiet day", () => {
  const log = new CompanionChanges();
  const fact = { kind: "slice", ref, state: "in progress", at: now } as const;
  log.sample("phone", [lane("summary", [fact])], now);
  const initial = read(log, "phone");
  log.sample("phone", [lane("summary", [{ ...fact, state: "merged", at: now + 1 }])], now + 1);
  const seen = read(log, "phone", initial.cursor);
  assert.equal(seen.rows.length, 1);
  log.sample("phone", [lane("summary", [], false)], now + CHANGE_AGE + 1);
  assert.equal(read(log, "phone", seen.cursor).gap, false);
  assert.equal(read(log, "phone", initial.cursor).gap, true);
});

test("a new interruption reports a gap without replaying already seen changes", () => {
  const log = new CompanionChanges();
  const initial = { kind: "slice", ref, state: "in progress", at: now } as const;
  log.sample("phone", [lane("summary", [initial])], now);
  const before = read(log, "phone").cursor;
  log.sample("phone", [lane("summary", [{ ...initial, state: "merged", at: now + 1 }])], now + 1);
  log.noteGap(now + 2);
  const first = read(log, "phone", before);
  assert.equal(first.rows.length, 1);
  assert.equal(first.gap, true);
  log.noteGap(now + 3);
  const second = read(log, "phone", first.cursor);
  assert.deepEqual(second.rows, []);
  assert.equal(second.gap, true);
  assert.notEqual(second.cursor, first.cursor);
  assert.equal(read(log, "phone", second.cursor).gap, false);
});

test("changed check observations include reruns, bound history and report reset", () => {
  const log = new CompanionChanges();
  const fact = { kind: "checks", ref, state: "failed", observation: "initial", at: now } as const;
  log.sample("phone", [lane("checks", [fact])], now);
  const cursor = read(log, "phone").cursor;
  for (let index = 1; index <= 110; index++) {
    log.sample("phone", [lane("checks", [{ ...fact, observation: String(index), at: now + index }])], now + index);
  }
  const first = read(log, "phone", cursor);
  assert.ok(first.gap && first.more);
  const second = read(log, "phone", first.cursor);
  assert.equal(second.gap, false);
  assert.ok(second.rows.every(row => row.kind === "checks" && row.state === "failed"));
  log.clear();
  log.sample("phone", [lane("checks", [fact])], now + 111);
  assert.ok(read(log, "phone", second.cursor).gap);
});
