import { z } from "zod";

import { isAnswered } from "../../server/port/index.ts";
import { readLegacyServer } from "../../server/private-folder/index.ts";
import { Loopback, NoAnswer } from "../loopback/index.ts";
import { waitFor } from "./connection.ts";

const record = z.object({
  type: z.literal("server-started"),
  host: z.literal("127.0.0.1"),
  url_host: z.enum(["localhost", "127.0.0.1"]),
  port: z.int().min(1).max(65535),
  url: z.string(),
});
const stopping = z.object({ status: z.literal("stopping") });
const INVALID = "The 3.x dashboard record at ~/.upshot-dashboard/preview/state/server-info is unreadable or invalid. After checking that the old dashboard is stopped, rename the record and try again. Nothing started.";
const BUSY = "The 3.x dashboard may still be running. Stop it with the old plugin or restart this PC, then try again. Nothing started.";

/** Never use a recorded host as the destination. A crash can leave the private record behind. */
export async function stopLegacy(home: string): Promise<string | null> {
  let port: number;
  let key: string;
  try {
    const text = readLegacyServer(home);
    if (text === null) return null;
    const info = record.parse(JSON.parse(text));
    port = info.port;
    key = new URL(info.url).searchParams.get("key") ?? "";
    if (!/^[a-f0-9]{64}$/.test(key) || info.url !== `http://${info.url_host}:${String(port)}/?key=${key}`) return INVALID;
  } catch {
    return INVALID;
  }

  const connection = new Loopback(port);
  try {
    const answer = await connection.stopLegacy(key);
    // 3.x always handles POST /__stop. It can refuse the key (403), but never serves a page or lacks the route.
    const accepted = stopping.safeParse(answer.body).success;
    if (!accepted && [200, 404, 405].includes(answer.status)) return null;
    if (answer.status !== 202 || !accepted) return BUSY;
  } catch (error) {
    return error instanceof NoAnswer && error.reason === "refused" ? null : BUSY;
  } finally {
    connection.close();
  }

  // 3.x removes its record before it finishes closing. Probe the port without sending the key again.
  try {
    const gone = await waitFor(3000, async (remaining) => {
      if (readLegacyServer(home) !== null || await isAnswered(port, remaining)) return null;
      return true;
    });
    return gone ? null : BUSY;
  } catch {
    return BUSY;
  }
}
