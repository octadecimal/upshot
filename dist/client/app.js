import { n as __toESM } from "./rolldown-runtime.js";
import { _ as config, a as discriminatedUnion, c as literal, d as strictObject, f as string, g as uuid, h as url, i as boolean, l as number, m as union, n as _enum, o as int, p as templateLiteral, r as array, s as lazy, t as datetime, u as object } from "./zod.js";
import { n as require_react, t as require_client } from "./react-dom.js";
import { a as Navigate, c as useLocation, d as Action, i as useSearchParams, l as useNavigate, n as ScrollRestoration, o as Outlet, r as createBrowserRouter, s as RouterProvider, t as Link, u as useNavigationType } from "./router.js";
import { n as hookstate, r as useHookstate, t as require_jsx_runtime } from "./vendor.js";
// client/setup.ts
config({ jitless: true });
// client/page/index.ts
var import_react = __toESM(require_react(), 1);
var import_client = require_client();
var PAGE = {
	build: fact("upshot-build"),
	isPhoneListener: fact("upshot-listener") === "phone"
};
var WORKER = "/sw.js";
var LONGEST_UPDATE = 1e4;
function fact(name) {
	const text = document.querySelector(`meta[name="${name}"]`)?.content ?? "";
	return text === "" || text.startsWith("{{") ? null : text;
}
function installWorker() {
	if (!PAGE.isPhoneListener || !("serviceWorker" in navigator)) return;
	navigator.serviceWorker.register(WORKER, { updateViaCache: "none" }).catch(() => void 0);
}
async function loadNewVersion() {
	if (PAGE.isPhoneListener && "serviceWorker" in navigator) await Promise.race([updateWorker().catch(() => void 0), new Promise((resolve) => {
		setTimeout(resolve, LONGEST_UPDATE);
	})]);
	location.reload();
}
async function updateWorker() {
	const registration = await navigator.serviceWorker.getRegistration(WORKER);
	await registration?.update();
	const worker = registration?.installing ?? registration?.waiting;
	if (worker === void 0 || worker === null) return;
	await new Promise((resolve) => {
		const look = () => {
			if (worker.state === "activated" || worker.state === "redundant") resolve();
		};
		worker.addEventListener("statechange", look);
		look();
	});
}
// shared/values.ts
var timeSchema = datetime();
var countSchema = int().nonnegative();
var hashSchema = string().regex(/^[0-9a-f]{64}$/);
var planNameSchema = string().max(200).regex(/^[^\\/\p{Cc}]+\.md$/u);
var sliceRefSchema = string().max(300).regex(/^[^\s\\/]+\/[^\s\\/]+$/);
var tokenSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/);
var providerSchema = _enum([
	"claude",
	"codex",
	"antigravity",
	"other"
]);
function lineSchema(longest) {
	return string().trim().min(1).max(longest).regex(/^\P{Cc}*$/u);
}
function textSchema(longest) {
	return string().trim().min(1).max(longest).regex(/^(?:\P{Cc}|[\t\n\r])*$/u);
}
// shared/plan.ts
var planStateSchema = _enum([
	"proposed",
	"active",
	"complete",
	"superseded"
]);
var sliceStateSchema = _enum([
	"proposed",
	"authorized",
	"in progress",
	"merged",
	"not kept",
	"superseded"
]);
var planSourceSchema = discriminatedUnion("kind", [object({ kind: literal("default") }), object({
	kind: literal("worktree"),
	id: hashSchema,
	branch: string().nullable()
})]);
function isSameSource(a, b) {
	return a.kind === "worktree" ? b.kind === "worktree" && a.id === b.id : b.kind === "default";
}
var planVersionSchema = object({
	plan: planNameSchema,
	source: planSourceSchema,
	title: string(),
	state: planStateSchema.nullable(),
	hash: hashSchema
});
function findVersion(versions, plan, worktreeId) {
	const ofPlan = versions.filter((version) => version.plan === plan);
	return worktreeId === null ? ofPlan[0] : ofPlan.find(({ source }) => source.kind === "worktree" && source.id === worktreeId);
}
var paragraphSchema = object({
	headings: array(string()).max(6),
	heading: countSchema,
	hash: hashSchema,
	copy: countSchema
});
function paragraphKey({ headings, heading, hash, copy }) {
	return JSON.stringify([
		headings,
		heading,
		hash,
		copy
	]);
}
var linkTargetSchema = discriminatedUnion("to", [
	object({
		to: literal("web"),
		url: url({ protocol: /^https$/ }),
		host: string()
	}),
	object({
		to: literal("plan"),
		plan: planNameSchema,
		anchor: string().nullable()
	}),
	object({
		to: literal("file"),
		name: string()
	}),
	object({ to: literal("nowhere") })
]);
var inlineSchema = lazy(() => discriminatedUnion("type", [
	object({
		type: _enum([
			"text",
			"code",
			"image"
		]),
		text: string()
	}),
	object({ type: literal("break") }),
	object({
		type: _enum([
			"strong",
			"emphasis",
			"deleted"
		]),
		children: array(inlineSchema)
	}),
	object({
		type: literal("link"),
		target: linkTargetSchema,
		children: array(inlineSchema)
	})
]));
var place = {
	paragraph: paragraphSchema,
	depth: countSchema,
	quote: countSchema
};
var cellsSchema = array(array(inlineSchema));
var blockSchema = discriminatedUnion("type", [
	object({
		...place,
		type: literal("heading"),
		level: int().min(1).max(6),
		anchor: string(),
		slice: sliceRefSchema.nullable(),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("paragraph"),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("item"),
		number: countSchema.nullable(),
		first: boolean(),
		checked: boolean().nullable(),
		text: array(inlineSchema)
	}),
	object({
		...place,
		type: literal("code"),
		language: string().nullable(),
		text: string()
	}),
	object({
		...place,
		type: literal("table"),
		align: array(_enum([
			"left",
			"center",
			"right"
		]).nullable()),
		header: cellsSchema,
		rows: array(cellsSchema)
	}),
	object({
		...place,
		type: literal("html"),
		text: string()
	}),
	object({
		...place,
		type: literal("rule")
	})
]);
var planSliceSchema = object({
	id: string(),
	ref: sliceRefSchema,
	title: string(),
	state: sliceStateSchema,
	authorizedOn: string().nullable(),
	merge: _enum(["on green", "after testing"]).nullable(),
	gates: string().nullable(),
	anchor: string(),
	dependsOn: array(string())
});
var planContentSchema = object({
	...planVersionSchema.omit({ source: true }).shape,
	blocks: array(blockSchema),
	slices: array(planSliceSchema)
});
var planDocumentSchema = object({
	...planContentSchema.shape,
	projectId: hashSchema,
	source: planSourceSchema
});
strictObject({
	project: hashSchema,
	plan: planNameSchema,
	worktree: hashSchema.optional()
});
function plainText(nodes) {
	return nodes.map((node) => "children" in node ? plainText(node.children) : node.type === "break" ? " " : node.text).join("").trim();
}
var planReadSchema = object({
	projectId: hashSchema,
	plan: planNameSchema,
	hash: hashSchema,
	readAt: timeSchema
});
// shared/inbox.ts
var idSchema = uuid();
var optionSchema = object({
	id: lineSchema(40),
	label: lineSchema(120),
	effect: textSchema(400).nullable(),
	suggested: boolean()
});
var questionTextSchema = object({
	text: textSchema(500),
	detail: textSchema(2e3).nullable(),
	options: array(optionSchema).max(6).refine((options) => new Set(options.map(({ id }) => id)).size === options.length, "Give each option its own id."),
	allowText: boolean()
});
var questionSchema = object({
	id: idSchema,
	projectId: hashSchema,
	plan: planNameSchema.nullable(),
	sliceRef: sliceRefSchema.nullable(),
	provider: providerSchema,
	...questionTextSchema.shape,
	revision: int().positive(),
	previous: object({
		text: textSchema(500),
		reason: textSchema(400).nullable(),
		changedAt: timeSchema
	}).nullable(),
	askedAt: timeSchema,
	answerIn: _enum(["dashboard", "chat"]),
	state: _enum([
		"open",
		"answered",
		"withdrawn",
		"dismissed"
	]),
	closedAt: timeSchema.optional()
});
var replyBodySchema = object({
	option: lineSchema(40).nullable(),
	note: textSchema(4e3).nullable()
}).refine(({ option, note }) => option !== null || note !== null, "Choose an option or write a note.");
var replyTargetSchema = discriminatedUnion("kind", [object({
	kind: literal("question"),
	questionId: idSchema,
	revision: int().positive()
}), object({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema,
	excerpt: string().max(400)
})]);
var outdatedReasonSchema = _enum([
	"question-changed",
	"answered-in-chat",
	"withdrawn",
	"dismissed",
	"paragraph-changed",
	"version-gone"
]);
var replySchema = object({
	id: idSchema,
	target: replyTargetSchema,
	body: replyBodySchema,
	optionLabel: lineSchema(120).optional(),
	version: int().positive(),
	state: _enum([
		"waiting",
		"picked-up",
		"done",
		"outdated"
	]),
	from: discriminatedUnion("kind", [object({ kind: literal("pc") }), object({
		kind: literal("device"),
		name: lineSchema(60)
	})]),
	delivery: literal("checkpoint"),
	sentAt: timeSchema,
	pickedUpAt: timeSchema.nullable(),
	pickedUpBy: providerSchema.nullable(),
	doneAt: timeSchema.nullable(),
	outdatedAt: timeSchema.nullable(),
	outdatedBecause: outdatedReasonSchema.optional(),
	result: lineSchema(400).nullable()
});
var inboxSectionSchema = object({
	questions: array(questionSchema),
	replies: array(replySchema),
	readPlans: array(planReadSchema)
});
var CLOSED_BY_PERSON = "Closed by you";
var NO_RESULT_AFTER = 72e5;
function hasNoResult({ state, pickedUpAt }, now) {
	return state === "picked-up" && pickedUpAt !== null && now - Date.parse(pickedUpAt) > NO_RESULT_AFTER;
}
var paragraphPlaceSchema = strictObject({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema
});
strictObject({
	id: idSchema,
	target: discriminatedUnion("kind", [strictObject({
		kind: literal("question"),
		questionId: idSchema,
		revision: int().positive()
	}), paragraphPlaceSchema]),
	body: replyBodySchema
});
strictObject({
	id: idSchema,
	version: int().positive(),
	body: replyBodySchema
});
var closeRequestSchema = strictObject({ id: idSchema });
var dismissRequestSchema = strictObject({ questionId: idSchema });
planReadSchema.omit({ readAt: true }).strict();
_enum([
	"picked-up",
	"edited",
	"question-changed",
	"question-closed",
	"already-replied",
	"outdated",
	"finished",
	"paragraph-changed",
	"version-gone",
	"plan-changed",
	"chat-only",
	"invalid-body",
	"too-early",
	"not-found",
	"disk-full",
	"busy"
]);
// shared/project.ts
var time = timeSchema.nullable();
var line = string().nullable();
var taskStateSchema = _enum([
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
]);
var taskSchema = object({
	id: tokenSchema,
	title: string(),
	role: _enum([
		"Planning",
		"Implementation",
		"Review",
		"Session"
	]),
	source: _enum([
		"t3",
		"claude-hook",
		"antigravity-hook",
		"codex-hook"
	]).nullable(),
	sliceRef: sliceRefSchema.nullable(),
	state: taskStateSchema,
	active: boolean(),
	evidence: _enum([
		"current",
		"stale",
		"unverified"
	]),
	reportedAt: time,
	note: line,
	noteAt: time,
	quietSince: time,
	startedAt: time,
	endedAt: time,
	prOpenedAt: time,
	ciGreenAt: time,
	harness: line,
	model: line,
	subscription: line,
	rationale: line,
	learning: object({
		summary: string(),
		detail: line
	}).nullable(),
	poolIds: array(string())
});
var sliceSchema = object({
	...planSliceSchema.shape,
	plan: planNameSchema,
	summary: string(),
	dependsOn: array(object({
		text: string(),
		resolved: boolean(),
		target: sliceRefSchema.nullable()
	})),
	url: url().nullable(),
	prs: array(object({
		number: countSchema,
		url: url().nullable()
	})),
	ready: boolean(),
	authorizedAt: time,
	startedAt: time,
	mergedAt: time,
	mergePr: countSchema.nullable()
});
var planSchema = object({
	name: planNameSchema,
	title: string(),
	state: planStateSchema.nullable(),
	startedAt: time,
	completedAt: time
});
var graphSchema = object({
	columns: array(array(sliceRefSchema)),
	independent: array(sliceRefSchema),
	edges: array(object({
		from: sliceRefSchema,
		to: sliceRefSchema,
		resolved: boolean()
	})),
	cycles: array(array(sliceRefSchema))
});
var milestoneSchema = object({
	kind: _enum([
		"pr-opened",
		"ci-green",
		"pr-merged",
		"plan-finished"
	]),
	at: timeSchema,
	plan: planNameSchema.nullable(),
	sliceRef: sliceRefSchema.nullable(),
	prNumber: countSchema.nullable(),
	label: string()
});
var worktreeSchema = object({
	id: hashSchema,
	label: string(),
	branch: line,
	head: line,
	detached: boolean(),
	locked: boolean(),
	prunable: boolean(),
	dirty: boolean().nullable(),
	ahead: countSchema.nullable(),
	behind: countSchema.nullable()
});
var coverage = _enum([
	"available",
	"partial",
	"stale",
	"unavailable"
]);
var sourcesSchema = object({
	plans: coverage,
	noPlans: boolean(),
	assignments: coverage,
	worktrees: coverage,
	assignmentsObservedAt: time,
	plansRef: line,
	plansBehindRef: line,
	plansCheckoutBehind: countSchema.nullable(),
	worktreesTotal: countSchema.nullable()
});
var activeCountSchema = object({
	coverage: _enum(["complete", "incomplete"]),
	verified: countSchema
});
var progressSchema = object({
	completed: countSchema,
	total: countSchema,
	inProgress: countSchema
});
var identity = {
	id: hashSchema,
	name: string()
};
var projectSectionSchema = discriminatedUnion("state", [object({
	...identity,
	state: literal("available"),
	progress: progressSchema.nullable(),
	activeCount: activeCountSchema,
	decision: object({
		title: string(),
		detail: line,
		checklist: array(string())
	}).nullable(),
	sources: sourcesSchema,
	plans: array(planSchema),
	planVersions: array(planVersionSchema),
	slices: array(sliceSchema),
	problems: array(string()),
	graph: graphSchema,
	tasks: array(taskSchema),
	milestones: array(milestoneSchema),
	worktrees: array(worktreeSchema),
	poolIds: array(string())
}), object({
	...identity,
	state: literal("unavailable"),
	reason: _enum(["invalid-data", "no-answer"])
})]);
var overviewSectionSchema = object({
	projects: array(object({
		...identity,
		state: _enum(["available", "unavailable"]),
		progress: progressSchema.nullable(),
		activeCount: activeCountSchema
	})),
	activeCount: activeCountSchema
});
// shared/quota.ts
var quotaWindowSchema = object({
	window: string().nullable(),
	remaining: number().nullable(),
	reserved: number().nullable(),
	available: number().nullable(),
	unit: string().nullable(),
	observedAt: timeSchema.nullable(),
	resetAt: timeSchema.nullable(),
	stale: boolean()
});
var WINDOWS = new Map([
	["five_hour", "session"],
	["300 min", "session"],
	["seven_day", "week"],
	["10080 min", "week"],
	["weekly", "week"]
]);
function windowName(window) {
	return window === null ? "limit" : WINDOWS.get(window) ?? window;
}
var quotaPoolSchema = object({
	id: string(),
	provider: providerSchema,
	name: string().nullable(),
	subscription: string().nullable(),
	windows: array(quotaWindowSchema)
});
function bindingWindow({ windows }) {
	return windows.filter(({ remaining }) => remaining !== null).sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0] ?? null;
}
var readerProviderSchema = _enum([
	"codex",
	"claude",
	"antigravity"
]);
readerProviderSchema.options;
var readerProblemSchema = _enum([
	"not-installed",
	"unsupported-install",
	"unknown-version",
	"old-version",
	"signed-out",
	"no-subscription",
	"too-slow",
	"failed",
	"unknown-reply",
	"spent",
	"unproven"
]);
var quotaReaderSchema = object({
	provider: readerProviderSchema,
	state: _enum([
		"off",
		"on",
		"stopped"
	]),
	problem: readerProblemSchema.nullable(),
	needs: string().nullable(),
	triedAt: timeSchema.nullable(),
	readAt: timeSchema.nullable()
});
var quotaSectionSchema = object({
	coverage: _enum([
		"available",
		"partial",
		"unavailable"
	]),
	pools: array(quotaPoolSchema),
	readers: array(quotaReaderSchema).optional()
});
var scopeSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/);
strictObject({
	provider: readerProviderSchema,
	scope: scopeSchema.optional(),
	canSpendCredits: boolean().optional()
}).refine(({ provider, canSpendCredits }) => provider === "claude" || canSpendCredits === void 0);
strictObject({ provider: readerProviderSchema });
object({ readers: array(object({
	...quotaReaderSchema.shape,
	scope: string().nullable(),
	scopes: array(string()),
	credits: object({
		canSpend: boolean(),
		at: timeSchema,
		until: timeSchema
	}).nullable()
})) });
function poolState({ windows }) {
	const known = windows.filter((window) => !window.stale && leftOf(window) !== null).sort((a, b) => (leftOf(a) ?? 0) - (leftOf(b) ?? 0));
	const empty = known.filter((window) => leftOf(window) === 0).sort((a, b) => (b.resetAt ?? "").localeCompare(a.resetAt ?? ""));
	if (empty[0] !== void 0) return {
		state: "empty",
		window: empty[0]
	};
	const stale = windows.find((window) => window.stale);
	if (stale !== void 0) return {
		state: "stale",
		window: stale
	};
	const missing = windows.find((window) => leftOf(window) === null);
	if (missing !== void 0 || known[0] === void 0) return {
		state: "missing",
		window: missing ?? null
	};
	return {
		state: "available",
		window: known[0]
	};
}
function leftOf({ available, remaining }) {
	return available ?? remaining;
}
var PROGRAMS = {
	codex: "Codex",
	claude: "Claude Code",
	antigravity: "The Antigravity CLI"
};
function describeReaderProblem({ provider, problem, needs }) {
	const program = PROGRAMS[provider];
	switch (problem) {
		case "not-installed": return `${program} was not found on this PC's search path.`;
		case "unsupported-install": return `${program} is installed in a way that Upshot cannot start without a shell.`;
		case "unknown-version": return `${program} gave no version that Upshot can read, so it was not asked.`;
		case "old-version": return `${program} needs version ${needs ?? "unknown"} or later. Update it, then turn the reader on again.`;
		case "signed-out": return `${program} is not signed in.`;
		case "no-subscription": return `${program} is signed in without a subscription, so it has no limits to read.`;
		case "too-slow": return `${program} took too long and was ended.`;
		case "failed": return `${program} ended with an error. It may need a new sign-in.`;
		case "unknown-reply": return `${program} gave a reply in a form that Upshot does not know, so nothing was read from it.`;
		case "spent": return `${program} used the model to answer, which costs quota or money. The reader turned itself off.`;
		case "unproven": return `${program} did not show that its answer was free. The reader turned itself off.`;
	}
}
// shared/server.ts
var serverSectionSchema = object({
	runId: uuid(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean(),
	startedAt: timeSchema
});
var devicesSectionSchema = object({ devices: array(object({
	id: hashSchema,
	name: lineSchema(60),
	kind: _enum([
		"phone",
		"tablet",
		"computer"
	]),
	pairedAt: timeSchema,
	seenAt: timeSchema.nullable()
})) });
// shared/sections.ts
var envelope = {
	revision: int().positive(),
	changedAt: timeSchema,
	stale: object({
		since: timeSchema,
		reason: _enum([
			"timeout",
			"crash",
			"error"
		])
	}).nullable()
};
var sectionSchema = union([
	object({
		...envelope,
		name: templateLiteral(["project:", string().regex(/^[0-9a-f]{64}$/)]),
		data: projectSectionSchema
	}),
	object({
		...envelope,
		name: literal("overview"),
		data: overviewSectionSchema
	}),
	object({
		...envelope,
		name: literal("quota"),
		data: quotaSectionSchema
	}),
	object({
		...envelope,
		name: literal("inbox"),
		data: inboxSectionSchema
	}),
	object({
		...envelope,
		name: literal("devices"),
		data: devicesSectionSchema
	}),
	object({
		...envelope,
		name: literal("server"),
		data: serverSectionSchema
	})
]);
var streamEventSchema = discriminatedUnion("event", [
	object({
		event: literal("hello"),
		runId: uuid(),
		build: string(),
		now: timeSchema,
		isDemo: boolean()
	}),
	object({
		event: literal("section"),
		section: sectionSchema
	}),
	object({ event: literal("ready") }),
	object({ event: literal("heartbeat") })
]);
// shared/sign-in.ts
var randomTextSchema = string().regex(/^[A-Za-z0-9_-]{43}$/);
var base64url = string().regex(/^[A-Za-z0-9_-]{1,512}$/);
var TICKET_NAME = "ticket";
strictObject({ challenge: randomTextSchema });
var proofSchema = object({
	run: uuid(),
	signature: base64url
});
function proofText(address, run, challenge) {
	return `upshot dashboard proof 1\n${address}\n${run}\n${challenge}`;
}
strictObject({ ticket: randomTextSchema });
var signInSchema = object({
	token: randomTextSchema,
	publicKey: base64url
});
object({
	build: string(),
	version: string(),
	ready: boolean()
});
var problemSchema = object({ error: object({
	code: string(),
	message: string()
}) });
// client/connection/index.ts
var SAVED = "upshot.";
var SIGN_IN = `${SAVED}sign-in`;
var DEADLINE = 1e4;
var ConnectionProblem = class extends Error {
	reason;
	code;
	constructor(reason, code = reason, message = "The dashboard's server could not be used.") {
		super(message);
		this.reason = reason;
		this.code = code;
	}
};
function takeTicket() {
	const ticket = new URLSearchParams(location.hash.slice(1)).get(TICKET_NAME);
	if (ticket === null) return null;
	history.replaceState(null, "", location.pathname + location.search);
	return randomTextSchema.safeParse(ticket).data ?? null;
}
async function signIn(ticket) {
	const answer = signInSchema.parse(await readAnswer(await send("POST", "/api/sign-in", {
		body: { ticket },
		deadline: AbortSignal.timeout(DEADLINE)
	})));
	localStorage.setItem(SIGN_IN, JSON.stringify(answer));
}
function isSignedIn() {
	return savedSignIn() !== null;
}
function onSignInChange(changed) {
	const listen = (event) => {
		if (event.key === SIGN_IN || event.key === null) changed();
	};
	addEventListener("storage", listen);
	return () => {
		removeEventListener("storage", listen);
	};
}
async function signOut() {
	try {
		await ask("POST", "/api/sign-out", object({}), {});
	} catch {}
	deleteSaved();
}
var tellTrouble = () => void 0;
function onTrouble(listener) {
	tellTrouble = listener;
}
async function ask(method, path, schema, body) {
	try {
		const answer = schema.safeParse(await readAnswer(await request(method, path, {
			body,
			deadline: AbortSignal.timeout(DEADLINE)
		})));
		if (!answer.success) throw new ConnectionProblem("unreadable");
		return answer.data;
	} catch (error) {
		if (error instanceof ConnectionProblem && error.reason !== "refused") tellTrouble(error.reason);
		throw error;
	}
}
async function* events(leaving) {
	const opening = new AbortController();
	const timer = setTimeout(() => {
		opening.abort();
	}, DEADLINE);
	const response = await request("GET", "/api/events", { deadline: AbortSignal.any([leaving, opening.signal]) }).finally(() => {
		clearTimeout(timer);
	});
	if (!response.ok || response.body === null) {
		await readAnswer(response);
		throw new ConnectionProblem("unreadable");
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let text = "";
	try {
		for (;;) {
			const { done, value } = await reader.read().catch(() => {
				throw new ConnectionProblem("unreachable");
			});
			if (done) return;
			const parts = (text + decoder.decode(value, { stream: true })).split("\n\n");
			text = parts.pop() ?? "";
			for (const part of parts) yield readEvent(part);
		}
	} finally {
		reader.cancel().catch(() => void 0);
	}
}
function readEvent(text) {
	try {
		const value = JSON.parse(text.replace(/^data: /, ""));
		return streamEventSchema.parse(value);
	} catch {
		throw new ConnectionProblem("unreadable");
	}
}
async function request(method, path, options) {
	const saved = savedSignIn();
	if (saved === null) throw new ConnectionProblem("sign-in-needed");
	await prove(saved, options.deadline);
	const response = await send(method, path, {
		...options,
		token: saved.token
	});
	if (response.status !== 401) return response;
	if (problemSchema.safeParse(await response.json().catch(() => null)).data?.error.code === "signed-out") {
		if (savedSignIn()?.token === saved.token) deleteSaved();
		throw new ConnectionProblem("signed-out");
	}
	if (savedSignIn()?.token === saved.token) localStorage.removeItem(SIGN_IN);
	throw new ConnectionProblem("sign-in-needed");
}
function savedSignIn() {
	try {
		const saved = JSON.parse(localStorage.getItem(SIGN_IN) ?? "null");
		return signInSchema.safeParse(saved).data ?? null;
	} catch {
		return null;
	}
}
function deleteSaved() {
	for (const name of Object.keys(localStorage)) if (name.startsWith(SAVED)) localStorage.removeItem(name);
}
async function prove({ publicKey }, deadline) {
	const challenge = toText(crypto.getRandomValues(new Uint8Array(32)));
	const response = await send("POST", "/api/proof", {
		body: { challenge },
		deadline
	});
	if (response.status === 503) throw new ConnectionProblem("unreachable");
	const answer = proofSchema.safeParse(await response.json().catch(() => null));
	if (!answer.success) throw new ConnectionProblem("different-server");
	const text = new TextEncoder().encode(proofText(location.origin, answer.data.run, challenge));
	const algorithm = {
		name: "ECDSA",
		namedCurve: "P-256",
		hash: "SHA-256"
	};
	if (!await crypto.subtle.importKey("spki", toBytes(publicKey), algorithm, false, ["verify"]).then((key) => crypto.subtle.verify(algorithm, key, toBytes(answer.data.signature), text)).catch(() => false)) throw new ConnectionProblem("different-server");
}
async function send(method, path, { body, token, deadline }) {
	try {
		return await fetch(path, {
			method,
			headers: {
				...body === void 0 ? {} : { "content-type": "application/json" },
				...token === void 0 ? {} : { authorization: `Bearer ${token}` }
			},
			...body === void 0 ? {} : { body: JSON.stringify(body) },
			cache: "no-store",
			credentials: "omit",
			redirect: "error",
			signal: deadline
		});
	} catch {
		throw new ConnectionProblem("unreachable");
	}
}
async function readAnswer(response) {
	const body = await response.json().catch(() => null);
	if (response.ok) return body;
	const problem = problemSchema.safeParse(body).data?.error;
	if (response.status === 503 && isStopping(problem)) throw new ConnectionProblem("unreachable");
	throw new ConnectionProblem("refused", problem?.code, problem?.message);
}
function isStopping(problem) {
	return problem === void 0 || problem.code === "stopping";
}
function toText(bytes) {
	return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function toBytes(text) {
	return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0));
}
// client/data/saved.ts
var NAME = "upshot.last-data";
var KEPT_FOR = 864e5;
var copySchema = object({
	heardAt: number(),
	contactAt: number(),
	isDemo: boolean(),
	sections: array(sectionSchema)
});
var SavedData = class {
	#storage;
	#isSignedIn;
	constructor(storage, isSignedIn) {
		this.#storage = storage;
		this.#isSignedIn = isSignedIn;
	}
	read(now) {
		const text = this.#storage.getItem(NAME);
		if (text === null) return null;
		const copy = this.#isSignedIn() ? parse$1(text) : null;
		if (copy !== null && isKept(copy.heardAt, now)) return copy;
		this.delete();
		return null;
	}
	write(copy) {
		if (!this.#isSignedIn()) return;
		try {
			this.#storage.setItem(NAME, JSON.stringify({
				...copy,
				sections: copy.sections.flatMap((section) => listData(section) ?? [])
			}));
		} catch {
			this.delete();
		}
	}
	delete() {
		this.#storage.removeItem(NAME);
	}
};
function isKept(heardAt, now) {
	return Math.abs(now - heardAt) < KEPT_FOR;
}
function parse$1(text) {
	try {
		const value = JSON.parse(text);
		return copySchema.parse(value);
	} catch {
		return null;
	}
}
function listData(section) {
	if (section.name === "inbox") {
		const replies = section.data.replies.map((reply) => reply.target.kind === "paragraph" ? {
			...reply,
			target: {
				...reply.target,
				excerpt: ""
			}
		} : reply);
		return {
			...section,
			data: {
				...section.data,
				replies
			}
		};
	}
	return section.name === "overview" || section.name === "quota" || section.name === "server" || section.name.startsWith("project:") ? section : null;
}
// client/data/store.ts
var nothing = (stream) => ({
	stream,
	isDemo: false,
	isUpdated: false,
	refusal: null,
	now: 0,
	contactAt: null,
	sections: {}
});
var held = hookstate(nothing("connecting"));
function currentData() {
	return held.get({ noproxy: true });
}
function show(changes) {
	held.merge(changes);
}
function replaceAll(sections) {
	held.sections.set(Object.fromEntries(sections.map((section) => [section.name, section])));
}
function replaceOne(section) {
	if (section.name !== "overview") {
		held.sections.merge({ [section.name]: section });
		return;
	}
	const listed = new Set(section.data.projects.map(({ id }) => `project:${id}`));
	replaceAll([...currentSections().filter(({ name }) => name !== "overview" && (!name.startsWith("project:") || listed.has(name))), section]);
}
function currentSections() {
	return Object.values(currentData().sections).filter((section) => section !== void 0);
}
function clear(stream) {
	held.set({
		...nothing(stream),
		isDemo: currentData().isDemo
	});
}
function useConnection() {
	const stream = useHookstate(held.stream).get();
	const isDemo = useHookstate(held.isDemo).get();
	const isUpdated = useHookstate(held.isUpdated).get();
	if (stream === "unreadable") return "updated";
	if (stream !== "live") return stream;
	if (isUpdated) return "updated";
	return isDemo ? "demo" : "live";
}
function useIsConnected() {
	return useHookstate(held.stream).get() === "live";
}
function useIsDemo() {
	return useHookstate(held.isDemo).get();
}
function useRefusal() {
	return useHookstate(held.refusal).get();
}
function useNow() {
	return useHookstate(held.now).get();
}
function useLastContact() {
	return useHookstate(held.contactAt).get();
}
function useDataTime() {
	const now = useNow();
	const contact = useLastContact();
	return useIsConnected() || contact === null ? now : contact;
}
function useHasData() {
	return useHookstate(held.sections).keys.length > 0;
}
function useProgress() {
	const overview = useOverview();
	const server = useServer();
	if (overview !== null) return "ready";
	return server?.data.ready === true ? "failed" : "loading";
}
function useSection(name) {
	return useHookstate(held.sections).nested(name).get({ noproxy: true }) ?? null;
}
function useOverview() {
	const section = useSection("overview");
	return section?.name === "overview" ? section : null;
}
function useQuota() {
	const section = useSection("quota");
	return section?.name === "quota" ? section : null;
}
function useInbox() {
	const section = useSection("inbox");
	return section?.name === "inbox" ? section : null;
}
function useServer() {
	const section = useSection("server");
	return section?.name === "server" ? section : null;
}
function useProject(id) {
	const section = useSection(`project:${id ?? ""}`);
	return section !== null && isProject(section) ? section : null;
}
function useProjects() {
	const overview = useOverview();
	const sections = useHookstate(held.sections);
	return (overview?.data.projects ?? []).flatMap(({ id }) => {
		const section = sections.nested(`project:${id}`).get({ noproxy: true });
		return section !== void 0 && isProject(section) ? [section.data] : [];
	});
}
function useOldProjects() {
	const overview = useOverview();
	const sections = useHookstate(held.sections);
	return (overview?.data.projects ?? []).flatMap(({ id, name }) => {
		const stale = sections.nested(`project:${id}`).get({ noproxy: true })?.stale ?? null;
		return stale === null ? [] : [{
			id,
			name,
			since: stale.since
		}];
	});
}
function isProject(section) {
	return section.name.startsWith("project:");
}
// client/data/live.ts
var SECOND$1 = 1e3;
var SILENCE = 40 * SECOND$1;
var FRESH = 20 * SECOND$1;
var LONGEST_PAUSE = 30 * SECOND$1;
var HIDDEN_FOR = 60 * SECOND$1;
var CLOCK_STEP = 10 * SECOND$1;
var SAVE_AFTER = 5 * SECOND$1;
var SAVE_AGAIN = 60 * SECOND$1;
var RESTING = new Set(["sign-in-needed", "signed-out"]);
var LiveData = class {
	#source;
	#attempt = null;
	#answered = () => void 0;
	#answer = Promise.resolve(void 0);
	#failures = 0;
	#isAsleep = false;
	#revisions = new Map();
	#signAt = 0;
	#heardAt = null;
	#savedAt = 0;
	#ahead = 0;
	#standsAt = null;
	#clock;
	#retry;
	#silence;
	#hiding;
	#saving;
	constructor(source) {
		this.#source = source;
	}
	start() {
		const copy = this.#source.saved.read(Date.now());
		if (copy !== null) {
			const { heardAt, contactAt, isDemo, sections } = copy;
			this.#heardAt = heardAt;
			this.#setClock(contactAt, heardAt, isDemo);
			show({
				contactAt,
				isDemo
			});
			replaceAll(sections);
		}
		this.#tick();
		this.connect();
	}
	connect() {
		return this.#attempt === null ? this.#open() : this.#answer;
	}
	report(reason) {
		if (reason === "sign-in-needed" || reason === "signed-out") {
			if (!RESTING.has(currentData().stream)) this.#lose(reason);
		} else if (reason !== "refused" && currentData().stream === "live") {
			this.#turn(reason);
			this.#open();
		}
	}
	setVisible(isVisible) {
		clearTimeout(this.#hiding);
		if (isVisible) {
			this.#isAsleep = false;
			this.#look();
		} else {
			this.#save();
			this.#hiding = setTimeout(() => {
				this.#sleep();
			}, HIDDEN_FOR);
		}
	}
	wake() {
		if (!this.#isAsleep) this.#look();
	}
	forget() {
		this.#close();
		clearInterval(this.#clock);
		clearTimeout(this.#hiding);
		clearTimeout(this.#saving);
		this.#clock = this.#saving = void 0;
		this.#failures = 0;
		this.#heardAt = null;
		clear("signed-out");
		this.#source.saved.delete();
	}
	#open() {
		this.#close();
		const attempt = new AbortController();
		this.#attempt = attempt;
		({promise: this.#answer, resolve: this.#answered} = Promise.withResolvers());
		if (RESTING.has(currentData().stream)) show({ stream: "connecting" });
		this.#clock ??= setInterval(() => {
			this.#tick();
		}, CLOCK_STEP);
		this.#expectMore();
		this.#read(attempt);
		return this.#answer;
	}
	#close() {
		const attempt = this.#attempt;
		this.#attempt = null;
		clearTimeout(this.#retry);
		clearTimeout(this.#silence);
		attempt?.abort();
		this.#answered(void 0);
	}
	async #read(attempt) {
		let problem = new ConnectionProblem("unreachable");
		try {
			const first = [];
			let hello = null;
			for await (const event of this.#source.events(attempt.signal)) {
				if (this.#attempt !== attempt) return;
				this.#hear();
				if (event.event === "hello") {
					hello = event;
					this.#revisions = new Map();
					this.#setClock(Date.parse(event.now), Date.now(), event.isDemo);
				} else if (event.event === "section") {
					if (!this.#isNext(event.section)) break;
					if (currentData().stream === "live") this.#change(event.section);
					else first.push(event.section);
				} else if (event.event === "ready" && hello !== null) this.#goLive(first, hello.isDemo, hello.build);
				else if (event.event === "heartbeat") {
					this.#failures = 0;
					if (Date.now() - this.#savedAt >= SAVE_AGAIN) this.#save();
				}
			}
		} catch (error) {
			if (error instanceof ConnectionProblem) problem = error;
		}
		if (this.#attempt === attempt) this.#lose(problem.reason, problem);
	}
	#isNext({ name, revision }) {
		const known = this.#revisions.get(name);
		this.#revisions.set(name, revision);
		return known === void 0 || revision === known + 1;
	}
	#goLive(sections, isDemo, build) {
		replaceAll(sections);
		show({
			stream: "live",
			isDemo,
			isUpdated: this.#source.build !== null && build !== this.#source.build,
			refusal: null,
			contactAt: this.#now(),
			now: this.#now()
		});
		this.#saveSoon();
		this.#answered(void 0);
	}
	#change(section) {
		replaceOne(section);
		this.#saveSoon();
	}
	#hear() {
		this.#heardAt = Date.now();
		this.#expectMore();
		if (currentData().stream === "live") show({ contactAt: this.#now() });
	}
	#expectMore() {
		this.#signAt = Date.now();
		clearTimeout(this.#silence);
		this.#silence = setTimeout(() => {
			this.#turn("unreachable");
			this.#lose("unreachable");
		}, SILENCE);
	}
	#turn(stream, refusal = null) {
		this.#save();
		show({
			stream,
			refusal
		});
	}
	#lose(reason, { message } = {}) {
		const wasLive = currentData().stream === "live";
		this.#close();
		if (reason === "signed-out") {
			this.forget();
			return;
		}
		if (wasLive && reason === "unreachable") this.#turn("reconnecting");
		else {
			this.#turn(reason === "refused" ? "unreachable" : reason, reason === "refused" ? message ?? null : null);
			this.#failures = Math.max(this.#failures, 1);
		}
		if (reason === "sign-in-needed" || this.#isAsleep) return;
		const pause = this.#failures === 0 ? 0 : Math.min(LONGEST_PAUSE, SECOND$1 * 2 ** (this.#failures - 1));
		this.#failures += 1;
		if (pause === 0) this.#open();
		else this.#retry = setTimeout(() => {
			this.#open();
		}, pause);
	}
	#look() {
		this.#tick();
		if (RESTING.has(currentData().stream)) return;
		if (this.#attempt !== null && Date.now() - this.#signAt < FRESH) return;
		if (currentData().stream === "live") this.#turn("reconnecting");
		this.#failures = 0;
		this.#open();
	}
	#sleep() {
		this.#isAsleep = true;
		if (currentData().stream === "live") this.#turn("reconnecting");
		this.#close();
	}
	#setClock(serverTime, at, isDemo) {
		this.#ahead = serverTime - at;
		this.#standsAt = isDemo ? serverTime : null;
	}
	#now() {
		return this.#standsAt ?? Date.now() + this.#ahead;
	}
	#tick() {
		show({ now: this.#now() });
		if (currentData().stream === "live" || this.#heardAt === null || isKept(this.#heardAt, Date.now())) return;
		this.#heardAt = null;
		replaceAll([]);
		this.#source.saved.delete();
	}
	#saveSoon() {
		this.#saving ??= setTimeout(() => {
			this.#save();
		}, SAVE_AFTER);
	}
	#save() {
		clearTimeout(this.#saving);
		this.#saving = void 0;
		const { stream, isDemo, contactAt } = currentData();
		const sections = currentSections();
		if (stream !== "live" || this.#heardAt === null || contactAt === null || !sections.some(({ name }) => name === "overview")) return;
		this.#savedAt = Date.now();
		this.#source.saved.write({
			heardAt: this.#heardAt,
			contactAt,
			isDemo,
			sections
		});
	}
};
// client/data/start.ts
var live = new LiveData({
	events,
	build: PAGE.build,
	saved: new SavedData(localStorage, isSignedIn)
});
var isStarted = false;
function startLive() {
	if (isStarted) {
		live.connect();
		return;
	}
	isStarted = true;
	onTrouble((reason) => {
		live.report(reason);
	});
	document.addEventListener("visibilitychange", () => {
		live.setVisible(!document.hidden);
	});
	addEventListener("online", () => {
		live.wake();
	});
	live.start();
	if (document.hidden) live.setVisible(false);
}
function endData() {
	live.report("sign-in-needed");
}
function tryAgain() {
	return live.connect();
}
function forgetData() {
	live.forget();
}
// client/ui/icon.tsx
var import_jsx_runtime = require_jsx_runtime();
var PATHS = {
	back: import_jsx_runtime.jsx("path", { d: "M15 5l-7 7 7 7" }),
	forward: import_jsx_runtime.jsx("path", { d: "M9 5l7 7-7 7" }),
	down: import_jsx_runtime.jsx("path", { d: "M6 9.5l6 6 6-6" }),
	close: import_jsx_runtime.jsx("path", { d: "M6 6l12 12M18 6L6 18" }),
	check: import_jsx_runtime.jsx("path", { d: "M5 12.5l4.5 4.5L19 7.5" }),
	inbox: import_jsx_runtime.jsx("path", { d: "M4 13l2.2-7h11.6L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4.5l1 2.5h5l1-2.5H20" }),
	pulse: import_jsx_runtime.jsx("path", { d: "M3 12h4l2.5-6 4 12 2.5-6h5" }),
	document: import_jsx_runtime.jsx("path", { d: "M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 6 20V4.5a1 1 0 0 1 1-1zM14 3.5v4h4M9.5 12h5M9.5 15.5h5" }),
	gauge: import_jsx_runtime.jsx("path", { d: "M4.6 17a8.5 8.5 0 1 1 14.8 0M12 14.5l3.6-5" }),
	message: import_jsx_runtime.jsx("path", { d: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" }),
	list: import_jsx_runtime.jsx("path", { d: "M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01" }),
	clock: import_jsx_runtime.jsx("path", { d: "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7.5V12l3 2" }),
	computer: import_jsx_runtime.jsx("path", { d: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5" }),
	offline: import_jsx_runtime.jsx("path", { d: "M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5zM9 19.5h6M12 16v3.5M9.5 8.5l5 4M14.5 8.5l-5 4" }),
	retry: import_jsx_runtime.jsx("path", { d: "M5.5 12a6.5 6.5 0 1 1 2 4.7M5 18.5v-4.2h4.2" }),
	insights: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "4",
			y: "4"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "13",
			y: "4"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "4",
			y: "13"
		}),
		import_jsx_runtime.jsx("rect", {
			height: "7",
			rx: "1.5",
			width: "7",
			x: "13",
			y: "13"
		})
	] }),
	settings: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
		cx: "12",
		cy: "12",
		r: "3"
	}), import_jsx_runtime.jsx("path", { d: "M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18" })] }),
	warning: import_jsx_runtime.jsx("path", { d: "M12 4.5l8.5 15h-17zM12 10.5v4M12 17h.01" })
};
function Icon({ name, className = "size-4" }) {
	return import_jsx_runtime.jsx("svg", {
		"aria-hidden": "true",
		className: `flex-none fill-none stroke-current stroke-[1.7] ${className}`,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		viewBox: "0 0 24 24",
		children: PATHS[name]
	});
}
// client/ui/button.tsx
var TONES = {
	primary: "border-mint bg-mint text-on-fill hover:brightness-110",
	secondary: "border-edge-strong bg-panel text-ink hover:bg-elev",
	quiet: "border-transparent text-mint hover:bg-hover",
	danger: "border-rose bg-transparent text-rose hover:bg-rose/10"
};
function buttonClass(tone = "secondary") {
	return `inline-flex min-h-8 items-center justify-center gap-2 rounded-lg border px-3 text-center font-semibold
    phone:min-h-12 phone:rounded-xl phone:px-4 disabled:border-edge disabled:bg-panel disabled:text-dim aria-disabled:cursor-default ${TONES[tone]}`;
}
function Button({ tone = "secondary", pending = false, className = "", children, onClick, ...rest }) {
	return import_jsx_runtime.jsxs("button", {
		type: "button",
		...rest,
		"aria-busy": pending,
		"aria-disabled": pending,
		className: `relative ${buttonClass(tone)} ${className}`,
		onClick: (event) => {
			if (pending) event.preventDefault();
			else onClick?.(event);
		},
		children: [import_jsx_runtime.jsx("span", {
			className: `inline-flex items-center gap-2 ${pending ? "opacity-40" : ""}`,
			children
		}), pending ? import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "absolute size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
		}) : null]
	});
}
var iconButtonClass = `inline-grid size-7 flex-none place-items-center rounded-md text-sub hover:bg-hover hover:text-ink
  aria-[current=page]:bg-mint/10 aria-[current=page]:text-mint phone:size-11 phone:rounded-xl`;
function IconButton({ icon, label, className = "", ...rest }) {
	return import_jsx_runtime.jsx("button", {
		type: "button",
		...rest,
		"aria-label": label,
		className: `${iconButtonClass} ${className}`,
		title: label,
		children: import_jsx_runtime.jsx(Icon, {
			className: "size-4 phone:size-5.5",
			name: icon
		})
	});
}
// client/ui/field.tsx
function Field({ label, isLabelHidden = false, hint = null, error = null, children }) {
	const id = import_react.useId();
	const described = [...hint === null ? [] : [`${id}-hint`], ...error === null ? [] : [`${id}-error`]].join(" ");
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-1.5",
		children: [
			import_jsx_runtime.jsx("label", {
				className: isLabelHidden ? "sr-only" : "font-semibold text-sub phone:text-sm",
				htmlFor: id,
				children: label
			}),
			children({
				id,
				className: control,
				"aria-invalid": error !== null,
				...described === "" ? {} : { "aria-describedby": described }
			}),
			hint === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim phone:text-compact",
				id: `${id}-hint`,
				children: hint
			}),
			error === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-xs text-rose phone:text-compact",
				id: `${id}-error`,
				children: error
			})
		]
	});
}
var control = `w-full rounded-lg border border-control bg-bg px-3 py-2 text-ink placeholder:text-dim focus:border-mint
  aria-invalid:border-rose disabled:text-dim phone:min-h-12 phone:rounded-xl phone:px-3.5 phone:text-base`;
// client/ui/marks.tsx
var PROVIDERS$2 = {
	claude: {
		name: "Claude",
		color: "text-amber",
		shape: import_jsx_runtime.jsx("path", {
			d: "M8 1.6v12.8M1.6 8h12.8M3.5 3.5l9 9M12.5 3.5l-9 9",
			fill: "none",
			stroke: "currentColor",
			strokeLinecap: "round",
			strokeWidth: "1.7"
		})
	},
	codex: {
		name: "Codex",
		color: "text-sky",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "8",
			cy: "8",
			fill: "none",
			r: "5.6",
			stroke: "currentColor",
			strokeWidth: "1.7"
		}), import_jsx_runtime.jsx("circle", {
			cx: "8",
			cy: "8",
			fill: "currentColor",
			r: "2"
		})] })
	},
	antigravity: {
		name: "Antigravity",
		color: "text-violet",
		shape: import_jsx_runtime.jsx("path", {
			d: "M8 1 9.9 6.1 15 8 9.9 9.9 8 15 6.1 9.9 1 8 6.1 6.1z",
			fill: "currentColor"
		})
	},
	other: {
		name: "Another agent",
		color: "text-sub",
		shape: import_jsx_runtime.jsx("rect", {
			fill: "none",
			height: "10",
			rx: "2.5",
			stroke: "currentColor",
			strokeWidth: "1.7",
			width: "10",
			x: "3",
			y: "3"
		})
	}
};
function providerName(provider) {
	return PROVIDERS$2[provider].name;
}
function ProviderMark({ provider }) {
	const { name, color, shape } = PROVIDERS$2[provider];
	return import_jsx_runtime.jsx("svg", {
		"aria-label": name,
		className: `inline-block size-3 flex-none phone:size-[0.9375rem] ${color}`,
		role: "img",
		viewBox: "0 0 16 16",
		children: shape
	});
}
var STAGES$1 = {
	"not-started": {
		name: "Not started",
		color: "text-dim",
		look: ""
	},
	planning: {
		name: "Planning",
		color: "text-sky",
		look: "bg-conic from-current from-25% to-transparent to-0%"
	},
	implementation: {
		name: "Implementation",
		color: "text-mint",
		look: "bg-conic from-current from-50% to-transparent to-0%"
	},
	review: {
		name: "Review",
		color: "text-violet",
		look: "bg-conic from-current from-75% to-transparent to-0%"
	},
	waiting: {
		name: "Waiting",
		color: "text-amber",
		look: "hatched"
	},
	merged: {
		name: "Merged",
		color: "text-merged",
		look: "bg-current"
	}
};
var circle = "inline-grid size-3.25 flex-none place-items-center rounded-full border-[1.5px] border-current phone:size-[0.9375rem]";
var tick = import_jsx_runtime.jsx("span", { className: "h-[3px] w-1.5 -translate-y-px -rotate-45 border-b-[1.5px] border-l-[1.5px] border-bg" });
function StageMark({ stage }) {
	const { name, color, look } = STAGES$1[stage];
	return import_jsx_runtime.jsx("span", {
		"aria-label": name,
		className: `${circle} ${color} ${look}`,
		role: "img",
		children: stage === "merged" ? tick : null
	});
}
var REPLIES = {
	waiting: {
		name: "Waiting",
		color: "text-amber",
		look: "hatched"
	},
	"picked-up": {
		name: "Picked up",
		color: "text-mint",
		look: "bg-conic from-current from-50% to-transparent to-0%"
	},
	done: {
		name: "Done",
		color: "text-sub",
		look: "bg-current"
	},
	outdated: {
		name: "Outdated",
		color: "text-rose",
		look: ""
	}
};
function ReplyMark({ state }) {
	const { name, color, look } = REPLIES[state];
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`,
		children: [import_jsx_runtime.jsxs("span", {
			"aria-hidden": "true",
			className: `${circle} ${look}`,
			children: [state === "done" ? tick : null, state === "outdated" ? import_jsx_runtime.jsx("span", { className: "h-[1.5px] w-2 -rotate-45 bg-current" }) : null]
		}), name]
	});
}
var LOW = 20;
function isLow(left) {
	return left > 0 && left <= LOW;
}
function Meter({ label, left, isStale = false, className = "w-8.5" }) {
	const size = `block h-1 flex-none overflow-hidden rounded-full phone:h-2 ${className}`;
	if (left === null) return import_jsx_runtime.jsx("span", {
		"aria-label": `${label}: no reading`,
		className: `${size} border border-dashed border-dim`,
		role: "img"
	});
	const value = Math.min(100, Math.max(0, left));
	const color = value <= LOW ? "bg-amber" : "bg-mint";
	return import_jsx_runtime.jsx("span", {
		"aria-label": label,
		"aria-valuemax": 100,
		"aria-valuemin": 0,
		"aria-valuenow": value,
		"aria-valuetext": `${String(value)}% left`,
		className: `${size} ${value === 0 ? "bg-rose/45" : "bg-edge-strong"}`,
		role: "meter",
		children: import_jsx_runtime.jsx("span", {
			className: `block h-full ${color} ${isStale ? "opacity-45" : ""}`,
			style: { width: `${String(value)}%` }
		})
	});
}
function LiveDot({ isLive = true }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: `size-1.75 flex-none rounded-full ${isLive ? "bg-mint motion-safe:animate-live" : "bg-dim"}`
	});
}
// client/ui/overlay.tsx
function Dialog(props) {
	return import_jsx_runtime.jsx(Overlay, {
		...props,
		className: "m-auto w-[calc(100%-2rem)] max-w-md rounded-xl"
	});
}
function Sheet(props) {
	return import_jsx_runtime.jsx(Overlay, {
		...props,
		className: "mx-auto mt-auto w-full mb-0 max-w-140 rounded-t-2xl motion-safe:animate-rise"
	});
}
function Overlay({ title, onClose, children, footer = null, className }) {
	const overlay = import_react.useRef(null);
	const content = import_react.useRef(null);
	const titleId = import_react.useId();
	import_react.useLayoutEffect(() => {
		const dialog = overlay.current;
		if (dialog === null) return;
		dialog.showModal();
		content.current?.focus();
		return () => {
			dialog.close();
		};
	}, []);
	return import_jsx_runtime.jsxs("dialog", {
		ref: overlay,
		"aria-labelledby": titleId,
		className: `flex-col overflow-hidden border border-edge-strong bg-panel text-ink shadow-2xl
        backdrop:bg-scrim open:flex max-h-[90dvh] ${className}`,
		onCancel: (event) => {
			event.preventDefault();
			onClose();
		},
		onClick: (event) => {
			if (event.target === event.currentTarget) onClose();
		},
		onClose: ({ currentTarget }) => {
			if (currentTarget.isConnected && !currentTarget.open) onClose();
		},
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex flex-none items-center gap-2 py-1.5 pr-1.5 pl-4",
				children: [import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 text-base font-bold phone:text-[1.0625rem]",
					id: titleId,
					children: title
				}), import_jsx_runtime.jsx(IconButton, {
					icon: "close",
					label: "Close",
					onClick: onClose
				})]
			}),
			import_jsx_runtime.jsx("div", {
				ref: content,
				className: "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.125rem+env(safe-area-inset-bottom))] -outline-offset-2",
				tabIndex: 0,
				children
			}),
			footer === null ? null : import_jsx_runtime.jsx("footer", {
				className: "flex flex-none flex-wrap justify-end gap-2 border-t border-edge px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
				children: footer
			})
		]
	});
}
// client/ui/popover.tsx
function Popover({ label, button, buttonClass, children }) {
	const id = import_react.useId();
	const [isOpen, setOpen] = import_react.useState(false);
	const [isText, setText] = import_react.useState(false);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("button", {
		"aria-expanded": isOpen,
		className: buttonClass,
		popoverTarget: id,
		type: "button",
		children: button
	}), import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: "below-button max-h-[70dvh] w-82 max-w-[calc(100vw-1.75rem)] flex-col gap-1.5 overflow-y-auto rounded-xl border border-edge-strong\n          bg-elev p-2.5 text-xs text-sub shadow-2xl open:flex",
		id,
		popover: "auto",
		role: "group",
		tabIndex: isText ? 0 : void 0,
		onClick: (event) => {
			if (event.target instanceof Element && event.target.closest("a") !== null) event.currentTarget.hidePopover();
		},
		onBeforeToggle: ({ newState }) => {
			if (newState === "open") setOpen(true);
		},
		onToggle: ({ newState, currentTarget }) => {
			setOpen(newState === "open");
			setText(currentTarget.querySelector("a, button") === null);
		},
		children: isOpen ? children : null
	})] });
}
// client/ui/states.tsx
function Loading({ children }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex animate-late items-center justify-center gap-2.5 p-10 text-sub",
		role: "status",
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "size-4 rounded-full border-2 border-dim border-t-transparent motion-safe:animate-spin"
		}), children]
	});
}
function EmptyState({ icon, title, children, action = null }) {
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-10 text-center phone:rounded-[1.25rem] phone:py-8",
		children: [
			import_jsx_runtime.jsx("span", {
				className: "mb-2 grid size-12 place-items-center rounded-full border-2 border-edge-strong text-sub",
				children: import_jsx_runtime.jsx(Icon, {
					className: "size-6",
					name: icon
				})
			}),
			import_jsx_runtime.jsx("h2", {
				className: "text-base font-bold tracking-tight phone:text-[1.375rem]",
				children: title
			}),
			import_jsx_runtime.jsx("div", {
				className: "max-w-[42ch] text-sub phone:text-[0.9375rem]",
				children
			}),
			action === null ? null : import_jsx_runtime.jsx("div", {
				className: "mt-3",
				children: action
			})
		]
	});
}
function Notice({ icon, title, level = 3, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "w-full rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		children: [import_jsx_runtime.jsxs(level === 2 ? "h2" : "h3", {
			className: "flex items-center gap-2 font-semibold text-amber phone:text-base",
			children: [import_jsx_runtime.jsx(Icon, { name: icon }), title]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 text-ink",
			children
		})]
	});
}
function ErrorState({ title, children, onRetry }) {
	const [isRetrying, setRetrying] = import_react.useState(false);
	const retry = async () => {
		setRetrying(true);
		await onRetry?.();
		setRetrying(false);
	};
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3",
		role: "alert",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "flex items-center gap-2 font-semibold text-rose phone:text-base",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), title]
			}),
			import_jsx_runtime.jsx("div", {
				className: "mt-1 phone:text-[0.9375rem]",
				children
			}),
			onRetry === void 0 ? null : import_jsx_runtime.jsx(Button, {
				className: "mt-2.5",
				pending: isRetrying,
				onClick: () => {
					retry();
				},
				children: "Try again"
			})
		]
	});
}
function SaveStatus({ save }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex min-h-5 items-center gap-1.5 text-xs phone:text-compact",
		role: "status",
		children: [
			save.state === "saving" ? import_jsx_runtime.jsx("span", {
				className: "animate-late text-sub",
				children: "Saving"
			}) : null,
			save.state === "saved" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-center gap-1 text-mint",
				children: [import_jsx_runtime.jsx(Icon, { name: "check" }), "Saved"]
			}) : null,
			save.state === "failed" ? import_jsx_runtime.jsxs("span", {
				className: "inline-flex items-center gap-1 text-rose",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), save.reason]
			}) : null
		]
	});
}
// client/ui/tabs.tsx
var frame = "inline-flex gap-px rounded-[0.5625rem] border border-edge bg-bg p-0.5 phone:flex phone:rounded-xl phone:bg-surface";
var tab = `inline-flex min-h-6.5 items-center justify-center gap-1 whitespace-nowrap rounded-[0.4375rem] px-3 font-medium text-sub hover:bg-hover hover:text-ink
  compact:px-2 phone:min-h-11 phone:flex-1 phone:rounded-[0.5625rem] phone:px-1.5 phone:text-sm`;
var current = `aria-[current=page]:bg-mint/12 aria-[current=page]:font-semibold aria-[current=page]:text-mint aria-[current=page]:inset-ring aria-[current=page]:inset-ring-mint/30
  phone:aria-[current=page]:bg-elev phone:aria-[current=page]:text-ink phone:aria-[current=page]:inset-ring-edge-strong`;
function Tabs({ label, children, className = "" }) {
	return import_jsx_runtime.jsx("nav", {
		"aria-label": label,
		className: `${frame} ${className}`,
		children
	});
}
function Tab({ to, isCurrent, children }) {
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isCurrent ? "page" : void 0,
		className: `${tab} ${current}`,
		to,
		children
	});
}
function Choice({ label, options, value, onChange }) {
	return import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: frame,
		role: "group",
		children: options.map((option) => import_jsx_runtime.jsx("button", {
			"aria-pressed": option.value === value,
			className: `${tab} aria-pressed:bg-elev aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:inset-ring aria-pressed:inset-ring-edge-strong`,
			type: "button",
			onClick: () => {
				onChange(option.value);
			},
			children: option.label
		}, option.value))
	});
}
// client/ui/time.ts
var MINUTE$2 = 6e4;
var HOUR$1 = 60 * MINUTE$2;
var DAY$1 = 24 * HOUR$1;
function clockTime(time, now) {
	const clock = new Date(time).toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit"
	});
	if (new Date(time).toDateString() === new Date(now).toDateString()) return clock;
	return `${new Date(time).toLocaleDateString("en-GB", {
		weekday: "short",
		day: "numeric",
		month: "short"
	})}, ${clock}`;
}
function shortDuration(milliseconds) {
	if (milliseconds < MINUTE$2) return "less than a minute";
	if (milliseconds < HOUR$1) return `${String(Math.floor(milliseconds / MINUTE$2))}m`;
	if (milliseconds < DAY$1) return `${String(Math.floor(milliseconds / HOUR$1))}h`;
	return `${String(Math.floor(milliseconds / DAY$1))}d`;
}
function longDuration(milliseconds) {
	if (milliseconds < HOUR$1) return shortDuration(milliseconds);
	if (milliseconds < DAY$1) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR$1 / MINUTE$2)).padStart(2, "0")}m`;
	return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY$1 / HOUR$1))}h`;
}
// client/sign-in/index.tsx
var isLinkRefused = hookstate(false);
async function startSignIn() {
	onSignInChange(() => {
		if (isSignedIn()) {
			isLinkRefused.set(false);
			startLive();
		} else endData();
	});
	const ticket = takeTicket();
	if (ticket !== null) try {
		await signIn(ticket);
	} catch (error) {
		if (!isSignedIn() && !(error instanceof ConnectionProblem && error.reason === "unreachable")) {
			isLinkRefused.set(true);
			return;
		}
	}
	startLive();
}
async function endSignIn() {
	await signOut();
	forgetData();
}
function SignInGate({ children }) {
	const connection = useConnection();
	const hasData = useHasData();
	if (useHookstate(isLinkRefused).get()) return import_jsx_runtime.jsx(SignInAgain, {
		icon: "clock",
		title: "This link no longer works",
		children: "A sign-in link works once, for 30 seconds."
	});
	switch (connection) {
		case "sign-in-needed": return import_jsx_runtime.jsx(SignInAgain, {
			icon: "computer",
			title: "Open the dashboard again",
			children: "A sign-in ends when the dashboard's server stops. Drafts stay in this browser."
		});
		case "signed-out": return import_jsx_runtime.jsx(SignInAgain, {
			icon: "check",
			title: "You are signed out",
			children: "This browser keeps none of your data."
		});
		case "different-server": return import_jsx_runtime.jsxs(Problem, {
			title: "This is a different server",
			onRetry: tryAgain,
			children: ["Another program answers at this address, so the page sent it nothing. ", import_jsx_runtime.jsx(HowToOpen, {})]
		});
		case "live":
		case "demo":
		case "connecting":
		case "reconnecting":
		case "unreachable":
		case "updated": if (hasData) return children;
	}
	if (connection === "updated") return import_jsx_runtime.jsx(OldPage, {});
	if (connection === "unreachable") return import_jsx_runtime.jsxs(Problem, {
		title: "The dashboard is not answering",
		onRetry: tryAgain,
		children: [
			PAGE.isPhoneListener ? "Your PC may be asleep, switched off, or off the private network." : "Its server may have stopped.",
			" ",
			import_jsx_runtime.jsx(HowToOpen, {})
		]
	});
	return import_jsx_runtime.jsx("p", {
		className: "p-6",
		role: "status",
		children: "Opening the dashboard"
	});
}
function SignInAgain({ icon, title, children }) {
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsxs(EmptyState, {
		icon,
		title,
		children: [
			children,
			" ",
			import_jsx_runtime.jsx(HowToOpen, {})
		]
	}) });
}
function Problem({ title, children, onRetry }) {
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsx(ErrorState, {
		title,
		onRetry,
		children
	}) });
}
function OldPage() {
	const [isLoading, setLoading] = import_react.useState(false);
	const reload = () => {
		setLoading(true);
		loadNewVersion();
	};
	return import_jsx_runtime.jsx(Alone, { children: import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			pending: isLoading,
			tone: "primary",
			onClick: reload,
			children: "Reload the page"
		}),
		icon: "retry",
		title: "Upshot was updated",
		children: "This page is from another version than its server. Drafts stay."
	}) });
}
function Alone({ children }) {
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto w-full max-w-xl p-4",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			children: "Upshot"
		}), children]
	});
}
function HowToOpen() {
	if (PAGE.isPhoneListener) return "Open it again from the dashboard on your PC.";
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"On this PC, run ",
		import_jsx_runtime.jsx(OpenCommand, {}),
		" to open it."
	] });
}
function OpenCommand() {
	return import_jsx_runtime.jsx("code", {
		className: "font-mono whitespace-nowrap text-ink",
		children: useIsDemo() ? "upshot dashboard next --demo" : "upshot dashboard next"
	});
}
// client/frame/links.ts
var PHONE = "(max-width: 700px), (pointer: coarse) and (max-height: 520px)";
var PARENTS = {
	"/needs-you": null,
	"/question": "/needs-you",
	"/replies": "/needs-you",
	"/running": null,
	"/timeline": null,
	"/plans": null,
	"/plan": "/plans",
	"/slice": "/plans",
	"/list": "/plans",
	"/board": "/plans",
	"/graph": "/plans",
	"/quota": null,
	"/insights": "/plans",
	"/settings": "/plans"
};
function linkTo(path, params = {}) {
	const set = Object.entries(params).flatMap(([name, value]) => value === null ? [] : [[name, value]]);
	return set.length === 0 ? path : `${path}?${new URLSearchParams(set).toString()}`;
}
function useParameters() {
	const [search] = useSearchParams();
	return {
		project: search.get("project"),
		plan: search.get("plan"),
		worktree: search.get("worktree"),
		slice: search.get("slice"),
		item: search.get("item"),
		question: search.get("question"),
		comment: search.get("comment"),
		show: search.get("show") === "merged" ? "merged" : null,
		status: search.get("status")
	};
}
function usePath() {
	const { pathname } = useLocation();
	return isPath(pathname) ? pathname : null;
}
function isPath(text) {
	return Object.hasOwn(PARENTS, text);
}
function useIsPhone() {
	return import_react.useSyncExternalStore(watchWidth, () => matchMedia(PHONE).matches);
}
function watchWidth(changed) {
	const query = matchMedia(PHONE);
	query.addEventListener("change", changed);
	return () => {
		query.removeEventListener("change", changed);
	};
}
function useGoBack() {
	const { key } = useLocation();
	const { project } = useParameters();
	const path = usePath();
	const navigate = useNavigate();
	return () => {
		if (key === FIRST$1) navigate(linkTo((path === null ? null : PARENTS[path]) ?? "/plans", { project }), { replace: true });
		else navigate(-1);
	};
}
var FIRST$1 = "default";
function useSheet(name) {
	const location = useLocation();
	const navigate = useNavigate();
	const [search] = useSearchParams();
	const closing = import_react.useRef(false);
	import_react.useEffect(() => {
		closing.current = false;
	}, [location.key]);
	const withSheet = (value) => {
		const next = new URLSearchParams(search);
		if (value === null) next.delete(SHEET$2);
		else next.set(SHEET$2, value);
		return `${location.pathname}?${next.toString()}`.replace(/\?$/, "");
	};
	return {
		isOpen: search.get(SHEET$2) === name,
		link: withSheet(name),
		state: OPENED_HERE$1,
		close: () => {
			if (closing.current) return;
			closing.current = true;
			if (wasOpenedHere$1(location.state)) navigate(-1);
			else navigate(withSheet(null), { replace: true });
		}
	};
}
var SHEET$2 = "sheet";
var OPENED_HERE$1 = { openedSheet: true };
function wasOpenedHere$1(state) {
	return typeof state === "object" && state !== null && "openedSheet" in state;
}
// client/frame/connection.tsx
var NAMES = {
	live: { name: "Live" },
	demo: { name: "Demo" },
	updated: {
		name: "Updated",
		more: "reload the page"
	},
	connecting: { name: "Connecting" },
	reconnecting: { name: "Reconnecting" },
	unreachable: {
		name: "Offline",
		wide: "Paused",
		more: "no answer"
	},
	"different-server": { name: "Different server" },
	"sign-in-needed": { name: "Signed out" },
	"signed-out": { name: "Signed out" }
};
function isTrouble(connection) {
	return connection === "unreachable" || connection === "updated";
}
var bar = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 text-xs compact:px-1.5";
var calm = "border-transparent text-sub hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
var amber = "border-amber/40 bg-amber/12 text-amber";
function ConnectionButton() {
	const connection = useConnection();
	const { name, wide = name, more } = NAMES[connection];
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(Dot, { connection }),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: "Connection:"
			}),
			" ",
			wide,
			more === void 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only 2xl:not-sr-only",
				children: ["· ", more]
			})
		] }),
		buttonClass: `${bar} ${isTrouble(connection) ? `${amber} hover:bg-amber/20` : calm}`,
		label: "Connection",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Connection"
		}), import_jsx_runtime.jsx(ConnectionText, {})]
	});
}
function ConnectionLink() {
	const connection = useConnection();
	const { link, state } = useSheet(SHEET$1);
	return import_jsx_runtime.jsx(Link, {
		className: "inline-flex min-h-11 flex-none items-center",
		state,
		to: link,
		children: import_jsx_runtime.jsxs("span", {
			className: `inline-flex min-h-8 items-center gap-1.75 whitespace-nowrap rounded-full border px-3 text-compact font-semibold ${isTrouble(connection) ? amber : "border-edge bg-surface text-sub"}`,
			children: [
				import_jsx_runtime.jsx(Dot, { connection }),
				import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Connection:"
				}),
				" ",
				NAMES[connection].name
			]
		})
	});
}
function Dot({ connection }) {
	if (isTrouble(connection)) return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "size-1.75 flex-none rounded-xs bg-amber"
	});
	return import_jsx_runtime.jsx(LiveDot, { isLive: connection === "live" || connection === "demo" });
}
var SHEET$1 = "connection";
function ConnectionBanner() {
	const connection = useConnection();
	const server = useServerName();
	const from = useDataFrom();
	const { link, state } = useSheet(SHEET$1);
	if (!isTrouble(connection)) return null;
	return import_jsx_runtime.jsxs(Link, {
		className: "flex min-h-11 items-center gap-2.5 border-b border-amber/40 bg-amber/12 px-4 py-2 text-sm",
		state,
		to: link,
		children: [
			import_jsx_runtime.jsx(Icon, {
				className: "size-5 text-amber",
				name: connection === "updated" ? "retry" : "offline"
			}),
			import_jsx_runtime.jsx("span", {
				className: "min-w-0 flex-1",
				children: connection === "updated" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Upshot was updated."
				}), " Reload this page to use it."] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("b", {
					className: "text-amber",
					children: [
						"Can't reach ",
						server,
						"."
					]
				}), from === null ? null : ` Showing what it sent at ${from}.`] })
			}),
			import_jsx_runtime.jsx("span", {
				className: "rounded-lg border border-amber/40 px-2.5 py-1.5 font-semibold text-amber",
				children: "Details"
			})
		]
	});
}
function ConnectionStatus() {
	const connection = useConnection();
	const server = useServerName();
	const [hadTrouble, setHadTrouble] = import_react.useState(false);
	if (connection === "unreachable" && !hadTrouble) setHadTrouble(true);
	let text = "";
	if (connection === "unreachable") text = `Can't reach ${server}. The page shows the last data.`;
	else if (connection === "updated") text = "Upshot was updated. Reload this page to use it.";
	else if (hadTrouble && (connection === "live" || connection === "demo")) text = "Connected again.";
	return import_jsx_runtime.jsx("p", {
		className: "sr-only",
		role: "status",
		children: text
	});
}
function ConnectionSheet() {
	const { isOpen, close } = useSheet(SHEET$1);
	return isOpen ? import_jsx_runtime.jsx(Sheet, {
		title: "Connection",
		onClose: close,
		children: import_jsx_runtime.jsx(ConnectionText, {})
	}) : null;
}
function ConnectionText() {
	const connection = useConnection();
	const [isLeaving, setLeaving] = import_react.useState(false);
	const leave = () => {
		setLeaving(true);
		endSignIn();
	};
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col items-start gap-2.5 text-sub phone:text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsx(State, { connection }),
			import_jsx_runtime.jsx(BuildLine, {}),
			import_jsx_runtime.jsx(Button, {
				className: "phone:w-full",
				pending: isLeaving,
				onClick: leave,
				children: "Sign out"
			})
		]
	});
}
function State({ connection }) {
	const from = useDataFrom();
	const server = useServerName();
	switch (connection) {
		case "demo": return import_jsx_runtime.jsx("p", { children: "These projects are invented, and their clock stands still. Your own projects are not in here." });
		case "live": return import_jsx_runtime.jsxs("p", { children: ["Updates arrive as they happen.", from === null ? null : ` Last contact at ${from}.`] });
		case "updated": return import_jsx_runtime.jsx(Updated, {});
		case "unreachable": return import_jsx_runtime.jsx(Unreachable, {});
		case "connecting":
		case "reconnecting":
		case "different-server":
		case "sign-in-needed":
		case "signed-out": return import_jsx_runtime.jsxs("p", { children: [
			"Connecting to ",
			server,
			".",
			from === null ? null : ` Everything shown is from ${from}.`
		] });
	}
}
function Unreachable() {
	const server = useServerName();
	const refusal = useRefusal();
	const contact = useLastContact();
	const now = useNow();
	const [attempt, setAttempt] = import_react.useState("none");
	const retry = async () => {
		setAttempt("pending");
		await tryAgain();
		setAttempt("failed");
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx(Notice, {
			icon: "offline",
			title: `Can't reach ${server}`,
			children: refusal ?? (contact === null ? "It did not answer yet." : `Last contact at ${clockTime(contact, now)}, ${shortDuration(now - contact)} ago. Everything shown is from then.`)
		}),
		PAGE.isPhoneListener ? import_jsx_runtime.jsx("p", { children: "Your PC may be asleep, switched off, or off the private network. Nothing is lost: replies and comments you already sent are saved on the PC." }) : import_jsx_runtime.jsxs("p", { children: [
			"It may have stopped. Run ",
			import_jsx_runtime.jsx(OpenCommand, {}),
			" on this PC to start it again. Nothing is lost: replies and comments you already sent are saved."
		] }),
		import_jsx_runtime.jsxs("p", { children: [
			"Until it is back you can read, but you can't send. A draft stays ",
			PAGE.isPhoneListener ? "on this phone" : "in this browser",
			"."
		] }),
		import_jsx_runtime.jsxs(Button, {
			className: "phone:w-full",
			pending: attempt === "pending",
			onClick: () => {
				retry();
			},
			children: [import_jsx_runtime.jsx(Icon, { name: "retry" }), "Try again"]
		}),
		import_jsx_runtime.jsx("p", {
			className: "text-amber empty:hidden",
			role: "status",
			children: attempt === "failed" ? "Tried again just now. Still no answer." : null
		})
	] });
}
function Updated() {
	const [isLoading, setLoading] = import_react.useState(false);
	const reload = () => {
		setLoading(true);
		loadNewVersion();
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Notice, {
		icon: "retry",
		title: "Upshot was updated",
		children: "This page is from another version than its server. Reload it to use the server's version. Drafts stay."
	}), import_jsx_runtime.jsx(Button, {
		className: "phone:w-full",
		pending: isLoading,
		tone: "primary",
		onClick: reload,
		children: "Reload the page"
	})] });
}
function BuildLine() {
	const server = useServer();
	return server === null ? null : import_jsx_runtime.jsx("p", {
		className: "text-dim",
		children: `Version ${server.data.version}, build ${server.data.build}`
	});
}
function useServerName() {
	return PAGE.isPhoneListener ? "your PC" : "the dashboard's server";
}
function useDataFrom() {
	const contact = useLastContact();
	const now = useNow();
	return contact === null ? null : clockTime(contact, now);
}
// client/frame/project-filter.tsx
function ProjectFilter({ path, countOf }) {
	const overview = useOverview();
	const { project } = useParameters();
	if (overview === null || overview.data.projects.length === 0) return null;
	const chips = [{
		id: null,
		name: "All"
	}, ...overview.data.projects];
	return import_jsx_runtime.jsx("nav", {
		"aria-label": "Project",
		className: "-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]",
		children: chips.map(({ id, name }) => {
			const count = countOf(id);
			return import_jsx_runtime.jsx(Link, {
				"aria-current": id === project ? "true" : void 0,
				className: "group inline-flex min-h-11 flex-none items-center",
				to: linkTo(path, { project: id }),
				children: import_jsx_runtime.jsxs("span", {
					className: "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink",
					children: [import_jsx_runtime.jsx("span", {
						className: "max-w-44 truncate",
						children: name
					}), count === 0 ? null : import_jsx_runtime.jsx("b", {
						className: "font-mono text-xs font-semibold text-dim group-aria-current:text-amber",
						children: count
					})]
				})
			}, id);
		})
	});
}
// client/frame/screen.tsx
function Screen({ title, place = null, actions = null, top = null, bottom = null, children }) {
	const isPhone = useIsPhone();
	import_react.useEffect(() => {
		document.title = `${title} · Upshot`;
	}, [title]);
	if (!isPhone) return import_jsx_runtime.jsxs("main", {
		className: "flex flex-1 flex-col gap-3 px-3.5 pt-3 pb-7",
		children: [
			import_jsx_runtime.jsx("h1", {
				className: "sr-only",
				tabIndex: -1,
				children: title
			}),
			top,
			import_jsx_runtime.jsx("div", {
				className: "flex-1",
				children
			}),
			bottom
		]
	});
	return import_jsx_runtime.jsxs("main", {
		className: "flex flex-1 flex-col",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "sticky top-0 z-10 bg-bg pt-[env(safe-area-inset-top)]",
				children: [
					import_jsx_runtime.jsx(ConnectionBanner, {}),
					import_jsx_runtime.jsx(PhoneTitle, {
						actions,
						place,
						title
					}),
					top === null ? null : import_jsx_runtime.jsx("div", {
						className: "px-4 pb-2",
						children: top
					})
				]
			}),
			import_jsx_runtime.jsx("div", {
				className: "flex-1 px-4 pt-1.5 pb-7",
				children
			}),
			bottom === null ? null : import_jsx_runtime.jsx("div", {
				className: "sticky bottom-0 z-10 border-t border-edge bg-surface px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]",
				children: bottom
			})
		]
	});
}
function PhoneTitle({ title, place, actions }) {
	const path = usePath();
	const goBack = useGoBack();
	if (path !== null && PARENTS[path] === null) return import_jsx_runtime.jsxs("header", {
		className: "flex items-center gap-2.5 px-4 pt-2.5 pb-1.5",
		children: [import_jsx_runtime.jsx("h1", {
			className: "min-w-0 flex-1 text-[1.75rem]/[1.15] font-bold tracking-tight outline-none max-[372px]:text-2xl",
			tabIndex: -1,
			children: title
		}), import_jsx_runtime.jsx(ConnectionLink, {})]
	});
	return import_jsx_runtime.jsxs("header", {
		className: "flex min-h-13 items-center gap-0.5 border-b border-edge px-1.5 py-1",
		children: [
			import_jsx_runtime.jsx(IconButton, {
				icon: "back",
				label: "Back",
				onClick: goBack
			}),
			import_jsx_runtime.jsxs("div", {
				className: "min-w-0 flex-1 px-1",
				children: [import_jsx_runtime.jsx("h1", {
					className: "truncate text-base font-semibold outline-none",
					tabIndex: -1,
					children: title
				}), place === null ? null : import_jsx_runtime.jsx("p", {
					className: "truncate text-xs text-dim",
					children: place
				})]
			}),
			actions
		]
	});
}
// client/insights/index.tsx
function InsightsScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Insights",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "insights",
			title: "Insights are not here yet",
			children: "You will see here how well each model did its work."
		})
	});
}
// client/sending/index.ts
var post = (name, schema, body) => ask("POST", `/api/inbox/${name}`, schema, body);
function isSame(a, b) {
	return a.option === b.option && a.note === b.note;
}
async function sendWords(post, target, { id, version, body, sent }) {
	let known = version;
	if (known === null) {
		const saved = await post("send", replySchema, {
			id,
			target,
			body
		});
		if (isSame(saved.body, body)) return;
		if (!sent.some((one) => isSame(one, saved.body))) throw new ConnectionProblem("refused", "edited", "This was edited somewhere else. Your text was not sent.");
		known = saved.version;
	}
	await post("edit", replySchema, {
		id,
		version: known,
		body
	});
}
// client/needs-you/parts.tsx
var HERE = PAGE.isPhoneListener ? {
	server: "your PC",
	place: "on this phone"
} : {
	server: "the dashboard's server",
	place: "in this browser"
};
function agentName(provider) {
	return provider === "other" ? "The agent" : providerName(provider);
}
function placeOf$3({ projectId, plan, sliceRef }, projects) {
	const project = projects.find(({ id }) => id === projectId);
	const section = project?.state === "available" ? project : null;
	const slice = section?.slices.find(({ ref }) => ref === sliceRef) ?? null;
	return {
		project: project?.name ?? "A project",
		plan: section?.planVersions.find((version) => version.plan === plan)?.title ?? plan,
		slice,
		sliceId: slice?.id ?? sliceRef?.split("/")[1] ?? null,
		section
	};
}
function Where({ place: { project, plan, sliceId } }) {
	return import_jsx_runtime.jsxs("span", {
		className: "flex min-w-0 flex-1 items-baseline",
		children: [import_jsx_runtime.jsxs("span", {
			className: "truncate",
			children: [project, plan === null ? null : ` · ${plan}`]
		}), import_jsx_runtime.jsx("span", {
			className: "flex-none whitespace-pre",
			children: sliceId === null ? null : ` #${sliceId}`
		})]
	});
}
function questionLink({ id, projectId }) {
	return linkTo("/question", {
		project: projectId,
		question: id
	});
}
function commentLink({ id, target }) {
	if (target.kind !== "paragraph") return linkTo("/plans");
	const { projectId, plan, source } = target;
	return linkTo("/plan", {
		project: projectId,
		plan,
		worktree: source.kind === "worktree" ? source.id : null,
		comment: id
	});
}
function replyText({ body, optionLabel }) {
	if (body.option === null) return {
		title: body.note ?? "",
		note: null
	};
	return {
		title: optionLabel ?? "An option of the question as it was then",
		note: body.note
	};
}
function Tag$1({ tone, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-block rounded-md border px-1.5 py-0.5 font-mono text-2xs font-semibold tracking-wider whitespace-nowrap uppercase ${tone === "mint" ? "border-mint/45 bg-mint/8 text-mint" : "border-rose/45 bg-rose/8 text-rose"}`,
		children
	});
}
function TextLink({ to, children }) {
	return import_jsx_runtime.jsx(Link, {
		className: "inline-flex items-center gap-0.5 font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm",
		to,
		children
	});
}
function useFocusKept(target, shown) {
	const last = import_react.useRef(shown);
	import_react.useEffect(() => {
		if (last.current === shown) return;
		last.current = shown;
		if (document.activeElement === document.body) target.current?.focus();
	}, [shown, target]);
}
// client/needs-you/confirm.tsx
function isLost(error) {
	return !(error instanceof ConnectionProblem && error.reason === "refused");
}
function reasonOf(error) {
	return error instanceof ConnectionProblem && !isLost(error) ? error.message : `No answer from ${HERE.server}, so this may not be saved. You can do it again.`;
}
function Confirm({ title, children, action, keep, run, onClose }) {
	const isConnected = useIsConnected();
	const isRunning = import_react.useRef(false);
	const [save, setSave] = import_react.useState({ state: "idle" });
	const confirm = async () => {
		if (isRunning.current) return;
		isRunning.current = true;
		setSave({ state: "saving" });
		try {
			await run();
			onClose();
		} catch (error) {
			setSave({
				state: "failed",
				reason: reasonOf(error)
			});
		}
		isRunning.current = false;
	};
	return import_jsx_runtime.jsxs(Dialog, {
		footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
			onClick: onClose,
			children: keep
		}), import_jsx_runtime.jsx(Button, {
			disabled: !isConnected,
			pending: save.state === "saving",
			tone: "danger",
			onClick: () => {
				confirm();
			},
			children: action
		})] }),
		title,
		onClose,
		children: [import_jsx_runtime.jsx("p", {
			className: "text-sub phone:text-[0.9375rem]",
			children
		}), isConnected ? import_jsx_runtime.jsx(SaveStatus, { save }) : import_jsx_runtime.jsxs("p", {
			className: "mt-2 text-amber",
			children: [
				"This needs ",
				HERE.server,
				", which does not answer now."
			]
		})]
	});
}
function ConfirmDismiss({ question, hasWaitingReply, onClose }) {
	return import_jsx_runtime.jsx(Confirm, {
		action: "Dismiss",
		keep: "Keep it",
		title: "Dismiss this question?",
		run: () => post("dismiss", object({}), dismissRequestSchema.parse({ questionId: question.id })),
		onClose,
		children: `It goes away on every device. ${agentName(question.provider)} gets no answer, and sees that you dismissed the question when it next looks.${hasWaitingReply ? " Your waiting reply is not used." : ""}`
	});
}
function ConfirmClose({ reply, onClose }) {
	return import_jsx_runtime.jsx(Confirm, {
		action: "Close it",
		keep: "Keep waiting",
		title: "Close this without a result?",
		run: () => post("close", object({}), closeRequestSchema.parse({ id: reply.id })),
		onClose,
		children: `${agentName(reply.pickedUpBy ?? "other")} took it and never said what it did. It may still have used it. If it reports a result later, it sees that you closed this.`
	});
}
// client/needs-you/drafts.ts
var PREFIX$1 = "upshot.reply-draft.";
var draftSchema$1 = object({
	id: uuid(),
	revision: int().positive(),
	version: int().positive().nullable(),
	option: string().nullable(),
	note: string(),
	sent: array(replyBodySchema)
});
function readDraft(text) {
	try {
		const value = JSON.parse(text ?? "null");
		return draftSchema$1.safeParse(value).data ?? null;
	} catch {
		return null;
	}
}
function bodyOf$1({ option, note }) {
	const text = note.replace(/[^\P{Cc}\t\n\r]/gu, "").trim();
	return {
		option,
		note: text === "" ? null : text
	};
}
function draftOf({ id, version, body }, { revision }) {
	return {
		id,
		version,
		revision,
		option: body.option,
		note: body.note ?? "",
		sent: []
	};
}
function nextDraft(question, form, changes, newId) {
	const { draft, isOlder } = form;
	if (draft !== null && !isOlder) return {
		...draft,
		...changes
	};
	return {
		id: newId,
		version: null,
		revision: question.revision,
		option: null,
		note: draft?.note ?? "",
		sent: [],
		...changes
	};
}
var listeners = new Set();
function watch(changed) {
	listeners.add(changed);
	addEventListener("storage", changed);
	return () => {
		listeners.delete(changed);
		removeEventListener("storage", changed);
	};
}
function save(questionId, draft) {
	let isSaved = true;
	try {
		if (draft === null) localStorage.removeItem(PREFIX$1 + questionId);
		else localStorage.setItem(PREFIX$1 + questionId, JSON.stringify(draft));
	} catch {
		isSaved = false;
	}
	for (const changed of listeners) changed();
	return isSaved;
}
function useDraft(questionId) {
	const text = import_react.useSyncExternalStore(watch, () => localStorage.getItem(PREFIX$1 + questionId));
	const stored = import_react.useMemo(() => readDraft(text), [text]);
	const [unsaved, setUnsaved] = import_react.useState(null);
	return {
		draft: unsaved ?? stored,
		keep: (draft) => {
			setUnsaved(save(questionId, draft) ? null : draft);
		},
		isOnlyHere: unsaved !== null
	};
}
function tidyDrafts(isNeeded) {
	for (const name of Object.keys(localStorage)) {
		if (!name.startsWith(PREFIX$1)) continue;
		const questionId = name.slice(19);
		const draft = readDraft(localStorage.getItem(name));
		if (draft === null || !isNeeded(draft, questionId)) save(questionId, null);
	}
}
// client/needs-you/send.ts
async function sendDraft(post, questionId, draft) {
	const { id, revision, version, sent } = draft;
	await sendWords(post, {
		kind: "question",
		questionId,
		revision
	}, {
		id,
		version,
		body: bodyOf$1(draft),
		sent
	});
}
// client/needs-you/situation.ts
function situationOf(question, replies, saved) {
	const own = replies.filter(({ target }) => target.kind === "question" && target.questionId === question.id);
	const reply = own.findLast(({ state }) => state !== "outdated") ?? null;
	const all = {
		reply,
		earlier: own.findLast(({ state }) => state === "outdated") ?? null
	};
	const draft = saved === null || isDelivered(saved, own) ? null : saved;
	const isEmpty = draft === null || [{
		option: null,
		note: null
	}, reply?.body].some((body) => body !== void 0 && isSame(bodyOf$1(draft), body));
	const kept = (because) => draft === null || isEmpty ? {
		...all,
		show: reply === null ? "closed" : "reply"
	} : {
		...all,
		show: "kept",
		draft,
		because
	};
	if (question.state === "open" && question.answerIn === "chat") return {
		...all,
		show: "chat"
	};
	if (reply === null) {
		if (question.state !== "open") return kept("closed");
		const isOlder = draft !== null && draft.revision !== question.revision;
		return {
			...all,
			show: "form",
			draft: isOlder ? {
				...draft,
				option: null
			} : draft,
			isEdit: false,
			isOlder
		};
	}
	if (draft === null) return {
		...all,
		show: "reply"
	};
	if (reply.state !== "waiting") return kept("picked-up");
	if (reply.id !== draft.id) return kept("replied");
	const version = isSent(draft, reply) ? reply.version : draft.version;
	if (version === null || version < reply.version) return kept("edited");
	return {
		...all,
		show: "form",
		draft: {
			...draft,
			version
		},
		isEdit: true,
		isOlder: false
	};
}
function isSent({ sent }, { body }) {
	return sent.some((one) => isSame(one, body));
}
function isDelivered(draft, replies) {
	return replies.some((reply) => reply.id === draft.id && isSame(reply.body, bodyOf$1(draft)) && isSent(draft, reply));
}
function isDraftNeeded(draft, questionId, { questions, replies }) {
	return questions.some(({ id }) => id === questionId) && !isDelivered(draft, replies);
}
function changedAt({ outdatedAt, doneAt, pickedUpAt, sentAt }) {
	return outdatedAt ?? doneAt ?? pickedUpAt ?? sentAt;
}
function repliesIn({ questions, replies }, projectId) {
	return replies.flatMap((reply) => {
		const { target } = reply;
		if (target.kind === "paragraph") return projectId === null || target.projectId === projectId ? [{
			reply,
			question: null
		}] : [];
		const question = questions.find(({ id }) => id === target.questionId);
		if (question === void 0 || question.state === "dismissed") return [];
		return projectId === null || question.projectId === projectId ? [{
			reply,
			question
		}] : [];
	}).sort((a, b) => Date.parse(changedAt(b.reply)) - Date.parse(changedAt(a.reply)));
}
function asksAgain({ reply, question }) {
	return reply.state === "outdated" && question?.state === "open";
}
// client/needs-you/answer.ts
function useAnswer(question, replies) {
	const { draft: saved, keep, isOnlyHere } = useDraft(question.id);
	const isConnected = useIsConnected();
	const isSending = import_react.useRef(false);
	const [attempt, setAttempt] = import_react.useState(null);
	const situation = situationOf(question, replies, saved);
	const draft = situation.show === "form" ? situation.draft : null;
	const send = async () => {
		if (situation.show !== "form" || !isConnected || isSending.current || !canSend(question, draft)) return;
		isSending.current = true;
		const words = nextDraft(question, situation, {}, crypto.randomUUID());
		const body = bodyOf$1(words);
		const sent = {
			...words,
			sent: [...words.sent.filter((one) => !isSame(one, body)), body]
		};
		keep(sent);
		const tell = (save) => {
			setAttempt({
				of: nameOf$3(sent),
				save
			});
		};
		tell({ state: "saving" });
		try {
			await sendDraft(post, question.id, words);
			tell({ state: "saved" });
		} catch (error) {
			tell({
				state: "failed",
				reason: isLost(error) ? "No answer came, so this may not be saved. Your text is still here. Send it again: it is saved only once." : reasonOf(error)
			});
		}
		isSending.current = false;
	};
	return {
		situation,
		save: attempt !== null && draft !== null && attempt.of === nameOf$3(draft) ? attempt.save : { state: "idle" },
		isOnlyHere,
		change: (changes) => {
			if (situation.show === "form") keep(nextDraft(question, situation, changes, crypto.randomUUID()));
		},
		edit: (reply, words) => {
			const fresh = draftOf(reply, question);
			keep(words === void 0 ? fresh : {
				...fresh,
				option: words.revision === question.revision ? words.option : null,
				note: words.note
			});
		},
		discard: () => {
			keep(null);
		},
		send
	};
}
function canSend({ options, allowText }, draft) {
	if (draft === null) return false;
	const { option, note } = bodyOf$1(draft);
	if (note !== null && !allowText) return false;
	return option === null ? note !== null : options.some(({ id }) => id === option);
}
function nameOf$3(draft) {
	return JSON.stringify([draft.id, bodyOf$1(draft)]);
}
function useTidyDrafts(inbox) {
	const isConnected = useIsConnected();
	import_react.useEffect(() => {
		if (isConnected && inbox !== null) tidyDrafts((draft, questionId) => isDraftNeeded(draft, questionId, inbox));
	}, [inbox, isConnected]);
}
// shared/attention.ts
function needsYou(inbox, projects, projectId = null) {
	const wanted = (id) => projectId === null || id === projectId;
	const replied = new Set(inbox.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
	const open = inbox.questions.filter((question) => question.state === "open" && wanted(question.projectId));
	const questions = open.filter(({ answerIn, id }) => answerIn === "dashboard" && !replied.has(id));
	const read = new Set(inbox.readPlans.map(planKey));
	const plans = projects.flatMap((project) => project.state === "available" && wanted(project.id) ? project.planVersions.filter(({ state }) => state === "proposed").map((version) => ({
		...version,
		projectId: project.id
	})) : []).filter((version) => !read.has(planKey(version)));
	return {
		questions,
		plans,
		chat: open.filter(({ answerIn }) => answerIn === "chat"),
		count: questions.length + plans.length
	};
}
function planKey({ projectId, plan, hash }) {
	return JSON.stringify([
		projectId,
		plan,
		hash
	]);
}
// client/needs-you/outcome.tsx
function deliveryText({ provider }, presence) {
	const agent = agentName(provider);
	switch (presence) {
		case "running": return `${agent} reads your answer at its next checkpoint. You can change it until then.`;
		case "idle": return `${agent}'s session is idle. It reads your answer when the session next runs. Starting it stays in chat on your PC.`;
		case "unknown": return `${agent} reads your answer at its next checkpoint, or when its session next runs. You can change it until then.`;
	}
}
function Delivery({ question, presence }) {
	const isIdle = presence === "idle";
	return import_jsx_runtime.jsxs("p", {
		className: `flex min-w-50 flex-1 items-start gap-2 text-xs phone:text-sm ${isIdle ? "text-amber" : "text-sub"}`,
		children: [isIdle ? import_jsx_runtime.jsx(Icon, { name: "clock" }) : null, import_jsx_runtime.jsx("span", { children: deliveryText(question, presence) })]
	});
}
function unusedText({ outdatedBecause }, provider) {
	const agent = agentName(provider);
	switch (outdatedBecause) {
		case "question-changed": return `${agent} changed the question after your reply, so it was not used.`;
		case "answered-in-chat": return "The question was answered in chat, so your reply was not used.";
		case "withdrawn": return `${agent} withdrew the question before it read your reply.`;
		case "dismissed": return "The question was dismissed, so your reply was not used.";
		case "paragraph-changed": return "The paragraph changed before an agent read your comment.";
		case "version-gone": return "That version of the plan is gone, and no agent read your comment.";
		case void 0: return "What it was about changed, so it was not used.";
	}
}
var box$1 = "rounded-xl border px-3.5 py-3 phone:rounded-2xl";
function SentReply({ reply }) {
	const now = useNow();
	const { title, note } = replyText(reply);
	const { from, sentAt } = reply;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Your reply",
		className: `${box$1} max-w-130 self-start rounded-br-sm border-edge-strong bg-elev phone:w-full phone:max-w-none`,
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub phone:text-compact",
				children: [
					"Your reply · ",
					clockTime(Date.parse(sentAt), now),
					from.kind === "device" ? ` · ${from.name}` : null
				]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1 text-sm font-semibold whitespace-pre-wrap phone:text-base",
				children: title
			}),
			note === null ? null : import_jsx_runtime.jsx("p", {
				className: "mt-0.5 whitespace-pre-wrap text-sub phone:text-[0.9375rem]",
				children: note
			})
		]
	});
}
var STEPS$1 = [
	["Saved", "sentAt"],
	["Picked up", "pickedUpAt"],
	["Done", "doneAt"]
];
var reached = "border-mint bg-mint";
function Track({ question, reply, presence }) {
	const now = useNow();
	const isStuck = hasNoResult(reply, now);
	const { head, text } = trackWords(question, reply, presence, now);
	const current = {
		waiting: 1,
		"picked-up": 2,
		done: 3,
		outdated: 1
	}[reply.state];
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "What became of it",
		className: `${box$1} max-w-130 border-edge bg-bg phone:max-w-none phone:bg-surface`,
		children: [
			import_jsx_runtime.jsx("ol", {
				className: "mb-3 grid grid-cols-3",
				children: STEPS$1.map(([name, field], index) => {
					const time = reply[field];
					const look = index < current ? reached : index > current ? "border-edge-strong bg-bg" : reply.state === "waiting" ? "border-amber hatched" : "border-mint bg-conic from-mint from-50% to-transparent to-0%";
					return import_jsx_runtime.jsxs("li", {
						className: `relative flex flex-col items-center gap-1 text-xs font-semibold phone:text-compact ${index < current ? "text-ink" : index === current ? "text-sub" : "text-dim"}`,
						children: [
							index === 0 ? null : import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: `absolute top-2 right-1/2 h-0.5 w-full ${index <= current ? "bg-mint" : "bg-edge-strong"}`
							}),
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "relative z-1 grid size-4.5 place-items-center rounded-full bg-bg",
								children: import_jsx_runtime.jsx("span", {
									className: `grid size-4.5 place-items-center rounded-full border-2 ${look}`,
									children: index < current ? import_jsx_runtime.jsx("span", { className: "h-1 w-2 -translate-y-px -rotate-45 border-b-2 border-l-2 border-on-fill" }) : null
								})
							}),
							name,
							import_jsx_runtime.jsx("span", {
								className: "min-h-4 font-mono text-2xs font-medium text-dim phone:text-xs",
								children: time === null ? import_jsx_runtime.jsx("span", {
									className: "sr-only",
									children: "not yet"
								}) : clockTime(Date.parse(time), now)
							})
						]
					}, name);
				})
			}),
			import_jsx_runtime.jsx("h3", {
				className: "text-sm font-semibold phone:text-base",
				children: head
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-0.5 text-sub phone:text-[0.9375rem]",
				children: text
			}),
			isStuck ? import_jsx_runtime.jsx(CloseButton, { reply }) : null
		]
	});
}
function trackWords(question, reply, presence, now) {
	const agent = agentName(reply.pickedUpBy ?? question.provider);
	const ago = (time) => time === null ? "some time" : shortDuration(now - Date.parse(time));
	switch (reply.state) {
		case "waiting": return {
			head: presence === "idle" ? "Saved. The agent is idle" : `Waiting for ${agent === "The agent" ? "the agent" : agent} to read it`,
			text: deliveryText(question, presence)
		};
		case "picked-up": return hasNoResult(reply, now) ? {
			head: "Picked up, no result",
			text: `${agent} read this ${ago(reply.pickedUpAt)} ago and has not said what it did. Ask in chat, or close it.`
		} : {
			head: `${agent} picked it up`,
			text: `Read ${ago(reply.pickedUpAt)} ago. To change course now, tell the agent in chat.`
		};
		case "done": return reply.result === "Closed by you" ? {
			head: CLOSED_BY_PERSON,
			text: `${agent} read it and never said what it did.`
		} : {
			head: "Done",
			text: `Finished ${ago(reply.doneAt)} ago. Nothing more is needed from you here.`
		};
		case "outdated": return {
			head: "Not used",
			text: unusedText(reply, question.provider)
		};
	}
}
function CloseButton({ reply }) {
	const [isAsking, setAsking] = import_react.useState(false);
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
		className: "mt-2.5",
		disabled: !isConnected,
		onClick: () => {
			setAsking(true);
		},
		children: "Close without a result"
	}), isAsking ? import_jsx_runtime.jsx(ConfirmClose, {
		reply,
		onClose: () => {
			setAsking(false);
		}
	}) : null] });
}
function Result({ question, reply }) {
	const now = useNow();
	if (reply.state !== "done" || reply.result === null || reply.result === "Closed by you") return null;
	const provider = reply.pickedUpBy ?? question.provider;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "What the agent did",
		className: `${box$1} ml-4 max-w-126 border-edge bg-bg phone:max-w-none`,
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-1.5 text-xs text-sub phone:text-compact",
			children: [
				import_jsx_runtime.jsx(ProviderMark, { provider }),
				import_jsx_runtime.jsx("b", {
					className: "font-semibold text-ink",
					children: agentName(provider)
				}),
				reply.doneAt === null ? null : ` · ${clockTime(Date.parse(reply.doneAt), now)}`
			]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 whitespace-pre-wrap phone:text-[0.9375rem]",
			children: reply.result
		})]
	});
}
function KeptText({ question, draft, because, reply, onUse, onDiscard }) {
	const [copied, setCopied] = import_react.useState("no");
	const { note } = bodyOf$1(draft);
	const label = draft.revision === question.revision ? question.options.find(({ id }) => id === draft.option)?.label : void 0;
	const text = [draft.option === null ? null : label ?? "An option of the question as it was then", note].filter((part) => part !== null).join("\n\n");
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied("yes");
		} catch {
			setCopied("failed");
		}
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "kept",
		className: `${box$1} border-amber/40 bg-amber/8`,
		children: [
			import_jsx_runtime.jsxs("h3", {
				className: "flex items-center gap-2 font-semibold text-amber phone:text-base",
				id: "kept",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), keptTitle(question, because, reply)]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1",
				children: because === "picked-up" || because === "closed" ? "What you wrote was not sent. Copy it if you still need it, for example for the chat." : "What you wrote was not sent. It can take the place of the reply below until an agent reads that."
			}),
			import_jsx_runtime.jsx("blockquote", {
				className: "mt-2 max-h-60 overflow-y-auto rounded-lg border border-edge bg-bg px-3 py-2 whitespace-pre-wrap select-text",
				tabIndex: 0,
				children: text
			}),
			import_jsx_runtime.jsxs("div", {
				className: "mt-2.5 flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx(Button, {
						onClick: () => {
							copy();
						},
						children: "Copy text"
					}),
					onUse === null ? null : import_jsx_runtime.jsx(Button, {
						onClick: onUse,
						children: "Use it instead"
					}),
					import_jsx_runtime.jsx(Button, {
						tone: "danger",
						onClick: onDiscard,
						children: "Delete it"
					}),
					import_jsx_runtime.jsx("span", {
						className: "text-sub",
						role: "status",
						children: copied === "yes" ? "Copied." : copied === "failed" ? "The browser did not allow that. Select the text to copy it." : null
					})
				]
			})
		]
	});
}
function keptTitle(question, because, reply) {
	switch (because) {
		case "picked-up": return `${agentName(reply?.pickedUpBy ?? question.provider)} already picked this up`;
		case "edited": return `This reply was changed ${fromWhere(reply)}`;
		case "replied": return `A reply was already sent ${fromWhere(reply)}`;
		case "closed": return closedTitle(question);
	}
}
function fromWhere(reply) {
	return reply?.from.kind === "device" ? `from ${reply.from.name}` : "on your PC";
}
function closedTitle({ state, provider }) {
	return state === "dismissed" ? "This question was dismissed" : state === "withdrawn" ? `${agentName(provider)} withdrew this question` : "This question was answered";
}
function AwayNote({ isOnlyHere }) {
	return import_jsx_runtime.jsxs("p", {
		className: "flex items-start gap-2 text-xs text-amber phone:text-compact",
		children: [import_jsx_runtime.jsx(Icon, { name: "offline" }), import_jsx_runtime.jsx("span", { children: `Can't send while ${HERE.server} does not answer. ${isOnlyHere ? "Your draft is in this page only." : `Your draft stays ${HERE.place}.`}` })]
	});
}
// client/needs-you/words.ts
var AGENTS = [
	"claude",
	"codex",
	"antigravity"
];
function agentPresence({ sliceRef, provider }, project) {
	if (sliceRef === null || project?.state !== "available") return "unknown";
	const tasks = project.tasks.filter((task) => task.sliceRef === sliceRef && isOf(task.harness, provider));
	if (tasks.some(({ active, evidence }) => active && evidence === "current")) return "running";
	return tasks.length > 0 && tasks.every(({ active }) => !active) ? "idle" : "unknown";
}
function isOf(harness, provider) {
	const named = AGENTS.find((agent) => harness?.toLowerCase().startsWith(agent));
	return named === void 0 || named === provider;
}
function inOrder(questions, projects) {
	const rank = (question) => (question.previous === null ? 0 : 2) + (agentPresence(question, projects.find(({ id }) => id === question.projectId)) === "idle" ? 1 : 0);
	return questions.toSorted((a, b) => rank(a) - rank(b) || Date.parse(askedAt(a)) - Date.parse(askedAt(b)));
}
function askedAt({ previous, askedAt: first }) {
	return previous?.changedAt ?? first;
}
function changedWords(before, after) {
	const [old, now] = [before, after].map((text) => text.match(/[\p{L}\p{N}]+|\s+|./gsu) ?? []);
	if (old === void 0 || now === void 0) return [
		"",
		after,
		""
	];
	const shorter = Math.min(old.length, now.length);
	let start = 0;
	while (start < shorter && old[start] === now[start]) start += 1;
	let end = 0;
	while (end < shorter - start && old.at(-1 - end) === now.at(-1 - end)) end += 1;
	return [
		now.slice(0, start).join(""),
		now.slice(start, now.length - end).join(""),
		now.slice(now.length - end).join("")
	];
}
// client/needs-you/lists.tsx
function useNeeds({ questions, plans, chat }, projects, linkOf) {
	const now = useNow();
	const ofQuestion = (question) => {
		const { id, provider, previous, text, answerIn } = question;
		const agent = agentName(provider);
		const isIdle = agentPresence(question, projects.find((project) => project.id === question.projectId)) === "idle";
		const age = now - Date.parse(askedAt(question));
		const common = {
			key: id,
			to: linkOf(question),
			text,
			time: age < 6e4 ? "now" : shortDuration(age),
			where: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(ProviderMark, { provider }), import_jsx_runtime.jsx(Where, { place: placeOf$3(question, projects) })] })
		};
		if (answerIn === "chat") return {
			...common,
			kind: "chat",
			isUrgent: false,
			foot: `Answer in ${provider === "other" ? "the agent" : agent}'s chat`,
			action: "Read"
		};
		const foot = isIdle ? `${agent} is idle and reads it at its next run` : `${agent} waits for your answer`;
		return previous === null ? {
			...common,
			kind: "question",
			isUrgent: !isIdle,
			foot,
			action: "Answer"
		} : {
			...common,
			kind: "changed",
			isUrgent: !isIdle,
			foot,
			action: "Read again"
		};
	};
	const ofPlan = ({ projectId, plan, title, source }) => {
		const to = linkTo("/plan", {
			project: projectId,
			plan,
			worktree: source.kind === "worktree" ? source.id : null
		});
		const { project } = placeOf$3({
			projectId,
			plan: null,
			sliceRef: null
		}, projects);
		return {
			key: to,
			to,
			kind: "plan",
			text: title,
			time: null,
			isUrgent: false,
			action: "Read",
			where: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 flex-none",
				name: "document"
			}), import_jsx_runtime.jsx(Where, { place: {
				project,
				plan: "New plan",
				sliceId: null
			} })] }),
			foot: source.kind === "default" ? "On the default branch" : source.branch === null ? "In a worktree without a branch" : `On branch ${source.branch}`
		};
	};
	return [
		{
			title: "Questions",
			needs: inOrder(questions, projects).map(ofQuestion)
		},
		{
			title: "Plans to read",
			needs: plans.map(ofPlan)
		},
		{
			title: "Waiting in chat",
			needs: chat.map(ofQuestion)
		}
	].filter(({ needs }) => needs.length > 0);
}
var STRIPES = {
	question: "hatched",
	changed: "bg-rose",
	plan: "bg-sky",
	chat: "bg-dim"
};
var DOTS = {
	question: "border-amber hatched",
	changed: "border-rose bg-rose/45",
	plan: "border-sky",
	chat: "border-dim"
};
function Group$1({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "mt-5",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "label mb-2.5",
			children: [
				title,
				" ",
				count === void 0 ? null : import_jsx_runtime.jsx("span", {
					className: "text-ink",
					children: count
				})
			]
		}), children]
	});
}
function NeedCards({ needs: all, projects }) {
	return useNeeds(all, projects, questionLink).map(({ title, needs }) => import_jsx_runtime.jsx(Group$1, {
		count: needs.length,
		title,
		children: import_jsx_runtime.jsx("ul", {
			className: "flex flex-col gap-2.5",
			children: needs.map(({ key, to, kind, where, text, time, isUrgent, foot, action }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Link, {
				className: "relative block overflow-hidden rounded-2xl border border-edge bg-surface py-3 pr-3.5 pl-5 hover:bg-panel",
				to,
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: `absolute inset-y-0 left-0 w-1.25 ${STRIPES[kind]}`
					}),
					import_jsx_runtime.jsxs("span", {
						className: "flex items-center gap-2 text-sm text-sub",
						children: [where, time === null ? null : import_jsx_runtime.jsx("span", {
							className: `flex-none font-mono text-compact font-semibold ${isUrgent ? "text-amber" : "text-dim"}`,
							children: time
						})]
					}),
					kind === "changed" ? import_jsx_runtime.jsx("span", {
						className: "mt-1.5 block",
						children: import_jsx_runtime.jsx(Tag$1, {
							tone: "rose",
							children: "Question changed"
						})
					}) : null,
					import_jsx_runtime.jsx("span", {
						className: "mt-1.5 line-clamp-6 text-[1.0625rem]/snug font-semibold",
						children: text
					}),
					import_jsx_runtime.jsxs("span", {
						className: "mt-2 flex items-center justify-between gap-3 text-sm text-sub",
						children: [import_jsx_runtime.jsx("span", {
							className: "min-w-0",
							children: foot
						}), import_jsx_runtime.jsxs("span", {
							className: "flex flex-none items-center gap-1 text-[0.9375rem] font-semibold text-mint",
							children: [action, import_jsx_runtime.jsx(Icon, { name: "forward" })]
						})]
					})
				]
			}) }, key))
		})
	}, title));
}
var ROW = `flex gap-3 border-l-2 border-transparent px-3.5 py-3 -outline-offset-2 hover:bg-hover
  aria-[current=true]:border-mint aria-[current=true]:bg-mint/10`;
function NeedRows({ needs: all, projects, selected, linkOf }) {
	return useNeeds(all, projects, linkOf).map(({ title, needs }) => import_jsx_runtime.jsx(RowGroup, {
		title,
		children: import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-edge",
			children: needs.map(({ key, to, kind, where, text, time, isUrgent, foot }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Link, {
				preventScrollReset: true,
				"aria-current": key === selected ? "true" : void 0,
				className: ROW,
				to,
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: `mt-0.5 size-3.25 flex-none rounded-full border-[1.5px] ${DOTS[kind]}`
					}),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							import_jsx_runtime.jsx("span", {
								className: "line-clamp-3 font-semibold",
								children: text
							}),
							import_jsx_runtime.jsx("span", {
								className: "mt-0.5 flex items-center gap-1.5 text-xs text-sub",
								children: where
							}),
							import_jsx_runtime.jsx("span", {
								className: `block text-xs ${kind === "changed" ? "text-rose" : "text-dim"}`,
								children: kind === "changed" ? "Question changed" : foot
							})
						]
					}),
					time === null ? null : import_jsx_runtime.jsx("span", {
						className: `flex-none font-mono text-xs ${isUrgent ? "text-amber" : "text-dim"}`,
						children: time
					})
				]
			}) }, key))
		})
	}, title));
}
function RowGroup({ title, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "border-t border-edge",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label px-3.5 pt-3 pb-1.5",
			children: title
		}), children]
	});
}
function ReplyRows({ listed, projects, selected = null, linkOf = questionLink }) {
	const now = useNow();
	return import_jsx_runtime.jsx("ul", {
		className: "divide-y divide-edge overflow-hidden phone:rounded-2xl phone:border phone:border-edge phone:bg-surface",
		children: listed.map(({ reply, question }) => {
			const { target, state } = reply;
			const { title } = replyText(reply);
			const isStuck = hasNoResult(reply, now);
			const about = target.kind === "paragraph" ? `On: ${target.excerpt}` : `You: ${title}`;
			const place = question !== null ? placeOf$3(question, projects) : target.kind === "paragraph" ? placeOf$3({
				...target,
				sliceRef: null
			}, projects) : null;
			return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs(Link, {
				preventScrollReset: question !== null,
				"aria-current": question?.id === selected ? "true" : void 0,
				className: ROW,
				to: question === null ? commentLink(reply) : linkOf(question),
				children: [import_jsx_runtime.jsxs("span", {
					className: "min-w-0 flex-1",
					children: [
						import_jsx_runtime.jsx("span", {
							className: "line-clamp-2 font-semibold phone:text-[0.9375rem]",
							children: question?.text ?? title
						}),
						import_jsx_runtime.jsx("span", {
							className: "mt-0.5 line-clamp-1 text-sub phone:text-sm",
							children: about
						}),
						place === null ? null : import_jsx_runtime.jsxs("span", {
							className: "flex items-center gap-1 text-xs text-dim phone:text-sm",
							children: [question === null ? import_jsx_runtime.jsx("span", {
								className: "flex-none",
								children: "Comment ·"
							}) : null, import_jsx_runtime.jsx(Where, { place })]
						})
					]
				}), import_jsx_runtime.jsxs("span", {
					className: "flex flex-none flex-col items-end gap-0.5",
					children: [
						import_jsx_runtime.jsx(ReplyMark, { state }),
						isStuck ? import_jsx_runtime.jsx("span", {
							className: "text-xs text-amber",
							children: "no result"
						}) : null,
						import_jsx_runtime.jsx("span", {
							className: "font-mono text-2xs text-dim phone:text-xs",
							children: clockTime(Date.parse(changedAt(reply)), now)
						})
					]
				})]
			}), question === null && isStuck ? import_jsx_runtime.jsx("div", {
				className: "px-3.5 pb-3",
				children: import_jsx_runtime.jsx(CloseButton, { reply })
			}) : null] }, reply.id);
		})
	});
}
// client/needs-you/form.tsx
var CHOICE = `group relative flex cursor-pointer items-start gap-3 rounded-xl border border-edge bg-bg px-3 py-2.5 hover:border-edge-strong
  has-checked:border-mint has-checked:bg-mint/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mint
  phone:min-h-12 phone:rounded-2xl phone:bg-surface phone:px-3.5 phone:py-3.5`;
function ReplyForm({ id, question: { options, allowText }, form: { draft }, answer }) {
	const name = import_react.useId();
	const chosen = options.find((option) => option.id === draft?.option);
	return import_jsx_runtime.jsxs("form", {
		className: "flex flex-col gap-3.5",
		id,
		onKeyDown: (event) => {
			if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
		},
		onSubmit: (event) => {
			event.preventDefault();
			answer.send();
		},
		children: [options.length === 0 ? null : import_jsx_runtime.jsxs("fieldset", {
			className: "flex min-w-0 flex-col gap-2",
			children: [
				import_jsx_runtime.jsx("legend", {
					className: "label mb-2",
					children: "Choose one"
				}),
				options.map((option) => {
					const about = `${name}-${option.id}`;
					return import_jsx_runtime.jsxs("label", {
						className: CHOICE,
						children: [
							import_jsx_runtime.jsx("input", {
								"aria-describedby": `${about}-tag ${about}-effect`,
								"aria-labelledby": `${about}-label`,
								checked: option === chosen,
								className: "absolute inset-0 size-full cursor-pointer opacity-0",
								name,
								type: "radio",
								onChange: () => {
									answer.change({ option: option.id });
								}
							}),
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "mt-px grid size-4 flex-none place-items-center rounded-full border-2 border-control group-has-checked:border-mint phone:size-5.5",
								children: import_jsx_runtime.jsx("span", { className: "size-2 rounded-full bg-mint opacity-0 group-has-checked:opacity-100 phone:size-3" })
							}),
							import_jsx_runtime.jsxs("span", {
								className: "min-w-0 flex-1",
								children: [import_jsx_runtime.jsxs("span", {
									className: "flex flex-wrap items-center gap-x-2 gap-y-1",
									children: [import_jsx_runtime.jsx("span", {
										className: "text-sm font-semibold phone:text-base",
										id: `${about}-label`,
										children: option.label
									}), import_jsx_runtime.jsx("span", {
										id: `${about}-tag`,
										children: option.suggested ? import_jsx_runtime.jsx(Tag$1, {
											tone: "mint",
											children: "Agent suggests"
										}) : null
									})]
								}), import_jsx_runtime.jsx("span", {
									className: "block whitespace-pre-wrap text-sub phone:mt-0.5 phone:text-[0.9375rem]",
									id: `${about}-effect`,
									children: option.effect
								})]
							})
						]
					}, option.id);
				}),
				chosen === void 0 || !allowText ? null : import_jsx_runtime.jsx("button", {
					className: "self-start font-semibold text-mint hover:underline phone:min-h-11 phone:text-sm",
					type: "button",
					onClick: ({ currentTarget }) => {
						currentTarget.form?.querySelector("input")?.focus();
						answer.change({ option: null });
					},
					children: "Choose none of them"
				})
			]
		}), allowText ? import_jsx_runtime.jsx(Field, {
			label: options.length === 0 ? "Your answer" : "Add a note, or write your own answer",
			children: (control) => import_jsx_runtime.jsx("textarea", {
				...control,
				className: `${control.className} block field-sizing-content max-h-96 min-h-20 resize-y phone:min-h-24`,
				maxLength: 4e3,
				placeholder: options.length === 0 ? void 0 : "Optional",
				value: draft?.note ?? "",
				onChange: ({ currentTarget: { value } }) => {
					answer.change({ note: value });
				}
			})
		}) : null]
	});
}
function SendBar({ id, question, form: { draft, isEdit }, answer: { save, isOnlyHere, discard }, delivery }) {
	const isConnected = useIsConnected();
	const connection = useConnection();
	const isAway = !isConnected && connection !== "connecting" && connection !== "reconnecting";
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-1.5",
		children: [
			isAway ? import_jsx_runtime.jsx(AwayNote, { isOnlyHere }) : null,
			isOnlyHere && !isAway ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-amber phone:text-compact",
				children: "This browser has no room to keep your draft. It is in this page only, so send it before you leave."
			}) : null,
			save.state === "idle" ? null : import_jsx_runtime.jsx(SaveStatus, { save }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-2 phone:flex-nowrap",
				children: [
					import_jsx_runtime.jsx(Button, {
						className: "phone:flex-1",
						disabled: !isConnected || !canSend(question, draft),
						form: id,
						pending: save.state === "saving" || save.state === "saved",
						tone: "primary",
						type: "submit",
						children: isEdit ? "Send the change" : "Send reply"
					}),
					isEdit ? import_jsx_runtime.jsx(Button, {
						tone: "quiet",
						onClick: discard,
						children: "Keep the old one"
					}) : null,
					delivery
				]
			})
		]
	});
}
// client/needs-you/question.tsx
function QuestionView({ formId, question, presence, answer, actions }) {
	const now = useNow();
	const isConnected = useIsConnected();
	const [isDismissing, setDismissing] = import_react.useState(false);
	const outcome = import_react.useRef(null);
	const { situation } = answer;
	const { show, reply, earlier } = situation;
	useFocusKept(outcome, `${show} ${reply?.state ?? ""}`);
	const { previous, provider, text, detail } = question;
	const isChanged = previous !== null && question.state === "open" && reply === null;
	const [start, changed, end] = isChanged ? changedWords(previous.text, text) : [
		text,
		"",
		""
	];
	const shown = reply ?? (isChanged ? null : earlier);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("p", {
			className: "sr-only",
			role: "status",
			children: announcementOf(question, answer, presence, now)
		}),
		isChanged ? import_jsx_runtime.jsx(Changed, {
			answer,
			earlier,
			question
		}) : null,
		import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-1.5 text-sub phone:text-sm",
			children: [import_jsx_runtime.jsx(ProviderMark, { provider }), import_jsx_runtime.jsxs("span", { children: [
				import_jsx_runtime.jsx("b", {
					className: "font-semibold text-ink",
					children: agentName(provider)
				}),
				" ",
				isChanged ? "asks now" : "asked",
				" · ",
				clockTime(Date.parse(isChanged ? askedAt(question) : question.askedAt), now)
			] })]
		}),
		import_jsx_runtime.jsxs("h2", {
			className: "text-xl/snug font-semibold whitespace-pre-wrap phone:-mt-1.5 phone:text-[1.375rem]/snug phone:font-bold",
			children: [
				start,
				changed === "" ? null : import_jsx_runtime.jsx("ins", {
					className: "rounded-sm bg-mint/15 decoration-mint decoration-2 underline-offset-4",
					children: changed
				}),
				end
			]
		}),
		detail === null ? null : import_jsx_runtime.jsx("p", {
			className: "max-w-[75ch] text-sm/relaxed whitespace-pre-wrap text-sub phone:-mt-1.5 phone:text-[0.9375rem]/relaxed",
			children: detail
		}),
		import_jsx_runtime.jsxs("div", {
			ref: outcome,
			className: "flex flex-col gap-3.5 outline-none",
			tabIndex: -1,
			children: [
				show === "chat" ? import_jsx_runtime.jsx(ChatOnly, { question }) : null,
				show === "closed" ? import_jsx_runtime.jsx("h3", {
					className: "text-sm font-semibold phone:text-base",
					children: closedTitle(question)
				}) : null,
				show === "kept" ? import_jsx_runtime.jsx(KeptText, {
					because: situation.because,
					draft: situation.draft,
					question,
					reply,
					onDiscard: answer.discard,
					onUse: reply?.state === "waiting" ? () => {
						answer.edit(reply, situation.draft);
					} : null
				}) : null,
				show === "form" ? import_jsx_runtime.jsx(ReplyForm, {
					answer,
					form: situation,
					id: formId,
					question
				}) : null,
				show === "form" || shown === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
					import_jsx_runtime.jsx(SentReply, { reply: shown }),
					import_jsx_runtime.jsx(Track, {
						presence,
						question,
						reply: shown
					}),
					import_jsx_runtime.jsx(Result, {
						question,
						reply: shown
					})
				] }),
				actions
			]
		}),
		question.state === "open" ? import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-edge pt-3.5 phone:mt-2",
			children: [import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				tone: "danger",
				onClick: () => {
					setDismissing(true);
				},
				children: "Dismiss question"
			}), import_jsx_runtime.jsx("p", {
				className: "min-w-50 flex-1 text-xs text-dim phone:text-compact",
				children: "For a question that needs no answer any more, for example because its agent is gone."
			})]
		}) : null,
		isDismissing ? import_jsx_runtime.jsx(ConfirmDismiss, {
			hasWaitingReply: reply?.state === "waiting",
			question,
			onClose: () => {
				setDismissing(false);
			}
		}) : null
	] });
}
function actionsOf({ formId, question, presence, answer }, isPhone) {
	const { situation } = answer;
	if (situation.show === "form") return import_jsx_runtime.jsx(SendBar, {
		answer,
		delivery: isPhone ? null : import_jsx_runtime.jsx(Delivery, {
			presence,
			question
		}),
		form: situation,
		id: formId,
		question
	});
	const { reply } = situation;
	if (situation.show !== "reply" || reply?.state !== "waiting") return null;
	return import_jsx_runtime.jsx("div", {
		className: "flex",
		children: import_jsx_runtime.jsx(Button, {
			className: "phone:flex-1",
			onClick: () => {
				answer.edit(reply);
			},
			children: "Change reply"
		})
	});
}
function announcementOf(question, { situation }, presence, now) {
	const { show, reply } = situation;
	if (show === "kept") return keptTitle(question, situation.because, reply);
	if (show === "closed") return closedTitle(question);
	return show === "reply" && reply !== null ? trackWords(question, reply, presence, now).head : "";
}
function Changed({ question: { previous, provider, allowText }, earlier, answer }) {
	const now = useNow();
	if (previous === null) return null;
	const { situation } = answer;
	const changed = `${agentName(provider)} changed the question ${shortDuration(now - Date.parse(previous.changedAt))} ago`;
	const old = earlier === null ? null : replyText(earlier);
	const asNote = old === null ? null : [old.title, old.note].filter((part) => part !== null).join("\n\n");
	const hasNote = situation.show !== "form" || (situation.draft?.note ?? "") !== "";
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "changed",
		className: "rounded-xl border border-rose/50 bg-rose/8 px-3.5 py-3 phone:rounded-2xl",
		children: [
			import_jsx_runtime.jsxs("h2", {
				className: "flex items-center gap-2 font-semibold text-rose phone:text-[1.0625rem]",
				id: "changed",
				children: [import_jsx_runtime.jsx(Icon, { name: "warning" }), "The question changed"]
			}),
			import_jsx_runtime.jsx("p", {
				className: "mt-1 phone:text-[0.9375rem]",
				children: earlier === null ? `${changed}.` : `You answered the earlier wording at ${clockTime(Date.parse(earlier.sentAt), now)}. ${changed}, so your reply was not used.`
			}),
			import_jsx_runtime.jsxs("details", {
				className: "group mt-1",
				children: [import_jsx_runtime.jsxs("summary", {
					className: "inline-flex items-center gap-1.5 font-semibold text-sub phone:min-h-11 phone:text-sm",
					children: [import_jsx_runtime.jsx(Icon, {
						className: "size-3.5 group-open:rotate-90",
						name: "forward"
					}), earlier === null ? "Earlier question" : "Earlier question and your reply"]
				}), import_jsx_runtime.jsxs("dl", {
					className: "mt-1.5 flex flex-col gap-2 [&_dd]:whitespace-pre-wrap [&_dt]:text-xs [&_dt]:text-sub",
					children: [
						import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("dt", { children: "Earlier question" }), import_jsx_runtime.jsx("dd", { children: previous.text })] }),
						old === null ? null : import_jsx_runtime.jsxs("div", { children: [
							import_jsx_runtime.jsx("dt", { children: "Your reply" }),
							import_jsx_runtime.jsx("dd", { children: old.title }),
							old.note === null ? null : import_jsx_runtime.jsx("dd", { children: old.note })
						] }),
						previous.reason === null ? null : import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("dt", { children: "Why it changed" }), import_jsx_runtime.jsx("dd", { children: previous.reason })] })
					]
				})]
			}),
			asNote === null || hasNote || !allowText ? null : import_jsx_runtime.jsx("div", {
				className: "mt-2",
				children: import_jsx_runtime.jsx(Button, {
					onClick: () => {
						answer.change({ note: asNote.slice(0, 4e3) });
					},
					children: "Use my earlier reply as the note"
				})
			})
		]
	});
}
function ChatOnly({ question: { provider } }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge-strong bg-panel px-3.5 py-3 phone:rounded-2xl",
		children: [import_jsx_runtime.jsxs("h3", {
			className: "flex items-center gap-2 font-semibold phone:text-base",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-4 text-sub",
				name: "message"
			}), `Answer this in ${provider === "other" ? "the agent" : agentName(provider)}'s chat`]
		}), import_jsx_runtime.jsx("p", {
			className: "mt-1 text-sub phone:text-[0.9375rem]",
			children: "It is here so that you know about it. A reply from here would not reach the agent, so there is nothing to fill in."
		})]
	});
}
// client/needs-you/slice.tsx
var STATES$2 = {
	proposed: ["planning", "Proposed"],
	authorized: ["not-started", "Ready to start"],
	"in progress": ["implementation", "In progress"],
	merged: ["merged", "Merged"],
	"not kept": ["not-started", "Not kept"],
	superseded: ["not-started", "Superseded"]
};
function statusOf(slice, { question, reply, presence }, now) {
	if (reply?.state === "waiting") return {
		stage: "waiting",
		text: "Waits until the agent reads your reply"
	};
	if (question.state === "open" && slice.state !== "merged") {
		if (question.answerIn === "chat") return {
			stage: "waiting",
			text: `Waiting on you in ${question.provider === "other" ? "the agent" : agentName(question.provider)}'s chat`
		};
		const time = shortDuration(now - Date.parse(askedAt(question)));
		return {
			stage: "waiting",
			text: presence === "idle" ? `Waiting on you for ${time}, agent idle` : `Waiting on you for ${time}`
		};
	}
	const [stage, text] = STATES$2[slice.state];
	return {
		stage,
		text
	};
}
function SliceCard$2(props) {
	const now = useNow();
	const { question: { projectId }, place: { slice } } = props;
	if (slice === null) return null;
	const { stage, text } = statusOf(slice, props, now);
	return import_jsx_runtime.jsxs(Link, {
		className: "flex min-h-14 items-center gap-3 rounded-2xl border border-edge bg-surface px-3.5 py-2.5 hover:bg-panel",
		to: linkTo("/slice", {
			project: projectId,
			slice: slice.ref
		}),
		children: [
			import_jsx_runtime.jsx(StageMark, { stage }),
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 flex-1",
				children: [import_jsx_runtime.jsxs("span", {
					className: "block truncate text-[0.9375rem] font-semibold",
					children: [
						"#",
						slice.id,
						" ",
						slice.title
					]
				}), import_jsx_runtime.jsx("span", {
					className: `block text-sm ${stage === "waiting" ? "text-amber" : "text-sub"}`,
					children: text
				})]
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-5 text-dim",
				name: "forward"
			})
		]
	});
}
function SliceAside(props) {
	const now = useNow();
	const { question: { projectId }, place: { slice, plan } } = props;
	if (slice === null) return null;
	const { stage, text } = statusOf(slice, props, now);
	const { startedAt, merge, prs } = slice;
	const facts = [
		...startedAt === null ? [] : [["Started", clockTime(Date.parse(startedAt), now)]],
		...merge === null ? [] : [["Merge", merge === "on green" ? "when its checks pass" : "after your test"]],
		...prs.length === 0 ? [] : [["Pull request", prs.map(({ number }) => `#${String(number)}`).join(", ")]]
	];
	return import_jsx_runtime.jsxs("aside", {
		"aria-label": "The slice",
		className: "flex flex-col gap-2.5 rounded-xl border border-edge bg-surface p-3.5 compact:hidden",
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "flex items-center gap-1.5 text-xs text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "truncate",
					children: plan
				}), import_jsx_runtime.jsx(SliceNumber, { id: slice.id })]
			}),
			import_jsx_runtime.jsx("h2", {
				className: "text-sm/tight font-semibold",
				children: slice.title
			}),
			import_jsx_runtime.jsxs("p", {
				className: `flex items-center gap-1.75 font-semibold ${stage === "waiting" ? "text-amber" : "text-sub"}`,
				children: [import_jsx_runtime.jsx(StageMark, { stage }), text]
			}),
			facts.length === 0 ? null : import_jsx_runtime.jsx("dl", {
				className: "flex flex-col gap-1.5",
				children: facts.map(([name, value]) => import_jsx_runtime.jsxs("div", {
					className: "flex justify-between gap-3",
					children: [import_jsx_runtime.jsx("dt", {
						className: "text-dim",
						children: name
					}), import_jsx_runtime.jsx("dd", {
						className: "text-right font-mono text-xs",
						children: value
					})]
				}, name))
			}),
			import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plan", {
					project: projectId,
					plan: slice.plan,
					slice: slice.ref
				}),
				children: "Read this slice in the plan"
			})
		]
	});
}
function SliceNumber({ id }) {
	return import_jsx_runtime.jsxs("span", {
		className: "flex-none rounded-md border border-edge-strong bg-elev px-1.5 text-xs font-semibold text-ink",
		children: ["#", id]
	});
}
// client/needs-you/desk.tsx
function Desk({ path, inbox, projects }) {
	const { project, question: named } = useParameters();
	const needs = needsYou(inbox, projects, project);
	const waiting = needs.count + needs.chat.length;
	const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
	const [first] = [...path === "/replies" ? [] : [...inOrder(needs.questions, projects), ...needs.chat], ...path === "/needs-you" ? [] : replied.flatMap(({ question }) => question === null ? [] : [question])];
	const [opened, setOpened] = import_react.useState(first?.id ?? null);
	if (opened === null && first !== void 0) setOpened(first.id);
	const selected = named ?? opened;
	const question = inbox.questions.find(({ id }) => id === selected);
	const linkOf = ({ id }) => linkTo(path, {
		project,
		question: id
	});
	return import_jsx_runtime.jsx(Screen, {
		title: "Questions and replies",
		children: import_jsx_runtime.jsxs("div", {
			className: "grid grid-cols-[23.75rem_minmax(0,1fr)_18.75rem] items-start gap-3.5 compact:grid-cols-[21.25rem_minmax(0,1fr)] max-[900px]:grid-cols-1",
			children: [import_jsx_runtime.jsxs("section", {
				"aria-label": "List",
				className: "overflow-hidden rounded-xl border border-edge bg-surface",
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "flex flex-col gap-2.5 p-3.5",
						children: [import_jsx_runtime.jsx("p", {
							"aria-hidden": "true",
							className: "text-sm font-semibold",
							children: "Questions and replies"
						}), import_jsx_runtime.jsxs(Tabs, {
							className: "self-start",
							label: "Questions and replies",
							children: [
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/needs-you",
									to: linkTo("/needs-you", { project }),
									children: ["Needs you ", import_jsx_runtime.jsx(Count, { children: needs.count })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/replies",
									to: linkTo("/replies", { project }),
									children: ["Replied ", import_jsx_runtime.jsx(Count, { children: replied.length })]
								}),
								import_jsx_runtime.jsxs(Tab, {
									isCurrent: path === "/question",
									to: linkTo("/question", { project }),
									children: ["All ", import_jsx_runtime.jsx(Count, { children: waiting + replied.length })]
								})
							]
						})]
					}),
					path === "/replies" ? null : import_jsx_runtime.jsx(NeedRows, {
						linkOf,
						needs,
						projects,
						selected
					}),
					path === "/needs-you" && waiting === 0 ? import_jsx_runtime.jsx(Nothing$2, { children: "No agent waits for you, and you have read every proposed plan." }) : null,
					path !== "/needs-you" && replied.length > 0 ? import_jsx_runtime.jsx(RowGroup, {
						title: "Replied",
						children: import_jsx_runtime.jsx(ReplyRows, {
							linkOf,
							listed: replied,
							projects,
							selected
						})
					}) : null,
					path === "/replies" && replied.length === 0 ? import_jsx_runtime.jsx(Nothing$2, { children: "What you answer or comment is listed here, with what became of it." }) : null
				]
			}), question === void 0 ? import_jsx_runtime.jsx("div", {
				className: "col-span-2 compact:col-span-1",
				children: named === null ? import_jsx_runtime.jsx(EmptyState, {
					icon: "inbox",
					title: waiting === 0 ? "Nothing needs you" : "No question is open",
					children: "A question from an agent opens here."
				}) : import_jsx_runtime.jsx(EmptyState, {
					icon: "message",
					title: "This question is gone",
					children: "Its project was removed, or it ended more than 30 days ago."
				})
			}) : import_jsx_runtime.jsx(Detail$1, {
				inbox,
				projects,
				question
			}, question.id)]
		})
	});
}
function Nothing$2({ children }) {
	return import_jsx_runtime.jsx("p", {
		className: "border-t border-edge p-3.5 text-sub",
		children
	});
}
function Count({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-xs text-dim",
		children
	});
}
function Detail$1({ question, inbox, projects }) {
	const formId = import_react.useId();
	const answer = useAnswer(question, inbox.replies);
	const place = placeOf$3(question, projects);
	const presence = agentPresence(question, place.section ?? void 0);
	const props = {
		formId,
		question,
		presence,
		answer
	};
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("section", {
		"aria-label": "Question",
		className: `flex flex-col gap-3.5 rounded-xl border border-edge bg-surface px-6 py-4.5 ${place.slice === null ? "col-span-2 compact:col-span-1" : ""}`,
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-2 text-xs text-sub",
			children: [
				place.project,
				place.plan === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					children: "›"
				}), place.plan] }),
				place.sliceId === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					children: "›"
				}), import_jsx_runtime.jsx(SliceNumber, { id: place.sliceId })] })
			]
		}), import_jsx_runtime.jsx(QuestionView, {
			...props,
			actions: actionsOf(props, false)
		})]
	}), import_jsx_runtime.jsx(SliceAside, {
		place,
		presence,
		question,
		reply: answer.situation.reply
	})] });
}
// client/needs-you/glance.tsx
function Glance() {
	const overview = useOverview()?.data;
	const pools = useQuota()?.data.pools ?? [];
	const quiet = useProjects().flatMap((project) => project.state === "available" ? project.tasks : []).filter(({ active, quietSince }) => active && quietSince !== null).length;
	const [lowest] = pools.flatMap((pool) => {
		const left = bindingWindow(pool)?.remaining ?? null;
		return left === null ? [] : [{
			left,
			pool
		}];
	}).sort((a, b) => a.left - b.left);
	const isLeast = overview?.activeCount.coverage === "incomplete" && overview.projects.length > 0;
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-2 gap-2.5",
		children: [import_jsx_runtime.jsx(Tile, {
			name: "Running now",
			note: quiet === 0 ? "None silent for too long" : `${String(quiet)} silent for too long`,
			to: "/running",
			children: overview === void 0 ? "–" : `${String(overview.activeCount.verified)}${isLeast ? "+" : ""}`
		}), import_jsx_runtime.jsx(Tile, {
			name: "Lowest quota",
			note: lowest === void 0 ? "No reading yet" : [providerName(lowest.pool.provider), lowest.pool.name].filter((part) => part !== null).join(" · "),
			to: "/quota",
			children: lowest === void 0 ? "–" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				Math.round(lowest.left),
				"%",
				import_jsx_runtime.jsx("small", {
					className: "ml-1 text-sm font-medium text-sub",
					children: "left"
				})
			] })
		})]
	});
}
function Tile({ to, name, note, children }) {
	return import_jsx_runtime.jsxs(Link, {
		className: "flex flex-col rounded-2xl border border-edge bg-surface px-3.5 py-3 hover:bg-panel",
		to: linkTo(to),
		children: [
			import_jsx_runtime.jsx("span", {
				className: "text-compact text-sub",
				children: name
			}),
			import_jsx_runtime.jsx("span", {
				className: "text-[1.75rem]/tight font-bold",
				children
			}),
			import_jsx_runtime.jsx("span", {
				className: "text-compact text-dim",
				children: note
			})
		]
	});
}
// client/needs-you/phone.tsx
function NeedsYouOnPhone({ inbox, projects }) {
	const { project } = useParameters();
	const needs = needsYou(inbox, projects, project);
	const { count, chat } = needs;
	const replied = repliesIn(inbox, project).filter((listed) => !asksAgain(listed));
	return import_jsx_runtime.jsxs(Screen, {
		title: count === 0 ? "All clear" : `${String(count)} ${count === 1 ? "thing needs" : "things need"} you`,
		children: [
			import_jsx_runtime.jsx(ProjectFilter, {
				countOf: (id) => needsYou(inbox, projects, id).count,
				path: "/needs-you"
			}),
			count > 0 ? null : import_jsx_runtime.jsx("div", {
				className: "mt-4",
				children: import_jsx_runtime.jsx(EmptyState, {
					icon: "check",
					title: "Nothing needs you",
					children: project === null ? "No agent waits for you, and you have read every proposed plan." : "No agent of this project waits for you, and you have read its proposed plans."
				})
			}),
			count + chat.length === 0 ? null : import_jsx_runtime.jsx(NeedCards, {
				needs,
				projects
			}),
			import_jsx_runtime.jsx(Group$1, {
				title: "At a glance",
				children: import_jsx_runtime.jsx(Glance, {})
			}),
			replied.length === 0 ? null : import_jsx_runtime.jsxs(Group$1, {
				title: "Your replies",
				children: [import_jsx_runtime.jsx(ReplyRows, {
					listed: replied.slice(0, 3),
					projects
				}), import_jsx_runtime.jsx(TextLink, {
					to: linkTo("/replies", { project }),
					children: "All replies and comments"
				})]
			})
		]
	});
}
function QuestionOnPhone({ inbox, projects }) {
	const { question: id, project } = useParameters();
	const question = inbox.questions.find((one) => one.id === id);
	if (question !== void 0) return import_jsx_runtime.jsx(OneQuestion, {
		projects,
		question,
		replies: inbox.replies
	}, question.id);
	return import_jsx_runtime.jsx(Screen, {
		title: "Question",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/needs-you", { project }),
				children: "What needs you"
			}),
			icon: "message",
			title: id === null ? "No question is open" : "This question is gone",
			children: id === null ? "Choose one from the list." : "Its project was removed, or it ended more than 30 days ago."
		})
	});
}
function OneQuestion({ question, replies, projects }) {
	const formId = import_react.useId();
	const answer = useAnswer(question, replies);
	const place = placeOf$3(question, projects);
	const presence = agentPresence(question, place.section ?? void 0);
	const props = {
		formId,
		question,
		presence,
		answer
	};
	const { show, reply } = answer.situation;
	return import_jsx_runtime.jsx(Screen, {
		bottom: actionsOf(props, true),
		place: [place.project, place.plan].filter((part) => part !== null).join(" · "),
		title: show === "reply" ? "Your reply" : "Question",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-4 pt-2",
			children: [import_jsx_runtime.jsx(SliceCard$2, {
				place,
				presence,
				question,
				reply
			}), import_jsx_runtime.jsx(QuestionView, {
				...props,
				actions: show === "form" ? import_jsx_runtime.jsx(Delivery, {
					presence,
					question
				}) : null
			})]
		})
	});
}
var states = replySchema.shape.state;
function RepliesOnPhone({ inbox, projects }) {
	const { project } = useParameters();
	const [search] = useSearchParams();
	const wanted = states.safeParse(search.get("state")).data ?? null;
	const all = repliesIn(inbox, project);
	const inState = (state) => state === null ? all : all.filter(({ reply }) => reply.state === state);
	const addressOf = (state) => {
		const address = linkTo("/replies", { project });
		return state === null ? address : `${address}${project === null ? "?" : "&"}state=${state}`;
	};
	const listed = inState(wanted);
	return import_jsx_runtime.jsxs(Screen, {
		place: projects.find(({ id }) => id === project)?.name ?? null,
		title: "Your replies",
		children: [import_jsx_runtime.jsx("nav", {
			"aria-label": "State",
			className: "-mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]",
			children: [null, ...states.options].map((state) => import_jsx_runtime.jsx(Link, {
				replace: true,
				"aria-current": state === wanted ? "true" : void 0,
				className: "group inline-flex min-h-11 flex-none items-center",
				to: addressOf(state),
				children: import_jsx_runtime.jsxs("span", {
					className: "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-surface px-3.5 text-sm font-medium text-sub group-aria-current:border-edge-strong group-aria-current:bg-elev group-aria-current:text-ink",
					children: [state === null ? "All" : import_jsx_runtime.jsx(ReplyMark, { state }), import_jsx_runtime.jsx("b", {
						className: "font-mono text-xs font-semibold text-dim group-aria-current:text-ink",
						children: inState(state).length
					})]
				})
			}, state))
		}), import_jsx_runtime.jsxs("div", {
			className: "mt-3 flex flex-col gap-3",
			children: [listed.length > 0 ? import_jsx_runtime.jsx(ReplyRows, {
				listed,
				projects
			}) : import_jsx_runtime.jsx(EmptyState, {
				icon: "message",
				title: "Nothing here",
				children: all.length === 0 ? "What you answer or comment is listed here, with what became of it." : "Nothing that you sent has this state now."
			}), import_jsx_runtime.jsx("p", {
				className: "text-sm text-dim",
				children: "What you send is saved on your PC. An agent reads it at its next checkpoint, or when its session next runs if it is idle."
			})]
		})]
	});
}
// client/needs-you/index.tsx
function NeedsYouScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/needs-you",
		phone: NeedsYouOnPhone,
		title: "Needs you"
	});
}
function QuestionScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/question",
		phone: QuestionOnPhone,
		title: "Question"
	});
}
function RepliesScreen() {
	return import_jsx_runtime.jsx(WithInbox, {
		path: "/replies",
		phone: RepliesOnPhone,
		title: "Your replies"
	});
}
function WithInbox({ path, title, phone: Phone }) {
	const inbox = useInbox()?.data ?? null;
	const projects = useProjects();
	const isPhone = useIsPhone();
	const { project } = useParameters();
	useTidyDrafts(inbox);
	if (inbox === null) return import_jsx_runtime.jsx(Screen, {
		title,
		children: import_jsx_runtime.jsx(NoInbox, {})
	});
	return isPhone ? import_jsx_runtime.jsx(Phone, {
		inbox,
		projects
	}) : import_jsx_runtime.jsx(Desk, {
		inbox,
		path,
		projects
	}, project);
}
function NoInbox() {
	const isConnected = useIsConnected();
	const connection = useConnection();
	if (isConnected || connection === "connecting" || connection === "reconnecting") return import_jsx_runtime.jsx(Loading, { children: "Loading your questions" });
	return import_jsx_runtime.jsx(EmptyState, {
		icon: "offline",
		title: "Your questions are not here",
		children: `They are only on your PC, and show again once ${HERE.server} answers. Your drafts are safe ${HERE.place}.`
	});
}
// client/plan-reader/outline.ts
function nest(blocks) {
	let at = 0;
	const read = (depth, quote) => {
		const parts = [];
		for (let block = blocks[at]; block !== void 0 && block.depth >= depth && block.quote >= quote; block = blocks[at]) {
			if (block.type === "item" && block.depth === depth && block.quote === quote) break;
			if (block.quote > quote) parts.push({
				type: "quote",
				parts: read(depth, quote + 1)
			});
			else if (block.type === "item") parts.push(readList(block));
			else {
				at += 1;
				parts.push({
					type: "block",
					block
				});
			}
		}
		return parts;
	};
	const readList = (first) => {
		const items = [];
		const isNext = (block) => block?.type === "item" && block.depth === first.depth && block.quote === first.quote && (block === first || !block.first);
		for (let block = blocks[at]; block?.type === "item" && isNext(block); block = blocks[at]) {
			at += 1;
			items.push({
				block,
				parts: read(block.depth, block.quote)
			});
		}
		return {
			type: "list",
			start: first.number,
			items
		};
	};
	return read(0, 0);
}
function paragraphId(paragraph) {
	let [high, low] = [0x9e3779b9, 0x85ebca6b];
	for (const character of paragraphKey(paragraph)) {
		const code = character.codePointAt(0) ?? 0;
		high = Math.imul(high ^ code, 0x5bd1e995);
		low = Math.imul(low ^ code, 16777619) ^ high >>> 15;
	}
	return (high >>> 0).toString(36) + (low >>> 0).toString(36).padStart(7, "0");
}
var FIELDS = [
	"Status",
	"Merge",
	"Depends on"
];
function outlineOf(document) {
	const { blocks } = document;
	const title = blocks.find((block) => block.type === "heading");
	const outline = {
		document,
		title: title?.level === 1 ? title : null,
		shown: [],
		ids: new Map(),
		entries: [],
		slices: new Map(),
		levels: new Map()
	};
	const hidden = new Set();
	let last = 0;
	for (const [index, block] of blocks.entries()) {
		if (outline.entries.length === 0 && block.type === "paragraph" && document.state !== null && wordsOf(block).toLowerCase() === `status: ${document.state}`) hidden.add(block);
		if (block.type !== "heading") continue;
		const slice = document.slices.find(({ ref }) => ref === block.slice) ?? null;
		last = Math.min(block === outline.title ? 1 : Math.max(2, block.level), last + 1);
		outline.levels.set(block, last);
		if (slice !== null) {
			const fields = fieldsAfter(blocks, index);
			for (const field of fields.values()) hidden.add(field.block);
			outline.slices.set(block, {
				slice,
				status: capital(fields.get("Status")?.value ?? slice.state)
			});
		}
		if (block !== outline.title && block.level <= 3) outline.entries.push({
			id: paragraphId(block.paragraph),
			anchor: block.anchor,
			slice,
			isInside: block.level > 2,
			title: slice === null ? plainText(block.text) : `${slice.id}. ${slice.title}`
		});
	}
	outline.shown = blocks.filter((block) => block !== outline.title && !hidden.has(block));
	outline.ids = new Map([...outline.title === null ? [] : [outline.title], ...outline.shown].map((block) => [paragraphId(block.paragraph), block]));
	return outline;
}
function fieldsAfter(blocks, heading) {
	const found = new Map();
	for (let at = heading + 1;; at += 1) {
		const block = blocks[at];
		if (block === void 0 || block.depth === 0 || block.quote > 0 || block.type === "item" && block.first && at > heading + 1 && block.depth === 1) return found;
		if (block.type !== "item" || block.depth !== 1 || (blocks[at + 1]?.depth ?? 0) > 1) continue;
		const [label, ...value] = block.text;
		const name = FIELDS.find((one) => label?.type === "strong" && plainText(label.children) === `${one}:`);
		if (name === void 0 || found.has(name)) continue;
		found.set(name, {
			block,
			value: plainText(value)
		});
	}
}
function capital(text) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}
function headingFinder({ document, title }) {
	const places = new Map();
	for (const block of document.blocks) {
		if (block.type !== "heading" || block === title) continue;
		const key = JSON.stringify([...block.paragraph.headings, plainText(block.text)]);
		places.set(key, [...places.get(key) ?? [], block]);
	}
	return ({ headings, heading }) => {
		for (let length = headings.length; length > 0; length -= 1) {
			const same = places.get(JSON.stringify(headings.slice(0, length)));
			const found = length === headings.length ? same?.[heading] ?? same?.at(-1) : same?.[0];
			if (found !== void 0) return found;
		}
		return title;
	};
}
function headingElement(anchor) {
	return `plan-${anchor}`;
}
function anchorLink(anchor) {
	return `#${encodeURIComponent(anchor)}`;
}
var WORDS_A_MINUTE = 220;
function minutesToRead({ blocks }) {
	const words = blocks.reduce((sum, block) => sum + wordsOf(block).split(/\s+/).filter((word) => word !== "").length, 0);
	return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}
function wordsOf(block) {
	switch (block.type) {
		case "heading":
		case "paragraph":
		case "item": return plainText(block.text);
		case "code":
		case "html": return block.text;
		case "table": return [block.header, ...block.rows].map((row) => row.map(plainText).join(" | ")).join("\n");
		case "rule": return "";
	}
}
// client/plan-reader/view.ts
function commentsAt({ placed, outline }, id) {
	if (outline.title !== null && paragraphId(outline.title.paragraph) === id) return placed.whole;
	return [...placed.beside.get(id) ?? [], ...placed.near.get(id) ?? []];
}
function blockOf({ outline }, id) {
	return outline.ids.get(id ?? "") ?? null;
}
function headingLink({ address: { projectId, plan, worktree } }, anchor) {
	return linkTo("/plan", {
		project: projectId,
		plan,
		worktree
	}) + anchorLink(anchor);
}
function planLink({ project, address: { worktree } }, plan, slice = null) {
	const versions = project.planVersions.filter((version) => version.plan === plan);
	if (versions.length === 0) return null;
	const isInWorktree = versions.some(({ source }) => source.kind === "worktree" && source.id === worktree);
	return linkTo("/plan", {
		project: project.id,
		plan,
		worktree: isInWorktree ? worktree : null,
		slice
	});
}
function dependencyLink(view, { slice }, text) {
	const id = /^Slice (\S+)$/.exec(text)?.[1];
	const ref = id === void 0 ? text : `${slice.ref.slice(0, slice.ref.lastIndexOf("/"))}/${id}`;
	const here = view.outline.document.slices.find((one) => one.ref === ref);
	if (here !== void 0) return headingLink(view, here.anchor);
	const plan = view.project.slices.find((one) => one.ref === ref)?.plan;
	return plan === void 0 ? null : planLink(view, plan, ref);
}
function stageOf$1({ project, questions }, { ref, state }) {
	if (state === "merged") return "merged";
	if (questions.has(ref)) return "waiting";
	const roles = new Set(project.tasks.filter((task) => task.sliceRef === ref && task.active && task.evidence === "current").map(({ role }) => role));
	if (roles.has("Review")) return "review";
	if (roles.has("Implementation") || state === "in progress") return "implementation";
	return roles.has("Planning") ? "planning" : "not-started";
}
function aimOf(view, { hash, slice, isComment }) {
	if (view === null) return null;
	if (hash !== "") return headingElement(decoded(hash.slice(1)));
	const { outline, selection: { open } } = view;
	const block = blockOf(view, open);
	if (block !== null && (isComment || slice === null)) return paragraphElement(paragraphId(block.paragraph));
	const anchor = slice === null ? void 0 : outline.document.slices.find(({ ref }) => ref === slice)?.anchor;
	return anchor === void 0 ? null : headingElement(anchor);
}
function paragraphElement(id) {
	return `paragraph-${id}`;
}
function decoded(text) {
	try {
		return decodeURIComponent(text);
	} catch {
		return "";
	}
}
var LONGEST$2 = 60;
function firstWords(text) {
	const words = text.replace(/\s+/g, " ").trim();
	return words.length <= LONGEST$2 ? words : `${words.slice(0, LONGEST$2).replace(/\s\S*$/, "")}…`;
}
// client/plan-reader/inline.tsx
function Words({ nodes, view }) {
	return nodes.map((node, index) => import_jsx_runtime.jsx(Node$2, {
		node,
		view
	}, index));
}
function Node$2({ node, view }) {
	switch (node.type) {
		case "text": return node.text;
		case "code": return import_jsx_runtime.jsx("code", {
			className: "rounded bg-elev px-1 py-px font-mono text-[0.88em]",
			children: node.text
		});
		case "image": return import_jsx_runtime.jsxs("span", {
			className: "rounded border border-dashed border-edge-strong px-1 text-sub",
			children: ["Image: ", node.text === "" ? "no description" : node.text]
		});
		case "break": return import_jsx_runtime.jsx("br", {});
		case "strong": return import_jsx_runtime.jsx("strong", {
			className: "font-semibold text-ink",
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
		case "emphasis": return import_jsx_runtime.jsx("em", { children: import_jsx_runtime.jsx(Words, {
			nodes: node.children,
			view
		}) });
		case "deleted": return import_jsx_runtime.jsx("del", {
			className: "text-sub",
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
		case "link": return import_jsx_runtime.jsx(PlanLink, {
			target: node.target,
			view,
			children: import_jsx_runtime.jsx(Words, {
				nodes: node.children,
				view
			})
		});
	}
}
var link$1 = "text-mint underline decoration-mint/40 underline-offset-2 hover:decoration-mint";
function PlanLink({ target, view, children }) {
	switch (target.to) {
		case "web": return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("a", {
				className: link$1,
				href: target.url,
				rel: "noopener noreferrer",
				target: "_blank",
				children: import_jsx_runtime.jsx("bdi", { children })
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "text-[0.85em] text-dim",
				children: [
					"(",
					import_jsx_runtime.jsx("bdi", { children: target.host }),
					")"
				]
			})
		] });
		case "plan": return import_jsx_runtime.jsx(ToPlan, {
			target,
			view,
			children
		});
		case "file": return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("bdi", { children }),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "text-[0.85em] text-dim",
				children: [
					"(file ",
					import_jsx_runtime.jsx("bdi", { children: target.name }),
					")"
				]
			})
		] });
		case "nowhere": return import_jsx_runtime.jsx("bdi", { children });
	}
}
function ToPlan({ target: { plan, anchor }, view, children }) {
	if (plan === view.address.plan && anchor !== null) return import_jsx_runtime.jsx(Link, {
		preventScrollReset: true,
		className: link$1,
		to: headingLink(view, anchor),
		children
	});
	const address = planLink(view, plan);
	if (address === null) return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("bdi", { children }),
		" ",
		import_jsx_runtime.jsxs("span", {
			className: "text-[0.85em] text-dim",
			children: [
				"(plan ",
				import_jsx_runtime.jsx("bdi", { children: plan }),
				", which is not here)"
			]
		})
	] });
	return import_jsx_runtime.jsx(Link, {
		className: link$1,
		to: anchor === null ? address : address + anchorLink(anchor),
		children
	});
}
// client/plan-reader/blocks.tsx
var DEEPEST_INDENT = 6;
function Parts({ parts, view, level = 1 }) {
	const isFlat = level > DEEPEST_INDENT;
	return parts.map((part, index) => {
		if (part.type === "block") return import_jsx_runtime.jsx(BlockRow, {
			block: part.block,
			view
		}, paragraphId(part.block.paragraph));
		const key = `${part.type} ${firstId(part) ?? String(index)}`;
		if (part.type === "quote") return import_jsx_runtime.jsx("blockquote", {
			className: isFlat ? "text-sub" : "my-2 border-l-2 border-edge-strong pl-4 text-sub",
			children: import_jsx_runtime.jsx(Parts, {
				level: level + 1,
				parts: part.parts,
				view
			})
		}, key);
		const items = part.items.map(({ block, parts: inside }) => import_jsx_runtime.jsxs("li", {
			className: "marker:text-dim",
			children: [import_jsx_runtime.jsxs(Row$4, {
				block,
				margin: isFlat ? edge : part.start === null ? bulletEdge : numberEdge,
				view,
				children: [block.checked === null ? null : import_jsx_runtime.jsx("span", {
					className: "mr-1.5 inline-block align-[-0.15em]",
					children: import_jsx_runtime.jsx(Check, { isDone: block.checked })
				}), import_jsx_runtime.jsx(Words, {
					nodes: block.text,
					view
				})]
			}), inside.length === 0 ? null : import_jsx_runtime.jsx(Parts, {
				level: level + 1,
				parts: inside,
				view
			})]
		}, paragraphId(block.paragraph)));
		return part.start === null ? import_jsx_runtime.jsx("ul", {
			className: isFlat ? "list-inside" : "list-disc pl-5",
			children: items
		}, key) : import_jsx_runtime.jsx("ol", {
			className: isFlat ? "list-inside" : "list-decimal pl-7",
			start: part.start,
			children: items
		}, key);
	});
}
function firstId(part) {
	if (part.type === "block") return paragraphId(part.block.paragraph);
	if (part.type === "list") return part.items[0] === void 0 ? null : paragraphId(part.items[0].block.paragraph);
	return part.parts[0] === void 0 ? null : firstId(part.parts[0]);
}
function Check({ isDone }) {
	return import_jsx_runtime.jsx("span", {
		"aria-label": isDone ? "Done" : "Not done",
		className: `grid size-4 place-items-center rounded border ${isDone ? "border-mint text-mint" : "border-control"}`,
		role: "img",
		children: isDone ? import_jsx_runtime.jsx(Icon, {
			className: "size-3",
			name: "check"
		}) : null
	});
}
var scroller = "overflow-x-auto rounded-lg border border-edge bg-bg";
var code = "w-max min-w-full px-3.5 py-2.5 font-mono text-xs/[1.6] phone:text-compact/[1.6]";
function BlockRow({ block, view }) {
	switch (block.type) {
		case "heading": {
			const header = view.outline.slices.get(block);
			return header === void 0 ? import_jsx_runtime.jsx(Row$4, {
				block,
				className: "mt-5 phone:mt-4",
				view,
				children: import_jsx_runtime.jsx(Heading, {
					block,
					view,
					children: import_jsx_runtime.jsx(Words, {
						nodes: block.text,
						view
					})
				})
			}) : import_jsx_runtime.jsx(SliceCard$1, {
				block,
				header,
				view
			});
		}
		case "paragraph":
		case "item": return import_jsx_runtime.jsx(Row$4, {
			block,
			view,
			children: import_jsx_runtime.jsx("p", { children: import_jsx_runtime.jsx(Words, {
				nodes: block.text,
				view
			}) })
		});
		case "code": return import_jsx_runtime.jsx(Row$4, {
			block,
			view,
			children: import_jsx_runtime.jsx("div", {
				"aria-label": block.language === null ? "Code" : `Code, ${block.language}`,
				className: scroller,
				role: "group",
				tabIndex: 0,
				children: import_jsx_runtime.jsx("pre", {
					className: code,
					children: import_jsx_runtime.jsx("code", { children: block.text })
				})
			})
		});
		case "html": return import_jsx_runtime.jsxs(Row$4, {
			block,
			view,
			children: [import_jsx_runtime.jsx("p", {
				className: "label mb-1",
				children: "HTML, shown as text"
			}), import_jsx_runtime.jsx("div", {
				"aria-label": "HTML, shown as text",
				className: scroller,
				role: "group",
				tabIndex: 0,
				children: import_jsx_runtime.jsx("pre", {
					className: code,
					children: import_jsx_runtime.jsx("code", { children: block.text })
				})
			})]
		});
		case "table": return import_jsx_runtime.jsx(Row$4, {
			block,
			view,
			children: import_jsx_runtime.jsx(Table, {
				block,
				view
			})
		});
		case "rule": return import_jsx_runtime.jsx("hr", { className: "my-6 border-edge" });
	}
}
var ALIGN = {
	left: "text-left",
	center: "text-center",
	right: "text-right"
};
function Table({ block: { align, header, rows }, view }) {
	const side = (column) => ALIGN[align[column] ?? "left"];
	return import_jsx_runtime.jsx("div", {
		"aria-label": "Table",
		className: scroller,
		role: "group",
		tabIndex: 0,
		children: import_jsx_runtime.jsxs("table", {
			className: "w-full border-collapse text-compact phone:min-w-max phone:text-[0.9375rem]",
			children: [import_jsx_runtime.jsx("thead", { children: import_jsx_runtime.jsx("tr", { children: header.map((cell, column) => import_jsx_runtime.jsx("th", {
				className: `border-b border-edge-strong px-3 py-2 font-semibold ${side(column)}`,
				scope: "col",
				children: import_jsx_runtime.jsx(Words, {
					nodes: cell,
					view
				})
			}, column)) }) }), import_jsx_runtime.jsx("tbody", { children: rows.map((row, line) => import_jsx_runtime.jsx("tr", {
				className: "not-last:border-b not-last:border-hair",
				children: row.map((cell, column) => import_jsx_runtime.jsx("td", {
					className: `max-w-96 px-3 py-2 align-top ${side(column)}`,
					children: import_jsx_runtime.jsx(Words, {
						nodes: cell,
						view
					})
				}, column))
			}, line)) })]
		})
	});
}
var HEADINGS = {
	2: "text-[1.0625rem]/[1.35] phone:text-[1.1875rem]/[1.3]",
	3: "text-[0.9375rem]/[1.4] phone:text-base",
	4: "text-sm phone:text-[0.9375rem]"
};
function Heading({ block, view, children, className }) {
	const level = view.outline.levels.get(block) ?? 2;
	const props = {
		id: headingElement(block.anchor),
		tabIndex: -1,
		children,
		className: `scroll-mt-4 font-bold tracking-tight text-ink outline-none phone:scroll-mt-32 ${className ?? HEADINGS[level <= 2 ? 2 : level === 3 ? 3 : 4]}`
	};
	switch (level) {
		case 1:
		case 2: return import_jsx_runtime.jsx("h2", { ...props });
		case 3: return import_jsx_runtime.jsx("h3", { ...props });
		case 4: return import_jsx_runtime.jsx("h4", { ...props });
		case 5: return import_jsx_runtime.jsx("h5", { ...props });
		default: return import_jsx_runtime.jsx("h6", { ...props });
	}
}
function SliceCard$1({ block, header, view }) {
	const isPhone = useIsPhone();
	const { slice, status } = header;
	const question = view.questions.get(slice.ref);
	const project = view.project.id;
	return import_jsx_runtime.jsx(Row$4, {
		block,
		className: "mt-6 mb-1",
		view,
		children: import_jsx_runtime.jsxs("div", {
			className: "flex items-start gap-3 rounded-xl border border-edge bg-bg px-3.5 py-3",
			children: [import_jsx_runtime.jsx("span", {
				className: "mt-4 flex-none",
				children: import_jsx_runtime.jsx(StageMark, { stage: stageOf$1(view, slice) })
			}), import_jsx_runtime.jsxs("div", {
				className: "min-w-0 flex-1",
				children: [
					import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-start justify-between gap-x-4",
						children: [import_jsx_runtime.jsxs(Heading, {
							block,
							className: "min-w-0 flex-1 text-[0.9375rem]/[1.4] phone:text-[1.0625rem]/[1.35]",
							view,
							children: [import_jsx_runtime.jsxs("span", {
								className: "label block",
								children: [
									"Slice ",
									slice.id,
									" "
								]
							}), slice.title]
						}), import_jsx_runtime.jsx("p", {
							className: "mt-3 text-xs font-semibold text-sub phone:mt-0 phone:w-full phone:text-compact",
							children: status
						})]
					}),
					import_jsx_runtime.jsxs("dl", {
						className: "mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs phone:text-compact",
						children: [import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap gap-x-1.5",
							children: [import_jsx_runtime.jsx("dt", {
								className: "text-dim",
								children: "Depends on"
							}), slice.dependsOn.length === 0 ? import_jsx_runtime.jsx("dd", { children: "Nothing" }) : slice.dependsOn.map((text) => import_jsx_runtime.jsx("dd", { children: import_jsx_runtime.jsx(Dependency, {
								header,
								text,
								view
							}) }, text))]
						}), slice.merge === null ? null : import_jsx_runtime.jsxs("div", {
							className: "flex gap-x-1.5",
							children: [import_jsx_runtime.jsx("dt", {
								className: "text-dim",
								children: "Merge"
							}), import_jsx_runtime.jsx("dd", { children: slice.merge === "on green" ? "When checks pass" : "After your test" })]
						})]
					}),
					question === void 0 && !isPhone ? null : import_jsx_runtime.jsxs("p", {
						className: "mt-1.5 flex flex-wrap gap-x-4 text-xs font-semibold phone:mt-1 phone:text-compact",
						children: [question === void 0 ? null : import_jsx_runtime.jsxs(Link, {
							className: `${action} text-amber`,
							to: linkTo("/question", {
								project,
								question
							}),
							children: [import_jsx_runtime.jsx(Icon, { name: "inbox" }), "Open question"]
						}), isPhone ? import_jsx_runtime.jsxs(Link, {
							className: `${action} text-mint`,
							to: linkTo("/slice", {
								project,
								slice: slice.ref
							}),
							children: [import_jsx_runtime.jsx(Icon, { name: "pulse" }), "Live status of this slice"]
						}) : null]
					})
				]
			})]
		})
	});
}
var action = "inline-flex items-center gap-1.5 hover:underline phone:min-h-11";
function Dependency({ header, text, view }) {
	const address = dependencyLink(view, header, text);
	if (address === null) return text;
	return import_jsx_runtime.jsx(Link, {
		className: "text-mint hover:underline",
		preventScrollReset: address.includes("#"),
		to: address,
		children: text
	});
}
var row = "group relative my-0.5 -mr-11 rounded-lg border-l-2 py-1 pr-11 scroll-mt-4 phone:-mr-4 phone:scroll-mt-32 phone:rounded-none phone:border-l-3 phone:py-1.5 phone:pr-4";
var edge = "-ml-3 pl-2.5 phone:-ml-4 phone:pl-3.25";
var bulletEdge = "-ml-8 pl-7.5 phone:-ml-9 phone:pl-8.25";
var numberEdge = "-ml-10 pl-9.5 phone:-ml-11 phone:pl-10.25";
function Row$4({ block, view, margin = edge, className = "", children }) {
	const id = paragraphId(block.paragraph);
	const comments = commentsAt(view, id);
	const isDraft = view.drafts.some(({ paragraph }) => paragraph === id);
	const look = view.selection.open === id || view.tapped === id ? "border-mint bg-mint/10" : comments.length > 0 || isDraft ? "border-amber bg-linear-to-r from-amber/7 to-transparent to-70%" : "border-transparent hover:bg-hair phone:hover:bg-transparent";
	const tap = ({ target }) => {
		if (!(target instanceof Element && target.closest("a, button, [tabindex='0']") !== null) && getSelection()?.isCollapsed !== false) view.tap?.(id);
	};
	return import_jsx_runtime.jsxs("div", {
		className: `${row} ${margin} ${look} ${className}`,
		"data-paragraph": id,
		id: paragraphElement(id),
		onClick: view.tap === null ? void 0 : tap,
		children: [
			children,
			view.changed?.has(id) === true ? import_jsx_runtime.jsx("p", {
				className: "label mt-1 w-max rounded border border-edge-strong px-1.5 py-0.5 text-sky",
				children: "Changed"
			}) : null,
			import_jsx_runtime.jsx(CommentLink, {
				block,
				comments,
				isDraft,
				view
			})
		]
	});
}
var STATES$1 = {
	waiting: "Waiting",
	"picked-up": "Picked up",
	outdated: "Outdated",
	done: "Done"
};
function stateOf$1(comments, isDraft) {
	if (isDraft) return "Not sent";
	const states = new Set(comments.map(({ state }) => state));
	return Object.entries(STATES$1).find(([state]) => [...states].some((one) => one === state))?.[1] ?? null;
}
function CommentLink({ block, comments, isDraft, view }) {
	const id = paragraphId(block.paragraph);
	const state = stateOf$1(comments, isDraft);
	const isSelected = view.selection.open === id;
	const count = comments.length === 0 ? "Comment" : comments.length === 1 ? "1 comment" : `${String(comments.length)} comments`;
	const name = state === null ? "Comment" : `${count} · ${state}`;
	const isQuiet = state === null;
	const isOver = state === "Done" || state === "Outdated";
	return import_jsx_runtime.jsx(Link, {
		...view.selection.linkTo(id),
		"aria-current": isSelected ? "true" : void 0,
		"aria-label": `${name} on “${firstWords(wordsOf(block))}”`,
		className: `absolute top-1 right-1.5 inline-flex h-7 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 font-mono text-xs font-semibold hover:bg-hover hover:text-ink pointer-coarse:opacity-100
        ${isSelected ? "text-mint" : isQuiet ? "text-dim opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : isOver ? "text-sub" : "text-amber"}
        ${isQuiet ? "phone:sr-only phone:min-w-0 phone:focus-visible:not-sr-only phone:focus-visible:absolute phone:focus-visible:bg-elev phone:focus-visible:p-3" : "phone:relative phone:inset-auto phone:mt-0.5 phone:flex phone:h-11 phone:w-max phone:px-0 phone:font-sans phone:text-compact phone:hover:bg-transparent"}`,
		"data-thread": id,
		children: import_jsx_runtime.jsxs("span", {
			className: `inline-flex items-center gap-1 ${isQuiet ? "" : "phone:min-h-7.5 phone:rounded-full phone:border phone:border-edge-strong phone:bg-bg phone:px-2.5"}`,
			children: [
				import_jsx_runtime.jsx(Icon, { name: "message" }),
				comments.length === 0 ? null : import_jsx_runtime.jsx("span", {
					className: "phone:hidden",
					children: comments.length
				}),
				isQuiet ? null : import_jsx_runtime.jsx("span", {
					className: "hidden phone:inline",
					children: name
				}),
				isDraft ? import_jsx_runtime.jsx("span", {
					className: "phone:hidden",
					children: "…"
				}) : null
			]
		})
	});
}
// client/plan-reader/drafts.ts
var PREFIX = "upshot.comment-draft.";
var draftSchema = object({
	projectId: string(),
	plan: string(),
	worktree: string().nullable(),
	paragraph: string(),
	id: uuid(),
	version: int().positive().nullable(),
	text: string(),
	sent: array(string())
});
var Drafts = class {
	#storage;
	#listeners = new Set();
	constructor(storage) {
		this.#storage = storage;
	}
	find(place) {
		const text = this.#storage.getItem(nameOf$2(place));
		return text === null ? null : parse(text);
	}
	save(draft) {
		try {
			this.#storage.setItem(nameOf$2(draft), JSON.stringify(draft));
		} catch {
			return false;
		}
		this.#tell();
		return true;
	}
	delete(place, id) {
		if (this.find(place)?.id !== id) return;
		this.#storage.removeItem(nameOf$2(place));
		this.#tell();
	}
	listOf({ projectId, plan }) {
		return Array.from({ length: this.#storage.length }, (_, index) => this.#storage.key(index) ?? "").filter((name) => name.startsWith(PREFIX)).sort().flatMap((name) => {
			const draft = parse(this.#storage.getItem(name) ?? "");
			return draft?.version === null && draft.projectId === projectId && draft.plan === plan ? [draft] : [];
		});
	}
	subscribe(changed) {
		this.#listeners.add(changed);
		return () => {
			this.#listeners.delete(changed);
		};
	}
	#tell() {
		for (const changed of this.#listeners) changed();
	}
};
function nameOf$2({ projectId, plan, worktree, paragraph }) {
	return PREFIX + JSON.stringify([
		projectId,
		plan,
		worktree,
		paragraph
	]);
}
function parse(text) {
	try {
		const value = JSON.parse(text);
		return draftSchema.parse(value);
	} catch {
		return null;
	}
}
// client/plan-reader/use-drafts.ts
var drafts = new Drafts(localStorage);
function worktreeOf(source) {
	return source.kind === "worktree" ? source.id : null;
}
function useDrafts(version, versions, comments) {
	const sources = versions.filter(({ plan }) => plan === version.plan).map(({ source }) => source);
	const isFirst = sources[0] !== void 0 && isSameSource(sources[0], version.source);
	const worktrees = sources.map(worktreeOf);
	const list = () => drafts.listOf(version).filter(({ id, worktree }) => !comments.some((comment) => comment.id === id) && (worktree === worktreeOf(version.source) || isFirst && !worktrees.includes(worktree)));
	import_react.useSyncExternalStore((changed) => drafts.subscribe(changed), () => list().map(({ id }) => id).join(" "));
	return list();
}
// client/plan-reader/use-composer.ts
var LONGEST$1 = 4e3;
var OVER = new Set([
	"picked-up",
	"finished",
	"outdated"
]);
function useComposer({ place, target, comment, comments, onSent }) {
	const [kept, setKept] = import_react.useState(() => drafts.find(place) ?? begin(place, comment));
	const [progress, setProgress] = import_react.useState({ state: "idle" });
	const [isOnlyHere, setOnlyHere] = import_react.useState(false);
	const isSaved = kept.version === null && comments.some(({ id, body }) => id === kept.id && body.note === kept.text.trim());
	import_react.useEffect(() => {
		if (isSaved) drafts.delete(place, kept.id);
	}, [
		isSaved,
		place,
		kept.id
	]);
	const isSending = progress.state === "sending";
	const text = isSaved && !isSending ? "" : kept.text;
	const note = text.trim();
	const isNew = comment === null || kept.version === null || comment.state !== "waiting";
	const keep = (draft) => {
		setKept(draft);
		if (draft.version === null && draft.text.trim() === "") drafts.delete(place, draft.id);
		else setOnlyHere(!drafts.save(draft));
	};
	const send = async () => {
		if (isSending || note === "") return;
		const draft = isNew && kept.version !== null ? {
			...kept,
			id: crypto.randomUUID(),
			version: null,
			sent: []
		} : kept;
		keep({
			...draft,
			sent: [...new Set([...draft.sent, note])]
		});
		setProgress({ state: "sending" });
		try {
			await sendWords(post, target, {
				id: draft.id,
				version: isNew ? null : comment.version,
				body: bodyOf(note),
				sent: draft.sent.map(bodyOf)
			});
			drafts.delete(place, draft.id);
			setKept(begin(place, null));
			setProgress({ state: "sent" });
			onSent();
		} catch (error) {
			const refusal = error instanceof ConnectionProblem && error.reason === "refused" ? error : null;
			if (refusal !== null && (OVER.has(refusal.code) || isNew && refusal.code === "edited")) keep({
				...draft,
				id: crypto.randomUUID(),
				version: null,
				sent: []
			});
			setProgress({
				state: "failed",
				reason: refusal?.message ?? "This was not sent, or the answer was lost. Your text is still here, and sending it again saves it once."
			});
		}
	};
	return {
		text,
		send,
		isOnlyHere,
		drop: () => {
			drafts.delete(place, kept.id);
		},
		progress: isSaved && progress.state === "failed" ? { state: "sent" } : progress,
		isEmpty: note === "" || !isNew && note === comment.body.note,
		problem: note.length > LONGEST$1 ? `A comment has room for ${String(LONGEST$1)} characters, and this has ${String(note.length)}.` : null,
		action: !isNew ? comment.version === kept.version || comment.body.note === note ? "save" : "replace" : comment === null ? "send" : "send-new",
		write: (typed) => {
			keep({
				...isSaved ? begin(place, null) : kept,
				text: typed.replace(/(?![\t\n\r])\p{Cc}/gu, "")
			});
			setProgress({ state: "idle" });
		}
	};
}
function begin(place, comment) {
	return {
		...place,
		id: comment?.id ?? crypto.randomUUID(),
		version: comment?.version ?? null,
		text: comment?.body.note ?? "",
		sent: []
	};
}
function bodyOf(note) {
	return {
		option: null,
		note
	};
}
// client/plan-reader/comment-form.tsx
var BUTTONS = {
	send: "Send",
	"send-new": "Send as a new comment",
	save: "Save",
	replace: "Replace it"
};
function CommentForm({ view, place, comment = null, onCancel = null, onSent = () => void 0 }) {
	const isConnected = useIsConnected();
	const isPhone = useIsPhone();
	const { address: { projectId, plan }, source, outline } = view;
	const block = blockOf(view, place.paragraph) ?? blockOf(view, view.selection.open) ?? outline.title ?? outline.document.blocks[0] ?? null;
	const paragraph = comment?.state === "waiting" ? comment.target.paragraph : block?.paragraph ?? EMPTY;
	const composer = useComposer({
		place,
		comment,
		comments: view.comments,
		onSent,
		target: {
			kind: "paragraph",
			projectId,
			plan,
			source,
			paragraph
		}
	});
	const { action, isEmpty, isOnlyHere, problem, progress, text } = composer;
	const isWhole = outline.title !== null && block === outline.title;
	return import_jsx_runtime.jsxs("form", {
		className: "flex w-full flex-col gap-2",
		onSubmit: (event) => {
			event.preventDefault();
			if (isConnected && !isEmpty && problem === null) composer.send();
		},
		children: [
			action === "replace" && comment !== null ? import_jsx_runtime.jsxs("p", {
				className: "rounded-lg border border-amber/40 bg-amber/8 px-2.5 py-2",
				children: ["This was changed somewhere else since. It says now: ", import_jsx_runtime.jsx("q", {
					className: "whitespace-pre-wrap",
					children: comment.body.note
				})]
			}) : null,
			import_jsx_runtime.jsx(Field, {
				error: progress.state === "failed" ? progress.reason : problem,
				label: comment !== null ? "Change your comment" : isWhole ? "Comment on the whole plan" : "Write a comment",
				children: (control) => import_jsx_runtime.jsx("textarea", {
					...control,
					className: `${control.className} max-h-[40dvh] min-h-19 field-sizing-content`,
					readOnly: progress.state === "sending",
					rows: 3,
					value: text,
					onChange: ({ target }) => {
						composer.write(target.value);
					},
					onKeyDown: (event) => {
						if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
						event.preventDefault();
						event.currentTarget.form?.requestSubmit();
					}
				})
			}),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("p", {
						className: "min-w-0 flex-1 basis-40 text-xs text-sub phone:text-compact",
						role: "status",
						children: isConnected ? hintFor(progress.state, isOnlyHere, isPhone) : `You can't send this until ${PAGE.isPhoneListener ? "your PC" : "the server"} is back. The draft stays ${PAGE.isPhoneListener ? "on this phone" : "in this browser"}.`
					}),
					onCancel === null ? null : import_jsx_runtime.jsx(Button, {
						onClick: () => {
							composer.drop();
							onCancel();
						},
						children: "Cancel"
					}),
					import_jsx_runtime.jsx(Button, {
						disabled: isEmpty || problem !== null || !isConnected,
						pending: progress.state === "sending",
						tone: "primary",
						type: "submit",
						children: BUTTONS[action]
					})
				]
			})
		]
	});
}
var EMPTY = {
	headings: [],
	heading: 0,
	hash: "0".repeat(64),
	copy: 0
};
function hintFor(state, isOnlyHere, isPhone) {
	if (state === "sending") return "Sending";
	if (state === "sent") return "Sent. An agent reads it when it next checks for comments.";
	if (isOnlyHere) return "This browser has no room to keep the draft. It is lost when you leave this page.";
	return `${isPhone ? "" : "Ctrl+Enter sends it. "}Agents see it when they next check for comments.`;
}
function placeOf$2({ address, outline }, id) {
	const paragraph = id ?? (outline.title === null ? null : paragraphId(outline.title.paragraph));
	return paragraph === null ? null : {
		...address,
		paragraph
	};
}
// client/plan-reader/comment-item.tsx
function CommentItem({ comment, view, about }) {
	const now = useNow();
	const place = {
		...view.address,
		paragraph: comment.id
	};
	const [isEditing, setEditing] = import_react.useState(() => drafts.find(place) !== null);
	const { body, from, pickedUpBy, result, sentAt, state } = comment;
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-col gap-1.5 border-b border-edge py-3 last:border-b-0",
		children: [
			about,
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1",
				children: [import_jsx_runtime.jsxs("p", {
					className: "min-w-0",
					children: [
						import_jsx_runtime.jsx("b", { children: "You" }),
						from.kind === "device" ? import_jsx_runtime.jsxs("span", {
							className: "text-sub",
							children: [" on ", import_jsx_runtime.jsx("bdi", { children: from.name })]
						}) : null,
						" ",
						import_jsx_runtime.jsx("time", {
							className: "text-dim",
							dateTime: sentAt,
							children: clockTime(Date.parse(sentAt), now)
						})
					]
				}), import_jsx_runtime.jsx(ReplyMark, { state })]
			}),
			isEditing ? null : import_jsx_runtime.jsx("p", {
				className: "whitespace-pre-wrap phone:text-base",
				children: body.note
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-xs text-sub phone:text-compact",
				children: stateText(comment, now)
			}),
			result === null || result === "Closed by you" ? null : import_jsx_runtime.jsxs("div", {
				className: "ml-3.5 rounded-lg border border-edge bg-bg px-2.5 py-2",
				children: [import_jsx_runtime.jsxs("p", {
					className: "flex items-center gap-1.5 font-semibold",
					children: [import_jsx_runtime.jsx(ProviderMark, { provider: pickedUpBy ?? "other" }), providerName(pickedUpBy ?? "other")]
				}), import_jsx_runtime.jsx("p", {
					className: "mt-0.5 phone:text-[0.9375rem]",
					children: result
				})]
			}),
			isEditing ? import_jsx_runtime.jsx(CommentForm, {
				comment,
				place,
				view,
				onCancel: () => {
					setEditing(false);
				},
				onSent: () => {
					setEditing(false);
				}
			}) : state === "waiting" ? import_jsx_runtime.jsx(Button, {
				className: "self-start",
				onClick: () => {
					setEditing(true);
				},
				children: "Edit"
			}) : null
		]
	});
}
function stateText(comment, now) {
	const { state, pickedUpAt, pickedUpBy, doneAt, outdatedBecause, result } = comment;
	const ago = (time) => time === null ? "" : ` ${shortDuration(Math.max(0, now - Date.parse(time)))} ago`;
	switch (state) {
		case "waiting": return "Saved. An agent reads it when it next checks for comments. Until then you can edit it.";
		case "picked-up": return hasNoResult(comment, now) ? `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)} and has not said what it did.` : `${providerName(pickedUpBy ?? "other")} picked it up${ago(pickedUpAt)}.`;
		case "done": return result === "Closed by you" ? `${CLOSED_BY_PERSON}${ago(doneAt)}. No agent said what it did.` : `Finished${ago(doneAt)}.`;
		case "outdated": return outdatedBecause === "version-gone" ? "The version of the plan that this was on is gone. No agent read it." : "The text changed before an agent read this.";
	}
}
function Quote({ comment, view, linkTo = null }) {
	const { excerpt } = comment.target;
	const text = excerpt === "" ? "A part of the plan without words" : excerpt;
	const isGone = comment.state === "outdated" && comment.outdatedBecause !== "version-gone";
	return import_jsx_runtime.jsxs("div", {
		className: "border-l-2 border-amber pl-2.5 text-sub",
		children: [isGone ? import_jsx_runtime.jsx("p", {
			className: "text-xs text-dim",
			children: "The text was"
		}) : null, import_jsx_runtime.jsx("p", {
			className: "line-clamp-4 phone:text-[0.9375rem]",
			children: linkTo === null ? text : import_jsx_runtime.jsx(Link, {
				...view.selection.linkTo(linkTo),
				className: "hover:text-ink hover:underline",
				children: text
			})
		})]
	});
}
// client/plan-reader/comments-panel.tsx
function CommentsRail({ view }) {
	const block = blockOf(view, view.selection.open);
	return import_jsx_runtime.jsx("aside", {
		"aria-label": "Comments",
		className: "sticky top-3 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-2 overflow-y-auto rounded-xl border border-edge bg-surface p-3.5",
		children: block === null || isTitle(view, block) ? import_jsx_runtime.jsx(AllInRail, { view }) : import_jsx_runtime.jsx(ThreadInRail, {
			block,
			view
		}, paragraphId(block.paragraph))
	});
}
function AllInRail({ view }) {
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("h2", {
			className: "text-sm font-bold",
			children: allTitle(view)
		}),
		import_jsx_runtime.jsx(AllComments, { view }),
		import_jsx_runtime.jsx(WholeForm, { view })
	] });
}
function ThreadInRail({ block, view }) {
	const panel = import_react.useRef(null);
	const hasComments = commentsAt(view, paragraphId(block.paragraph)).length > 0;
	const start = import_react.useRef(hasComments ? "h2" : "textarea");
	import_react.useEffect(() => {
		panel.current?.querySelector(start.current)?.focus({ preventScroll: true });
	}, []);
	return import_jsx_runtime.jsxs("div", {
		ref: panel,
		className: "flex flex-col gap-2",
		onKeyDown: (event) => {
			if (event.key === "Escape") view.selection.close();
		},
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex items-center justify-between gap-2",
				children: [import_jsx_runtime.jsx("h2", {
					className: "font-semibold text-sub outline-none",
					tabIndex: -1,
					children: threadTitle(block)
				}), import_jsx_runtime.jsx(IconButton, {
					icon: "close",
					label: "Close these comments",
					onClick: view.selection.close
				})]
			}),
			import_jsx_runtime.jsx(Thread, {
				block,
				view
			}),
			import_jsx_runtime.jsx(ThreadForm, {
				block,
				view
			})
		]
	});
}
function CommentsSheet({ view }) {
	const { open, close } = view.selection;
	if (open === null) return null;
	const block = blockOf(view, open);
	if (block === null || isTitle(view, block)) return import_jsx_runtime.jsx(Sheet, {
		footer: import_jsx_runtime.jsx(WholeForm, { view }),
		title: allTitle(view),
		onClose: close,
		children: import_jsx_runtime.jsx(AllComments, { view })
	});
	return import_jsx_runtime.jsx(Sheet, {
		footer: import_jsx_runtime.jsx(ThreadForm, {
			block,
			view
		}),
		title: threadTitle(block),
		onClose: close,
		children: import_jsx_runtime.jsx(Thread, {
			block,
			view
		})
	}, open);
}
function isTitle({ outline }, block) {
	return block === outline.title;
}
function threadTitle({ type }) {
	return `Comments on this ${type === "heading" ? "section" : type === "table" || type === "code" ? type : "paragraph"}`;
}
function allTitle({ comments }) {
	return comments.length === 0 ? "Comments on this plan" : `Comments on this plan · ${String(comments.length)}`;
}
function Thread({ block, view }) {
	const id = paragraphId(block.paragraph);
	const comments = commentsAt(view, id);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", {
		className: "line-clamp-4 border-l-2 border-mint pl-2.5 text-sub phone:text-[0.9375rem]",
		children: wordsOf(block)
	}), comments.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "No comments yet."
	}) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col",
		children: comments.map((comment) => import_jsx_runtime.jsx(CommentItem, {
			about: paragraphId(comment.target.paragraph) === id ? null : import_jsx_runtime.jsx(Quote, {
				comment,
				view
			}),
			comment,
			view
		}, comment.id))
	})] });
}
function ThreadForm({ block, view }) {
	const place = placeOf$2(view, paragraphId(block.paragraph));
	return place === null ? null : import_jsx_runtime.jsx(CommentForm, {
		place,
		view
	});
}
function WholeForm({ view }) {
	const place = placeOf$2(view, null);
	return place === null ? null : import_jsx_runtime.jsx(CommentForm, {
		place,
		view
	});
}
function AllComments({ view }) {
	const inText = view.outline.ids;
	const lost = view.drafts.filter(({ paragraph, worktree }) => !inText.has(paragraph) || worktree !== view.address.worktree);
	const placed = [...inText.keys()].flatMap((id) => commentsAt(view, id).map((comment) => ({
		id,
		comment
	})));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [lost.length === 0 ? null : import_jsx_runtime.jsxs("section", {
		"aria-label": "Not sent",
		className: "flex flex-col gap-3 rounded-lg border border-amber/40 bg-amber/8 p-2.5",
		children: [import_jsx_runtime.jsx("p", { children: "The text that you wrote this about changed before you sent it. You can send it about the whole plan." }), lost.map((draft) => import_jsx_runtime.jsxs("div", {
			className: "flex flex-col items-start gap-2",
			children: [import_jsx_runtime.jsx(CommentForm, {
				place: draft,
				view
			}), import_jsx_runtime.jsx(Button, {
				onClick: () => {
					drafts.delete(draft, draft.id);
				},
				children: "Delete this draft"
			})]
		}, draft.id))]
	}), placed.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "Nobody commented yet."
	}) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col",
		children: placed.map(({ id, comment }) => import_jsx_runtime.jsx(CommentItem, {
			about: view.placed.whole.includes(comment) && comment.outdatedBecause === void 0 ? import_jsx_runtime.jsx("p", {
				className: "text-xs text-dim",
				children: "On the whole plan"
			}) : import_jsx_runtime.jsx(Quote, {
				comment,
				linkTo: id,
				view
			}),
			comment,
			view
		}, comment.id))
	})] });
}
// client/plan-reader/comments.ts
function commentsOn(replies, { projectId, plan, source }, versions) {
	const sources = versions.filter((version) => version.plan === plan).map((version) => version.source);
	const isFirst = sources[0] !== void 0 && isSameSource(sources[0], source);
	return replies.flatMap(({ target, ...reply }) => {
		if (target.kind !== "paragraph" || target.projectId !== projectId || target.plan !== plan) return [];
		return isSameSource(target.source, source) || isFirst && !sources.some((one) => isSameSource(one, target.source)) ? [{
			...reply,
			target
		}] : [];
	});
}
function placeComments(comments, outline) {
	const placed = {
		beside: new Map(),
		near: new Map(),
		whole: []
	};
	const add = (map, id, comment) => {
		map.set(id, [...map.get(id) ?? [], comment]);
	};
	const inText = new Set(outline.shown.filter(({ type }) => type !== "heading").map(({ paragraph }) => paragraphId(paragraph)));
	const title = outline.title === null ? null : paragraphId(outline.title.paragraph);
	const headingOf = headingFinder(outline);
	for (const comment of comments) {
		const id = paragraphId(comment.target.paragraph);
		const heading = headingOf(comment.target.paragraph);
		if (id === title) placed.whole.push(comment);
		else if (inText.has(id)) add(placed.beside, id, comment);
		else if (heading === null) placed.whole.push(comment);
		else add(placed.near, paragraphId(heading.paragraph), comment);
	}
	return placed;
}
// client/plan-reader/contents.tsx
function Contents({ view, replace = false }) {
	const counts = openComments(view);
	return import_jsx_runtime.jsx("ul", {
		className: "flex flex-col gap-0.5 phone:gap-0 phone:overflow-hidden phone:rounded-xl phone:border phone:border-edge phone:bg-surface",
		children: view.outline.entries.map(({ id, anchor, slice, title, isInside }) => {
			const count = counts.get(id) ?? 0;
			return import_jsx_runtime.jsx("li", {
				className: "phone:not-last:border-b phone:not-last:border-hair",
				children: import_jsx_runtime.jsxs(Link, {
					preventScrollReset: true,
					className: `flex min-h-8 items-center gap-2 rounded-lg px-2 py-1 text-sub hover:bg-hover hover:text-ink phone:min-h-12 phone:rounded-none phone:px-4 phone:py-2.5 phone:text-[0.9375rem] phone:text-ink ${isInside && slice === null ? "pl-5 phone:pl-8" : ""}`,
					replace,
					to: headingLink(view, anchor),
					children: [
						slice === null ? null : import_jsx_runtime.jsx(StageMark, { stage: stageOf$1(view, slice) }),
						import_jsx_runtime.jsxs("span", {
							className: "min-w-0 flex-1 truncate phone:whitespace-normal",
							children: [title, slice === null ? null : import_jsx_runtime.jsx("span", {
								className: "hidden text-compact text-sub phone:block",
								children: capital(slice.state)
							})]
						}),
						count === 0 ? null : import_jsx_runtime.jsxs("b", {
							className: "font-mono text-xs text-amber",
							children: [import_jsx_runtime.jsx("span", {
								className: "sr-only",
								children: ", open comments: "
							}), count]
						})
					]
				})
			}, id);
		})
	});
}
function openComments(view) {
	const counts = new Map();
	const ids = new Map(view.outline.entries.map(({ anchor, id }) => [anchor, id]));
	let entry = null;
	for (const [id, block] of view.outline.ids) {
		if (block.type === "heading") entry = ids.get(block.anchor) ?? entry;
		if (entry === null) continue;
		const open = commentsAt(view, id).filter(({ state }) => state === "waiting" || state === "picked-up").length;
		counts.set(entry, (counts.get(entry) ?? 0) + open);
	}
	return counts;
}
// client/plan-reader/plan-header.tsx
var STATES = {
	proposed: {
		name: "Proposed",
		color: "border-sky/50 text-sky"
	},
	active: {
		name: "Active",
		color: "border-mint/50 text-mint"
	},
	complete: {
		name: "Complete",
		color: "border-merged/50 text-merged"
	},
	superseded: {
		name: "Superseded",
		color: "border-edge-strong text-sub"
	}
};
function PlanHeader({ view, versions, isRead }) {
	const isPhone = useIsPhone();
	const { document } = view.outline;
	const state = document.state === null ? null : STATES[document.state];
	const merged = document.slices.filter((slice) => slice.state === "merged").length;
	return import_jsx_runtime.jsxs("header", {
		className: "flex flex-col gap-2",
		children: [
			isPhone ? null : import_jsx_runtime.jsxs("p", {
				className: "text-xs text-sub",
				children: [
					view.project.name,
					" ",
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "text-dim",
						children: "›"
					}),
					" ",
					import_jsx_runtime.jsx(Link, {
						className: "hover:text-ink hover:underline",
						to: linkTo("/plans", { project: view.project.id }),
						children: "Plans"
					})
				]
			}),
			import_jsx_runtime.jsx("p", {
				"aria-hidden": "true",
				className: "text-2xl/[1.25] font-bold tracking-tight phone:text-[1.625rem]/[1.2]",
				children: document.title
			}),
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sub phone:text-sm",
				children: [
					state === null ? null : import_jsx_runtime.jsx("span", {
						className: `rounded border px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase ${state.color}`,
						children: state.name
					}),
					document.slices.length === 0 ? null : import_jsx_runtime.jsxs("span", {
						className: "inline-flex flex-wrap items-center gap-x-2 gap-y-1",
						children: [
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "inline-flex flex-wrap gap-1",
								children: document.slices.map((slice) => import_jsx_runtime.jsx("span", { className: `size-2 rounded-xs border ${slice.state === "merged" ? "border-merged bg-merged" : slice.state === "in progress" ? "border-mint bg-mint/40" : "border-control"}` }, slice.ref))
							}),
							merged,
							" of ",
							document.slices.length,
							" ",
							document.slices.length === 1 ? "slice" : "slices",
							" merged"
						]
					}),
					import_jsx_runtime.jsxs("span", { children: [
						"About ",
						minutesToRead(document),
						" min"
					] }),
					isRead ? import_jsx_runtime.jsxs("span", {
						className: "inline-flex items-center gap-1 text-mint",
						children: [import_jsx_runtime.jsx(Icon, { name: "check" }), "Read"]
					}) : null
				]
			}),
			versions.length > 1 || view.source.kind === "worktree" ? import_jsx_runtime.jsx(Versions, {
				versions,
				view
			}) : null,
			document.state === "proposed" ? import_jsx_runtime.jsxs("p", {
				className: "mt-1 rounded-xl border border-edge bg-bg px-3.5 py-3 text-sub phone:bg-surface phone:text-[0.9375rem]",
				children: [
					import_jsx_runtime.jsx("b", {
						className: "text-ink",
						children: "Read and comment here."
					}),
					" The go-ahead to build stays in chat. ",
					isPhone ? "Tap a paragraph to comment on it." : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
						"Use the ",
						import_jsx_runtime.jsx(Icon, {
							className: "inline size-4 align-text-bottom",
							name: "message"
						}),
						" button beside a paragraph to comment on it."
					] }),
					" Agents see comments when they next check for them."
				]
			}) : null
		]
	});
}
function versionName(source) {
	return source.kind === "default" ? "Default branch" : source.branch ?? "A worktree without a branch";
}
function VersionLinks({ projectId, versions, current }) {
	return import_jsx_runtime.jsx("ul", {
		className: "flex flex-wrap gap-1.5",
		children: versions.map(({ plan, source }) => {
			const worktree = worktreeOf(source);
			const isCurrent = current !== null && worktreeOf(current) === worktree;
			return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Link, {
				"aria-current": isCurrent ? "true" : void 0,
				className: "inline-flex min-h-7.5 items-center rounded-lg border border-edge bg-bg px-2.5 text-sub hover:bg-hover hover:text-ink aria-current:border-mint/40 aria-current:bg-mint/10 aria-current:font-semibold aria-current:text-mint phone:min-h-11 phone:px-3.5 phone:text-sm",
				to: linkTo("/plan", {
					project: projectId,
					plan,
					worktree
				}),
				children: import_jsx_runtime.jsx("bdi", { children: versionName(source) })
			}) }, worktree ?? "default");
		})
	});
}
function Versions({ view, versions }) {
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Versions of this plan",
		className: "mt-1 flex flex-col gap-1.5",
		children: [import_jsx_runtime.jsxs("p", {
			className: "text-sub phone:text-sm",
			children: [
				versions.length === 1 ? "This plan is not on the default branch yet. You are reading" : `This plan has ${String(versions.length)} versions. You are reading`,
				" ",
				import_jsx_runtime.jsx("b", {
					className: "text-ink",
					children: import_jsx_runtime.jsx("bdi", { children: versionName(view.source) })
				}),
				"."
			]
		}), versions.length === 1 ? null : import_jsx_runtime.jsx(VersionLinks, {
			current: view.source,
			projectId: view.project.id,
			versions
		})]
	});
}
// client/plan-reader/read-mark.tsx
function ReadMark({ document: { projectId, plan, hash }, isRead }) {
	const isConnected = useIsConnected();
	const [progress, setProgress] = import_react.useState("idle");
	const [problem, setProblem] = import_react.useState(null);
	const status = import_react.useRef(null);
	const isDone = isRead || progress === "sent";
	const mark = async () => {
		setProgress("sending");
		setProblem(null);
		const request = {
			projectId,
			plan,
			hash
		};
		try {
			await ask("POST", "/api/inbox/read", object({}), request);
			status.current?.focus({ preventScroll: true });
			setProgress("sent");
		} catch (error) {
			setProgress("idle");
			setProblem(error instanceof ConnectionProblem && error.reason === "refused" ? error.message : "This was not saved, or the answer was lost. Try again.");
		}
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "The end of the plan",
		className: "mt-8 flex flex-col items-start gap-2 border-t border-edge pt-5",
		children: [
			import_jsx_runtime.jsx("p", {
				ref: status,
				className: "flex items-center gap-1.5 outline-none phone:text-base",
				role: "status",
				tabIndex: -1,
				children: isDone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, {
					className: "size-4 text-mint",
					name: "check"
				}), "You marked this plan as read. The go-ahead to build stays in chat."] }) : "You reached the end of this plan."
			}),
			isDone ? null : import_jsx_runtime.jsx(Button, {
				disabled: !isConnected,
				pending: progress === "sending",
				tone: "primary",
				onClick: () => {
					mark();
				},
				children: "Mark as read"
			}),
			isConnected || isDone ? null : import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "You can mark it once the connection is back."
			}),
			problem === null ? null : import_jsx_runtime.jsx("p", {
				className: "text-rose",
				role: "alert",
				children: problem
			})
		]
	});
}
// client/plan-reader/reading-line.tsx
function ReadingLine() {
	const line = import_react.useRef(null);
	import_react.useEffect(() => {
		const draw = () => {
			const { scrollHeight, clientHeight } = document.documentElement;
			const part = scrollHeight <= clientHeight ? 1 : Math.min(1, Math.max(0, scrollY / (scrollHeight - clientHeight)));
			line.current?.style.setProperty("transform", `scaleX(${String(part)})`);
		};
		draw();
		addEventListener("scroll", draw, { passive: true });
		return () => {
			removeEventListener("scroll", draw);
		};
	}, []);
	return import_jsx_runtime.jsx("span", {
		ref: line,
		"aria-hidden": "true",
		className: "absolute inset-x-0 -bottom-px h-0.5 origin-left bg-mint"
	});
}
// client/plan-reader/use-arrival.ts
function useArrival(isReady, aim) {
	const { key, hash } = useLocation();
	const type = useNavigationType();
	const last = import_react.useRef(null);
	useSavedPlace(isReady, key);
	import_react.useEffect(() => {
		const earlier = last.current;
		if (!isReady || earlier?.key === key) return;
		last.current = {
			key,
			aim
		};
		if (type === Action.Pop) {
			const saved = earlier === null ? savedPlace(key) : null;
			if (saved !== null) scrollTo({
				top: saved,
				behavior: "instant"
			});
			if (saved !== null || earlier !== null) return;
		}
		if (aim === null || aim === earlier?.aim && hash === "") return;
		const target = document.getElementById(aim);
		target?.scrollIntoView({
			block: "start",
			behavior: "instant"
		});
		if (target?.tabIndex === -1) target.focus({ preventScroll: true });
	}, [
		isReady,
		key,
		hash,
		aim,
		type
	]);
}
var name = (key) => `upshot.reading.${key} ${location.pathname}${location.search}`;
var [opening] = performance.getEntriesByType("navigation");
if (opening instanceof PerformanceNavigationTiming && opening.type === "navigate") sessionStorage.removeItem(name("default"));
function savedPlace(key) {
	const saved = sessionStorage.getItem(name(key));
	return saved === null ? null : Number(saved);
}
function useSavedPlace(isReady, key) {
	import_react.useLayoutEffect(() => {
		if (!isReady) return;
		const item = name(key);
		let place = scrollY;
		const note = () => {
			place = scrollY;
		};
		const save = () => {
			try {
				sessionStorage.setItem(item, String(place));
			} catch {}
		};
		addEventListener("scroll", note, { passive: true });
		addEventListener("pagehide", save);
		return () => {
			removeEventListener("scroll", note);
			removeEventListener("pagehide", save);
			save();
		};
	}, [isReady, key]);
}
// client/plan-reader/place.ts
function placesIn(article) {
	return new Map([...article?.querySelectorAll("[data-paragraph]") ?? []].map((row) => [row.dataset["paragraph"] ?? "", row.getBoundingClientRect().top]));
}
function keepPlace(article, before) {
	if (scrollY === 0) return;
	const after = placesIn(article);
	const line = innerHeight / 3;
	const [id, top] = [...before].filter(([id]) => after.has(id)).sort(([, a], [, b]) => Math.abs(a - line) - Math.abs(b - line))[0] ?? ["", 0];
	const now = after.get(id);
	if (now !== void 0) scrollBy({
		top: now - top,
		behavior: "instant"
	});
}
// client/plan-reader/use-document.ts
function useDocument({ projectId, plan, worktree }, hash, article) {
	const isConnected = useIsConnected();
	const [held, setHeld] = import_react.useState(null);
	const [problem, setProblem] = import_react.useState(null);
	const [attempt, setAttempt] = import_react.useState(0);
	const before = import_react.useRef(null);
	const isNewest = (held?.document ?? null)?.hash === hash;
	import_react.useEffect(() => {
		if (!isConnected || isNewest) return;
		let isLeft = false;
		ask("GET", `/api/plan-text?${new URLSearchParams({
			project: projectId,
			plan,
			...worktree === null ? {} : { worktree }
		}).toString()}`, planDocumentSchema).then((next) => {
			if (isLeft) return;
			before.current = placesIn(article.current);
			setProblem(null);
			setHeld((earlier) => ({
				document: next,
				outline: outlineOf(next),
				changed: earlier === null ? null : changedSince(earlier, next)
			}));
		}, (error) => {
			if (!isLeft) setProblem({ message: error instanceof ConnectionProblem && error.reason === "refused" ? error.message : null });
		});
		return () => {
			isLeft = true;
		};
	}, [
		isConnected,
		isNewest,
		projectId,
		plan,
		worktree,
		hash,
		attempt,
		article
	]);
	import_react.useLayoutEffect(() => {
		if (article.current !== null && before.current !== null) keepPlace(article.current, before.current);
		before.current = null;
	}, [held, article]);
	return {
		held,
		problem,
		retry: () => {
			setProblem(null);
			setAttempt((count) => count + 1);
		},
		dismissChange: () => {
			before.current = placesIn(article.current);
			setHeld((earlier) => earlier === null ? null : {
				...earlier,
				changed: null
			});
		}
	};
}
function changedSince({ document, changed }, next) {
	if (next.hash === document.hash) return changed;
	const known = new Set(document.blocks.map(({ paragraph }) => paragraphId(paragraph)));
	const ids = next.blocks.map(({ paragraph }) => paragraphId(paragraph));
	return new Set(ids.filter((id) => !known.has(id) || changed?.has(id) === true));
}
// client/plan-reader/use-selection.ts
var PARAGRAPH = "paragraph";
function useSelection$1(hasRail, fromComment) {
	const location = useLocation();
	const openedHere = wasOpenedHere(location.state) ? OPENED_HERE : null;
	const navigate = useNavigate();
	const [search] = useSearchParams();
	const closing = import_react.useRef(false);
	import_react.useEffect(() => {
		closing.current = false;
	}, [location.key]);
	const open = search.get(PARAGRAPH) ?? fromComment;
	const addressWith = (id) => {
		const next = new URLSearchParams(search);
		next.delete("comment");
		if (id === null) next.delete(PARAGRAPH);
		else next.set(PARAGRAPH, id);
		return `${location.pathname}?${next.toString()}`;
	};
	return {
		open,
		linkTo: (id) => ({
			to: addressWith(id),
			preventScrollReset: true,
			replace: hasRail || open !== null,
			state: hasRail ? null : open === null ? OPENED_HERE : openedHere
		}),
		close: () => {
			if (closing.current) return;
			closing.current = true;
			if (openedHere !== null) navigate(-1);
			else navigate(addressWith(null), {
				replace: true,
				preventScrollReset: true
			});
		}
	};
}
var OPENED_HERE = { openedThread: true };
function wasOpenedHere(state) {
	return typeof state === "object" && state !== null && "openedThread" in state;
}
// client/plan-reader/index.tsx
function PlanScreen() {
	const { project: id, plan, worktree, comment } = useParameters();
	const project = useProject(id)?.data;
	const inbox = useInbox();
	if (id === null || plan === null) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "document",
			title: "No plan is open",
			children: "Choose a project, and then one of its plans."
		})
	});
	if (project === void 0) return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(Loading, { children: "Loading the project" })
	});
	if (project.state === "unavailable") return import_jsx_runtime.jsx(Screen, {
		title: "Plan",
		children: import_jsx_runtime.jsx(ErrorState, {
			title: `${project.name} could not be read`,
			children: "The dashboard tries again by itself, and nothing was changed."
		})
	});
	const versions = project.planVersions.filter((version) => version.plan === plan);
	const isKnown = inbox?.data.replies.some((reply) => reply.id === comment && reply.target.kind === "paragraph" && reply.target.projectId === id && reply.target.plan === plan) ?? false;
	const version = findVersion(versions, plan, worktree) ?? (isKnown ? versions[0] : void 0);
	if (version === void 0) return import_jsx_runtime.jsx(Gone, {
		project,
		versions
	});
	return import_jsx_runtime.jsx(Reader, {
		project,
		version,
		versions
	}, JSON.stringify([
		id,
		plan,
		worktreeOf(version.source)
	]));
}
function Gone({ project, versions }) {
	const all = import_jsx_runtime.jsxs(Link, {
		className: buttonClass(),
		to: linkTo("/plans", { project: project.id }),
		children: ["All plans of ", project.name]
	});
	return import_jsx_runtime.jsx(Screen, {
		place: project.name,
		title: "Plan",
		children: versions.length === 0 ? import_jsx_runtime.jsx(EmptyState, {
			action: all,
			icon: "document",
			title: "This plan is not here",
			children: "It may have another name now, or its branch is gone."
		}) : import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(VersionLinks, {
				current: null,
				projectId: project.id,
				versions
			}),
			icon: "document",
			title: "This version is gone",
			children: "Its worktree was removed, or it has the same text as the default branch now. These versions are left:"
		})
	});
}
var NO_REPLIES = [];
function Reader({ project, version, versions }) {
	const article = import_react.useRef(null);
	const isPhone = useIsPhone();
	const hasRail = useHasRoom(RAIL) && !isPhone;
	const inbox = useInbox()?.data;
	const { hash } = useLocation();
	const { slice, comment: commentId } = useParameters();
	const address = {
		projectId: project.id,
		plan: version.plan,
		worktree: worktreeOf(version.source)
	};
	const reading = useDocument(address, version.hash, article);
	const outline = reading.held?.outline ?? null;
	const place = {
		projectId: project.id,
		plan: version.plan,
		source: version.source
	};
	const comments = commentsOn(inbox?.replies ?? NO_REPLIES, place, versions);
	const placed = outline === null ? null : placeComments(comments, outline);
	const fromComment = outline === null || placed === null ? null : placeOfComment(commentId, placed, outline.title === null ? "all" : paragraphId(outline.title.paragraph));
	const selection = useSelection$1(hasRail, fromComment);
	const drafts = useDrafts(place, versions, comments);
	const [tapped, setTapped] = import_react.useState(null);
	const questions = new Map((inbox?.questions ?? []).flatMap(({ id, projectId, sliceRef, state }) => state === "open" && projectId === project.id && sliceRef !== null ? [[sliceRef, id]] : []));
	const view = outline === null || placed === null ? null : {
		project,
		address,
		source: version.source,
		outline,
		comments,
		placed,
		drafts,
		questions,
		selection,
		tapped,
		changed: reading.held?.changed ?? null,
		tap: isPhone ? setTapped : null
	};
	useArrival(view !== null, aimOf(view, {
		hash,
		slice,
		isComment: fromComment !== null
	}));
	useFocusAfterClosing(selection.open);
	const screen = {
		title: version.title,
		place: `${project.name} · ${version.source.kind === "default" ? "Plan" : versionName(version.source)}`
	};
	if (view === null || reading.held === null) return import_jsx_runtime.jsx(Screen, {
		...screen,
		children: import_jsx_runtime.jsx(NoText, {
			reading,
			versions
		})
	});
	const isRead = inbox?.readPlans.some((read) => read.projectId === project.id && read.plan === version.plan && read.hash === reading.held?.document.hash) ?? false;
	const text = import_jsx_runtime.jsxs("article", {
		ref: article,
		children: [
			import_jsx_runtime.jsx(PlanHeader, {
				isRead,
				versions,
				view
			}),
			import_jsx_runtime.jsx(Changes, { reading }),
			import_jsx_runtime.jsx("div", {
				className: "mt-3 text-[0.9375rem]/[1.65] text-ink/92 phone:text-[1.0625rem]/[1.6]",
				children: import_jsx_runtime.jsx(Parts, {
					parts: nest(view.outline.shown),
					view
				})
			}),
			reading.held.document.state === "proposed" ? import_jsx_runtime.jsx(ReadMark, {
				document: reading.held.document,
				isRead
			}, reading.held.document.hash) : null
		]
	});
	if (isPhone) return import_jsx_runtime.jsxs(Screen, {
		...screen,
		actions: import_jsx_runtime.jsx(PhoneActions, { view }),
		bottom: import_jsx_runtime.jsx(PhoneBar, {
			view,
			onClear: () => {
				setTapped(null);
			}
		}),
		children: [
			text,
			import_jsx_runtime.jsx(ContentsSheet, { view }),
			import_jsx_runtime.jsx(CommentsSheet, { view })
		]
	});
	return import_jsx_runtime.jsxs(Screen, {
		...screen,
		children: [import_jsx_runtime.jsxs("div", {
			className: `grid items-start gap-3.5 ${hasRail ? "grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[14.375rem_minmax(0,1fr)_21.5rem]" : "grid-cols-1"}`,
			children: [
				hasRail ? import_jsx_runtime.jsxs("nav", {
					"aria-label": "Contents",
					className: "sticky top-3 hidden max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-2 xl:block",
					children: [import_jsx_runtime.jsx("h2", {
						className: "label px-2 py-1.5",
						children: "Contents"
					}), import_jsx_runtime.jsx(Contents, { view })]
				}) : null,
				import_jsx_runtime.jsx("div", {
					className: "rounded-xl border border-edge bg-surface pt-5 pr-13 pb-10 pl-7",
					children: import_jsx_runtime.jsxs("div", {
						className: "mx-auto max-w-176",
						children: [import_jsx_runtime.jsxs("div", {
							className: `-mb-6 flex justify-end gap-1.5 ${hasRail ? "xl:hidden" : ""}`,
							children: [hasRail ? null : import_jsx_runtime.jsxs(Link, {
								...selection.linkTo("all"),
								className: toolbar,
								children: [
									import_jsx_runtime.jsx(Icon, { name: "message" }),
									"Comments",
									comments.length === 0 ? "" : ` · ${String(comments.length)}`
								]
							}), import_jsx_runtime.jsx(Popover, {
								button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Icon, { name: "list" }), "Contents"] }),
								buttonClass: toolbar,
								label: "Contents",
								children: import_jsx_runtime.jsx("nav", {
									"aria-label": "Contents",
									children: import_jsx_runtime.jsx(Contents, { view })
								})
							})]
						}), text]
					})
				}),
				hasRail ? import_jsx_runtime.jsx(CommentsRail, { view }) : null
			]
		}), hasRail ? null : import_jsx_runtime.jsx(CommentsSheet, { view })]
	});
}
var toolbar = "relative z-1 inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-xs text-sub hover:bg-hover hover:text-ink";
function placeOfComment(id, { beside, near, whole }, title) {
	if (whole.some((comment) => comment.id === id)) return title;
	return [...beside, ...near].find(([, comments]) => comments.some((comment) => comment.id === id))?.[0] ?? null;
}
function NoText({ reading: { problem, retry }, versions }) {
	if (!useIsConnected()) return import_jsx_runtime.jsx(EmptyState, {
		icon: "offline",
		title: "This plan is not open yet",
		children: PAGE.isPhoneListener ? "The text of a plan is not kept on this phone. It opens by itself when your PC answers again." : "The text of a plan is not kept in this browser. It opens by itself when the server answers again."
	});
	if (problem === null) return import_jsx_runtime.jsx(Loading, { children: "Loading the plan" });
	return import_jsx_runtime.jsxs(ErrorState, {
		title: "The plan could not be loaded",
		onRetry: retry,
		children: [problem.message ?? "The answer did not arrive. Nothing was changed.", versions.length > 1 ? " Another version of it may open." : ""]
	});
}
function Changes({ reading: { held, problem, retry, dismissChange } }) {
	const isPhone = useIsPhone();
	const changed = held?.changed ?? null;
	const name = `pointer-events-auto flex items-center gap-2 rounded-xl border bg-elev py-1.5 pr-1.5 pl-3 shadow-2xl ${problem === null ? "border-sky/50" : "border-rose/50"}`;
	return import_jsx_runtime.jsx("div", {
		className: `pointer-events-none sticky z-5 flex h-0 justify-center ${isPhone ? "top-16" : "top-3"}`,
		role: "status",
		children: problem !== null ? import_jsx_runtime.jsxs("div", {
			className: name,
			children: [import_jsx_runtime.jsx("span", { children: "The newest text could not be loaded." }), import_jsx_runtime.jsx(Button, {
				onClick: retry,
				children: "Try again"
			})]
		}) : changed === null ? null : import_jsx_runtime.jsxs("div", {
			className: `${name} h-max`,
			children: [import_jsx_runtime.jsxs("span", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-sky",
					children: "This plan changed."
				}),
				" ",
				changed.size === 0 ? "Some of its text is gone." : `${String(changed.size)} ${changed.size === 1 ? "part is" : "parts are"} new and marked.`
			] }), import_jsx_runtime.jsx(IconButton, {
				icon: "close",
				label: "Hide this and the marks",
				onClick: dismissChange
			})]
		})
	});
}
function PhoneActions({ view }) {
	const { link, state } = useSheet("contents");
	const count = view.comments.length;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs(Link, {
			...view.selection.linkTo("all"),
			"aria-label": count === 0 ? "Comments" : `Comments, ${String(count)}`,
			className: `${iconButtonClass} relative`,
			"data-thread": "all",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-5.5",
				name: "message"
			}), count === 0 ? null : import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-mint px-1 font-mono text-2xs font-bold text-on-fill",
				children: count
			})]
		}),
		import_jsx_runtime.jsx(Link, {
			preventScrollReset: true,
			"aria-label": "Contents",
			className: iconButtonClass,
			state,
			to: link,
			children: import_jsx_runtime.jsx(Icon, {
				className: "size-5.5",
				name: "list"
			})
		}),
		import_jsx_runtime.jsx(ReadingLine, {})
	] });
}
function ContentsSheet({ view }) {
	const { isOpen, close } = useSheet("contents");
	return isOpen ? import_jsx_runtime.jsx(Sheet, {
		title: "Contents",
		onClose: close,
		children: import_jsx_runtime.jsx(Contents, {
			replace: true,
			view
		})
	}) : null;
}
function PhoneBar({ view, onClear }) {
	const block = blockOf(view, view.tapped);
	if (block === null) {
		const { title } = view.outline;
		return import_jsx_runtime.jsxs(Link, {
			...view.selection.linkTo(title === null ? "all" : paragraphId(title.paragraph)),
			className: "flex min-h-11 items-center gap-2.5 rounded-full border border-control bg-bg px-4 text-sub",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-5",
				name: "message"
			}), "Comment on this plan"]
		});
	}
	return import_jsx_runtime.jsxs("div", {
		className: "flex items-center gap-2",
		children: [
			import_jsx_runtime.jsxs("p", {
				className: "min-w-0 flex-1 truncate text-sm text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "sr-only",
					children: "Chosen: "
				}), firstWords(wordsOf(block))]
			}),
			import_jsx_runtime.jsxs(Link, {
				...view.selection.linkTo(paragraphId(block.paragraph)),
				className: buttonClass("primary"),
				children: [import_jsx_runtime.jsx(Icon, { name: "message" }), "Comment"]
			}),
			import_jsx_runtime.jsx(IconButton, {
				icon: "close",
				label: "Choose nothing",
				onClick: onClear
			})
		]
	});
}
function useFocusAfterClosing(open) {
	const last = import_react.useRef(open);
	import_react.useEffect(() => {
		const before = last.current;
		last.current = open;
		if (before === null || open !== null || document.activeElement !== document.body) return;
		document.querySelector(`[data-thread="${CSS.escape(before)}"]`)?.focus({ preventScroll: true });
	}, [open]);
}
var RAIL = "(min-width: 1041px)";
function useHasRoom(query) {
	return import_react.useSyncExternalStore((changed) => {
		const media = matchMedia(query);
		media.addEventListener("change", changed);
		return () => {
			media.removeEventListener("change", changed);
		};
	}, () => matchMedia(query).matches);
}
// shared/timeline/milestones.ts
var KINDS = [
	"pr-opened",
	"ci-green",
	"pr-merged",
	"plan-finished"
];
var TOO_CLOSE = .025;
function idOf({ kind, at, plan, sliceRef, prNumber }) {
	return [
		kind,
		Date.parse(at),
		sliceRef ?? plan ?? "",
		prNumber ?? ""
	].join(" ");
}
function milestonesIn(milestones, window, plan) {
	return milestones.filter((milestone) => plan === null || milestone.plan === plan).map((milestone) => ({
		...milestone,
		id: idOf(milestone),
		time: Date.parse(milestone.at)
	})).filter(({ time }) => time >= window.from && time <= window.to).sort((a, b) => a.time - b.time || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.id.localeCompare(b.id));
}
function cluster(pins, { from, to }) {
	const groups = [];
	for (const pin of pins) {
		const group = groups.at(-1);
		const last = group?.at(-1);
		if (group !== void 0 && last !== void 0 && pin.time - last.time <= (to - from) * TOO_CLOSE) group.push(pin);
		else groups.push([pin]);
	}
	return groups.flatMap((items) => {
		const [first] = items;
		if (first === void 0) return [];
		return [{
			items,
			primary: items.reduce((best, pin) => KINDS.indexOf(pin.kind) >= KINDS.indexOf(best.kind) ? pin : best, first),
			time: items.reduce((sum, { time }) => sum + time, 0) / items.length
		}];
	});
}
// shared/timeline/work.ts
var MINUTE$1 = 6e4;
var HOUR = 60 * MINUTE$1;
var DAY = 24 * HOUR;
function timeOf$1(text) {
	return text === null || text === void 0 ? null : Date.parse(text);
}
function isSession(task) {
	return task.role === "Session";
}
function isRunning(task) {
	return task.active && task.evidence === "current";
}
function spanOf(task) {
	const from = timeOf$1(task.startedAt);
	if (from === null) return null;
	const open = isRunning(task) ? 1e400 : task.evidence === "unverified" ? null : timeOf$1(task.reportedAt);
	const to = timeOf$1(task.endedAt) ?? open;
	return to === null || to < from ? null : {
		from,
		to
	};
}
function before(span, end) {
	return span.from >= end ? null : {
		from: span.from,
		to: Math.min(span.to, end)
	};
}
var PROVIDERS$1 = [
	["codex", /\b(?:codex|openai|chatgpt|astra|terra|luna|sol)\b|gpt[-_ ]?\d/i],
	["claude", /\b(?:claude|anthropic|opus|sonnet|haiku|fable)\b/i],
	["antigravity", /\b(?:antigravity|gemini|google|neon|hydrogen|carbon)\b/i]
];
function providerOf({ poolIds, harness, subscription, model, source }) {
	for (const text of [
		...poolIds,
		harness,
		subscription,
		model,
		source
	]) {
		const found = PROVIDERS$1.find(([, pattern]) => text !== null && pattern.test(text));
		if (found !== void 0) return found[0];
	}
	return "other";
}
function modelName(raw) {
	const name = raw.trim().replace(/^(?:openai|anthropic|google|codex|claude|antigravity):/i, "");
	if (!/[-_]/.test(name)) return name === name.toLowerCase() ? capitalized$1(name) : name;
	return name.replace(/[-_]\d{8}$/, "").replace(/(?<=\b\d+)[-_](?=\d+(?:[-_]|$))/g, ".").replace(/^gpt[-_](?=\d)/i, "GPT:").split(/[-_]+/).map(capitalized$1).join(" ").replace(/^GPT:/, "GPT-");
}
function capitalized$1(word) {
	return word === "gpt" ? "GPT" : word.charAt(0).toUpperCase() + word.slice(1);
}
// shared/timeline/segments.ts
var RANK = {
	waiting: 6,
	review: 5,
	implementation: 4,
	planning: 3,
	failed: 2,
	"in-progress": 1,
	merged: 1
};
var LONG_WAIT = 15 * MINUTE$1;
function waitsOf$1(inbox, projectId) {
	const waits = new Map();
	const replied = new Set(inbox?.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
	for (const question of inbox?.questions ?? []) {
		const { sliceRef, state } = question;
		if (question.projectId !== projectId || sliceRef === null) continue;
		const isOpen = state === "open";
		const to = isOpen ? 1e400 : timeOf$1(question.closedAt);
		if (to === null) continue;
		const waitsFor = !isOpen ? null : replied.has(question.id) ? "reply" : "you";
		waits.set(sliceRef, [...waits.get(sliceRef) ?? [], {
			from: Date.parse(question.askedAt),
			to,
			waitsFor
		}]);
	}
	return waits;
}
function isClosed({ state }) {
	return state === "not kept" || state === "superseded";
}
function mergeTime(slice) {
	return slice.state === "merged" ? timeOf$1(slice.mergedAt) : null;
}
function phaseOf({ state, role }) {
	if (state === "failed" || state === "cancelled") return "failed";
	if (role === "Review") return "review";
	return role === "Planning" ? "planning" : "implementation";
}
function sliceSegments(slice, linked, assignments, waits = []) {
	const mergedAt = mergeTime(slice);
	const end = mergedAt ?? 1e400;
	const isOver = isClosed(slice) || slice.state === "merged";
	const tasks = linked.filter((task) => !isSession(task));
	const part = (span, phase, more = {}) => {
		const inside = span === null ? null : before(span, end);
		return inside === null ? [] : [{
			...inside,
			phase,
			waitsFor: null,
			rank: RANK[phase],
			task: null,
			...more
		}];
	};
	const work = tasks.flatMap((task) => part(spanOf(task), phaseOf(task), { task }));
	const asked = waits.flatMap((wait) => wait.to === 1e400 && isOver && mergedAt === null ? [] : part(wait, "waiting", {
		waitsFor: wait.waitsFor,
		rank: rankOf(wait)
	}));
	const known = work.length > 0 ? part(gapAfter(slice, tasks, assignments), "waiting", { rank: 0 }) : recorded(slice, mergedAt).flatMap(({ phase, ...span }) => part(span, phase));
	return joined([
		...work,
		...asked,
		...known
	]);
}
function rankOf({ waitsFor }) {
	return RANK.waiting + (waitsFor === "you" ? 2 : waitsFor === "reply" ? 1 : 0);
}
function recorded(slice, mergedAt) {
	const from = timeOf$1(slice.startedAt);
	if (from === null) return [];
	if (mergedAt !== null) return [{
		phase: "merged",
		from,
		to: mergedAt
	}];
	return slice.state === "in progress" ? [{
		phase: "in-progress",
		from,
		to: 1e400
	}] : [];
}
function gapAfter(slice, tasks, assignments) {
	const mergedAt = mergeTime(slice);
	if (assignments === "stale" || assignments === "unavailable" || slice.state === "proposed" || isClosed(slice)) return null;
	if (slice.state === "merged" && mergedAt === null) return null;
	if (tasks.some(({ active }) => active)) return null;
	const end = mergedAt ?? 1e400;
	const started = tasks.filter(({ startedAt }) => (timeOf$1(startedAt) ?? -1e400) < end);
	const finished = started.flatMap((task) => {
		const span = task.state === "completed" ? spanOf(task) : null;
		return span === null ? [] : [{
			task,
			to: Math.min(span.to, end)
		}];
	});
	if (finished.length === 0) return null;
	const last = Math.max(...finished.map(({ to }) => to));
	const isCertain = finished.every(({ task, to }) => to < last || task.endedAt !== null && task.evidence === "current");
	const isFailed = started.some((task) => phaseOf(task) === "failed" && stopOf(task) >= last);
	return isCertain && !isFailed && end > last ? {
		from: last,
		to: end
	} : null;
	function stopOf(task) {
		const known = [timeOf$1(task.startedAt), timeOf$1(task.endedAt) ?? spanOf(task)?.to ?? null].filter((time) => time !== null);
		return known.length === 0 ? 1e400 : Math.min(Math.max(...known), end);
	}
}
function joined(parts) {
	const moments = [...new Set(parts.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a < b ? -1 : 1);
	const segments = [];
	for (const [index, from] of moments.entries()) {
		const to = moments[index + 1];
		if (to === void 0) break;
		const here = parts.filter((part) => part.from <= from && part.to >= to);
		const [first, ...others] = here;
		if (first === void 0) continue;
		const shown = others.reduce((best, part) => part.rank > best.rank || part.rank === best.rank && part.from > best.from ? part : best, first);
		const running = here.flatMap(({ phase, task }) => phase === shown.phase && task !== null && isRunning(task) ? [task] : []);
		add(segments, {
			from,
			to,
			phase: shown.phase,
			waitsFor: shown.waitsFor,
			isGrowing: to === 1e400 && running.length > 0,
			isQuiet: to === 1e400 && running.length > 0 && running.every(({ quietSince }) => quietSince !== null),
			runs: shown.task === null ? [] : [{
				from,
				to,
				provider: providerOf(shown.task),
				model: shown.task.model,
				taskIds: [shown.task.id]
			}]
		});
	}
	return segments;
}
function add(segments, next) {
	const last = segments.at(-1);
	if (last?.to !== next.from || last.phase !== next.phase || last.waitsFor !== next.waitsFor) {
		segments.push(next);
		return;
	}
	Object.assign(last, {
		to: next.to,
		isGrowing: next.isGrowing,
		isQuiet: next.isQuiet
	});
	const run = last.runs.at(-1);
	for (const later of next.runs) if (run?.provider === later.provider && run.model === later.model) Object.assign(run, {
		to: later.to,
		taskIds: [...new Set([...run.taskIds, ...later.taskIds])]
	});
	else last.runs.push(later);
}
function lasted(segments, at, counts) {
	return segments.filter(counts).reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, at) - from), 0);
}
function workedFor(segments, at) {
	return lasted(segments, at, ({ phase }) => phase === "planning" || phase === "implementation" || phase === "review");
}
function waitedFor(segments, at) {
	return lasted(segments.slice(-1), at, ({ phase }) => phase === "waiting");
}
function isLongWait(segments, at) {
	const waited = waitedFor(segments, at);
	const worked = workedFor(segments, at);
	return waited >= LONG_WAIT || worked > 0 && waited > worked;
}
// shared/timeline/stage.ts
var ORDER$1 = [
	"review",
	"implementation",
	"planning"
];
function stageOf(slice, tasks, segments) {
	const only = (stage) => ({
		stage,
		since: null,
		waitsFor: null
	});
	if (slice.state === "merged") return only("merged");
	if (isClosed(slice)) return only("closed");
	const last = segments.at(-1);
	if (last?.to === 1e400 && last.phase !== "merged") return {
		stage: last.phase,
		since: last.from,
		waitsFor: last.waitsFor
	};
	const running = new Set(tasks.filter((task) => isRunning(task) && !isSession(task)).map(phaseOf));
	const untimed = ORDER$1.find((phase) => running.has(phase));
	if (untimed !== void 0) return only(untimed);
	if (slice.state === "proposed") return only("not-started");
	if (last?.phase === "failed") return only("failed");
	return only(slice.state === "in progress" || segments.length > 0 ? "in-progress" : "not-started");
}
function showsTasks({ title }, tasks) {
	const own = tasks.filter((task) => !isSession(task));
	return own.length > 1 || own.some((task) => task.title !== title);
}
// shared/timeline/plans.ts
function timelineOf(project, inbox) {
	const known = new Set(project.slices.map(({ ref }) => ref));
	const isLinked = (task) => !isSession(task) && task.sliceRef !== null && known.has(task.sliceRef);
	const tasks = Map.groupBy(sorted(project.tasks), (task) => isLinked(task) ? task.sliceRef : null);
	const waits = waitsOf$1(inbox, project.id);
	const slices = Map.groupBy(project.slices, ({ plan }) => plan);
	const nodeOf = (slice) => {
		const own = tasks.get(slice.ref) ?? [];
		const segments = sliceSegments(slice, own, project.sources.assignments, waits.get(slice.ref));
		const times = [
			...own.map(latestOf),
			timeOf$1(slice.mergedAt),
			timeOf$1(slice.startedAt),
			timeOf$1(slice.authorizedAt)
		];
		return {
			slice,
			tasks: own,
			segments,
			mergedAt: mergeTime(slice),
			isRunning: own.some(isRunning),
			latest: latest(times),
			...stageOf(slice, own, segments)
		};
	};
	return {
		plans: project.plans.map((plan) => {
			const own = slices.get(plan.name) ?? [];
			const nodes = own.map(nodeOf);
			const isComplete = isPlanComplete(plan, own);
			return {
				name: plan.name,
				plan,
				slices: nodes,
				isComplete,
				isRunning: nodes.some((node) => node.isRunning),
				completedAt: isComplete ? timeOf$1(plan.completedAt) : null,
				merged: own.filter(({ state }) => state === "merged").length
			};
		}),
		others: othersOf(tasks.get(null) ?? [])
	};
}
function othersOf(tasks) {
	if (tasks.length === 0) return null;
	const sessions = tasks.filter(isSession).length;
	const last = latest(tasks.map((task) => spanOf(task)?.to ?? null).filter((to) => to !== 1e400));
	return {
		tasks,
		sessions,
		unlinked: tasks.length - sessions,
		running: tasks.filter(isRunning).length,
		providers: [...new Set(tasks.map(providerOf))],
		lastAt: last === -1e400 ? null : last
	};
}
function isPlanComplete({ state }, slices) {
	if (state === "complete" || state === "superseded") return state === "complete";
	const wanted = slices.filter((slice) => !isClosed(slice));
	return wanted.length > 0 && wanted.every((slice) => slice.state === "merged");
}
function latest(times) {
	return Math.max(-1e400, ...times.filter((time) => time !== null));
}
function latestOf(task) {
	const start = timeOf$1(task.startedAt);
	return (isRunning(task) ? start : timeOf$1(task.endedAt) ?? start) ?? timeOf$1(task.reportedAt) ?? -1e400;
}
function by(...values) {
	return (a, b) => {
		for (const value of values) {
			const [first, second] = [value(a), value(b)];
			if (first !== second) return first < second ? -1 : 1;
		}
		return 0;
	};
}
function sorted(tasks) {
	return tasks.toSorted(by((task) => isRunning(task) ? 0 : 1, (task) => -latestOf(task)));
}
function sliceGroup({ slice, isRunning: runs }) {
	if (runs || slice.state === "in progress") return 0;
	return slice.state === "merged" || isClosed(slice) ? 2 : 1;
}
function planGroup({ plan, isRunning: runs, isComplete, slices }) {
	if (runs || slices.some(({ slice }) => slice.state === "in progress")) return 0;
	return isComplete || plan.state === "superseded" ? 2 : 1;
}
function planLatest(node) {
	if (planGroup(node) === 0) return 1e400;
	return latest([
		...node.slices.map((slice) => slice.latest),
		node.completedAt,
		timeOf$1(node.plan.startedAt)
	]);
}
function viewOf({ plans, others }, { plan, showsMerged, keep }) {
	const chosen = plans.filter(({ name }) => plan === null || name === plan);
	const isKept = ({ slice }) => slice.ref === keep?.slice;
	return {
		plans: chosen.filter((node) => showsMerged || !node.isComplete || node.name === keep?.plan || node.slices.some(isKept)).toSorted(by(planGroup, (node) => -planLatest(node))).map((node) => ({
			node,
			slices: node.slices.filter((slice) => showsMerged || slice.stage !== "merged" || isKept(slice)).toSorted(by(sliceGroup, (slice) => -slice.latest))
		})),
		mergedSlices: chosen.reduce((sum, { merged }) => sum + merged, 0),
		others: plan === null ? others : null
	};
}
var IDLE = new Set([
	"not-started",
	"merged",
	"closed"
]);
function activeSlices({ slices }) {
	return slices.filter(({ stage }) => !IDLE.has(stage)).length;
}
function flatSlices({ plans }) {
	return plans.flatMap(({ slices }) => slices).filter(({ stage, segments }) => stage !== "not-started" && (stage !== "closed" || segments.length > 0)).toSorted(by((node) => node.isRunning ? 0 : 1, (node) => -node.latest));
}
function isInside({ from, to }, window, at) {
	return Math.min(to, at) > Math.max(from, window.from) && from < window.to;
}
var MOST_LANES = 6;
function previewLanes(slices, window, at) {
	const all = slices.filter(({ stage, segments }) => (stage === "merged" || !IDLE.has(stage)) && segments.some((segment) => isInside(segment, window, at)));
	return {
		lanes: all.slice(0, MOST_LANES),
		left: Math.max(0, all.length - MOST_LANES)
	};
}
function runningNow({ activeCount, slices, tasks }, plan) {
	const refs = new Set(slices.filter((slice) => slice.plan === plan).map(({ ref }) => ref));
	const inPlan = () => tasks.filter((task) => isRunning(task) && !isSession(task) && task.sliceRef !== null && refs.has(task.sliceRef)).length;
	return {
		count: plan === null ? activeCount.verified : inPlan(),
		isComplete: activeCount.coverage === "complete"
	};
}
function tasksOf({ plans, others }) {
	return [...plans.flatMap(({ slices }) => slices.flatMap(({ tasks }) => tasks)), ...others?.tasks ?? []];
}
function workIn(shown) {
	return tasksOf(shown).flatMap((task) => task.evidence === "unverified" ? [] : spanOf(task) ?? []);
}
function earliestIn({ milestones }, shown, { plan }) {
	const known = (times) => times.flatMap((time) => timeOf$1(time) ?? []);
	return {
		tasks: known(tasksOf(shown).map(({ startedAt }) => startedAt)),
		others: known([...shown.plans.flatMap(({ node, slices }) => [
			node.plan.startedAt,
			node.plan.completedAt,
			...slices.flatMap(({ slice }) => [
				slice.authorizedAt,
				slice.startedAt,
				slice.mergedAt
			])
		]), ...milestones.filter((milestone) => plan === null || milestone.plan === plan).map(({ at }) => at)])
	};
}
// shared/timeline/window.ts
var LENGTHS = {
	"30m": 30 * MINUTE$1,
	"2h": 2 * HOUR,
	"6h": 6 * HOUR,
	"24h": DAY
};
var LONGEST = 30 * DAY;
var SHORTEST = MINUTE$1;
var LEAD = .045;
function windowOf({ range, custom }, now, starts) {
	if (custom !== null) return {
		from: custom.from,
		to: custom.to,
		isLive: false,
		notice: null
	};
	const { from, notice } = range === "all" ? wholeTime(now, starts) : {
		from: now - LENGTHS[range],
		notice: null
	};
	return {
		from,
		to: now + (now - from) * LEAD,
		isLive: true,
		notice
	};
}
function wholeTime(now, { tasks, others }) {
	const known = [...tasks, ...others].filter((time) => time <= now);
	if (known.length === 0) return {
		from: now - LENGTHS["30m"],
		notice: "Nothing here has a known time, so this shows the last 30 minutes."
	};
	const earliest = known.reduce((a, b) => Math.min(a, b));
	const from = now - LONGEST;
	if (earliest >= from) return {
		from: Math.min(earliest, now - SHORTEST),
		notice: null
	};
	const older = tasks.filter((time) => time < from).length;
	return {
		from,
		notice: `This shows the last 30 days. ${older === 0 ? "Plans and slices" : older === 1 ? "1 older task" : `${String(older)} older tasks`} began before them.`
	};
}
function panned(choice, now, starts, direction) {
	const window = windowOf(choice, now, starts);
	const to = window.isLive ? now : window.to;
	const length = to - window.from;
	const shift = direction * length / 2;
	return to + shift >= now - length * .045 ? null : {
		from: window.from + shift,
		to: to + shift
	};
}
function zoomedTo(window, start, end, now) {
	const last = Math.min(window.to, now);
	const inside = (time) => Math.min(last, Math.max(window.from, time));
	const [a, b] = [inside(Math.min(start, end)), inside(Math.max(start, end))];
	const length = Math.min(last - window.from, Math.max(SHORTEST, b - a));
	const from = Math.max(window.from, Math.min(last - length, Math.round((a + b - length) / 2)));
	return {
		from,
		to: from + length
	};
}
var SECOND = 1e3;
var STEPS = [
	10 * SECOND,
	30 * SECOND,
	MINUTE$1,
	2 * MINUTE$1,
	5 * MINUTE$1,
	10 * MINUTE$1,
	15 * MINUTE$1,
	30 * MINUTE$1,
	HOUR,
	3 * HOUR,
	6 * HOUR,
	12 * HOUR,
	DAY,
	2 * DAY,
	4 * DAY
];
var MOST_TICKS = 8;
function ticksIn({ from, to }, offsetAt) {
	const step = STEPS.find((length) => (to - from) / length <= MOST_TICKS * 1.045) ?? 3456e5;
	const ticks = [];
	for (let clock = Math.ceil((from + offsetAt(from)) / step) * step;; clock += step) {
		const time = clock - offsetAt(clock - offsetAt(from));
		if (time > to) return ticks;
		if (time >= from) ticks.push({
			time,
			isMidnight: clock % DAY === 0
		});
	}
}
function concurrencyIn(work, window, at, steps = 48) {
	const end = Math.min(window.to, at);
	const length = (end - window.from) / steps;
	if (length <= 0) return {
		counts: Array(steps).fill(0),
		peak: 0
	};
	const changes = work.map(({ from, to }) => ({
		from: Math.max(from, window.from),
		to: Math.min(to, end)
	})).filter(({ from, to }) => to > from).flatMap(({ from, to }) => [{
		time: from,
		change: 1
	}, {
		time: to,
		change: -1
	}]).sort((a, b) => a.time - b.time || a.change - b.change);
	let running = 0;
	let next = 0;
	const counts = Array.from({ length: steps }, (_, step) => {
		const start = window.from + step * length;
		let most = null;
		for (let item = changes[next]; item !== void 0 && (item.time <= start || item.time < start + length); item = changes[next]) {
			if (item.time > start) most = Math.max(most ?? 0, running);
			running += item.change;
			next += 1;
		}
		return Math.max(most ?? 0, running);
	});
	return {
		counts,
		peak: Math.max(...counts)
	};
}
// client/plans/slices.ts
function sliceStatus({ state, ready }) {
	if (state !== "authorized") return state;
	return ready ? "ready" : "blocked";
}
var FILTERS = [
	"in progress",
	"authorized",
	"blocked",
	"proposed",
	"merged",
	"not kept",
	"superseded"
];
function readFilter(text) {
	return FILTERS.find((filter) => filter === text) ?? null;
}
function passes(slice, filter) {
	return filter === null || (filter === "blocked" ? sliceStatus(slice) === "blocked" : slice.state === filter);
}
function planProgress({ plans, slices }) {
	return plans.map(({ name, title }) => {
		const own = slices.filter(({ plan }) => plan === name);
		const count = (status) => own.filter((slice) => sliceStatus(slice) === status).length;
		const merged = count("merged");
		return {
			name,
			title,
			total: own.length,
			merged,
			inProgress: count("in progress"),
			blocked: count("blocked"),
			open: own.length - merged
		};
	});
}
function searchOf({ plans }, query) {
	const words = query.toLowerCase().split(/\s+/).filter((word) => word !== "");
	const titles = new Map(plans.map(({ name, title }) => [name, title]));
	return ({ ref, title, summary, plan }) => {
		const text = [
			ref,
			title,
			summary,
			titles.get(plan)
		].join(" ").toLowerCase();
		return words.every((word) => text.includes(word));
	};
}
function filterSlices(plans, { plan, showsMerged, status: wanted, query }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter((slice) => showsMerged || slice.state !== "merged").filter(searchOf(plans, query));
	const status = !showsMerged && wanted === "merged" ? null : wanted;
	const counts = FILTERS.map((key) => ({
		key,
		count: found.filter((slice) => passes(slice, key)).length
	}));
	return {
		slices: found.filter((slice) => passes(slice, status)),
		status,
		chips: [{
			key: null,
			count: found.length
		}, ...counts.filter(({ key, count }) => count > 0 || key === status)],
		mergedCount: inPlan.filter(({ state }) => state === "merged").length
	};
}
function slicesOf({ slices }, plan) {
	return plan === null ? slices : slices.filter((slice) => slice.plan === plan);
}
function boardLanes(plans, { plan, query }) {
	const inPlan = slicesOf(plans, plan);
	const found = inPlan.filter(searchOf(plans, query));
	const lane = (state) => found.filter((slice) => slice.state === state);
	const [notKept, superseded] = [lane("not kept"), lane("superseded")];
	const ended = notKept.length === 0 ? "Superseded" : superseded.length === 0 ? "Not kept" : "Not kept or superseded";
	return {
		lanes: [
			{
				title: "In progress",
				slices: lane("in progress")
			},
			{
				title: "Authorized",
				slices: lane("authorized")
			},
			{
				title: "Proposed",
				slices: lane("proposed")
			},
			...notKept.length + superseded.length === 0 ? [] : [{
				title: ended,
				slices: [...notKept, ...superseded]
			}]
		],
		merged: lane("merged"),
		mergedCount: inPlan.filter(({ state }) => state === "merged").length
	};
}
function defaultSlice(slices) {
	const first = (status) => slices.find((slice) => sliceStatus(slice) === status);
	return first("in progress") ?? first("blocked") ?? first("ready") ?? slices[0] ?? null;
}
// client/plans/marks.tsx
var STATUSES = {
	"in progress": {
		name: "In progress",
		color: "text-mint",
		stage: "implementation"
	},
	ready: {
		name: "Ready",
		color: "text-ink",
		stage: "not-started"
	},
	blocked: {
		name: "Blocked",
		color: "text-amber",
		stage: "waiting"
	},
	proposed: {
		name: "Proposed",
		color: "text-sub",
		stage: "not-started"
	},
	merged: {
		name: "Merged",
		color: "text-merged",
		stage: "merged"
	},
	"not kept": {
		name: "Not kept",
		color: "text-dim",
		stage: "not-started"
	},
	superseded: {
		name: "Superseded",
		color: "text-dim",
		stage: "not-started"
	}
};
var PHASES = {
	Planning: {
		stage: "planning",
		name: "planning"
	},
	Implementation: {
		stage: "implementation",
		name: "implementation"
	},
	Review: {
		stage: "review",
		name: "review"
	},
	Session: null
};
function StatusTag({ slice, tasks, isShort = false }) {
	const status = sliceStatus(slice);
	const { name, color, stage } = STATUSES[status];
	const running = status === "in progress" ? tasks.findLast((task) => task.sliceRef === slice.ref && isRunning(task)) : void 0;
	const phase = running === void 0 ? null : PHASES[running.role];
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold phone:text-compact ${color}`,
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "inline-flex",
			children: import_jsx_runtime.jsx(StageMark, { stage: phase?.stage ?? stage })
		}), import_jsx_runtime.jsxs("span", { children: [name, phase === null ? null : import_jsx_runtime.jsxs("span", {
			className: isShort ? "sr-only" : void 0,
			children: [" · ", phase.name]
		})] })]
	});
}
function ProgressBar({ done, total, className = "w-24" }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: `inline-block h-1 flex-none overflow-hidden rounded-full bg-edge-strong ${className}`,
		children: import_jsx_runtime.jsx("span", {
			className: "block h-full bg-merged",
			style: { width: `${String(total === 0 ? 0 : 100 * done / total)}%` }
		})
	});
}
var PIPS = {
	merged: "bg-merged",
	"in progress": "bg-mint",
	blocked: "hatched inset-ring inset-ring-amber/70",
	ready: "inset-ring inset-ring-sub",
	proposed: "inset-ring inset-ring-edge-strong",
	"not kept": "inset-ring inset-ring-edge",
	superseded: "inset-ring inset-ring-edge"
};
function Pips$1({ slices }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "flex flex-none flex-wrap gap-0.75 empty:hidden",
		children: slices.map((slice) => import_jsx_runtime.jsx("i", { className: `size-2 rounded-xs ${PIPS[sliceStatus(slice)]}` }, slice.ref))
	});
}
function Tag({ tone = "border-edge text-sub", children }) {
	return import_jsx_runtime.jsx("span", {
		className: `inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${tone}`,
		children
	});
}
function plural(count, one, many = `${one}s`) {
	return `${String(count)} ${count === 1 ? one : many}`;
}
// client/plans/work.ts
function runningTasks(projects) {
	return projects.flatMap((project) => project.state === "available" ? project.tasks.filter(isRunning) : []);
}
function nameOf$1(model) {
	const name = modelName(model ?? "");
	return name === "" ? "Unknown model" : name;
}
function allocation(tasks, pools) {
	return [...Map.groupBy(tasks, ({ model }) => model)].map(([model, own]) => {
		const used = new Set(own.flatMap(({ poolIds }) => poolIds));
		const tightest = pools.filter(({ id }) => used.has(id)).flatMap((pool) => bindingWindow(pool) ?? []).filter(({ unit }) => unit === "%" || unit === "percent").sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))[0];
		const [first] = own;
		return {
			model,
			count: own.length,
			name: nameOf$1(model),
			provider: first === void 0 ? "other" : providerOf(first),
			left: tightest?.remaining ?? null,
			isStale: tightest?.stale ?? false
		};
	}).sort((a, b) => b.count - a.count);
}
function coverageOf({ sources, activeCount }) {
	const gaps = [];
	if (sources.plans === "partial") gaps.push("Some plans could not be read");
	else if (sources.plans === "stale") gaps.push("The plans are from an earlier read");
	else if (sources.plans === "unavailable" && !sources.noPlans) gaps.push("The plans could not be read");
	if (sources.assignments === "stale") gaps.push("The last word about its tasks is old");
	else if (sources.assignments === "unavailable") gaps.push("No task has reported yet");
	else if (sources.assignments === "partial" || activeCount.coverage === "incomplete") gaps.push("More tasks may be running than Upshot knows of");
	return {
		isComplete: gaps.length === 0,
		gaps
	};
}
function worktreeSummary({ worktrees, sources }) {
	const { length } = worktrees;
	if (length === 0) return null;
	return {
		count: sources.worktreesTotal !== null && sources.worktreesTotal > length ? `${String(length)} of ${String(sources.worktreesTotal)}` : String(length),
		changed: worktrees.filter(({ dirty }) => dirty === true).length
	};
}
var RECENT = 72e5;
function recentWork({ tasks }, now) {
	const start = now - RECENT;
	const lanes = new Map();
	for (const task of tasks) {
		const { id, sliceRef, role } = task;
		const span = spanOf(task);
		if (span === null) continue;
		const from = Math.max(start, span.from);
		const to = Math.min(now, span.to);
		if (to <= from) continue;
		const lane = lanes.get(sliceRef ?? id) ?? [];
		lanes.set(sliceRef ?? id, lane);
		lane.push({
			role,
			from: 100 * (from - start) / RECENT,
			to: 100 * (to - start) / RECENT
		});
	}
	const starts = (lane) => Math.min(...lane.map(({ from }) => from));
	return [...lanes.values()].sort((a, b) => starts(a) - starts(b));
}
// client/plans/place.tsx
var SHEET = "slice";
function useLinkHere() {
	const path = usePath() ?? "/list";
	const here = useParameters();
	return (changes) => linkTo(path, {
		...here,
		...changes
	});
}
function useChange() {
	const linkHere = useLinkHere();
	const navigate = useNavigate();
	return (changes) => {
		navigate(linkHere(changes), {
			replace: true,
			preventScrollReset: true
		});
	};
}
var SlicesContext = import_react.createContext({
	shown: null,
	linkOf: () => ({ to: "" })
});
function SliceLinks({ shown, children }) {
	const isPhone = useIsPhone();
	const linkHere = useLinkHere();
	const { isOpen, link, state } = useSheet(SHEET);
	const linkOf = (slice) => {
		if (!isPhone) return {
			to: linkHere({ slice }),
			replace: true
		};
		const to = new URL(link, location.origin);
		to.searchParams.set("slice", slice);
		return {
			to: `${to.pathname}${to.search}`,
			state,
			replace: isOpen
		};
	};
	return import_jsx_runtime.jsx(SlicesContext, {
		value: {
			shown,
			linkOf
		},
		children
	});
}
function useSliceSheet() {
	return useSheet(SHEET);
}
function SliceLink({ slice, ...rest }) {
	const { shown, linkOf } = import_react.use(SlicesContext);
	return import_jsx_runtime.jsx(Link, {
		...rest,
		...linkOf(slice),
		preventScrollReset: true,
		"aria-current": slice === shown ? "true" : void 0,
		"data-slice": slice
	});
}
var search = hookstate({
	project: null,
	text: ""
});
function useSearch(project) {
	const { project: of, text } = useHookstate(search).get();
	return [of === project ? text : "", (next) => {
		search.set({
			project,
			text: next
		});
	}];
}
// client/plans/graph.ts
function dependencyGraph(plans, { plan, showsMerged }) {
	const finished = new Set(plan === null && !showsMerged ? planProgress(plans).filter(({ open }) => open === 0).map(({ name }) => name) : []);
	const slices = slicesOf(plans, plan).filter((slice) => !finished.has(slice.plan));
	const after = new Map(slices.map(({ ref }) => [ref, new Set()]));
	const before = new Map(slices.map(({ ref }) => [ref, new Set()]));
	const edges = [];
	const external = new Map();
	for (const { ref, dependsOn } of slices) for (const { target, resolved } of dependsOn) {
		if (target === null) continue;
		const next = after.get(target);
		if (next === void 0) external.set(ref, [...external.get(ref) ?? [], {
			ref: target,
			merged: resolved
		}]);
		else if (!next.has(ref)) {
			next.add(ref);
			before.get(ref)?.add(target);
			edges.push({
				from: target,
				to: ref,
				merged: resolved
			});
		}
	}
	const groups = groupsOf([...after.keys()], after, before);
	const groupOf = new Map(groups.flatMap((group) => group.map((ref) => [ref, group])));
	const depths = new Map(groups.map((group) => [group, 0]));
	for (const group of groups) for (const next of group.flatMap((ref) => [...after.get(ref) ?? []])) {
		const other = groupOf.get(next);
		if (other !== void 0 && other !== group) depths.set(other, Math.max(depths.get(other) ?? 0, (depths.get(group) ?? 0) + 1));
	}
	const columns = [];
	const independent = [];
	for (const { ref } of slices) {
		const group = groupOf.get(ref);
		if (group === void 0 || after.get(ref)?.size === 0 && before.get(ref)?.size === 0) independent.push(ref);
		else (columns[depths.get(group) ?? 0] ??= []).push(ref);
	}
	return {
		columns,
		independent,
		edges,
		external,
		hiddenPlans: finished.size,
		cycles: groups.filter((group) => group.length > 1 || group.some((ref) => after.get(ref)?.has(ref)))
	};
}
function groupsOf(refs, after, before) {
	const seen = new Set();
	const finished = [];
	for (const start of refs) {
		if (seen.has(start)) continue;
		seen.add(start);
		const stack = [{
			ref: start,
			next: [...after.get(start) ?? []]
		}];
		for (let top = stack.at(-1); top !== void 0; top = stack.at(-1)) {
			const ref = top.next.shift();
			if (ref === void 0) {
				finished.push(top.ref);
				stack.pop();
			} else if (!seen.has(ref)) {
				seen.add(ref);
				stack.push({
					ref,
					next: [...after.get(ref) ?? []]
				});
			}
		}
	}
	const grouped = new Set();
	return finished.reverse().flatMap((start) => {
		if (grouped.has(start)) return [];
		return [reach([start], before, grouped)];
	});
}
function reach(from, links, seen) {
	const found = [...from];
	for (const ref of from) seen.add(ref);
	for (const ref of found) for (const next of links.get(ref) ?? []) {
		if (seen.has(next)) continue;
		seen.add(next);
		found.push(next);
	}
	return found;
}
function dependencyChain(edges, ref) {
	const links = (key, other) => {
		const map = new Map();
		for (const edge of edges) map.set(edge[key], (map.get(edge[key]) ?? new Set()).add(edge[other]));
		return map;
	};
	const other = (one) => new Set(reach([ref], one, new Set()).slice(1));
	return {
		before: other(links("to", "from")),
		after: other(links("from", "to"))
	};
}
function nextInGraph({ columns, edges }, ref, key) {
	const column = columns.findIndex((refs) => refs.includes(ref));
	const row = columns[column]?.indexOf(ref) ?? 0;
	const rowOf = (one) => columns.find((refs) => refs.includes(one))?.indexOf(one) ?? 0;
	const nearest = (refs) => refs.filter((one) => one !== ref).sort((a, b) => Math.abs(rowOf(a) - row) - Math.abs(rowOf(b) - row))[0] ?? null;
	switch (key) {
		case "ArrowRight": return nearest(edges.filter(({ from }) => from === ref).map(({ to }) => to));
		case "ArrowLeft": return nearest(edges.filter(({ to }) => to === ref).map(({ from }) => from));
		case "ArrowDown": return columns[column]?.[row + 1] ?? null;
		case "ArrowUp": return columns[column]?.[row - 1] ?? null;
		case "Home": return columns[0]?.[0] ?? null;
		case "End": return columns.at(-1)?.at(-1) ?? null;
		default: return null;
	}
}
// client/plans/slice-card.tsx
var link = "font-semibold text-mint underline underline-offset-2 phone:inline-flex phone:min-h-11 phone:items-center";
function SliceCard({ slice, view, isShown }) {
	const { project } = view;
	const { ref, title, plan, summary, state, ready, authorizedOn, gates, merge, dependsOn, prs } = slice;
	const heading = import_react.useRef(null);
	const isFollowing = import_react.useRef(false);
	import_react.useEffect(() => {
		if (isFollowing.current) heading.current?.focus();
		isFollowing.current = false;
	}, [ref]);
	const follow = ({ target }) => {
		if (target instanceof Element && target.closest("[data-slice]") !== null) isFollowing.current = true;
	};
	const titles = new Map(project.slices.map((one) => [one.ref, one.title]));
	const to = (one) => import_jsx_runtime.jsx(SliceLink, {
		className: link,
		slice: one,
		children: [one, titles.get(one)].filter((part) => part !== void 0).join(" · ")
	});
	const cycle = dependencyGraph(project, {
		plan: null,
		showsMerged: true
	}).cycles.find((refs) => refs.includes(ref));
	const neededBy = project.slices.filter((one) => one.dependsOn.some(({ target }) => target === ref));
	const section = gitHubLink(slice.url);
	return import_jsx_runtime.jsxs("article", {
		className: "flex flex-col gap-2.5",
		onClickCapture: follow,
		children: [
			import_jsx_runtime.jsxs("header", { children: [
				import_jsx_runtime.jsx("p", {
					className: "font-mono text-xs text-dim phone:hidden",
					children: ref
				}),
				import_jsx_runtime.jsx("h2", {
					ref: heading,
					className: "mt-0.5 text-base/snug font-semibold",
					tabIndex: -1,
					children: title
				}),
				import_jsx_runtime.jsxs("p", {
					className: "mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1",
					children: [import_jsx_runtime.jsx(StatusTag, {
						slice,
						tasks: project.tasks
					}), import_jsx_runtime.jsx("span", {
						className: "text-sub",
						children: project.plans.find(({ name }) => name === plan)?.title ?? plan
					})]
				})
			] }),
			isShown ? null : import_jsx_runtime.jsx(Hidden, {
				slice,
				view
			}),
			summary === "" ? null : import_jsx_runtime.jsx("p", {
				className: "whitespace-pre-line",
				children: summary
			}),
			import_jsx_runtime.jsxs("dl", {
				className: "divide-y divide-hair border-y border-hair",
				children: [
					state === "authorized" ? import_jsx_runtime.jsx(Fact, {
						name: "Readiness",
						children: ready ? "Ready to build" : "Blocked by what it depends on"
					}) : null,
					authorizedOn === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Authorized",
						children: authorizedOn
					}),
					gates === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Gates",
						children: gates
					}),
					merge === null ? null : import_jsx_runtime.jsx(Fact, {
						name: "Merge",
						children: merge === "on green" ? "When its checks pass" : "After you test it"
					}),
					prs.length === 0 ? null : import_jsx_runtime.jsx(Fact, {
						name: "Delivered in",
						children: import_jsx_runtime.jsx(Lines, { children: prs.map(({ number, url }) => import_jsx_runtime.jsx(PullRequest, {
							number,
							url: gitHubLink(url)
						}, number)) })
					}),
					cycle === void 0 ? null : import_jsx_runtime.jsx(Fact, {
						name: "Cycle",
						children: import_jsx_runtime.jsx(Lines, { children: cycle.map((one) => import_jsx_runtime.jsx("span", { children: one !== ref ? to(one) : cycle.length === 1 ? "It waits for itself" : "This slice" }, one)) })
					}),
					import_jsx_runtime.jsx(Fact, {
						name: "Depends on",
						children: dependsOn.length === 0 ? "Nothing" : import_jsx_runtime.jsx(Lines, { children: dependsOn.map(({ text, target, resolved }) => target === null ? import_jsx_runtime.jsxs("span", { children: [
							text,
							" ",
							import_jsx_runtime.jsx("span", {
								className: "text-amber",
								children: "Not found"
							})
						] }, text) : import_jsx_runtime.jsxs("span", { children: [
							to(target),
							" ",
							import_jsx_runtime.jsx("span", {
								className: resolved ? "text-merged" : "text-amber",
								children: resolved ? "Merged" : "Waiting"
							})
						] }, target)) })
					}),
					import_jsx_runtime.jsx(Fact, {
						name: "Needed by",
						children: neededBy.length === 0 ? "Nothing" : import_jsx_runtime.jsx(Lines, { children: neededBy.map((one) => import_jsx_runtime.jsx("span", { children: to(one.ref) }, one.ref)) })
					})
				]
			}),
			import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap gap-x-4 gap-y-1",
				children: [
					import_jsx_runtime.jsx(Link, {
						className: link,
						to: linkTo("/slice", {
							project: project.id,
							slice: ref
						}),
						children: "Phases and tasks"
					}),
					import_jsx_runtime.jsx(Link, {
						className: link,
						to: linkTo("/plan", {
							project: project.id,
							plan,
							slice: ref
						}),
						children: "Read it in the plan"
					}),
					section === null ? null : import_jsx_runtime.jsx("a", {
						className: link,
						href: section,
						rel: "noopener noreferrer",
						target: "_blank",
						children: "On GitHub"
					})
				]
			})
		]
	});
}
function Fact({ name, children }) {
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap gap-x-3 gap-y-0.5 py-1.5",
		children: [import_jsx_runtime.jsx("dt", {
			className: "w-22 flex-none text-sub",
			children: name
		}), import_jsx_runtime.jsx("dd", {
			className: "min-w-32 flex-1",
			children
		})]
	});
}
function Lines({ children }) {
	return import_jsx_runtime.jsx("span", {
		className: "flex flex-col gap-1",
		children
	});
}
function PullRequest({ number, url }) {
	const name = `PR #${String(number)}`;
	return import_jsx_runtime.jsx("span", { children: url === null ? name : import_jsx_runtime.jsx("a", {
		className: link,
		href: url,
		rel: "noopener noreferrer",
		target: "_blank",
		children: name
	}) });
}
function gitHubLink(address) {
	if (address === null || !URL.canParse(address)) return null;
	const { origin, username, password, href } = new URL(address);
	return origin === "https://github.com" && username === "" && password === "" ? href : null;
}
function Hidden({ slice, view: { project, plan, showsMerged } }) {
	const linkHere = useLinkHere();
	const { show } = useParameters();
	const [, search] = useSearch(project.id);
	const isElsewhere = plan !== null && slice.plan !== plan;
	const isMerged = slice.state === "merged" && !showsMerged;
	const why = isElsewhere ? "This slice is in another plan" : isMerged ? "Merged slices are hidden" : "The filters hide this slice";
	const shown = {
		slice: slice.ref,
		plan: isElsewhere ? slice.plan : plan,
		worktree: null,
		status: null,
		show: isMerged ? "merged" : show
	};
	return import_jsx_runtime.jsxs("p", {
		className: "rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-sub",
		children: [
			why,
			". ",
			import_jsx_runtime.jsx(Link, {
				preventScrollReset: true,
				replace: true,
				className: link,
				to: linkHere(shown),
				onClick: () => {
					search("");
				},
				children: "Show it"
			})
		]
	});
}
// client/plans/worktrees.tsx
function Worktrees({ project }) {
	const summary = worktreeSummary(project);
	if (summary === null) return null;
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-xl border border-edge bg-surface",
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3.5 py-2.5 phone:min-h-11",
			children: [import_jsx_runtime.jsxs("span", {
				className: "font-semibold",
				children: [
					"Linked worktrees (",
					summary.count,
					")"
				]
			}), summary.changed === 0 ? null : import_jsx_runtime.jsx("span", {
				className: "ml-2 text-amber",
				children: plural(summary.changed, "has changes", "have changes")
			})]
		}), import_jsx_runtime.jsxs("div", {
			className: "border-t border-hair px-3.5 py-2.5",
			children: [import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Other folders on your PC with this project's files. They do not count as running tasks."
			}), import_jsx_runtime.jsx("ul", {
				className: "mt-1.5 divide-y divide-hair",
				children: project.worktrees.map((worktree) => import_jsx_runtime.jsx(Row$3, { worktree }, worktree.id))
			})]
		})]
	});
}
function Row$3({ worktree }) {
	const { label, branch, head, detached, locked, prunable } = worktree;
	const [state, tone] = stateOf(worktree);
	return import_jsx_runtime.jsxs("li", {
		className: "flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5",
		children: [
			import_jsx_runtime.jsx("b", {
				className: "font-semibold",
				children: label
			}),
			import_jsx_runtime.jsxs("span", {
				className: "font-mono text-xs text-sub",
				children: [detached || branch === null ? "Detached" : branch, head === null ? null : import_jsx_runtime.jsxs("span", {
					className: "text-dim",
					children: [" ", head.slice(0, 8)]
				})]
			}),
			import_jsx_runtime.jsxs("span", {
				className: "ml-auto flex flex-wrap gap-x-3 text-xs",
				children: [
					distance(worktree),
					import_jsx_runtime.jsx("span", {
						className: tone,
						children: state
					}),
					locked ? import_jsx_runtime.jsx("span", {
						className: "text-sub",
						children: "Locked"
					}) : null,
					prunable ? import_jsx_runtime.jsx("span", {
						className: "text-amber",
						children: "Folder is gone"
					}) : null
				]
			})
		]
	});
}
function stateOf({ dirty }) {
	if (dirty === null) return ["Changes not known", "text-dim"];
	return dirty ? ["Has changes", "text-amber"] : ["No changes", "text-sub"];
}
function distance({ ahead, behind }) {
	const parts = [...ahead === null || ahead === 0 ? [] : [`${String(ahead)} ahead`], ...behind === null || behind === 0 ? [] : [`${String(behind)} behind`]];
	return parts.length === 0 ? null : parts.join(", ");
}
// client/plans/workspace.tsx
function Workspace({ title, ...parts }) {
	const { project: id } = useParameters();
	const section = useProject(id);
	return import_jsx_runtime.jsx(Screen, {
		place: section?.data.name ?? null,
		title,
		children: section === null ? id === null ? import_jsx_runtime.jsx(ChooseProject, {}) : import_jsx_runtime.jsx(Loading, { children: "Loading this project" }) : section.data.state === "unavailable" ? import_jsx_runtime.jsx(Unavailable, { project: section.data }) : import_jsx_runtime.jsx(Project$1, {
			...parts,
			project: section.data,
			staleSince: section.stale?.since ?? null
		})
	});
}
function ChooseProject() {
	const projects = useOverview()?.data.projects ?? [];
	const linkHere = useLinkHere();
	if (projects.length === 0) return import_jsx_runtime.jsx(NoProjects, {});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx("div", {
			className: "flex flex-wrap justify-center gap-2",
			children: projects.map(({ id, name }) => import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkHere({ project: id }),
				children: name
			}, id))
		}),
		icon: "list",
		title: "Choose a project",
		children: "Slices belong to the plans of one project."
	});
}
function NoProjects() {
	return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No projects yet",
		children: [
			"Run ",
			import_jsx_runtime.jsx("code", {
				className: "font-mono text-ink",
				children: "upshot dashboard register"
			}),
			" with a project's folder on your PC, and it shows here."
		]
	});
}
var REASONS$1 = {
	"invalid-data": "Its data could not be understood.",
	"no-answer": "It did not answer in time."
};
function unavailableReason({ reason }) {
	return `${REASONS$1[reason]} The dashboard tries again by itself.`;
}
function Unavailable({ project }) {
	return import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		level: 2,
		title: `${project.name} could not be read`,
		children: unavailableReason(project)
	});
}
function Project$1({ project, staleSince, shownIn, filters, children }) {
	const { plan, show, status, slice: chosen } = useParameters();
	const isPhone = useIsPhone();
	const now = useNow();
	const [query] = useSearch(project.id);
	const sheet = useSliceSheet();
	const view = {
		project,
		plan,
		showsMerged: show === "merged",
		status: readFilter(status),
		query
	};
	const missing = import_jsx_runtime.jsx(MissingPlan, { ...view });
	const hasSlices = project.slices.length > 0 && (plan === null || project.plans.some(({ name }) => name === plan));
	const shown = hasSlices ? shownIn(view) : [];
	const explained = chosen === null ? isPhone ? null : defaultSlice(shown) : project.slices.find(({ ref }) => ref === chosen) ?? null;
	const card = explained === null ? import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: chosen === null ? "Choose a slice to read about it here." : `${chosen} is not in the plans any more. It was removed, or the link is wrong.`
	}) : import_jsx_runtime.jsx(SliceCard, {
		isShown: shown.includes(explained),
		slice: explained,
		view
	});
	return import_jsx_runtime.jsxs(SliceLinks, {
		shown: explained?.ref ?? null,
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-3",
			children: [
				staleSince === null ? null : import_jsx_runtime.jsx(Notice, {
					icon: "clock",
					level: 2,
					title: "These plans are old",
					children: `The project could not be read since ${clockTime(Date.parse(staleSince), now)}. This is what it held before.`
				}),
				project.decision === null ? null : import_jsx_runtime.jsx(Decision, { decision: project.decision }),
				import_jsx_runtime.jsx(Problems, { problems: project.problems }),
				import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-[minmax(0,1fr)_clamp(15rem,28%,22rem)] items-start gap-3 phone:block",
					children: [import_jsx_runtime.jsxs("div", {
						className: "flex min-w-0 flex-col gap-3",
						children: [
							import_jsx_runtime.jsx(OtherVersion, { project }),
							isPhone ? import_jsx_runtime.jsx(PlanSelect, { project }) : null,
							hasSlices ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Filters, {
								view,
								children: filters?.(view)
							}), children(view)] }) : missing
						]
					}), isPhone ? null : import_jsx_runtime.jsx("aside", {
						"aria-label": "Slice details",
						className: "sticky top-3 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border border-edge bg-surface p-3.5",
						children: card
					})]
				}),
				import_jsx_runtime.jsx(Worktrees, { project })
			]
		}), isPhone && sheet.isOpen && chosen !== null ? import_jsx_runtime.jsx(Sheet, {
			title: chosen,
			onClose: sheet.close,
			children: card
		}) : null]
	});
}
function MissingPlan({ project, plan }) {
	const { sources, planVersions, plans } = project;
	const version = planVersions.find((one) => one.plan === plan);
	const toAll = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: linkTo("/list", { project: project.id }),
		children: "All plans"
	});
	if (version?.source.kind === "worktree" && !plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Link, {
			className: buttonClass(),
			to: linkTo("/plan", {
				project: project.id,
				plan,
				worktree: version.source.id
			}),
			children: "Read the plan"
		}),
		icon: "document",
		title: "This plan is still in its worktree",
		children: `${version.title} is only in ${version.source.branch ?? "another worktree"}. Its slices show here once it reaches the default branch.`
	});
	if (plan !== null && !plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(EmptyState, {
		action: toAll,
		icon: "document",
		title: "This plan is not in the project",
		children: "It was removed, or the link is wrong."
	});
	if (plans.length > 0) return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No slices yet",
		children: [
			"The plans of ",
			project.name,
			" have no slices."
		]
	});
	if (sources.plans === "unavailable" && !sources.noPlans) return import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		level: 2,
		title: "The plans could not be read",
		children: "The dashboard tries again by itself."
	});
	return import_jsx_runtime.jsxs(EmptyState, {
		icon: "document",
		title: "No plans yet",
		children: [project.name, " has no plans on its default branch. Its running tasks and worktrees show all the same."]
	});
}
function OtherVersion({ project }) {
	const { plan, worktree } = useParameters();
	const version = project.planVersions.find(({ plan: name, source }) => name === plan && source.kind === "worktree" && source.id === worktree);
	if (version?.source.kind !== "worktree" || !project.plans.some(({ name }) => name === plan)) return null;
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub",
		children: ["These are the slices on the default branch. ", import_jsx_runtime.jsxs(Link, {
			className: "font-semibold text-mint underline underline-offset-2",
			to: linkTo("/plan", {
				project: project.id,
				plan,
				worktree
			}),
			children: ["Read the version in ", version.source.branch ?? "the worktree"]
		})]
	});
}
function PlanSelect({ project }) {
	const { plan } = useParameters();
	const change = useChange();
	if (project.plans.length < 2) return null;
	return import_jsx_runtime.jsx(Field, {
		isLabelHidden: true,
		label: "Plan",
		children: (control) => import_jsx_runtime.jsxs("select", {
			...control,
			value: plan ?? "",
			onChange: ({ target }) => {
				change({
					plan: target.value === "" ? null : target.value,
					worktree: null,
					slice: null
				});
			},
			children: [import_jsx_runtime.jsx("option", {
				value: "",
				children: "All plans"
			}), planProgress(project).map(({ name, title, merged, total }) => import_jsx_runtime.jsx("option", {
				value: name,
				children: `${title} (${String(merged)} of ${String(total)} merged)`
			}, name))]
		})
	});
}
function Filters({ view: { project, showsMerged }, children }) {
	const [query, search] = useSearch(project.id);
	const change = useChange();
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-2",
		children: [children, import_jsx_runtime.jsxs("div", {
			className: "ml-auto flex items-center gap-2 phone:w-full phone:flex-col phone:items-stretch",
			children: [import_jsx_runtime.jsx("div", {
				className: "w-40 min-[1401px]:w-56 phone:w-full",
				children: import_jsx_runtime.jsx(Field, {
					isLabelHidden: true,
					label: "Search slices",
					children: (control) => import_jsx_runtime.jsx("input", {
						...control,
						autoCapitalize: "none",
						autoComplete: "off",
						enterKeyHint: "search",
						placeholder: "Search slices",
						spellCheck: false,
						type: "search",
						value: query,
						onChange: ({ target }) => {
							search(target.value);
						}
					})
				})
			}), import_jsx_runtime.jsx(Choice, {
				label: "Merged slices",
				options: [{
					value: "open",
					label: "Open only"
				}, {
					value: "merged",
					label: "Include merged"
				}],
				value: showsMerged ? "merged" : "open",
				onChange: (value) => {
					change({ show: value === "merged" ? "merged" : null });
				}
			})]
		})]
	});
}
function Decision({ decision: { title, detail, checklist }, name = null, to = null }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-amber/40 bg-amber/8 px-3.5 py-3",
		children: [
			import_jsx_runtime.jsx("p", {
				className: "label text-amber",
				children: name === null ? "Waiting for you" : `${name} waits for you`
			}),
			import_jsx_runtime.jsx("h2", {
				className: "mt-1 text-sm font-semibold phone:text-base",
				children: title
			}),
			detail === null ? null : import_jsx_runtime.jsx("p", {
				className: "mt-0.5 whitespace-pre-line text-sub",
				children: detail
			}),
			checklist.length === 0 ? null : import_jsx_runtime.jsx("ol", {
				className: "mt-1.5 list-decimal pl-5",
				children: checklist.map((step) => import_jsx_runtime.jsx("li", { children: step }, step))
			}),
			import_jsx_runtime.jsxs("p", {
				className: "mt-1.5 text-sub",
				children: ["Answer in the project's chat.", to === null ? null : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" ", import_jsx_runtime.jsxs(Link, {
					className: "inline-flex items-center font-semibold text-mint underline underline-offset-2 phone:min-h-11",
					to,
					children: ["Open ", name]
				})] })]
			})
		]
	});
}
function Problems({ problems }) {
	if (problems.length === 0) return null;
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-xl border border-amber/40 bg-amber/8 px-3.5",
		children: [import_jsx_runtime.jsx("summary", {
			className: "py-2.5 font-semibold text-amber phone:min-h-11",
			children: plural(problems.length, "plan issue")
		}), import_jsx_runtime.jsx("ul", {
			className: "list-disc pb-3 pl-5",
			children: problems.map((problem) => import_jsx_runtime.jsx("li", { children: problem }, problem))
		})]
	});
}
// client/plans/overview.tsx
var box = "rounded-xl border border-edge bg-surface";
function Overview() {
	const overview = useOverview()?.data;
	const projects = useProjects();
	const inbox = useInbox()?.data ?? null;
	const [filter, setFilter] = import_react.useState("all");
	if (overview === void 0 || overview.projects.length === 0) return import_jsx_runtime.jsx(Screen, {
		title: "All projects",
		children: import_jsx_runtime.jsx(NoProjects, {})
	});
	const needsOf = (id) => inbox === null ? 0 : needsYou(inbox, projects, id).count;
	const decisions = projects.flatMap((project) => project.state === "available" && project.decision !== null ? [{
		id: project.id,
		name: project.name,
		decision: project.decision
	}] : []);
	const rows = {
		all: overview.projects,
		active: overview.projects.filter(({ activeCount }) => activeCount.verified > 0),
		waiting: overview.projects.filter(({ id }) => needsOf(id) > 0 || decisions.some((one) => one.id === id))
	};
	const least = overview.activeCount.coverage === "incomplete" ? "+" : "";
	return import_jsx_runtime.jsx(Screen, {
		title: "All projects",
		children: import_jsx_runtime.jsxs("div", {
			className: "flex flex-col gap-3",
			children: [
				decisions.map(({ id, name, decision }) => import_jsx_runtime.jsx(Decision, {
					decision,
					name,
					to: linkTo("/list", { project: id })
				}, id)),
				import_jsx_runtime.jsxs("section", {
					"aria-labelledby": "projects",
					className: box,
					children: [import_jsx_runtime.jsxs("header", {
						className: "flex flex-wrap items-center gap-3 border-b border-hair px-3.5 py-2.5",
						children: [
							import_jsx_runtime.jsx("h2", {
								className: "text-sm font-semibold",
								id: "projects",
								children: plural(overview.projects.length, "project")
							}),
							import_jsx_runtime.jsx("p", {
								className: "flex-1 text-sub",
								children: runningWords(overview.activeCount)
							}),
							import_jsx_runtime.jsx(Choice, {
								label: "Which projects",
								options: [
									{
										value: "all",
										label: `All ${String(rows.all.length)}`
									},
									{
										value: "active",
										label: `Active ${String(rows.active.length)}${least}`
									},
									{
										value: "waiting",
										label: `Waiting ${String(rows.waiting.length)}`
									}
								],
								value: filter,
								onChange: setFilter
							})
						]
					}), rows[filter].length === 0 ? import_jsx_runtime.jsx("p", {
						className: "px-3.5 py-6 text-center text-sub",
						children: filter === "active" ? "No project has a task that surely runs." : "Nothing waits for you."
					}) : import_jsx_runtime.jsx("ul", {
						className: "divide-y divide-hair",
						children: rows[filter].map((row) => import_jsx_runtime.jsx(Row$2, {
							needs: needsOf(row.id),
							row
						}, row.id))
					})]
				}),
				import_jsx_runtime.jsx(Models, {
					projects,
					running: overview.activeCount
				})
			]
		})
	});
}
function runningWords({ coverage, verified }) {
	if (coverage === "complete") return verified === 0 ? "Nothing running" : `${String(verified)} running`;
	return verified === 0 ? "Running tasks not known" : `At least ${String(verified)} running`;
}
function Row$2({ row: { id, name, progress, activeCount }, needs }) {
	const section = useProject(id);
	const now = useNow();
	const project = section?.data.state === "available" ? section.data : null;
	const worktrees = project === null ? null : worktreeSummary(project);
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[minmax(12rem,1.2fr)_minmax(12rem,1fr)_minmax(12rem,1.2fr)_minmax(9rem,0.7fr)] items-center gap-x-5 gap-y-1 px-3.5 py-2.5 max-[900px]:grid-cols-2",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "min-w-0",
				children: [import_jsx_runtime.jsx(Link, {
					className: "text-sm font-semibold underline-offset-2 hover:underline",
					to: linkTo("/list", { project: id }),
					children: name
				}), worktrees === null ? null : import_jsx_runtime.jsx("p", {
					className: "text-xs text-dim",
					children: `${worktrees.count} linked worktree${worktrees.count === "1" ? "" : "s"}${worktrees.changed === 0 ? "" : ` · ${String(worktrees.changed)} with changes`}`
				})]
			}),
			import_jsx_runtime.jsx("div", { children: progress === null ? import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: project === null ? "Progress not known" : "No plans"
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsxs("p", {
				className: "flex flex-wrap items-center gap-x-2.5",
				children: [import_jsx_runtime.jsx(ProgressBar, {
					done: progress.completed,
					total: progress.total
				}), `${String(progress.completed)} of ${String(progress.total)} merged`]
			}), progress.inProgress === 0 ? null : import_jsx_runtime.jsxs("p", {
				className: "text-xs text-mint",
				children: [plural(progress.inProgress, "slice"), " in progress"]
			})] }) }),
			import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("p", {
				className: activeCount.verified === 0 ? "text-sub" : "font-medium",
				children: runningWords(activeCount)
			}), project === null ? null : import_jsx_runtime.jsx(RunningModels, { project })] }),
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-start gap-0.5 text-xs",
				children: [
					needs === 0 ? null : import_jsx_runtime.jsx(Link, {
						className: "font-semibold text-amber underline-offset-2 hover:underline",
						to: linkTo("/needs-you", { project: id }),
						children: plural(needs, "thing needs you", "things need you")
					}),
					import_jsx_runtime.jsx(Coverage, { project: section?.data ?? null }),
					section === null || section.stale === null ? null : import_jsx_runtime.jsx("span", {
						className: "text-amber",
						children: `Not read since ${clockTime(Date.parse(section.stale.since), now)}`
					})
				]
			})
		]
	});
}
function RunningModels({ project }) {
	const models = [...new Map(runningTasks([project]).map((task) => [task.model, task])).values()];
	if (models.length === 0) return null;
	return import_jsx_runtime.jsx("ul", {
		className: "mt-0.5 flex flex-wrap gap-x-3 text-xs text-sub",
		children: models.map((task) => import_jsx_runtime.jsxs("li", {
			className: "inline-flex items-center gap-1.25",
			title: task.model ?? void 0,
			children: [import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }), nameOf$1(task.model)]
		}, task.model))
	});
}
function Coverage({ project }) {
	if (project === null) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "Not read yet"
	});
	const gaps = project.state === "unavailable" ? [unavailableReason(project)] : coverageOf(project).gaps.map((gap) => `${gap}.`);
	if (gaps.length === 0) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "Everything read"
	});
	return import_jsx_runtime.jsx(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [project.state === "unavailable" ? "Could not be read" : "Not everything is known", import_jsx_runtime.jsxs("span", {
			className: "sr-only",
			children: [" about ", project.name]
		})] }),
		buttonClass: "min-h-6 text-left font-semibold text-amber underline decoration-dotted underline-offset-2",
		label: `What is not known about ${project.name}`,
		children: gaps.map((gap) => import_jsx_runtime.jsx("p", { children: gap }, gap))
	});
}
var COLORS$2 = {
	claude: "bg-amber",
	codex: "bg-sky",
	antigravity: "bg-violet",
	other: "bg-sub"
};
function Models({ projects, running }) {
	const models = allocation(runningTasks(projects), useQuota()?.data.pools ?? []);
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": "models",
		className: `${box} px-3.5 py-2.5`,
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-baseline gap-3",
			children: [import_jsx_runtime.jsx("h2", {
				className: "text-sm font-semibold",
				id: "models",
				children: "Models at work"
			}), import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: runningWords(running)
			})]
		}), models.length === 0 ? import_jsx_runtime.jsx("p", {
			className: "mt-2 text-sub",
			children: "No running task has reported its model."
		}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("div", {
			"aria-hidden": "true",
			className: "mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full",
			children: models.map(({ model, provider, count }) => import_jsx_runtime.jsx("i", {
				className: COLORS$2[provider],
				style: { flexGrow: count }
			}, model))
		}), import_jsx_runtime.jsx("ul", {
			className: "mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-x-6 gap-y-1.5",
			children: models.map(({ model, name, provider, count, left, isStale }) => import_jsx_runtime.jsxs("li", {
				className: "flex items-center gap-2",
				title: model ?? void 0,
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider }),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							import_jsx_runtime.jsx("b", {
								className: "font-semibold",
								children: name
							}),
							" ",
							import_jsx_runtime.jsx("span", {
								className: "text-sub",
								children: plural(count, "task")
							})
						]
					}),
					import_jsx_runtime.jsx(Meter, {
						isStale,
						label: `Capacity for ${name}`,
						left
					}),
					import_jsx_runtime.jsx("span", {
						className: "w-24 text-right text-xs text-sub",
						children: left === null ? "No reading" : `${String(Math.round(left))}% left${isStale ? ", old" : ""}`
					})
				]
			}, model))
		})] })]
	});
}
// client/plans/recent.tsx
var COLORS$1 = {
	Planning: "bg-sky",
	Implementation: "bg-mint",
	Review: "bg-violet",
	Session: "bg-sub"
};
function RecentStrip({ project }) {
	const lanes = recentWork(project, useDataTime());
	const hours = `the last ${String(2)} hours`;
	return import_jsx_runtime.jsxs("div", {
		className: "rounded-xl border border-edge bg-surface px-3.5 py-2.5",
		children: [lanes.length === 0 ? null : import_jsx_runtime.jsx("div", {
			"aria-hidden": "true",
			className: "mb-1.5 flex flex-col gap-0.75 border-r border-sub",
			children: lanes.map((lane, index) => import_jsx_runtime.jsx("div", {
				className: "relative h-1 rounded-full bg-hair",
				children: lane.map(({ role, from, to }) => import_jsx_runtime.jsx("i", {
					className: `absolute h-full min-w-0.5 rounded-full ${COLORS$1[role]}`,
					style: {
						left: `${String(from)}%`,
						width: `${String(to - from)}%`
					}
				}, `${role} ${String(from)}`))
			}, index))
		}), import_jsx_runtime.jsx("p", {
			className: "text-compact text-sub",
			children: lanes.length === 0 ? `Nothing ran in ${hours}` : `${plural(lanes.length, "piece")} of work in ${hours}`
		})]
	});
}
// client/plans/phone-plans.tsx
function PhonePlans() {
	const projects = useProjects();
	const { project: chosen } = useParameters();
	const countOf = (id) => projects.reduce((sum, project) => project.state === "available" && (id === null || id === project.id) ? sum + plansOf(project).length : sum, 0);
	return import_jsx_runtime.jsxs(Screen, {
		title: "Plans",
		children: [import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/plans"
		}), import_jsx_runtime.jsx("div", {
			className: "mt-3 flex flex-col gap-6",
			children: projects.length === 0 ? import_jsx_runtime.jsx(NoProjects, {}) : projects.filter(({ id }) => chosen === null || id === chosen).map((project) => import_jsx_runtime.jsx(Project, { project }, project.id))
		})]
	});
}
function plansOf({ planVersions }) {
	return [...Map.groupBy(planVersions, ({ plan }) => plan).values()].flatMap(([first, ...others]) => first === void 0 ? [] : [[first, ...others]]);
}
function Project({ project }) {
	const { id, name } = project;
	if (project.state === "unavailable") return import_jsx_runtime.jsxs("section", { children: [import_jsx_runtime.jsx("h2", {
		className: "mb-2 text-lg font-bold",
		children: name
	}), import_jsx_runtime.jsx(Notice, {
		icon: "warning",
		title: "Could not be read",
		children: unavailableReason(project)
	})] });
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-2.5",
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex items-center gap-3",
				children: [import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 text-lg font-bold",
					children: name
				}), project.slices.length === 0 ? null : import_jsx_runtime.jsxs(Link, {
					className: "inline-flex min-h-11 items-center gap-1 font-semibold text-mint",
					to: linkTo("/list", { project: id }),
					children: [
						"Slices",
						import_jsx_runtime.jsxs("span", {
							className: "sr-only",
							children: [" of ", name]
						}),
						import_jsx_runtime.jsx(Icon, { name: "forward" })
					]
				})]
			}),
			project.decision === null ? null : import_jsx_runtime.jsx(Decision, { decision: project.decision }),
			import_jsx_runtime.jsx(RecentStrip, { project }),
			coverageOf(project).gaps.map((gap) => import_jsx_runtime.jsxs("p", {
				className: "text-compact text-amber",
				children: [gap, "."]
			}, gap)),
			import_jsx_runtime.jsx(Plans, { project })
		]
	});
}
function Plans({ project }) {
	const inbox = useInbox()?.data;
	const needs = inbox === void 0 ? null : needsYou(inbox, [project], project.id);
	const commentsOn = (plan) => inbox?.replies.filter(({ target }) => target.kind === "paragraph" && target.projectId === project.id && target.plan === plan).length ?? 0;
	const all = plansOf(project);
	const over = all.filter(([{ state }]) => state === "complete" || state === "superseded");
	const card = (versions) => import_jsx_runtime.jsx(PlanCard, {
		comments: commentsOn(versions[0].plan),
		needs,
		project,
		versions
	}, versions[0].plan);
	if (all.length === 0) return import_jsx_runtime.jsx("p", {
		className: "text-sub",
		children: "No plans yet."
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [all.filter((versions) => !over.includes(versions)).map(card), over.length === 0 ? null : import_jsx_runtime.jsxs("details", { children: [import_jsx_runtime.jsx("summary", {
		className: "min-h-11 py-2.5 font-semibold text-sub",
		children: plural(over.length, "finished plan")
	}), import_jsx_runtime.jsx("div", {
		className: "flex flex-col gap-2.5",
		children: over.map(card)
	})] })] });
}
function PlanCard({ project, versions: [version, ...others], needs, comments }) {
	const { plan, title, state, source } = version;
	const slices = source.kind === "default" ? project.slices.filter((slice) => slice.plan === plan) : [];
	const refs = new Set(slices.map(({ ref }) => ref));
	const count = (status) => slices.filter((slice) => sliceStatus(slice) === status).length;
	const active = count("in progress");
	const progress = state === "proposed" ? "Proposed · not started" : `${String(count("merged"))} of ${String(slices.length)} merged${active === 0 ? "" : ` · ${String(active)} active`}`;
	const questions = needs?.questions.filter((question) => question.plan === plan).length ?? 0;
	const isNew = needs?.plans.some((one) => one.plan === plan) ?? false;
	const isQuiet = project.tasks.some((task) => task.active && task.quietSince !== null && refs.has(task.sliceRef));
	return import_jsx_runtime.jsxs(Link, {
		className: "flex flex-col gap-2 rounded-[1.25rem] border border-edge bg-surface px-4 py-3.5",
		to: linkTo("/plan", {
			project: project.id,
			plan,
			worktree: source.kind === "worktree" ? source.id : null
		}),
		children: [
			import_jsx_runtime.jsx("h3", {
				className: "font-semibold",
				children: title
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "flex items-center gap-2.5 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx(Pips$1, { slices }),
					import_jsx_runtime.jsx("span", {
						className: "flex-1",
						children: progress
					}),
					import_jsx_runtime.jsx(Icon, {
						className: "size-4 text-dim",
						name: "forward"
					})
				]
			}),
			" ",
			import_jsx_runtime.jsxs("span", {
				className: "flex flex-wrap gap-1.5 empty:hidden",
				children: [
					isNew ? import_jsx_runtime.jsx(Tag, {
						tone: "border-sky/45 text-sky",
						children: "New plan"
					}) : null,
					questions === 0 ? null : import_jsx_runtime.jsx(Tag, {
						tone: "border-amber/45 text-amber",
						children: plural(questions, "question")
					}),
					isQuiet ? import_jsx_runtime.jsx(Tag, {
						tone: "border-amber/45 text-amber",
						children: "Quiet task"
					}) : null,
					comments === 0 ? null : import_jsx_runtime.jsx(Tag, { children: plural(comments, "comment") }),
					source.kind === "worktree" ? import_jsx_runtime.jsx(Tag, { children: `Only in ${branchOf(version)}` }) : others.length === 0 ? null : import_jsx_runtime.jsx(Tag, { children: `Also in ${others.map(branchOf).join(", ")}` })
				]
			})
		]
	});
}
function branchOf({ source }) {
	return source.kind === "default" ? "the default branch" : source.branch ?? "a worktree";
}
// client/plans/board.tsx
function BoardScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: shownOnBoard,
		title: "Board",
		children: (view) => import_jsx_runtime.jsx(Board, { ...view })
	});
}
function shownOnBoard(view) {
	const { lanes, merged } = boardLanes(view.project, view);
	return [...lanes.flatMap(({ slices }) => slices), ...view.showsMerged ? merged : []];
}
function Board(view) {
	const { project, showsMerged, query } = view;
	const { lanes, merged, mergedCount } = boardLanes(project, view);
	const change = useChange();
	const card = (slice) => import_jsx_runtime.jsx(Card, {
		slice,
		view
	}, slice.ref);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("div", {
		"aria-label": "Board",
		className: "overflow-x-auto",
		role: "region",
		tabIndex: 0,
		children: import_jsx_runtime.jsx("div", {
			className: "grid auto-cols-[minmax(12rem,1fr)] grid-flow-col items-start gap-3 phone:auto-cols-[16rem]",
			children: lanes.map(({ title, slices }) => import_jsx_runtime.jsx(Lane, {
				count: String(slices.length),
				title,
				children: slices.length === 0 ? import_jsx_runtime.jsx("p", {
					className: "px-1 py-2 text-dim",
					children: "None"
				}) : slices.map(card)
			}, title))
		})
	}), mergedCount === 0 ? null : import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge bg-surface p-2.5",
		children: [import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2 px-1",
			children: [import_jsx_runtime.jsxs("h2", {
				className: "flex-1 font-semibold",
				children: ["Merged ", import_jsx_runtime.jsx("span", {
					className: "font-mono text-xs text-dim",
					children: query.trim() === "" ? mergedCount : `${String(merged.length)} of ${String(mergedCount)}`
				})]
			}), import_jsx_runtime.jsx("button", {
				"aria-expanded": showsMerged,
				className: buttonClass("quiet"),
				type: "button",
				onClick: () => {
					change({ show: showsMerged ? null : "merged" });
				},
				children: showsMerged ? "Hide merged" : "Show merged"
			})]
		}), showsMerged ? import_jsx_runtime.jsx("div", {
			className: "mt-2 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2",
			children: merged.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "px-1 text-dim",
				children: "No merged slice matches."
			}) : merged.map(card)
		}) : null]
	})] });
}
function Lane({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", {
		className: "rounded-xl border border-edge bg-surface p-2.5",
		children: [import_jsx_runtime.jsxs("h2", {
			className: "flex items-center justify-between gap-2 px-1 pb-2 font-semibold",
			children: [
				title,
				" ",
				import_jsx_runtime.jsx("span", {
					className: "font-mono text-xs text-dim",
					children: count
				})
			]
		}), import_jsx_runtime.jsx("div", {
			className: "flex flex-col gap-2",
			children
		})]
	});
}
function Card({ slice, view: { project } }) {
	return import_jsx_runtime.jsxs(SliceLink, {
		className: "flex flex-col gap-1 rounded-lg border border-edge bg-panel px-2.5 py-2 -outline-offset-2 hover:border-edge-strong aria-[current=true]:border-mint phone:text-[0.9375rem]",
		slice: slice.ref,
		children: [
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-xs text-dim",
				children: slice.ref
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "font-medium",
				children: slice.title
			}),
			" ",
			import_jsx_runtime.jsx(StatusTag, {
				slice,
				tasks: project.tasks
			})
		]
	});
}
// client/plans/graph-screen.tsx
function GraphScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		shownIn: shownInGraph,
		title: "Graph",
		children: (view) => import_jsx_runtime.jsx(Graph, { ...view })
	});
}
function shownInGraph(view) {
	const { columns, independent } = dependencyGraph(view.project, view);
	const refs = new Set([...columns.flat(), ...independent]);
	return slicesOf(view.project, view.plan).filter(({ ref }) => refs.has(ref));
}
function Graph(view) {
	const { project, plan, showsMerged, query } = view;
	const { slice: chosen } = useParameters();
	const change = useChange();
	const graph = dependencyGraph(project, view);
	const { columns, independent, edges, cycles, hiddenPlans } = graph;
	const slices = new Map(project.slices.map((slice) => [slice.ref, slice]));
	const refs = [...columns.flat(), ...independent];
	if (refs.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				change({ show: "merged" });
			},
			children: "Include merged"
		}),
		icon: "check",
		title: "No plan is under way",
		children: "Every plan of this project is finished."
	});
	const isSearching = query.trim() !== "";
	const found = new Set(project.slices.filter(searchOf(project, query)).map(({ ref }) => ref));
	const matches = refs.filter((ref) => found.has(ref)).length;
	const chain = chosen !== null && columns.some((column) => column.includes(chosen)) ? dependencyChain(edges, chosen) : null;
	const relationOf = (ref) => {
		if (ref === chosen) return "chosen";
		if (chain !== null) return chain.before.has(ref) ? "before" : chain.after.has(ref) ? "after" : "apart";
		if (!isSearching) return null;
		return found.has(ref) ? "match" : "apart";
	};
	const nodeOf = (ref) => slices.get(ref);
	const scope = plan === null ? showsMerged ? "All plans" : "All open plans" : project.plans.find(({ name }) => name === plan)?.title ?? plan;
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-3 rounded-xl border border-edge bg-surface p-3.5",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-x-4 gap-y-1",
				children: [import_jsx_runtime.jsxs("p", {
					className: "flex-1 text-sub",
					role: "status",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "text-ink",
							children: scope
						}),
						hiddenPlans === 0 ? null : ` · ${plural(hiddenPlans, "finished plan")} hidden`,
						isSearching ? ` · ${matches === 0 ? "No slice matches" : plural(matches, "match", "matches")}` : null
					]
				}), import_jsx_runtime.jsx(Legend, {})]
			}),
			cycles.length === 0 ? null : import_jsx_runtime.jsx(Notice, {
				icon: "warning",
				level: 2,
				title: "Some slices wait on each other",
				children: `None of them can start until one link is removed: ${cycles.map((cycle) => cycle.join(", ")).join("; ")}.`
			}),
			columns.length === 0 ? null : import_jsx_runtime.jsx(Columns, {
				graph,
				nodeOf,
				relationOf,
				view
			}),
			independent.length === 0 ? null : import_jsx_runtime.jsxs("div", { children: [import_jsx_runtime.jsx("h2", {
				className: "label mb-2",
				children: columns.length === 0 ? "No slice here waits on another" : "Slices without a link"
			}), import_jsx_runtime.jsx("div", {
				className: "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3",
				children: independent.map((ref) => {
					const slice = nodeOf(ref);
					return slice === void 0 ? null : import_jsx_runtime.jsx(Node$1, {
						external: graph.external.get(ref),
						relation: relationOf(ref),
						slice,
						view
					}, ref);
				})
			})] }),
			import_jsx_runtime.jsx(InWords, {
				graph,
				nodeOf
			})
		]
	});
}
function Legend() {
	return import_jsx_runtime.jsx("p", {
		className: "flex items-center gap-4 text-xs text-sub",
		children: [[
			"Merged",
			"stroke-merged",
			void 0
		], [
			"Still waiting",
			"stroke-amber",
			"4 3"
		]].map(([name, color, dashes]) => import_jsx_runtime.jsxs("span", {
			className: "inline-flex items-center gap-1.5",
			children: [import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: `h-2 w-6 stroke-[1.5] ${color}`,
				viewBox: "0 0 24 8",
				children: import_jsx_runtime.jsx("path", {
					d: "M0 4h24",
					strokeDasharray: dashes
				})
			}), name]
		}, name))
	});
}
var WIDTH = 13;
var HEIGHT$1 = 7;
var GAP_X = 3.25;
var GAP_Y = .75;
function Columns({ graph, view, nodeOf, relationOf }) {
	const { columns, edges, external } = graph;
	const { slice: chosen } = useParameters();
	const refs = columns.flat();
	const [last, setLast] = import_react.useState(null);
	const entry = [last, chosen].find((ref) => ref !== null && refs.includes(ref)) ?? refs[0];
	const area = import_react.useRef(null);
	import_react.useEffect(() => {
		if (chosen !== null && area.current !== null) nodeIn(area.current, chosen)?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}, [chosen]);
	const move = (event) => {
		const ref = event.target instanceof HTMLElement ? event.target.dataset["slice"] : void 0;
		if (ref === void 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const next = nextInGraph(graph, ref, event.key);
		if (next !== null || event.key.startsWith("Arrow")) event.preventDefault();
		const node = next === null ? void 0 : nodeIn(event.currentTarget, next);
		node?.focus({ preventScroll: true });
		node?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	};
	return import_jsx_runtime.jsxs("div", {
		ref: area,
		className: "max-h-[70dvh] overflow-auto overscroll-x-contain p-1",
		onKeyDown: move,
		children: [import_jsx_runtime.jsx("p", {
			className: "sr-only",
			id: "graph-keys",
			children: "Left goes to what a slice waits for, and Right to what waits for it. Up and Down stay in the column. Enter shows the slice."
		}), import_jsx_runtime.jsxs("div", {
			"aria-describedby": "graph-keys",
			"aria-label": "Dependency graph",
			className: "relative grid w-max",
			role: "group",
			style: {
				gridTemplateColumns: `repeat(${String(columns.length)}, ${String(WIDTH)}rem)`,
				gridAutoRows: `${String(HEIGHT$1)}rem`,
				gap: `${String(GAP_Y)}rem ${String(GAP_X)}rem`,
				paddingRight: `${String(GAP_X)}rem`
			},
			children: [import_jsx_runtime.jsx(Links, {
				columns,
				edges,
				relationOf
			}), columns.flatMap((column, x) => column.map((ref, y) => {
				const slice = nodeOf(ref);
				return slice === void 0 ? null : import_jsx_runtime.jsx("div", {
					className: "flex",
					style: { gridArea: `${String(y + 1)} / ${String(x + 1)}` },
					children: import_jsx_runtime.jsx(Node$1, {
						external: external.get(ref),
						relation: relationOf(ref),
						slice,
						tabIndex: ref === entry ? 0 : -1,
						view,
						onFocus: () => {
							setLast(ref);
						}
					})
				}, ref);
			}))]
		})]
	});
}
function nodeIn(area, ref) {
	return [...area.querySelectorAll("[data-slice]")].find((node) => node.dataset["slice"] === ref);
}
function Links({ columns, edges, relationOf }) {
	const places = new Map(columns.flatMap((column, x) => column.map((ref, y) => [ref, {
		x: x * 16.25,
		y: y * 7.75 + HEIGHT$1 / 2
	}])));
	const width = columns.length * 16.25;
	const height = Math.max(...columns.map(({ length }) => length)) * 7.75 - GAP_Y;
	return import_jsx_runtime.jsx("svg", {
		"aria-hidden": "true",
		className: "pointer-events-none absolute top-0 left-0",
		style: {
			width: `${String(width)}rem`,
			height: `${String(height)}rem`
		},
		viewBox: `0 0 ${String(width)} ${String(height)}`,
		children: edges.map(({ from, to, merged }) => {
			const [start, end] = [places.get(from), places.get(to)];
			if (start === void 0 || end === void 0) return null;
			const isApart = relationOf(from) === "apart" || relationOf(to) === "apart";
			return import_jsx_runtime.jsxs("g", {
				className: isApart ? "stroke-edge-strong text-edge-strong" : merged ? "stroke-merged text-merged" : "stroke-amber text-amber",
				"data-edge": `${from} ${to}`,
				children: [import_jsx_runtime.jsx("path", {
					d: curve(start, end),
					fill: "none",
					strokeDasharray: merged ? void 0 : "0.35 0.25",
					strokeWidth: isApart ? .07 : .12
				}), import_jsx_runtime.jsx("path", {
					d: tip(start, end),
					fill: "currentColor",
					stroke: "none"
				})]
			}, `${from} ${to}`);
		})
	});
}
function curve(start, end) {
	const x = start.x + WIDTH;
	const y = endY(start, end);
	const isAhead = end.x > start.x;
	const last = isAhead ? end.x - .5 : end.x + WIDTH + .5;
	const bends = isAhead ? [(x + end.x) / 2, (x + end.x) / 2] : [x + GAP_X * .7, end.x + WIDTH + GAP_X * .7];
	return `M${[x, start.y].join(" ")}C${[
		bends[0],
		start.y,
		bends[1],
		y,
		last,
		y
	].join(" ")}`;
}
function tip(start, end) {
	const y = endY(start, end);
	return end.x > start.x ? `M${[end.x - .05, y].join(" ")}l-0.55 -0.3v0.6z` : `M${[end.x + WIDTH + .05, y].join(" ")}l0.55 -0.3v0.6z`;
}
function endY(start, end) {
	return start.x === end.x && start.y === end.y ? end.y + 1.25 : end.y;
}
var RELATIONS = {
	chosen: {
		look: "border-mint bg-mint/8",
		words: "Chosen"
	},
	before: {
		look: "border-merged/60 bg-panel",
		words: "Comes before the chosen slice"
	},
	after: {
		look: "border-amber/60 bg-panel",
		words: "Waits for the chosen slice"
	},
	match: {
		look: "border-sky bg-panel",
		words: "Matches the search"
	},
	apart: {
		look: "border-hair bg-surface text-dim",
		words: null
	}
};
function Node$1({ slice, view, relation, external = [], tabIndex = 0, onFocus }) {
	const { look, words } = relation === null ? {
		look: "border-edge bg-panel",
		words: null
	} : RELATIONS[relation];
	return import_jsx_runtime.jsxs(SliceLink, {
		className: `relative flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border px-2.5 py-2 hover:border-edge-strong ${look}`,
		slice: slice.ref,
		tabIndex,
		title: slice.title,
		onFocus: () => {
			onFocus?.();
		},
		children: [
			import_jsx_runtime.jsx("span", {
				className: "truncate font-mono text-xs text-dim",
				children: slice.ref
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "line-clamp-2 text-compact/[1.35] font-medium",
				children: slice.title
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "mt-auto flex items-center gap-2 overflow-hidden",
				children: import_jsx_runtime.jsx(StatusTag, {
					isShort: true,
					slice,
					tasks: view.project.tasks
				})
			}),
			external.length === 0 ? null : import_jsx_runtime.jsxs("span", {
				className: "truncate text-2xs text-sub",
				children: [
					" ",
					"Also waits for ",
					external.map(({ ref, merged }) => `${ref} (${merged ? "merged" : "waiting"})`).join(", ")
				]
			}),
			words === null ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [". ", words]
			})
		]
	});
}
function InWords({ graph: { columns, independent, edges, external }, nodeOf }) {
	const before = Map.groupBy(edges, ({ to }) => to);
	return import_jsx_runtime.jsxs("details", {
		className: "rounded-lg border border-edge",
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3 py-2 font-semibold phone:min-h-11",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "mr-1.5 inline size-3.5 text-dim",
				name: "list"
			}), "Dependencies in words"]
		}), import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-hair border-t border-hair px-3",
			children: [...columns.flat(), ...independent].map((ref) => {
				const all = [...(before.get(ref) ?? []).map(({ from, merged }) => ({
					ref: from,
					merged
				})), ...external.get(ref) ?? []];
				return import_jsx_runtime.jsxs("li", {
					className: "py-1.5",
					children: [
						import_jsx_runtime.jsxs(SliceLink, {
							className: "font-semibold underline decoration-edge-strong underline-offset-2 hover:decoration-current phone:inline-flex phone:min-h-11 phone:items-center",
							slice: ref,
							children: [
								ref,
								" ",
								nodeOf(ref)?.title
							]
						}),
						" ",
						import_jsx_runtime.jsx("span", {
							className: "text-sub",
							children: all.length === 0 ? "waits for nothing." : `waits for ${all.map((one) => `${one.ref} (${one.merged ? "merged" : "not merged yet"})`).join(", ")}.`
						})
					]
				}, ref);
			})
		})]
	});
}
// client/plans/list.tsx
function ListScreen() {
	return import_jsx_runtime.jsx(Workspace, {
		filters: (view) => import_jsx_runtime.jsx(StatusChips, { ...view }),
		shownIn: (view) => filterSlices(view.project, view).slices,
		title: "List",
		children: (view) => import_jsx_runtime.jsx(List$1, { ...view })
	});
}
var CHIPS = {
	"in progress": "In progress",
	authorized: "Authorized",
	blocked: "Blocked",
	proposed: "Proposed",
	merged: "Merged",
	"not kept": "Not kept",
	superseded: "Superseded"
};
function StatusChips(view) {
	const { chips, status } = filterSlices(view.project, view);
	const change = useChange();
	return import_jsx_runtime.jsx("div", {
		"aria-label": "State",
		className: "flex flex-wrap gap-1.5 phone:-mx-4 phone:flex-nowrap phone:gap-2 phone:overflow-x-auto phone:px-4 phone:py-1 phone:[scrollbar-width:none]",
		role: "group",
		children: chips.map(({ key, count }) => import_jsx_runtime.jsx("button", {
			"aria-pressed": key === status,
			className: "group inline-flex flex-none items-center phone:min-h-11",
			type: "button",
			onClick: () => {
				change({ status: key });
			},
			children: import_jsx_runtime.jsxs("span", {
				className: "inline-flex min-h-7 items-center gap-1.5 rounded-full border border-edge bg-surface px-2.5 font-medium text-sub group-hover:text-ink group-aria-pressed:border-edge-strong group-aria-pressed:bg-elev group-aria-pressed:text-ink phone:min-h-9 phone:px-3.5 phone:text-sm",
				children: [key === null ? "All" : CHIPS[key], import_jsx_runtime.jsx("b", {
					className: "font-mono text-xs font-semibold text-dim group-aria-pressed:text-ink",
					children: count
				})]
			})
		}, key))
	});
}
function List$1(view) {
	const { slices, mergedCount } = filterSlices(view.project, view);
	const groups = planProgress(view.project).map((plan) => ({
		plan,
		own: slices.filter((slice) => slice.plan === plan.name)
	})).filter(({ own }) => own.length > 0);
	if (groups.length === 0) return import_jsx_runtime.jsx(Nothing$1, {
		mergedCount,
		view
	});
	return import_jsx_runtime.jsx("div", {
		className: "flex flex-col gap-3",
		children: groups.map(({ plan, own }) => import_jsx_runtime.jsx(Plan, {
			plan,
			slices: own,
			view
		}, plan.name))
	});
}
function Plan({ plan: { title, merged, total, inProgress }, slices, view }) {
	return import_jsx_runtime.jsxs("section", {
		className: "overflow-hidden rounded-xl border border-edge bg-surface",
		children: [import_jsx_runtime.jsxs("header", {
			className: "flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3.5 py-2.5",
			children: [
				import_jsx_runtime.jsx("h2", {
					className: "min-w-0 flex-1 font-semibold phone:basis-full phone:text-base",
					children: title
				}),
				import_jsx_runtime.jsxs("span", {
					className: "text-xs text-sub phone:text-compact",
					children: [
						merged,
						" of ",
						total,
						" merged",
						inProgress === 0 ? null : import_jsx_runtime.jsxs("span", {
							className: "text-mint",
							children: [
								" · ",
								inProgress,
								" in progress"
							]
						})
					]
				}),
				import_jsx_runtime.jsx(ProgressBar, {
					done: merged,
					total
				})
			]
		}), import_jsx_runtime.jsx("ul", {
			className: "divide-y divide-hair",
			children: slices.map((slice) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(SliceLink, {
				className: "flex min-h-9 items-center gap-x-3 px-3.5 py-1.5 -outline-offset-2 hover:bg-hover aria-[current=true]:bg-mint/8 aria-[current=true]:inset-ring aria-[current=true]:inset-ring-mint/40\n                phone:min-h-14 phone:flex-wrap phone:gap-y-1 phone:py-2.5",
				slice: slice.ref,
				children: [
					import_jsx_runtime.jsx("span", {
						className: "w-28 flex-none font-mono text-xs text-dim phone:w-auto phone:flex-1",
						children: slice.ref
					}),
					" ",
					import_jsx_runtime.jsx("span", {
						className: "min-w-0 flex-1 phone:order-last phone:basis-full phone:text-[0.9375rem]",
						children: slice.title
					}),
					" ",
					import_jsx_runtime.jsx(StatusTag, {
						slice,
						tasks: view.project.tasks
					})
				]
			}) }, slice.ref))
		})]
	});
}
function Nothing$1({ view: { project, showsMerged, query, status, plan }, mergedCount }) {
	const change = useChange();
	const [, search] = useSearch(project.id);
	if (!showsMerged && mergedCount > 0 && query.trim() === "" && status === null) return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				change({ show: "merged" });
			},
			children: "Include merged"
		}),
		icon: "check",
		title: "Everything is merged",
		children: `All ${String(mergedCount)} slices ${plan === null ? "of this project" : "of this plan"} are merged.`
	});
	if (query.trim() === "" && status === null) return import_jsx_runtime.jsx(EmptyState, {
		icon: "list",
		title: "No slices yet",
		children: "This plan has no slices."
	});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx(Button, {
			onClick: () => {
				search("");
				change({ status: null });
			},
			children: "Clear the filters"
		}),
		icon: "list",
		title: "No slice matches",
		children: "Try other words, or another state."
	});
}
// client/plans/index.tsx
function PlansScreen() {
	return useIsPhone() ? import_jsx_runtime.jsx(PhonePlans, {}) : import_jsx_runtime.jsx(Overview, {});
}
// client/quota/notes.tsx
function StaleTag() {
	return import_jsx_runtime.jsx("span", {
		className: "mr-1.5 rounded border border-amber/45 px-1 font-mono text-2xs font-semibold text-amber uppercase",
		children: "Stale"
	});
}
function OldReadings() {
	const stale = useQuota()?.stale ?? null;
	const now = useNow();
	if (stale === null) return null;
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub",
		children: [
			import_jsx_runtime.jsx("b", {
				className: "text-amber",
				children: "Old data:"
			}),
			" the readings could not be loaded again. They are as of ",
			clockTime(Date.parse(stale.since), now),
			"."
		]
	});
}
// client/quota/pools.ts
var ORDER = [
	"claude",
	"codex",
	"antigravity",
	"other"
];
function quotaByProvider({ pools, readers = [] }) {
	return ORDER.map((provider) => ({
		provider,
		pools: pools.filter((pool) => pool.provider === provider),
		reader: readers.find((one) => one.provider === provider) ?? null
	})).filter((one) => one.pools.length > 0 || one.reader !== null);
}
function limitOf(pool) {
	const { state, window } = poolState(pool);
	if (state === "empty") return {
		state,
		window,
		left: 0
	};
	const binding = bindingWindow(pool);
	return {
		state,
		window: binding ?? window,
		left: binding?.remaining ?? null
	};
}
function summaryOf(pools) {
	const limits = pools.map((pool) => ({
		pool,
		...limitOf(pool)
	}));
	const usable = limits.flatMap(({ pool, state, left }) => state === "available" && left !== null ? [{
		pool,
		left
	}] : []).sort((a, b) => a.left - b.left);
	return {
		empty: limits.filter(({ state }) => state === "empty").map(({ pool }) => pool),
		isCertain: limits.every(({ state }) => state === "available" || state === "empty"),
		lowest: usable[0] ?? null
	};
}
function isShare({ unit }) {
	return unit === null || unit === "%" || unit === "percent";
}
function amount(left, window) {
	const rounded = left > 0 && left < 1 ? "<1" : String(Math.round(left));
	return window === null || isShare(window) ? `${rounded}%` : `${rounded} ${window.unit ?? ""}`;
}
function poolName({ name, subscription }, providerName) {
	const text = name ?? subscription ?? "Limits";
	const prefix = `${providerName} · `;
	return text.startsWith(prefix) && text.length > prefix.length ? text.slice(prefix.length) : text;
}
function fullPoolName(pool, providerName, joint = " ") {
	const name = poolName(pool, providerName);
	return name.startsWith(providerName) ? name : `${providerName}${joint}${name}`;
}
// client/quota/reader.tsx
function ReaderNote({ reader, hasPools }) {
	const { provider, state, problem, triedAt } = reader;
	const now = useNow();
	if (state === "on" && problem === null) return hasPools ? null : import_jsx_runtime.jsx("p", { children: "The background check is on and has read nothing yet." });
	if (state === "off") return import_jsx_runtime.jsxs("p", { children: [
		"Upshot does not check ",
		providerName(provider),
		"'s limits. ",
		import_jsx_runtime.jsx(HowToTurnOn, { provider })
	] });
	return import_jsx_runtime.jsxs("p", { children: [
		import_jsx_runtime.jsx("span", {
			className: "text-amber",
			children: problem === null ? "The reader turned itself off." : describeReaderProblem({
				...reader,
				problem
			})
		}),
		" ",
		state === "stopped" ? import_jsx_runtime.jsx(HowToTurnOn, {
			again: true,
			provider
		}) : null,
		state === "on" && triedAt !== null ? `Last tried ${longDuration(now - Date.parse(triedAt))} ago. Upshot tries again by itself.` : null
	] });
}
function HowToTurnOn({ provider, again = false }) {
	const isDemo = useIsDemo();
	const goal = again ? "turn it on again" : "turn it on";
	if (PAGE.isPhoneListener) return `Only your PC can ${goal}.`;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		isDemo ? "The demo checks no provider. On your own dashboard" : "On this PC",
		", run",
		" ",
		import_jsx_runtime.jsx("code", {
			className: "font-mono text-ink select-all",
			children: `upshot dashboard next quota enable ${provider}`
		}),
		" to ",
		goal,
		"."
	] });
}
// client/quota/words.ts
function noteOn(window, now) {
	const { remaining, reserved, stale, observedAt, resetAt } = window;
	if (remaining === null) return hasReset(window, now) && resetAt !== null ? `reset at ${clockTime(Date.parse(resetAt), now)}, no reading since` : "no reading yet";
	if (stale) return `${observedAt === null ? "read at an unknown time" : readAge(observedAt, now)}, may have changed`;
	const held = reserved !== null && reserved > 0 ? `. Running tasks hold ${amount(reserved, window)}` : "";
	return `${remaining === 0 ? "used up, " : ""}${resetOf(window, now)}${held}`;
}
function resetOf(window, now) {
	const { resetAt } = window;
	if (resetAt === null) return "reset time not known";
	const clock = clockTime(Date.parse(resetAt), now);
	return hasReset(window, now) ? `was due to reset at ${clock}` : `resets in ${longDuration(Date.parse(resetAt) - now)} (${clock})`;
}
function hasReset({ resetAt }, now) {
	return resetAt !== null && Date.parse(resetAt) <= now;
}
function readAge(time, now) {
	return `read ${longDuration(now - Date.parse(time))} ago`;
}
function capitalized(text) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}
function roomIn({ available, remaining }) {
	return available ?? remaining;
}
function whyEmpty(pool, now) {
	const { state, window } = limitOf(pool);
	if (state !== "empty" || window === null) return null;
	const name = windowName(window.window);
	const end = hasReset(window, now) || window.resetAt === null ? "resets" : `resets in ${longDuration(Date.parse(window.resetAt) - now)}`;
	if ((window.remaining ?? 0) > 0) return `Running tasks hold all that is left of the ${name}. This pool can't run another task until one of them ends or the ${name} ${end}.`;
	const other = pool.windows.find((one) => one !== window && (roomIn(one) ?? 0) > 0);
	return other === void 0 ? null : `The ${windowName(other.window)} has room, but the ${name} is used up. This pool can't run tasks until the ${name} ${end}.`;
}
function bindingNote(pool, now) {
	const { state, window } = limitOf(pool);
	if (window === null) return "No reading yet";
	const name = capitalized(windowName(window.window));
	const others = pool.windows.filter((one) => one !== window).map((one) => {
		if (one.remaining === null) return `${windowName(one.window)} has no reading`;
		return `${windowName(one.window)} ${amount(one.remaining, one)}${state === "empty" && one.remaining > 0 ? " does not help" : ""}`;
	});
	if (state === "empty") return [
		`${name} ${(window.remaining ?? 0) > 0 ? "held by running tasks" : "used up"}`,
		...others,
		resetOf(window, now)
	].join(" · ");
	const isKnown = window.remaining !== null;
	return [
		isKnown && others.length > 0 ? `${name} binds` : name,
		isKnown && !window.stale ? resetOf(window, now) : noteOn(window, now),
		...others
	].join(" · ");
}
// client/quota/capacity.tsx
var MOST_SIDE_BY_SIDE = 3;
function CapacityMeters() {
	const quota = useQuota();
	const providers = (quota === null ? [] : quotaByProvider(quota.data)).filter(({ pools }) => pools.length > 0);
	const isTight = providers.flatMap(({ pools }) => pools).length > MOST_SIDE_BY_SIDE;
	if (providers.length === 0) return import_jsx_runtime.jsx("span", {
		className: "text-dim",
		children: "No quota readings"
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
		className: "sr-only",
		children: "Capacity left:"
	}), providers.map(({ provider, pools }, index) => import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 compact:gap-1 ${index === 0 ? "" : "border-l border-edge pl-2 compact:pl-1.5"}`,
		children: [import_jsx_runtime.jsx("span", {
			"aria-hidden": "true",
			className: "inline-flex",
			children: import_jsx_runtime.jsx(ProviderMark, { provider })
		}), pools.map((pool) => import_jsx_runtime.jsx(PoolMeter, {
			isTight,
			pool
		}, pool.id))]
	}, provider))] });
}
function PoolMeter({ pool, isTight }) {
	const { state, left, window } = limitOf(pool);
	const isCertain = state === "available" || state === "empty";
	const text = left === null ? "–" : amount(left, window);
	return import_jsx_runtime.jsxs("span", {
		className: `inline-flex gap-1.25 ${isTight ? "flex-col-reverse gap-y-0.75" : "items-center compact:flex-col-reverse compact:items-stretch compact:gap-y-0.75"}`,
		children: [
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: `${fullPoolName(pool, providerName(pool.provider))} ${left === null ? "not known" : `${text}${isCertain ? "" : " at its last reading"}`};`
			}),
			window === null || isShare(window) ? import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				children: import_jsx_runtime.jsx(Meter, {
					className: isTight ? "w-full" : "w-8.5 compact:w-full compact:min-w-5",
					isStale: !isCertain,
					label: "",
					left
				})
			}) : null,
			import_jsx_runtime.jsxs("b", {
				"aria-hidden": "true",
				className: `font-mono text-xs font-semibold ${isTight ? "text-center leading-none" : "compact:text-center compact:leading-none"} ${state === "empty" ? "text-rose" : "text-ink"}`,
				children: [text, isCertain || left === null ? "" : "?"]
			})
		]
	});
}
function CapacityPanel() {
	const quota = useQuota();
	const providers = quota === null ? [] : quotaByProvider(quota.data);
	if (providers.length === 0) return import_jsx_runtime.jsx("p", { children: quota === null ? "Quota has not arrived yet." : "No limit was read yet." });
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(OldReadings, {}), providers.map(({ provider, pools, reader }) => import_jsx_runtime.jsxs("section", {
		"aria-label": providerName(provider),
		className: "flex flex-col gap-1.5",
		children: [pools.map((pool) => import_jsx_runtime.jsx(PanelPool, { pool }, pool.id)), reader === null ? null : import_jsx_runtime.jsx("div", {
			className: "rounded-lg border border-edge bg-panel px-2 py-1.75 empty:hidden",
			children: import_jsx_runtime.jsx(ReaderNote, {
				hasPools: pools.length > 0,
				reader
			})
		})]
	}, provider))] });
}
function PanelPool({ pool }) {
	const now = useNow();
	const { state, left, window } = limitOf(pool);
	const name = providerName(pool.provider);
	return import_jsx_runtime.jsxs("div", {
		className: "grid grid-cols-[1fr_5rem_auto] items-center gap-x-2.5 gap-y-1 rounded-lg border border-edge bg-panel px-2 py-1.75",
		children: [
			import_jsx_runtime.jsxs("span", {
				className: "flex min-w-0 items-center gap-1.5 text-ink",
				children: [import_jsx_runtime.jsx(ProviderMark, { provider: pool.provider }), import_jsx_runtime.jsx("span", {
					className: "min-w-0",
					children: fullPoolName(pool, name, " · ")
				})]
			}),
			window === null || isShare(window) ? import_jsx_runtime.jsx(Meter, {
				className: "w-full",
				isStale: state === "stale" || state === "missing",
				label: fullPoolName(pool, name),
				left
			}) : import_jsx_runtime.jsx("span", {}),
			import_jsx_runtime.jsx("b", {
				className: `min-w-7.5 text-right font-mono text-2xs font-semibold ${state === "empty" ? "text-rose" : "text-ink"}`,
				children: left === null ? "–" : amount(left, window)
			}),
			import_jsx_runtime.jsxs("p", {
				className: "col-span-full text-2xs text-dim",
				children: [window?.stale === true ? import_jsx_runtime.jsx(StaleTag, {}) : null, bindingNote(pool, now)]
			})
		]
	});
}
// client/quota/index.tsx
function QuotaScreen() {
	const quota = useQuota();
	return import_jsx_runtime.jsx(Screen, {
		title: "Quota",
		children: quota === null ? import_jsx_runtime.jsx(NoReadings, { title: "Quota has not arrived yet" }) : import_jsx_runtime.jsx(Providers, {
			pools: quota.data.pools,
			providers: quotaByProvider(quota.data)
		})
	});
}
function NoReadings({ title }) {
	return import_jsx_runtime.jsx(EmptyState, {
		icon: "gauge",
		title,
		children: "What is left of each provider's limits shows here once it was read."
	});
}
function Providers({ pools, providers }) {
	if (providers.length === 0) return import_jsx_runtime.jsx(NoReadings, { title: "No quota readings" });
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-3.5",
		children: [
			import_jsx_runtime.jsx(Summary, { pools }),
			import_jsx_runtime.jsx(OldReadings, {}),
			import_jsx_runtime.jsx("div", {
				className: "grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-2.5",
				children: providers.map((one) => import_jsx_runtime.jsx(ProviderCard, { quota: one }, one.provider))
			}),
			import_jsx_runtime.jsx(Source, {})
		]
	});
}
var names$1 = new Intl.ListFormat("en");
function nameOf(pool) {
	return fullPoolName(pool, providerName(pool.provider));
}
function Summary({ pools }) {
	const { empty, isCertain, lowest } = summaryOf(pools);
	const uncertain = pools.length === 0 ? "No limit was read yet." : "Some readings are old or missing.";
	return import_jsx_runtime.jsxs("p", {
		className: "text-sub phone:text-[0.9375rem]",
		children: [empty.length > 0 ? import_jsx_runtime.jsxs("b", {
			className: "text-rose",
			children: [names$1.format(empty.map(nameOf)), " can't run tasks."]
		}) : pools.length > 0 && isCertain ? "Every pool can run tasks." : uncertain, lowest === null ? null : ` Lowest usable: ${nameOf(lowest.pool)} at ${amount(lowest.left, limitOf(lowest.pool).window)}.`]
	});
}
function Source() {
	const contact = useLastContact();
	const now = useNow();
	const isAway = useConnection() === "unreachable";
	return import_jsx_runtime.jsxs("p", {
		className: "text-compact text-dim",
		children: [
			isAway && contact !== null ? `Readings as of ${clockTime(contact, now)}.` : `Readings come from ${PAGE.isPhoneListener ? "your" : "this"} PC's background check.`,
			" ",
			"A pool is only as usable as its emptiest limit."
		]
	});
}
function ProviderCard({ quota: { provider, pools, reader } }) {
	const now = useNow();
	const readAt = reader?.state === "on" ? reader.readAt : null;
	return import_jsx_runtime.jsxs("section", {
		className: "flex flex-col gap-3.5 rounded-2xl border border-edge bg-surface p-3.5",
		children: [
			import_jsx_runtime.jsxs("header", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "inline-flex",
						children: import_jsx_runtime.jsx(ProviderMark, { provider })
					}),
					import_jsx_runtime.jsx("h2", {
						className: "text-base font-bold phone:text-[1.0625rem]",
						children: providerName(provider)
					}),
					readAt === null ? null : import_jsx_runtime.jsx("span", {
						className: "ml-auto text-xs text-dim",
						children: capitalized(readAge(readAt, now))
					})
				]
			}),
			pools.map((pool) => import_jsx_runtime.jsx(Pool, { pool }, pool.id)),
			reader === null ? null : import_jsx_runtime.jsx("div", {
				className: "text-compact text-sub empty:hidden",
				children: import_jsx_runtime.jsx(ReaderNote, {
					hasPools: pools.length > 0,
					reader
				})
			})
		]
	});
}
var TAG = "ml-auto rounded-md border px-1.75 py-1 font-mono text-2xs/none font-semibold whitespace-nowrap uppercase";
function Pool({ pool }) {
	const now = useNow();
	const { state, left, window } = limitOf(pool);
	const reason = whyEmpty(pool, now);
	const low = state === "available" && left !== null && window !== null && isShare(window) && isLow(left);
	return import_jsx_runtime.jsxs("div", {
		className: "flex flex-col gap-2.25 border-hair not-first-of-type:border-t not-first-of-type:pt-3.25",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					import_jsx_runtime.jsx("h3", {
						className: "font-semibold phone:text-[0.9375rem]",
						children: poolName(pool, providerName(pool.provider))
					}),
					state === "empty" ? import_jsx_runtime.jsx("span", {
						className: `${TAG} border-rose/50 bg-rose/8 text-rose`,
						children: "Can't run"
					}) : null,
					low ? import_jsx_runtime.jsx("span", {
						className: `${TAG} border-amber/45 bg-amber/8 text-amber`,
						children: "Low"
					}) : null
				]
			}),
			pool.windows.length === 0 ? import_jsx_runtime.jsx("p", {
				className: "text-compact text-sub",
				children: "No reading yet"
			}) : import_jsx_runtime.jsx("ul", {
				className: "flex flex-col gap-2.25",
				children: pool.windows.map((one, index) => import_jsx_runtime.jsx(Limit, {
					pool,
					window: one
				}, one.window ?? index))
			}),
			reason === null ? null : import_jsx_runtime.jsx("p", {
				className: "rounded-xl border border-rose/45 bg-rose/7 px-3 py-2.25 text-sm text-rose",
				children: reason
			})
		]
	});
}
function Limit({ pool, window }) {
	const now = useNow();
	const { remaining, stale } = window;
	const name = windowName(window.window);
	const note = capitalized(noteOn(window, now));
	if (remaining === null) return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[4.6rem_1fr] gap-x-2.5 text-sm",
		children: [import_jsx_runtime.jsx("span", {
			className: "text-sub",
			children: capitalized(name)
		}), import_jsx_runtime.jsx("span", {
			className: "text-compact text-sub",
			children: note
		})]
	});
	return import_jsx_runtime.jsxs("li", {
		className: "grid grid-cols-[4.6rem_1fr_auto] items-center gap-x-2.5 gap-y-0.75 text-sm",
		children: [
			import_jsx_runtime.jsx("span", {
				className: "text-sub",
				children: capitalized(name)
			}),
			isShare(window) ? import_jsx_runtime.jsx(Meter, {
				className: "w-full",
				isStale: stale,
				label: `${nameOf(pool)}, ${name}`,
				left: remaining
			}) : import_jsx_runtime.jsx("span", {}),
			import_jsx_runtime.jsxs("span", {
				className: `text-right font-mono font-semibold whitespace-nowrap phone:text-[0.9375rem] ${colorOf(window, remaining)}`,
				children: [amount(remaining, window), import_jsx_runtime.jsx("small", {
					className: "font-sans text-xs font-medium text-sub",
					children: " left"
				})]
			}),
			import_jsx_runtime.jsxs("span", {
				className: "col-start-2 -col-end-1 text-compact text-dim",
				children: [stale ? import_jsx_runtime.jsx(StaleTag, {}) : null, note]
			})
		]
	});
}
function colorOf(window, remaining) {
	if (window.stale) return "text-ink";
	if (remaining === 0) return "text-rose";
	return isShare(window) && isLow(remaining) ? "text-amber" : "text-ink";
}
// client/running/tasks.ts
function runningWork({ listed, projects, inbox, projectId }) {
	const isWanted = ({ id }) => projectId === null || id === projectId;
	const available = projects.filter((project) => project.state === "available").filter(isWanted);
	const waits = inbox === null ? new Map() : waitsOf(inbox, projects);
	const all = available.map((project) => workOf(project, waits));
	const work = all.flatMap((one) => one.work);
	const active = work.filter(({ wait }) => wait === null).sort((a, b) => timeOf(a.task?.startedAt) - timeOf(b.task?.startedAt));
	return {
		quiet: active.filter(({ task }) => task?.quietSince != null).sort((a, b) => timeOf(a.task?.quietSince) - timeOf(b.task?.quietSince)),
		running: active.filter(({ task }) => task?.quietSince == null),
		waiting: work.filter(({ wait }) => wait !== null).sort((a, b) => orderOf(a.wait) - orderOf(b.wait) || timeOf(a.wait?.question.askedAt) - timeOf(b.wait?.question.askedAt)),
		unconfirmed: all.reduce((sum, one) => sum + one.unconfirmed, 0),
		gaps: listed.filter(isWanted).flatMap(({ id, name }) => {
			const project = available.find((one) => one.id === id);
			return project?.activeCount.coverage === "complete" ? [] : [{
				id,
				name,
				isRead: project !== void 0
			}];
		})
	};
}
var WAIT_ORDER = [
	"you",
	"agent",
	"chat"
];
function orderOf(wait) {
	return wait === null ? WAIT_ORDER.length : WAIT_ORDER.indexOf(wait.on);
}
function waitsOf(inbox, projects) {
	const { questions, chat } = needsYou(inbox, projects);
	const waits = inbox.questions.filter(({ state }) => state === "open").map((question) => {
		if (chat.includes(question)) return {
			question,
			on: "chat"
		};
		return {
			question,
			on: questions.includes(question) ? "you" : "agent"
		};
	});
	return new Map(waits.sort((a, b) => orderOf(b) - orderOf(a) || timeOf(b.question.askedAt) - timeOf(a.question.askedAt)).flatMap((wait) => wait.question.sliceRef === null ? [] : [[placeOf$1(wait.question.projectId, wait.question.sliceRef), wait]]));
}
function workOf(project, waits) {
	const { id, name, tasks, slices, plans } = project;
	const running = tasks.filter(isRunning);
	const describe = (key, task, sliceRef, runs) => {
		const slice = slices.find(({ ref }) => ref === sliceRef) ?? null;
		const isShared = sliceRef !== null && running.filter((one) => one.sliceRef === sliceRef).length > 1;
		return {
			key: `${id} ${key}`,
			project: {
				id,
				name
			},
			task,
			isRunning: runs,
			slice,
			title: (isShared ? task?.title : slice?.title) ?? task?.title ?? "",
			planTitle: plans.find((plan) => plan.name === slice?.plan)?.title ?? null,
			wait: sliceRef === null ? null : waits.get(placeOf$1(id, sliceRef)) ?? null
		};
	};
	const busy = new Set(running.map(({ sliceRef }) => sliceRef));
	const paused = slices.filter(({ ref, state }) => !busy.has(ref) && state !== "merged" && waits.has(placeOf$1(id, ref)));
	return {
		work: [...running.map((task) => describe(`task ${task.id}`, task, task.sliceRef, true)), ...paused.map(({ ref }) => describe(`slice ${ref}`, lastTask(tasks, ref), ref, false))],
		unconfirmed: tasks.filter((task) => task.active && !isRunning(task) && !paused.some(({ ref }) => ref === task.sliceRef)).length
	};
}
function lastTask(tasks, sliceRef) {
	return tasks.filter((task) => task.sliceRef === sliceRef).sort((a, b) => timeOf(b.startedAt) - timeOf(a.startedAt))[0] ?? null;
}
function placeOf$1(projectId, sliceRef) {
	return `${projectId} ${sliceRef}`;
}
function timeOf(time) {
	return time == null ? 0 : Date.parse(time);
}
function providerOfWork({ task, wait }) {
	return task === null ? wait?.question.provider ?? "other" : providerOf(task);
}
// client/running/rows.tsx
var MINUTE = 6e4;
var STAGES = {
	Planning: "planning",
	Implementation: "implementation",
	Review: "review"
};
var WAITS = {
	you: "Answer",
	agent: "Reply sent",
	chat: "In chat"
};
function useTimes() {
	const now = useNow();
	const until = useDataTime();
	const isAway = useConnection() === "unreachable";
	const clock = (time) => clockTime(Date.parse(time), now);
	return {
		clock,
		ago: (time) => {
			if (isAway) return `at ${clock(time)}`;
			return now - Date.parse(time) < MINUTE ? "just now" : `${longDuration(now - Date.parse(time))} ago`;
		},
		lasting: (time) => {
			if (isAway) return `since ${clock(time)}`;
			return until - Date.parse(time) < MINUTE ? "<1m" : longDuration(until - Date.parse(time));
		}
	};
}
function useAddress({ project, slice, wait }) {
	const isPhone = useIsPhone();
	if (wait?.on === "you") return linkTo("/question", {
		project: project.id,
		question: wait.question.id
	});
	if (slice === null) return null;
	return isPhone ? linkTo("/slice", {
		project: project.id,
		slice: slice.ref
	}) : linkTo("/timeline", {
		project: project.id,
		plan: slice.plan,
		slice: slice.ref
	});
}
function Row$1({ work, className, children }) {
	const address = useAddress(work);
	return address === null ? import_jsx_runtime.jsx("div", {
		className,
		children
	}) : import_jsx_runtime.jsx(Link, {
		className: `${className} -outline-offset-2 hover:bg-hover`,
		to: address,
		children
	});
}
function placeOf({ project, planTitle, slice, task }) {
	if (slice !== null) return `${project.name} · ${planTitle ?? slice.plan} #${slice.id}`;
	return task?.sliceRef == null ? project.name : `${project.name} · ${task.sliceRef}`;
}
function QuietCard({ work }) {
	const { ago, lasting, clock } = useTimes();
	const { task, title } = work;
	if (task?.quietSince == null) return null;
	const silence = lasting(task.quietSince);
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Row$1, {
		className: "relative block overflow-hidden rounded-2xl border border-edge bg-surface p-3.5 pl-4.75",
		work,
		children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "absolute inset-y-0 left-0 hatched w-1.25 bg-amber/20"
			}),
			import_jsx_runtime.jsxs("span", {
				className: "flex items-center gap-1.5 text-compact text-sub",
				children: [
					import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
					import_jsx_runtime.jsxs("span", {
						className: "min-w-0 flex-1",
						children: [
							placeOf(work),
							" · ",
							task.role
						]
					}),
					task.startedAt === null ? null : import_jsx_runtime.jsx("span", {
						className: "flex-none font-mono font-semibold text-amber",
						children: lasting(task.startedAt)
					})
				]
			}),
			import_jsx_runtime.jsx("b", {
				className: "mt-1.5 block text-base font-semibold",
				children: title
			}),
			import_jsx_runtime.jsxs("span", {
				className: "mt-2 block text-compact text-sub",
				children: [
					"No checkpoint ",
					silence.startsWith("since") ? silence : `for ${silence}`,
					".",
					" ",
					task.note === null ? `The last report came ${ago(task.quietSince)}.` : `Last: “${task.note}” at ${clock(task.noteAt ?? task.quietSince)}.`,
					" It may be stuck."
				]
			})
		]
	}) });
}
function WorkRow({ work }) {
	const { ago, lasting } = useTimes();
	const { task, title, isRunning, wait } = work;
	const since = wait === null ? task?.startedAt ?? null : wait.question.askedAt;
	const role = task === null ? null : isRunning ? task.role : `${task.role} ended${task.endedAt === null ? "" : ` ${ago(task.endedAt)}`}`;
	return import_jsx_runtime.jsx("li", {
		className: "border-hair not-first:border-t",
		children: import_jsx_runtime.jsxs(Row$1, {
			className: "flex min-h-14 items-center gap-2.75 py-2.75 pr-3 pl-3.5",
			work,
			children: [
				import_jsx_runtime.jsx("span", {
					className: "grid w-5 flex-none place-items-center",
					children: wait === null ? import_jsx_runtime.jsx(RoleMark, { role: task?.role ?? "Session" }) : import_jsx_runtime.jsx(StageMark, { stage: "waiting" })
				}),
				import_jsx_runtime.jsxs("span", {
					className: "flex min-w-0 flex-1 flex-col gap-0.5",
					children: [
						import_jsx_runtime.jsx("b", {
							className: "line-clamp-2 text-sm font-semibold phone:text-[0.9375rem]",
							children: title
						}),
						import_jsx_runtime.jsxs("span", {
							className: "text-compact text-sub",
							children: [
								import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
								" ",
								placeOf(work),
								role === null ? null : ` · ${role}`
							]
						}),
						isRunning && task !== null ? import_jsx_runtime.jsx(Checkpoint, {
							ago,
							task
						}) : null
					]
				}),
				import_jsx_runtime.jsxs("span", {
					className: "flex flex-none flex-col items-end gap-0.5 text-right text-compact font-semibold",
					children: [wait === null ? null : import_jsx_runtime.jsx("span", {
						className: wait.on === "you" ? "text-amber" : "text-sub",
						children: WAITS[wait.on]
					}), import_jsx_runtime.jsx("span", {
						className: `font-mono ${wait === null ? "text-sub" : "text-dim"}`,
						children: since === null ? "–" : lasting(since)
					})]
				})
			]
		})
	});
}
function RoleMark({ role }) {
	return role === "Session" ? import_jsx_runtime.jsx(LiveDot, {}) : import_jsx_runtime.jsx(StageMark, { stage: STAGES[role] });
}
function Checkpoint({ task: { note, noteAt, reportedAt }, ago }) {
	const at = note === null ? reportedAt : noteAt ?? reportedAt;
	const time = at === null ? null : ago(at);
	let text;
	if (note === null) text = time === null ? "No checkpoint yet" : `No checkpoint yet, last report ${time}`;
	else text = time === null ? note : `${time.charAt(0).toUpperCase()}${time.slice(1)}: ${note}`;
	return import_jsx_runtime.jsx("span", {
		className: "line-clamp-3 text-compact text-dim",
		children: text
	});
}
function PanelRow({ work }) {
	const { lasting } = useTimes();
	const { task, title, wait, project } = work;
	const since = wait?.question.askedAt ?? task?.quietSince ?? task?.startedAt ?? null;
	const state = wait !== null ? "waits" : task?.quietSince != null ? "quiet" : null;
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsxs(Row$1, {
		className: "flex min-h-7.5 items-center gap-2 rounded-lg border border-edge bg-panel px-2 py-1",
		work,
		children: [
			import_jsx_runtime.jsx(ProviderMark, { provider: providerOfWork(work) }),
			import_jsx_runtime.jsxs("span", {
				className: "min-w-0 flex-1 truncate text-ink",
				title,
				children: [import_jsx_runtime.jsxs("span", {
					className: "sr-only",
					children: [project.name, ": "]
				}), title]
			}),
			import_jsx_runtime.jsxs("span", {
				className: `flex-none font-mono text-2xs font-medium ${state === null ? "text-sub" : "text-amber"}`,
				children: [state === null ? null : `${state} `, since === null ? "–" : lasting(since)]
			})
		]
	}) });
}
// client/running/index.tsx
function useWork(projectId) {
	return runningWork({
		listed: useOverview()?.data.projects ?? [],
		projects: useProjects(),
		inbox: useInbox()?.data ?? null,
		projectId
	});
}
function useOld(projectId) {
	return useOldProjects().filter(({ id }) => projectId === null || id === projectId);
}
function useIsComplete({ gaps, unconfirmed }, projectId) {
	return useOld(projectId).length === 0 && gaps.length === 0 && unconfirmed === 0;
}
function RunningScreen() {
	const overview = useOverview();
	const isPhone = useIsPhone();
	const { project } = useParameters();
	const work = useWork(project);
	const isCertain = useIsComplete(work, project);
	const isAway = useConnection() === "unreachable";
	const time = clockTime(useDataTime(), useNow());
	const countOf = (id) => (id === null ? overview?.data : overview?.data.projects.find((one) => one.id === id))?.activeCount.verified ?? 0;
	const { quiet, running, waiting } = work;
	return import_jsx_runtime.jsxs(Screen, {
		title: "Running",
		top: isPhone ? import_jsx_runtime.jsx(RunningTabs, { current: "/running" }) : null,
		children: [isPhone ? import_jsx_runtime.jsx(ProjectFilter, {
			countOf,
			path: "/running"
		}) : null, import_jsx_runtime.jsxs("div", {
			className: "max-w-3xl",
			children: [
				quiet.length + running.length + waiting.length === 0 ? import_jsx_runtime.jsx("div", {
					className: "mt-4",
					children: import_jsx_runtime.jsx(Nothing, {
						hasProjects: overview?.data.projects.length !== 0,
						isCertain,
						since: isAway ? time : null
					})
				}) : null,
				quiet.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: quiet.length,
					title: "Quiet too long",
					children: import_jsx_runtime.jsx("ul", {
						className: "flex flex-col gap-2.5",
						children: quiet.map((one) => import_jsx_runtime.jsx(QuietCard, { work: one }, one.key))
					})
				}),
				running.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: running.length,
					title: isAway ? `Running at ${time}` : "Running",
					children: import_jsx_runtime.jsx(List, { children: running.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				waiting.length === 0 ? null : import_jsx_runtime.jsx(Group, {
					count: waiting.length,
					title: "Waiting",
					children: import_jsx_runtime.jsx(List, { children: waiting.map((one) => import_jsx_runtime.jsx(WorkRow, { work: one }, one.key)) })
				}),
				import_jsx_runtime.jsx(Missing$1, {
					projectId: project,
					work
				})
			]
		})]
	});
}
function Group({ title, count, children }) {
	return import_jsx_runtime.jsxs("section", { children: [import_jsx_runtime.jsxs("h2", {
		className: "label mt-5 mb-2",
		children: [
			title,
			" ",
			import_jsx_runtime.jsx("b", {
				className: "text-sub",
				children: count
			})
		]
	}), children] });
}
function List({ children }) {
	return import_jsx_runtime.jsx("ul", {
		className: "overflow-hidden rounded-2xl border border-edge bg-surface",
		children
	});
}
function Nothing({ hasProjects, isCertain, since }) {
	if (!hasProjects) return import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: "No projects yet",
		children: "The tasks of your projects will be listed here once a project is on the dashboard."
	});
	return isCertain ? import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: since === null ? "Nothing is running" : `Nothing ran at ${since}`,
		children: "A task is listed here from its start to its end, with its last checkpoint."
	}) : import_jsx_runtime.jsx(EmptyState, {
		icon: "pulse",
		title: "No running task is known",
		children: "Some tasks may be missing here, for the reason below."
	});
}
var names = new Intl.ListFormat("en");
function Missing$1({ work: { gaps, unconfirmed }, projectId }) {
	const old = useOld(projectId);
	const now = useNow();
	const namesOf = (isRead) => names.format(gaps.filter((gap) => gap.isRead === isRead).map(({ name }) => name));
	const partly = namesOf(true);
	const unread = namesOf(false);
	return import_jsx_runtime.jsxs("div", {
		className: "mt-4 flex flex-col gap-1.5 text-compact text-sub empty:hidden",
		children: [
			old.map(({ id, name, since }) => import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Old data:"
				}),
				" ",
				name,
				" could not be read again. Its tasks are as of ",
				clockTime(Date.parse(since), now),
				"."
			] }, id)),
			unread === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("b", {
					className: "text-amber",
					children: "Not read:"
				}),
				" ",
				unread,
				". Tasks there are missing from this list."
			] }),
			partly === "" ? null : import_jsx_runtime.jsxs("p", { children: [
				"This list may be incomplete: not every task report of ",
				partly,
				" could be read."
			] }),
			unconfirmed === 0 ? null : import_jsx_runtime.jsx("p", { children: unconfirmed === 1 ? "1 more task began and has not reported for an hour or more. It may have ended." : `${String(unconfirmed)} more tasks began and have not reported for an hour or more. They may have ended.` })
		]
	});
}
function RunningTabs({ current }) {
	const { project } = useParameters();
	return import_jsx_runtime.jsxs(Tabs, {
		label: "Running work",
		children: [import_jsx_runtime.jsx(Tab, {
			isCurrent: current === "/running",
			to: linkTo("/running", { project }),
			children: "Now"
		}), import_jsx_runtime.jsx(Tab, {
			isCurrent: current === "/timeline",
			to: linkTo("/timeline", { project }),
			children: "Timeline"
		})]
	});
}
function RunningPanel() {
	const work = useWork(null);
	const isCertain = useIsComplete(work, null);
	const rows = [
		...work.quiet,
		...work.running,
		...work.waiting.filter(({ isRunning }) => isRunning)
	];
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [rows.length === 0 ? import_jsx_runtime.jsx("p", { children: isCertain ? "Nothing is running." : "No running task is known." }) : import_jsx_runtime.jsx("ul", {
		className: "flex flex-col gap-1.5",
		children: rows.map((one) => import_jsx_runtime.jsx(PanelRow, { work: one }, one.key))
	}), import_jsx_runtime.jsx(Missing$1, {
		projectId: null,
		work
	})] });
}
// client/settings/index.tsx
function SettingsScreen() {
	return import_jsx_runtime.jsx(Screen, {
		title: "Settings",
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "settings",
			title: "Settings are not here yet",
			children: "You will change how the dashboard works here."
		})
	});
}
// client/timeline/moving.tsx
var Moving = class {
	#origin;
	#listeners = new Set();
	#moment;
	constructor(moment) {
		this.#moment = moment;
		this.#origin = Math.floor(moment.now / DAY) * DAY;
	}
	get = () => this.#moment;
	subscribe = (listener) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};
	set(moment) {
		this.#moment = moment;
		for (const listener of this.#listeners) listener();
	}
	minute(time) {
		return (time - this.#origin) / MINUTE$1;
	}
};
var MovingContext = import_react.createContext(null);
function useMovingStore() {
	const moving = import_react.use(MovingContext);
	if (moving === null) throw new Error("This part of the Timeline is outside its window.");
	return moving;
}
function MovingWindow({ choice, starts, children }) {
	const now = useNow();
	const at = useDataTime();
	const isConnected = useIsConnected();
	const moment = import_react.useMemo(() => ({
		window: windowOf(choice, now, starts),
		now,
		at
	}), [
		choice,
		starts,
		now,
		at
	]);
	const [moving] = import_react.useState(() => new Moving(moment));
	import_react.useLayoutEffect(() => {
		moving.set(moment);
	}, [moving, moment]);
	const { from, to } = moment.window;
	const style = {
		"--from": moving.minute(from),
		"--span": (to - from) / MINUTE$1,
		"--now": moving.minute(now),
		"--data": moving.minute(at)
	};
	return import_jsx_runtime.jsx(MovingContext, {
		value: moving,
		children: import_jsx_runtime.jsx("div", {
			className: "tl",
			"data-paused": !isConnected,
			style,
			children
		})
	});
}
function useMoment() {
	const moving = useMovingStore();
	return import_react.useSyncExternalStore(moving.subscribe, moving.get);
}
function useMomentNow() {
	const moving = useMovingStore();
	return import_react.useCallback(() => ({
		...moving.get(),
		minute: (time) => moving.minute(time)
	}), [moving]);
}
function useMoving(select) {
	const moving = useMovingStore();
	return import_react.useSyncExternalStore(moving.subscribe, () => select(moving.get()));
}
function usePlace() {
	const moving = useMovingStore();
	return {
		span: ({ from, to }) => ({
			"--a": moving.minute(from),
			...to === 1e400 ? {} : { "--b": moving.minute(to) }
		}),
		point: (time) => ({ "--a": moving.minute(time) })
	};
}
// client/timeline/selection.ts
var ITEM = /^(?:(?:plan|task|milestone):.+|sessions)$/;
function isSelection(text) {
	return ITEM.test(text) || /^slice:.+$/.test(text);
}
function nameIn(selection, kind) {
	return selection?.startsWith(`${kind}:`) === true ? selection.slice(kind.length + 1) : null;
}
function selectionIn(search) {
	const slice = search.get("slice");
	if (slice !== null && slice !== "") return `slice:${slice}`;
	const item = search.get("item");
	return item !== null && ITEM.test(item) && isSelection(item) ? item : null;
}
function withSelection(search, selection) {
	const next = new URLSearchParams(search);
	next.delete("slice");
	next.delete("item");
	const slice = nameIn(selection, "slice");
	if (slice !== null) next.set("slice", slice);
	else if (selection !== null) next.set("item", selection);
	return next;
}
function useSelection() {
	const [search] = useSearchParams();
	const navigate = useNavigate();
	const selected = selectionIn(search);
	return [selected, (selection) => {
		navigate({ search: withSelection(search, selection).toString() }, {
			replace: selected !== null,
			preventScrollReset: true
		});
	}];
}
// client/timeline/words.ts
function offsetIn(zone) {
	return zone === "utc" ? () => 0 : (time) => -new Date(time).getTimezoneOffset() * MINUTE$1;
}
var DAYS = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat"
];
var MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];
function onClock(time, zone) {
	return new Date(time + offsetIn(zone)(time));
}
function clock(time, zone, withSeconds = false) {
	return onClock(time, zone).toISOString().slice(11, withSeconds ? 19 : 16);
}
function date(time, zone) {
	const day = onClock(time, zone);
	return `${String(day.getUTCDate())} ${MONTHS[day.getUTCMonth()] ?? ""}`;
}
function day(time, zone) {
	return `${DAYS[onClock(time, zone).getUTCDay()] ?? ""} ${date(time, zone)}`;
}
function moment(time, zone, withSeconds = false) {
	return `${day(time, zone)}, ${clock(time, zone, withSeconds)}`;
}
function duration(milliseconds) {
	const minutes = Math.floor(milliseconds / MINUTE$1);
	if (minutes < 1) return "<1m";
	const [days, hours, rest] = [
		Math.floor(minutes / 1440),
		Math.floor(minutes / 60) % 24,
		minutes % 60
	];
	if (days > 0) return `${String(days)}d ${String(hours)}h`;
	return hours > 0 ? `${String(hours)}h ${String(rest).padStart(2, "0")}m` : `${String(rest)}m`;
}
function windowWords({ from, to, isLive }, now, zone) {
	const end = isLive ? now : to;
	const withSeconds = end - from < 5 * MINUTE$1;
	if (day(from, zone) !== day(end, zone)) return `${moment(from, zone, withSeconds)} – ${moment(end, zone, withSeconds)}`;
	return `${clock(from, zone, withSeconds)} – ${clock(end, zone, withSeconds)} · ${day(end, zone)}`;
}
function axisWords({ time, isMidnight }, step, zone) {
	return isMidnight ? date(time, zone) : clock(time, zone, step < MINUTE$1);
}
function phaseWord(phase, waitsFor) {
	switch (phase) {
		case "planning": return "Planning";
		case "implementation": return "Implementation";
		case "review": return "Review";
		case "failed": return "Failed";
		case "merged": return "Merged";
		case "in-progress": return "In progress";
		case "waiting": return waitsFor === "you" ? "Waiting on you" : waitsFor === "reply" ? "Reply not read yet" : "Waiting";
	}
}
function stageWord({ stage, waitsFor, slice }) {
	if (stage === "not-started") return "Not started";
	if (stage === "closed") return slice.state === "superseded" ? "Superseded" : "Not kept";
	return stage === "review" ? "In review" : phaseWord(stage, waitsFor);
}
function statusDetail({ stage, segments, mergedAt, slice }, at) {
	const last = segments.at(-1);
	if (stage === "merged") return mergedAt === null ? "–" : `${duration(at - mergedAt)} ago`;
	if ((stage === "failed" || stage === "closed") && last !== void 0) return `${duration(at - last.to)} ago`;
	const start = segments[0]?.from ?? (slice.startedAt === null ? null : Date.parse(slice.startedAt));
	return start === null ? "–" : duration(at - start);
}
function hintOf(node, window, at) {
	const { segments, mergedAt, slice } = node;
	const pr = slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`;
	if (segments.some((segment) => isInside(segment, window, at))) return null;
	if (mergedAt !== null && mergedAt >= window.from && mergedAt <= window.to) return null;
	const last = segments.at(-1);
	const end = mergedAt ?? last?.to ?? null;
	if (end === null) return {
		side: "now",
		text: slice.state === "merged" ? `Merged${pr}` : stageWord(node)
	};
	const isEarlier = Math.min(end, at) <= window.from;
	if (mergedAt !== null) return isEarlier ? {
		side: "start",
		text: `‹ merged ${duration(at - mergedAt)} ago${pr}`
	} : {
		side: "end",
		text: `merged later${pr} ›`
	};
	return isEarlier ? {
		side: "start",
		text: "‹ Outside this window"
	} : {
		side: "end",
		text: "Outside this window ›"
	};
}
function phasesInWords({ segments }, zone) {
	return segments.map(({ phase, waitsFor, from, to }) => {
		const start = `${phaseWord(phase, waitsFor)} ${to === 1e400 ? "since" : "from"} ${moment(from, zone)}`;
		if (to === 1e400) return `${start}.`;
		return `${start} to ${day(from, zone) === day(to, zone) ? clock(to, zone) : moment(to, zone)}.`;
	}).join(" ");
}
function pinWords({ kind, prNumber, sliceRef, plan, time }, zone) {
	const pr = prNumber === null ? "PR" : `PR #${String(prNumber)}`;
	return [
		{
			"pr-opened": `${pr} opened`,
			"ci-green": `Checks of ${pr} passed`,
			"pr-merged": `${pr} merged`,
			"plan-finished": "Plan finished"
		}[kind],
		...[sliceRef ?? plan].filter((place) => place !== null),
		moment(time, zone)
	].join(", ");
}
function milestoneWords({ items }, zone) {
	const words = items.map((pin) => pinWords(pin, zone));
	return words.length === 1 ? words.join("") : `${String(words.length)} milestones: ${words.join("; ")}`;
}
function taskStatus(task, at) {
	const span = spanOf(task);
	const length = span === null ? null : duration(Math.max(0, Math.min(span.to, at) - span.from));
	if (task.state === "failed" || task.state === "cancelled") return `${task.state === "failed" ? "Failed" : "Cancelled"}${length === null ? "" : ` · ${length}`}`;
	if (!task.active || isRunning(task)) return length ?? (task.active ? "Not started" : "–");
	return task.reportedAt === null || task.evidence === "unverified" ? "Not verified" : `Last seen ${duration(at - Date.parse(task.reportedAt))} ago`;
}
function quietWords(tasks, at) {
	const running = tasks.filter(isRunning);
	const last = Math.max(...running.map(({ quietSince }) => quietSince === null ? 1e400 : Date.parse(quietSince)));
	return running.length === 0 || last === 1e400 ? null : `quiet for ${duration(at - last)}`;
}
// client/timeline/zoom.ts
var SLACK = 6;
function columnOf(panel) {
	return panel.querySelector("[data-column]")?.getBoundingClientRect() ?? null;
}
function timeUnder(x, { left, width }, { window: { from, to } }) {
	return from + (to - from) * Math.min(1, Math.max(0, (x - left) / width));
}
function useDragToZoom(panel, isZoomed, onZoom) {
	const momentNow = useMomentNow();
	const zoom = import_react.useEffectEvent(onZoom);
	const isZoomedNow = import_react.useEffectEvent(() => isZoomed);
	import_react.useEffect(() => {
		const root = panel.current;
		if (root === null) return void 0;
		const stop = new AbortController();
		const { signal } = stop;
		let drag = null;
		const draw = (span) => {
			if (span === null) {
				root.removeAttribute("data-dragging");
				return;
			}
			root.setAttribute("data-dragging", "");
			for (const mark of root.querySelectorAll(".tl-drag")) {
				mark.style.setProperty("--drag-a", String(Math.min(span.a, span.b)));
				mark.style.setProperty("--drag-b", String(Math.max(span.a, span.b)));
			}
		};
		const swallowClick = () => {
			const guard = new AbortController();
			root.addEventListener("click", (event) => {
				if (event.detail === 0) return;
				event.preventDefault();
				event.stopPropagation();
			}, {
				capture: true,
				signal: guard.signal
			});
			setTimeout(() => {
				guard.abort();
			}, 0);
		};
		root.addEventListener("pointerdown", (event) => {
			const column = columnOf(root);
			const isPlain = event.button === 0 && event.isPrimary && event.pointerType !== "touch";
			if (drag !== null || column === null || !isPlain || !(event.target instanceof Element)) return;
			if (event.target.closest("[data-track]") === null || event.target.closest("[data-pin]") !== null) return;
			const moment = momentNow();
			const isShortest = moment.window.to - moment.window.from <= MINUTE$1;
			if (event.clientX < column.left || event.clientX > column.right || isShortest) return;
			drag = {
				pointer: event.pointerId,
				x: event.clientX,
				start: timeUnder(event.clientX, column, moment),
				state: "pressed"
			};
		}, { signal });
		window.addEventListener("pointermove", (event) => {
			const column = columnOf(root);
			if (drag?.pointer !== event.pointerId || drag.state === "cancelled" || column === null) return;
			if (drag.state === "pressed" && Math.abs(event.clientX - drag.x) < SLACK) return;
			drag.state = "dragging";
			draw({
				a: momentNow().minute(drag.start),
				b: momentNow().minute(timeUnder(event.clientX, column, momentNow()))
			});
		}, { signal });
		window.addEventListener("pointerup", (event) => {
			if (drag?.pointer !== event.pointerId) return;
			const { state, start } = drag;
			const column = columnOf(root);
			drag = null;
			draw(null);
			if (state === "pressed") return;
			swallowClick();
			if (state === "cancelled" || column === null) return;
			const moment = momentNow();
			zoom(zoomedTo(moment.window, start, timeUnder(event.clientX, column, moment), moment.now));
		}, { signal });
		window.addEventListener("pointercancel", () => {
			drag = null;
			draw(null);
		}, { signal });
		root.addEventListener("dblclick", (event) => {
			if (event.target instanceof Element && event.target.closest("[data-axis]") !== null && event.target.closest("[data-pin]") === null) zoom(null);
		}, { signal });
		document.addEventListener("keydown", (event) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (!(event.target === document.body || event.target instanceof Node && root.contains(event.target)) || document.querySelector(":popover-open, dialog[open]") !== null) return;
			if (drag?.state === "dragging") {
				drag.state = "cancelled";
				draw(null);
			} else if (isZoomedNow()) zoom(null);
			else return;
			event.preventDefault();
		}, { signal });
		return () => {
			draw(null);
			stop.abort();
		};
	}, [panel, momentNow]);
}
// client/timeline/axis.tsx
var HEIGHT = 44;
function Navigator({ work, count, isComplete }) {
	const { window, at } = useMoment();
	const { counts, peak } = concurrencyIn(work, window, at);
	const top = Math.max(peak, 4) + .6;
	const y = (value) => HEIGHT - value / top * HEIGHT;
	const known = Math.max(0, Math.min(1, (Math.min(window.to, at) - window.from) / (window.to - window.from)) * 100);
	const x = (step) => step / counts.length * known;
	const line = counts.map((value, step) => `${step === 0 ? "M0 " : "V"}${y(value).toFixed(2)}H${x(step + 1).toFixed(3)}`).join("");
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid items-end pt-0.5",
		children: [import_jsx_runtime.jsxs("p", {
			className: "flex items-center gap-2 pb-1.5",
			children: [import_jsx_runtime.jsxs("b", {
				className: "font-mono text-[1.375rem]/none font-semibold tracking-tight",
				children: [count, isComplete ? "" : "+"]
			}), import_jsx_runtime.jsxs("span", {
				className: "text-2xs/tight text-sub",
				children: [import_jsx_runtime.jsx("span", {
					className: "block",
					children: isComplete ? "running now" : "running now at least, because not everything could be read"
				}), import_jsx_runtime.jsxs("span", {
					className: "block font-semibold text-sky",
					children: [
						"peak ",
						peak,
						" in window"
					]
				})]
			})]
		}), import_jsx_runtime.jsxs("div", {
			className: "relative h-11 select-none",
			"data-track": "",
			children: [import_jsx_runtime.jsxs("svg", {
				"aria-label": `Work side by side: up to ${String(peak)} at once in this window`,
				className: "absolute inset-0 size-full",
				preserveAspectRatio: "none",
				role: "img",
				viewBox: `0 0 100 ${String(HEIGHT)}`,
				children: [
					[
						2,
						4,
						6,
						8
					].filter((value) => value < top).map((value) => import_jsx_runtime.jsx("line", {
						className: "tl-level",
						x1: "0",
						x2: "100",
						y1: y(value),
						y2: y(value)
					}, value)),
					import_jsx_runtime.jsx("path", {
						className: "tl-area",
						d: `${line}V${String(HEIGHT)}H0Z`
					}),
					import_jsx_runtime.jsx("path", {
						className: "tl-line",
						d: line
					})
				]
			}), import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: "tl-drag"
			})]
		})]
	});
}
var ROOM_FOR_NOW = .06;
function Axis({ milestones, plan, zone, selected, children }) {
	const { window, now } = useMoment();
	const place = usePlace();
	const length = window.to - window.from;
	const ticks = ticksIn(window, offsetIn(zone));
	const step = (ticks[1]?.time ?? window.to) - (ticks[0]?.time ?? window.from);
	const marks = cluster(milestonesIn(milestones, window, plan), window);
	const isNowInside = now >= window.from && now <= window.to;
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid tl-axis",
		children: [
			import_jsx_runtime.jsx("div", {
				className: "flex items-center gap-1",
				children
			}),
			import_jsx_runtime.jsxs("div", {
				className: "relative h-full select-none",
				"data-axis": "",
				"data-column": "",
				"data-track": "",
				title: "Drag to zoom",
				children: [
					import_jsx_runtime.jsx("div", {
						"aria-hidden": "true",
						className: "absolute inset-0 overflow-x-clip font-mono text-2xs text-dim",
						children: ticks.filter(({ time }) => !isNowInside || Math.abs(time - now) > length * ROOM_FOR_NOW).map((tick) => import_jsx_runtime.jsx("span", {
							className: "tl-tick",
							style: place.point(tick.time),
							children: axisWords(tick, step, zone)
						}, tick.time))
					}),
					isNowInside ? import_jsx_runtime.jsxs("span", {
						className: "tl-now-mark",
						children: [import_jsx_runtime.jsx("span", {
							className: "sr-only",
							children: "Now: "
						}), clock(now, zone)]
					}) : null,
					marks.length === 0 ? null : import_jsx_runtime.jsx("ul", {
						"aria-label": "Milestones",
						children: marks.map((mark) => import_jsx_runtime.jsx("li", {
							className: "contents",
							children: import_jsx_runtime.jsx(PinButton, {
								isSelected: mark.items.some(({ id }) => id === nameIn(selected, "milestone")),
								mark,
								zone
							})
						}, mark.primary.id))
					}),
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "tl-drag"
					})
				]
			}),
			import_jsx_runtime.jsx("div", {
				className: "label text-right",
				children: "Progress"
			})
		]
	});
}
var PINS = {
	"pr-opened": {
		color: "text-sky",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "none",
			r: "4",
			stroke: "currentColor",
			strokeWidth: "1.8"
		}), import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "currentColor",
			r: "1.4"
		})] })
	},
	"ci-green": {
		color: "text-mint",
		shape: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("circle", {
			cx: "6",
			cy: "6",
			fill: "currentColor",
			r: "5"
		}), import_jsx_runtime.jsx("path", {
			className: "stroke-bg",
			d: "M3.5 6.1 5.2 7.8 8.6 4.3",
			fill: "none",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			strokeWidth: "1.6"
		})] })
	},
	"pr-merged": {
		color: "text-merged",
		shape: import_jsx_runtime.jsx("path", {
			d: "M6 1l5 5-5 5-5-5z",
			fill: "currentColor"
		})
	},
	"plan-finished": {
		color: "text-merged",
		shape: import_jsx_runtime.jsx("path", {
			d: "M2.8 10.5v-9l7.8 2.6-7.8 2.7",
			fill: "currentColor",
			stroke: "currentColor",
			strokeLinecap: "round",
			strokeWidth: "1.4"
		})
	}
};
function PinButton({ mark, zone, isSelected }) {
	const place = usePlace();
	const { primary, items, time } = mark;
	const { color, shape } = PINS[primary.kind];
	const words = milestoneWords(mark, zone);
	const item = `milestone:${primary.id}`;
	return import_jsx_runtime.jsxs("button", {
		"aria-label": words,
		"aria-pressed": isSelected,
		className: `tl-pin ${color}`,
		"data-pin": "",
		"data-select": item,
		style: place.point(time),
		title: words,
		type: "button",
		children: [import_jsx_runtime.jsx("svg", {
			"aria-hidden": "true",
			className: "size-3",
			viewBox: "0 0 12 12",
			children: shape
		}), items.length === 1 ? null : import_jsx_runtime.jsx("span", {
			className: "font-mono text-2xs font-semibold text-ink",
			children: items.length
		})]
	});
}
function GridLayer({ zone, panel }) {
	const { window } = useMoment();
	const place = usePlace();
	const ticks = import_react.useMemo(() => ticksIn(window, offsetIn(zone)), [window, zone]);
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-grid tl-layer",
		children: import_jsx_runtime.jsxs("div", {
			className: "tl-layer-column",
			children: [
				ticks.map(({ time }) => import_jsx_runtime.jsx("i", {
					className: "tl-grid-line",
					style: place.point(time)
				}, time)),
				import_jsx_runtime.jsx("i", { className: "tl-future" }),
				import_jsx_runtime.jsx("i", { className: "tl-now-line" }),
				import_jsx_runtime.jsx("span", { className: "tl-drag" }),
				import_jsx_runtime.jsx(Crosshair, {
					panel,
					zone
				})
			]
		})
	});
}
var ROOM_FOR_TIME = .12;
function hiddenBy(panel) {
	const [head, rows] = [panel.querySelector(".tl-head"), panel.querySelector("[data-rows]")].map((part) => part?.getBoundingClientRect());
	return head === void 0 || rows === void 0 ? 0 : Math.max(0, head.bottom - rows.top);
}
function Crosshair({ zone, panel }) {
	const momentNow = useMomentNow();
	const place = usePlace();
	const [pointer, setPointer] = import_react.useState(null);
	import_react.useEffect(() => {
		const root = panel.current;
		if (root === null) return void 0;
		const stop = new AbortController();
		root.addEventListener("pointermove", ({ clientX, target, pointerType }) => {
			const column = columnOf(root);
			const isOver = column !== null && clientX >= column.left && clientX <= column.right && target instanceof Element && target.closest("[data-rows]") !== null;
			setPointer(isOver && pointerType !== "touch" ? {
				time: timeUnder(clientX, column, momentNow()),
				top: hiddenBy(root)
			} : null);
		}, { signal: stop.signal });
		root.addEventListener("pointerleave", () => {
			setPointer(null);
		}, { signal: stop.signal });
		return () => {
			stop.abort();
		};
	}, [panel, momentNow]);
	if (pointer === null) return null;
	const { time, top } = pointer;
	const { from, to } = momentNow().window;
	return import_jsx_runtime.jsx("i", {
		className: "tl-cross",
		"data-side": time > to - (to - from) * ROOM_FOR_TIME ? "end" : "start",
		style: place.point(time),
		children: import_jsx_runtime.jsx("b", {
			style: { marginTop: `${String(top)}px` },
			children: clock(time, zone, true)
		})
	});
}
// client/timeline/colors.ts
var PHASE_COLORS = {
	planning: "var(--color-sky)",
	implementation: "var(--color-mint)",
	review: "var(--color-violet)",
	failed: "var(--color-rose)",
	waiting: "var(--color-amber)",
	merged: "var(--color-merged)",
	"in-progress": "var(--color-mint)"
};
var SESSION_COLOR = "var(--color-violet)";
var UNKNOWN_COLOR = "var(--color-dim)";
var PROVIDER_COLORS = {
	claude: "var(--color-amber)",
	codex: "var(--color-sky)",
	antigravity: "var(--color-violet)",
	other: UNKNOWN_COLOR
};
function taskColor(task, mode, planColor) {
	if (phaseOf(task) === "failed") return PHASE_COLORS.failed;
	if (mode === "model") return PROVIDER_COLORS[providerOf(task)];
	if (isSession(task)) return SESSION_COLOR;
	return mode === "plan" ? planColor : PHASE_COLORS[phaseOf(task)];
}
function planColors(names) {
	const used = new Set();
	return new Map(names.toSorted().map((name) => {
		const first = hash(name) % 10;
		const free = Array.from({ length: 10 }, (_, step) => (first + step) % 10).find((hue) => !used.has(hue)) ?? first;
		used.add(free);
		return [name, `var(--tl-plan-${String(free + 1)})`];
	}));
}
function hash(text) {
	return Array.from(text, (letter) => letter.codePointAt(0) ?? 0).reduce((sum, code) => Math.imul(sum ^ code, 16777619), 0x811c9dc5) >>> 0;
}
// client/timeline/legend.ts
var PROVIDERS = [
	"claude",
	"codex",
	"antigravity"
];
function legendOf({ plans, others }, mode, colors, nameOf) {
	const segments = plans.flatMap(({ slices }) => slices.flatMap((slice) => slice.segments));
	const phases = new Set(segments.map(({ phase }) => phase));
	const solid = (name, color) => ({
		name,
		color,
		look: "solid"
	});
	const some = (entry, isThere) => isThere ? [entry] : [];
	const has = (phase) => phases.has(phase);
	const byMode = () => {
		if (mode === "status") return [
			solid("Planning", PHASE_COLORS.planning),
			solid("Implementation", PHASE_COLORS.implementation),
			solid("Review", PHASE_COLORS.review)
		];
		if (mode === "plan") return plans.map(({ node }) => solid(node.plan.title, colors.get(node.name) ?? "var(--color-dim)"));
		const used = new Set([...segments.filter(({ phase }) => phase !== "failed").flatMap(({ runs }) => runs.map(({ provider }) => provider)), ...others?.providers ?? []]);
		return [...PROVIDERS.filter((provider) => used.has(provider)).map((provider) => solid(nameOf(provider), PROVIDER_COLORS[provider])), ...some(solid("Not known", UNKNOWN_COLOR), used.has("other"))];
	};
	return [
		...byMode(),
		...some({
			name: "In progress",
			color: mode === "status" ? PHASE_COLORS["in-progress"] : UNKNOWN_COLOR,
			look: "outlined"
		}, has("in-progress")),
		...some({
			name: "Failed",
			color: PHASE_COLORS.failed,
			look: "low"
		}, has("failed")),
		...some(solid("Ad-hoc session", SESSION_COLOR), mode !== "model" && (others?.sessions ?? 0) > 0),
		...some(solid("No plan", UNKNOWN_COLOR), mode === "plan" && (others?.unlinked ?? 0) > 0),
		{
			name: "Waiting",
			color: PHASE_COLORS.waiting,
			look: "hatched"
		},
		{
			name: "Merged",
			color: PHASE_COLORS.merged,
			look: "diamond"
		},
		{
			name: "Running now",
			color: PHASE_COLORS.implementation,
			look: "live"
		},
		...some({
			name: "Quiet for long",
			color: PHASE_COLORS.waiting,
			look: "quiet"
		}, segments.some(({ isQuiet }) => isQuiet))
	];
}
// client/timeline/pieces.ts
function piecesOf({ slice, segments }, mode, planColor) {
	const isTinted = slice.state === "merged" && mode === "status";
	return segments.flatMap((segment, index) => {
		const { phase, from, to } = segment;
		const isLast = index === segments.length - 1;
		const cap = !segment.isGrowing ? null : segment.isQuiet ? "quiet" : "live";
		const piece = {
			phase,
			from,
			to,
			since: from,
			cap,
			isFirst: index === 0,
			isLast,
			look: lookOf(phase, isTinted),
			color: PHASE_COLORS[phase]
		};
		if (phase === "waiting" || phase === "failed") return [piece];
		if (isTinted) return [{
			...piece,
			color: PHASE_COLORS.merged
		}];
		if (mode === "plan") return [{
			...piece,
			color: planColor
		}];
		if (mode === "status" || phase === "merged") return [piece];
		if (phase === "in-progress") return [{
			...piece,
			color: UNKNOWN_COLOR
		}];
		const parts = [];
		for (const run of segment.runs) {
			const color = PROVIDER_COLORS[run.provider];
			const last = parts.at(-1);
			if (last?.color === color) last.to = run.to;
			else parts.push({
				...piece,
				from: run.from,
				to: run.to,
				color
			});
		}
		return parts.map((part, place) => {
			const isEnd = place === parts.length - 1;
			return {
				...part,
				isFirst: piece.isFirst && place === 0,
				isLast: isLast && isEnd,
				cap: isEnd ? cap : null
			};
		});
	});
}
function lookOf(phase, isTinted) {
	if (phase === "waiting") return "hatched";
	if (phase === "failed") return "low";
	if (phase === "in-progress") return "outlined";
	return isTinted || phase === "merged" ? "tinted" : "solid";
}
function cutOf(span, window, at) {
	if (!isInside(span, window, at)) return "outside";
	return [...span.from < window.from ? ["start"] : [], ...Math.min(span.to, at) > window.to ? ["end"] : []].join(" ");
}
var ROOM_FOR_LAST = .09;
var ROOM_FOR_PHASE = .12;
function labelOf({ slice, segments }, { phase, from, to, since, isLast }, window, at) {
	if ((Math.min(to, at, window.to) - Math.max(from, window.from)) / (window.to - window.from) < (isLast ? ROOM_FOR_LAST : ROOM_FOR_PHASE)) return "";
	if (!isLast) return phaseWord(phase, null);
	if (slice.state === "merged") return `Merged${slice.mergePr === null ? "" : ` · PR #${String(slice.mergePr)}`}`;
	return `${phaseWord(phase, segments.at(-1)?.waitsFor ?? null)} · ${duration(Math.min(to, at) - since)}`;
}
// client/timeline/bars.tsx
function SliceLane({ node, mode, planColor }) {
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [
			piecesOf(node, mode, planColor).map((piece) => import_jsx_runtime.jsx(Bar, {
				node,
				piece
			}, piece.from)),
			node.mergedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: node.mergedAt }),
			import_jsx_runtime.jsx(LaneHint, { node })
		]
	});
}
function Bar({ piece, node = null, size = null, lane }) {
	const { span } = usePlace();
	const cut = useMoving(({ window, at }) => cutOf(piece, window, at));
	if (cut === "outside") return null;
	const cap = cut.includes("end") ? null : piece.cap;
	return import_jsx_runtime.jsx("i", {
		className: `tl-bar tl-${piece.look} ${size === null ? "" : `tl-${size}`}`,
		"data-cap": cap,
		"data-cut": cut,
		"data-ends": `${piece.isFirst ? "first" : ""} ${piece.isLast ? "last" : ""}`,
		"data-phase": piece.phase,
		style: {
			"--c": piece.color,
			...span(piece),
			...lane
		},
		children: node === null ? null : import_jsx_runtime.jsx(BarLabel, {
			node,
			piece
		})
	});
}
function BarLabel({ node, piece }) {
	const label = useMoving(({ window, at }) => labelOf(node, piece, window, at));
	return label === "" ? null : import_jsx_runtime.jsx("b", { children: label });
}
function Diamond({ time }) {
	const { point } = usePlace();
	return useMoving(({ window }) => time >= window.from && time <= window.to) ? import_jsx_runtime.jsx("i", {
		className: "tl-diamond",
		style: point(time)
	}) : null;
}
function LaneHint({ node }) {
	const side = useMoving(({ window, at }) => hintOf(node, window, at)?.side ?? null);
	const text = useMoving(({ window, at }) => hintOf(node, window, at)?.text ?? null);
	return side === null ? null : import_jsx_runtime.jsx("span", {
		className: "tl-hint",
		"data-side": side,
		children: text
	});
}
function PlanPreview({ slices, completedAt, mode, planColor }) {
	const lanes = useMoving(({ window, at }) => previewLanes(slices, window, at).lanes.map(({ slice }) => slice.ref).join(" ")).split(" ").flatMap((ref) => slices.find(({ slice }) => slice.ref === ref) ?? []);
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [
			lanes.map((node, index) => piecesOf(node, mode, planColor).map((piece) => import_jsx_runtime.jsx(Bar, {
				lane: { "--lane": index - (lanes.length - 1) / 2 },
				piece,
				size: "mini"
			}, `${node.slice.ref} ${String(piece.from)}`))),
			completedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: completedAt }),
			lanes.length === 0 && completedAt === null ? import_jsx_runtime.jsx("span", {
				className: "tl-hint",
				"data-side": "start",
				children: "No activity in this window"
			}) : null
		]
	});
}
function PlanLine({ slices, completedAt }) {
	const { span } = usePlace();
	const segments = slices.flatMap((node) => node.segments);
	const whole = {
		from: Math.min(...segments.map(({ from }) => from)),
		to: Math.max(...segments.map(({ to }) => to))
	};
	const isShown = useMoving(({ window, at }) => isInside(whole, window, at));
	return import_jsx_runtime.jsxs("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: [isShown ? import_jsx_runtime.jsx("i", {
			className: "tl-bar tl-hairline",
			style: span(whole)
		}) : null, completedAt === null ? null : import_jsx_runtime.jsx(Diamond, { time: completedAt })]
	});
}
function TaskLane({ task, mode, planColor }) {
	const span = spanOf(task);
	const phase = phaseOf(task);
	const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: span === null ? null : import_jsx_runtime.jsx(Bar, {
			piece: {
				...span,
				phase,
				cap,
				color: taskColor(task, mode, planColor),
				look: phase === "failed" ? "low" : "solid",
				isFirst: true,
				isLast: true,
				since: span.from
			},
			size: "thin"
		})
	});
}
function BlipLane({ tasks, mode }) {
	return import_jsx_runtime.jsx("div", {
		"aria-hidden": "true",
		className: "tl-lane",
		children: tasks.map((task) => import_jsx_runtime.jsx(Blip, {
			mode,
			task
		}, task.id))
	});
}
function Blip({ task, mode }) {
	const { span: place } = usePlace();
	const span = spanOf(task);
	const isShown = useMoving(({ window, at }) => span !== null && isInside(span, window, at));
	if (span === null || !isShown) return null;
	const cap = !isRunning(task) ? null : task.quietSince === null ? "live" : "quiet";
	return import_jsx_runtime.jsx("i", {
		className: "tl-bar tl-blip",
		"data-cap": cap,
		"data-kind": isSession(task) ? "session" : "task",
		style: {
			"--c": taskColor(task, mode, UNKNOWN_COLOR),
			...place(span)
		}
	});
}
// client/timeline/rows.tsx
var Rows = import_react.memo(function Rows({ shown, opened, selected, color, zone, layout, planColors }) {
	const { others, plans } = shown;
	const colorOf = (plan) => planColors.get(plan) ?? "var(--color-dim)";
	const group = others === null ? null : import_jsx_runtime.jsx(OthersGroup, {
		isOpen: opened["sessions"] ?? others.running > 0,
		mode: color,
		others,
		selected,
		zone
	}, "others");
	const isFirst = others !== null && others.running > 0;
	const sliceRows = (nodes, isFlat) => nodes.map((node) => import_jsx_runtime.jsx(SliceRow, {
		isFlat,
		isOpen: opened[`slice:${node.slice.ref}`] ?? isOpenAtFirst(node),
		isSelected: nameIn(selected, "slice") === node.slice.ref,
		mode: color,
		node,
		planColor: colorOf(node.slice.plan),
		selectedTask: node.tasks.find(({ id }) => id === nameIn(selected, "task"))?.id ?? null,
		zone
	}, node.slice.ref));
	return import_jsx_runtime.jsxs("ul", {
		"aria-label": layout === "flat" ? "Slices" : "Plans",
		className: "relative",
		children: [
			isFirst ? group : null,
			layout === "flat" ? sliceRows(flatSlices(shown), true) : plans.map((plan) => import_jsx_runtime.jsx(PlanGroup, {
				isOpen: opened[`plan:${plan.node.name}`] ?? true,
				isSelected: nameIn(selected, "plan") === plan.node.name,
				mode: color,
				plan,
				planColor: colorOf(plan.node.name),
				children: sliceRows(plan.slices, false)
			}, plan.node.name)),
			isFirst ? null : group
		]
	});
});
function isOpenAtFirst({ slice, tasks, isRunning: runs }) {
	return runs && showsTasks(slice, tasks);
}
function openable({ plans, others }) {
	return [...plans.flatMap(({ node, slices }) => [`plan:${node.name}`, ...slices.filter(({ tasks }) => tasks.length > 0).map(({ slice }) => `slice:${slice.ref}`)]), ...others === null ? [] : ["sessions"]];
}
function rowWith(task, { plans, others }) {
	const isIt = ({ id }) => id === task;
	if (others?.tasks.some(isIt) === true) return "sessions";
	const node = plans.flatMap(({ slices }) => slices).find(({ tasks }) => tasks.some(isIt));
	return node === void 0 ? null : `slice:${node.slice.ref}`;
}
function Row({ item, isSelected, title, below, mark = null, depth, look, toggle = null, lane, status, children = null }) {
	const id = import_react.useId();
	const isTask = look === "task";
	return import_jsx_runtime.jsxs("div", {
		className: "tl-grid tl-row",
		"data-look": look,
		"data-selected": isSelected,
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex min-w-0 items-center gap-2",
				style: { paddingLeft: `${String(depth * 1.25)}rem` },
				children: [
					toggle === null ? import_jsx_runtime.jsx("span", { className: "w-5 flex-none" }) : import_jsx_runtime.jsx("button", {
						"aria-controls": toggle.isOpen ? toggle.controls : void 0,
						"aria-expanded": toggle.isOpen,
						"aria-label": toggle.name,
						className: "tl-chevron",
						"data-toggle": item,
						type: "button",
						children: import_jsx_runtime.jsx("svg", {
							"aria-hidden": "true",
							viewBox: "0 0 10 10",
							children: import_jsx_runtime.jsx("path", { d: "M3.5 1.5 7 5 3.5 8.5" })
						})
					}),
					mark,
					import_jsx_runtime.jsxs("div", {
						className: isTask ? "flex min-w-0 items-baseline gap-1.5" : "min-w-0 flex-1",
						children: [import_jsx_runtime.jsx("button", {
							"aria-describedby": `${id}-status`,
							"aria-pressed": isSelected,
							className: "tl-select",
							"data-select": item,
							title,
							type: "button",
							children: title
						}), import_jsx_runtime.jsx("div", {
							className: "truncate text-2xs text-dim",
							children: below
						})]
					})
				]
			}),
			lane,
			import_jsx_runtime.jsx("div", {
				className: "flex min-w-0 flex-col items-end gap-0.5 pr-0.5 text-right",
				id: `${id}-status`,
				children: status
			}),
			children
		]
	});
}
function PlanGroup({ plan: { node, slices }, isOpen, isSelected, mode, planColor, children }) {
	const id = import_react.useId();
	const { plan, name, isComplete, completedAt, merged } = node;
	const total = node.slices.length;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				activeSlices(node),
				" active · ",
				total,
				" ",
				total === 1 ? "slice" : "slices",
				isOpen ? null : import_jsx_runtime.jsx(LeftOut, { slices })
			] }),
			depth: 0,
			isSelected,
			item: `plan:${name}`,
			lane: isOpen ? import_jsx_runtime.jsx(PlanLine, {
				completedAt,
				slices
			}) : import_jsx_runtime.jsx(PlanPreview, {
				completedAt,
				mode,
				planColor,
				slices
			}),
			look: "plan",
			status: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Pips, { slices: node.slices }), import_jsx_runtime.jsxs("span", {
				className: "text-2xs text-dim",
				children: [
					isComplete ? "Complete · " : "",
					merged,
					"/",
					total,
					" merged"
				]
			})] }),
			title: plan.title,
			toggle: {
				name: `Slices of ${plan.title}`,
				isOpen,
				controls: id
			}
		}), isOpen ? import_jsx_runtime.jsx("ul", {
			"aria-label": `Slices of ${plan.title}`,
			id,
			children
		}) : null]
	});
}
function LeftOut({ slices }) {
	const left = useMoving(({ window, at }) => previewLanes(slices, window, at).left);
	return left === 0 ? null : ` · ${String(left)} more not drawn`;
}
var STAGE_COLORS = {
	...PHASE_COLORS,
	"not-started": UNKNOWN_COLOR,
	closed: UNKNOWN_COLOR
};
function Pips({ slices }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "flex flex-wrap justify-end gap-[2.5px]",
		children: slices.map((node) => import_jsx_runtime.jsx("i", {
			className: "tl-pip",
			"data-stage": node.stage,
			style: { "--c": STAGE_COLORS[node.stage] },
			title: `${node.slice.id}: ${stageWord(node)}`
		}, node.slice.ref))
	});
}
function Ring({ stage }) {
	return import_jsx_runtime.jsx("span", {
		"aria-hidden": "true",
		className: "inline-flex flex-none",
		"data-ring": stage,
		children: stage !== "failed" && stage !== "closed" && stage !== "in-progress" ? import_jsx_runtime.jsx(StageMark, { stage }) : import_jsx_runtime.jsx("i", {
			className: "size-3.25 rounded-full border-[1.5px]",
			style: { borderColor: STAGE_COLORS[stage] }
		})
	});
}
var SliceRow = import_react.memo(function SliceRow({ node, isFlat, isOpen, isSelected, selectedTask, mode, planColor, zone }) {
	const id = import_react.useId();
	const { slice, stage, tasks } = node;
	const depth = isFlat ? 0 : 1;
	const isShown = isOpen && tasks.length > 0;
	return import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsx(Row, {
		below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "font-mono text-sub",
				children: isFlat ? slice.ref : `#${slice.id}`
			}),
			tasks.length === 0 ? null : ` · ${String(tasks.length)} ${tasks.length === 1 ? "task" : "tasks"}`,
			import_jsx_runtime.jsx(Alarm, { node })
		] }),
		depth,
		isSelected,
		item: `slice:${slice.ref}`,
		lane: import_jsx_runtime.jsx(SliceLane, {
			mode,
			node,
			planColor
		}),
		look: "slice",
		mark: import_jsx_runtime.jsx(Ring, { stage }),
		status: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
			className: "text-2xs font-semibold",
			style: { color: STAGE_COLORS[stage] },
			children: stageWord(node)
		}), import_jsx_runtime.jsx(Detail, { node })] }),
		title: slice.title,
		toggle: tasks.length === 0 ? null : {
			name: `Tasks of ${slice.title}`,
			isOpen,
			controls: id
		},
		children: import_jsx_runtime.jsx("span", {
			className: "sr-only",
			children: phasesInWords(node, zone)
		})
	}), isShown ? import_jsx_runtime.jsx("ul", {
		"aria-label": `Tasks of ${slice.title}`,
		id,
		children: tasks.map((task) => import_jsx_runtime.jsx(TaskRow, {
			depth: isFlat ? 1 : 2,
			isSelected: task.id === selectedTask,
			mode,
			planColor,
			sliceTitle: slice.title,
			task
		}, task.id))
	}) : null] });
});
function Detail({ node }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: useMoving(({ at }) => statusDetail(node, at))
	});
}
function Alarm({ node }) {
	const words = useMoving(({ at }) => quietWords(node.tasks, at) ?? (node.stage === "waiting" && isLongWait(node.segments, at) ? "a long wait" : null));
	return words === null ? null : import_jsx_runtime.jsxs("span", {
		className: "font-semibold text-amber",
		children: [" · ", words]
	});
}
var TaskRow = import_react.memo(function TaskRow({ task, sliceTitle, depth, isSelected, mode, planColor }) {
	const model = task.model === null ? null : modelName(task.model);
	const isNamed = task.title !== sliceTitle;
	return import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Row, {
		below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [[model, isNamed ? task.role : null].filter((part) => part !== null).join(" · "), import_jsx_runtime.jsx(TaskAlarm, { task })] }),
		depth,
		isSelected,
		item: `task:${task.id}`,
		lane: import_jsx_runtime.jsx(TaskLane, {
			mode,
			planColor,
			task
		}),
		look: "task",
		mark: import_jsx_runtime.jsx(ProviderMark, { provider: providerOf(task) }),
		status: import_jsx_runtime.jsx(TaskDetail, { task }),
		title: isNamed ? task.title : task.role
	}) });
});
function TaskDetail({ task }) {
	return import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: useMoving(({ at }) => taskStatus(task, at))
	});
}
function TaskAlarm({ task }) {
	const words = useMoving(({ at }) => quietWords([task], at));
	return words === null ? null : import_jsx_runtime.jsxs("span", {
		className: "font-semibold text-amber",
		children: [" · ", words]
	});
}
function OthersGroup({ others, isOpen, selected, mode }) {
	const id = import_react.useId();
	const { tasks, sessions, unlinked, running } = others;
	return import_jsx_runtime.jsxs("li", {
		className: "tl-group",
		children: [import_jsx_runtime.jsx(Row, {
			below: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				sessions,
				" ",
				sessions === 1 ? "session" : "sessions",
				unlinked === 0 ? null : ` · ${String(unlinked)} unlinked`
			] }),
			depth: 0,
			isSelected: selected === "sessions",
			item: "sessions",
			lane: import_jsx_runtime.jsx(BlipLane, {
				mode,
				tasks
			}),
			look: "plan",
			status: running > 0 ? import_jsx_runtime.jsxs("span", {
				className: "text-2xs font-semibold text-mint",
				children: ["Active · ", running]
			}) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
				className: "text-2xs font-semibold text-dim",
				children: "Idle"
			}), import_jsx_runtime.jsx(LastUse, { at: others.lastAt })] }),
			title: "Ad-hoc sessions",
			toggle: {
				name: "Ad-hoc sessions and tasks",
				isOpen,
				controls: id
			}
		}), isOpen ? import_jsx_runtime.jsx("ul", {
			"aria-label": "Ad-hoc sessions and tasks",
			id,
			children: import_jsx_runtime.jsx(TaskRows, {
				depth: 1,
				mode,
				selected,
				tasks
			})
		}) : null]
	});
}
function LastUse({ at: last }) {
	const words = useMoving(({ at }) => last === null ? null : `last ${duration(at - last)} ago`);
	return words === null ? null : import_jsx_runtime.jsx("span", {
		className: "font-mono text-2xs text-dim",
		children: words
	});
}
function TaskRows({ tasks, depth, mode, selected }) {
	return tasks.map((task) => import_jsx_runtime.jsx(TaskRow, {
		depth,
		isSelected: nameIn(selected, "task") === task.id,
		mode,
		planColor: UNKNOWN_COLOR,
		sliceTitle: null,
		task
	}, task.id));
}
var TasksOnly = import_react.memo(function TasksOnly({ tasks, mode, selected }) {
	const running = tasks.filter(isRunning);
	const earlier = tasks.filter((task) => !isRunning(task));
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [running.length === 0 ? import_jsx_runtime.jsx("p", {
		className: "relative px-3 py-3 text-sub",
		children: "Nothing runs right now."
	}) : import_jsx_runtime.jsx("ul", {
		"aria-label": "Running",
		className: "relative",
		children: import_jsx_runtime.jsx(TaskRows, {
			depth: 0,
			mode,
			selected,
			tasks: running
		})
	}), earlier.length === 0 ? null : import_jsx_runtime.jsxs("details", {
		className: "relative border-t border-edge",
		open: earlier.some(({ id }) => id === nameIn(selected, "task")) || void 0,
		children: [import_jsx_runtime.jsxs("summary", {
			className: "px-3 py-2 font-medium text-sub hover:text-ink",
			children: [
				"Earlier (",
				earlier.length,
				")"
			]
		}), import_jsx_runtime.jsx("ul", {
			"aria-label": "Earlier",
			children: import_jsx_runtime.jsx(TaskRows, {
				depth: 0,
				mode,
				selected,
				tasks: earlier
			})
		})]
	})] });
});
// client/timeline/toolbar.tsx
var RANGES = [
	{
		value: "30m",
		label: "30m"
	},
	{
		value: "2h",
		label: "2h"
	},
	{
		value: "6h",
		label: "6h"
	},
	{
		value: "24h",
		label: "24h"
	},
	{
		value: "all",
		label: "All"
	}
];
var ZONES = [{
	value: "local",
	label: "Local"
}, {
	value: "utc",
	label: "UTC"
}];
var LAYOUTS = [{
	value: "plans",
	label: "By plan"
}, {
	value: "flat",
	label: "Flat"
}];
var COLORS = [
	{
		value: "status",
		label: "Status"
	},
	{
		value: "model",
		label: "Model"
	},
	{
		value: "plan",
		label: "Plan"
	}
];
function Toolbar({ view, onChange, onPan, merged, legend, notice }) {
	const { range, custom, zone, layout, color, showsMerged } = view;
	const isLive = custom === null;
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2 px-3 pt-2.5 pb-2",
			children: [
				import_jsx_runtime.jsx(Choice, {
					label: "Range of time",
					options: RANGES,
					value: range,
					onChange: (value) => {
						onChange({
							range: value,
							custom: null
						});
					}
				}),
				import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-0.5",
					children: [
						import_jsx_runtime.jsx(IconButton, {
							icon: "back",
							label: "Earlier",
							onClick: () => {
								onPan(-1);
							}
						}),
						import_jsx_runtime.jsx(Readout, { zone }),
						import_jsx_runtime.jsx(IconButton, {
							"aria-disabled": isLive,
							className: "aria-disabled:opacity-40",
							icon: "forward",
							label: "Later",
							onClick: () => {
								if (!isLive) onPan(1);
							}
						})
					]
				}),
				import_jsx_runtime.jsx(Choice, {
					label: "Time zone",
					options: ZONES,
					value: zone,
					onChange: (value) => {
						onChange({ zone: value });
					}
				}),
				import_jsx_runtime.jsx(LivePill, {
					isLive,
					onPress: () => {
						onChange({ custom: null });
					}
				}),
				merged === null ? null : import_jsx_runtime.jsxs("div", {
					className: "ml-auto flex flex-wrap items-center gap-2",
					children: [import_jsx_runtime.jsx(Choice, {
						label: "Order",
						options: LAYOUTS,
						value: layout,
						onChange: (value) => {
							onChange({ layout: value });
						}
					}), import_jsx_runtime.jsxs("button", {
						"aria-pressed": showsMerged,
						className: "group inline-flex min-h-7.5 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-sub hover:border-edge-strong hover:text-ink\n                aria-pressed:border-merged/40 aria-pressed:bg-merged/12 aria-pressed:text-merged",
						type: "button",
						onClick: () => {
							onChange({ showsMerged: !showsMerged });
						},
						children: [
							import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: "size-2 rotate-45 rounded-[1.5px] border-[1.5px] border-merged group-aria-pressed:bg-merged"
							}),
							"Merged ",
							import_jsx_runtime.jsx("span", {
								className: "font-mono text-2xs font-semibold",
								children: merged
							})
						]
					})]
				})
			]
		}),
		import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 pb-2 text-2xs text-sub",
			children: [
				import_jsx_runtime.jsx("span", {
					"aria-hidden": "true",
					className: "label",
					children: "Color"
				}),
				import_jsx_runtime.jsx(Choice, {
					label: "Color",
					options: merged === null ? COLORS.slice(0, 2) : COLORS,
					value: color,
					onChange: (value) => {
						onChange({ color: value });
					}
				}),
				import_jsx_runtime.jsx("ul", {
					"aria-label": "Legend",
					className: "flex flex-wrap items-center gap-x-3.5 gap-y-1",
					children: legend.map(({ name, color: fill, look }) => import_jsx_runtime.jsxs("li", {
						className: "inline-flex items-center gap-1.5",
						children: [import_jsx_runtime.jsx("i", {
							"aria-hidden": "true",
							className: "tl-swatch",
							"data-look": look,
							style: { "--c": fill }
						}), import_jsx_runtime.jsx("span", {
							className: "max-w-44 truncate",
							children: name
						})]
					}, `${look} ${name}`))
				})
			]
		}),
		notice === null ? null : import_jsx_runtime.jsx("p", {
			className: "px-3 pb-2 text-2xs text-sub",
			children: notice
		})
	] });
}
function Readout({ zone }) {
	const words = useMoving(({ window, now }) => windowWords(window, now, zone));
	const isLive = useMoving(({ window }) => window.isLive);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("span", {
		className: "px-1 font-mono text-xs",
		"data-readout": "",
		children: words
	}), import_jsx_runtime.jsx("span", {
		className: "sr-only",
		role: "status",
		children: isLive ? "" : words
	})] });
}
function LivePill({ isLive, onPress }) {
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs("button", {
		"aria-pressed": isLive,
		className: `inline-flex min-h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${!isConnected ? "border-edge bg-panel text-sub" : isLive ? "border-mint/30 bg-mint/10 text-mint" : "border-edge text-sub hover:text-ink"}`,
		title: isConnected ? "Follow now" : "The bars stopped at the last update",
		type: "button",
		onClick: onPress,
		children: [import_jsx_runtime.jsx(LiveDot, { isLive: isLive && isConnected }), isConnected ? "Live" : "Paused"]
	});
}
function OpenAll({ onOpen, children }) {
	const look = "inline-grid size-5.5 place-items-center rounded-md text-sub hover:bg-hover hover:text-ink";
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		import_jsx_runtime.jsx("span", {
			className: "label",
			children
		}),
		import_jsx_runtime.jsx("button", {
			"aria-label": "Open all rows",
			className: look,
			title: "Open all rows",
			type: "button",
			onClick: () => {
				onOpen(true);
			},
			children: import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: "size-3.5 fill-none stroke-current stroke-[1.6]",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				viewBox: "0 0 14 14",
				children: import_jsx_runtime.jsx("path", { d: "M4 5.5 7 2.5l3 3M4 8.5l3 3 3-3" })
			})
		}),
		import_jsx_runtime.jsx("button", {
			"aria-label": "Close all rows",
			className: look,
			title: "Close all rows",
			type: "button",
			onClick: () => {
				onOpen(false);
			},
			children: import_jsx_runtime.jsx("svg", {
				"aria-hidden": "true",
				className: "size-3.5 fill-none stroke-current stroke-[1.6]",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				viewBox: "0 0 14 14",
				children: import_jsx_runtime.jsx("path", { d: "M4 2.5l3 3 3-3M4 11.5l3-3 3 3" })
			})
		})
	] });
}
// client/timeline/view.ts
var FIRST = {
	range: "30m",
	custom: null,
	zone: "local",
	layout: "plans",
	color: "status",
	showsMerged: false
};
var views = hookstate({});
function useView$1(projectId) {
	return [useHookstate(views).nested(projectId).get({ noproxy: true }) ?? FIRST, (changes) => {
		views.merge((all) => ({ [projectId]: {
			...FIRST,
			...all[projectId],
			...changes
		} }));
	}];
}
// client/timeline/chart.tsx
function Chart({ project, inbox, plan }) {
	const [chosen, setView] = useView$1(project.id);
	const [selected, select] = useSelection();
	const [opened, setOpened] = import_react.useState({});
	const panel = import_react.useRef(null);
	const hasPlans = project.plans.length > 0;
	const view = hasPlans ? chosen : {
		...chosen,
		layout: "plans",
		color: chosen.color === "plan" ? "status" : chosen.color
	};
	const { range, custom, layout, color, zone, showsMerged } = view;
	const timeline = import_react.useMemo(() => timelineOf(project, inbox), [project, inbox]);
	const keep = import_react.useMemo(() => keptBy(selected, project), [selected, project]);
	const shown = import_react.useMemo(() => viewOf(timeline, {
		plan,
		showsMerged,
		keep
	}), [
		timeline,
		plan,
		showsMerged,
		keep
	]);
	const starts = import_react.useMemo(() => earliestIn(project, shown, { plan }), [
		project,
		shown,
		plan
	]);
	const choice = import_react.useMemo(() => ({
		range,
		custom
	}), [range, custom]);
	const work = import_react.useMemo(() => workIn(shown), [shown]);
	const colors = import_react.useMemo(() => planColors(project.plans.map(({ name }) => name)), [project]);
	const legend = import_react.useMemo(() => legendOf(shown, color, colors, providerName), [
		shown,
		color,
		colors
	]);
	const [seen, setSeen] = import_react.useState(null);
	const task = nameIn(selected, "task");
	const row = import_react.useMemo(() => task === null ? null : rowWith(task, shown), [task, shown]);
	const found = row === null ? null : task;
	if (found !== seen) {
		setSeen(found);
		if (row !== null) setOpened((all) => ({
			...all,
			[row]: true
		}));
	}
	const press = ({ target }) => {
		if (!(target instanceof Element)) return;
		const button = target.closest("[data-select], [data-toggle]") ?? target.closest(".tl-row")?.querySelector("[data-select]") ?? null;
		const item = button?.getAttribute("data-select") ?? null;
		const row = button?.getAttribute("data-toggle") ?? null;
		if (row !== null) setOpened((all) => ({
			...all,
			[row]: button?.getAttribute("aria-expanded") !== "true"
		}));
		if (item !== null && isSelection(item)) select(item === selected ? null : item);
	};
	const isEmpty = layout === "flat" ? flatSlices(shown).length === 0 : shown.plans.length === 0;
	return import_jsx_runtime.jsx(MovingWindow, {
		choice,
		starts,
		children: import_jsx_runtime.jsxs("section", {
			ref: panel,
			"aria-label": "Timeline",
			className: "rounded-xl border border-edge bg-surface",
			onClick: press,
			children: [
				import_jsx_runtime.jsx(DragToZoom, {
					isZoomed: custom !== null,
					panel,
					onZoom: (window) => {
						setView({ custom: window });
					}
				}),
				import_jsx_runtime.jsxs("div", {
					className: "tl-head",
					children: [
						import_jsx_runtime.jsx(TimeToolbar, {
							legend,
							merged: hasPlans ? shown.mergedSlices : null,
							starts,
							view,
							onChange: setView
						}),
						import_jsx_runtime.jsx(Navigator, {
							work,
							...runningNow(project, plan)
						}),
						import_jsx_runtime.jsx(Axis, {
							milestones: project.milestones,
							plan,
							selected,
							zone,
							children: hasPlans ? import_jsx_runtime.jsx(OpenAll, {
								onOpen: (isOpen) => {
									setOpened(Object.fromEntries(openable(shown).map((name) => [name, isOpen])));
								},
								children: "Work"
							}) : import_jsx_runtime.jsx("span", {
								className: "label",
								children: "Tasks"
							})
						})
					]
				}),
				import_jsx_runtime.jsxs("div", {
					className: "relative pb-1.5 select-none",
					"data-rows": "",
					"data-track": "",
					children: [
						import_jsx_runtime.jsx(GridLayer, {
							panel,
							zone
						}),
						hasPlans && isEmpty ? import_jsx_runtime.jsx(NothingShown, {
							mergedSlices: shown.mergedSlices,
							showsMerged,
							onShowMerged: () => {
								setView({ showsMerged: true });
							}
						}) : null,
						hasPlans ? import_jsx_runtime.jsx(Rows, {
							color,
							layout,
							opened,
							planColors: colors,
							selected,
							shown,
							zone
						}) : import_jsx_runtime.jsx(TasksOnly, {
							mode: color,
							selected,
							tasks: shown.others?.tasks ?? []
						})
					]
				})
			]
		})
	});
}
function keptBy(selected, { slices, tasks }) {
	const plan = nameIn(selected, "plan");
	if (plan !== null) return {
		plan,
		slice: null
	};
	const ref = nameIn(selected, "slice") ?? tasks.find(({ id }) => id === nameIn(selected, "task"))?.sliceRef ?? null;
	return ref === null ? null : {
		plan: slices.find((slice) => slice.ref === ref)?.plan ?? null,
		slice: ref
	};
}
function DragToZoom({ panel, isZoomed, onZoom }) {
	useDragToZoom(panel, isZoomed, onZoom);
	return null;
}
function TimeToolbar({ starts, ...rest }) {
	const momentNow = useMomentNow();
	const notice = useMoving(({ window }) => window.notice);
	const { view, onChange } = rest;
	return import_jsx_runtime.jsx(Toolbar, {
		...rest,
		notice,
		onPan: (direction) => {
			onChange({ custom: panned(view, momentNow().now, starts, direction) });
		}
	});
}
function NothingShown({ mergedSlices, showsMerged, onShowMerged }) {
	const isHidden = !showsMerged && mergedSlices > 0;
	return import_jsx_runtime.jsxs("div", {
		className: "relative flex flex-col items-center gap-2 px-4 py-8 text-center text-sub select-text",
		children: [import_jsx_runtime.jsx("p", { children: isHidden ? `Nothing is open here. ${String(mergedSlices)} merged ${mergedSlices === 1 ? "slice is" : "slices are"} hidden.` : "No slice was started yet." }), isHidden ? import_jsx_runtime.jsx(Button, {
			onClick: onShowMerged,
			children: "Show what merged"
		}) : null]
	});
}
// client/timeline/index.tsx
function TimelineScreen() {
	if (!useIsPhone()) return import_jsx_runtime.jsx(Screen, {
		title: "Timeline",
		children: import_jsx_runtime.jsx(DesktopTimeline, {})
	});
	return import_jsx_runtime.jsx(Screen, {
		title: "Running",
		top: import_jsx_runtime.jsx(RunningTabs, { current: "/timeline" }),
		children: import_jsx_runtime.jsx(EmptyState, {
			icon: "clock",
			title: "The Timeline is not here yet",
			children: "You will see here when each slice was planned, built, reviewed and merged."
		})
	});
}
function DesktopTimeline() {
	const { project: id, plan } = useParameters();
	const section = useProject(id);
	const inbox = useInbox()?.data ?? null;
	if (id === null) return import_jsx_runtime.jsx(ProjectList, {});
	if (section === null) return import_jsx_runtime.jsx(Loading, { children: "Loading the Timeline" });
	const { data: project, stale } = section;
	if (project.state === "unavailable") return import_jsx_runtime.jsxs(ErrorState, {
		title: `${project.name} could not be read`,
		children: [project.reason === "no-answer" ? "Reading it took too long." : "Its files are not in a form that the dashboard knows.", " The dashboard tries again by itself, and nothing was changed."]
	});
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [stale === null ? null : import_jsx_runtime.jsx(StaleLine, { stale }), import_jsx_runtime.jsx(ProjectTimeline, {
		inbox,
		plan,
		project
	}, project.id)] });
}
function ProjectTimeline({ project, plan, inbox }) {
	if (plan !== null && !project.plans.some(({ name }) => name === plan)) return import_jsx_runtime.jsx(PlanElsewhere, {
		plan,
		project
	});
	if (project.plans.length === 0 && project.tasks.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		icon: "clock",
		title: "Nothing happened here yet",
		children: "A slice appears when someone authorizes or starts it, and a task when an agent reports it."
	});
	return import_jsx_runtime.jsx(Chart, {
		inbox,
		plan,
		project
	});
}
function PlanElsewhere({ project: { id, planVersions }, plan }) {
	const version = findVersion(planVersions, plan, null);
	const action = import_jsx_runtime.jsx(Link, {
		className: buttonClass(),
		to: linkTo("/timeline", { project: id }),
		children: "Show all plans"
	});
	return version === void 0 ? import_jsx_runtime.jsx(EmptyState, {
		action,
		icon: "warning",
		title: "This plan is not in the project",
		children: "It was renamed or removed, or the link is wrong."
	}) : import_jsx_runtime.jsx(EmptyState, {
		action,
		icon: "clock",
		title: `${version.title} is not on the default branch yet`,
		children: "Its slices get a Timeline when the plan merges."
	});
}
function ProjectList() {
	const projects = useOverview()?.data.projects ?? [];
	if (projects.length === 0) return import_jsx_runtime.jsx(EmptyState, {
		icon: "clock",
		title: "No projects yet",
		children: "A project that you add to the dashboard gets a Timeline here."
	});
	return import_jsx_runtime.jsx(EmptyState, {
		action: import_jsx_runtime.jsx("ul", {
			"aria-label": "Projects",
			className: "flex flex-wrap justify-center gap-2",
			children: projects.map(({ id, name }) => import_jsx_runtime.jsx("li", { children: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/timeline", { project: id }),
				children: name
			}) }, id))
		}),
		icon: "clock",
		title: "Choose a project",
		children: "The Timeline shows one project at a time."
	});
}
var REASONS = {
	timeout: "reading it takes too long",
	crash: "reading it stopped",
	error: "reading it failed"
};
function StaleLine({ stale }) {
	const now = useNow();
	return import_jsx_runtime.jsxs("p", {
		className: "mb-2 text-xs text-amber",
		role: "status",
		children: [
			"This project has been out of date since ",
			clockTime(Date.parse(stale.since), now),
			", because ",
			REASONS[stale.reason],
			"."
		]
	});
}
function SliceScreen() {
	const { project: id, slice } = useParameters();
	const project = useProject(id)?.data;
	const found = project?.state === "available" ? project.slices.find(({ ref }) => ref === slice) : void 0;
	return import_jsx_runtime.jsx(Screen, {
		place: project?.name ?? null,
		title: found === void 0 ? "Slice" : `Slice ${found.id}`,
		children: import_jsx_runtime.jsxs(EmptyState, {
			icon: "clock",
			title: "Slices are not here yet",
			children: [
				"You will see the phases and tasks of ",
				found?.title ?? "a slice",
				" here."
			]
		})
	});
}
// client/shell/counts.ts
function runningCount(overview) {
	if (overview === null) return {
		text: "–",
		words: "Running tasks not known yet",
		isSome: false
	};
	const { coverage, verified } = overview.data.activeCount;
	return coverage === "complete" || overview.data.projects.length === 0 ? {
		text: String(verified),
		words: `${String(verified)} running`,
		isSome: verified > 0
	} : {
		text: `${String(verified)}+`,
		words: `At least ${String(verified)} running`,
		isSome: verified > 0
	};
}
// client/shell/desktop-bar.tsx
var VIEWS = [
	["/plan", "Plan"],
	["/list", "List"],
	["/board", "Board"],
	["/graph", "Graph"],
	["/timeline", "Timeline"]
];
function DesktopBar() {
	const path = usePath();
	const server = useServer();
	const { project, plan, worktree, slice, show, status, item } = useParameters();
	const place = {
		project,
		plan,
		worktree,
		slice,
		show,
		status
	};
	return import_jsx_runtime.jsxs("header", {
		className: "flex min-h-11.5 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-edge bg-surface px-3.5 py-1.5 compact:gap-x-2",
		children: [
			import_jsx_runtime.jsx("button", {
				className: "sr-only focus:not-sr-only focus:rounded-lg focus:bg-mint focus:px-3 focus:py-1.5 focus:font-semibold focus:text-on-fill",
				type: "button",
				onClick: () => {
					document.querySelector("h1")?.focus();
				},
				children: "Skip to the content"
			}),
			import_jsx_runtime.jsxs(Link, {
				className: "inline-flex min-h-7.5 items-center gap-1.5 text-sm font-bold tracking-tight",
				to: "/plans",
				children: ["Upshot", server === null ? null : import_jsx_runtime.jsxs("span", {
					className: "rounded-full border border-edge px-1.5 font-mono text-2xs font-semibold text-dim compact:hidden",
					children: ["v", server.data.version.replace(/-.*/, "")]
				})]
			}),
			import_jsx_runtime.jsxs("nav", {
				"aria-label": "Project and plan",
				className: "flex min-w-0 items-center gap-1",
				children: [
					import_jsx_runtime.jsx(ProjectPicker, {}),
					import_jsx_runtime.jsx("span", {
						"aria-hidden": "true",
						className: "text-dim",
						children: "/"
					}),
					import_jsx_runtime.jsx(PlanPicker, {})
				]
			}),
			import_jsx_runtime.jsx(Tabs, {
				label: "Views",
				children: VIEWS.map(([to, name]) => import_jsx_runtime.jsx(Tab, {
					isCurrent: to === path,
					to: linkTo(to, {
						...place,
						item: to === "/timeline" ? item : null
					}),
					children: name
				}, to))
			}),
			import_jsx_runtime.jsxs("div", {
				className: "ml-auto flex flex-wrap items-center gap-2 compact:gap-1",
				children: [
					import_jsx_runtime.jsx(NeedsYouLink, { isCurrent: path === "/needs-you" }),
					import_jsx_runtime.jsx(Running, {}),
					import_jsx_runtime.jsx(Capacity, {}),
					import_jsx_runtime.jsx(ConnectionButton, {}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/insights" ? "page" : void 0,
						"aria-label": "Insights",
						className: iconButtonClass,
						title: "Insights",
						to: "/insights",
						children: import_jsx_runtime.jsx(Icon, { name: "insights" })
					}),
					import_jsx_runtime.jsx(Link, {
						"aria-current": path === "/settings" ? "page" : void 0,
						"aria-label": "Settings",
						className: iconButtonClass,
						title: "Settings",
						to: "/settings",
						children: import_jsx_runtime.jsx(Icon, { name: "settings" })
					})
				]
			})
		]
	});
}
var bare = "inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-2.25 text-sub compact:gap-1 compact:px-1.5 hover:border-edge hover:bg-hover hover:text-ink aria-expanded:border-edge aria-expanded:bg-hover aria-expanded:text-ink";
var picker = "inline-flex min-h-7.5 min-w-0 items-center gap-1 rounded-lg border border-transparent px-1.5 font-semibold hover:border-edge hover:bg-hover aria-expanded:border-edge aria-expanded:bg-hover";
var choice = "flex min-h-8 items-center gap-2 rounded-lg px-2 text-compact text-sub hover:bg-hover hover:text-ink aria-[current=true]:bg-mint/10 aria-[current=true]:font-semibold aria-[current=true]:text-mint";
function ProjectPicker() {
	const overview = useOverview();
	const view = useView();
	const { project } = useParameters();
	const projects = overview?.data.projects ?? [];
	const name = projects.find(({ id }) => id === project)?.name ?? "All projects";
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "label compact:sr-only",
				children: "Project"
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "max-w-56 truncate compact:max-w-40",
				children: name
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 text-dim",
				name: "down"
			})
		] }),
		buttonClass: picker,
		label: "Choose a project",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": project === null ? "true" : void 0,
			className: choice,
			to: "/plans",
			children: "All projects"
		}), projects.map(({ id, name: one }) => import_jsx_runtime.jsx(Link, {
			"aria-current": id === project ? "true" : void 0,
			className: choice,
			to: linkTo(view ?? "/timeline", { project: id }),
			children: one
		}, id))]
	});
}
function PlanPicker() {
	const view = useView();
	const { project: id, plan, worktree, show } = useParameters();
	const project = useProject(id)?.data;
	if (project?.state !== "available" || project.planVersions.length === 0) return import_jsx_runtime.jsx("span", {
		className: "px-1.5 text-dim",
		children: id === null ? "No project chosen" : "No plans"
	});
	const open = findVersion(project.planVersions, plan, worktree);
	const title = open?.title ?? "All plans";
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: "Plan"
			}),
			" ",
			import_jsx_runtime.jsx("span", {
				className: "max-w-72 truncate compact:max-w-44",
				children: title
			}),
			import_jsx_runtime.jsx(Icon, {
				className: "size-3.5 text-dim",
				name: "down"
			})
		] }),
		buttonClass: picker,
		label: "Choose a plan",
		children: [import_jsx_runtime.jsx(Link, {
			"aria-current": plan === null ? "true" : void 0,
			className: choice,
			to: linkTo(view ?? "/timeline", {
				project: id,
				show
			}),
			children: "All plans"
		}), project.planVersions.map((version) => {
			const { source } = version;
			const worktreeId = source.kind === "default" ? null : source.id;
			return import_jsx_runtime.jsxs(Link, {
				"aria-current": version === open ? "true" : void 0,
				className: choice,
				to: linkTo(view ?? "/plan", {
					project: id,
					plan: version.plan,
					worktree: worktreeId,
					show
				}),
				children: [import_jsx_runtime.jsx("span", {
					className: "min-w-0 flex-1",
					children: version.title
				}), source.kind === "default" ? null : import_jsx_runtime.jsx("span", {
					className: "max-w-32 truncate font-mono text-2xs font-normal text-dim",
					children: source.branch ?? "another worktree"
				})]
			}, `${version.plan} ${worktreeId ?? ""}`);
		})]
	});
}
function useView() {
	const path = usePath();
	return VIEWS.find(([view]) => view === path)?.[0] ?? null;
}
function NeedsYouLink({ isCurrent }) {
	const inbox = useInbox();
	const projects = useProjects();
	const count = inbox === null ? null : needsYou(inbox.data, projects).count;
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isCurrent ? "page" : void 0,
		className: `inline-flex min-h-7.5 items-center gap-1.75 whitespace-nowrap rounded-lg border px-2.25 font-medium ${count === null || count === 0 ? "border-edge text-sub hover:text-ink" : "border-amber/50 bg-amber/12 text-amber hover:bg-amber/20"}`,
		to: "/needs-you",
		children: count === 0 ? "Nothing needs you" : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx("span", {
				"aria-hidden": "true",
				className: `size-3 rounded-full border-[1.5px] border-current ${count === null ? "" : "hatched"}`
			}),
			import_jsx_runtime.jsx("b", {
				className: "font-mono font-semibold",
				children: count ?? "–"
			}),
			" need you"
		] })
	});
}
function Running() {
	const { text, words, isSome } = runningCount(useOverview());
	const isConnected = useIsConnected();
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
			import_jsx_runtime.jsx(LiveDot, { isLive: isSome && isConnected }),
			import_jsx_runtime.jsx("span", {
				className: "sr-only",
				children: words
			}),
			import_jsx_runtime.jsxs("span", {
				"aria-hidden": "true",
				className: "inline-flex gap-1.75",
				children: [import_jsx_runtime.jsx("b", {
					className: "font-mono font-semibold text-ink",
					children: text
				}), import_jsx_runtime.jsx("span", {
					className: "compact:hidden",
					children: "running"
				})]
			})
		] }),
		buttonClass: bare,
		label: "Running tasks",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Running now"
		}), import_jsx_runtime.jsx(RunningPanel, {})]
	});
}
function Capacity() {
	return import_jsx_runtime.jsxs(Popover, {
		button: import_jsx_runtime.jsx(CapacityMeters, {}),
		buttonClass: bare,
		label: "Capacity",
		children: [import_jsx_runtime.jsx("h2", {
			className: "label",
			children: "Capacity left"
		}), import_jsx_runtime.jsx(CapacityPanel, {})]
	});
}
// client/shell/focus.ts
function useFocusAfterNavigation() {
	const { key } = useLocation();
	const type = useNavigationType();
	const leftBy = import_react.useRef(new Map());
	const last = import_react.useRef(key);
	import_react.useEffect(() => {
		if (last.current === key) return;
		last.current = key;
		if (document.activeElement !== document.body) return;
		const href = type === Action.Pop ? leftBy.current.get(key) : void 0;
		([...document.querySelectorAll("main a")].find((one) => one.getAttribute("href") === href) ?? document.querySelector("h1"))?.focus({ preventScroll: true });
	}, [key, type]);
	return ({ target }) => {
		const href = target instanceof Element ? target.closest("a")?.getAttribute("href") : null;
		if (href != null) leftBy.current.set(key, href);
	};
}
// client/shell/phone-tabs.tsx
function PhoneTabs() {
	const path = usePath();
	const inbox = useInbox();
	const projects = useProjects();
	const running = runningCount(useOverview());
	const quota = useQuota();
	const needs = inbox === null ? 0 : needsYou(inbox.data, projects).count;
	const isUsedUp = quota?.data.pools.some((pool) => bindingWindow(pool)?.remaining === 0) ?? false;
	if (path === null || PARENTS[path] !== null) return null;
	return import_jsx_runtime.jsxs("nav", {
		"aria-label": "Main",
		className: "sticky bottom-0 z-10 grid grid-cols-4 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)]",
		children: [
			import_jsx_runtime.jsx(PhoneTab, {
				badge: needs === 0 ? null : import_jsx_runtime.jsx(Badge, {
					className: "bg-amber",
					children: needs
				}),
				current: path === "/needs-you",
				icon: "inbox",
				name: "Needs you",
				note: needs === 0 ? null : String(needs),
				to: "/needs-you"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: running.isSome ? import_jsx_runtime.jsx(Badge, {
					className: "bg-mint",
					children: running.text
				}) : null,
				current: path === "/running" || path === "/timeline",
				icon: "pulse",
				name: "Running",
				note: running.isSome ? running.text : null,
				to: "/running"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: null,
				current: path === "/plans",
				icon: "document",
				name: "Plans",
				note: null,
				to: "/plans"
			}),
			import_jsx_runtime.jsx(PhoneTab, {
				badge: isUsedUp ? import_jsx_runtime.jsx("span", { className: "absolute -top-1 -right-1 size-2.25 rounded-full bg-rose ring-2 ring-surface" }) : null,
				current: path === "/quota",
				icon: "gauge",
				name: "Quota",
				note: isUsedUp ? "a limit is used up" : null,
				to: "/quota"
			})
		]
	});
}
function PhoneTab({ to, name, icon, current, badge, note }) {
	return import_jsx_runtime.jsxs(Link, {
		"aria-current": current ? "page" : void 0,
		className: "flex min-h-14 flex-col items-center justify-center gap-0.5 text-sub aria-[current=page]:text-mint",
		to,
		children: [import_jsx_runtime.jsxs("span", {
			"aria-hidden": "true",
			className: "relative",
			children: [import_jsx_runtime.jsx(Icon, {
				className: "size-6",
				name: icon
			}), badge]
		}), import_jsx_runtime.jsxs("span", {
			className: "text-xs font-semibold",
			children: [name, note === null ? null : import_jsx_runtime.jsxs("span", {
				className: "sr-only",
				children: [" ", note]
			})]
		})]
	});
}
function Badge({ className, children }) {
	return import_jsx_runtime.jsx("span", {
		className: `absolute -top-1.5 left-3.5 min-w-4.5 rounded-full px-1 text-center font-mono text-2xs/4.5 font-bold text-on-fill ring-2 ring-surface ${className}`,
		children
	});
}
var routes = [{
	path: "/",
	Component: Shell,
	ErrorBoundary: Broken,
	children: [
		{
			index: true,
			Component: FirstScreen
		},
		...Object.entries({
			"/needs-you": NeedsYouScreen,
			"/question": QuestionScreen,
			"/replies": RepliesScreen,
			"/running": RunningScreen,
			"/timeline": TimelineScreen,
			"/plans": PlansScreen,
			"/plan": PlanScreen,
			"/slice": SliceScreen,
			"/list": ListScreen,
			"/board": BoardScreen,
			"/graph": GraphScreen,
			"/quota": QuotaScreen,
			"/insights": InsightsScreen,
			"/settings": SettingsScreen
		}).map(([path, Component]) => ({
			path,
			Component
		})),
		{
			path: "*",
			Component: UnknownAddress
		}
	]
}];
function Shell() {
	const isPhone = useIsPhone();
	const rememberLink = useFocusAfterNavigation();
	return import_jsx_runtime.jsxs("div", {
		className: "flex min-h-dvh flex-col",
		onClickCapture: rememberLink,
		children: [
			isPhone ? null : import_jsx_runtime.jsx(DesktopBar, {}),
			import_jsx_runtime.jsx(Content, {}),
			isPhone ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(PhoneTabs, {}), import_jsx_runtime.jsx(ConnectionSheet, {})] }) : null,
			import_jsx_runtime.jsx(ConnectionStatus, {}),
			import_jsx_runtime.jsx(ScrollRestoration, { storageKey: "upshot.scroll" })
		]
	});
}
function Content() {
	const progress = useProgress();
	const overview = useOverview();
	const { project } = useParameters();
	const { pathname } = useLocation();
	if (pathname === "/") return import_jsx_runtime.jsx(Outlet, {});
	if (progress === "loading") return import_jsx_runtime.jsxs("main", {
		className: "flex-1",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			tabIndex: -1,
			children: "Upshot"
		}), import_jsx_runtime.jsx(Loading, { children: "Loading your projects" })]
	});
	if (progress === "failed") return import_jsx_runtime.jsx(Screen, {
		title: "Upshot",
		children: import_jsx_runtime.jsx(ErrorState, {
			title: "Your projects could not be loaded",
			children: "The dashboard could not read any of them. It tries again by itself, and nothing was changed."
		})
	});
	if (project !== null && overview !== null && !overview.data.projects.some(({ id }) => id === project)) return import_jsx_runtime.jsx(Missing, {
		title: "This project is not on the dashboard",
		children: "It was removed, or the link is wrong."
	});
	return import_jsx_runtime.jsx(Outlet, {});
}
function FirstScreen() {
	return import_jsx_runtime.jsx(Navigate, {
		replace: true,
		to: useIsPhone() ? "/needs-you" : "/plans"
	});
}
function UnknownAddress() {
	return import_jsx_runtime.jsx(Missing, {
		title: "There is nothing at this address",
		children: "The link may be wrong, or from another version."
	});
}
function Missing({ title, children }) {
	return import_jsx_runtime.jsx(Screen, {
		title: "Not found",
		children: import_jsx_runtime.jsx(EmptyState, {
			action: import_jsx_runtime.jsx(Link, {
				className: buttonClass(),
				to: linkTo("/plans"),
				children: "All projects"
			}),
			icon: "warning",
			title,
			children
		})
	});
}
function Broken() {
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto w-full max-w-xl p-4",
		children: [import_jsx_runtime.jsx("h1", {
			className: "sr-only",
			children: "Upshot"
		}), import_jsx_runtime.jsx(ErrorState, {
			title: "This page stopped working",
			onRetry: () => {
				location.reload();
			},
			children: "Your projects are not affected. Load the page again."
		})]
	});
}
// client/main.tsx
startSignIn();
installWorker();
var router = createBrowserRouter(routes);
var root = document.getElementById("root");
if (root === null) throw new Error("The page has no root element.");
import_client.createRoot(root).render(import_jsx_runtime.jsx(import_react.StrictMode, { children: import_jsx_runtime.jsx(SignInGate, { children: import_jsx_runtime.jsx(RouterProvider, { router }) }) }));
