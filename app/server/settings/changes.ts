import { lstatSync } from "node:fs";
import { join } from "node:path";

const LOOK = 2_000;

/**
 * Notices when one of these files or folders changed, in whatever program. It looks only while a page is open, because
 * an agent may write to them at any time and nobody else needs to know.
 */
export class FileChanges {
  readonly #files: () => readonly string[];
  readonly #changed: () => void;
  readonly #timer: NodeJS.Timeout;
  #before: string;

  constructor({ files, isNeeded, changed }: { files: () => readonly string[]; isNeeded: () => boolean; changed: () => void }) {
    this.#files = files;
    this.#changed = changed;
    this.#before = this.#fingerprint();
    this.#timer = setInterval(() => { if (isNeeded()) this.look(); }, LOOK).unref();
  }

  look(): void {
    const now = this.#fingerprint();
    if (now === this.#before) return;
    this.#before = now;
    this.#changed();
  }

  close(): void {
    clearInterval(this.#timer);
  }

  #fingerprint(): string {
    return this.#files().map((file) => {
      try {
        const { mtimeMs, size, ino } = lstatSync(file);
        return [file, mtimeMs, size, ino].join(" ");
      } catch {
        return file;
      }
    }).join("\n");
  }
}

export function watchedFiles(home: string, store: string, projects: readonly string[]): string[] {
  return [
    join(store, "ui-prefs.json"), join(store, "capacity"), join(home, ".upshot-routing", "preferences.json"), join(home, ".upshot-learning", "outcomes.sqlite"),
    ...projects.map((path) => join(path, ".upshot-routing.json")),
  ];
}
