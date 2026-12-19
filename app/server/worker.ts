import { parentPort } from "node:worker_threads";

import { readBuildInfo } from "./build-info/index.ts";

// The snapshot builder will run here. Until then the worker only proves that it starts from the built folder.
parentPort?.postMessage({ build: readBuildInfo(import.meta.dirname).build });
