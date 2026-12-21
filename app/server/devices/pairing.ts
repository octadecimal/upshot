import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type { DevicesSection, pairingSchema } from "../../shared/server.ts";
import { SIGNED_OUT } from "../../shared/sign-in.ts";
import { hashSchema, lineSchema } from "../../shared/values.ts";
import type { Database } from "../database/index.ts";
import { Problem } from "../http/index.ts";
import { randomText } from "../identity/index.ts";
import type { Session } from "../sessions/index.ts";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LIFE = 120_000;
const IDLE = 30 * 86_400_000;
const record = z.object({ id: hashSchema, name: lineSchema(60), paired: z.int(), seen: z.int() });
const digest = (value: string) => createHash("sha256").update(value).digest();
type State = z.infer<typeof pairingSchema>;
interface Active {
  listeners: Set<() => void>;
  minute: number;
  writes: number;
}

/** Only the PC can issue a code. Checking and consuming it never yields to a second request. */
export class Pairing {
  readonly #database: Database;
  readonly #now: () => number;
  readonly #changed: () => void;
  readonly #active = new Map<string, Active>();
  #state: State = { kind: "idle" };
  #revision = 0;
  readonly #codePlace: string;
  #tries = 0;
  #timer: NodeJS.Timeout | undefined;

  constructor(database: Database, now: () => number, changed: () => void, codePlace = "your PC") {
    this.#database = database;
    this.#now = now;
    this.#changed = changed;
    this.#codePlace = codePlace;
  }

  get state(): State {
    if (this.#state.kind === "active" && Date.parse(this.#state.expires) <= this.#now()) this.#set({ kind: "expired" });
    return this.#state;
  }

  get revision(): number { return this.#revision; }

  issue(): string {
    const code = Array.from(randomBytes(6), (byte) => ALPHABET.charAt(byte % 32)).join("");
    this.#tries = 0;
    this.#set({ kind: "active", code, expires: new Date(this.#now() + LIFE).toISOString() });
    this.#timer = setTimeout(() => { this.#set({ kind: "expired" }); }, LIFE).unref();
    return code;
  }

  cancel(): void {
    this.#set({ kind: "idle" });
  }

  #set(state: State): void {
    this.#revision += 1;
    clearTimeout(this.#timer);
    this.#state = state;
    this.#changed();
  }

  pair(code: string, name: string): string {
    const state = this.state;
    if (state.kind !== "active") throw new Problem(404, "not-found", "This server has nothing at that address.");
    if (!timingSafeEqual(digest(state.code), digest(code))) {
      if (++this.#tries >= 5) this.#set({ kind: "cancelled" });
      throw new Problem(403, "wrong-code", `That code did not match. Check the code on ${this.#codePlace}.`);
    }
    const token = randomText();
    const now = this.#now();
    this.#state = { kind: "paired", name };
    this.#revision += 1;
    clearTimeout(this.#timer);
    this.#database.write("devices", (sql) => sql.prepare("INSERT INTO phones VALUES (?,?,?,?,?)")
      .run(randomBytes(32).toString("hex"), digest(token).toString("hex"), name, now, now));
    this.#changed();
    return token;
  }

  list(): DevicesSection["devices"] {
    const rows = this.#database.read((sql) => record.array().parse(sql.prepare("SELECT id,name,paired,seen FROM phones WHERE seen > ? ORDER BY paired DESC").all(this.#now() - IDLE)));
    return rows.map(({ id, name, paired, seen }) => ({ id, name, kind: "phone", pairedAt: new Date(paired).toISOString(), seenAt: new Date(seen).toISOString() }));
  }

  remove(id: string): void {
    this.#database.write("devices", (sql) => sql.prepare("DELETE FROM phones WHERE id = ?").run(id));
    this.#end(id);
    if (this.#state.kind === "paired") this.cancel();
  }

  disconnect(): void {
    for (const id of this.#active.keys()) this.#end(id);
    this.cancel();
  }

  #end(id: string): void {
    const item = this.#active.get(id);
    this.#active.delete(id);
    if (item !== undefined) for (const end of item.listeners) end();
  }

  find(token: string): Session | typeof SIGNED_OUT {
    const hash = digest(token).toString("hex");
    const now = this.#now();
    const found = this.#database.read((sql) => record.optional().parse(sql.prepare("SELECT id,name,paired,seen FROM phones WHERE digest = ?").get(hash)));
    if (found === undefined) return SIGNED_OUT;
    const { id, name, seen } = found;
    if (seen <= now - IDLE) {
      this.remove(id);
      return SIGNED_OUT;
    }
    if (seen !== now && !this.#touch(id, now)) return SIGNED_OUT;
    const active = this.#active.get(id) ?? { listeners: new Set<() => void>(), minute: 0, writes: 0 };
    this.#active.set(id, active);
    return {
      device: name, deviceId: id, audience: "phone",
      isOpen: () => this.#active.get(id) === active && this.#touch(id, this.#now()),
      onEnd: (end) => {
        active.listeners.add(end);
        return () => { active.listeners.delete(end); };
      },
      signOut: () => { this.remove(id); },
      mayWrite: () => {
        const minute = Math.floor(this.#now() / 60_000);
        if (minute !== active.minute) Object.assign(active, { minute, writes: 0 });
        return ++active.writes <= 120;
      },
    };
  }

  #touch(id: string, now: number): boolean {
    return this.#database.write("devices", (sql) => sql.prepare("UPDATE phones SET seen = ? WHERE id = ? AND seen > ?").run(now, id, now - IDLE).changes === 1);
  }
}
