import type { LightMyRequestResponse } from "fastify";
import { z } from "zod";

import type { RunningServer } from "../../server/index.ts";
import { readRecord } from "../../server/instance/index.ts";
import { openPrivateFolder } from "../../server/private-folder/index.ts";
import { signInSchema } from "../../shared/sign-in.ts";

export type Ask = (method: "GET" | "POST" | "PUT", url: string, payload?: object) => Promise<LightMyRequestResponse>;

/** Trades a local command ticket for a page session. */
export async function signInToken({ server, address }: RunningServer, home: string): Promise<string> {
  const from = { host: new URL(address).host, origin: address };
  const control = readRecord(openPrivateFolder(home, { create: true }))?.run?.control ?? "";
  const given = await server.inject({ method: "POST", url: "/api/command/ticket", headers: { ...from, authorization: `Upshot-Command ${control}` }, payload: {} });
  const { ticket } = z.object({ ticket: z.string() }).parse(given.json());
  const signedIn = await server.inject({ method: "POST", url: "/api/sign-in", headers: from, payload: { ticket } });
  return signInSchema.parse(signedIn.json()).token;
}

/** Signs in to a server of this process, and gives what a signed-in page uses to ask it. */
export async function signInTo(running: RunningServer, home: string): Promise<Ask> {
  const { server, address } = running;
  const token = await signInToken(running, home);
  const headers = { host: new URL(address).host, origin: address, authorization: `Bearer ${token}` };
  return (method, url, payload) => server.inject({ method, url, headers, ...(payload === undefined ? {} : { payload }) });
}
