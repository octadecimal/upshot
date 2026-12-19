import "./rolldown-runtime.mjs";
import { n as describeBuild, t as readBuildInfo } from "./build-info.mjs";

// cli/index.ts
function run(args, folder = import.meta.dirname) {
	const info = readBuildInfo(folder);
	const [command, subcommand, ...rest] = args;
	if (command === "dashboard" && subcommand === "next" && rest.length === 1 && rest[0] === "--version") return {
		stdout: describeBuild(info),
		stderr: "",
		code: 0
	};
	return {
		stdout: "",
		stderr: `${describeBuild(info)} does not have \`upshot ${args.join(" ")}\`.`,
		code: 2
	};
}

export { run };