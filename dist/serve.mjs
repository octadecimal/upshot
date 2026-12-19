import "./rolldown-runtime.mjs";
import { M as DatabaseRefused, T as codeOf } from "./login.mjs";
import { c as LAUNCHED, l as announceEnding, s as EXIT_CODES } from "./programs.mjs";
import { t as startServer } from "./listener.mjs";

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