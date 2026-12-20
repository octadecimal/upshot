import { randomInt } from "node:crypto";
import { connect } from "node:net";

export const HOST = "127.0.0.1";
const ATTEMPTS = 20;
const LOOK_DEADLINE = 1000;

/** Below the ports that Windows and Linux hand out by themselves, so that the saved one is rarely taken. */
function randomPort(): number {
  return randomInt(20_000, 30_000);
}

/**
 * Listens on the saved port when it is free, and otherwise on a new one. This server holds the lock, so
 * whatever is on the saved port is not this person's server. It is not asked to prove anything, and no sign-in
 * survives, because the ones for the old address ended with the server that made them.
 */
export async function listenOnFreePort(
  listen: (port: number) => Promise<unknown>,
  saved: number | null,
  pickPort: () => number = randomPort,
): Promise<number> {
  for (let attempt = 1, port = saved ?? pickPort(); attempt <= ATTEMPTS; attempt += 1, port = pickPort()) {
    if (await isAnswered(port)) continue;
    try {
      await listen(port);
      return port;
    } catch (error) {
      // Windows answers EACCES for a port that it keeps for itself.
      const taken = error instanceof Error && "code" in error && (error.code === "EADDRINUSE" || error.code === "EACCES");
      if (!taken) throw error;
    }
  }
  throw Object.assign(new Error("Every port that the dashboard's server tried is taken."), { code: "EADDRINUSE" });
}

/**
 * Whether a program already answers at a port of this machine. Listening does not tell: Windows gives
 * `127.0.0.1` to a second program while another one holds the same port for every address. The look opens a
 * connection, sends nothing and closes it. Only a refusal shows that nobody is there.
 */
export async function isAnswered(port: number, timeout = LOOK_DEADLINE): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const socket = connect({ host: HOST, port });
  socket.on("connect", () => { resolve(true); });
  socket.on("error", (error) => { resolve(!("code" in error && error.code === "ECONNREFUSED")); });
  const deadline = setTimeout(() => { resolve(true); }, timeout);
  const answered = await promise;
  clearTimeout(deadline);
  socket.destroy();
  return answered;
}
