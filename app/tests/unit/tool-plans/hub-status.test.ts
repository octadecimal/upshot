import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { runHubCommand } from "../../../cli/hub/index.ts";
import { planMap } from "../../../server/plan-tools/index.ts";
import { runGitText } from "../../../server/programs/index.ts";
import { commit, git, temporaryFolder, write } from "../git-fixture.ts";

/** A home without a registration, so the sessions are unknown. */
const home = temporaryFolder();
const slice = z.strictObject({ id: z.string(), ref: z.string(), title: z.string(), state: z.string(), source: z.string() });
const plan = z.strictObject({
  name: z.string(), path: z.string(), title: z.string(), state: z.string(), area: z.string().nullable(),
  follows: z.string().nullable(), followsProblem: z.string().nullable(), goal: z.string().nullable(),
  firstChangedAt: z.string().nullable(), lastChangedAt: z.string().nullable(), unconfirmed: z.string().nullable(),
  openSlices: z.array(slice), unreadableSlices: z.number(),
});
const report = z.strictObject({
  version: z.literal(1),
  note: z.string(),
  source: z.strictObject({
    branch: z.string().nullable(), commit: z.string().nullable(), historyFrom: z.string().nullable(),
    behind: z.number().nullable(), behindUnknown: z.string().nullable(),
  }),
  problems: z.number(),
  areas: z.array(z.strictObject({ area: z.string().nullable(), declared: z.boolean(), plans: z.array(plan) })),
  sessions: z.looseObject({}),
  slots: z.looseObject({}),
});

function json(root: string) {
  const result = runHubCommand(["status", "--json"], home, root);
  assert.equal(result.code, 0, result.stderr);
  const data: unknown = JSON.parse(result.stdout);
  return report.parse(data);
}

const text = (root: string) => runHubCommand(["status"], home, root).stdout;
const all = (root: string) => json(root).areas.flatMap((group) => group.plans);
function named(root: string, name: string) {
  const found = all(root).find((one) => one.name === name);
  assert.ok(found, `${name} is listed`);
  return found;
}

function index(names: readonly string[], areas: readonly string[] = []) {
  const list = areas.length === 0 ? "" : `## Areas\n\n${areas.map((area) => `- ${area}`).join("\n")}\n\n`;
  return `# Planning index\n\n${list}| Document |\n| --- |\n${names.map((name) => `| [${name}](plans/${name}) |`).join("\n")}\n`;
}

function planText(title: string, { area, follows, goal, slices = "", state = "active" }: {
  area?: string; follows?: string; goal?: string; slices?: string; state?: string;
} = {}) {
  const header = [`**Status:** ${state}`, ...(area ? [`**Area:** ${area}`] : []), ...(follows ? [`**Follows:** [Before](${follows})`] : [])];
  return `# ${title}\n\n${header.join("\n")}\n\n${goal === undefined ? "" : `**Goal** ${goal}\n\n`}## Slices\n\n${slices}`;
}

const sliceText = (id: string, state: string) => `### Slice ${id}: Part ${id}\n\n- **Status:** ${state}\n\nText.\n\n`;

/** A folder that is a repository on `main` with these files committed. */
function repo(files: Record<string, string>) {
  const root = join(temporaryFolder(), "atlas");
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  commit(root, files);
  return root;
}

function clone(origin: string, ...args: string[]) {
  const root = join(temporaryFolder(), "copy");
  execFileSync("git", ["clone", "-q", "-c", "core.autocrlf=false", ...args, pathToFileURL(origin).href, root], { stdio: "pipe" });
  return root;
}

const simple = () => ({ "docs/plans.md": index(["sync.md"]), "docs/plans/sync.md": planText("Sync", { goal: "Members sync." }) });

void describe("hub status", () => {
  void it("groups plans by the index's areas, keeps follow order and lists each once", () => {
    const names = ["a-next.md", "base.md", "b-next.md", "loose.md", "other.md", "stray.md", "search.md"];
    const root = repo({
      "docs/plans.md": index(names, ["Search", "Sync", "Empty"]),
      "docs/plans/base.md": planText("Base", { area: "Sync" }),
      "docs/plans/b-next.md": planText("B", { area: "Sync", follows: "base.md" }),
      "docs/plans/a-next.md": planText("A", { area: "Sync", follows: "base.md" }),
      "docs/plans/loose.md": planText("Loose"),
      "docs/plans/other.md": planText("Other", { area: "Sync" }),
      "docs/plans/stray.md": planText("Stray", { area: "Billing" }),
      "docs/plans/search.md": planText("Search", { area: "Search" }),
    });
    const groups = json(root).areas.map((group) => [group.area, group.declared, group.plans.map((one) => one.name)]);
    assert.deepEqual(groups, [
      ["Search", true, ["search.md"]],
      ["Sync", true, ["base.md", "a-next.md", "b-next.md", "other.md"]],
      ["Billing", false, ["stray.md"]],
      [null, false, ["loose.md"]],
    ]);
    assert.match(text(root), /^Billing \(not declared in the index\)$/m);
    assert.match(text(root), /^No area$/m);
  });

  void it("shows one unnamed group when the index declares no areas", () => {
    const root = repo({ ...simple(), "docs/plans/sync.md": planText("Sync", { area: "Ignored" }) });
    assert.deepEqual(json(root).areas.map((group) => group.area), [null]);
    assert.doesNotMatch(text(root), /^No area$/m);
  });

  void it("orders a chain that leaves an area and comes back", () => {
    const root = repo({
      "docs/plans.md": index(["a.md", "b.md", "c.md"], ["One", "Two"]),
      "docs/plans/c.md": planText("First", { area: "One" }),
      "docs/plans/b.md": planText("Middle", { area: "Two", follows: "c.md" }),
      "docs/plans/a.md": planText("Last", { area: "One", follows: "b.md" }),
    });
    assert.deepEqual(json(root).areas[0]?.plans.map((one) => one.name), ["c.md", "a.md"]);
  });

  void it("lists a plan that follows a missing plan, and every plan of a cycle, once", () => {
    const root = repo({
      "docs/plans.md": index(["a.md", "b.md", "lost.md", "after.md"]),
      "docs/plans/a.md": planText("A", { follows: "b.md" }),
      "docs/plans/b.md": planText("B", { follows: "a.md" }),
      "docs/plans/after.md": planText("After", { follows: "a.md" }),
      "docs/plans/lost.md": planText("Lost", { follows: "gone.md" }),
    });
    assert.deepEqual(all(root).map((one) => one.name).sort(), ["a.md", "after.md", "b.md", "lost.md"]);
    assert.equal(named(root, "a.md").followsProblem, "cycle");
    assert.equal(named(root, "b.md").followsProblem, "cycle");
    assert.equal(named(root, "after.md").followsProblem, null);
    assert.equal(named(root, "lost.md").followsProblem, "missing");
    assert.match(text(root), /follows gone\.md, which is not a plan here/);
    assert.match(text(root), /follows a\.md, in a loop/);
  });

  void it("puts a plan after the one it follows, also when that one is in a loop", () => {
    const root = repo({
      "docs/plans.md": index(["a-after.md", "a-self-after.md", "b.md", "b-self.md", "c.md"]),
      "docs/plans/a-after.md": planText("After the pair", { follows: "b.md" }),
      "docs/plans/a-self-after.md": planText("After itself", { follows: "b-self.md" }),
      "docs/plans/b.md": planText("B", { follows: "c.md" }),
      "docs/plans/b-self.md": planText("Self", { follows: "b-self.md" }),
      "docs/plans/c.md": planText("C", { follows: "b.md" }),
    });
    const order = all(root).map((one) => one.name);
    assert.equal(order.length, 5);
    assert.ok(order.indexOf("a-after.md") > order.indexOf("b.md"), order.join());
    assert.ok(order.indexOf("a-self-after.md") > order.indexOf("b-self.md"), order.join());
  });

  void it("strips control characters from text taken from files, and keeps them in JSON", () => {
    const bad = "\u001B[31mred\u001B[0m \u001B]0;title\u0007bell\u0007 c1\u009B del\u007F";
    const root = repo({
      "docs/plans.md": index(["sync.md"], [`Area ${bad}`]),
      "docs/plans/sync.md": planText(`Title ${bad}`, { area: `Area ${bad}`, goal: `Goal ${bad}`, slices: `### Slice 1: Head ${bad}\n\n- **Status:** proposed\n` }),
    });
    const shown = text(root);
    assert.equal(/\p{Cc}/u.test(shown.replaceAll("\n", "")), false, JSON.stringify(shown));
    for (const word of ["Area red bell c1 del", "Title red", "goal: Goal red", "Head red"]) assert.ok(shown.includes(word), JSON.stringify(shown));
    assert.ok(named(root, "sync.md").title.includes("\u001B[31m"));
  });

  void it("never drops a plan it cannot read, and shows unknown state as unknown", () => {
    const root = repo({ "docs/plans.md": index(["bare.md", "broken.md", "odd.md"]), "docs/plans/bare.md": "Just text.\n", "docs/plans/odd.md": planText("Odd", { slices: sliceText("1", "someday") }) });
    mkdirSync(join(root, "docs", "plans", "broken.md"));
    assert.equal(named(root, "broken.md").state, "unreadable");
    const bare = named(root, "bare.md");
    assert.deepEqual([bare.state, bare.title, bare.goal], ["unknown", "bare.md", null]);
    assert.equal(named(root, "odd.md").unreadableSlices, 1);
    const shown = text(root);
    assert.match(shown, /broken\.md.*unreadable/);
    assert.match(shown, /1 slice cannot be read/);
    assert.doesNotMatch(shown, /odd\.md[^\n]*\n(?:\s+[^\n]*\n)*?\s+no open slices/);
    assert.match(shown, /no goal line/);
    assert.ok(json(root).problems > 0);
  });

  void it("gives the whole goal in JSON and cuts it to one line in text", () => {
    const goal = "Members can [search](../x.md)\nevery page " + "and more words ".repeat(20) + "end.";
    const root = repo({ ...simple(), "docs/plans/sync.md": planText("Sync", { goal }) });
    const full = named(root, "sync.md").goal ?? "";
    assert.ok(full.startsWith("Members can search every page and more"));
    assert.ok(full.endsWith("end."));
    const line = text(root).split("\n").find((one) => one.includes("goal:")) ?? "";
    assert.ok(line.endsWith("…") && line.length <= 130, line);
  });

  void it("reads a goal only above the first section, outside code", () => {
    const root = repo({ ...simple(), "docs/plans/sync.md": "# Sync\n\n**Status:** active\n\n```\n**Goal** No.\n```\n\n## Slices\n\n**Goal** Not this.\n" });
    assert.equal(named(root, "sync.md").goal, null);
  });

  void it("gives open slices and their Slice 12 states and dates", () => {
    const slices = sliceText("1", "merged in #1") + sliceText("2", "authorized on Dec 1, 2026") + sliceText("3", "proposed") + sliceText("4", "not kept");
    const root = repo({ ...simple(), "docs/plans/sync.md": planText("Sync", { slices }) });
    const found = named(root, "sync.md");
    assert.deepEqual(found.openSlices.map((one) => [one.ref, one.state, one.title]), [["sync/2", "authorized", "Part 2"], ["sync/3", "proposed", "Part 3"]]);
    assert.ok(found.firstChangedAt !== null && found.lastChangedAt !== null);
    assert.equal(found.unconfirmed, null);
    git(root, "commit", "-q", "--allow-empty", "-m", "feat: two\n\nSlice: sync/2");
    assert.equal(named(root, "sync.md").openSlices[0]?.state, "merged, unconfirmed");
  });

  void it("says the branch it read and how far behind the last fetch it is", () => {
    const origin = repo(simple());
    const root = clone(origin);
    assert.deepEqual([json(root).source.branch, json(root).source.behind, json(root).source.historyFrom], ["main", 0, "origin/main"]);
    commit(origin, { "note.txt": "one" });
    commit(origin, { "note.txt": "two" });
    git(root, "fetch", "-q");
    assert.equal(json(root).source.behind, 2);
    assert.match(text(root), /branch main, 2 commits behind origin\/main as last fetched/);
    git(root, "checkout", "-q", "--detach");
    assert.deepEqual([json(root).source.branch, json(root).source.behind], [null, 2]);
    assert.match(text(root), /detached HEAD at [0-9a-f]{8}, 2 commits behind origin\/main/);
  });

  void it("calls behind unknown without a remote, before a fetch and in a shallow clone", () => {
    const local = repo(simple());
    assert.deepEqual([json(local).source.behind, json(local).source.behindUnknown], [null, "there is no remote"]);
    git(local, "remote", "add", "origin", "https://example.invalid/atlas.git");
    assert.equal(json(local).source.behind, null);
    assert.match(json(local).source.behindUnknown ?? "", /never fetched/);
    assert.equal(named(local, "sync.md").firstChangedAt, null);
    assert.equal(named(local, "sync.md").unconfirmed, "default branch history unavailable");

    const origin = repo(simple());
    commit(origin, { "note.txt": "one" });
    const shallow = clone(origin, "--depth", "1");
    assert.deepEqual([json(shallow).source.behind, json(shallow).source.behindUnknown], [null, "this is a shallow clone"]);
    assert.match(text(shallow), /how far behind is unknown: this is a shallow clone/);
    assert.match(text(shallow), /dates unknown/);
  });

  void it("calls behind unknown when the default branch history cannot be read", () => {
    const files = Object.fromEntries(Object.entries(simple()).map(([name, body]) => [`inner/${name}`, body]));
    const root = join(clone(repo(files)), "inner");
    const { source } = json(root);
    assert.deepEqual([source.historyFrom, source.behind, source.behindUnknown], [null, null, "the default branch history cannot be read"]);
  });

  void it("calls behind unknown, with the true reason, when Git fails", () => {
    const root = clone(repo(simple()));
    const failing = (word: string): typeof runGitText => (folder, args, config, options) => {
      if (args.includes(word) && !args.includes("get-url")) throw new Error("Git failed");
      return runGitText(folder, args, config, options);
    };
    for (const [word, reason] of [
      ["--is-shallow-repository", "Git could not tell whether this is a shallow clone"],
      ["remote", "Git could not list the remotes"],
    ] as const) {
      const map = planMap(root, failing(word));
      assert.ok("source" in map);
      assert.deepEqual([map.source.behind, map.source.behindUnknown], [null, reason]);
    }
  });

  void it("works in a folder that is not a repository", () => {
    const root = temporaryFolder();
    write(root, simple());
    assert.deepEqual([json(root).source.branch, json(root).source.commit, json(root).source.behind], [null, null, null]);
  });

  void it("says in text and JSON which sessions it shows, and writes nothing", () => {
    const root = repo(simple());
    const before = git(root, "status", "--porcelain", "--ignored") + readdirSync(join(root, "docs", "plans")).join();
    assert.match(json(root).note, /^Sessions are the ones recorded on this computer\./);
    assert.equal(text(root).split("\n").filter((line) => line.startsWith("Sessions are the ones recorded")).length, 1);
    assert.equal(git(root, "status", "--porcelain", "--ignored") + readdirSync(join(root, "docs", "plans")).join(), before);
  });

  void it("refuses a repository without plans and wrong usage like the other plan commands", () => {
    const empty = temporaryFolder();
    const result = runHubCommand(["status"], home, empty);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /No plans found/);
    for (const args of [[], ["next"], ["status", "sync"], ["status", "--all"]]) {
      const wrong = runHubCommand(args, home, repo(simple()));
      assert.equal(wrong.code, 2, args.join(" "));
      assert.match(wrong.stderr, /upshot hub status \[--json\]/);
    }
  });
});
