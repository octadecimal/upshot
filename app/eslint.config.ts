import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

import { boundaries } from "./build/boundaries.ts";

const OUTBOUND = ["fetch", "WebSocket", "EventSource", "XMLHttpRequest"];
const UNSEEN = [
  { object: "process", property: "getBuiltinModule", message: "Import the module, so that the boundary rule sees it." },
  { object: "process", property: "binding", message: "Import the module, so that the boundary rule sees it." },
];

export default defineConfig(
  globalIgnores([".build/", ".build-partial/", "test-results/"]),
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    plugins: { upshot: { rules: { boundaries } } },
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    // A comment cannot turn a rule off. Change the rule here, in a reviewed pull request.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
    rules: {
      "upshot/boundaries": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", "ts-ignore": true, "ts-nocheck": true, minimumDescriptionLength: 10 },
      ],
    },
  },
  {
    files: ["client/**"],
    extends: [reactHooks.configs.flat["recommended-latest"]],
  },
  {
    files: ["tests/**"],
    rules: {
      // The test runner collects the promise that `test` returns.
      "@typescript-eslint/no-floating-promises": [
        "error",
        { allowForKnownSafeCalls: [{ from: "package", name: ["test", "after"], package: "node:test" }] },
      ],
    },
  },
  {
    files: ["server/**", "cli/**"],
    rules: {
      "no-restricted-globals": ["error", ...OUTBOUND.map((name) => ({ name, message: "The server and commands make no outbound call." }))],
      "no-restricted-properties": [
        "error",
        ...UNSEEN,
        ...["globalThis", "global"].flatMap((object) => OUTBOUND.map((property) => ({ object, property, message: "The server and commands make no outbound call." }))),
      ],
    },
  },
);
