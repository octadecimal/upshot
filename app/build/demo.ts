import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Plugin } from "vite";

import type { DemoScenario } from "../demo/index.ts";
import { openDemoCore } from "../server/data/index.ts";
import type { Section } from "../shared/sections.ts";

const FILE = "demo.json";
/** The same in every build, so that equal sources give equal files. */
const RUN = { runId: "00000000-0000-4000-8000-000000000000", build: "000000000000", version: "4.0.0-preview" };

export interface DemoFile {
  /** The moment at which the demo's clock stands still. */
  now: number;
  sections: Section[];
}

/** The invented data of one scenario, as a server would send it to the PC. */
export async function readDemo(scenario: DemoScenario = "busy"): Promise<DemoFile> {
  const home = mkdtempSync(join(tmpdir(), "upshot-demo-"));
  try {
    const core = openDemoCore({ home, scenario, ...RUN });
    const sections = core.sections.list("pc");
    await core.close();
    const now = Math.max(...sections.map(({ changedAt }) => Date.parse(changedAt)));
    return { now, sections };
  } finally {
    rmSync(home, { recursive: true });
  }
}

/** Puts the demo's data beside the page, in a build and on the development page, until the server sends real data. */
export function demoData(): Plugin {
  return {
    name: "upshot-demo",
    configureServer: ({ middlewares }) => {
      middlewares.use(`/${FILE}`, (_request, response, next) => {
        readDemo().then((demo) => { response.setHeader("content-type", "application/json").end(JSON.stringify(demo)); }, next);
      });
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: FILE, source: JSON.stringify(await readDemo()) });
    },
  };
}
