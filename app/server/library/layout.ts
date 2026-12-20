import { existsSync } from "node:fs";
import { dirname, join } from 'node:path';

/** Source, fresh builds and installed builds have different depths below the plugin. */
function findPluginRoot(folder: string): string {
  const parent = dirname(folder);
  if (existsSync(join(folder, 'tools', 'upshot.mjs')) || parent === folder) return folder;
  return findPluginRoot(parent);
}

export const pluginRoot = findPluginRoot(import.meta.dirname);
