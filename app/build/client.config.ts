import { join } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { groupByFolder, groupByPackage } from "./groups.ts";

/** The client build, and the development page that `npm run dev` serves. */
export default defineConfig({
  root: join(import.meta.dirname, "..", "client"),
  base: "/",
  plugins: [tailwindcss()],
  build: {
    target: "es2024",
    minify: false,
    cssMinify: false,
    modulePreload: false,
    rolldownOptions: {
      // React Router marks its files for server rendering, which this app does not use.
      onLog: (level, log, report) => {
        if (log.code !== "MODULE_LEVEL_DIRECTIVE") report(level, log);
      },
      output: {
        comments: false,
        entryFileNames: "app.js",
        chunkFileNames: "[name].js",
        assetFileNames: "[name][extname]",
        codeSplitting: {
          groups: [
            ...groupByPackage({ "react-dom": ["react-dom"], router: ["react-router"] }),
            ...groupByFolder({
              // What every screen uses. `setup.ts` comes along, because it has to run before any schema exists.
              base: [
                "shared/", "client/setup.ts", "client/connection/", "client/data/", "client/frame/", "client/page/", "client/sending/", "client/sign-in/", "client/ui/", "client/zone/",
              ],
              // Insights and Settings are here too, because the entry file would pass 256 KiB with them, and `dist/` has no room for one more file.
              plans: ["client/plans/", "client/plan-reader/", "client/insights/", "client/settings/"],
            }),
          ],
        },
      },
    },
  },
});
