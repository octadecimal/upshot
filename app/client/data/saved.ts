import { z } from "zod";

import { type Section, sectionSchema } from "../../shared/sections.ts";

const NAME = "upshot.last-data";
/** How long the browser keeps the last data. */
export const KEPT_FOR = 24 * 60 * 60 * 1000;

const copySchema = z.object({
  /** When the server was last heard, by this device's clock. The copy's age counts from here. */
  heardAt: z.number(),
  /** The same moment by the server's clock, which is the one to show. */
  contactAt: z.number(),
  isDemo: z.boolean(),
  sections: z.array(sectionSchema),
});
export type Copy = z.infer<typeof copySchema>;

/** The last list data, so that the app can show it while the PC is away. It holds no plan text. */
export class SavedData {
  readonly #storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  readonly #isSignedIn: () => boolean;
  readonly #receiver: boolean;

  constructor(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, isSignedIn: () => boolean, receiver = false) {
    this.#storage = storage;
    this.#isSignedIn = isSignedIn;
    this.#receiver = receiver;
    if (receiver) this.delete();
  }

  /** The copy, or null when there is none. One that is a day old, damaged or left by a signed-out person is deleted. */
  read(now: number): Copy | null {
    if (this.#receiver) return null;
    const text = this.#storage.getItem(NAME);
    if (text === null) return null;
    const copy = this.#isSignedIn() ? parse(text) : null;
    if (copy !== null && isKept(copy.heardAt, now)) return copy;
    this.delete();
    return null;
  }

  write(copy: Copy): void {
    // Another tab may have signed out since, and that deleted the copy for good.
    if (this.#receiver || !this.#isSignedIn()) return;
    try {
      this.#storage.setItem(NAME, JSON.stringify({ ...copy, sections: copy.sections.flatMap((section) => listData(section) ?? []) }));
    } catch {
      // The browser has no room for it. An older copy would pass for the last data, so there is none.
      this.delete();
    }
  }

  delete(): void {
    this.#storage.removeItem(NAME);
  }
}

/** A clock that was set back would make a copy last longer, so a copy from the future is not kept either. */
export function isKept(heardAt: number, now: number): boolean {
  return Math.abs(now - heardAt) < KEPT_FOR;
}

function parse(text: string): Copy | null {
  try {
    const value: unknown = JSON.parse(text);
    return copySchema.parse(value);
  } catch {
    return null;
  }
}

/** What of a section may stay in the browser. A new kind of section stays only in the page until it is named here. */
function listData(section: Section): Section | null {
  if (section.name === "inbox") {
    // A comment quotes the start of its paragraph, which is the one place where a section holds a plan's text.
    const replies = section.data.replies.map((reply) => reply.target.kind === "paragraph" ? { ...reply, target: { ...reply.target, excerpt: "" } } : reply);
    return { ...section, data: { ...section.data, replies } };
  }
  if ("summary" in section.data && section.data.summary) {
    const data = { ...section.data };
    delete data.summary;
    return { ...section, name: `project:${data.id}`, data };
  }
  const isList = section.name === "overview" || section.name === "quota" || section.name === "server" || section.name.startsWith("project:");
  return isList ? section : null;
}
