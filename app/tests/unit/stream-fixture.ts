import { streamEventSchema, type StreamEvent } from "../../shared/sections.ts";

export interface OpenStream {
  readonly events: StreamEvent[];
  /** Resolves with the first event that fits, also one that came before. */
  until(fits: (event: StreamEvent) => boolean): Promise<StreamEvent>;
  /** Resolves when the server ends the stream. */
  readonly closed: Promise<void>;
  leave(): void;
}

export function authorize(address: string, token: string): Record<string, string> {
  return { origin: address, authorization: `Bearer ${token}` };
}

/** Reads a server's event stream as a page does. */
export async function openStream(address: string, token: string): Promise<OpenStream> {
  const leaving = new AbortController();
  const response = await fetch(`${address}/api/events`, { headers: authorize(address, token), signal: leaving.signal });
  if (response.status !== 200 || response.body === null) throw new Error(`The stream was refused with ${String(response.status)}: ${await response.text()}`);
  const events: StreamEvent[] = [];
  const waiting = new Set<() => void>();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const closed = (async () => {
    let text = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        const parts = (text + value).split("\n\n");
        text = parts.pop() ?? "";
        for (const part of parts) events.push(streamEventSchema.parse(JSON.parse(part.replace(/^data: /, ""))));
        for (const look of waiting) look();
      }
    } catch {
      // The server cut the connection, or the test left.
    }
  })();
  return {
    events, closed,
    until: (fits) => new Promise((resolve, reject) => {
      const look = () => {
        const found = events.find(fits);
        if (found === undefined) return;
        waiting.delete(look);
        resolve(found);
      };
      waiting.add(look);
      look();
      void closed.then(() => { reject(new Error("The stream ended first.")); });
    }),
    leave: () => { leaving.abort(); },
  };
}
