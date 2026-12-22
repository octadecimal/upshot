import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dns from "node:dns";
import { mkdtempSync } from "node:fs";
import https, { type RequestOptions } from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { test } from "node:test";

import { openDatabase } from "../../server/database/index.ts";
import { Alerts, isQuiet } from "../../server/receiver/alerts.ts";
import { generateKeys, message, type PreparePush, preparePush, publicAddress } from "../../server/receiver/push.ts";
import { subscription } from "../../shared/alerts.ts";
import type { ActionCopy } from "../../shared/receiver-workspace.ts";
import { temporaryFolder } from "./git-fixture.ts";

const home = temporaryFolder();
const zone = "America/Los_Angeles";
const quiet = { start: "22:00", end: "07:00", zone };
const sub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/synthetic", expirationTime: null,
  keys: { p256dh: "B" + "A".repeat(86), auth: "A".repeat(22) },
};

test("accepts only supported push resources and public destinations", () => {
  assert.equal(publicAddress("8.8.8.8"), true);
  assert.ok(subscription.safeParse(sub).success);
  for (const endpoint of ["http://fcm.googleapis.com/fcm/send/token", "https://localhost/send/token",
    "https://fcm.googleapis.com.example.test/fcm/send/token", sub.endpoint + "?x", "https://example.test/"]) {
    assert.equal(subscription.safeParse({ ...sub, endpoint }).success, false);
  }
  for (const address of ["127.0.0.1", "10.1.2.3", "100.90.80.70", "169.254.1.2", "::1", "::ffff:127.0.0.1"]) {
    assert.equal(publicAddress(address), false);
  }
});

test("the library builds a short-lived encrypted request without sending it", async () => {
  const ref = randomUUID();
  const keys = generateKeys();
  const client = { ...sub, keys: { ...sub.keys, p256dh: generateKeys().publicKey } };
  const payload = await message(client, keys, ref);
  assert.equal(payload.headers.ttl, "45");
  assert.equal(payload.headers["content-encoding"], "aes128gcm");
  assert.ok(!Buffer.from(payload.body).includes(ref));
  for (const secret of [keys.privateKey, client.keys.auth, ref, client.endpoint]) {
    assert.ok(!JSON.stringify(payload.headers).includes(secret));
  }
});

test("the HTTPS transport refuses private DNS results, never follows redirects and propagates abort", async t => {
  let address = "127.0.0.1";
  const destinations: string[] = [];
  const lookup = t.mock.method(dns, "lookup", (host: string, family: number, done: (error: null, address: string) => void) => {
    assert.equal(host, "fcm.googleapis.com");
    assert.equal(family, 4);
    done(null, address);
  });
  const request = t.mock.method(https, "request", (url: URL, options: RequestOptions, respond: (response: object) => void) => {
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.agent, false);
    const signal = options.signal;
    assert.ok(signal);
    let fail: (reason: Error) => void = assert.fail;
    return {
      on(event: string, listener: (reason: Error) => void) { assert.equal(event, "error"); fail = listener; },
      end() {
        assert.ok(options.lookup);
        options.lookup(url.hostname, {}, (error, result) => {
          if (error) { fail(error); return; }
          assert.equal(result, address);
          destinations.push(url.href);
          if (signal.aborted) { fail(new Error("aborted")); return; }
          respond({ statusCode: 302, headers: { location: "https://example.test/" }, destroy: () => undefined });
        });
      },
    };
  });
  syncBuiltinESMExports();
  t.after(() => { request.mock.restore(); lookup.mock.restore(); syncBuiltinESMExports(); });
  const controller = new AbortController();
  const client = { ...sub, keys: { ...sub.keys, p256dh: generateKeys().publicKey } };
  const send = await preparePush(client, generateKeys(), randomUUID(), controller.signal);
  await assert.rejects(send(), /Push service unavailable/);
  assert.equal(destinations.length, 0);
  address = "8.8.8.8";
  assert.equal(await send(), 302);
  assert.deepEqual(destinations, [sub.endpoint]);
  controller.abort();
  await assert.rejects(send(), /aborted/);
});

test("a definite rate refusal retries once with the same reference, after a fresh confirmation", async t => {
  const refs: string[] = [];
  const f = fixture((_sub, _keys, ref) => Promise.resolve(() => { refs.push(ref); return Promise.resolve(429); }));
  t.after(() => { f.close(); });
  const saved = f.alerts.change(f.a, { action: "enable", subscription: sub });
  assert.deepEqual(Object.keys(saved).sort(), ["publicKey", "quiet", "status"]);
  f.publish();
  await f.alerts.refresh();
  f.row.confirmedUntil = 0;
  await f.alerts.refresh();
  f.row.confirmedUntil = f.row.askedAt + 60000;
  await f.alerts.refresh();
  f.restart();
  await f.alerts.refresh();
  assert.equal(refs.length, 1);
  f.morning();
  await f.alerts.refresh();
  assert.equal(refs.length, 2);
  assert.equal(refs[0], refs[1]);
  f.morning();
  await f.alerts.refresh();
  assert.equal(refs.length, 2);
});

test("a missing report after restart cannot reset a rate refusal or bypass its deadline", async t => {
  const refs: string[] = [];
  const f = fixture((_sub, _keys, ref) => Promise.resolve(() => { refs.push(ref); return Promise.resolve(429); }));
  t.after(() => { f.close(); });
  f.alerts.change(f.a, { action: "enable", subscription: sub });
  f.publish();
  await f.alerts.refresh();
  for (const delay of [59_999, 1, 60_000]) {
    f.restart();
    f.revoke();
    await f.alerts.refresh();
    f.advance(delay);
    f.publish();
    await f.alerts.refresh();
    assert.equal(refs.length, delay === 59_999 ? 1 : 2);
  }
  assert.equal(refs[0], refs[1]);
});

test("a rate refusal cannot retry after closure, access loss or expiry", async t => {
  for (const state of ["answered", "withdrawn", "revoked", "expired"] as const) {
    let attempts = 0;
    const f = fixture(() => Promise.resolve(() => { attempts++; return Promise.resolve(429); }));
    t.after(() => { f.close(); });
    f.alerts.change(f.a, { action: "enable", subscription: sub });
    f.publish();
    await f.alerts.refresh();
    if (state === "revoked") f.revoke();
    else if (state !== "expired") f.row.state = state;
    f.advance(state === "expired" ? 30 * 86400000 : 60_000);
    await f.alerts.refresh();
    assert.equal(attempts, 1);
    if (state === "expired") assert.equal(f.deliveries(f.a).length, 0);
    if (state === "answered" || state === "withdrawn") assert.ok(!f.deliveries(f.a).some(item => item["claimed"] === 0));
  }
});

test("quiet hours follow the selected wall clock over gaps and both repeated hours", () => {
  const at = (when: string, end: string) => isQuiet({ ...quiet, end }, Date.parse(when));
  assert.ok(at("2026-03-08T09:59Z", "02:30"));
  assert.ok(!at("2026-03-08T10:00Z", "02:30"));
  assert.ok(at("2026-11-01T08:45Z", "02:00"));
  assert.ok(at("2026-11-01T09:45Z", "02:00"));
  assert.ok(!at("2026-11-01T10:00Z", "02:00"));
});

function fixture(prepare?: PreparePush) {
  const dir = mkdtempSync(join(home, "receiver-"));
  let db = openDatabase(dir);
  let now = Date.parse("2026-11-01T08:45Z");
  const viewers = ["a".repeat(64), "b".repeat(64)];
  for (const viewer of viewers) db.write("devices", sql => sql.prepare("INSERT INTO phones VALUES (?,?,?,?,?)").run(viewer, viewer, viewer, now, now));
  const row: ActionCopy = {
    id: randomUUID(), revision: 1, state: "open", text: "Private work", project: "c".repeat(64), source: "Source",
    legacyId: "d".repeat(64), replyIn: "chat", askedAt: now, confirmedUntil: now + 60000, expiresAt: now + 86400000,
    request: { actor: "member", kind: "test", reason: "Private", unlocks: "Next", slices: [], blocks: true, revision: "sha1" },
  };
  const sent: string[] = [];
  const send: PreparePush = (_sub, _keys, ref) => Promise.resolve(() => { sent.push(ref); return Promise.resolve(201); });
  let online = true;
  let allowed = false;
  const open = () => new Alerts(db, () => now, () => online, () => viewers, () => allowed ? [row] : [], prepare ?? send);
  return {
    a: viewers[0] ?? "", b: viewers[1] ?? "", row, sent, alerts: open(),
    publish() { allowed = true; },
    deliveries(viewer: string) { return db.read(sql => sql.prepare("SELECT claimed FROM push_deliveries WHERE viewer=?").all(viewer)); },
    restart() { db.close(); db = openDatabase(dir); this.alerts = open(); },
    close() { db.close(); },
    advance(ms: number) { now += ms; row.confirmedUntil = now + 60000; },
    morning() { this.advance(7 * 3600000); },
    online(value: boolean) { online = value; }, revoke() { allowed = false; },
  };
}

test("opt-in baselines existing blockers, including stale ones, but a new requested revision alerts", async t => {
  const f = fixture();
  t.after(() => { f.close(); });
  f.publish();
  f.alerts.change(f.a, { action: "enable", subscription: sub });
  f.row.confirmedUntil = 0;
  f.alerts.change(f.b, { action: "enable", subscription: { ...sub, endpoint: sub.endpoint + "B" } });
  f.restart();
  f.morning();
  f.row.revision++;
  await f.alerts.refresh();
  assert.deepEqual(f.sent, []);
  f.row.request.revision = "new-test";
  f.row.revision++;
  await f.alerts.refresh();
  assert.equal(f.sent.length, 2);
});

test("a delayed original request predating opt-in stays silent without hiding a later requested revision", async t => {
  const f = fixture();
  t.after(() => { f.close(); });
  f.row.askedAt -= 3 * 86400000;
  f.alerts.change(f.a, { action: "enable", subscription: sub });
  f.restart();
  f.publish();
  await f.alerts.refresh();
  f.row.revision++;
  await f.alerts.refresh();
  assert.deepEqual(f.sent, []);
  f.row.request.revision = "sha2";
  f.row.revision++;
  await f.alerts.refresh();
  assert.equal(f.sent.length, 1);
  f.row.id = randomUUID();
  f.row.revision = 1;
  f.row.askedAt += 3 * 86400000 - 1000;
  await f.alerts.refresh();
  assert.equal(f.sent.length, 2, "allow for source clock skew");
});

test("re-pairing moves an endpoint, clears pending deliveries and preserves prior claims", async t => {
  const f = fixture();
  t.after(() => { f.close(); });
  f.alerts.change(f.a, { action: "enable", subscription: sub });
  f.publish();
  await f.alerts.refresh();
  f.alerts.change(f.a, { action: "quiet", quiet });
  f.row.request.revision = "wait";
  await f.alerts.refresh();
  assert.equal(f.deliveries(f.a).length, 2);
  f.alerts.change(f.b, { action: "enable", subscription: sub });
  assert.equal(f.alerts.settings(f.a).status, "off");
  assert.deepEqual(f.deliveries(f.a).map(item => item["claimed"]), [1]);
  f.morning();
  f.row.request.revision = "new";
  await f.alerts.refresh();
  assert.equal(f.sent.length, 2);
  f.alerts.change(f.b, { action: "disable" });
  f.row.request.revision = "another";
  await f.alerts.refresh();
  assert.equal(f.sent.length, 2);
});

test("a tap can follow a stale authorized request through an edit but never a different actor or revision", async t => {
  const f = fixture();
  t.after(() => { f.close(); });
  f.alerts.change(f.a, { action: "enable", subscription: sub });
  f.publish();
  await f.alerts.refresh();
  const ref = f.sent[0] ?? "";
  f.row.confirmedUntil = 0;
  assert.equal(f.alerts.resolve(f.a, ref)?.state, "stale");
  f.row.revision++;
  f.morning();
  assert.equal(f.alerts.resolve(f.a, ref)?.revision, 2);
  f.row.request.actor = "other";
  assert.equal(f.alerts.resolve(f.a, ref), null);
  f.row.request.actor = "member";
  f.row.state = "answered";
  assert.equal(f.alerts.resolve(f.a, ref)?.state, "resolved");
  f.row.request.revision = "new";
  assert.equal(f.alerts.resolve(f.a, ref), null);
  f.row.request.revision = "sha1";
  f.revoke();
  assert.equal(f.alerts.resolve(f.a, ref), null);
});

test("one durable claim per phone and requested revision, including after transfer and restart", async t => {
  const f = fixture();
  t.after(() => { f.close(); });
  const { a, b, row, sent } = f;
  const key = f.alerts.settings(a).publicKey;
  f.alerts.change(a, { action: "enable", subscription: sub });
  f.alerts.change(b, { action: "enable", subscription: { ...sub, endpoint: sub.endpoint + "B" } });
  f.alerts.change(b, { action: "quiet", quiet });
  f.publish();
  await Promise.all([f.alerts.refresh(), f.alerts.refresh()]);
  assert.equal(sent.length, 1);
  const ref = sent[0] ?? "";
  assert.match(ref, /^[a-f0-9-]{36}$/);
  assert.equal(f.alerts.resolve(a, ref)?.id, row.id);
  assert.equal(f.alerts.resolve(b, ref), null);
  f.restart();
  assert.equal(f.alerts.settings(a).publicKey, key);
  row.source = "Other";
  row.revision++;
  f.morning();
  await f.alerts.refresh();
  assert.equal(sent.length, 2);
  row.request.revision = "sha2";
  row.revision++;
  await f.alerts.refresh();
  assert.equal(sent.length, 4);
  assert.equal(f.alerts.resolve(a, ref), null);
  row.state = "answered";
  assert.equal(f.alerts.resolve(a, sent[2] ?? "")?.state, "resolved");
  await f.alerts.refresh();
  assert.equal(sent.length, 4);
});

test("fresh evidence is required after offline recovery and at the end of quiet hours", async t => {
  for (const reason of ["reply", "stale", "revoked", "disabled", "online"]) {
    const f = fixture();
    t.after(() => { f.close(); });
    f.alerts.change(f.a, { action: "enable", subscription: sub });
    f.alerts.change(f.a, { action: "quiet", quiet });
    f.publish();
    await f.alerts.refresh();
    assert.equal(f.sent.length, 0);
    f.morning();
    f.online(false);
    await f.alerts.refresh();
    assert.equal(f.sent.length, 0);
    f.online(true);
    if (reason === "reply") f.row.state = "answered";
    if (reason === "stale") f.row.confirmedUntil = 0;
    if (reason === "revoked") f.revoke();
    if (reason === "disabled") f.alerts.change(f.a, { action: "disable" });
    await f.alerts.refresh();
    assert.equal(f.sent.length, reason === "online" ? 1 : 0);
  }
});

test("ambiguous acceptance is final, gone subscriptions expire, and a late reply stops dispatch", async t => {
  for (const outcome of ["unknown", "gone", "reply"]) {
    let attempts = 0;
    const f = fixture(async () => {
      await Promise.resolve();
      if (outcome === "reply") f.row.state = "answered";
      return async () => {
        attempts++;
        if (outcome === "unknown") throw new Error("ambiguous");
        return Promise.resolve(410);
      };
    });
    t.after(() => { f.close(); });
    f.alerts.change(f.a, { action: "enable", subscription: sub });
    f.publish();
    await f.alerts.refresh();
    f.restart();
    await f.alerts.refresh();
    assert.equal(attempts, outcome === "reply" ? 0 : 1);
    assert.equal(f.alerts.settings(f.a).status === "expired", outcome === "gone");
  }
});
