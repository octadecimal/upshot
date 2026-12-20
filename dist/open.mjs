import "./rolldown-runtime.mjs";
import { t as run } from "./cli2.mjs";

// cli/open.ts
const { stderr, code } = await run(["dashboard"]);
process.stderr.write(stderr);
process.exitCode = code;

export {  };