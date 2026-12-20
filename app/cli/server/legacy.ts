import { z } from "zod";

import { readLegacyServer } from "../../server/private-folder/index.ts";
import { Loopback } from "../loopback/index.ts";
import { waitFor } from "./connection.ts";

const record = z.object({
  type: z.literal("server-started"),
  host: z.literal("127.0.0.1"),
  url_host: z.enum(["localhost", "127.0.0.1"]),
  port: z.int().min(1).max(65535),
  url: z.string(),
});
const STOPPED = z.object({ status: z.literal("stopping") });
const PROBLEM = "Could not confirm that the 3.x dashboard stopped. Stop it with the old plugin and try again. Nothing started.";

/** Never use a recorded host as the destination. A 3.x server removes its record on a clean stop. */
export async function stopLegacy(home: string): Promise<string | null> {
  try {
    const text = readLegacyServer(home);
    if (text === null) return null;
    const info = record.parse(JSON.parse(text));
    const key = new URL(info.url).searchParams.get("key");
    if (!key || !/^[a-f0-9]{64}$/.test(key) || info.url !== `http://${info.url_host}:${String(info.port)}/?key=${key}`) return PROBLEM;
    const connection = new Loopback(info.port);
    try {
      const answer = await connection.stopLegacy(key);
      if (answer.status !== 202 || !STOPPED.safeParse(answer.body).success) return PROBLEM;
    } finally {
      connection.close();
    }
    const gone = await waitFor(3000, () => Promise.resolve(readLegacyServer(home) === null ? true : null));
    return gone ? null : PROBLEM;
  } catch {
    return PROBLEM;
  }
}
