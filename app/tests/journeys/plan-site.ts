import { randomUUID } from "node:crypto";

import { expect, type Locator, mergeTests, type Page } from "@playwright/test";

import { Inbox } from "../../server/inbox/index.ts";
import { readPlan } from "../../server/plans/index.ts";
import type { Reply } from "../../shared/inbox.ts";
import { isSameSource, type PlanDocument, type PlanSource } from "../../shared/plan.ts";
import type { AvailableProject } from "../../shared/project.ts";
import type { DemoServer } from "../unit/demo-server.ts";
import { opened } from "./built-server.ts";
import { test as checked } from "./checks.ts";
import { test as served } from "./demo-site.ts";

/** Each test starts signed in to a server of its own, over the demo's data. */
export const test = mergeTests(served, checked).extend({
  page: async ({ page, demo }, use) => {
    await page.goto(demo.link());
    await opened(page);
    await use(page);
  },
});
const DEFAULT: PlanSource = { kind: "default" };

export function projectNamed({ data: { sections } }: DemoServer, name: string): AvailableProject {
  const found = sections.list("pc").flatMap(({ data }) => "state" in data && data.state === "available" && data.name === name ? [data] : [])[0];
  if (found === undefined) throw new Error(`The demo has no project ${name}.`);
  return found;
}

/** Puts a plan in the demo's project Relay, or changes it, as a scan would. Null takes that version away. */
export function setPlan(demo: DemoServer, name: string, text: string | null, source: PlanSource = DEFAULT): PlanDocument {
  const relay = projectNamed(demo, "Relay");
  const document: PlanDocument = { ...readPlan({ name, text: text ?? "" }, ""), projectId: relay.id, source };
  const { data } = demo;
  const before = data.plan;
  const isThis = (plan: string, one: PlanSource) => plan === name && isSameSource(one, source);
  data.plan = (projectId, plan, one) => {
    if (projectId !== relay.id || !isThis(plan, one)) return before(projectId, plan, one);
    return text === null ? null : document;
  };
  const { title, state, hash, plan } = document;
  const others = relay.planVersions.filter((version) => !isThis(version.plan, version.source));
  const versions = text === null ? others : [...others, { plan, source, title, state, hash }];
  const isDefault = versions.filter((version) => version.source.kind === "default");
  data.sections.set({ name: `project:${relay.id}`, data: { ...relay, planVersions: [...isDefault, ...versions.filter((version) => version.source.kind !== "default")] } });
  return document;
}

export const plan = (body: string, state = "active", title = "Nightly report") => `# ${title}\n\n**Status:** ${state}\n\n${body}\n`;

export function replies({ data: { sections } }: DemoServer): Reply[] {
  const inbox = sections.get("inbox");
  return inbox?.name === "inbox" ? inbox.data.replies : [];
}

/** The words, state and version of each comment on a plan. */
export function commentsOn(demo: DemoServer, name: string): (readonly [state: Reply["state"], version: number, note: string | null])[] {
  return replies(demo).flatMap(({ target, state, version, body }) => target.kind === "paragraph" && target.plan === name ? [[state, version, body.note] as const] : []);
}

/** An agent whose copy of every plan is the newest, so that it takes every comment that waits. */
export function agent(demo: DemoServer) {
  const inbox = new Inbox(demo.data.database, demo.data.now);
  const session = { id: randomUUID(), provider: "codex" as const };
  inbox.addSession(session, `key of ${session.id}`);
  return {
    take: (name: string) => inbox.take(session, { projectId: projectNamed(demo, "Relay").id, plan: name, has: () => true, fateOf: () => "there" }).comments,
    finish: (id: string, result: string) => inbox.finish(session, id, result),
  };
}

/** The address of a plan in the demo's project Relay. */
export function addressOf(demo: DemoServer, name: string, more = ""): string {
  return `${demo.address}/plan?project=${projectNamed(demo, "Relay").id}&plan=${name}${more}`;
}

export async function open(page: Page, demo: DemoServer, name: string, more = ""): Promise<void> {
  await page.goto(addressOf(demo, name, more));
  await expect(page.locator("article")).toBeVisible();
}

/** A part of the plan with its button. */
export function row(page: Page, text: string | RegExp): Locator {
  return page.locator("article [data-paragraph]").filter({ hasText: text });
}

/** The comments, beside the text or in a sheet. */
export function panel(page: Page): Locator {
  return page.getByRole("dialog").or(page.getByRole("complementary", { name: "Comments" }));
}

/** Where a new comment on a paragraph is written. */
export function writing(page: Page): Locator {
  return panel(page).getByRole("textbox", { name: "Write a comment" });
}

/** Opens the comments on a paragraph as a person does: a press on its button, or a tap on it and then the bar. */
export async function openThread(page: Page, text: string): Promise<void> {
  const paragraph = row(page, text);
  const link = paragraph.locator("[data-thread]");
  const isPhone = (page.viewportSize()?.width ?? 0) <= 700;
  if (isPhone && (await link.getAttribute("aria-label"))?.startsWith("Comment on") === true) {
    await paragraph.click();
    await page.getByRole("link", { name: "Comment", exact: true }).click();
  } else {
    await paragraph.hover();
    await link.click();
  }
  await expect(panel(page).getByRole("heading", { name: "Comments on this paragraph" })).toBeVisible();
}

/** Writes a comment on a paragraph and waits until it is there. The comments stay open. */
export async function comment(page: Page, demo: DemoServer, text: string, words: string): Promise<string> {
  await openThread(page, text);
  await writing(page).fill(words);
  await panel(page).getByRole("button", { name: "Send" }).click();
  await expect(panel(page).getByRole("listitem").filter({ hasText: words })).toBeVisible();
  const sent = replies(demo).find(({ body }) => body.note === words);
  if (sent === undefined) throw new Error("The comment is on the page and not in the inbox.");
  return sent.id;
}
