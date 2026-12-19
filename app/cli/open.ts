import { run } from "./index.ts";

// The file that the Start menu entry runs, from the installed copy. Its caller shows what goes wrong.
const { stderr, code } = await run(["dashboard", "next"]);
process.stderr.write(stderr);
process.exitCode = code;
