import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { AREA_COLORS, areaOf, lineageOf, readHubColor, writeHubColor } from "../../client/hub/area-model.ts";
import { buildHubSection } from "../../server/builder/index.ts";
import type { HubPlan } from "../../shared/hub.ts";
import { temporaryFolder } from "./git-fixture.ts";
import { planNamed } from "./plans-fixture.ts";

function hubPlan(name: string, extra: Partial<HubPlan> = {}): HubPlan {
  return { ...planNamed(name, name), firstSeenAt: null, unreadableSlices: 0, ...extra };
}

/** A repository without a remote whose `main` holds these files. */
function sectionOf(files: Readonly<Record<string, string>>) {
  const root = temporaryFolder();
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", ...args], { cwd: root, windowsHide: true });
  git("init", "-q", "-b", "main");
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), text, "utf8");
  }
  git("add", "-A");
  git("commit", "-q", "-m", "plans");
  const section = buildHubSection({ id: "b1".repeat(32), name: "Fixture", root });
  assert.equal(section.status, "available");
  return section;
}

const plan = (title: string, header: readonly string[] = []) =>
  [`# ${title}`, "", "**Status:** active", ...header, "", "## Slices", "", "### Slice 1: First", "", "- **Status:** proposed", "", "Text.", ""].join("\n");

const ROWS = ["| Document | Read when |", "| --- | --- |", "| [a](plans/a.md) | Test |", "| [b](plans/b.md) | Test |"];

test("the section carries the declared areas in order, and each plan's area and predecessor", () => {
  const section = sectionOf({
    "docs/plans.md": ["# Planning index", "", "## Areas", "", "- Search", "- Sync", "", "## Search", "", ...ROWS, ""].join("\n"),
    "docs/plans/a.md": plan("Earlier", ["**Area:** Search"]),
    "docs/plans/b.md": plan("Later", ["**Area:** Sync", "**Follows:** [Earlier](a.md)"]),
  });
  assert.deepEqual(section.areas, ["Search", "Sync"]);
  assert.deepEqual(section.plans.map(({ name, area, follows }) => ({ name, area, follows })), [
    { name: "a.md", area: "Search", follows: undefined },
    { name: "b.md", area: "Sync", follows: "a.md" },
  ]);
});

test("a project without declared areas sends none, and keeps what a plan says it follows", () => {
  const section = sectionOf({
    "docs/plans.md": ["# Planning index", "", ...ROWS, ""].join("\n"),
    "docs/plans/a.md": plan("Earlier"),
    "docs/plans/b.md": plan("Later", ["**Follows:** [Earlier](a.md)"]),
  });
  assert.equal(section.areas, undefined);
  assert.equal(section.plans[1]?.follows, "a.md");
});

test("an area takes its color from its place in the list, and a plan without a declared one has none", () => {
  const areas = ["One", "Two"];
  assert.deepEqual(areaOf(hubPlan("a.md", { area: "Two" }), areas), { name: "Two", color: AREA_COLORS[1] });
  assert.deepEqual(areaOf(hubPlan("b.md"), areas), { name: "No area", color: null });
  assert.deepEqual(areaOf(hubPlan("c.md", { area: "Elsewhere" }), areas), { name: "No area", color: null });
});

test("more areas than colors reuse the colors in turn, and keep their names", () => {
  const areas = Array.from({ length: AREA_COLORS.length + 2 }, (_, index) => `Area ${String(index + 1)}`);
  const marks = areas.map((area) => areaOf(hubPlan("a.md", { area }), areas));
  assert.deepEqual(marks.map((mark) => mark.name), areas);
  assert.equal(marks[AREA_COLORS.length]?.color, AREA_COLORS[0]);
  assert.equal(marks[AREA_COLORS.length + 1]?.color, AREA_COLORS[1]);
  assert.equal(new Set(AREA_COLORS).size, AREA_COLORS.length);
});

test("lineage names what a plan follows and what follows it, without changing either plan's state", () => {
  const first = hubPlan("first.md", { title: "First", state: "active" });
  const second = hubPlan("second.md", { title: "Second", follows: "first.md", firstSeenAt: "2026-12-01T00:00:00.000Z" });
  const third = hubPlan("third.md", { title: "Third", follows: "first.md", firstSeenAt: "2026-12-02T00:00:00.000Z" });
  const plans = [first, second, third];

  assert.deepEqual(lineageOf(first, plans), { follows: null, followedBy: [{ name: "third.md", title: "Third" }, { name: "second.md", title: "Second" }] });
  assert.deepEqual(lineageOf(second, plans), { follows: { name: "first.md", title: "First" }, followedBy: [] });
  assert.equal(first.state, "active");
  assert.deepEqual(lineageOf(hubPlan("lost.md", { follows: "gone.md" }), plans).follows, { name: "gone.md", title: null });
});

test("the color choice is type until area is chosen, and survives a browser that refuses storage", () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  assert.equal(readHubColor(storage), "type");
  writeHubColor("area", storage);
  assert.equal(readHubColor(storage), "area");
  // Sign-out removes what starts with "upshot.", so the choice must.
  assert.ok([...values.keys()].every((key) => key.startsWith("upshot.")));
  writeHubColor("type", storage);
  assert.equal(readHubColor(storage), "type");

  const refused = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(readHubColor(refused), "type");
  assert.doesNotThrow(() => { writeHubColor("area", refused); });
});
