import { z } from "zod";

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

/** What `build.json` records about one build. `tests/built_files.py` checks the same file. */
export const buildInfoSchema = z.object({
  build: z.string().regex(/^[0-9a-f]{12}$/),
  version: z.string().min(1),
  ready: z.boolean(),
  source: sha256,
  files: z.record(z.string(), sha256),
});

export type BuildInfo = z.infer<typeof buildInfoSchema>;

export function describeBuild(info: Pick<BuildInfo, "version" | "build" | "ready">): string {
  const preview = info.ready ? "" : ", a preview";
  return `Upshot dashboard ${info.version} (build ${info.build}${preview})`;
}
