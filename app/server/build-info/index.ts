import fs from "node:fs";
import { join } from "node:path";

import { type BuildInfo, buildInfoSchema } from "../../shared/build-info.ts";

export function readBuildInfo(folder: string): BuildInfo {
  const record: unknown = JSON.parse(fs.readFileSync(join(folder, "build.json"), "utf8"));
  return buildInfoSchema.parse(record);
}
