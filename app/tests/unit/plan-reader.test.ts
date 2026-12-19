import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { type Comment, commentsOn, placeComments } from "../../client/plan-reader/comments.ts";
import { type DraftPlace, Drafts } from "../../client/plan-reader/drafts.ts";
import { anchorLink, nest, outlineOf, paragraphId, type Part } from "../../client/plan-reader/outline.ts";
import { readPlan } from "../../server/plans/index.ts";
import type { Reply } from "../../shared/inbox.ts";
import { type Block, plainText, type PlanContent, type PlanSource } from "../../shared/plan.ts";

const read = (body: string, name = "sync.md") => readPlan({ name, text: `# Offline sync\n\n**Status:** active\n\n${body}` }, "");
const words = (block: Block) => block.type === "rule" ? "---" : block.type === "table" ? "table" : typeof block.text === "string" ? block.text : plainText(block.text);
const find = ({ blocks }: PlanContent, text: string): Block => {
  const found = blocks.find((block) => words(block) === text);
  assert.ok(found !== undefined, text);
  return found;
};

/** The nesting as text: `ul(a ol3(b) c)`. */
const drawn = (parts: readonly Part[]): string => parts.map((part) => {
  if (part.type === "block") return words(part.block);
  if (part.type === "quote") return `quote(${drawn(part.parts)})`;
  const items = part.items.map(({ block, parts: inside }) => [words(block), drawn(inside)].filter((text) => text !== "").join(" "));
  return `${part.start === null ? "ul" : `ol${String(part.start)}`}(${items.join("; ")})`;
}).join(" ");
const flat = (parts: readonly Part[]): Block[] => parts.flatMap((part) => {
  if (part.type === "block") return [part.block];
  return part.type === "quote" ? flat(part.parts) : part.items.flatMap(({ block, parts: inside }) => [block, ...flat(inside)]);
});

const NESTED: readonly [string, string][] = [
  ["- a\n\n  3. b\n  4. c\n\n     more\n- d\n\nEnd.", "ul(a ol3(b; c more); d) End."],
  ["- a\n\n\n* b", "ul(a) ul(b)"],
  ["> one\n> - two\n>\n>   three\n\nfour", "quote(one ul(two three)) four"],
  ["- a\n\n  > b\n  > - c\n- d", "ul(a quote(b ul(c)); d)"],
  ["- - a\n  - b\n- c", "ul(ul(a; b); c)"],
  ["> > a\n\nb", "quote(quote(a)) b"],
];
for (const [text, expected] of NESTED) {
  test(`blocks nest again as they were written: ${JSON.stringify(text)}`, () => {
    assert.equal(drawn(nest(read(text).blocks.slice(2))), expected);
  });
}

const PLANS = join(import.meta.dirname, "..", "..", "..", "docs", "plans");
const repositoryPlans = readdirSync(PLANS).filter((name) => name.endsWith(".md")).map((name) => readPlan({ name, text: readFileSync(join(PLANS, name), "utf8") }, ""));

test("no block of this repository's plans or of a hostile one is lost, moved or repeated by the nesting", () => {
  const hostile = [">".repeat(5_000) + " x", Array.from({ length: 200 }, (_, depth) => `${"  ".repeat(depth)}- x`).join("\n"), "- > - > - > 1. x\n\ny"].map((text) => read(text));
  assert.ok(repositoryPlans.length > 5);
  for (const { plan, blocks } of [...repositoryPlans, ...hostile]) assert.deepEqual(flat(nest(blocks)), blocks, plan);
});

test("every paragraph of this repository's plans has an ID of its own, which holds none of its words", () => {
  for (const { plan, blocks } of repositoryPlans) {
    const ids = blocks.map(({ paragraph }) => paragraphId(paragraph));
    assert.equal(new Set(ids).size, ids.length, plan);
    for (const id of ids) assert.match(id, /^[0-9a-z]{1,16}$/);
  }
});

const SLICES = read(`## Goal

Text.

#### Deep

## Slices

### Slice 1: Change log

- **Status:** merged in #212
- **Merge:** on green

Adds a log.

### Slice 2: Merge rules

- **Status:** in progress
- **Merge:** after testing
- **Depends on:** Slice 1, carts/3
- **Gates:** A key from the team

#### Done when

- It works.`);

test("the contents list the sections and slices, and no heading skips a level", () => {
  const { entries, levels } = outlineOf(SLICES);
  assert.deepEqual(entries.map(({ title, anchor, slice, isInside }) => [title, anchor, slice?.ref ?? null, isInside]), [
    ["Goal", "goal", null, false], ["Slices", "slices", null, false],
    ["1. Change log", "slice-1-change-log", "sync/1", true], ["2. Merge rules", "slice-2-merge-rules", "sync/2", true],
  ]);
  assert.deepEqual(SLICES.blocks.flatMap((block) => block.type === "heading" ? [levels.get(block)] : []), [1, 2, 3, 2, 3, 3, 4]);
});

test("a slice's header takes over the fields that it shows, and every other field stays in the text", () => {
  const { slices, shown } = outlineOf(SLICES);
  const left = shown.map(words);
  for (const gone of ["Status: merged in #212", "Merge: on green", "Status: in progress", "Merge: after testing", "Depends on: Slice 1, carts/3"]) assert.ok(!left.includes(gone), gone);
  for (const kept of ["Gates: A key from the team", "It works."]) assert.ok(left.includes(kept), kept);
  assert.deepEqual([...slices.values()].map(({ slice, status }) => [slice.ref, status]), [["sync/1", "Merged in #212"], ["sync/2", "In progress"]]);
});

test("a slice that the plan tools cannot read keeps its heading and every field as text", () => {
  const outline = outlineOf(read("## Slices\n\n### Slice 1: Log\n\n- **Status:** in progress\n- **Merge:** when it suits"));
  assert.equal(outline.slices.size, 0);
  assert.deepEqual(outline.shown.map(words), ["Slices", "Slice 1: Log", "Status: in progress", "Merge: when it suits"]);
});

test("the line with the plan's state is left out only when it says nothing more than the mark at the top", () => {
  const shown = (status: string) => outlineOf(readPlan({ name: "sync.md", text: `# Offline sync\n\n**Status:** ${status}\n\nText.` }, "")).shown.map(words);
  assert.deepEqual(shown("active"), ["Text."]);
  assert.deepEqual(shown("active. It waits for a key."), ["Status: active. It waits for a key.", "Text."]);
});

const DEFAULT: PlanSource = { kind: "default" };
const tree = (id: string): PlanSource => ({ kind: "worktree", id: id.repeat(64), branch: "edit" });
const PROJECT = "a".repeat(64);
function comment(block: Block, more: Partial<Comment["target"]> = {}): Comment {
  return {
    id: randomUUID(), version: 1, state: "waiting", from: { kind: "pc" }, delivery: "checkpoint", body: { option: null, note: "A note." },
    sentAt: "2026-12-19T12:00:00.000Z", pickedUpAt: null, pickedUpBy: null, doneAt: null, outdatedAt: null, result: null,
    target: { kind: "paragraph", projectId: PROJECT, plan: "sync.md", source: DEFAULT, paragraph: block.paragraph, excerpt: words(block), ...more },
  };
}

test("a comment shows on its own version, and one whose version is gone shows on the first", () => {
  const block = find(SLICES, "Text.");
  const replies: Reply[] = [
    comment(block), comment(block, { source: tree("b") }), comment(block, { source: tree("c") }), comment(block, { plan: "carts.md" }), comment(block, { projectId: "d".repeat(64) }),
    { ...comment(block), target: { kind: "question", questionId: randomUUID(), revision: 1 } },
  ];
  const versions = [DEFAULT, tree("b")].map((source) => ({ plan: "sync.md", source, title: "", state: null, hash: "e".repeat(64) }));
  const on = (source: PlanSource) => commentsOn(replies, { projectId: PROJECT, plan: "sync.md", source }, versions).map(({ id }) => replies.findIndex((one) => one.id === id));
  assert.deepEqual(on(DEFAULT), [0, 2]);
  assert.deepEqual(on(tree("b")), [1]);
});

test("a comment is beside its paragraph, or at the nearest heading that is left once the text changed", () => {
  const before = read("## Goal\n\nOld.\n\n## Rules\n\n### Conflicts\n\nGone with its heading.\n\n## Rules\n\nSecond place.\n\n## Away\n\nNothing is left.");
  const after = read("## Goal\n\nNew.\n\n## Rules\n\nFirst place.\n\n## Rules\n\nAnother text.");
  const comments = ["Old.", "Gone with its heading.", "Second place.", "Nothing is left.", "Offline sync"].map((text) => comment(find(before, text)));
  const titles = (outline: ReturnType<typeof outlineOf>) => {
    const { beside, near, whole } = placeComments(comments, outline);
    const nameOf = (id: string) => outline.document.blocks.findIndex(({ paragraph }) => paragraphId(paragraph) === id);
    const list = (map: typeof beside) => [...map].map(([id, found]) => [nameOf(id), found.map(({ target }) => target.excerpt)]);
    return { beside: list(beside), near: list(near), whole: whole.map(({ target }) => target.excerpt) };
  };
  const at = (plan: PlanContent, text: string, nth = 0) => plan.blocks.indexOf(plan.blocks.filter((block) => words(block) === text)[nth] ?? find(plan, "missing"));
  assert.deepEqual(titles(outlineOf(before)), {
    beside: ["Old.", "Gone with its heading.", "Second place.", "Nothing is left."].map((text) => [at(before, text), [text]]), near: [], whole: ["Offline sync"],
  });
  assert.deepEqual(titles(outlineOf(after)), {
    beside: [],
    near: [[at(after, "Goal"), ["Old."]], [at(after, "Rules"), ["Gone with its heading."]], [at(after, "Rules", 1), ["Second place."]], [at(after, "Offline sync"), ["Nothing is left."]]],
    whole: ["Offline sync"],
  });
});

test("a comment on a field that the slice's header shows is at that header", () => {
  const outline = outlineOf(SLICES);
  const { near } = placeComments([comment(find(SLICES, "Merge: on green"))], outline);
  assert.deepEqual([...near.keys()], [paragraphId(find(SLICES, "Slice 1: Change log").paragraph)]);
});

test("a link to a heading can never be taken for a sign-in", () => {
  assert.equal(anchorLink("slice-1"), "#slice-1");
  const hostile = anchorLink(`ticket=${"a".repeat(43)}&ticket=b`);
  assert.equal(new URLSearchParams(hostile.slice(1)).get("ticket"), null);
});

function memory(): Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length"> & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => { values.set(name, value); },
    removeItem: (name) => { values.delete(name); },
  };
}
const place: DraftPlace = { projectId: PROJECT, plan: "sync.md", worktree: null, paragraph: "abc" };

test("a draft keeps its text and its ID, under a name that a sign-out deletes", () => {
  const storage = memory();
  const drafts = new Drafts(storage);
  const id = randomUUID();
  drafts.save({ ...place, id, text: "half a thought", version: null, sent: [] });
  assert.ok([...storage.values.keys()].every((name) => name.startsWith("upshot.")));
  const reopened = new Drafts(storage);
  assert.deepEqual(reopened.find(place), { ...place, id, text: "half a thought", version: null, sent: [] });
  assert.equal(reopened.find({ ...place, worktree: "b".repeat(64) }), null);
  assert.equal(reopened.find({ ...place, paragraph: "abd" }), null);
  reopened.delete(place, randomUUID());
  assert.ok(reopened.find(place) !== null, "a later draft in the same place is not deleted with an earlier one");
  reopened.delete(place, id);
  assert.equal(storage.values.size, 0);
});

test("the drafts of a plan are listed, and a damaged one is left out", () => {
  const storage = memory();
  const drafts = new Drafts(storage);
  for (const [paragraph, plan] of [["one", "sync.md"], ["two", "sync.md"], ["one", "carts.md"]] as const) {
    drafts.save({ ...place, plan, paragraph, id: randomUUID(), text: `${plan} ${paragraph}`, version: null, sent: [] });
  }
  const [name = ""] = storage.values.keys();
  storage.setItem(`${name}x`, "{");
  storage.setItem("upshot.sign-in", "a token");
  assert.deepEqual(drafts.listOf(place).map(({ text }) => text), ["sync.md one", "sync.md two"]);
});

test("everyone who shows drafts hears of a change, and a full browser costs no text on the page", () => {
  const storage = memory();
  const drafts = new Drafts(storage);
  let heard = 0;
  const stop = drafts.subscribe(() => { heard += 1; });
  const draft = { ...place, id: randomUUID(), text: "a", version: null, sent: [] };
  drafts.save(draft);
  assert.equal(heard, 1);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(drafts.save({ ...draft, text: "ab" }), false);
  stop();
  drafts.delete(place, draft.id);
  assert.equal(heard, 1);
});
