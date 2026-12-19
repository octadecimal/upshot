import { DatabaseRefused } from "./database/index.ts";
import { EXIT_CODES } from "./instance/index.ts";
import { startServer } from "./listener/index.ts";
import { codeOf } from "./log/index.ts";

// The file that runs as the server's own process. It always says how it ended.
try {
  const running = await startServer();
  if (running === null) {
    process.exitCode = EXIT_CODES.alreadyRunning;
  } else {
    process.once("uncaughtException", (error) => {
      running.log("crashed", { code: codeOf(error) });
      process.exit(EXIT_CODES.failed);
    });
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { void running.stop(); });
    await running.stopped;
    process.exit(EXIT_CODES.stopped);
  }
} catch (error) {
  process.exit(error instanceof DatabaseRefused ? EXIT_CODES[error.reason] : EXIT_CODES.failed);
}
