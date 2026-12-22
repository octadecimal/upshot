import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { buildDashboardSnapshot, runDashboard, runSliceBrowser } from "../../../dist/cli.mjs";
import packageManifest from "../../../package.json" with { type: "json" };

const fixture = join(import.meta.dirname, "../../../tests/fixtures");
const now = Date.parse("2026-12-19T12:00:00Z");
const names = ["sample-repo", "slice-browser"];
const entries = names.map(name => ({ id: name, name, path: join(fixture, name) }));

function payloadOf(stdout: string): string {
  const [header] = stdout.split('<script type="module">');
  if (!header?.includes('id="slice-snapshot"')) {
    throw new Error("The standalone command did not emit an HTML snapshot.");
  }
  return createHash("sha256").update(header.replaceAll("\r\n", "\n")).digest("hex");
}

test("installed dashboard snapshots and diagnostics match Slice 19 on every fixture", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "upshot-snapshot-test-"));
  const oldHome = process.env["HOME"];
  const oldProfile = process.env["USERPROFILE"];
  process.env["HOME"] = home;
  process.env["USERPROFILE"] = home;
  t.after(() => {
    if (oldHome === undefined) delete process.env["HOME"];
    else process.env["HOME"] = oldHome;
    if (oldProfile === undefined) delete process.env["USERPROFILE"];
    else process.env["USERPROFILE"] = oldProfile;
    rmSync(home, { recursive: true, force: true });
  });
  const snapshot = buildDashboardSnapshot(entries, { version: 1, projects: [] }, undefined, now);
  const overlay: unknown = JSON.parse(readFileSync(join(fixture, "work-dashboard.json"), "utf8"));
  const views = Object.fromEntries(entries.map(({ name, path }) => [
    name,
    payloadOf(runSliceBrowser(["--project", name], path).stdout),
  ]));
  const errors = await Promise.all([
    runDashboard(["unsupported"]),
    runDashboard(["publish"]),
    runDashboard(["capacity", "bad"]),
    runDashboard(["hooks", "bad"]),
  ]);
  errors.push(runSliceBrowser(["--github-repo", "bad"], entries[0]?.path));
  const actual = JSON.stringify({
    snapshot,
    overlay: buildDashboardSnapshot(entries, overlay, undefined, now),
    views,
    errors,
  }, null, 2) + "\n";
  const expected = readFileSync(join(fixture, "dashboard-slice-19.json"), "utf8")
    .replaceAll("\r\n", "\n")
    .replaceAll(/(?<="upshotVersion": ")[^"]+/g, packageManifest.version);
  assert.equal(actual, expected);
});
