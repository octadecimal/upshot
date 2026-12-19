import { once } from "node:events";

import type { FastifyReply } from "fastify";

type Response = FastifyReply["raw"];

/** How much may wait for a reader before its stream is closed. */
const MOST_BEHIND = 1024 * 1024;

/**
 * One open event stream. The system's own buffers take what they can, and the rest waits here. The first set is
 * written only as fast as the reader takes it, because it may be large. What changes after that counts, so that a
 * reader which stopped reading cannot use up the server's memory.
 */
export class EventStream {
  readonly #response: Response;
  readonly #first: (() => string)[];
  readonly #waiting: string[] = [];
  #behind = 0;
  #isFull = false;

  constructor(response: Response, first: readonly (() => string)[]) {
    this.#response = response;
    this.#first = [...first];
    this.#write();
  }

  /** Sends one event after the ones that wait. False means that the reader is too far behind. */
  send(text: string): boolean {
    this.#waiting.push(text);
    this.#behind += Buffer.byteLength(text);
    this.#write();
    return this.#behind <= MOST_BEHIND;
  }

  /** Ends the stream, and resolves when it is closed. A reader that still has to take something is cut off. */
  async close(): Promise<void> {
    if (this.#response.destroyed || this.#response.closed) return;
    const closed = once(this.#response, "close");
    if (this.#isFull) this.#response.destroy();
    else this.#response.end();
    await closed;
  }

  #write(): void {
    while (!this.#isFull && this.#response.writable) {
      const text = this.#first.shift()?.() ?? this.#next();
      if (text === undefined) return;
      if (this.#response.write(text)) continue;
      this.#isFull = true;
      this.#response.once("drain", () => {
        this.#isFull = false;
        this.#write();
      });
    }
  }

  #next(): string | undefined {
    const text = this.#waiting.shift();
    if (text !== undefined) this.#behind -= Buffer.byteLength(text);
    return text;
  }
}
