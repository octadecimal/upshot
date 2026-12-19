import { DatabaseRefused } from "./database/index.ts";
import { announceEnding, EXIT_CODES, type ExitCode, LAUNCHED } from "./ending/index.ts";
import { startServer } from "./listener/index.ts";
import { codeOf } from "./log/index.ts";

const launched = process.argv[2] === LAUNCHED;

/** Ends the process. It always says how. */
function end(code: ExitCode, reason: string): void {
  if (launched) announceEnding({ code, reason });
  process.exit(code);
}

// The file that runs as the server's own process.
try {
  const running = await startServer({ launched });
  if (running === null) {
    end(EXIT_CODES.alreadyRunning, "already-running");
  } else {
    process.once("uncaughtException", (error) => {
      running.log("crashed", { code: codeOf(error) });
      end(EXIT_CODES.failed, codeOf(error));
    });
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { void running.stop(); });
    end(await running.stopped, "stopped");
  }
} catch (error) {
  end(error instanceof DatabaseRefused ? EXIT_CODES[error.reason] : EXIT_CODES.failed, error instanceof DatabaseRefused ? error.reason : codeOf(error));
}
