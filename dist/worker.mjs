import "./rolldown-runtime.mjs";
import { parentPort, workerData } from "node:worker_threads";
import { f as questionSchema, m as workerDataSchema, t as answer, vt as readBuildInfo } from "./builder.mjs";

// server/worker.ts
const send = (message) => {
	parentPort?.postMessage(message);
};
const started = workerDataSchema.safeParse(workerData);
if (started.success) parentPort?.on("message", (message) => {
	const { number, request } = questionSchema.parse(message);
	try {
		send({
			type: "answer",
			number,
			answer: answer(started.data.home, request)
		});
	} catch {
		send({
			type: "failed",
			number
		});
	}
});
send({
	type: "ready",
	build: readBuildInfo(import.meta.dirname).build
});

export {  };