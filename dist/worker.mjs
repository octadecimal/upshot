import "./rolldown-runtime.mjs";
import { parentPort } from "node:worker_threads";
import { t as readBuildInfo } from "./build-info.mjs";

// server/worker.ts
parentPort?.postMessage({ build: readBuildInfo(import.meta.dirname).build });

export {  };