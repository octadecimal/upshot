import { join } from "node:path";

interface Group {
  name: string;
  test: (id: string) => boolean;
  priority: number;
}

/**
 * Splits packages into files with fixed names, so that every file but React DOM stays under 256 KiB.
 * Each group lists packages, or paths inside one. An earlier group wins. `vendor` gets every other package.
 */
export function groupByPackage(groups: Readonly<Record<string, readonly string[]>>): Group[] {
  const named = Object.entries({ ...groups, vendor: [""] });
  return named.map(([name, paths], index) => ({
    name,
    test: (id) => {
      const [, inside] = /^.*\/node_modules\/(.*)$/.exec(id.replaceAll("\\", "/")) ?? [];
      return inside !== undefined && paths.some((path) => path === "" || inside.startsWith(`${path}/`) || inside === path);
    },
    priority: named.length - index,
  }));
}

/**
 * Splits the app's own code the same way. Each group lists folders or files below `app/`, and the entry file keeps the rest.
 * A group may import only itself and the groups before it, or two files would wait for each other.
 */
export function groupByFolder(groups: Readonly<Record<string, readonly string[]>>): Group[] {
  const app = `${join(import.meta.dirname, "..").replaceAll("\\", "/")}/`;
  return Object.entries(groups).map(([name, paths]) => ({
    name,
    test: (id) => paths.some((path) => id.replaceAll("\\", "/").startsWith(app + path)),
    priority: 1,
  }));
}
