#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = "Usage: render_graphs.mjs <skill-directory> [--combine]";
const MAX_OUTPUT = 10 * 1024 * 1024;

function fail(message, status = 2) {
  console.error(message);
  process.exit(status);
}

export function graphBody(source) {
  const header = /\bdigraph\s+\w+\s*\{/.exec(source);
  if (!header) return "";
  const bodyStart = header.index + header[0].length;
  const bodyEnd = source.lastIndexOf("}");
  if (bodyEnd < bodyStart) return "";
  const inner = source.slice(bodyStart, bodyEnd);
  return inner.replace(/^[ \t]*rankdir[ \t]*=[ \t]*"?\w+"?[ \t]*;?[ \t]*/gm, "").trim();
}

function findBlocks(markdown) {
  const fence = /```dot[ \t]*\r?\n([\s\S]*?)```/g;
  return [...markdown.matchAll(fence)].map((match, position) => {
    const text = match[1].trim();
    const declared = /\bdigraph\s+([^\s{]+)/.exec(text);
    const safe = declared && /^\w+$/.test(declared[1]);
    return { name: safe ? declared[1] : `graph_${position + 1}`, content: text };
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
    return `  subgraph cluster_${index} {\n    label=${JSON.stringify(block.name)};\n${body}\n  }`;
  });
  const head = [`digraph ${base}_combined {`, "  rankdir=TB;", "  compound=true;", "  newrank=true;"];
  return [...head, ...clusters, "}", ""].join("\n");
}

function render(source) {
  const result = runDot(["-Tsvg"], source);
  if (result.error || result.status !== 0) {
    fail(result.stderr || result.error?.message || "dot failed to render a diagram", 1);
  }
  return result.stdout;
}

function main(argv) {
  const requested = argv.find((arg) => !arg.startsWith("--"));
  if (!requested) fail(USAGE);
  const skillDir = path.resolve(requested);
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
    const base = path.basename(skillDir).replaceAll("-", "_");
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
