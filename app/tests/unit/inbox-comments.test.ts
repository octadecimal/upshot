import assert from "node:assert/strict";
import { test } from "node:test";

import { commentOn, copyWith, DEFAULT, inPlace, type OpenInbox, openInboxIn, paragraph, PC, refusal } from "./inbox-fixture.ts";

const EDITED = { kind: "worktree", id: "e".repeat(64), branch: "edit-sync" } as const;
const OTHER = { kind: "worktree", id: "f".repeat(64), branch: "other" } as const;

/** Sends comments, and reads what became of each by its note. */
function withComments(...comments: ReturnType<typeof commentOn>[]): OpenInbox & { fates: () => Record<string, string> } {
  const open = openInboxIn();
  for (const comment of comments) open.inbox.send(comment, PC, inPlace);
  return {
    ...open,
    fates: () => Object.fromEntries(open.inbox.section().replies.map(({ body, state, outdatedBecause, target }) => [
      String(body.note), [state, outdatedBecause, target.kind === "paragraph" && target.source.kind].filter((part) => part !== undefined).join(" "),
    ])),
  };
}

test("take hands over a comment from any version whose paragraph the folder has, and takes it once", () => {
  const open = withComments(commentOn("One"), commentOn("Two", EDITED), commentOn("Three", EDITED));
  const [first, second] = [open.session(), open.session("codex")];
  const taken = open.inbox.take(first, copyWith(["One", "Two"])).comments;
  assert.deepEqual(taken.map(({ body, pickedUpBy }) => [body.note, pickedUpBy]), [["About One", "claude"], ["About Two", "claude"]]);
  assert.deepEqual(open.inbox.take(second, copyWith(["One", "Two"])).comments, []);
  assert.deepEqual(open.fates(), { "About One": "picked-up default", "About Two": "picked-up worktree", "About Three": "waiting worktree" });
  assert.throws(() => open.inbox.finish(second, taken[0]?.id ?? "", "Not mine"), refusal("not-allowed", "wrong-key"));
  open.inbox.finish(first, taken[0]?.id ?? "", "Changed it.");
  assert.deepEqual(open.inbox.take(second, copyWith(["Three"])).comments.map(({ body }) => body.note), ["About Three"]);
});

test("take follows what became of a comment in its own version, and leaves one that is not known", () => {
  const open = withComments(commentOn("Changed", EDITED), commentOn("Gone", EDITED), commentOn("Unknown", OTHER), commentOn("There"));
  const fates = { Changed: "paragraph-changed", Gone: "version-gone", Unknown: "unknown", There: "there" } as const;
  const copy = copyWith(Object.keys(fates), ({ paragraph: { hash } }) => Object.entries(fates).find(([text]) => paragraph(text).hash === hash)?.[1] ?? "unknown");
  assert.deepEqual(open.inbox.take(open.session(), copy).comments.map(({ body }) => body.note), ["About There"]);
  assert.deepEqual(open.fates(), {
    "About Changed": "outdated paragraph-changed worktree", "About Gone": "outdated version-gone worktree", "About Unknown": "waiting worktree", "About There": "picked-up default",
  });
});

test("of two identical paragraphs, a comment belongs to the one it was written on", () => {
  const open = withComments(commentOn("Same", DEFAULT, 1));
  const agent = open.session();
  assert.deepEqual(open.inbox.take(agent, copyWith(["Same"])).comments, []);
  assert.equal(open.inbox.take(agent, copyWith(["Same", "Same"])).comments.length, 1);
});

test("a comment is saved only where the server finds its paragraph", () => {
  const { inbox } = openInboxIn();
  const request = commentOn("One", EDITED);
  assert.throws(() => inbox.send(request, PC, () => "paragraph-changed"), refusal("conflict", "paragraph-changed"));
  assert.throws(() => inbox.send(request, PC, () => "version-gone"), refusal("conflict", "version-gone"));
  const saved = inbox.send(request, PC, () => ({ source: { ...EDITED, branch: "renamed" }, excerpt: "One" }));
  assert.deepEqual(saved.target, { ...request.target, source: { ...EDITED, branch: "renamed" }, excerpt: "One" });
  assert.equal(inbox.send(request, PC, () => "paragraph-changed").id, request.id, "a repeated send needs no paragraph");
});

test("the server outdates, moves and leaves waiting comments, and never touches one that was taken", () => {
  const open = withComments(commentOn("Taken"), commentOn("Changed"), commentOn("Gone", EDITED), commentOn("Moves", EDITED), commentOn("Stays"));
  open.inbox.take(open.session(), copyWith(["Taken"]));
  const fates = { "About Changed": "paragraph-changed", "About Gone": "version-gone", "About Moves": DEFAULT, "About Stays": "stays" } as const;
  const ofHash = new Map(open.inbox.section().replies.flatMap(({ target, body }) => target.kind === "paragraph" ? [[target.paragraph.hash, body.note]] : []));
  open.inbox.settleComments(({ paragraph }) => Object.entries(fates).find(([note]) => note === ofHash.get(paragraph.hash))?.[1] ?? "version-gone");
  assert.deepEqual(open.fates(), {
    "About Taken": "picked-up default", "About Changed": "outdated paragraph-changed default", "About Gone": "outdated version-gone worktree",
    "About Moves": "waiting default", "About Stays": "waiting default",
  });
});
