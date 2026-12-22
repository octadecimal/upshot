/**
 * Every package whose code may be in a built file, with the license it was reviewed under. The build
 * fails for a package that is not here, or whose license changed. Add one in a reviewed pull request.
 */
export const REVIEWED_PACKAGES: ReadonlyMap<string, string> = new Map(Object.entries({
  "@block65/webcrypto-web-push": "MIT",
  "@fastify/ajv-compiler": "MIT",
  "@fastify/deepmerge": "MIT",
  "@fastify/error": "MIT",
  "@fastify/fast-json-stringify-compiler": "MIT",
  "@fastify/forwarded": "MIT",
  "@fastify/merge-json-schemas": "MIT",
  "@fastify/proxy-addr": "MIT",
  "@hookstate/core": "MIT",
  "@hpke/common": "MIT",
  "@hpke/core": "MIT",
  "@pinojs/redact": "MIT",
  "abstract-logging": "MIT",
  "ajv": "MIT",
  "ajv-formats": "MIT",
  "atomic-sleep": "MIT",
  "avvio": "MIT",
  "cookie": "MIT",
  "dequal": "MIT",
  "fast-decode-uri-component": "MIT",
  "fast-deep-equal": "MIT",
  "fast-json-stringify": "MIT",
  "fast-querystring": "MIT",
  "fast-uri": "BSD-3-Clause",
  "fastify": "MIT",
  "fastq": "ISC",
  "find-my-way": "MIT",
  "ipaddr.js": "MIT",
  "json-schema-ref-resolver": "MIT",
  "json-schema-traverse": "MIT",
  "light-my-request": "BSD-3-Clause",
  "marked": "MIT",
  "on-exit-leak-free": "MIT",
  "pino": "MIT",
  "pino-std-serializers": "MIT",
  "process-warning": "MIT",
  "qrcode-generator": "MIT",
  "quick-format-unescaped": "MIT",
  "react": "MIT",
  "react-dom": "MIT",
  "react-router": "MIT",
  "ret": "MIT",
  "reusify": "MIT",
  "rfdc": "MIT",
  "rolldown": "MIT",
  "safe-regex2": "MIT",
  "safe-stable-stringify": "MIT",
  "scheduler": "MIT",
  "secure-json-parse": "BSD-3-Clause",
  "semver": "ISC",
  "set-cookie-parser": "MIT",
  "sonic-boom": "MIT",
  "tailwindcss": "MIT",
  "toad-cache": "MIT",
  "uint8array-extras": "MIT",
  "zod": "MIT",
}));

/** Packages that put code in a built file without being one of its modules: the bundler's helpers and the base styles. */
export const IMPLICIT_PACKAGES: readonly string[] = ["rolldown", "tailwindcss"];

/**
 * A package that states the MIT license in `package.json` and ships no text for it. Its copyright line
 * comes from its `package.json` and Readme, and the standard terms from an MIT package that has them.
 */
export const MIT_WITHOUT_TEXT: ReadonlyMap<string, string> = new Map([
  ["abstract-logging", "Copyright (c) James Sumners"],
  ["qrcode-generator", "Copyright (c) 2009 Kazuhiko Arase"],
]);
export const MIT_TERMS_FROM = "fastify";
