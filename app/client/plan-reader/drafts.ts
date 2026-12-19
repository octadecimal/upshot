import { z } from "zod";

/** A sign-out deletes every name that starts with `upshot.`. */
const PREFIX = "upshot.comment-draft.";

const draftSchema = z.object({
  projectId: z.string(),
  plan: z.string(),
  /** The ID of the worktree whose version it is on, or null for the default branch's. */
  worktree: z.string().nullable(),
  /** The ID of the paragraph, or of the comment whose words it changes. Both hold none of the plan's text. */
  paragraph: z.string(),
  /** The ID that the comment gets or has. It stays the same until the draft is sent, so that sending it again saves one comment. */
  id: z.uuid(),
  /** The version of the comment that the person saw when they began to change it, or null for a new comment. */
  version: z.int().positive().nullable(),
  text: z.string(),
  /** Every text that was sent under this ID. It tells the person's own comment from one that was edited elsewhere. */
  sent: z.array(z.string()),
});
export type Draft = z.infer<typeof draftSchema>;
export type DraftPlace = Pick<Draft, "projectId" | "plan" | "worktree" | "paragraph">;

/** Comments that were typed and not sent. The browser's storage has the only copy, so a sign-out in any tab ends them all. */
export class Drafts {
  readonly #storage: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
  readonly #listeners = new Set<() => void>();

  constructor(storage: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">) {
    this.#storage = storage;
  }

  find(place: DraftPlace): Draft | null {
    const text = this.#storage.getItem(nameOf(place));
    return text === null ? null : parse(text);
  }

  /** Returns whether the browser had room for it. The page keeps the text either way. */
  save(draft: Draft): boolean {
    try {
      this.#storage.setItem(nameOf(draft), JSON.stringify(draft));
    } catch {
      return false;
    }
    this.#tell();
    return true;
  }

  /** Deletes a draft, but not another one that was begun in its place since. */
  delete(place: DraftPlace, id: string): void {
    if (this.find(place)?.id !== id) return;
    this.#storage.removeItem(nameOf(place));
    this.#tell();
  }

  /** The drafts of new comments on every version of a plan. */
  listOf({ projectId, plan }: Pick<DraftPlace, "projectId" | "plan">): Draft[] {
    const names = Array.from({ length: this.#storage.length }, (_, index) => this.#storage.key(index) ?? "").filter((name) => name.startsWith(PREFIX));
    return names.sort().flatMap((name) => {
      const draft = parse(this.#storage.getItem(name) ?? "");
      return draft?.version === null && draft.projectId === projectId && draft.plan === plan ? [draft] : [];
    });
  }

  subscribe(changed: () => void): () => void {
    this.#listeners.add(changed);
    return () => { this.#listeners.delete(changed); };
  }

  #tell(): void {
    for (const changed of this.#listeners) changed();
  }
}

function nameOf({ projectId, plan, worktree, paragraph }: DraftPlace): string {
  return PREFIX + JSON.stringify([projectId, plan, worktree, paragraph]);
}

function parse(text: string): Draft | null {
  try {
    const value: unknown = JSON.parse(text);
    return draftSchema.parse(value);
  } catch {
    return null;
  }
}
