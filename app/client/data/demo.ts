import { z } from "zod";

import { sectionSchema } from "../../shared/sections.ts";
import { replaceAll, setProgress } from "./store.ts";

const demoSchema = z.object({ now: z.number(), sections: z.array(sectionSchema) });

/** Fills the store with the invented data beside the page. The event stream of the live server takes its place. */
export async function loadData(): Promise<void> {
  setProgress("loading");
  try {
    const response = await fetch("/demo.json", { signal: AbortSignal.timeout(10_000) });
    const { now, sections } = demoSchema.parse(await response.json());
    replaceAll(sections, now);
  } catch {
    setProgress("failed");
  }
}
