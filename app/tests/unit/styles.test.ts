import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";

import { type BundledPackage, licenseFile, PackageCollector } from "../../build/licenses.ts";
import { REVIEWED_PACKAGES } from "../../build/packages.ts";

const MODULES = join(import.meta.dirname, "..", "..", "node_modules");
const root = mkdtempSync(join(tmpdir(), "upshot-styles-"));
after(() => { rmSync(root, { recursive: true }); });

const UNLISTED = /unlisted-css-pkg \(GPL-3\.0\) is not in build\/packages\.ts/;
const reviewed = new Map([...REVIEWED_PACKAGES, ["listed-css-pkg", "MIT"]]);
let projects = 0;

/** Builds a small client with Vite and Tailwind, as the real one is built, and collects its packages. */
async function packagesOf(files: Readonly<Record<string, string>>): Promise<BundledPackage[]> {
  projects += 1;
  const project = join(root, String(projects));
  const all = {
    "client/index.html": '<script type="module" src="./main.js"></script>',
    "client/main.js": 'import "./styles.css";',
    ...files,
  };
  for (const [name, license] of [["unlisted-css-pkg", "GPL-3.0"], ["listed-css-pkg", "MIT"]] as const) {
    const folder = join(project, "node_modules", name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name, version: "1.0.0", license }));
    writeFileSync(join(folder, "LICENSE"), `The terms of ${name}.`);
    writeFileSync(join(folder, "style.css"), `/*! Copyright ${name}\n   and others */\n.${name} { color: red }\n`);
    writeFileSync(join(folder, "font.woff2"), "x".repeat(9000));
    writeFileSync(join(folder, "plugin.js"), 'export default ({ addUtilities }) => { addUtilities({ ".p": { color: "red" } }); };');
  }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(project, name)), { recursive: true });
    writeFileSync(join(project, name), text);
  }
  symlinkSync(join(MODULES, "tailwindcss"), join(project, "node_modules", "tailwindcss"), "junction");
  const collector = new PackageCollector();
  await build({
    configFile: false,
    root: join(project, "client"),
    logLevel: "silent",
    plugins: [tailwindcss(), collector.clientPlugin()],
    build: { outDir: join(project, "out"), minify: false, cssMinify: false },
  });
  return collector.packages(MODULES, reviewed);
}

const TAILWIND = '@import "tailwindcss" source("./");\n';
const UNLISTED_CLIENTS: readonly [string, Readonly<Record<string, string>>][] = [
  ["a style sheet that Tailwind compiles", { "client/styles.css": `${TAILWIND}@import "unlisted-css-pkg/style.css";` }],
  ["a style sheet without Tailwind", { "client/styles.css": '@import "unlisted-css-pkg/style.css";' }],
  ["a listed package's style sheet", {
    "client/styles.css": '@import "listed-css-pkg/more.css";',
    "node_modules/listed-css-pkg/more.css": '@import "unlisted-css-pkg/style.css";',
  }],
  ["a JavaScript import", { "client/main.js": 'import "unlisted-css-pkg/style.css";' }],
  ["a lazy JavaScript import", { "client/main.js": 'import("unlisted-css-pkg/style.css");' }],
  ["a font in a style sheet", {
    "client/styles.css": '@font-face { font-family: f; src: url("unlisted-css-pkg/font.woff2") }',
  }],
];
for (const [label, files] of UNLISTED_CLIENTS) {
  test(`an unlisted package fails when its styles come through ${label}`, async () => {
    await assert.rejects(packagesOf(files), UNLISTED);
  });
}

test("a Tailwind plugin from a package fails, because the build cannot see its files", async () => {
  await assert.rejects(
    packagesOf({ "client/styles.css": `${TAILWIND}@plugin "listed-css-pkg/plugin.js";\n.a { @apply p; }` }),
    /styles\.css: loads the Tailwind plugin listed-css-pkg\/plugin\.js/,
  );
});

const LISTED_CLIENTS: readonly [string, Readonly<Record<string, string>>][] = [
  ["Tailwind", { "client/styles.css": `${TAILWIND}@import "listed-css-pkg/style.css";` }],
  ["JavaScript", { "client/main.js": 'import "./styles.css"; import "listed-css-pkg/style.css";', "client/styles.css": TAILWIND }],
];
for (const [label, files] of LISTED_CLIENTS) {
  test(`a listed package imported through ${label} keeps its own comments`, async () => {
    const packages = await packagesOf(files);
    const listed = packages.find(({ name }) => name === "listed-css-pkg");
    assert.deepEqual(listed?.comments, ["/*! Copyright listed-css-pkg\n   and others */"]);
    assert.match(licenseFile(packages), /listed-css-pkg 1\.0\.0 \(MIT\)\n\nThe terms of listed-css-pkg\./);
    const tailwind = packages.find(({ name }) => name === "tailwindcss");
    assert.equal(tailwind?.comments.length, 1);
    assert.match(tailwind.comments[0] ?? "", /^\/\*! tailwindcss v/);
  });
}
