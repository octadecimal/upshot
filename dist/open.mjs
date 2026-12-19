import "./rolldown-runtime.mjs";
import { t as run } from "./cli.mjs";

// cli/open.ts
const { stderr, code } = await run(["dashboard", "next"]);
process.stderr.write(stderr);
process.exitCode = code;

export {  };