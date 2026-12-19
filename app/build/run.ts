import { pathToFileURL } from "node:url";
import { join } from "node:path";

import { z } from "zod";

const commandSchema = z.object({ run: z.function({ input: [z.array(z.string())], output: z.promise(z.object({ stdout: z.string(), stderr: z.string(), code: z.number() })) }) });

// Runs a command of the fresh build in `.build/`, as `tools/upshot.mjs` does with `dist/`.
const module: unknown = await import(pathToFileURL(join(import.meta.dirname, "..", ".build", "command.mjs")).href);
const { stdout, stderr, code } = await commandSchema.parse({ ...Object(module) }).run(process.argv.slice(2));
if (stdout !== "") console.log(stdout);
if (stderr !== "") console.error(stderr);
process.exitCode = code;
