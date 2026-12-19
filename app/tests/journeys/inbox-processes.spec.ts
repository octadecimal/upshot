import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { expect } from "@playwright/test";
import { z } from "zod";

import { replySchema } from "../../shared/inbox.ts";
import { signInSchema } from "../../shared/sign-in.ts";
import { openStore } from "../unit/store-fixture.ts";
import { test } from "./built-server.ts";

const askedSchema = z.object({ key: z.string(), question: z.object({ id: z.string(), revision: z.number() }) });

test("the built commands and a running server share one inbox, and the commands work on when it stops @smoke", async ({ installation }) => {
  const { root } = openStore(installation.home).register("Atlas");
  const input = join(installation.home, "question.json");
  writeFileSync(input, JSON.stringify({ text: "Which change wins?", options: [{ label: "Keep the edit" }, { label: "Keep the delete" }] }));
  const inbox = async (...args: string[]) => {
    const { code, stdout, stderr } = await installation.upshot(["inbox", ...args]);
    expect(stderr).toBe("");
    const printed: unknown = JSON.parse(stdout);
    return { code, printed };
  };
  // The question is there before the server, and the server finds it.
  const asked = askedSchema.parse((await inbox("ask", "--provider", "codex", "--folder", root, "--input", input)).printed);
  const link = new URL(await installation.link());
  const post = async (path: string, body: object, token?: string) => {
    const headers = { origin: link.origin, "content-type": "application/json", ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) };
    const response = await fetch(new URL(path, link), { method: "POST", headers, body: JSON.stringify(body) });
    const answer: unknown = await response.json();
    return { status: response.status, answer };
  };
  const { token } = signInSchema.parse((await post("/api/sign-in", { ticket: link.hash.replace("#ticket=", "") })).answer);
  const request = { id: crypto.randomUUID(), target: { kind: "question", questionId: asked.question.id, revision: 1 }, body: { option: "b", note: "A private note" } };
  expect((await post("/api/inbox/send", request)).status).toBe(401);

  // An agent that waits gets the reply that a page sends meanwhile.
  const waiting = inbox("take", "--key", asked.key, "--wait", "60");
  const sent = await post("/api/inbox/send", request, token);
  expect(sent.status).toBe(200);
  expect(replySchema.parse(sent.answer).from).toEqual({ kind: "pc" });
  expect(await waiting).toMatchObject({ code: 0, printed: { result: "taken", replies: [{ id: request.id, quotedFromPerson: { option: { label: "Keep the delete" }, note: "A private note" } }] } });
  expect(await post("/api/inbox/edit", { id: request.id, version: 1, body: { option: "a", note: null } }, token)).toMatchObject({ status: 409, answer: { error: { code: "picked-up" } } });

  await installation.next("stop");
  expect(await inbox("finish", "--key", asked.key, "--id", request.id, "--result", "Kept the delete.")).toMatchObject({ code: 0 });
  expect(await inbox("take", "--key", asked.key)).toMatchObject({ code: 3 });
  const sql = new DatabaseSync(join(installation.home, ".upshot-dashboard", "app", "dashboard.sqlite"), { readOnly: true });
  expect(sql.prepare("SELECT state FROM inbox_replies").all()).toEqual([{ state: "done" }]);
  sql.close();
  const log = installation.file("server.log");
  for (const text of ["Which change", "private note", readFileSync(asked.key, "utf8").trim()]) expect(log).not.toContain(text);
  expect(log).not.toContain("inbox-failed");
});
