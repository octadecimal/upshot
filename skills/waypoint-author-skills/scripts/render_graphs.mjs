#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = "Usage: render_graphs.mjs <skill-directory> [--combine]";
const MAX_OUTPUT = 10 * 1024 * 1024;

function fail(message) {
  console.error(message);
  process.exit(2);
}

export function graphBody(source) {
  const open = source.indexOf("{");
  const close = source.lastIndexOf("}");
  if (!/digraph\b[^{]*\{/.test(source) || close < open) return "";
  const inner = source.slice(open + 1, close);
  return inner.replace(/^[ \t]*rankdir\s*=\s*"?\w+"?[ \t]*;?[ \t]*/gm, "").trim();
}

function findBlocks(markdown) {
  const fence = /^```dot[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm;
  return [...markdown.matchAll(fence)].map((match, position) => {
    const text = match[1].trim();
    const named = text.match(/\bdigraph\s+("[^"]*"|[\w.]+)/);
    const name = named ? named[1].replace(/"/g, "") : `graph_${position + 1}`;
    return { name, content: text };
  });
}

function runDot(args, input) {
  return spawnSync("dot", args, {
    input,
    encoding: "utf8",
    maxBuffer: MAX_OUTPUT,
  });
}

function combineSource(base, blocks) {
  const clusters = blocks.map((block, index) => {
    const body = graphBody(block.content)
      .split("\n")
      .map((line) => `    ${line}`)
      .join("\n");
    return `  subgraph cluster_${index} {\n    label="${block.name}";\n${body}\n  }`;
  });
  const head = [`digraph ${base}_combined {`, "  rankdir=TB;", "  compound=true;", "  newrank=true;"];
  return [...head, ...clusters, "}", ""].join("\n");
}

function render(source) {
  const result = runDot(["-Tsvg"], source);
  if (result.status !== 0) fail(result.stderr || "dot failed to render a diagram");
  return result.stdout;
}

function main(argv) {
  const skillDir = argv.find((arg) => !arg.startsWith("--"));
  if (!skillDir) fail(USAGE);
  const skillFile = path.join(skillDir, "SKILL.md");
  if (!existsSync(skillFile)) fail(`SKILL.md not found: ${skillFile}`);

  const blocks = findBlocks(readFileSync(skillFile, "utf8"));
  if (blocks.length === 0) {
    console.log(`No dot blocks found in ${skillFile}`);
    return;
  }

  const probe = runDot(["-V"], "");
  if (probe.error || probe.status !== 0) {
    fail("Graphviz 'dot' is required to render diagrams.");
  }

  const outDir = path.join(skillDir, "diagrams");
  mkdirSync(outDir, { recursive: true });

  if (argv.includes("--combine")) {
    const base = path.basename(path.resolve(skillDir)).replaceAll("-", "_");
    const source = combineSource(base, blocks);
    writeFileSync(path.join(outDir, `${base}_combined.dot`), source);
    writeFileSync(path.join(outDir, `${base}_combined.svg`), render(source));
  } else {
    for (const block of blocks) {
      writeFileSync(path.join(outDir, `${block.name}.svg`), render(block.content));
    }
  }
  console.log(`Rendered ${blocks.length} diagram(s) to ${outDir}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
