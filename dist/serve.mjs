import "./rolldown-runtime.mjs";
import { E as DatabaseRefused, S as codeOf, n as startServer } from "./listener.mjs";
import { h as announceEnding, m as LAUNCHED, p as EXIT_CODES } from "./programs.mjs";

// server/serve.ts
const launched = process.argv[2] === LAUNCHED;
function end(code, reason) {
	if (launched) announceEnding({
		code,
		reason
	});
	process.exit(code);
}
try {
	const running = await startServer({ launched });
	if (running === null) end(EXIT_CODES.alreadyRunning, "already-running");
	else {
		process.once("uncaughtException", (error) => {
			running.log("crashed", { code: codeOf(error) });
			end(EXIT_CODES.failed, codeOf(error));
		});
		for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
			running.stop();
		});
		end(await running.stopped, "stopped");
	}
} catch (error) {
	end(error instanceof DatabaseRefused ? EXIT_CODES[error.reason] : EXIT_CODES.failed, error instanceof DatabaseRefused ? error.reason : codeOf(error));
}

export {  };