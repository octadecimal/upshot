import "node:module";
import { execFile, execFileSync, spawn } from "node:child_process";
import { delimiter, dirname, extname, isAbsolute, join, normalize, parse } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { accessSync, constants, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";

// server/ending/index.ts
const LAUNCHED = "--launched";
function readEnding(printed) {
	const [, code, reason] = /^ending (\d+) ([\w.-]{1,60})$/m.exec(printed) ?? [];
	return code === void 0 || reason === void 0 ? null : {
		code: Number(code),
		reason
	};
}

// server/programs/t3.ts
var NotLaunched = class extends Error {};
var T3Unavailable = class extends NotLaunched {
	reason;
	constructor(reason) {
		super(reason === "closed" ? "T3 Code is not running." : "Unsupported installation.");
		this.reason = reason;
	}
};
function isT3Id(value) {
	return value.length <= 1024 && /^[a-zA-Z0-9](?:[a-zA-Z0-9_.:-]|%[a-fA-F0-9]{2})*$/.test(value);
}
function localWindowsPath(path, file = false) {
	if (!/^[a-z]:[\\/]/i.test(path) || /[:\p{Cc}]/u.test(path.slice(2)) || path.split(/[\\/]/).some((part) => /[. ]$/.test(part))) throw new Error("Unsafe local path.");
	const absolute = normalize(path);
	const root = parse(absolute).root;
	if (absolute === root) throw new Error("Expected a folder below a drive.");
	let current = root;
	for (const part of absolute.slice(root.length).split(/[\\/]/)) {
		current = join(current, part);
		const status = lstatSync(current);
		if (!(file && current === absolute ? status.isFile() && status.nlink === 1 : status.isDirectory()) || status.isSymbolicLink() || realpathSync.native(current).toLowerCase() !== current.toLowerCase()) throw new Error("Unsafe local path.");
	}
	return absolute;
}
function t3Installation(env) {
	try {
		const install = join(localWindowsPath(env["LOCALAPPDATA"] ?? ""), "Programs", "t3code");
		const archive = localWindowsPath(join(install, "resources", "server.asar"), true);
		return {
			executable: localWindowsPath(join(install, "T3 Code (Beta).exe"), true),
			entry: join(archive, "apps", "server", "dist", "bin.mjs")
		};
	} catch {
		throw new T3Unavailable("unsupported");
	}
}
function t3Launch({ executable, entry }, home, query, signal, env = process.env) {
	const system = localWindowsPath(env["SystemRoot"] ?? "C:\\Windows");
	const thread = "show" in query ? query.show : "send" in query ? query.send : null;
	if (thread !== null && !isT3Id(thread)) throw new Error("Invalid thread.");
	return {
		command: [
			executable,
			entry,
			"thread",
			..."start" in query ? startArguments(query) : "send" in query ? [
				"send",
				query.send,
				"-",
				"--json"
			] : "list" in query ? [
				"list",
				"--project",
				localWindowsPath(query.list),
				"--json"
			] : [
				"show",
				"--messages",
				query.messages === 6 ? "6" : "0",
				"--json",
				query.show
			]
		],
		folder: dirname(executable),
		signal,
		env: {
			SystemRoot: system,
			ELECTRON_RUN_AS_NODE: "1",
			T3CODE_DESKTOP_CLI_LAUNCHER: "1",
			T3CODE_HOME: localWindowsPath(home)
		},
		..."text" in query ? { input: query.text } : {}
	};
}
function startArguments({ start, title, worktree }) {
	return [
		"start",
		localWindowsPath(start),
		"-",
		"--json",
		`--title=${title}`,
		...worktree === void 0 ? [] : [`--worktree=${worktree}`]
	];
}

// server/programs/find.ts
const ENDINGS = [
	".com",
	".exe",
	".bat",
	".cmd"
];
const SHIM_START = [
	"@ECHO off",
	"GOTO start",
	":find_dp0",
	"SET dp0=%~dp0",
	"EXIT /b",
	":start",
	"SETLOCAL",
	"CALL :find_dp0",
	""
].join("\n");
const NODE_SHIM = [`${SHIM_START}
IF EXIST "%dp0%\\node.exe" (
  SET "_prog=%dp0%\\node.exe"
) ELSE (
  SET "_prog=node"
  SET PATHEXT=%PATHEXT:;.JS;=;%
)

endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\`, "\" %*\n"];
const PROGRAM_SHIM = [`${SHIM_START}"%dp0%\\`, "\"   %*\n"];
function findProgram(name, path, platform = process.platform) {
	for (const folder of (path ?? "").split(delimiter).map((part) => part.replace(/^"(.*)"$/, "$1")).filter(isAbsolute)) {
		if (platform !== "win32") {
			const file = join(folder, name);
			if (mayRun(file)) return {
				command: [file],
				file
			};
			continue;
		}
		const ending = ENDINGS.find((one) => isFile(join(folder, name + one)));
		if (ending === void 0) continue;
		const file = join(folder, name + ending);
		if (ending === ".com" || ending === ".exe") return {
			command: [file],
			file
		};
		return (ending === ".cmd" ? behind(file) : null) ?? { problem: "unsupported-install" };
	}
	return { problem: "not-installed" };
}
function behind(shim) {
	const text = readFileSync(shim, "utf8").replaceAll("\r\n", "\n");
	const [script, program] = [NODE_SHIM, PROGRAM_SHIM].map(([before, after]) => {
		const target = text.startsWith(before) && text.endsWith(after) ? text.slice(before.length, -after.length) : "";
		return /^[^"%\n]+$/.test(target) ? join(dirname(shim), ...target.split("\\")) : void 0;
	});
	if (script !== void 0) return isFile(script) ? {
		command: [process.execPath, script],
		file: script
	} : null;
	if (program === void 0 || !isFile(program)) return null;
	return [".com", ".exe"].includes(extname(program).toLowerCase()) ? {
		command: [program],
		file: program
	} : null;
}
function isFile(path) {
	return statSync(path, { throwIfNoEntry: false })?.isFile() === true;
}
function mayRun(path) {
	try {
		accessSync(path, constants.X_OK);
		return isFile(path);
	} catch {
		return false;
	}
}

// server/programs/index.ts
const OPENER_DEADLINE = 2e3;
const LINGER_LIMIT = 1e3;
const TOOL_DEADLINE = 1e4;
const OUTPUT_LIMIT = 1048576;
const LEAVE_DEADLINE = 2e3;
const isWindows = process.platform === "win32";
function startServerProcess(module, { folder, home }) {
	const child = spawn(process.execPath, [module], {
		cwd: folder,
		env: environment(home),
		detached: true,
		stdio: "ignore",
		windowsHide: true
	});
	let code;
	child.once("exit", (exitCode) => {
		code = exitCode;
	});
	child.once("error", () => {
		code = null;
	});
	child.unref();
	return { exitCode: () => code };
}
function environment(home) {
	return {
		...process.env,
		[isWindows ? "USERPROFILE" : "HOME"]: home
	};
}
function runServer(module, { folder, home }) {
	const { promise, resolve } = Promise.withResolvers();
	const child = spawn(process.execPath, [module, LAUNCHED], {
		cwd: folder,
		env: environment(home),
		stdio: [
			"ignore",
			"pipe",
			"ignore"
		],
		windowsHide: true
	});
	let printed = "";
	let lingering;
	child.stdout.on("data", (part) => {
		printed = (printed + part.toString()).slice(-65536);
		const ending = readEnding(printed);
		if (ending === null || lingering !== void 0) return;
		lingering = setTimeout(() => {
			child.kill("SIGKILL");
			resolve(ending);
		}, LINGER_LIMIT);
	});
	child.once("error", (error) => {
		resolve({
			code: null,
			reason: "code" in error && typeof error.code === "string" ? error.code : error.name
		});
	});
	child.once("exit", (code, signal) => {
		clearTimeout(lingering);
		const finish = () => {
			resolve(readEnding(printed) ?? {
				code,
				reason: signal ?? `exit-${String(code)}`
			});
		};
		child.once("close", finish);
		setTimeout(finish, LINGER_LIMIT).unref();
	});
	return promise;
}
function runRegistryTool(args, folder) {
	return runTool(windowsProgram("reg.exe"), args, folder);
}
function runPython(program, args, folder) {
	return runTool(program, ["-I", ...args], folder);
}
async function runTool(program, args, folder) {
	const { promise, resolve } = Promise.withResolvers();
	const child = spawn(program, args, {
		cwd: folder,
		stdio: [
			"ignore",
			"pipe",
			"ignore"
		],
		windowsHide: true,
		signal: AbortSignal.timeout(TOOL_DEADLINE)
	});
	let printed = "";
	child.stdout.on("data", (part) => {
		printed = (printed + part.toString("latin1")).slice(-65536);
	});
	child.once("error", () => {
		resolve(null);
	});
	child.once("close", resolve);
	return {
		code: await promise,
		printed
	};
}
async function openBrowser(address, folder) {
	const opener = browserOpener(process.platform, process.env);
	if (opener === null) return false;
	const [program, ...args] = opener;
	const child = spawn(program, [...args, address], {
		cwd: folder,
		detached: true,
		stdio: "ignore",
		windowsHide: true
	});
	const opened = await hasNotFailed(child);
	child.unref();
	return opened;
}
async function hasNotFailed(child) {
	const result = Promise.withResolvers();
	const deadline = setTimeout(() => {
		result.resolve(true);
	}, OPENER_DEADLINE);
	child.once("error", () => {
		result.resolve(false);
	});
	child.once("exit", (code) => {
		result.resolve(code === 0);
	});
	const opened = await result.promise;
	clearTimeout(deadline);
	return opened;
}
function browserOpener(platform, env) {
	if (platform === "win32") return [windowsProgram("rundll32.exe", env), "url.dll,FileProtocolHandler"];
	if (platform === "darwin") return ["/usr/bin/open"];
	return env["DISPLAY"] === void 0 && env["WAYLAND_DISPLAY"] === void 0 ? null : ["xdg-open"];
}
function windowsProgram(name, env = process.env) {
	return join(env["SystemRoot"] ?? "C:\\Windows", "System32", name);
}
async function runProgram({ command: [program, ...args], env, folder, signal, input: text, conversation }) {
	if (signal.aborted) return {
		ended: "cut-off",
		code: null,
		output: ""
	};
	const launch = () => spawn(program, args, {
		cwd: folder,
		env,
		detached: !isWindows,
		stdio: [
			"pipe",
			"pipe",
			"ignore"
		],
		windowsHide: true
	});
	let child;
	try {
		child = launch();
	} catch {
		return {
			ended: "not-started",
			code: null,
			output: ""
		};
	}
	const { stdin, stdout } = child;
	const result = Promise.withResolvers();
	const timers = [];
	const parts = [];
	let size = 0;
	let isCut = false;
	const cut = () => {
		if (isCut) return;
		isCut = true;
		endTree(child, folder);
		timers.push(setTimeout(() => {
			stdout.destroy();
		}, LEAVE_DEADLINE));
	};
	signal.addEventListener("abort", cut, { once: true });
	stdout.on("data", (part) => {
		size += part.length;
		if (size > OUTPUT_LIMIT) cut();
		else parts.push(part);
	});
	child.once("error", () => {
		if (child.pid === void 0) result.resolve({
			ended: "not-started",
			code: null,
			output: ""
		});
	});
	child.once("exit", () => {
		timers.push(setTimeout(() => {
			stdout.destroy();
		}, LEAVE_DEADLINE));
	});
	child.once("close", (code) => {
		result.resolve({
			ended: isCut ? "cut-off" : "exited",
			code,
			output: Buffer.concat(parts).toString("utf8")
		});
	});
	stdin.on("error", () => void 0);
	const end = () => {
		stdin.end();
		timers.push(setTimeout(cut, LEAVE_DEADLINE));
	};
	if (conversation === void 0) {
		if (text === void 0) stdin.end();
		else stdin.end(text, "utf8");
	} else {
		const input = {
			send: (text) => {
				stdin.write(text);
			},
			end
		};
		createInterface({ input: stdout }).on("line", (line) => {
			if (!isCut) conversation.hear(line, input);
		});
		input.send(conversation.opening);
	}
	const ended = await result.promise;
	signal.removeEventListener("abort", cut);
	for (const timer of timers) clearTimeout(timer);
	return ended;
}
function endTree(child, folder) {
	const { pid } = child;
	if (pid === void 0) return;
	if (!isWindows) {
		try {
			process.kill(-pid, "SIGKILL");
		} catch {
			child.kill("SIGKILL");
		}
		return;
	}
	const killer = spawn(windowsProgram("taskkill.exe"), [
		"/PID",
		String(pid),
		"/T",
		"/F"
	], {
		cwd: folder,
		stdio: "ignore",
		windowsHide: true
	});
	killer.once("error", () => {
		child.kill();
	});
	killer.once("exit", (code) => {
		if (code !== 0) child.kill();
	});
}
const OFFLINE_GIT = [
	"--no-optional-locks",
	"-c",
	"core.fsmonitor=false",
	"-c",
	"protocol.allow=never",
	"-c",
	"core.pager=cat"
];
const GIT_BUFFER = 33554432;
const GIT_DEADLINE = 3e3;
const GIT_COMMAND_DEADLINE = 6e4;
const GIT_REMOVAL_DEADLINE = 36e5;
function gitEnvironment(repositoryOnly = false) {
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
	env["GIT_NO_LAZY_FETCH"] = "1";
	env["GIT_OPTIONAL_LOCKS"] = "0";
	env["GIT_TERMINAL_PROMPT"] = "0";
	if (repositoryOnly) {
		env["GIT_CONFIG_NOSYSTEM"] = "1";
		env["GIT_CONFIG_GLOBAL"] = "/dev/null";
		env["GIT_ALLOW_PROTOCOL"] = "";
	}
	return env;
}
function gitOptions(input, options) {
	const { maxBuffer = GIT_BUFFER, timeout } = options;
	const limit = options.isCommand === true ? GIT_COMMAND_DEADLINE : GIT_DEADLINE;
	return {
		env: gitEnvironment(options.repositoryOnly),
		...input === void 0 ? {} : { input },
		stdio: [
			input === void 0 ? "ignore" : "pipe",
			"pipe",
			"ignore"
		],
		windowsHide: true,
		maxBuffer,
		killSignal: "SIGKILL",
		timeout: timeout !== void 0 && Number.isFinite(timeout) && timeout > 0 ? Math.min(timeout, limit) : limit
	};
}
function runGitText(root, args, config = [], options = {}) {
	return execFileSync("git", [
		...OFFLINE_GIT,
		...config,
		"-C",
		root,
		...args
	], {
		...gitOptions(void 0, options),
		encoding: "utf8"
	});
}
function runGitWorktreeRemoval(root, checkout, config = []) {
	execFileSync("git", [
		...OFFLINE_GIT,
		...config,
		"-C",
		root,
		"worktree",
		"remove",
		"--",
		checkout
	], {
		env: gitEnvironment(true),
		stdio: [
			"ignore",
			"ignore",
			"pipe"
		],
		windowsHide: true,
		encoding: "utf8",
		maxBuffer: GIT_BUFFER,
		killSignal: "SIGKILL",
		timeout: GIT_REMOVAL_DEADLINE
	});
}
const execFileAsync = promisify(execFile);
async function runGitTextAsync(root, args, options = {}) {
	const { env, maxBuffer, timeout } = gitOptions(void 0, options);
	const { stdout } = await execFileAsync("git", [
		...OFFLINE_GIT,
		"-C",
		root,
		...args
	], {
		env,
		maxBuffer,
		timeout,
		killSignal: "SIGKILL",
		windowsHide: true,
		encoding: "utf8"
	});
	return stdout;
}
function runGitBuffer(root, args, input, config = [], options = {}) {
	return execFileSync("git", [
		...OFFLINE_GIT,
		...config,
		"-C",
		root,
		...args
	], {
		...gitOptions(input, options),
		encoding: "buffer"
	});
}
function gitRegistrationRoot(path) {
	return runGitText(path, ["rev-parse", "--show-toplevel"], [], { maxBuffer: 1048576 });
}

export { NotLaunched, T3Unavailable, browserOpener, findProgram, gitRegistrationRoot, isT3Id, localWindowsPath, openBrowser, runGitBuffer, runGitText, runGitTextAsync, runGitWorktreeRemoval, runProgram, runPython, runRegistryTool, runServer, startServerProcess, t3Installation, t3Launch };