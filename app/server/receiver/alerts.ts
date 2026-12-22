import { createHash, randomUUID } from "node:crypto";

import { z } from "zod";

import { type alertChange, type AlertSettings, type QuietHours, quietHours, subscription } from "../../shared/alerts.ts";
import { ACTION_MAX_AGE_MS, isCurrentMemberBlocker } from "../../shared/human-action.ts";
import { type ActionCopy, SNAPSHOT_SKEW } from "../../shared/receiver-workspace.ts";
import type { Database } from "../database/index.ts";
import { Problem } from "../http/index.ts";
import { generateKeys, type PreparePush, preparePush, signingKeys } from "./push.ts";

const device = z.object({
  viewer: z.string(), generation: z.uuid(), enabledAt: z.int(),
  subscription: z.string().transform(text => subscription.parse(JSON.parse(text))).nullable(),
  quiet: z.string().transform(text => quietHours.parse(JSON.parse(text))).nullable(),
});
type Device = z.infer<typeof device>;
const delivery = z.object({ ref: z.uuid(), action: z.string(), claimed: z.int(), retry: z.int() });

export function isQuiet(quiet: QuietHours | null, now: number) {
  if (!quiet) return false;
  const { zone, start, end } = quiet;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  return start < end ? time >= start && time < end : time >= start || time < end;
}

// An inbox edit or transfer alone does not request another test, decision or approval.
function identity(row: ActionCopy) {
  return createHash("sha256").update(JSON.stringify([row.project, row.id, row.request.kind, row.request.revision])).digest("hex");
}

function memberRequest(row: ActionCopy) {
  return row.request.actor === "member" && row.request.blocks;
}

function expired(row: Device, now: number) {
  return !row.subscription || (row.subscription.expirationTime ?? Infinity) <= now;
}

export class Alerts {
  readonly #db: Database;
  readonly #now: () => number;
  readonly #ready: () => boolean;
  readonly #viewers: () => string[];
  readonly #actions: (viewer: string) => readonly ActionCopy[];
  readonly #prepare: PreparePush;
  readonly #stop = new AbortController();
  readonly #busy = new Set<string>();

  constructor(db: Database, now: () => number, ready: () => boolean, viewers: () => string[],
    actions: (viewer: string) => readonly ActionCopy[], prepare: PreparePush = preparePush) {
    this.#db = db;
    this.#now = now;
    this.#ready = ready;
    this.#viewers = viewers;
    this.#actions = actions;
    this.#prepare = prepare;
  }

  close() { this.#stop.abort(); }
  #stopped() { return this.#stop.signal.aborted; }

  #keys() {
    const keys = this.#db.read(sql => signingKeys.optional().parse(sql.prepare("SELECT * FROM push_keys").get()));
    if (keys) return keys;
    return this.#db.write("alerts", sql => {
      const pair = generateKeys();
      sql.prepare("INSERT OR IGNORE INTO push_keys VALUES (1,?,?)").run(pair.publicKey, pair.privateKey);
      return signingKeys.parse(sql.prepare("SELECT * FROM push_keys").get());
    });
  }

  settings(viewer: string): AlertSettings {
    const saved = this.#db.read(sql => device.optional().parse(sql.prepare("SELECT * FROM push_devices WHERE viewer=?").get(viewer)));
    return { publicKey: this.#keys().publicKey, status: !saved ? "off" : expired(saved, this.#now()) ? "expired" : "enabled",
      quiet: saved?.quiet ?? null };
  }

  change(viewer: string, body: z.infer<typeof alertChange>) {
    // Read grants outside the write transaction. The grant reader can itself read the pairing table.
    const initial = body.action === "enable" ? this.#actions(viewer) : [];
    this.#db.write("alerts", sql => {
      const generation = randomUUID();
      switch (body.action) {
        case "enable": {
          if ((body.subscription.expirationTime ?? Infinity) <= this.#now()) throw new Problem(409, "expired", "Subscription expired.");
          const previous = device.optional().parse(sql.prepare("SELECT * FROM push_devices WHERE viewer=?").get(viewer));
          // Re-pairing after an offline sign-out can return the very same browser endpoint.
          const former = sql.prepare(`DELETE FROM push_devices WHERE viewer<>?
            AND json_extract(subscription, '$.endpoint')=? RETURNING viewer`).get(viewer, body.subscription.endpoint);
          if (former) sql.prepare("DELETE FROM push_deliveries WHERE viewer=? AND claimed=0").run(z.string().parse(former["viewer"]));
          const now = this.#now();
          const continuing = previous && !expired(previous, now) && previous.subscription?.endpoint === body.subscription.endpoint;
          sql.prepare(`INSERT INTO push_devices VALUES (?,?,?,NULL,?) ON CONFLICT(viewer)
            DO UPDATE SET generation=excluded.generation, subscription=excluded.subscription, enabledAt=excluded.enabledAt`)
            .run(viewer, generation, JSON.stringify(body.subscription), continuing ? previous.enabledAt : now);
          if (!continuing) {
            sql.prepare("DELETE FROM push_deliveries WHERE viewer=? AND claimed=0").run(viewer);
            // A baseline is consumed but never resolves as a notification (claimed=1).
            const baseline = sql.prepare(`INSERT OR IGNORE INTO push_deliveries(viewer,action,ref,expires,claimed)
              VALUES (?,?,?,?,2)`);
            for (const row of initial) if (row.state === "open" && memberRequest(row) && row.expiresAt > this.#now()) {
              baseline.run(viewer, identity(row), randomUUID(), row.askedAt + ACTION_MAX_AGE_MS);
            }
          }
          break;
        }
        case "quiet":
          if (!sql.prepare("UPDATE push_devices SET quiet=?, generation=? WHERE viewer=? AND subscription IS NOT NULL")
            .run(body.quiet ? JSON.stringify(body.quiet) : null, generation, viewer).changes) {
            throw new Problem(409, "alerts-off", "Enable alerts first.");
          }
          break;
        case "disable":
          sql.prepare("DELETE FROM push_devices WHERE viewer=?").run(viewer);
          sql.prepare("DELETE FROM push_deliveries WHERE viewer=? AND claimed=0").run(viewer);
      }
    });
    return this.settings(viewer);
  }

  resolve(viewer: string, ref: string) {
    const held = this.#db.read(sql => z.object({ action: z.string() }).optional().parse(sql.prepare(
      "SELECT action FROM push_deliveries WHERE viewer=? AND ref=? AND claimed=1 AND expires>?").get(viewer, ref, this.#now())));
    if (!held || !this.#ready() || !this.#viewers().includes(viewer)) return null;
    const row = this.#actions(viewer).find(row => identity(row) === held.action && row.expiresAt > this.#now());
    if (!row || !memberRequest(row)) return null;
    const state = row.state !== "open" ? "resolved" : isCurrentMemberBlocker(row, this.#now()) ? "open" : "stale";
    return { id: row.id, project: row.project, revision: row.revision, state };
  }

  #expire(row: Device) {
    this.#db.write("alerts", sql => sql.prepare("UPDATE push_devices SET subscription=NULL WHERE viewer=? AND generation=?")
      .run(row.viewer, row.generation));
  }

  #pending({ viewer, enabledAt }: Device, now: number) {
    const visible = new Map(this.#actions(viewer).map(row => [identity(row), row]));
    const current = new Map([...visible].filter(([, row]) => isCurrentMemberBlocker(row, now) && row.expiresAt > now));
    const saved = this.#db.read(sql => delivery.array().parse(sql.prepare(`SELECT ref,action,claimed,retry FROM push_deliveries
      WHERE viewer=? AND (claimed=0 OR action IN (SELECT value FROM json_each(?)))`).all(viewer, JSON.stringify([...current.keys()]))));
    const pending = saved.filter(item => !item.claimed && current.has(item.action) && item.retry <= now);
    const cancelled = saved.filter(item => {
      if (item.claimed) return false;
      const row = visible.get(item.action);
      // A restart loses reports. Keep the retry floor and count until fresh evidence returns or the record expires.
      return row ? !memberRequest(row) || row.state !== "open" || row.expiresAt <= now : !item.retry;
    });
    for (const item of saved) current.delete(item.action);
    if (!current.size && !cancelled.length) return pending;
    this.#db.write("alerts", sql => {
      const add = sql.prepare("INSERT OR IGNORE INTO push_deliveries(viewer,action,ref,expires,claimed) VALUES (?,?,?,?,?)");
      for (const [action, row] of current) {
        const ref = randomUUID();
        // askedAt dates the original request, never its edits. Later revisions may genuinely be new.
        const baseline = row.revision === 1 && row.askedAt + SNAPSHOT_SKEW < enabledAt;
        if (add.run(viewer, action, ref, row.askedAt + ACTION_MAX_AGE_MS, baseline ? 2 : 0).changes && !baseline) {
          pending.push({ ref, action, claimed: 0, retry: 0 });
        }
      }
      for (const item of cancelled) sql.prepare(item.retry
        ? "UPDATE push_deliveries SET claimed=2 WHERE ref=? AND claimed=0"
        : "DELETE FROM push_deliveries WHERE ref=? AND claimed=0").run(item.ref);
    });
    return pending;
  }

  // The receiver calls this on every publication as well as its regular health tick.
  // Pending deliveries are only ever considered from the current authorized view.
  async refresh() {
    if (this.#stop.signal.aborted || !this.#ready()) return;
    const now = this.#now();
    if (this.#db.read(sql => sql.prepare("SELECT 1 FROM push_deliveries WHERE expires<=? LIMIT 1").get(now))) {
      this.#db.write("alerts", sql => sql.prepare("DELETE FROM push_deliveries WHERE expires<=?").run(now));
    }
    const rows = this.#db.read(sql => device.array().parse(sql.prepare("SELECT * FROM push_devices WHERE subscription IS NOT NULL").all()));
    if (!rows.length) return;
    const viewers = new Set(this.#viewers());
    await Promise.allSettled(rows.map(async row => {
      const { viewer } = row;
      if (expired(row, now) || !viewers.has(viewer)) { this.#expire(row); return; }
      if (this.#busy.has(viewer)) return;
      this.#busy.add(viewer);
      try {
        const pending = this.#pending(row, now);
        if (isQuiet(row.quiet, now)) return;
        for (const item of pending.slice(0, 8)) await this.#deliver(row, item);
      } finally { this.#busy.delete(viewer); }
    }));
  }

  async #deliver(row: Device, item: { ref: string; action: string }) {
    if (!row.subscription || this.#stopped()) return;
    const send = await this.#prepare(row.subscription, this.#keys(), item.ref, this.#stop.signal);
    const now = this.#now();
    if (this.#stopped() || !this.#ready() || expired(row, now) || isQuiet(row.quiet, now) ||
        !this.#viewers().includes(row.viewer) || !this.#actions(row.viewer).some(action =>
          identity(action) === item.action && isCurrentMemberBlocker(action, now) && action.expiresAt > now)) return;
    // Claim before making the request. Even a crash or an ambiguous network result consumes it.
    const claimed = this.#db.write("alerts", sql => sql.prepare(`UPDATE push_deliveries SET claimed=1
      WHERE ref=? AND claimed=0 AND expires>? AND retry<=? AND viewer IN
      (SELECT viewer FROM push_devices WHERE generation=? AND subscription IS NOT NULL)`).run(item.ref, now, now, row.generation));
    if (!claimed.changes) return;
    const status = await send();
    if (this.#stopped()) return;
    if (status === 404 || status === 410) this.#expire(row);
    // Only an explicit rate refusal is safe to retry. Never reopen an ambiguous claim.
    if (status === 429) this.#db.write("alerts", sql => sql.prepare(`UPDATE push_deliveries SET claimed=0,retry=?
      WHERE ref=? AND retry=0 AND viewer IN (SELECT viewer FROM push_devices WHERE generation=?)`)
      .run(this.#now() + 60_000, item.ref, row.generation));
  }
}
