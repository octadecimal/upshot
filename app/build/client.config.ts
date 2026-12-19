import { join } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { demoData } from "./demo.ts";
import { groupByPackage } from "./groups.ts";

/** The client build, and the development page that `npm run dev` serves. */
export default defineConfig({
  root: join(import.meta.dirname, "..", "client"),
  base: "/",
  plugins: [tailwindcss(), demoData()],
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
        codeSplitting: { groups: groupByPackage({ "react-dom": ["react-dom"], router: ["react-router"], zod: ["zod"] }) },
      },
    },
  },
});
