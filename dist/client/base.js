import { n as __toESM } from "./rolldown-runtime.js";
import { C as url, S as union, T as config, _ as record, a as datetime, b as templateLiteral, c as boolean, d as json, f as lazy, g as partialRecord, h as object, i as useHookstate, l as discriminatedUnion, m as number, n as require_jsx_runtime, o as _enum, p as literal, r as hookstate, s as array, u as int, v as strictObject, w as uuid, x as tuple, y as string } from "./vendor.js";
import { r as require_react } from "./react-dom.js";
import { a as useSearchParams, l as useLocation, n as Link, u as useNavigate } from "./router.js";
// client/setup.ts
config({ jitless: true });
// client/page/index.ts
var import_react = __toESM(require_react(), 1);
var listener = fact("upshot-listener");
var PAGE = {
	build: fact("upshot-build"),
	isPhoneListener: listener === "phone" || listener === "receiver",
	supportsTailnet: listener === "pc",
	isReceiver: listener === "receiver" || listener === "receiver-demo",
	isReceiverAdmin: listener === "receiver-admin",
	isReceiverDemo: listener === "receiver-demo"
};
var WORKER = "/sw.js";
async function unsubscribeAlerts() {
	if (!PAGE.isReceiver || PAGE.isReceiverDemo || !("serviceWorker" in navigator)) return;
	try {
		await (await (await navigator.serviceWorker.getRegistration(WORKER))?.pushManager.getSubscription())?.unsubscribe();
	} catch {}
}
var LONGEST_UPDATE = 1e4;
function fact(name) {
	if (typeof document === "undefined") return null;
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
string().max(1024).regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9_.:-]|%[a-fA-F0-9]{2})*$/);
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
	hash: hashSchema,
	textOnDefaultBranch: boolean().optional(),
	project: string().optional()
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
function plainText$1(nodes) {
	return nodes.map((node) => "children" in node ? plainText$1(node.children) : node.type === "break" ? " " : node.text).join("").trim();
}
var planReadSchema = object({
	projectId: hashSchema,
	plan: planNameSchema,
	hash: hashSchema,
	readAt: timeSchema
});
// shared/plan-summary.ts
var summaryDisclosure = "Share default plan keys, slice IDs, states, read times, coverage and an opaque revision. The receiver's paired viewers can see the summary. Compatible receivers also get titles, short excerpts and dependency details by default. Excerpts may be sensitive. Turn off Plan details in Machines to share only the summary. Documents, paths, branches and PR details stay on this PC.";
var key = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
var sliceId = string().regex(/^(?:[a-z0-9][a-z0-9.-]{0,63}|[A-Z][a-z]?)$/);
var slice$2 = strictObject({
	id: sliceId,
	state: sliceStateSchema
});
var plan$1 = strictObject({
	key,
	state: planStateSchema.nullable(),
	slices: array(slice$2).max(512)
});
var summaryPlans = array(plan$1).max(128).refine((rows) => new Set(rows.map((row) => row.key)).size === rows.length && rows.reduce((sum, row) => sum + row.slices.length, 0) <= 512 && rows.every((row) => new Set(row.slices.map((one) => one.id)).size === row.slices.length), "Invalid plan or slice set");
discriminatedUnion("coverage", [strictObject({
	coverage: literal("available"),
	readAt: countSchema,
	revision: hashSchema,
	plans: summaryPlans
}), strictObject({
	coverage: literal("unavailable"),
	readAt: countSchema
})]);
var summaryView = strictObject({
	coverage: _enum([
		"off",
		"unavailable",
		"stale",
		"available",
		"consent-required"
	]),
	source: string().max(64).nullable(),
	lastRead: countSchema.nullable(),
	expiresAt: countSchema.nullable(),
	plans: summaryPlans
});
function summaryPlanRows(summary) {
	return {
		plans: summary.map(({ key, state }) => ({
			name: key,
			title: key,
			state,
			startedAt: null,
			completedAt: null
		})),
		slices: summary.flatMap(({ key, slices }) => slices.map(({ id, state }) => ({
			id,
			state,
			ref: key + "/" + id,
			title: key + "/" + id,
			plan: key,
			anchor: "",
			authorizedOn: null,
			merge: null,
			gates: null,
			dependsOn: [],
			summary: "",
			url: null,
			prs: [],
			ready: false,
			authorizedAt: null,
			startedAt: null,
			mergedAt: null,
			mergePr: null
		})))
	};
}
// shared/machines.ts
var machineSettingsPath = "/api/settings/machines";
var machineMode = _enum([
	"standalone",
	"host",
	"send"
]);
var machineLabel = string().trim().min(1).max(64).regex(/^[^\p{C}]+$/u);
var machineOrigin = string().max(263).regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net:8443$/);
var machineCode = string().regex(/^[\w-]{1,1024}$/);
var machineConsent = "A guessed repository name can be checked against its fingerprint. Upshot shares this machine’s chosen name, the project fingerprint and opaque registration identifiers with the named receiver. Activity includes plan and slice references, roles, states and times, run correlation keys, read health and, if separately enabled, verified local T3 activity. The receiver’s operator, paired browsers and host administrators can see activity. Reports and short-lived completion evidence stay in memory.";
var revision$3 = { revision: hashSchema };
var projectConsent = {
	project: hashSchema,
	fingerprint: hashSchema,
	consentVersion: literal(1),
	...revision$3
};
discriminatedUnion("action", [
	strictObject({
		action: literal("mode"),
		mode: machineMode,
		...revision$3
	}),
	strictObject({
		action: literal("invite"),
		label: machineLabel,
		...revision$3
	}),
	strictObject({
		action: literal("cancel"),
		invitation: uuid()
	}),
	strictObject({
		action: literal("inspect-code"),
		code: machineCode
	}),
	strictObject({
		action: literal("pair"),
		code: machineCode,
		identity: hashSchema,
		label: machineLabel,
		...revision$3
	}),
	strictObject({
		action: literal("inspect-project"),
		project: hashSchema
	}),
	strictObject({
		action: literal("offer"),
		receiver: hashSchema,
		...projectConsent
	}),
	strictObject({
		action: literal("approve"),
		grant: uuid(),
		...projectConsent
	}),
	strictObject({
		action: literal("revoke"),
		id: union([hashSchema, uuid()]),
		...revision$3
	}),
	strictObject({
		action: literal("summary-enable"),
		grant: uuid(),
		consentVersion: literal(1),
		...revision$3
	}),
	strictObject({
		action: literal("summary-revoke"),
		grant: uuid(),
		...revision$3
	})
]);
var invitationInfo = strictObject({
	id: uuid(),
	expiresAt: countSchema
});
var senderSummaryStatus = _enum([
	"update-required",
	"awaiting-selection",
	"selected",
	"offline",
	"off",
	"consent-required",
	"grant-inactive",
	"project-unavailable",
	"summary-unsupported",
	"summary-unavailable",
	"withdrawal-pending"
]);
var machineGrant = strictObject({
	id: uuid(),
	project: string().nullable(),
	fingerprint: hashSchema,
	state: _enum([
		"awaiting-contact",
		"approve-here",
		"receiver-approval",
		"approved",
		"renew-approval",
		"project-unavailable",
		"update-required",
		"revoked"
	]),
	notify: boolean(),
	activity: _enum([
		"idle",
		"active",
		"read-incomplete",
		"awaiting-report"
	]),
	summary: strictObject({
		allowed: boolean(),
		status: senderSummaryStatus
	}).optional()
});
var machinePeer = strictObject({
	id: hashSchema,
	label: machineLabel,
	destination: machineOrigin.nullable(),
	lastContact: countSchema.nullable(),
	health: _enum([
		"first-contact",
		"since-restart",
		"connected",
		"retrying",
		"offline",
		"lost-trust",
		"update-required",
		"revoked"
	]),
	notify: boolean(),
	grants: array(machineGrant)
});
var machineSettings = strictObject({
	...revision$3,
	mode: machineMode,
	label: machineLabel.nullable(),
	identity: hashSchema,
	canHost: boolean(),
	demo: boolean(),
	invitation: invitationInfo.nullable(),
	otherPendingRemovals: countSchema,
	projects: array(strictObject({
		id: hashSchema,
		name: string()
	})),
	receiver: machinePeer.nullable(),
	peers: array(machinePeer)
});
var machineAnswer = discriminatedUnion("kind", [
	strictObject({ kind: literal("ok") }),
	strictObject({
		kind: literal("invitation"),
		code: machineCode,
		invitation: invitationInfo
	}),
	strictObject({
		kind: literal("identity"),
		identity: hashSchema,
		origin: machineOrigin
	}),
	strictObject({
		kind: literal("project"),
		fingerprint: hashSchema
	})
]);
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
var readerSettingsSchema = object({ readers: array(object({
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
// shared/settings.ts
var generalSchema = strictObject({
	timeZone: _enum(["local", "utc"]),
	openOnly: boolean(),
	view: _enum([
		"plan",
		"list",
		"board",
		"graph",
		"timeline"
	])
});
var DEFAULT_GENERAL = {
	timeZone: "local",
	openOnly: true,
	view: "timeline"
};
var revisionSchema = hashSchema.nullable();
var generalAnswerSchema = object({
	general: generalSchema,
	revision: revisionSchema,
	problem: string().nullable()
});
strictObject({
	general: generalSchema,
	revision: revisionSchema
});
var rules$1 = {
	strategy: string().nullable(),
	pin: json(),
	allow: json(),
	prefer: json()
};
var routingValuesSchema = strictObject({
	...rules$1,
	allowMetered: boolean().nullable(),
	maxCost: strictObject({
		amount: union([number(), string()]),
		currency: string()
	}).nullable(),
	override: strictObject({
		...rules$1,
		expiresAt: string().nullable()
	}).nullable()
});
var routingAnswerSchema = object({
	values: routingValuesSchema,
	exists: boolean(),
	revision: revisionSchema,
	problem: string().nullable()
});
strictObject({ values: routingValuesSchema });
strictObject({
	values: routingValuesSchema,
	revision: revisionSchema
});
strictObject({ revision: revisionSchema });
strictObject({ enabled: boolean() });
strictObject({ project: string().min(1).max(128) });
strictObject({ confirm: literal(true) });
var deletedSchema = object({ deleted: countSchema });
var LIMITS = {
	codex: ["300 min", "10080 min"],
	claude: ["five_hour", "seven_day"],
	antigravity: ["five_hour", "weekly"]
};
var allowanceSchema = discriminatedUnion("provider", [
	strictObject({
		provider: literal("codex"),
		scope: scopeSchema,
		limit: scopeSchema
	}),
	strictObject({
		provider: literal("claude"),
		scope: scopeSchema
	}),
	strictObject({
		provider: literal("antigravity"),
		scope: scopeSchema,
		group: _enum(["gemini", "claude_gpt"])
	})
]);
strictObject({
	allowance: allowanceSchema,
	windows: array(strictObject({
		window: string(),
		remaining: number().min(0).max(100),
		resetAt: timeSchema.nullable()
	})).min(1).max(2)
});
var readingsSchema = object({
	readings: array(object({
		source: _enum([
			"codex",
			"claude",
			"antigravity",
			"manual"
		]),
		scope: scopeSchema,
		observedAt: timeSchema,
		isStale: boolean(),
		pools: array(object({
			id: string(),
			provider: providerSchema,
			name: string().nullable(),
			windows: array(object({
				window: string(),
				remaining: number(),
				resetAt: timeSchema.nullable()
			}))
		}))
	})),
	problem: string().nullable()
});
union([strictObject({
	source: readingsSchema.shape.readings.element.shape.source,
	scope: scopeSchema
}), strictObject({ all: literal(true) })]);
// shared/server.ts
var serverSectionSchema = object({
	runId: uuid(),
	version: string().min(1),
	build: string().regex(/^[0-9a-f]{12}$/),
	ready: boolean(),
	startedAt: timeSchema,
	settings: object({
		general: generalSchema,
		changes: int().nonnegative()
	}).optional()
});
var pairingSchema = discriminatedUnion("kind", [
	object({
		kind: literal("active"),
		code: string().length(6),
		expires: timeSchema
	}),
	object({
		kind: literal("paired"),
		name: lineSchema(60)
	}),
	object({ kind: _enum([
		"idle",
		"expired",
		"cancelled"
	]) })
]);
strictObject({
	name: lineSchema(60),
	code: string().max(64)
});
var phoneStatus = object({
	enabled: boolean(),
	online: boolean(),
	address: string().nullable(),
	problem: string().nullable(),
	change: string().nullable()
});
var devicesSectionSchema = object({
	phone: phoneStatus.optional(),
	pairing: pairingSchema.optional(),
	devices: array(object({
		id: hashSchema,
		name: lineSchema(60),
		kind: _enum([
			"phone",
			"tablet",
			"computer"
		]),
		pairedAt: timeSchema,
		seenAt: timeSchema.nullable()
	}))
});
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
// shared/receiver-admin.ts
var receiverMachinesPath = "/api/receiver-admin/machines";
var receiverViewersPath = "/api/receiver-admin/viewers";
var receiverTicketPath = "/api/receiver-admin/sign-in";
var receiverSessionPath = "/api/receiver-admin/session";
var receiverSignIn = signInSchema.extend({ run: uuid() }).strict();
strictObject({ ticket: randomTextSchema });
var receiverHeartbeat = 3e3;
var revision$2 = { revision: hashSchema };
var senders = array(hashSchema).min(1).max(32);
var project$2 = { project: hashSchema };
discriminatedUnion("action", [
	strictObject({
		action: literal("invite"),
		label: machineLabel,
		...revision$2
	}),
	strictObject({
		action: literal("invite-cancel"),
		invitation: uuid()
	}),
	strictObject({
		action: literal("revoke"),
		id: union([hashSchema, uuid()]),
		...revision$2
	}),
	strictObject({
		action: literal("project-add"),
		label: machineLabel,
		fingerprint: hashSchema,
		senders,
		...revision$2
	}),
	strictObject({
		action: literal("project-expect"),
		id: hashSchema,
		senders,
		...revision$2
	}),
	strictObject({
		action: literal("project-remove"),
		id: hashSchema,
		...revision$2
	}),
	strictObject({
		action: literal("approve"),
		grant: uuid(),
		...project$2,
		fingerprint: hashSchema,
		consentVersion: literal(1),
		...revision$2
	}),
	strictObject({
		action: literal("summary-select"),
		grant: uuid(),
		...project$2,
		previous: uuid().nullable(),
		consentVersion: literal(1),
		...revision$2
	}),
	strictObject({
		action: literal("summary-revoke"),
		...project$2,
		previous: uuid(),
		...revision$2
	})
]);
discriminatedUnion("action", [
	strictObject({
		action: literal("viewer-code"),
		revision: countSchema
	}),
	strictObject({
		action: literal("viewer-cancel"),
		revision: countSchema
	}),
	strictObject({
		action: literal("viewer-revoke"),
		id: hashSchema
	})
]);
var invitation = strictObject({
	id: uuid(),
	expiresAt: countSchema
});
var receiverMachines = strictObject({
	...revision$2,
	label: machineLabel.nullable(),
	identity: hashSchema,
	invitation: invitation.nullable(),
	access: strictObject({
		enabled: boolean(),
		address: string().nullable(),
		problem: string().nullable(),
		cleanup: string().nullable()
	}),
	peers: array(strictObject({
		id: hashSchema,
		label: machineLabel,
		revoked: boolean(),
		notify: boolean(),
		lastContact: countSchema.nullable(),
		health: _enum([
			"waiting",
			"connected",
			"offline",
			"removed"
		]),
		grants: array(machineGrant.extend({ summaryConsent: boolean() }))
	})),
	projects: array(strictObject({
		id: hashSchema,
		label: machineLabel,
		fingerprint: hashSchema,
		senders,
		eligible: array(uuid()),
		source: strictObject({
			grant: uuid(),
			generation: uuid()
		}).nullable(),
		summary: summaryView.omit({ plans: true })
	}))
});
var receiverViewers = strictObject({
	address: string().nullable(),
	revision: countSchema,
	expiresAt: countSchema.nullable(),
	viewers: devicesSectionSchema.shape.devices
});
var receiverMachineResult = strictObject({
	code: machineCode.optional(),
	invitation: invitation.optional()
});
var receiverViewerResult = strictObject({
	code: string().optional(),
	revision: countSchema.optional(),
	expiresAt: countSchema.optional()
});
// shared/human-action.ts
var plain = (length) => textSchema(length).refine((text) => !/\p{Bidi_Control}/u.test(text));
var actionRequest = strictObject({
	actor: _enum([
		"member",
		"reviewer",
		"other"
	]),
	kind: _enum([
		"decision",
		"test",
		"approval"
	]),
	reason: plain(240),
	unlocks: plain(240),
	slices: array(sliceRefSchema.refine((text) => !/\p{Bidi_Control}/u.test(text))).max(16).refine((rows) => new Set(rows).size === rows.length),
	revision: lineSchema(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/),
	blocks: boolean()
});
var actionIdentity = strictObject({
	handle: uuid(),
	epoch: int().positive().max(65535),
	askedAt: timeSchema,
	revision: int().positive()
});
actionIdentity.extend({ offer: uuid() });
var actionState = _enum([
	"open",
	"answered",
	"picked-up",
	"resumed",
	"withdrawn",
	"dismissed"
]);
var localAction = strictObject({
	request: actionRequest,
	identity: actionIdentity.omit({ revision: true }),
	event: _enum([
		"answered",
		"picked-up",
		"resumed"
	]).optional(),
	transfer: uuid().nullable().optional(),
	offer: uuid().optional(),
	adoption: uuid().optional(),
	adopted: literal(true).optional()
});
var transferReceipt = actionIdentity.pick({
	handle: true,
	epoch: true,
	revision: true
}).extend({
	result: _enum([
		"moved",
		"cancelled",
		"adopted"
	]),
	target: uuid().nullable().optional(),
	offer: uuid().optional()
});
function isCurrentMemberBlocker(row, now) {
	return row.state === "open" && row.request.actor === "member" && row.request.blocks && row.confirmedUntil > now;
}
function actionLabel(state, blocked, fresh) {
	switch (state) {
		case "open": return blocked ? "Blocked on you" : fresh ? "Open request" : "Open at last report";
		case "answered": return "Answered · Awaiting pickup";
		case "picked-up": return "Picked up";
		case "resumed": return "Resumed";
		case "withdrawn": return "Withdrawn";
		case "dismissed": return "Dismissed";
	}
}
var approval = {
	disclosureVersion: literal(1),
	approvalRevision: int().positive(),
	generation: uuid(),
	relationship: uuid(),
	audience: uuid()
};
var project$1 = {
	grant: uuid(),
	project: hashSchema,
	senderGeneration: uuid(),
	receiverGeneration: uuid()
};
var quota$1 = {
	pool: hashSchema,
	window: string().regex(/^[a-zA-Z0-9_.-]{1,48}$/)
};
var snapshotScope = discriminatedUnion("feed", [
	strictObject({
		...approval,
		...project$1,
		feed: literal("plans"),
		sourceGeneration: uuid()
	}),
	strictObject({
		...approval,
		...project$1,
		feed: literal("questions")
	}),
	strictObject({
		...approval,
		...quota$1,
		feed: literal("quota")
	})
]);
var plainText = textSchema(512).refine((text) => !/\p{Bidi_Control}/u.test(text));
var workspaceQuestion = strictObject({
	id: hashSchema,
	text: plainText,
	deadline: countSchema.nullable(),
	detail: plainText.optional(),
	askedAt: countSchema.optional(),
	revision: int().positive().optional(),
	plan: summaryPlans.element.shape.key.optional(),
	slice: summaryPlans.element.shape.slices.element.shape.id.optional()
}).refine((row) => row.slice === void 0 || row.plan !== void 0);
var questions = array(workspaceQuestion).max(32).refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
var questionScope = snapshotScope.options[1];
var reportedAction = actionIdentity.extend({
	request: actionRequest,
	state: actionState,
	text: plainText,
	legacyId: hashSchema,
	replyIn: _enum(["chat", "dashboard"]),
	transfer: uuid().nullable().optional(),
	offer: uuid().optional(),
	adoption: uuid().optional(),
	adopted: literal(true).optional()
}).refine((row) => row.transfer === void 0 && row.offer === void 0 || row.state === "open" && row.transfer !== void 0 && row.offer !== void 0).refine((row) => row.epoch === 1 ? row.adoption === void 0 : row.adoption !== void 0);
var actionCopy = strictObject({
	id: uuid(),
	revision: int().positive(),
	request: actionRequest,
	state: actionState,
	text: plainText,
	legacyId: hashSchema,
	replyIn: _enum(["chat", "dashboard"]),
	project: hashSchema,
	source: machineLabel,
	askedAt: countSchema,
	confirmedUntil: countSchema,
	expiresAt: countSchema
});
var actionObservation = strictObject({
	scope: questionScope,
	readAt: countSchema,
	result: discriminatedUnion("kind", [
		strictObject({
			kind: literal("full"),
			rows: array(reportedAction).max(32),
			gap: boolean()
		}),
		strictObject({
			kind: literal("renew"),
			digest: hashSchema
		}),
		strictObject({ kind: literal("failed") })
	])
});
strictObject({
	action: literal("human-actions"),
	version: literal(1),
	sentAt: countSchema,
	observations: array(actionObservation).min(1).max(32)
}).refine(({ observations, sentAt }) => observations.every((row) => row.readAt <= sentAt) && new Set(observations.map((row) => row.scope.grant)).size === observations.length);
strictObject({
	generation: uuid(),
	result: _enum([
		"accepted",
		"denied",
		"copy-missing"
	]),
	transfers: array(transferReceipt).max(32).optional()
});
var reading = strictObject({
	provider: providerSchema,
	remainingPercent: number().min(0).max(100),
	resetAt: countSchema.max(Date.UTC(9999, 0)).nullable()
});
var result = { readAt: countSchema };
var snapshot = discriminatedUnion("kind", [
	strictObject({
		...result,
		kind: literal("plans"),
		plans: summaryPlans
	}),
	strictObject({
		...result,
		kind: literal("questions"),
		questions
	}),
	strictObject({
		...result,
		kind: literal("quota"),
		reading
	})
]);
strictObject({
	action: literal("workspace-update"),
	version: literal(1),
	scope: snapshotScope,
	sentAt: countSchema,
	result: union([snapshot, strictObject({
		...result,
		kind: literal("failed")
	})])
}).refine(({ scope, result }) => result.kind === "failed" || scope.feed === result.kind).refine(({ result }) => result.kind !== "quota" || result.reading.resetAt === null || result.reading.resetAt > result.readAt);
var view = {
	source: machineLabel,
	lastRead: countSchema,
	expiresAt: countSchema,
	refresh: _enum(["ok", "unknown"])
};
var saved = discriminatedUnion("kind", [
	strictObject({
		...view,
		kind: literal("plans"),
		project: hashSchema,
		plans: summaryPlans
	}),
	strictObject({
		...view,
		kind: literal("questions"),
		project: hashSchema,
		questions
	}),
	strictObject({
		...view,
		kind: literal("quota"),
		...quota$1,
		reading
	})
]);
function reportIsRecent(report, now) {
	const age = now - report.lastRead;
	return report.refresh === "ok" && now < report.expiresAt && age >= -5e3 && age < (report.kind === "quota" ? 36e5 : 6e4);
}
var availability = _enum([
	"off",
	"unknown",
	"last-known"
]);
var workspaceView = strictObject({
	now: countSchema,
	availability: strictObject({
		plans: availability,
		questions: availability,
		quota: availability
	}),
	snapshots: array(saved).max(32)
});
var questionSource = strictObject({
	project: hashSchema,
	source: machineLabel,
	status: _enum([
		"missing",
		"failed",
		"expired",
		"empty",
		"available"
	])
});
var workspaceViewerView = workspaceView.extend({
	questionSources: array(questionSource).max(32).optional(),
	actions: array(actionCopy).max(2048).optional(),
	actionAliases: array(hashSchema).max(2048).optional(),
	actionGaps: array(hashSchema).max(32).optional()
});
function questionSourceKey({ project, source }) {
	return JSON.stringify([
		"questions",
		project,
		source
	]);
}
function withoutActionCopies(workspace) {
	const visibleActions = new Set([...workspace?.actionAliases ?? [], ...workspace?.actions?.map((action) => action.legacyId) ?? []]);
	return workspace?.snapshots.map((row) => row.kind === "questions" ? {
		...row,
		questions: row.questions.filter((question) => !visibleActions.has(question.id))
	} : row) ?? [];
}
function snapshotViewKey(row) {
	return JSON.stringify(row.kind === "quota" ? [
		row.kind,
		row.pool,
		row.window,
		row.source
	] : [
		row.kind,
		row.project,
		row.source
	]);
}
function currentSnapshots(rows, now) {
	return rows.flatMap((row) => row.expiresAt <= now ? [] : row.kind === "questions" ? [{
		...row,
		questions: row.questions.filter((question) => question.deadline === null || question.deadline > now)
	}] : [row]);
}
var sourceConsentPath = "/api/settings/machines/snapshots";
var receiverConsentPath = "/api/receiver-admin/machines/snapshots";
_enum([
	"plans",
	"questions",
	"quota"
]);
var questionOverflow = _enum(["question-limit", "byte-limit"]);
var snapshotWindow = string().regex(/^[a-zA-Z0-9_.-]{1,48}$/);
var snapshotDisclosures = {
	plans: {
		name: "Saved plans",
		fields: "Plan and slice keys and states. When Plan details is on, this includes titles, short excerpts, dependencies, readiness, gate presence and merge policy",
		retention: "Up to 72 hours from the source read"
	},
	questions: {
		name: "Open questions",
		fields: "Question identifiers, text, deadlines and explicit action requests with their status",
		retention: "Up to 24 hours from the source read"
	},
	quota: {
		name: "Quota",
		fields: "Provider, remaining percentage and reset time for one quota window",
		retention: "Until reset or 24 hours from the source read, whichever comes first"
	}
};
var quota = {
	pool: hashSchema,
	window: snapshotWindow
};
var project = {
	grant: uuid(),
	project: hashSchema,
	senderGeneration: uuid(),
	receiverGeneration: uuid()
};
var snapshotOfferTarget = discriminatedUnion("feed", [
	strictObject({
		feed: literal("plans"),
		...project,
		summaryRevision: int().positive()
	}),
	strictObject({
		feed: literal("questions"),
		...project
	}),
	strictObject({
		feed: literal("quota"),
		...quota
	})
]);
var snapshotOffer = strictObject({
	id: uuid(),
	relationship: uuid(),
	disclosureVersion: int().positive(),
	target: snapshotOfferTarget
});
function snapshotDestination(target) {
	switch (target.feed) {
		case "plans": return JSON.stringify([target.feed, target.project]);
		case "questions": return JSON.stringify([
			target.feed,
			target.project,
			target.grant
		]);
		case "quota": return JSON.stringify([
			target.feed,
			target.pool,
			target.window
		]);
	}
}
function narrowerAudience(previous, next) {
	return next.length > 0 && next.length < previous.length && next.every((id) => previous.includes(id));
}
var viewer = strictObject({
	id: hashSchema,
	name: lineSchema(60)
});
var unique = (rows) => new Set(rows).size === rows.length;
var viewerIds = array(hashSchema).min(1).max(32).refine(unique);
var snapshotSelection = strictObject({
	scope: snapshotScope,
	viewers: array(viewer).min(1).max(32).refine((rows) => unique(rows.map((row) => row.id)))
});
strictObject({
	offer: snapshotOffer,
	token: uuid()
});
var revision$1 = { revision: hashSchema };
var review = {
	...revision$1,
	disclosureVersion: literal(1)
};
var snapshotRevoke = strictObject({
	action: literal("withdraw"),
	id: uuid(),
	...revision$1
});
discriminatedUnion("action", [
	strictObject({
		action: literal("offer-project"),
		feed: _enum(["plans", "questions"]),
		grant: uuid(),
		...review
	}),
	strictObject({
		action: literal("offer-quota"),
		...quota,
		...review
	}),
	strictObject({
		action: literal("select"),
		id: uuid(),
		viewers: viewerIds,
		pool: hashSchema.optional(),
		previous: uuid().nullable(),
		...review
	}),
	strictObject({
		action: literal("confirm"),
		id: uuid(),
		generation: uuid(),
		...review
	}),
	snapshotRevoke
]);
var snapshotOwnerSettings = strictObject({
	...revision$1,
	side: _enum(["send", "receive"]),
	destination: strictObject({
		name: machineLabel,
		origin: machineOrigin
	}).nullable(),
	compatibility: _enum([
		"ready",
		"incompatible",
		"unavailable"
	]),
	projects: array(strictObject({
		grant: uuid(),
		name: string(),
		plans: boolean()
	})),
	quotaChoices: array(strictObject({
		...quota,
		label: string().min(1).max(160)
	})).optional(),
	eligibleViewers: array(viewer),
	records: array(strictObject({
		offer: snapshotOffer,
		peer: machineLabel,
		source: string(),
		selection: snapshotSelection.nullable(),
		state: _enum([
			"pending",
			"confirmation-required",
			"active",
			"incompatible",
			"withdrawal-pending",
			"off"
		]),
		compatibility: _enum([
			"ready",
			"incompatible",
			"unavailable"
		]),
		capacity: literal(true).optional(),
		questionOverflow: questionOverflow.optional()
	}))
});
// shared/timeline/milestones.ts
var KINDS = [
	"pr-opened",
	"ci-green",
	"pr-merged",
	"plan-finished"
];
var TOO_CLOSE = .025;
function milestoneId({ kind, at, plan, sliceRef, prNumber }) {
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
		id: milestoneId(milestone),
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
// shared/queued.ts
function queuedStop(state, startedAt, lastAt) {
	if (state === "reserved" || state === "pending") return null;
	return startedAt ?? (state === "started" || state === "failed" || state === "cancelled" ? lastAt : null);
}
// shared/timeline/questions.ts
function answeredBy(inbox) {
	return repliesWith(inbox, (state) => state !== "outdated");
}
function repliesWith(inbox, wants) {
	return new Set(inbox?.replies.flatMap(({ state, target }) => target.kind === "question" && wants(state) ? [target.questionId] : []));
}
var ORDER$1 = [
	"answer",
	"answer-again",
	"chat",
	"wait"
];
function openQuestions(inbox, projectId, sliceRef) {
	const replied = answeredBy(inbox);
	const outdated = repliesWith(inbox, (state) => state === "outdated");
	const nextOf = ({ id, answerIn }) => {
		if (replied.has(id)) return "wait";
		if (answerIn === "chat") return "chat";
		return outdated.has(id) ? "answer-again" : "answer";
	};
	return (inbox?.questions ?? []).filter((question) => question.state === "open" && question.projectId === projectId && question.sliceRef === sliceRef).map((question) => ({
		question,
		next: nextOf(question)
	})).sort((a, b) => ORDER$1.indexOf(a.next) - ORDER$1.indexOf(b.next) || Date.parse(a.question.askedAt) - Date.parse(b.question.askedAt));
}
function waitingLabel(on) {
	return on === "you" ? "Waiting on you" : "Reply not read yet";
}
function waitingOn(inbox, projectId, slice) {
	if (slice.state === "merged" || slice.state === "superseded" || slice.state === "not kept") return null;
	const first = openQuestions(inbox, projectId, slice.ref)[0];
	return first === void 0 ? null : {
		id: first.question.id,
		label: waitingLabel(first.next === "wait" ? "reply" : "you")
	};
}
// shared/timeline/work.ts
var MINUTE$1 = 6e4;
var HOUR$1 = 60 * MINUTE$1;
var DAY$1 = 24 * HOUR$1;
function timeOf(text) {
	return text === null || text === void 0 ? null : Date.parse(text);
}
function isSession(task) {
	return task.role === "Session";
}
function isRunning(task) {
	return task.state === "started" && task.active && task.evidence === "current";
}
function spanOf(task) {
	if (task.state === "reserved" || task.state === "pending") return null;
	const from = timeOf(task.startedAt);
	if (from === null) return null;
	const open = isRunning(task) ? 1e400 : task.evidence === "unverified" ? null : timeOf(task.reportedAt);
	const to = timeOf(task.endedAt) ?? open;
	return to === null || to < from ? null : {
		from,
		to
	};
}
function workSpansOf(task) {
	const live = spanOf(task);
	if (!task.recorded) return live ? [live] : [];
	return uniteSpans([...task.recorded.work, ...live ? [live] : []]);
}
function uniteSpans(spans) {
	const joined = [];
	for (const span of spans.toSorted((a, b) => a.from - b.from)) {
		const last = joined.at(-1);
		if (last && span.from <= last.to) last.to = Math.max(last.to, span.to);
		else joined.push({ ...span });
	}
	return joined;
}
function before(span, end) {
	return span.from >= end ? null : {
		from: span.from,
		to: Math.min(span.to, end)
	};
}
function lastNote(tasks) {
	const said = tasks.filter(({ note }) => note !== null);
	const when = ({ noteAt }) => timeOf(noteAt) ?? -1e400;
	return said.reduce((last, task) => last === null || when(task) > when(last) ? task : last, null);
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
	if (!/[-_]/.test(name)) return name === name.toLowerCase() ? capitalized(name) : name;
	return name.replace(/[-_]\d{8}$/, "").replace(/(?<=\b\d+)[-_](?=\d+(?:[-_]|$))/g, ".").replace(/^gpt[-_](?=\d)/i, "GPT:").split(/[-_]+/).map(capitalized).join(" ").replace(/^GPT:/, "GPT-");
}
function capitalized(word) {
	return word === "gpt" ? "GPT" : word.charAt(0).toUpperCase() + word.slice(1);
}
// shared/timeline/segments.ts
var RANK = {
	waiting: 6,
	implementation: 5,
	review: 4,
	planning: 3,
	queued: 2,
	failed: 1,
	merged: 1
};
var LONG_WAIT = 15 * MINUTE$1;
function waitsOf(inbox, projectId) {
	const waits = new Map();
	const replied = answeredBy(inbox);
	for (const question of inbox?.questions ?? []) {
		const { sliceRef, state } = question;
		if (question.projectId !== projectId || sliceRef === null) continue;
		const isOpen = state === "open";
		const to = isOpen ? 1e400 : timeOf(question.closedAt);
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
	return slice.state === "merged" ? timeOf(slice.mergedAt) : null;
}
function phaseOf({ state, role }) {
	if (state === "failed" || state === "cancelled") return "failed";
	if (role === "Review") return "review";
	return role === "Planning" ? "planning" : "implementation";
}
function sliceSegments(slice, linked, waits = [], reports = [], machineWaits = [], live = false) {
	const mergedAt = mergeTime(slice);
	const end = mergedAt ?? 1e400;
	const isOver = isClosed(slice) || slice.state === "merged";
	const tasks = linked.filter((task) => live || !isSession(task));
	const part = (span, phase, more = {}) => {
		const inside = span === null || span.to <= span.from ? null : before(span, end);
		return inside === null ? [] : [{
			...inside,
			phase,
			waitsFor: null,
			rank: RANK[phase],
			task: null,
			...more
		}];
	};
	const work = tasks.flatMap((task) => workSpansOf(task).flatMap((span) => {
		if (span.to === 1e400 && isOver && mergedAt === null) {
			const to = timeOf(task.reportedAt);
			return to === null ? [] : part({
				from: span.from,
				to
			}, phaseOf(task));
		}
		return part(span, phaseOf(task), { task });
	}));
	const recordedWaits = tasks.flatMap((task) => task.recorded?.waits.flatMap((wait) => wait.state === "queued" ? part(wait, "queued") : part(wait, "waiting", {
		waitsFor: wait.state,
		rank: 2.5
	})) ?? []);
	const asked = waits.flatMap((wait) => wait.to === 1e400 && isOver && mergedAt === null ? [] : part(wait, "waiting", {
		waitsFor: wait.waitsFor,
		rank: rankOf(wait)
	}));
	const reported = reports.flatMap(({ at: from, state }, i) => {
		let to = reports[i + 1]?.at ?? 1e400;
		if (state === "queued") for (const task of tasks) {
			if (task.evidence === "unverified") continue;
			const stop = queuedStop(task.state, timeOf(task.startedAt), timeOf(task.endedAt ?? task.reportedAt));
			if (stop !== null && stop >= from) to = Math.min(to, stop);
		}
		if (to === 1e400 && mergedAt === null && (isOver || slice.state === "proposed")) return [];
		if (state === "queued") return part({
			from,
			to
		}, "queued");
		if (state === "dependency" || state === "ci" || state === "approval") return part({
			from,
			to
		}, "waiting", { waitsFor: state });
		return [];
	});
	const reservations = tasks.flatMap((task) => {
		if (live || task.evidence === "unverified") return [];
		const prestart = task.state === "reserved" || task.state === "pending";
		const from = timeOf(task.queuedAt ?? (prestart ? task.reportedAt : null));
		if (from === null) return [];
		const last = prestart && task.active && task.evidence === "current" && !isOver ? 1e400 : timeOf(task.endedAt ?? task.reportedAt);
		const to = prestart ? last : timeOf(task.startedAt) ?? last;
		if (to === null) return [];
		const transition = reports.find((report) => report.at >= from && (report.state === "cancelled" || report.state === "reset"));
		return part({
			from,
			to: Math.min(to, transition?.at ?? 1e400)
		}, "queued");
	});
	const sharedWaits = machineWaits.flatMap((wait) => part(wait, "waiting", {
		waitsFor: wait.waitsFor,
		rank: 2.5
	}));
	const parts = [
		...work,
		...asked,
		...reported,
		...reservations,
		...sharedWaits,
		...recordedWaits
	];
	const from = timeOf(slice.startedAt);
	if (!parts.length && mergedAt !== null && from !== null) return joined(part({
		from,
		to: mergedAt
	}, "merged"));
	return joined(parts);
}
function rankOf({ waitsFor }) {
	return RANK.waiting + (waitsFor === "you" ? 2 : waitsFor === "reply" ? 1 : 0);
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
function phaseDuration(segments, at, phase) {
	return segments.some((segment) => segment.phase === phase) ? lasted(segments, at, (segment) => segment.phase === phase) : null;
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
var ORDER = [
	"implementation",
	"review",
	"planning"
];
function stageOf(slice, tasks, segments, reports = []) {
	const only = (stage) => ({
		stage,
		since: null,
		waitsFor: null
	});
	if (slice.state === "merged") return only("merged");
	if (isClosed(slice)) return only("closed");
	const last = segments.at(-1);
	const open = last?.to === 1e400 ? last : void 0;
	if (open?.phase === "waiting") return {
		stage: "waiting",
		since: open.from,
		waitsFor: open.waitsFor
	};
	const running = new Set(tasks.filter((task) => isRunning(task) && !isSession(task)).map(phaseOf));
	const phase = ORDER.find((role) => running.has(role));
	if (phase !== void 0) return {
		...only(phase),
		since: open?.phase === phase ? open.from : null
	};
	if (slice.state === "proposed") return only("not-started");
	if (open?.phase === "queued") return {
		...only("queued"),
		since: open.from
	};
	const transition = reports.at(-1);
	let latest = transition?.at ?? -1e400;
	let failure = !tasks.length && last?.phase === "failed" ? last.to : -1e400;
	for (const task of tasks) {
		if (isSession(task)) continue;
		const at = timeOf(task.endedAt ?? task.reportedAt ?? task.startedAt);
		if (at === null) continue;
		if (task.state === "failed") failure = Math.max(failure, at);
		else latest = Math.max(latest, at);
	}
	if (failure > latest) return {
		...only("failed"),
		since: failure
	};
	if (transition?.state === "reset" && latest === transition.at) return only("not-started");
	return only(slice.state === "in progress" || segments.length > 0 ? "unknown" : "not-started");
}
function showsTasks({ title }, tasks) {
	const own = tasks.filter((task) => !isSession(task));
	return own.length > 1 || own.some((task) => task.title !== title);
}
function foldedTask(slice, tasks) {
	return showsTasks(slice, tasks) ? null : tasks[0] ?? null;
}
// shared/timeline/plans.ts
function timelineOf(project, inbox, live = false) {
	const known = new Set(project.slices.map(({ ref }) => ref));
	const isLinked = (task) => (live || !isSession(task)) && task.sliceRef !== null && known.has(task.sliceRef);
	const tasks = Map.groupBy(sorted(project.tasks), (task) => isLinked(task) ? task.sliceRef : null);
	const byPlan = Map.groupBy(tasks.get(null) ?? [], (task) => live ? task.planKey : void 0);
	const projectWaits = live ? project.sharing?.waits.filter((wait) => !project.slices.some((slice) => slice.ref === wait.sliceRef && slice.state !== "merged" && !isClosed(slice))) ?? [] : [];
	const past = Map.groupBy(project.history ?? [], (task) => task.sliceRef);
	const transitions = Map.groupBy(project.reports ?? [], (report) => report.sliceRef);
	const waits = waitsOf(inbox, project.id);
	const slices = Map.groupBy(project.slices, ({ plan }) => plan);
	const nodeOf = (slice) => {
		const own = tasks.get(slice.ref) ?? [];
		const history = past.get(slice.ref) ?? [];
		const reports = transitions.get(slice.ref) ?? [];
		const reportedAt = reports.at(-1)?.at ?? null;
		const machineWaits = project.sharing?.waits.filter((wait) => wait.sliceRef === slice.ref && slice.state !== "merged" && !isClosed(slice));
		const explicit = live ? machineWaits?.map((wait) => ({
			from: wait.at,
			to: 1e400,
			waitsFor: wait.state
		})) : void 0;
		const segments = sliceSegments(slice, [...history, ...own], waits.get(slice.ref), reports, explicit, live);
		const times = [
			reportedAt,
			...own.map(latestOf),
			timeOf(slice.mergedAt),
			timeOf(slice.startedAt),
			timeOf(slice.authorizedAt),
			...explicit?.map((wait) => wait.from) ?? []
		];
		const stage = live ? stageOfLiveSlice(slice, own, segments, machineWaits ?? []) : stageOfProject(project, slice, own, segments, reports);
		return {
			slice,
			tasks: own,
			history,
			...machineWaits && { machineWaits },
			...live && { live },
			reportedAt,
			segments,
			mergedAt: mergeTime(slice),
			isRunning: !isClosed(slice) && slice.state !== "merged" && own.some(isRunning),
			latest: latest(times),
			...stage
		};
	};
	return {
		plans: project.plans.map((plan) => {
			const own = slices.get(plan.name) ?? [];
			const nodes = own.map(nodeOf);
			const planTasks = byPlan.get(plan.name) ?? [];
			const counts = {};
			for (const { stage } of nodes) counts[stage] = (counts[stage] ?? 0) + 1;
			const isComplete = isPlanComplete(plan, own);
			return {
				name: plan.name,
				plan,
				slices: nodes,
				counts,
				isComplete,
				...live && { tasks: planTasks },
				isRunning: nodes.some((node) => node.isRunning) || project.tasks.some((task) => task.planKey === plan.name && isRunning(task)),
				completedAt: isComplete ? timeOf(plan.completedAt) : null,
				merged: own.filter(({ state }) => state === "merged").length
			};
		}),
		others: othersOf(byPlan.get(void 0) ?? [], projectWaits)
	};
}
function othersOf(tasks, waits) {
	if (tasks.length === 0 && waits.length === 0) return null;
	const sessions = tasks.filter(isSession).length;
	const last = latest(tasks.map((task) => spanOf(task)?.to ?? null).filter((to) => to !== 1e400));
	return {
		tasks,
		...waits.length && { waits },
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
	const start = timeOf(task.startedAt);
	return (isRunning(task) ? start : timeOf(task.endedAt) ?? start) ?? timeOf(task.reportedAt) ?? -1e400;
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
	if (runs) return -1;
	if (slice.state === "in progress") return 0;
	return slice.state === "merged" || isClosed(slice) ? 2 : 1;
}
function planGroup({ plan, isRunning: runs, isComplete, slices }) {
	if (runs) return -1;
	if (slices.some(({ slice }) => slice.state === "in progress")) return 0;
	return isComplete || plan.state === "superseded" ? 2 : 1;
}
function planLatest(node) {
	if (planGroup(node) <= 0) return 1e400;
	return latest([
		...node.slices.map((slice) => slice.latest),
		node.completedAt,
		timeOf(node.plan.startedAt)
	]);
}
function viewOf({ plans, others }, { plan, showsMerged, keep }, live = false) {
	const chosen = plans.filter(({ name }) => plan === null || name === plan);
	const isKept = ({ slice }) => slice.ref === keep?.slice;
	return {
		plans: chosen.filter((node) => showsMerged || !node.isComplete || live && (!!node.tasks?.length || node.slices.some(hasRecorded)) || node.name === keep?.plan || node.slices.some(isKept)).toSorted(by(planGroup, (node) => -planLatest(node))).map((node) => ({
			node,
			slices: node.slices.filter((slice) => showsMerged || slice.stage !== "merged" || live && hasRecorded(slice) || isKept(slice)).toSorted(by(sliceGroup, (slice) => -slice.latest))
		})),
		mergedSlices: chosen.reduce((sum, { merged }) => sum + merged, 0),
		others: plan === null || live ? others : null
	};
}
function hasRecorded(slice) {
	return slice.tasks.some((task) => task.recorded);
}
var IDLE = new Set([
	"not-started",
	"merged",
	"closed"
]);
function stageOfLiveSlice(slice, tasks, segments, waits) {
	const running = tasks.filter(isRunning);
	if (running.length > 0) {
		const phase = [
			"implementation",
			"review",
			"planning"
		].find((phase) => running.some((task) => phaseOf(task) === phase));
		if (phase === "implementation" || phase === "review" || phase === "planning") return {
			stage: phase,
			since: segments.findLast((segment) => segment.phase === phase && segment.isGrowing)?.from ?? null,
			waitsFor: null
		};
	}
	const wait = waits.toSorted((a, b) => a.at - b.at)[0];
	if (wait !== void 0) return {
		stage: "waiting",
		since: wait.at,
		waitsFor: wait.state
	};
	if (tasks.some((task) => task.state === "reserved" || task.state === "pending")) return {
		stage: "queued",
		since: null,
		waitsFor: null
	};
	if (slice.state === "proposed" && tasks.some((task) => task.recorded)) return {
		stage: "unknown",
		since: null,
		waitsFor: null
	};
	return stageOf(slice, tasks.filter((task) => task.active), segments.filter((segment) => segment.to === 1e400));
}
function currentStage(project, slice) {
	const tasks = project.tasks.filter((task) => !isSession(task) && task.sliceRef === slice.ref);
	const reports = project.reports?.filter((report) => report.sliceRef === slice.ref);
	return stageOfProject(project, slice, tasks, sliceSegments(slice, [...project.history?.filter((task) => task.sliceRef === slice.ref) ?? [], ...tasks], [], reports), reports);
}
function stageOfProject(project, slice, tasks, segments, reports) {
	const stage = stageOf(slice, tasks, segments, reports);
	if (!project.sharing || project.sharing.localOnly || stage.stage === "closed" || stage.stage === "merged" || stage.waitsFor === "you" || stage.waitsFor === "reply") return stage;
	const phases = [
		"implementation",
		"review",
		"planning"
	];
	const waits = project.sharing.waits.filter((wait) => wait.sliceRef === slice.ref);
	const states = [...Map.groupBy(tasks, ({ machineGroup }) => machineGroup)].map(([id, work]) => {
		if (id === void 0) return stageOf(slice, work, sliceSegments(slice, work));
		const own = waits.find((wait) => wait.id === id);
		const transition = own ? [{
			sliceRef: own.sliceRef,
			at: own.at,
			state: own.state
		}] : [];
		return stageOf(slice, work, sliceSegments(slice, work, [], transition), transition);
	});
	for (const phase of phases) {
		const active = states.find((state) => state.stage === phase);
		if (active) return active;
	}
	const outstanding = waits.toSorted((a, b) => a.at - b.at)[0];
	if (outstanding) return {
		stage: "waiting",
		since: outstanding.at,
		waitsFor: outstanding.state
	};
	return stage.stage === "waiting" && project.sharing.localWaitsProjected === true ? {
		stage: "unknown",
		since: null,
		waitsFor: null
	} : stage;
}
function flatSlices({ plans }) {
	return plans.flatMap(({ slices }) => slices).filter(({ stage, segments }) => stage !== "not-started" && (stage !== "closed" || segments.length > 0)).toSorted(by((node) => node.isRunning ? 0 : 1, (node) => -node.latest));
}
function isInside({ from, to }, window, at) {
	return Math.min(to, at) > Math.max(from, window.from) && from < window.to;
}
var MOST_LANES = 6;
function isAtWork({ stage, mergedAt }, { from, to }) {
	return stage === "merged" ? mergedAt !== null && mergedAt >= from && mergedAt <= to : !IDLE.has(stage);
}
function previewLanes(slices, window, at) {
	const all = slices.toSorted(by(sliceGroup)).filter(({ stage, segments }) => (stage === "merged" || !IDLE.has(stage)) && segments.some((segment) => isInside(segment, window, at)));
	return {
		lanes: all.slice(0, MOST_LANES),
		left: Math.max(0, all.length - MOST_LANES)
	};
}
function runningNow({ activeCount, slices, tasks }, plan, live = false) {
	const refs = new Set(slices.filter((slice) => slice.plan === plan).map(({ ref }) => ref));
	const inPlan = () => tasks.filter((task) => isRunning(task) && (live || !isSession(task)) && (task.planKey === plan || task.sliceRef !== null && refs.has(task.sliceRef))).length;
	return {
		count: plan === null ? tasks.filter(isRunning).length : inPlan(),
		isComplete: activeCount.coverage === "complete"
	};
}
function summaryOf({ plans }) {
	const slices = plans.flatMap((plan) => plan.slices);
	const longest = (stage) => slices.filter((node) => node.stage === stage).toSorted(by(({ since }) => since ?? 1e400));
	const [waiting, inReview] = [longest("waiting"), longest("review")];
	return {
		counts: {
			waiting: waiting.length,
			inReview: inReview.length,
			merged: slices.filter(({ stage }) => stage === "merged").length
		},
		needsAttention: [...waiting, ...inReview],
		latestMerges: slices.filter(({ mergedAt }) => mergedAt !== null).toSorted(by(({ mergedAt }) => -(mergedAt ?? 0))).slice(0, 3)
	};
}
function tasksOf({ plans, others }) {
	return [...plans.flatMap(({ node, slices }) => [...node.tasks ?? [], ...slices.flatMap(({ tasks, history }) => [...tasks, ...history])]), ...others?.tasks ?? []];
}
function workIn(shown) {
	return tasksOf(shown).flatMap((task) => task.evidence === "unverified" ? [] : workSpansOf(task));
}
function earliestIn({ milestones }, shown, { plan }) {
	const known = (times) => times.flatMap((time) => timeOf(time) ?? []);
	return {
		tasks: [...known(tasksOf(shown).map(({ startedAt }) => startedAt)), ...shown.plans.flatMap(({ slices }) => slices.flatMap(({ segments }) => segments.filter((part) => part.phase === "queued").map((part) => part.from)))],
		others: [
			...shown.others?.waits?.map((wait) => wait.at) ?? [],
			...shown.plans.flatMap(({ slices }) => slices.flatMap(({ live, machineWaits }) => live ? machineWaits?.map((wait) => wait.at) ?? [] : [])),
			...known([...shown.plans.flatMap(({ node, slices }) => [
				node.plan.startedAt,
				node.plan.completedAt,
				...slices.flatMap(({ slice }) => [
					slice.authorizedAt,
					slice.startedAt,
					slice.mergedAt
				])
			]), ...milestones.filter((milestone) => plan === null || milestone.plan === plan).map(({ at }) => at)])
		]
	};
}
// shared/timeline/overview.ts
var RESTS_ON = {
	running: ["tasks"],
	waiting: [
		"plans",
		"tasks",
		"questions"
	],
	inReview: ["plans", "tasks"],
	merged: ["plans"]
};
function gapsOf({ sources: { plans, noPlans, assignments }, activeCount }, inbox) {
	const tasks = assignments === "available" && activeCount.coverage === "incomplete" ? "partial" : assignments;
	return [
		...plans === "available" || noPlans ? [] : [{
			what: "plans",
			state: plans
		}],
		...tasks === "available" ? [] : [{
			what: "tasks",
			state: tasks
		}],
		...inbox === null ? [{
			what: "questions",
			state: "unavailable"
		}] : []
	];
}
function rightNow(project, timeline, inbox, plan, live = false) {
	const plans = timeline.plans.filter(({ name }) => plan === null || name === plan);
	const { counts, ...lists } = summaryOf({
		...timeline,
		plans
	});
	const explicitWaits = plan === null ? project.sharing?.waits.length ?? 0 : plans.flatMap(({ slices }) => slices.flatMap(({ machineWaits }) => machineWaits ?? [])).length;
	const gaps = gapsOf(project, inbox).filter((gap) => !live || gap.what !== "questions");
	const countOf = (name, count) => {
		const missing = gaps.filter(({ what }) => RESTS_ON[name].includes(what));
		return count === 0 && missing.some(({ state }) => state === "unavailable") ? null : {
			count,
			isAtLeast: missing.length > 0
		};
	};
	return {
		...lists,
		gaps,
		counts: {
			running: countOf("running", runningNow(project, plan, live).count),
			waiting: countOf("waiting", live ? explicitWaits : counts.waiting),
			inReview: countOf("inReview", counts.inReview),
			merged: countOf("merged", counts.merged)
		}
	};
}
// shared/timeline/window.ts
var LENGTHS = {
	"30m": 30 * MINUTE$1,
	"2h": 2 * HOUR$1,
	"6h": 6 * HOUR$1,
	"24h": DAY$1,
	"72h": 3 * DAY$1
};
var LONGEST = 30 * DAY$1;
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
var SECOND$1 = 1e3;
var STEPS = [
	10 * SECOND$1,
	30 * SECOND$1,
	MINUTE$1,
	2 * MINUTE$1,
	5 * MINUTE$1,
	10 * MINUTE$1,
	15 * MINUTE$1,
	30 * MINUTE$1,
	HOUR$1,
	3 * HOUR$1,
	6 * HOUR$1,
	12 * HOUR$1,
	DAY$1,
	2 * DAY$1,
	4 * DAY$1
];
var MOST_TICKS = 8;
function ticksIn({ from, to }, offsetAt, most = MOST_TICKS) {
	const step = STEPS.find((length) => (to - from) / length <= most * 1.045) ?? 3456e5;
	const ticks = [];
	for (let clock = Math.ceil((from + offsetAt(from)) / step) * step;; clock += step) {
		const time = clock - offsetAt(clock - offsetAt(from));
		if (time > to) return ticks;
		if (time >= from) ticks.push({
			time,
			isMidnight: clock % DAY$1 === 0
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
// shared/project.ts
var sliceReportSchema = object({
	sliceRef: sliceRefSchema,
	at: countSchema,
	state: _enum([
		"queued",
		"dependency",
		"ci",
		"approval",
		"resumed",
		"cancelled",
		"reset"
	])
});
var time$1 = timeSchema.nullable();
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
	reportedAt: time$1,
	queuedAt: time$1.optional(),
	note: line,
	noteAt: time$1,
	quietSince: time$1,
	startedAt: time$1,
	endedAt: time$1,
	prOpenedAt: time$1,
	ciGreenAt: time$1,
	harness: line,
	model: line,
	subscription: line,
	rationale: line,
	learning: object({
		summary: string(),
		detail: line
	}).nullable(),
	poolIds: array(string()),
	machine: string().nullable().optional(),
	reporter: string().optional(),
	machineGroup: string().optional(),
	machineExpiresAt: countSchema.optional(),
	verifiedChildUntil: countSchema.optional(),
	expiresAt: countSchema.optional(),
	planKey: planNameSchema.optional(),
	project: string().optional()
});
function taskMachineLabel(task) {
	if (task.machine === void 0) return null;
	return task.machine ?? (task.reporter ? `Machine unverified (reported by ${task.reporter})` : "Machine unverified");
}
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
	authorizedAt: time$1,
	startedAt: time$1,
	mergedAt: time$1,
	mergePr: countSchema.nullable()
});
var planSchema = object({
	name: planNameSchema,
	title: string(),
	state: planStateSchema.nullable(),
	startedAt: time$1,
	completedAt: time$1,
	project: string().optional()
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
	behind: countSchema.nullable(),
	project: string().optional()
});
var coverage$1 = _enum([
	"available",
	"partial",
	"stale",
	"unavailable"
]);
var sourcesSchema = object({
	plans: coverage$1,
	noPlans: boolean(),
	assignments: coverage$1,
	assignmentsReadFailed: boolean().optional(),
	worktrees: coverage$1,
	assignmentsObservedAt: time$1,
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
var machineWaitSchema = object({
	id: string(),
	machine: string(),
	sliceRef: sliceRefSchema,
	state: _enum([
		"ci",
		"approval",
		"dependency"
	]),
	at: countSchema,
	expiresAt: countSchema
});
var sharingSchema = object({
	sources: array(object({
		name: string(),
		status: string(),
		lastContact: countSchema.nullable(),
		lastRead: countSchema.nullable().optional(),
		expiresAt: countSchema.optional()
	})),
	activityCoverage: _enum([
		"complete",
		"partial",
		"unknown"
	]).optional(),
	waits: array(machineWaitSchema),
	localOnly: boolean(),
	localWaitsProjected: boolean().optional(),
	receiver: object({
		origin: string().regex(/^https:\/\/[a-z0-9.-]+\.ts\.net:8443$/),
		expiresAt: countSchema
	}).nullable()
});
function receiverActivityCoverage(sources) {
	if (sources.length && sources.every((row) => row.status === "current")) return "complete";
	return sources.some((row) => row.expiresAt !== void 0 && [
		"current",
		"incomplete report",
		"T3 read failed",
		"T3 read pending"
	].includes(row.status)) ? "partial" : "unknown";
}
var subagentCountSchema = object({
	coverage: _enum([
		"complete",
		"partial",
		"unknown"
	]),
	verified: countSchema,
	expiresAt: countSchema.nullable(),
	deadlines: array(countSchema).optional()
});
var identity$1 = {
	id: hashSchema,
	name: string()
};
var subagents = subagentCountSchema.optional();
var projectSectionSchema = discriminatedUnion("state", [object({
	...identity$1,
	state: literal("available"),
	projects: array(string()).optional(),
	subagents,
	sharing: sharingSchema.optional(),
	summary: summaryView.optional(),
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
	history: array(taskSchema).optional(),
	reports: array(sliceReportSchema).optional(),
	milestones: array(milestoneSchema),
	worktrees: array(worktreeSchema),
	poolIds: array(string())
}), object({
	...identity$1,
	state: literal("unavailable"),
	reason: _enum(["invalid-data", "no-answer"]),
	sharing: sharingSchema.optional(),
	tasks: array(taskSchema).optional(),
	subagents
})]);
var overviewSectionSchema = object({
	projects: array(object({
		...identity$1,
		state: _enum(["available", "unavailable"]),
		progress: progressSchema.nullable(),
		activeCount: activeCountSchema
	})),
	activeCount: activeCountSchema
});
function overviewOf(projects) {
	const rows = projects.map((project) => project.state === "available" ? {
		id: project.id,
		name: project.name,
		state: project.state,
		progress: project.progress,
		activeCount: {
			coverage: project.activeCount.coverage,
			verified: runningNow(project, null).count
		}
	} : {
		id: project.id,
		name: project.name,
		state: project.state,
		progress: null,
		activeCount: {
			coverage: "incomplete",
			verified: project.tasks?.filter(isRunning).length ?? 0
		}
	});
	return {
		projects: rows,
		activeCount: {
			coverage: rows.length > 0 && rows.every((row) => row.activeCount.coverage === "complete") ? "complete" : "incomplete",
			verified: rows.reduce((sum, row) => sum + row.activeCount.verified, 0)
		}
	};
}
function expireProjectActivity(project, now) {
	if (project.subagents?.expiresAt != null && project.subagents.expiresAt <= now) {
		const deadlines = project.subagents.deadlines?.filter((at) => at > now) ?? [];
		project = {
			...project,
			subagents: {
				coverage: deadlines.length ? "partial" : "unknown",
				verified: deadlines.length,
				expiresAt: deadlines[0] ?? null,
				deadlines
			}
		};
	}
	if (project.state === "available" && project.summary?.expiresAt != null && project.summary.expiresAt <= now) project = {
		...project,
		summary: {
			...project.summary,
			coverage: "stale",
			expiresAt: null,
			plans: []
		}
	};
	const sharing = project.sharing;
	if (!sharing) return project;
	const previous = project.tasks ?? [];
	const tasks = previous.filter((row) => row.expiresAt === void 0 || row.expiresAt > now).map((row) => row.machineExpiresAt !== void 0 && row.machineExpiresAt <= now && row.machine !== null ? {
		...row,
		machine: null
	} : row);
	const waits = sharing.waits.filter((row) => row.expiresAt > now);
	const absent = sharing.activityCoverage === void 0 ? "offline" : "report expired";
	const sources = sharing.sources.map((row) => row.expiresAt !== void 0 && row.expiresAt <= now && row.status !== absent ? {
		...row,
		status: absent
	} : row);
	const receiver = sharing.receiver && sharing.receiver.expiresAt > now ? sharing.receiver : null;
	if (tasks.length === previous.length && tasks.every((row, i) => row === previous[i]) && waits.length === sharing.waits.length && receiver === sharing.receiver && sources.every((row, i) => row === sharing.sources[i])) return project;
	const next = {
		...sharing,
		waits,
		receiver,
		sources,
		...sharing.activityCoverage !== void 0 && { activityCoverage: receiverActivityCoverage(sources) }
	};
	return project.state === "available" ? {
		...project,
		sharing: next,
		tasks,
		activeCount: {
			verified: tasks.filter(isRunning).length,
			coverage: sources.every((row) => row.status === "current") ? project.activeCount.coverage : "incomplete"
		}
	} : {
		...project,
		sharing: next,
		tasks
	};
}
// shared/activity-report.ts
var activityPlanSchema = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
var legacyActivitySliceRef = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
var activitySliceRef = /^[a-z0-9][a-z0-9-]*\/(?:[a-z0-9][a-z0-9.-]*|[A-Z][a-z]?)$/;
var slice$1 = string().regex(activitySliceRef);
var grant = string().regex(/^[A-Za-z0-9_-]{16,128}$/);
var reference = discriminatedUnion("kind", [
	strictObject({ kind: literal("project") }),
	strictObject({
		kind: literal("plan"),
		key: activityPlanSchema
	}),
	strictObject({
		kind: literal("slice"),
		key: slice$1
	})
]);
var execution = discriminatedUnion("source", [
	strictObject({ source: literal("unknown") }),
	strictObject({ source: literal("reporter") }),
	strictObject({
		source: literal("environment"),
		key: hashSchema
	})
]);
var match = {
	assignmentKey: hashSchema,
	runKey: hashSchema,
	t3Key: hashSchema.optional(),
	execution,
	observedAt: countSchema
};
var role = _enum([
	"implementation",
	"planning",
	"review",
	"session"
]);
var currentState = _enum([
	"reserved",
	"pending",
	"started"
]);
var assignments = discriminatedUnion("kind", [
	strictObject({
		kind: literal("current"),
		...match,
		reference,
		role,
		state: currentState,
		firstObservedAt: countSchema,
		startedAt: countSchema.optional()
	}),
	strictObject({
		kind: literal("binding"),
		...match,
		t3Key: hashSchema,
		firstObservedAt: countSchema,
		reference: union([reference.options[1], reference.options[2]]),
		role
	}),
	strictObject({
		kind: literal("suppression"),
		...match
	})
]);
var sample = strictObject({
	t3Key: hashSchema,
	observedAt: countSchema,
	boundOnly: literal(true).optional(),
	state: currentState.exclude(["reserved"]),
	execution: union([execution.options[1], execution.options[2]])
});
var transition = strictObject({
	runKey: hashSchema,
	sliceRef: slice$1,
	state: sliceReportSchema.shape.state,
	at: countSchema,
	lastResetAt: countSchema.optional()
});
var sampleHealthSchema = _enum([
	"disabled",
	"unread",
	"ok",
	"failed"
]);
var childProof = strictObject({
	key: hashSchema,
	observedAt: countSchema,
	t3: literal(true).optional(),
	environment: hashSchema.optional(),
	assignment: hashSchema.optional()
}).refine((proof) => proof.t3 ? proof.environment !== void 0 : proof.assignment !== void 0);
function legacyAssignment(row) {
	return row.kind === "suppression" || row.role !== "session" && (row.reference.kind !== "slice" || legacyActivitySliceRef.test(row.reference.key));
}
strictObject({
	version: union([
		literal(1),
		literal(2),
		literal(3)
	]),
	grantId: grant,
	readHealth: _enum(["ok", "partial"]),
	sampleHealth: sampleHealthSchema,
	correlationIncomplete: literal(true).optional(),
	environments: array(strictObject({
		key: hashSchema,
		observedAt: countSchema
	})),
	assignments: array(assignments),
	samples: array(sample),
	transitions: array(transition),
	children: strictObject({
		coverage: _enum([
			"complete",
			"partial",
			"unknown"
		]),
		proofs: array(childProof).max(128)
	}).optional()
}).refine((report) => report.version === 3 || report.children === void 0, "Child proofs require feed version 3").refine((report) => report.version >= 2 || report.correlationIncomplete === void 0 && report.assignments.every(legacyAssignment) && report.transitions.every((row) => legacyActivitySliceRef.test(row.sliceRef)), "Activity requires feed version 2").refine((report) => report.assignments.every((row) => row.kind === "suppression" || row.firstObservedAt <= row.observedAt && (row.kind !== "current" || row.startedAt === void 0 || row.startedAt <= row.observedAt)) && report.transitions.every((row) => row.lastResetAt === void 0 || row.lastResetAt <= row.at), "Invalid activity evidence time").refine((report) => report.sampleHealth === "ok" || report.sampleHealth === "failed" || report.samples.length === 0 && report.environments.length === 0, "Sampling must run before a report can include samples");
// shared/companion-changes.ts
var COMPANION_CHANGES = "/api/receiver/companion-changes/v1";
var COMPANION_POSITION_PREFIX = "upshot.companion.position.";
var state = _enum([
	"pending",
	"passed",
	"failed",
	"other"
]);
var changeRef = string().max(193).regex(activitySliceRef);
var change = discriminatedUnion("kind", [
	strictObject({
		kind: _enum([
			"request",
			"answered",
			"picked-up",
			"resumed"
		]),
		action: uuid(),
		ref: changeRef.nullable(),
		at: countSchema
	}),
	strictObject({
		kind: literal("slice"),
		ref: changeRef,
		from: sliceStateSchema,
		to: sliceStateSchema,
		at: countSchema
	}),
	strictObject({
		kind: literal("checks"),
		ref: changeRef,
		state,
		at: countSchema
	})
]);
var changeRead = strictObject({
	project: hashSchema,
	cursor: uuid().nullable()
});
var changePage = strictObject({
	cursor: uuid(),
	gap: boolean(),
	partial: boolean(),
	more: boolean(),
	rows: array(change).max(24)
});
var PLAN_DETAIL_EVENTS = "application/vnd.upshot.plan-detail-events+json";
var DETAIL_SETTINGS_PATH = "/api/settings/machines/plan-detail";
strictObject({
	enabled: boolean(),
	revision: int().positive()
});
var detailSettings = strictObject({
	revision: hashSchema,
	projects: array(strictObject({
		grant: uuid(),
		enabled: boolean(),
		status: _enum([
			"waiting",
			"off",
			"pending",
			"current",
			"delayed",
			"failed",
			"capacity",
			"too-large",
			"incompatible"
		])
	}))
});
strictObject({
	grant: uuid(),
	enabled: boolean(),
	revision: hashSchema
});
function redactExcerpt(text) {
	return text.replace(/\b(?:comments?|PRs?|pull requests?)(?:\s+(?:title|body|description))?\s*[:=“"].*/iu, "…").replace(/(?:\b(?:PRs?|pull[\s\p{Pd}]requests?)\s*(?:\p{Pd}\s*)?#?\d+|#\d+).*/iu, "…").replace(/\b(?:main|master|trunk|develop|HEAD|FETCH_HEAD|ORIG_HEAD)\b/gu, "…").replace(/(?<!\S)\S+(?=\s+branch\b(?!\s+picker(?=$|[\s.,;:!?])))/giu, "…").replace(/(?<![\p{L}\p{N}_-])branch(?!\s+picker(?=$|[\s.,;:!?]))(?:\s+(?:named?|called|is))?[\s:=]+\S+|\bgit (?:checkout|switch)\s+(?:-\S+\s+)?\S+/giu, "…").replace(/\S+/gu, (word) => {
		if (/^CI\/CD[.,;:!?]?$/u.test(word)) return word;
		return /[\\/@#]|(?:https?|ftp|file|mailto):|\.[\p{L}_][\p{L}\p{N}_-]*|\b[a-f0-9]{7,64}\b/iu.test(word) ? "…" : word;
	});
}
function safeExcerpt(text) {
	return text.isWellFormed() && !/[\p{C}<>*_\x60~\[\]{}]|^(?:[-+>]|[0-9]+\.)\s/iu.test(text) && redactExcerpt(text) === text;
}
var excerpt = (max) => strictObject({
	text: string().max(max * 2).refine((value) => safeExcerpt(value) && Array.from(value).length <= max),
	quality: _enum([
		"full",
		"shortened",
		"partial",
		"omitted"
	])
}).refine((row) => row.quality === "omitted" ? !row.text : row.quality === "full" || !!row.text);
var plan = summaryPlans.element;
var slice = plan.shape.slices.element.extend({
	title: excerpt(160),
	summary: excerpt(480),
	merge: planSliceSchema.shape.merge,
	gated: boolean(),
	ready: boolean(),
	waits: countSchema,
	targets: array(tuple([int().min(0).max(511), boolean()])).max(512)
});
var detailPlans = array(plan.extend({
	title: excerpt(160),
	slices: array(slice).max(512)
})).max(128).refine((plans) => {
	const slices = plans.flatMap((row) => row.slices);
	return slices.length <= 512 && new Set(plans.map((row) => row.key)).size === plans.length && plans.every((row) => new Set(row.slices.map((one) => one.id)).size === row.slices.length) && slices.every((row) => new Set(row.targets.map(([n]) => n)).size === row.targets.length && row.targets.every(([n]) => n < slices.length));
});
function detailGraph(plans) {
	const rows = plans.flatMap((plan) => plan.slices.map((slice) => ({
		...slice,
		ref: plan.key + "/" + slice.id
	})));
	const refs = rows.map((row) => row.ref);
	const dependents = new Map();
	for (const row of rows) for (const [index] of row.targets) {
		const links = dependents.get(index) ?? [];
		links.push(row.ref);
		dependents.set(index, links);
	}
	return {
		plans: plans.map(({ key, title, state, slices }) => ({
			key,
			title,
			state,
			merged: slices.filter((row) => row.state === "merged").length,
			total: slices.length
		})),
		slices: rows.map(({ targets, ...row }, index) => ({
			...row,
			dependents: dependents.get(index) ?? [],
			dependsOn: targets.map(([n, resolved]) => ({
				target: string().parse(refs[n]),
				resolved
			}))
		}))
	};
}
strictObject({
	project: hashSchema,
	revision: uuid()
});
var entry = strictObject({
	project: hashSchema,
	source: machineLabel,
	revision: uuid().nullable(),
	readAt: countSchema.nullable(),
	expiresAt: countSchema.nullable(),
	coverage: _enum([
		"current",
		"last-known",
		"unavailable"
	]),
	refresh: _enum([
		"ok",
		"delayed",
		"failed",
		"too-large",
		"capacity"
	]),
	reason: _enum([
		"off",
		"permission",
		"incompatible",
		"unavailable"
	]).optional()
});
var detailIndex = strictObject({
	now: countSchema,
	projects: array(entry)
});
var detailCopy = strictObject({
	now: countSchema,
	project: entry,
	plans: detailPlans
});
// shared/hub-threads.ts
var THREADS_PATH = "/api/hub-threads";
var T3_APP = "https://app.t3.codes/";
var threadPullSchema = object({
	host: string().max(253).regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/),
	repository: string().max(200).regex(/^[\w.-]+\/[\w.-]+$/),
	number: int().positive(),
	state: _enum([
		"open",
		"merged",
		"closed",
		"unknown"
	]).catch("unknown")
});
function inThreadRepository(pull, origin) {
	return origin?.host === pull.host && origin.repository === pull.repository.toLowerCase();
}
var threadsSwitchSchema = strictObject({ isOn: boolean() });
var hubThreadSchema = object({
	key: hashSchema,
	title: string(),
	state: _enum([
		"working",
		"answered",
		"waiting",
		"stopped",
		"unknown"
	]),
	startedAt: timeSchema,
	changedAt: timeSchema,
	link: string().startsWith(T3_APP).nullable(),
	start: object({
		press: uuid(),
		kind: string()
	}).optional(),
	pulls: array(threadPullSchema).max(20).optional()
});
var UNREAD = [
	"off",
	"closed",
	"unsupported",
	"unreadable"
];
var hubThreadsSchema = discriminatedUnion("state", [object({
	state: literal("read"),
	threads: array(hubThreadSchema),
	more: countSchema,
	moreThreads: array(hashSchema).optional(),
	moreStarts: array(uuid()).optional(),
	unlisted: array(uuid()).optional()
}), object({ state: _enum(UNREAD) })]);
var threadMessageSchema = object({
	from: _enum([
		"sent",
		"agent",
		"t3"
	]),
	text: string()
});
var waitingSchema = object({
	questions: countSchema,
	permissions: countSchema,
	digest: hashSchema
}).nullable();
var threadMessagesSchema = discriminatedUnion("state", [object({
	state: literal("read"),
	messages: array(threadMessageSchema).max(6),
	waiting: waitingSchema,
	seen: hashSchema.optional()
}), object({ state: _enum([...UNREAD, "gone"]) })]);
strictObject({ project: hashSchema });
strictObject({
	project: hashSchema,
	thread: hashSchema
});
var demoT3Schema = strictObject({ t3: _enum([
	"answers",
	"closed",
	"quiet",
	"unsure",
	"lost"
]) });
var LONGEST_TEXT = 8e3;
var LONGEST_TITLE = 80;
var choiceKindSchema = _enum([
	"idea",
	"fix",
	"question"
]);
var startKindSchema = _enum([...choiceKindSchema.options, "build"]);
function buildSentence(slice) {
	return `Use upshot-build to build ${slice}.`;
}
var VISIBLE = /[^\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;
function titleOf(text) {
	const line = text.toWellFormed().split(/[\r\n\u2028\u2029]/).find((one) => VISIBLE.test(one)) ?? "";
	return Array.from(line.replace(/\p{Cc}/gu, " ").slice(Math.max(0, line.search(VISIBLE)))).slice(0, LONGEST_TITLE).join("").trimEnd();
}
var pressSchema = uuid();
var runSchema = string().max(100);
strictObject({
	project: hashSchema,
	press: pressSchema,
	run: runSchema,
	kind: startKindSchema,
	text: string().max(LONGEST_TEXT).refine((text) => titleOf(text) !== ""),
	replaces: pressSchema.optional()
});
var startStateSchema = _enum([
	"starting",
	"not-started",
	"started",
	"unclear"
]);
var startReasonSchema = _enum([
	"closed",
	"unsupported",
	"unreadable",
	"off",
	"stopped",
	"failed",
	"no-code"
]);
var hubStartSchema = object({
	press: pressSchema,
	title: string(),
	kind: string(),
	pressedAt: timeSchema,
	state: startStateSchema,
	reason: startReasonSchema.nullable(),
	thread: hashSchema.nullable()
});
var hubStartsSchema = discriminatedUnion("state", [object({
	state: literal("read"),
	starts: array(hubStartSchema)
}), object({ state: literal("off") })]);
var startAnswerSchema = discriminatedUnion("state", [object({
	state: literal("accepted"),
	isNew: boolean(),
	start: hubStartSchema
}), object({ state: literal("off") })]);
strictObject({
	project: hashSchema,
	press: pressSchema,
	run: runSchema
});
var pressAnswerSchema = discriminatedUnion("state", [object({
	state: literal("known"),
	start: hubStartSchema
}), object({ state: _enum([
	"never",
	"forgotten",
	"off"
]) })]);
strictObject({
	project: hashSchema,
	press: pressSchema,
	thread: hashSchema.optional()
});
var lookAnswerSchema = discriminatedUnion("state", [
	object({
		state: literal("record"),
		start: hubStartSchema
	}),
	object({
		state: literal("several"),
		matches: array(hubThreadSchema).min(1)
	}),
	object({ state: _enum([
		"none",
		"gone",
		...UNREAD
	]) })
]);
strictObject({
	project: hashSchema,
	press: pressSchema
});
// shared/hub.ts
var targetsSchema = array(object({
	plan: planNameSchema,
	slice: sliceRefSchema.nullable()
}));
var hubPlanSchema = object({
	...planSchema.shape,
	firstSeenAt: timeSchema.nullable(),
	unreadableSlices: countSchema,
	area: string().optional(),
	follows: string().optional(),
	replacedBy: object({
		text: string(),
		targets: targetsSchema
	}).optional(),
	retired: string().optional(),
	affects: object({
		areas: array(string()),
		unknown: array(string())
	}).optional()
});
var hubHistoryStatusSchema = _enum([
	"available",
	"shallow",
	"limit",
	"unavailable"
]);
var hubUnavailableReasonSchema = _enum([
	"no-default-branch",
	"unreadable",
	"invalid-data",
	"no-answer",
	"missing-folder"
]);
var hubActivityItemSchema = object({
	id: string(),
	title: string(),
	role: taskSchema.shape.role,
	startedAt: timeSchema.nullable(),
	notFound: string().nullable(),
	sessions: array(hashSchema).optional(),
	branches: array(string().min(1).max(120)).max(32).optional(),
	project: string().optional()
});
var hubActivitySchema = object({
	partial: boolean(),
	items: array(hubActivityItemSchema)
});
var identity = {
	id: hashSchema,
	name: string()
};
var hubSectionSchema = discriminatedUnion("status", [object({
	...identity,
	status: literal("available"),
	branch: string().min(1),
	commit: string().regex(/^[0-9a-f]{40,64}$/),
	noPlans: boolean(),
	history: hubHistoryStatusSchema,
	plans: array(hubPlanSchema),
	slices: array(sliceSchema),
	problems: array(string()),
	activity: hubActivitySchema.optional(),
	origin: threadPullSchema.pick({
		host: true,
		repository: true
	}).optional().catch(void 0),
	areas: array(string()).optional(),
	projects: array(object({
		name: string(),
		folder: string().optional()
	})).optional(),
	sessionPlans: array(object({
		session: hashSchema,
		plans: array(planNameSchema)
	})).optional(),
	replacements: array(object({
		slice: sliceRefSchema,
		text: string(),
		targets: targetsSchema
	})).optional()
}), object({
	...identity,
	status: literal("unavailable"),
	reason: hubUnavailableReasonSchema
})]);
var phoneTargetsSchema = array(strictObject({
	plan: planNameSchema,
	slice: sliceRefSchema.nullable()
}));
var phoneHubPlanSchema = strictObject({
	name: planNameSchema,
	title: string(),
	state: planSchema.shape.state,
	firstSeenAt: timeSchema.nullable(),
	unreadableSlices: countSchema,
	area: string().optional(),
	follows: string().optional(),
	replacedBy: strictObject({
		text: string(),
		targets: phoneTargetsSchema
	}).optional(),
	retired: string().optional(),
	affects: strictObject({
		areas: array(string()),
		unknown: array(string())
	}).optional()
});
var phoneHubSliceSchema = strictObject({
	id: string(),
	ref: sliceRefSchema,
	plan: planNameSchema,
	title: string(),
	state: sliceSchema.shape.state,
	merge: sliceSchema.shape.merge,
	gates: string().nullable(),
	dependsOn: array(strictObject({
		text: string(),
		resolved: boolean(),
		target: sliceRefSchema.nullable()
	})),
	prs: array(strictObject({
		number: countSchema,
		url: url().nullable()
	}))
});
var phoneHubActivityItemSchema = strictObject({
	title: string(),
	role: taskSchema.shape.role,
	startedAt: timeSchema.nullable(),
	notFound: string().nullable()
});
var phoneHubReasonSchema = _enum([
	"no-default-branch",
	"unreadable",
	"invalid-data",
	"no-answer"
]);
var phoneHubSectionSchema = discriminatedUnion("status", [strictObject({
	...identity,
	status: literal("available"),
	branch: string().min(1),
	commit: string().regex(/^[0-9a-f]{40,64}$/),
	noPlans: boolean(),
	history: hubHistoryStatusSchema,
	plans: array(phoneHubPlanSchema),
	slices: array(phoneHubSliceSchema),
	areas: array(string()),
	replacements: array(strictObject({
		slice: sliceRefSchema,
		text: string(),
		targets: phoneTargetsSchema
	})),
	activity: strictObject({
		olderMayBeMissing: literal(true),
		items: array(phoneHubActivityItemSchema)
	})
}), strictObject({
	...identity,
	status: literal("unavailable"),
	reason: phoneHubReasonSchema
})]);
function buildableSlice({ plans, slices }, ref) {
	const slice = slices.find((one) => one.ref === ref);
	if (slice === void 0 || slice.state !== "proposed" && slice.state !== "authorized") return null;
	const plan = plans.find(({ name }) => name === slice.plan);
	return plan === void 0 || plan.state === "superseded" ? null : slice;
}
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
	action: localAction.optional(),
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
		name: templateLiteral(["hub:", string().regex(/^[0-9a-f]{64}$/)]),
		data: hubSectionSchema
	}),
	object({
		...envelope,
		name: templateLiteral(["phone-hub:", string().regex(/^[0-9a-f]{64}$/)]),
		data: phoneHubSectionSchema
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
function isPhoneHubSection(section) {
	return section.name.startsWith("phone-hub:");
}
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
	object({ event: literal("heartbeat") }),
	object({
		event: literal("plan-detail"),
		index: detailIndex
	}),
	object({
		event: literal("workspace"),
		visible: array(string().max(512)).max(32),
		questionCoverageUnchanged: boolean().optional()
	})
]);
// client/connection/index.ts
var SAVED = "upshot.";
var SIGN_IN = `${SAVED}sign-in`;
var SIGN_OUT = `${SAVED}sign-out`;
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
	keepSignIn(signInSchema.parse(await readAnswer(await send("POST", "/api/sign-in", {
		body: { ticket },
		deadline: AbortSignal.timeout(DEADLINE)
	}))));
}
async function pairPhone(code, name) {
	const response = await send("POST", "/api/pair", {
		body: {
			code,
			name
		},
		deadline: AbortSignal.timeout(DEADLINE)
	});
	if (response.status === 404) throw new ConnectionProblem("refused", "not-found");
	const answer = signInSchema.parse(await readAnswer(response));
	forgetCompanionPositions();
	keepSignIn(answer);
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
function onSignOut(signedOut) {
	addEventListener("storage", ({ key, newValue }) => {
		if (key === SIGN_OUT && newValue !== null) signedOut();
	});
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
async function ask(method, path, schema, body, signal, report = "connection", accept) {
	try {
		const timeout = AbortSignal.timeout(DEADLINE);
		const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
		const answer = schema.safeParse(await readAnswer(await request(method, path, {
			body,
			deadline,
			accept
		})));
		if (!answer.success) throw new ConnectionProblem("unreadable");
		return answer.data;
	} catch (error) {
		if (!signal?.aborted && error instanceof ConnectionProblem && error.reason !== "refused" && (report === "connection" || error.reason === "different-server" || error.reason === "signed-out" || error.reason === "sign-in-needed")) tellTrouble(error.reason);
		throw error;
	}
}
async function* events(leaving, accept) {
	const opening = new AbortController();
	const timer = setTimeout(() => {
		opening.abort();
	}, DEADLINE);
	const response = await request("GET", "/api/events", {
		deadline: AbortSignal.any([leaving, opening.signal]),
		accept
	}).finally(() => {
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
	if (savedSignIn()?.token === saved.token) {
		localStorage.removeItem(SIGN_IN);
		forgetCompanionPositions();
	}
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
function keepSignIn(answer) {
	localStorage.setItem(SIGN_IN, JSON.stringify(answer));
	removeEventListener("storage", removeLateSave);
}
function forgetCompanionPositions() {
	for (const name of Object.keys(localStorage)) if (name.startsWith("upshot.companion.position.")) localStorage.removeItem(name);
}
function deleteSaved() {
	addEventListener("storage", removeLateSave);
	localStorage.removeItem(SIGN_IN);
	for (const name of Object.keys(localStorage)) if (name.startsWith(SAVED)) localStorage.removeItem(name);
	localStorage.setItem(SIGN_OUT, "now");
	localStorage.removeItem(SIGN_OUT);
}
function removeLateSave(event) {
	const { key, newValue, storageArea } = event;
	if (storageArea !== localStorage || key === null || newValue === null || !key.startsWith(SAVED)) return;
	if (isSignedIn()) removeEventListener("storage", removeLateSave);
	else if (key !== SIGN_IN) localStorage.removeItem(key);
}
async function prove({ publicKey }, deadline, run) {
	const challenge = toText(crypto.getRandomValues(new Uint8Array(32)));
	const response = await send("POST", "/api/proof", {
		body: {
			challenge,
			address: PAGE.supportsTailnet && location.hostname !== "127.0.0.1" ? location.origin : void 0
		},
		deadline
	});
	if ([
		502,
		503,
		504
	].includes(response.status)) throw new ConnectionProblem("unreachable");
	if (!response.ok) throw new ConnectionProblem("unverified");
	const answer = proofSchema.safeParse(await readJson(response));
	if (!answer.success) throw new ConnectionProblem("unverified");
	const text = new TextEncoder().encode(proofText(location.origin, answer.data.run, challenge));
	const algorithm = {
		name: "ECDSA",
		namedCurve: "P-256",
		hash: "SHA-256"
	};
	let proven;
	try {
		const signature = toBytes(answer.data.signature);
		if (signature.length !== 64) throw new ConnectionProblem("unverified");
		const key = await crypto.subtle.importKey("spki", toBytes(publicKey), algorithm, false, ["verify"]);
		proven = await crypto.subtle.verify(algorithm, key, signature, text);
	} catch {
		throw new ConnectionProblem("unverified");
	}
	if (!proven || run !== void 0 && run !== answer.data.run) throw new ConnectionProblem("different-server");
}
async function enterReceiverAdmin(ticket, leave) {
	const startup = AbortSignal.any([leave.signal, AbortSignal.timeout(DEADLINE)]);
	const auth = receiverSignIn.safeParse(await readAnswer(await send("POST", receiverTicketPath, {
		body: { ticket },
		deadline: startup
	})));
	if (!auth.success) throw new ConnectionProblem("unreadable");
	const { token, run } = auth.data;
	const connected = async (method, path, deadline, body) => {
		await prove(auth.data, deadline, run);
		deadline.throwIfAborted();
		return send(method, path, {
			body,
			token,
			deadline
		});
	};
	let timer = setTimeout(() => {
		leave.abort();
	}, DEADLINE);
	try {
		await prove(auth.data, startup, run);
		const response = await send("GET", receiverSessionPath, {
			token,
			deadline: leave.signal
		});
		if (!response.ok) await readAnswer(response);
		const reader = response.body?.getReader();
		if (!reader || (await reader.read()).done) throw new ConnectionProblem("unreachable");
		clearTimeout(timer);
		const watch = async () => {
			try {
				for (;;) {
					timer = setTimeout(() => {
						leave.abort();
					}, receiverHeartbeat * 3);
					const { done } = await reader.read();
					clearTimeout(timer);
					if (done) return;
				}
			} catch {} finally {
				clearTimeout(timer);
				leave.abort();
			}
		};
		const lost = watch();
		const ask = async (method, path, schema, body) => {
			const deadline = AbortSignal.any([leave.signal, AbortSignal.timeout(DEADLINE)]);
			try {
				const response = await connected(method, path, deadline, body);
				if (response.status === 401) throw new ConnectionProblem("sign-in-needed");
				const result = schema.safeParse(await readAnswer(response));
				if (!result.success) throw new ConnectionProblem("unreadable");
				return result.data;
			} catch (error) {
				if (!(error instanceof ConnectionProblem) || error.reason !== "refused") leave.abort();
				throw error;
			}
		};
		return {
			connection: {
				ask,
				async signOut() {
					try {
						await connected("POST", "/api/sign-out", AbortSignal.timeout(DEADLINE), {});
					} finally {
						leave.abort();
					}
				}
			},
			lost
		};
	} catch (error) {
		clearTimeout(timer);
		leave.abort();
		throw error;
	}
}
async function send(method, path, { body, token, deadline, accept }) {
	try {
		return await fetch(path, {
			method,
			headers: {
				...body === void 0 ? {} : { "content-type": "application/json" },
				...token === void 0 ? {} : { authorization: `Bearer ${token}` },
				...accept === void 0 ? {} : { accept }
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
	const body = await readJson(response);
	if (response.ok) return body;
	const problem = problemSchema.safeParse(body).data?.error;
	if (response.status === 503 && isStopping(problem)) throw new ConnectionProblem("unreachable");
	throw new ConnectionProblem("refused", problem?.code, problem?.message);
}
async function readJson(response) {
	const text = await response.text().catch(() => {
		throw new ConnectionProblem("unreachable");
	});
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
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
// client/zone/index.ts
var chosen;
function showTimesIn(zone) {
	chosen = zone === "utc" ? "UTC" : void 0;
}
function shownZone() {
	return chosen;
}
// client/data/store.ts
var nothing = (stream) => ({
	stream,
	isDemo: false,
	isUpdated: false,
	refusal: null,
	now: 0,
	activityNow: 0,
	contactAt: null,
	sections: {},
	workspace: null,
	planDetails: null,
	history: [],
	historySources: null
});
var held = hookstate(nothing("connecting"));
function currentData() {
	return held.get({ noproxy: true });
}
function show(changes) {
	held.merge(changes);
}
function replaceAll(sections) {
	const server = sections.find(({ name }) => name === "server");
	if (server !== void 0) applyZone(server);
	held.sections.set(Object.fromEntries(sections.map((section) => [section.name, section])));
}
function replaceOne(section) {
	if (section.name !== "overview") {
		applyZone(section);
		held.sections.merge({ [section.name]: section });
		return;
	}
	const listed = new Set(section.data.projects.map(({ id }) => id));
	replaceAll([...currentSections().filter(({ name }) => {
		if (name === "overview") return false;
		if (name.startsWith("project:")) return listed.has(name.slice(8));
		if (name.startsWith("hub:")) return listed.has(name.slice(4));
		if (name.startsWith("phone-hub:")) return listed.has(name.slice(10));
		return true;
	}), section]);
}
function applyZone(section) {
	if (section.name === "server") showTimesIn(section.data.settings?.general.timeZone ?? DEFAULT_GENERAL.timeZone);
}
function currentSections() {
	return Object.values(currentData().sections).filter((section) => section !== void 0);
}
var forgetting = new Set();
function onForget(forget) {
	forgetting.add(forget);
}
function clear(stream) {
	for (const forget of forgetting) forget();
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
function useReceiverWorkspace() {
	return useHookstate(held.workspace).get({ noproxy: true });
}
function useHeldPlanDetails() {
	return useHookstate(held.planDetails).get({ noproxy: true });
}
function useTimelineHistory() {
	return useHookstate(held.history).get({ noproxy: true });
}
function useHistorySources() {
	return useHookstate(held.historySources).get({ noproxy: true });
}
function useIsDemo() {
	return useHookstate(held.isDemo).get();
}
function useRefusal() {
	return useHookstate(held.refusal).get();
}
function useNow() {
	useGeneral();
	return useHookstate(held.now).get();
}
function useActivityNow() {
	return useHookstate(held.activityNow).get();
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
	const sections = useHookstate(held.sections);
	const now = useHookstate(held.activityNow).get();
	if (section?.name !== "overview") return null;
	const projects = section.data.projects.flatMap(({ id }) => {
		const one = sections.nested(`project:${id}`).get({ noproxy: true });
		return one && isProject(one) ? [one.data] : [];
	});
	const current = projects.map((project) => expireProjectActivity(project, now));
	return current.length === section.data.projects.length && current.some((project, i) => project !== projects[i]) ? {
		...section,
		data: overviewOf(current)
	} : section;
}
function useQuota() {
	const section = useSection("quota");
	return section?.name === "quota" ? section : null;
}
function useInbox() {
	const section = useSection("inbox");
	return section?.name === "inbox" ? section : null;
}
function useDevices() {
	const section = useSection("devices");
	return section?.name === "devices" ? section : null;
}
function useServer() {
	const section = useSection("server");
	return section?.name === "server" ? section : null;
}
function useGeneral() {
	return useServer()?.data.settings?.general ?? DEFAULT_GENERAL;
}
function useSettingsVersion() {
	return useServer()?.data.settings?.changes ?? 0;
}
function useProject(id) {
	const section = useProjectSnapshot(id);
	const now = useHookstate(held.activityNow).get();
	if (section === null) return null;
	const data = expireProjectActivity(section.data, now);
	return data === section.data ? section : {
		...section,
		data
	};
}
function useProjectSnapshot(id) {
	const section = useSection(`project:${id ?? ""}`);
	return section !== null && isProject(section) ? section : null;
}
function useHub(id) {
	const section = useSection(`hub:${id ?? ""}`);
	return section !== null && isHub(section) ? section : null;
}
function useProjects() {
	const overview = useOverview();
	const sections = useHookstate(held.sections);
	const now = useHookstate(held.activityNow).get();
	return (overview?.data.projects ?? []).flatMap(({ id }) => {
		const section = sections.nested(`project:${id}`).get({ noproxy: true });
		return section !== void 0 && isProject(section) ? [expireProjectActivity(section.data, now)] : [];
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
function usePhoneHub(id) {
	const section = useSection(`phone-hub:${id ?? ""}`);
	return section !== null && isPhoneHubSection(section) ? section : null;
}
function isProject(section) {
	return section.name.startsWith("project:");
}
function isHub(section) {
	return section.name.startsWith("hub:");
}
// client/data/answer.ts
function useAnswer(path, schema, version, report) {
	const isConnected = useIsConnected();
	const [held, setHeld] = import_react.useState({
		data: null,
		problem: null
	});
	const asked = import_react.useRef(0);
	const reload = import_react.useCallback(async () => {
		asked.current += 1;
		const own = asked.current;
		try {
			const data = await ask("GET", path, schema, void 0, void 0, report);
			if (own === asked.current) setHeld({
				data,
				problem: null
			});
			return data;
		} catch (error) {
			if (!(error instanceof ConnectionProblem)) throw error;
			if (own === asked.current) setHeld(({ data }) => ({
				data,
				problem: error
			}));
			return null;
		}
	}, [
		path,
		schema,
		report
	]);
	const accept = import_react.useCallback((data) => {
		asked.current += 1;
		setHeld({
			data,
			problem: null
		});
	}, []);
	import_react.useEffect(() => {
		if (isConnected) reload();
	}, [
		isConnected,
		reload,
		version
	]);
	return {
		...held,
		reload,
		accept
	};
}
// shared/timeline-history.ts
var HISTORY_AGE = 2592e5;
var HISTORY_SETTINGS_PATH = "/api/settings/machines/history";
var time = countSchema.max(Date.UTC(9999, 0));
var index = countSchema.max(1023);
var title = string().min(1).max(160).regex(/^[^\p{C}]+$/u).nullable();
var planKey$1 = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
var sliceKey = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,63}$/);
var sampleState = _enum(["pending", "started"]);
var endState = _enum([
	"completed",
	"cancelled",
	"failed"
]);
var transitionState = _enum([
	"queued",
	"dependency",
	"ci",
	"approval",
	"resumed",
	"cancelled",
	"reset"
]);
var event = union([
	tuple([literal("start"), time]),
	tuple([
		literal("sample"),
		time,
		time,
		sampleState
	]).refine(([, first, last]) => first <= last),
	tuple([
		literal("transition"),
		time,
		transitionState
	]),
	tuple([
		literal("end"),
		time,
		endState
	])
]);
var historyEvidence = strictObject({
	attempt: hashSchema,
	run: hashSchema,
	plan: tuple([planKey$1, title]).nullable(),
	slice: tuple([sliceKey, title]).nullable(),
	role: _enum([
		"implementation",
		"planning",
		"review",
		"session",
		"coordinator"
	]),
	execution: union([_enum(["unknown", "reporter"]), hashSchema]),
	events: array(event).min(1).max(1024)
}).refine((row) => row.plan !== null || row.slice === null);
var group = tuple([
	hashSchema,
	index,
	index.nullable(),
	index.nullable(),
	historyEvidence.shape.role,
	historyEvidence.shape.execution,
	historyEvidence.shape.events
]);
var coverage = strictObject({
	earliest: time.nullable(),
	missing: countSchema,
	rejected: countSchema,
	omittedGroups: countSchema,
	omittedEvents: countSchema
});
var historyRecords = strictObject({
	runs: array(hashSchema).max(1024),
	plans: array(tuple([planKey$1, title])).max(1024),
	slices: array(tuple([
		index,
		sliceKey,
		title
	])).max(1024),
	groups: array(group).max(1024),
	coverage
}).refine(({ runs, plans, slices, groups, coverage }) => {
	const unique = (keys) => new Set(keys).size === keys.length;
	if (!unique(runs) || !unique(plans.map((row) => row[0])) || !unique(slices.map(([plan, key]) => JSON.stringify([plan, key]))) || !unique(groups.map((row) => row[0]))) return false;
	const usedRuns = new Set(), usedPlans = new Set(), usedSlices = new Set();
	let earliest = 1e400;
	for (const [, run, plan, slice, , , events] of groups) {
		if (!runs[run] || plan !== null && !plans[plan] || slice !== null && (plan === null || slices[slice]?.[0] !== plan)) return false;
		usedRuns.add(run);
		if (plan !== null) usedPlans.add(plan);
		if (slice !== null) usedSlices.add(slice);
		let previous = -1;
		for (const [, at] of events) {
			if (at < previous) return false;
			earliest = Math.min(earliest, at);
			previous = at;
		}
	}
	return usedRuns.size === runs.length && usedPlans.size === plans.length && usedSlices.size === slices.length && coverage.earliest === (Number.isFinite(earliest) ? earliest : null);
}, "Invalid history references, ordering or coverage");
discriminatedUnion("kind", [strictObject({
	kind: literal("history"),
	readAt: time,
	records: historyRecords
}), strictObject({
	kind: literal("failed"),
	readAt: time
})]);
strictObject({
	revision: int().positive(),
	enabled: boolean()
});
var historySettings = strictObject({
	revision: hashSchema,
	compatibility: _enum([
		"ready",
		"incompatible",
		"unavailable"
	]),
	projects: array(strictObject({
		grant: uuid(),
		enabled: boolean(),
		capacity: literal(true).optional()
	})).max(16)
});
strictObject({
	revision: hashSchema,
	grant: uuid(),
	enabled: boolean()
});
var revision = uuid();
var historyEntry = strictObject({
	scope: uuid(),
	revision
}).extend({
	project: hashSchema,
	source: machineLabel,
	readAt: time,
	expiresAt: time,
	evidenceOffset: int().min(-5e3).max(0),
	refresh: _enum(["ok", "stale"]),
	coverage
});
var historySourceStatus = strictObject({
	project: hashSchema,
	source: machineLabel,
	liveSource: uuid(),
	scope: revision.nullable(),
	state: _enum([
		"available",
		"off",
		"expired",
		"waiting"
	])
});
var historyIndex = strictObject({
	now: time,
	scopes: array(historyEntry).max(32),
	sources: array(historySourceStatus).optional()
});
var historyCopy = strictObject({
	now: time,
	scope: historyEntry,
	records: historyRecords
});
function unpackHistory({ runs, plans, slices, groups }) {
	return groups.flatMap(([attempt, runIndex, planIndex, sliceIndex, role, execution, events]) => {
		const run = runs[runIndex];
		const plan = planIndex === null ? null : plans[planIndex];
		const slice = sliceIndex === null ? null : slices[sliceIndex];
		if (!run || plan === void 0 || slice === void 0) return [];
		return [{
			attempt,
			run,
			plan,
			slice: slice && [slice[1], slice[2]],
			role,
			execution,
			events
		}];
	});
}
function packHistory(rows, counts) {
	const runs = [], plans = [], slices = [];
	const runIndexes = new Map(), planIndexes = new Map(), sliceIndexes = new Map();
	function add(items, indexes, key, item) {
		const known = indexes.get(key);
		if (known !== void 0) return known;
		const next = items.length;
		items.push(item);
		indexes.set(key, next);
		return next;
	}
	let earliest = 1e400;
	return {
		runs,
		plans,
		slices,
		groups: rows.map(({ attempt, run, plan, slice, role, execution, events }) => {
			for (const [, at] of events) earliest = Math.min(earliest, at);
			const runIndex = add(runs, runIndexes, run, run);
			const planIndex = plan && add(plans, planIndexes, plan[0], plan);
			return [
				attempt,
				runIndex,
				planIndex,
				planIndex !== null && slice ? add(slices, sliceIndexes, JSON.stringify([planIndex, slice[0]]), [planIndex, ...slice]) : null,
				role,
				execution,
				events
			];
		}),
		coverage: {
			...counts,
			earliest: Number.isFinite(earliest) ? earliest : null
		}
	};
}
function currentHistory(records, now, skew = 0) {
	const boundary = now - HISTORY_AGE - skew;
	return packHistory(unpackHistory(records).flatMap((row) => {
		const events = row.events.flatMap((item) => {
			if (item[0] === "sample") return item[2] <= boundary ? [] : [[
				"sample",
				Math.max(item[1], boundary),
				item[2],
				item[3]
			]];
			return item[1] <= boundary ? [] : [item];
		});
		return events.length ? [{
			...row,
			events
		}] : [];
	}), records.coverage);
}
function historyEvidenceDeadline(copy) {
	let next = copy.scope.expiresAt;
	for (const row of copy.records.groups) for (const item of row[6]) {
		const at = item[0] === "sample" ? item[2] : item[1];
		next = Math.min(next, at + copy.scope.evidenceOffset + HISTORY_AGE);
	}
	return next;
}
// client/data/detail-reader.ts
var REFRESH = 5e3;
var DetailReader = class {
	#source;
	#show;
	#clock;
	#data = null;
	#read;
	#timer;
	#users = 0;
	#connected = false;
	#lastIndexAt = 0;
	constructor(source, show, clock) {
		this.#source = source;
		this.#show = show;
		this.#clock = clock;
	}
	subscribe() {
		if (++this.#users === 1 && this.#connected) this.#refresh();
		return () => {
			if (--this.#users === 0) queueMicrotask(() => {
				if (!this.#users) this.#clear();
			});
		};
	}
	connect(connected) {
		this.#connected = connected;
		if (!connected) {
			this.#lastIndexAt = 0;
			this.#clear();
		} else if (this.#users) this.#refresh();
	}
	notice(index) {
		if (this.#connected && this.#users && index.now >= this.#lastIndexAt) this.#refresh(index);
	}
	expire(now) {
		const data = this.#data;
		if (!data) return;
		const expired = new Set(data.index.filter((row) => row.expiresAt !== null && row.expiresAt <= now).map((row) => row.project));
		if (!expired.size) return;
		this.#publish({
			...data,
			index: data.index.map((row) => expired.has(row.project) ? {
				...row,
				revision: null,
				expiresAt: null,
				readAt: null,
				coverage: "unavailable"
			} : row),
			copies: Object.fromEntries(Object.entries(data.copies).filter(([project]) => !expired.has(project))),
			loading: [...new Set([...data.loading ?? [], ...expired])]
		});
		if (this.#connected && this.#users) this.#refresh();
	}
	#publish(data) {
		this.#data = data;
		this.#show(data);
	}
	#clear() {
		clearTimeout(this.#timer);
		this.#read?.abort();
		if (this.#data) this.#publish(null);
	}
	#refresh(notice) {
		clearTimeout(this.#timer);
		this.#read?.abort();
		const controller = this.#read = new AbortController();
		this.#load(controller.signal, notice).finally(() => {
			if (!controller.signal.aborted) this.#timer = setTimeout(() => {
				this.#refresh();
			}, REFRESH);
		});
	}
	async #load(signal, notice) {
		const active = () => !signal.aborted;
		const tick = performance.now(), wall = Date.now();
		let index;
		try {
			index = notice ?? await this.#source.index(signal);
		} catch (error) {
			if (active()) {
				const previous = this.#data;
				if (previous && error instanceof ConnectionProblem && error.reason === "unreachable") this.#publish({
					...previous,
					loading: [],
					status: "unavailable"
				});
				else this.#publish({
					index: [],
					copies: {},
					status: error instanceof ConnectionProblem && error.code === "not-found" ? "incompatible" : "unavailable"
				});
			}
			return;
		}
		if (!active() || index.now < this.#lastIndexAt) return;
		this.#lastIndexAt = index.now;
		const now = this.#clock(index.now, tick, wall);
		const copies = {};
		const valid = index.projects.filter((row) => row.revision !== null && row.expiresAt !== null && row.expiresAt > now);
		for (const row of valid) {
			const old = this.#data?.copies[row.project];
			if (!old) continue;
			if (old.revision === row.revision) copies[row.project] = old;
		}
		const data = {
			index: index.projects.map((row) => row.expiresAt !== null && row.expiresAt <= now ? {
				...row,
				revision: null,
				expiresAt: null,
				readAt: null,
				coverage: "unavailable"
			} : row),
			copies,
			loading: valid.filter((row) => !copies[row.project]).map((row) => row.project),
			status: "available"
		};
		this.#publish(data);
		for (const row of valid) {
			if (copies[row.project] || row.revision === null) continue;
			const started = performance.now(), asked = Date.now();
			const answer = await this.#source.copy(row.project, row.revision, signal).catch(() => null);
			if (!active()) return;
			const latest = this.#data;
			if (!latest) continue;
			const loading = latest.loading?.filter((project) => project !== row.project) ?? [];
			const selected = answer?.project;
			if (!(answer && selected?.project === row.project && selected.revision === row.revision && selected.source === row.source && selected.coverage !== "unavailable" && selected.expiresAt !== null && selected.expiresAt > this.#clock(answer.now, started, asked))) {
				this.#publish({
					...latest,
					loading
				});
				continue;
			}
			this.#publish({
				...latest,
				loading,
				index: latest.index.map((entry) => entry.project === row.project ? selected : entry),
				copies: {
					...latest.copies,
					[row.project]: {
						revision: row.revision,
						plans: answer.plans
					}
				}
			});
		}
	}
};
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
	#receiver;
	constructor(storage, isSignedIn, receiver = false) {
		this.#storage = storage;
		this.#isSignedIn = isSignedIn;
		this.#receiver = receiver;
		if (receiver) this.delete();
	}
	read(now) {
		if (this.#receiver) return null;
		const text = this.#storage.getItem(NAME);
		if (text === null) return null;
		const copy = this.#isSignedIn() ? parse(text) : null;
		if (copy !== null && isKept(copy.heardAt, now)) return copy;
		this.delete();
		return null;
	}
	write(copy) {
		if (this.#receiver || !this.#isSignedIn()) return;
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
function parse(text) {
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
	if ("summary" in section.data && section.data.summary) {
		const data = { ...section.data };
		delete data.summary;
		return {
			...section,
			name: `project:${data.id}`,
			data
		};
	}
	return section.name === "overview" || section.name === "quota" || section.name === "server" || section.name.startsWith("project:") ? section : null;
}
// client/data/live.ts
var SECOND = 1e3;
var SILENCE = 40 * SECOND;
var FRESH = 20 * SECOND;
var LONGEST_PAUSE = 30 * SECOND;
var HIDDEN_FOR = 60 * SECOND;
var CLOCK_STEP = 10 * SECOND;
var SAVE_AFTER = 5 * SECOND;
var SAVE_AGAIN = 60 * SECOND;
var WORKSPACE_REFRESH = 5 * SECOND;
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
	#clockAnchor = {
		server: 0,
		tick: 0
	};
	#expiry;
	#standsAt = null;
	#clock;
	#retry;
	#silence;
	#hiding;
	#saving;
	#workspacePoll;
	#workspaceRead;
	#questionCoverageReported = false;
	#workspaceClock = {
		server: 0,
		tick: 0,
		wall: 0
	};
	#receiverTime = 0;
	#historyProject;
	#historyPoll;
	#historyRead;
	#details;
	constructor(source) {
		this.#source = source;
		if (source.details) this.#details = new DetailReader(source.details, (planDetails) => {
			show({ planDetails });
			this.#scheduleExpiry();
		}, (server, tick, wall) => {
			this.#advanceWorkspaceClock(server, tick, wall);
			return this.#workspaceNow();
		});
	}
	watchPlanDetails() {
		return this.#details?.subscribe();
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
	setHistoryProject(project) {
		if (!this.#source.history || project === this.#historyProject) return;
		this.#stopHistory();
		this.#historyProject = project;
		if (this.#attempt && project !== void 0) this.#readHistory(this.#attempt);
	}
	#stopHistory() {
		clearTimeout(this.#historyPoll);
		this.#historyRead?.abort();
		if (currentData().history.length || currentData().historySources !== null) show({
			history: [],
			historySources: null
		});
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
		clearTimeout(this.#expiry);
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
		clearTimeout(this.#workspacePoll);
		this.#workspaceRead?.abort();
		this.#stopHistory();
		this.#details?.connect(false);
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
				} else if (event.event === "plan-detail") this.#details?.notice(event.index);
				else if (event.event === "workspace" && this.#source.workspace && currentData().stream === "live") {
					const workspace = currentData().workspace;
					if (workspace) {
						const { questionSources, ...held } = workspace;
						const visible = new Set(event.visible);
						const questionKeysVerified = event.questionCoverageUnchanged !== void 0 || !this.#questionCoverageReported;
						const snapshots = held.snapshots.filter((row) => visible.has(snapshotViewKey(row)) && (row.kind !== "questions" || questionKeysVerified));
						const coverage = event.questionCoverageUnchanged ? questionSources : void 0;
						const next = {
							...held,
							snapshots,
							...coverage === void 0 ? {} : { questionSources: coverage }
						};
						delete next.actions;
						delete next.actionAliases;
						delete next.actionGaps;
						show({ workspace: this.#expireWorkspace(next) });
					}
					this.#readWorkspace(attempt, this.#source.workspace);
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
			now: this.#now(),
			activityNow: this.#activityNow()
		});
		this.#scheduleExpiry();
		this.#saveSoon();
		const attempt = this.#attempt;
		if (attempt && this.#source.workspace) this.#readWorkspace(attempt, this.#source.workspace);
		if (attempt) this.#readHistory(attempt);
		this.#details?.connect(true);
		this.#answered(void 0);
	}
	async #readHistory(attempt) {
		const read = this.#source.history;
		const project = this.#historyProject;
		if (!read || project === void 0 || this.#attempt !== attempt || currentData().stream !== "live") return;
		const controller = this.#historyRead = new AbortController();
		const active = () => this.#attempt === attempt && !controller.signal.aborted && currentData().stream === "live";
		try {
			let missed = null;
			for (let pass = 0; pass < 2; pass++) {
				const tick = performance.now(), wall = Date.now();
				const answer = await read.index(controller.signal);
				if (!active()) return;
				this.#advanceWorkspaceClock(answer.now, tick, wall);
				const now = this.#workspaceNow();
				const historySources = (answer.sources ?? []).filter((row) => project === null || row.project === project);
				const unavailable = new Set(historySources.filter((row) => row.state !== "available").map((row) => row.scope));
				const scopes = answer.scopes.filter((scope) => scope.expiresAt > now && !unavailable.has(scope.scope) && (project === null || scope.project === project));
				const prior = new Map(currentData().history.map((copy) => [copy.scope.scope, copy]));
				const kept = [];
				const pending = [];
				const changed = [];
				for (const scope of scopes) {
					const old = prior.get(scope.scope);
					if (old?.scope.project === scope.project && old.scope.revision === scope.revision) {
						kept.push({
							now,
							scope,
							records: currentHistory(old.records, now, scope.evidenceOffset)
						});
						continue;
					}
					if (missed) {
						const missedRevision = missed.get(scope.scope);
						if (missedRevision === scope.revision || missedRevision === void 0 && old === void 0) continue;
					}
					if (old?.scope.project === scope.project && old.scope.expiresAt > now && scope.coverage.earliest !== null) pending.push({
						...old,
						records: currentHistory(old.records, now, scope.evidenceOffset)
					});
					changed.push(scope);
				}
				show({
					history: [...kept, ...pending],
					historySources
				});
				this.#scheduleExpiry();
				if (changed.length === 0) break;
				const fetched = await Promise.all(changed.map(async (scope) => {
					return {
						scope,
						copy: await read.copy(scope.scope, scope.revision, controller.signal).catch(() => void 0)
					};
				}));
				if (!active()) return;
				const retry = new Map();
				for (const { scope, copy } of fetched) {
					if (copy === null && pass === 0) retry.set(scope.scope, scope.revision);
					if (copy?.scope.scope === scope.scope && copy.scope.revision === scope.revision && copy.scope.project === scope.project) kept.push(copy);
				}
				const latest = this.#workspaceNow();
				show({ history: [...kept, ...pending.filter((copy) => retry.has(copy.scope.scope))].flatMap((copy) => copy.scope.expiresAt > latest ? [{
					...copy,
					records: currentHistory(copy.records, latest, copy.scope.evidenceOffset)
				}] : []) });
				this.#scheduleExpiry();
				if (retry.size === 0) break;
				missed = retry;
			}
		} catch {
			if (active()) show({
				history: [],
				historySources: null
			});
		}
		if (active()) this.#historyPoll = setTimeout(() => {
			this.#readHistory(attempt);
		}, WORKSPACE_REFRESH);
	}
	#advanceWorkspaceClock(server, tick, wall) {
		const elapsed = Math.max(performance.now() - tick, Date.now() - wall);
		this.#workspaceClock = {
			server: Math.max(server, this.#workspaceNow() - elapsed),
			tick,
			wall
		};
	}
	async #readWorkspace(attempt, read) {
		if (this.#attempt !== attempt || currentData().stream !== "live") return;
		clearTimeout(this.#workspacePoll);
		this.#workspaceRead?.abort();
		const controller = this.#workspaceRead = new AbortController();
		const active = () => this.#attempt === attempt && !controller.signal.aborted && currentData().stream === "live";
		const tick = performance.now();
		const wall = Date.now();
		try {
			const answer = await read(controller.signal);
			if (!active()) return;
			this.#advanceWorkspaceClock(answer.now, tick, wall);
			this.#questionCoverageReported = answer.questionSources !== void 0;
			show({
				workspace: this.#expireWorkspace(answer),
				activityNow: this.#activityNow()
			});
			this.#scheduleExpiry();
		} catch (error) {
			if (!active()) return;
			const held = currentData().workspace;
			show({ workspace: error instanceof ConnectionProblem && error.reason === "unreachable" && this.#questionCoverageReported && held ? this.#expireWorkspace({
				...held,
				snapshots: held.snapshots.flatMap((row) => row.kind === "questions" ? [{
					...row,
					refresh: "unknown"
				}] : [])
			}) : null });
		}
		this.#workspacePoll = setTimeout(() => {
			this.#readWorkspace(attempt, read);
		}, WORKSPACE_REFRESH);
	}
	#workspaceNow() {
		if (this.#standsAt !== null) return this.#standsAt;
		const { server, tick, wall } = this.#workspaceClock;
		if (server === 0) return this.#activityNow();
		this.#receiverTime = Math.max(this.#activityNow(), server + Math.max(performance.now() - tick, Date.now() - wall));
		return this.#receiverTime;
	}
	#expireWorkspace(workspace) {
		const now = this.#workspaceNow();
		const snapshots = currentSnapshots(workspace.snapshots, now);
		const availability = { ...workspace.availability };
		for (const feed of [
			"plans",
			"questions",
			"quota"
		]) if (availability[feed] === "last-known" && !snapshots.some((row) => row.kind === feed)) availability[feed] = "unknown";
		const questionSources = workspace.questionSources?.map((row) => {
			const copy = workspace.snapshots.find((snapshot) => snapshot.kind === "questions" && snapshot.project === row.project && snapshot.source === row.source);
			if (copy?.kind !== "questions") return row;
			if (copy.expiresAt <= now) return {
				...row,
				status: "expired"
			};
			return row.status === "available" && copy.questions.every((question) => question.deadline !== null && question.deadline <= now) ? {
				...row,
				status: "empty"
			} : row;
		});
		return {
			...workspace,
			availability,
			snapshots,
			...questionSources === void 0 ? {} : { questionSources },
			...workspace.actions && {
				now,
				actions: workspace.actions.filter((row) => row.expiresAt > now)
			}
		};
	}
	#change(section) {
		replaceOne(section);
		this.#scheduleExpiry();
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
		if (this.#source.workspace) {
			this.#heardAt = null;
			this.#workspaceClock = {
				server: 0,
				tick: 0,
				wall: 0
			};
			this.#questionCoverageReported = false;
			replaceAll([]);
			show({
				workspace: null,
				contactAt: null
			});
		}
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
		const pause = this.#failures === 0 ? 0 : Math.min(LONGEST_PAUSE, SECOND * 2 ** (this.#failures - 1));
		this.#failures += 1;
		if (pause === 0) this.#open();
		else this.#retry = setTimeout(() => {
			this.#open();
		}, pause);
	}
	#look() {
		this.#tick();
		if (RESTING.has(currentData().stream)) return;
		if (!this.#source.workspace && this.#attempt !== null && Date.now() - this.#signAt < FRESH) return;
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
		this.#clockAnchor = {
			server: serverTime,
			tick: performance.now()
		};
		this.#standsAt = isDemo ? serverTime : null;
	}
	#now() {
		return this.#standsAt ?? Date.now() + this.#ahead;
	}
	#activityNow() {
		if (this.#standsAt !== null) return this.#standsAt;
		const { server, tick } = this.#clockAnchor;
		const now = Math.max(this.#now(), Math.floor(server + performance.now() - tick));
		if (!this.#source.workspace || server === 0) return now;
		this.#receiverTime = Math.max(this.#receiverTime, now);
		return Math.floor(this.#receiverTime);
	}
	#scheduleExpiry() {
		clearTimeout(this.#expiry);
		if (this.#standsAt !== null) return;
		const now = this.#activityNow();
		let next = 1e400;
		for (const { data } of currentSections()) {
			if ("summary" in data && data.summary?.expiresAt != null && data.summary.expiresAt > now) next = Math.min(next, data.summary.expiresAt);
			if ("subagents" in data && data.subagents) {
				const { expiresAt, deadlines = [] } = data.subagents;
				if (expiresAt !== null && expiresAt > now) next = Math.min(next, expiresAt);
				for (const at of deadlines) if (at > now) next = Math.min(next, at);
			}
			for (const row of "tasks" in data ? data.tasks ?? [] : []) {
				if (row.verifiedChildUntil !== void 0 && row.verifiedChildUntil > now) next = Math.min(next, row.verifiedChildUntil);
				if (row.machineExpiresAt !== void 0 && row.machineExpiresAt > now) next = Math.min(next, row.machineExpiresAt);
			}
			if (!("sharing" in data) || !data.sharing) continue;
			const { waits, sources, receiver } = data.sharing;
			for (const value of [
				...waits,
				...sources,
				...data.tasks ?? [],
				...receiver ? [receiver] : []
			]) if (value.expiresAt !== void 0 && value.expiresAt > now) next = Math.min(next, value.expiresAt);
		}
		const workspaceNow = this.#workspaceNow();
		for (const row of currentData().workspace?.actions ?? []) {
			if (row.expiresAt > workspaceNow) next = Math.min(next, now + row.expiresAt - workspaceNow);
			if (row.confirmedUntil > workspaceNow) next = Math.min(next, now + row.confirmedUntil - workspaceNow);
		}
		for (const { expiresAt } of currentData().planDetails?.index ?? []) if (expiresAt !== null) next = Math.min(next, now + Math.max(0, expiresAt - workspaceNow));
		for (const snapshot of currentData().workspace?.snapshots ?? []) {
			next = Math.min(next, now + Math.max(0, snapshot.expiresAt - workspaceNow));
			if (snapshot.kind === "questions") {
				for (const { deadline } of snapshot.questions) if (deadline !== null) next = Math.min(next, now + Math.max(0, deadline - workspaceNow));
			}
		}
		for (const copy of currentData().history) next = Math.min(next, now + Math.max(0, historyEvidenceDeadline(copy) - workspaceNow));
		if (Number.isFinite(next)) this.#expiry = setTimeout(() => {
			this.#tick();
		}, Math.max(1, next - now));
	}
	#tick() {
		show({
			now: this.#now(),
			activityNow: this.#activityNow()
		});
		this.#details?.expire(this.#workspaceNow());
		const workspace = currentData().workspace;
		if (workspace?.snapshots.length || workspace?.actions?.length) {
			const now = this.#workspaceNow();
			if (workspace.actions?.some((row) => row.expiresAt <= now || row.confirmedUntil <= now && row.confirmedUntil > workspace.now) || workspace.snapshots.some((row) => row.expiresAt <= now || row.kind === "questions" && row.questions.some((question) => question.deadline !== null && question.deadline <= now))) show({ workspace: this.#expireWorkspace(workspace) });
		}
		const history = currentData().history;
		if (history.length) {
			const now = this.#workspaceNow();
			if (history.some((copy) => historyEvidenceDeadline(copy) <= now)) {
				const remaining = history.flatMap((copy) => copy.scope.expiresAt > now ? [{
					...copy,
					records: currentHistory(copy.records, now, copy.scope.evidenceOffset)
				}] : []);
				const visible = new Set(remaining.filter((copy) => copy.records.groups.length > 0).map((copy) => copy.scope.scope));
				const agedOut = new Set(history.filter((copy) => copy.records.groups.length > 0 || copy.scope.expiresAt <= now).filter((copy) => !visible.has(copy.scope.scope)).map((copy) => copy.scope.scope));
				show({
					history: remaining,
					historySources: currentData().historySources?.map((row) => row.scope && agedOut.has(row.scope) ? {
						...row,
						state: "expired"
					} : row) ?? null
				});
			}
		}
		this.#scheduleExpiry();
		if (currentData().stream === "live" || this.#heardAt === null || isKept(this.#heardAt, Date.now())) return;
		this.#heardAt = null;
		replaceAll([]);
		this.#source.saved.delete();
	}
	#saveSoon() {
		if (this.#source.workspace) return;
		this.#saving ??= setTimeout(() => {
			this.#save();
		}, SAVE_AFTER);
	}
	#save() {
		clearTimeout(this.#saving);
		this.#saving = void 0;
		if (this.#source.workspace) return;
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
	events: (signal) => {
		return events(signal, PAGE.isReceiver ? PLAN_DETAIL_EVENTS : void 0);
	},
	build: PAGE.build,
	saved: new SavedData(localStorage, isSignedIn, PAGE.isReceiver),
	...PAGE.isReceiver && {
		workspace: (signal) => ask("GET", "/api/receiver/workspace", workspaceViewerView, void 0, signal, "optional", "application/vnd.upshot.question-actions+json"),
		details: {
			index: (signal) => ask("GET", "/api/receiver/plan-detail/v1", detailIndex, void 0, signal, "optional", "application/vnd.upshot.plan-detail-status+json"),
			copy: (project, revision, signal) => ask("POST", "/api/receiver/plan-detail/v1", detailCopy.nullable(), {
				project,
				revision
			}, signal, "optional")
		},
		history: {
			index: (signal) => ask("GET", "/api/receiver/history/v1", historyIndex, void 0, signal, "optional", "application/vnd.upshot.timeline-index+json"),
			copy: (scope, revision, signal) => ask("POST", "/api/receiver/history/v1", historyCopy.nullable(), {
				scope,
				revision
			}, signal, "optional")
		}
	}
});
var isStarted = false;
function watchPlanDetails() {
	return live.watchPlanDetails();
}
function setHistoryProject(project) {
	live.setHistoryProject(project);
}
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
	if (PAGE.isReceiver) {
		addEventListener("offline", () => {
			live.report("unreachable");
		});
		addEventListener("pageshow", (event) => {
			if (event.persisted) live.wake();
		});
	}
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
// client/data/receiver.ts
function receiverQuestions(workspace, projects, project, now) {
	const names = new Map(projects.filter((row) => project === null || row.id === project).map((row) => [row.id, row.name]));
	const reports = withoutActionCopies(workspace).flatMap((snapshot) => {
		const name = snapshot.kind === "questions" ? names.get(snapshot.project) : void 0;
		return snapshot.kind === "questions" && name !== void 0 ? [{
			snapshot,
			name
		}] : [];
	});
	const sources = workspace?.questionSources?.filter((row) => names.has(row.project));
	const copies = new Map(reports.map(({ snapshot }) => [questionSourceKey(snapshot), snapshot]));
	const issues = sources?.flatMap((row) => {
		const name = names.get(row.project);
		if (name === void 0) return [];
		const copy = copies.get(questionSourceKey(row));
		const status = row.status === "available" || row.status === "empty" ? copy && reportIsRecent(copy, now) ? null : copy ? "stale" : "missing" : row.status;
		return status === null ? [] : [{
			...row,
			status,
			name,
			retained: copy !== void 0
		}];
	}) ?? [];
	const coverage = workspace?.availability.questions === "off" || sources?.length === 0 ? "off" : sources === void 0 ? "unknown" : issues.length > 0 ? "incomplete" : "complete";
	const actions = workspace?.actions?.filter((row) => names.has(row.project) && row.expiresAt > now) ?? [];
	const openActions = new Set(actions.filter((row) => row.state === "open").map((row) => `${row.project}/${row.id}`));
	return {
		reports,
		issues,
		coverage,
		count: reports.reduce((total, { snapshot }) => total + snapshot.questions.length, openActions.size),
		actions
	};
}
function useReceiverQuestions(project) {
	return receiverQuestions(useReceiverWorkspace(), useProjects(), project, useActivityNow());
}
function questionCountLabel(count, coverage) {
	return `${String(count)} ${coverage === "complete" ? "" : "known "}shared ${count === 1 ? "question" : "questions"}`;
}
function useReceiverSummaries() {
	const projects = useProjects();
	const workspace = useReceiverWorkspace();
	return projects.map((project) => {
		const live = project.state === "available" ? project.summary : void 0;
		const saved = workspace?.snapshots.find((row) => row.kind === "plans" && row.project === project.id);
		if (live?.coverage === "available") return {
			project,
			plans: live.plans,
			label: "Current summary",
			source: live.source,
			status: "available",
			readAt: live.lastRead,
			saved: false,
			refresh: "ok"
		};
		if (saved?.kind === "plans") return {
			project,
			plans: saved.plans,
			label: saved.refresh === "unknown" ? "Last known · Refresh unknown" : "Last known",
			source: saved.source,
			status: "available",
			readAt: saved.lastRead,
			saved: true,
			refresh: saved.refresh
		};
		const status = live?.coverage === "off" || live?.coverage === "consent-required" ? live.coverage : live?.coverage === "unavailable" && live.expiresAt !== null ? "read-failed" : "unavailable";
		return {
			project,
			plans: [],
			status,
			label: status === "off" ? "Plan summary sharing is off" : status === "consent-required" ? "Plan summary consent required" : "Plan summary unavailable",
			source: live?.source ?? null,
			readAt: null,
			saved: false,
			refresh: "ok"
		};
	});
}
// client/data/plan-selection.ts
function excerptTitle(text, key) {
	return text === "" ? key : text ?? key;
}
function keysAndStates(plans) {
	return JSON.stringify(plans.map((plan) => [
		plan.key,
		plan.state,
		plan.slices.map((slice) => [slice.id, slice.state]).sort()
	]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
}
function unavailable(row, entry, status) {
	if (entry?.reason === "off") return "Plan details sharing is off at the source";
	if (entry?.reason === "permission" || row.status === "consent-required" || row.status === "off") return "Plan details permission required";
	if (entry?.reason === "incompatible" || status === "incompatible") return "Plan details need a compatible source and receiver";
	if (entry?.refresh === "too-large") return "The source plan is too large to share in detail";
	if (entry?.refresh === "capacity" || entry?.refresh === "delayed") return "Plan details refresh delayed";
	if (entry?.refresh === "failed" || status === "unavailable") return "Plan details could not be refreshed";
	return "Plan details unavailable from the source";
}
function reconcilePlan(row, held, waiting = false) {
	const entry = held?.index.find((one) => one.project === row.project.id);
	const copy = held?.copies[row.project.id];
	const legacyIsCurrent = row.status === "available" && !row.saved;
	const detailIsCurrent = entry?.coverage === "current";
	const detailLoading = waiting || held?.loading?.includes(row.project.id) === true;
	if (entry?.revision == null || entry.readAt === null || copy?.revision !== entry.revision) return {
		...row,
		detail: null,
		detailLoading,
		detailNotice: detailLoading ? "Loading plan details" : unavailable(row, entry, held?.status)
	};
	if (legacyIsCurrent && !detailIsCurrent || row.status === "available" && legacyIsCurrent === detailIsCurrent && (row.readAt ?? 0) > entry.readAt && keysAndStates(row.plans) !== keysAndStates(copy.plans)) return {
		...row,
		detail: null,
		detailLoading: false,
		detailNotice: entry.refresh === "ok" && held?.status === "available" ? "Showing the newer plan summary while details refresh" : unavailable(row, entry, held?.status)
	};
	return {
		...row,
		plans: copy.plans,
		status: "available",
		detail: copy.plans,
		source: entry.source,
		readAt: entry.readAt,
		saved: !detailIsCurrent,
		detailLoading: false,
		label: detailIsCurrent ? "Current plan details" : "Last known plan details",
		detailNotice: entry.refresh === "ok" && held?.status === "available" ? null : unavailable(row, entry, held?.status)
	};
}
function receiverPlanRows(row) {
	const { detail } = row;
	if (detail === null) return summaryPlanRows(row.plans);
	const graph = detailGraph(detail);
	const edgesByRef = new Map(graph.slices.map((row) => [row.ref, row.dependsOn]));
	return {
		plans: graph.plans.map(({ key, title, state }) => ({
			name: key,
			title: excerptTitle(title.text, key),
			state,
			startedAt: null,
			completedAt: null
		})),
		slices: detail.flatMap((plan) => plan.slices.map((slice) => {
			const ref = plan.key + "/" + slice.id;
			const edges = edgesByRef.get(ref) ?? [];
			return {
				id: slice.id,
				plan: plan.key,
				ref,
				state: slice.state,
				title: excerptTitle(slice.title.text, ref),
				summary: slice.summary.text,
				anchor: "",
				authorizedOn: null,
				merge: slice.merge,
				gates: slice.gated ? "Additional requirement" : null,
				dependsOn: edges.map((edge) => ({
					...edge,
					text: edge.target
				})),
				ready: slice.ready,
				url: null,
				prs: [],
				authorizedAt: null,
				startedAt: null,
				mergedAt: null,
				mergePr: null
			};
		}))
	};
}
// client/data/plan-details.ts
function useReceiverPlans(enabled = true) {
	const summaries = useReceiverSummaries();
	const details = useHeldPlanDetails();
	const connected = useIsConnected();
	import_react.useEffect(() => enabled ? watchPlanDetails() : void 0, [enabled]);
	return summaries.map((row) => reconcilePlan(row, connected ? details : null, connected && details === null));
}
// client/data/children.ts
function isVerifiedChild(task, now) {
	return isRunning(task) && task.verifiedChildUntil !== void 0 && task.verifiedChildUntil > now;
}
function useVerifiedChild(task) {
	const now = useActivityNow();
	return useIsConnected() && task !== null && isVerifiedChild(task, now);
}
function useSliceSubagents(project, ref) {
	const now = useActivityNow();
	const connected = useIsConnected();
	const whole = useProject(project.id)?.data;
	return connected ? sliceSubagents(project.state === "available" && project.projects?.length ? whole ?? project : project, ref, now) : null;
}
function sliceSubagents(project, ref, now) {
	const attributed = project.tasks?.filter((task) => task.sliceRef !== null && isVerifiedChild(task, now)) ?? [];
	const verified = attributed.filter((task) => task.sliceRef === ref).length;
	const report = project.subagents;
	const complete = report?.coverage === "complete" && report.expiresAt !== null && report.expiresAt > now && report.verified === attributed.length;
	return verified || complete ? {
		verified,
		complete
	} : null;
}
// client/ui/icon.tsx
var import_jsx_runtime = require_jsx_runtime();
var PATHS = {
	back: import_jsx_runtime.jsx("path", { d: "M15 5l-7 7 7 7" }),
	forward: import_jsx_runtime.jsx("path", { d: "M9 5l7 7-7 7" }),
	down: import_jsx_runtime.jsx("path", { d: "M6 9.5l6 6 6-6" }),
	more: import_jsx_runtime.jsx("path", {
		d: "M5.5 12h.01M12 12h.01M18.5 12h.01",
		strokeWidth: "2.6"
	}),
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
	lock: import_jsx_runtime.jsx("path", { d: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3" }),
	build: import_jsx_runtime.jsx("path", { d: "M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16" }),
	review: import_jsx_runtime.jsx("path", { d: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6M7 10l2 2 4-4" }),
	pencil: import_jsx_runtime.jsx("path", { d: "M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4" }),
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
var PROVIDERS = {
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
	return PROVIDERS[provider].name;
}
function ProviderMark({ provider }) {
	const { name, color, shape } = PROVIDERS[provider];
	return import_jsx_runtime.jsx("svg", {
		"aria-label": name,
		className: `inline-block size-3 flex-none phone:size-[0.9375rem] ${color}`,
		role: "img",
		viewBox: "0 0 16 16",
		children: shape
	});
}
var STAGES = {
	"not-started": {
		name: "Not started",
		color: "text-dim",
		look: ""
	},
	queued: {
		name: "Queued",
		color: "text-sub",
		look: "border-dashed"
	},
	unknown: {
		name: "Unknown",
		color: "text-dim",
		look: ""
	},
	failed: {
		name: "Failed",
		color: "text-rose",
		look: ""
	},
	planning: {
		name: "Planning",
		color: "text-sky",
		look: "bg-conic from-current from-25% to-transparent to-0%"
	},
	implementation: {
		name: "Building",
		color: "text-mint",
		look: "bg-conic from-current from-50% to-transparent to-0%"
	},
	review: {
		name: "Reviewing",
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
function stageName(stage) {
	return STAGES[stage].name;
}
function StageMark({ stage }) {
	const { name, color, look } = STAGES[stage];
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
function Popover({ label, button, buttonClass, children, buttonLabel, panelClass = "max-h-[70dvh] w-82 gap-1.5 overflow-y-auto p-2.5 text-xs text-sub", onOpened, onClosed }) {
	const id = import_react.useId();
	const [isOpen, setOpen] = import_react.useState(false);
	const [isText, setText] = import_react.useState(false);
	return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("button", {
		"aria-expanded": isOpen,
		"aria-label": buttonLabel,
		className: buttonClass,
		popoverTarget: id,
		title: buttonLabel,
		type: "button",
		children: button
	}), import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: `below-button max-w-[calc(100vw-1.75rem)] flex-col rounded-xl border border-edge-strong bg-elev shadow-2xl open:flex ${panelClass}`,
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
			if (newState === "open") onOpened?.(currentTarget);
			else onClosed?.();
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
function Tab({ to, isCurrent, children, state }) {
	return import_jsx_runtime.jsx(Link, {
		"aria-current": isCurrent ? "page" : void 0,
		className: `${tab} ${current}`,
		to,
		state,
		children
	});
}
function Choice({ label, options, value, onChange }) {
	return import_jsx_runtime.jsx("div", {
		"aria-label": label,
		className: `${frame} max-w-full flex-wrap`,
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
// shared/duration.ts
var MINUTE = 6e4;
var HOUR = 60 * MINUTE;
var DAY = 24 * HOUR;
function shortDuration(milliseconds) {
	if (milliseconds < MINUTE) return "less than a minute";
	if (milliseconds < HOUR) return `${String(Math.floor(milliseconds / MINUTE))}m`;
	if (milliseconds < DAY) return `${String(Math.floor(milliseconds / HOUR))}h`;
	return `${String(Math.floor(milliseconds / DAY))}d`;
}
function longDuration(milliseconds, brief = false) {
	if (brief && milliseconds < MINUTE) return "<1m";
	if (milliseconds < HOUR) return shortDuration(milliseconds);
	if (milliseconds < DAY) return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % HOUR / MINUTE)).padStart(2, "0")}m`;
	return `${shortDuration(milliseconds)} ${String(Math.floor(milliseconds % DAY / HOUR))}h`;
}
// client/ui/time.ts
function clockTime(time, now) {
	const moment = new Date(time);
	const timeZone = shownZone();
	const clock = moment.toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone
	});
	if (dayOf(moment) === dayOf(new Date(now))) return clock;
	return `${moment.toLocaleDateString("en-GB", {
		weekday: "short",
		day: "numeric",
		month: "short",
		timeZone
	})}, ${clock}`;
}
function dayOf(moment) {
	return moment.toLocaleDateString("en-GB", { timeZone: shownZone() });
}
// client/ui/snapshot-owner.tsx
var labels = {
	pending: "Pending approval",
	"confirmation-required": "Confirm audience on the source PC",
	active: "Active",
	incompatible: "Update required",
	"withdrawal-pending": "Withdrawal pending",
	off: "Off"
};
var field = "min-h-11 rounded-md border border-control bg-bg px-2 text-ink";
function SnapshotOwner({ data, disabled, write }) {
	const [review, setReview] = import_react.useState(null);
	const [busy, setBusy] = import_react.useState(false);
	const [status, setStatus] = import_react.useState("");
	const heading = import_react.useId();
	const blocked = disabled || busy;
	const readonly = data.compatibility !== "ready" || blocked;
	const reviewFields = {
		revision: data.revision,
		disclosureVersion: 1
	};
	return import_jsx_runtime.jsxs("section", {
		"aria-labelledby": heading,
		className: "grid gap-3 border-t border-edge pt-4",
		children: [
			import_jsx_runtime.jsx("h3", {
				className: "font-semibold",
				id: heading,
				children: "Snapshot sharing"
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Each feed starts off. The source offers it, the receiver chooses paired browsers, and the source confirms the audience. Removing a browser from an approved audience takes effect without a new manual confirmation. Pairing alone grants no snapshot access."
			}),
			data.destination ? import_jsx_runtime.jsxs("p", {
				className: "wrap-anywhere",
				children: [
					"Destination ",
					import_jsx_runtime.jsx("bdi", { children: data.destination.name }),
					" · ",
					import_jsx_runtime.jsx("code", { children: data.destination.origin })
				]
			}) : null,
			import_jsx_runtime.jsx("ul", {
				className: "grid gap-2",
				children: Object.values(snapshotDisclosures).map((feed) => import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsx("strong", { children: feed.name }), import_jsx_runtime.jsxs("div", {
					className: "text-sub",
					children: [
						feed.fields,
						". ",
						feed.retention,
						"."
					]
				})] }, feed.name))
			}),
			import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Withdrawal stops sharing for that permission. An offline peer receives the withdrawal on contact."
			}),
			data.side === "send" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				readonly ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: data.compatibility === "incompatible" ? "Update the paired receiver to share snapshots." : "Snapshot offers are unavailable until a compatible receiver connects."
				}) : null,
				data.projects.map((project) => import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [import_jsx_runtime.jsx("bdi", { children: project.name }), ["plans", "questions"].map((feed) => import_jsx_runtime.jsx(Button, {
						disabled: readonly || feed === "plans" && !project.plans,
						onClick: () => {
							setReview({
								action: {
									action: "offer-project",
									...reviewFields,
									feed,
									grant: project.grant
								},
								description: `Offer ${snapshotDisclosures[feed].name.toLowerCase()} for ${project.name} to ${data.destination?.name ?? "the receiver"}.`
							});
						},
						children: feed === "plans" ? "Offer saved plans" : "Offer open questions"
					}, feed))]
				}, project.grant)),
				import_jsx_runtime.jsx(QuotaOffer, {
					choices: data.quotaChoices ?? [],
					disabled: readonly,
					submit: ({ pool, window, label }) => {
						setReview({
							action: {
								action: "offer-quota",
								...reviewFields,
								pool,
								window
							},
							description: `Offer quota for ${label} to ${data.destination?.name ?? "the receiver"}.`
						});
					}
				})
			] }) : import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
				import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Select eligible browsers by name and identifier. Each quota allowance and window has one approved source."
				}),
				import_jsx_runtime.jsx(BrowserList, {
					viewers: data.eligibleViewers,
					heading: "Eligible browsers"
				}),
				!data.records.length ? import_jsx_runtime.jsx("p", {
					className: "text-sub",
					children: "Waiting for a compatible source to offer a feed."
				}) : null
			] }),
			data.records.filter((row) => row.state !== "off").map((row) => import_jsx_runtime.jsxs("article", {
				className: "grid gap-2 rounded-lg border border-edge p-3 wrap-anywhere",
				children: [
					import_jsx_runtime.jsxs("p", { children: [
						import_jsx_runtime.jsx("strong", { children: snapshotDisclosures[row.offer.target.feed].name }),
						" · ",
						labels[row.state]
					] }),
					row.capacity ? import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: "The receiver is at capacity. Free a sharing slot to send this snapshot."
					}) : null,
					row.questionOverflow ? import_jsx_runtime.jsx("p", {
						className: "text-sub",
						children: row.questionOverflow === "question-limit" ? "This project has more than 32 open questions. No updated copy was sent." : "The open questions exceed the 24 KiB snapshot limit. No updated copy was sent."
					}) : null,
					import_jsx_runtime.jsxs("p", {
						className: "text-sub",
						children: [
							data.side === "send" ? "Destination" : "Source",
							" ",
							import_jsx_runtime.jsx("bdi", { children: row.peer }),
							" · ",
							import_jsx_runtime.jsx("bdi", { children: row.source })
						]
					}),
					row.selection ? import_jsx_runtime.jsx(BrowserList, {
						viewers: row.selection.viewers,
						heading: "Selected audience"
					}) : null,
					row.state !== "withdrawal-pending" ? import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
						tone: "danger",
						disabled: blocked,
						onClick: () => {
							const effect = data.side === "receive" ? "The receiver clears its snapshot immediately." : "The receiver clears its snapshot when it receives the withdrawal.";
							setReview({
								action: {
									action: "withdraw",
									id: row.offer.id,
									revision: data.revision
								},
								description: `Withdraw ${snapshotDisclosures[row.offer.target.feed].name.toLowerCase()} for ${row.peer}. ${effect}`
							});
						},
						children: "Withdraw approval"
					}) }) : null,
					row.state === "confirmation-required" && row.selection ? import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
						disabled: readonly,
						onClick: () => {
							if (!row.selection) return;
							setReview({
								action: {
									action: "confirm",
									...reviewFields,
									id: row.offer.id,
									generation: row.selection.scope.generation
								},
								description: `Confirm ${snapshotDisclosures[row.offer.target.feed].name.toLowerCase()} for the selected browsers at ${row.peer}.`,
								viewers: row.selection.viewers,
								...row.selection.scope.feed === "quota" ? { pool: row.selection.scope.pool } : {}
							});
						},
						children: "Confirm audience"
					}) }) : null,
					data.side === "receive" && row.compatibility === "ready" && row.state !== "incompatible" && row.state !== "withdrawal-pending" ? import_jsx_runtime.jsx(SelectAudience, {
						row,
						data,
						disabled: blocked,
						review: setReview
					}, data.revision) : null
				]
			}, row.offer.id)),
			import_jsx_runtime.jsx("p", {
				role: "status",
				className: "text-sm text-sub",
				children: status
			}),
			review ? import_jsx_runtime.jsxs(Dialog, {
				title: "Review snapshot permission",
				onClose: () => {
					setReview(null);
				},
				footer: import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx(Button, {
					onClick: () => {
						setReview(null);
					},
					children: "Cancel"
				}), import_jsx_runtime.jsx(Button, {
					tone: review.action.action === "withdraw" ? "danger" : "primary",
					disabled: blocked || review.action.revision !== data.revision,
					onClick: () => {
						setReview(null);
						setBusy(true);
						setStatus("Saving snapshot permission…");
						write(review.action).then(() => {
							setStatus("Snapshot permission saved.");
						}, (error) => {
							setStatus(error instanceof Error ? error.message : "Review the current settings before trying again.");
						}).finally(() => {
							setBusy(false);
						});
					},
					children: review.action.action === "withdraw" ? "Withdraw permission" : "Save permission"
				})] }),
				children: [
					import_jsx_runtime.jsx("p", {
						className: "wrap-anywhere",
						children: review.description
					}),
					review.pool ? import_jsx_runtime.jsxs("p", {
						className: "wrap-anywhere",
						children: ["Receiver allowance ", import_jsx_runtime.jsx("code", { children: review.pool })]
					}) : null,
					review.viewers ? import_jsx_runtime.jsx(BrowserList, {
						viewers: review.viewers,
						heading: "Selected audience"
					}) : null,
					review.action.revision !== data.revision ? import_jsx_runtime.jsx("p", {
						role: "alert",
						children: "Settings changed. Close this review and start again."
					}) : null
				]
			}) : null
		]
	});
}
function BrowserList({ viewers, heading }) {
	return import_jsx_runtime.jsxs("div", {
		className: "text-sub",
		children: [import_jsx_runtime.jsx("p", { children: heading }), viewers.length ? import_jsx_runtime.jsx("ul", { children: viewers.map((viewer) => import_jsx_runtime.jsxs("li", { children: [
			import_jsx_runtime.jsx("bdi", { children: viewer.name }),
			" · ",
			import_jsx_runtime.jsx("code", {
				title: viewer.id,
				children: viewer.id.slice(0, 12)
			})
		] }, viewer.id)) }) : import_jsx_runtime.jsx("p", { children: "No paired browsers available." })]
	});
}
function QuotaOffer({ choices, disabled, submit }) {
	const [pool, setPool] = import_react.useState("");
	const choice = choices.find((row) => row.pool === pool);
	return import_jsx_runtime.jsxs("form", {
		className: "grid max-w-lg gap-2",
		onSubmit: (event) => {
			event.preventDefault();
			if (choice && !disabled) submit(choice);
		},
		children: [
			import_jsx_runtime.jsxs("label", {
				className: "grid gap-1",
				children: ["Source quota window", import_jsx_runtime.jsxs("select", {
					className: field,
					disabled: disabled || !choices.length,
					value: choice?.pool ?? "",
					onChange: (event) => {
						setPool(event.currentTarget.value);
					},
					children: [import_jsx_runtime.jsx("option", {
						value: "",
						children: "Choose a window"
					}), choices.map((row) => import_jsx_runtime.jsx("option", {
						value: row.pool,
						children: row.label
					}, row.pool))]
				})]
			}),
			!choices.length ? import_jsx_runtime.jsx("p", {
				className: "text-sub",
				children: "Quota offers require an enabled reader with an observed window."
			}) : null,
			import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
				type: "submit",
				disabled: disabled || !choice,
				children: "Offer quota window"
			}) })
		]
	});
}
function SelectAudience({ row, data, disabled, review }) {
	const selected = row.selection?.scope;
	const target = row.offer.target;
	const allowancesId = import_react.useId();
	const allowances = target.feed === "quota" ? data.records.flatMap((other) => {
		const scope = other.selection?.scope;
		return scope?.feed === "quota" && scope.window === target.window ? [{
			id: scope.pool,
			source: other.peer
		}] : [];
	}) : [];
	const [ids, setIds] = import_react.useState(() => row.selection?.viewers.map((viewer) => viewer.id) ?? []);
	const [pool, setPool] = import_react.useState(() => selected?.feed === "quota" ? selected.pool : target.feed === "quota" ? target.pool : "");
	const viewers = data.eligibleViewers.filter((viewer) => ids.includes(viewer.id));
	const previousViewers = row.selection?.viewers.map((viewer) => viewer.id) ?? [];
	const nextViewers = viewers.map((viewer) => viewer.id);
	const sameDestination = target.feed !== "quota" || selected?.feed === "quota" && selected.pool === pool;
	const valid = !(sameDestination && previousViewers.length === nextViewers.length && nextViewers.every((id) => previousViewers.includes(id))) && viewers.length > 0 && (target.feed !== "quota" || hashSchema.safeParse(pool).success);
	return import_jsx_runtime.jsxs("form", {
		className: "grid gap-2",
		onSubmit: (event) => {
			event.preventDefault();
			if (!valid || disabled) return;
			const destination = snapshotDestination(target.feed === "quota" ? {
				...target,
				pool
			} : target);
			const previous = data.records.find((other) => other.selection && snapshotDestination(other.selection.scope) === destination);
			const confirmation = row.state === "active" && sameDestination && narrowerAudience(previousViewers, nextViewers) ? "The remaining browsers keep their approval." : "The source owner must confirm the new selection.";
			review({
				action: {
					action: "select",
					id: row.offer.id,
					revision: data.revision,
					disclosureVersion: 1,
					viewers: nextViewers,
					previous: previous?.selection?.scope.generation ?? null,
					...target.feed === "quota" ? { pool } : {}
				},
				description: `Select ${row.peer} for these browsers. ${confirmation}${previous && previous !== row ? " The previous source and its reading will be removed." : ""}`,
				viewers,
				...target.feed === "quota" ? { pool } : {}
			});
		},
		children: [
			target.feed === "quota" ? import_jsx_runtime.jsxs("label", {
				className: "grid max-w-lg gap-1",
				children: [
					"Receiver allowance ID",
					import_jsx_runtime.jsx("input", {
						className: field,
						maxLength: 64,
						list: allowancesId,
						disabled,
						value: pool,
						onChange: (event) => {
							setPool(event.currentTarget.value.trim());
						}
					}),
					import_jsx_runtime.jsx("datalist", {
						id: allowancesId,
						children: allowances.map((allowance) => import_jsx_runtime.jsx("option", {
							value: allowance.id,
							children: allowance.source
						}, allowance.id))
					})
				]
			}) : null,
			import_jsx_runtime.jsxs("fieldset", {
				disabled,
				className: "grid gap-1",
				children: [import_jsx_runtime.jsx("legend", {
					className: "font-semibold",
					children: "Choose browsers"
				}), data.eligibleViewers.map((viewer) => import_jsx_runtime.jsxs("label", {
					className: "flex min-h-11 items-center gap-2",
					children: [
						import_jsx_runtime.jsx("input", {
							type: "checkbox",
							checked: ids.includes(viewer.id),
							onChange: (event) => {
								setIds(event.currentTarget.checked ? [...ids, viewer.id] : ids.filter((id) => id !== viewer.id));
							}
						}),
						import_jsx_runtime.jsx("bdi", { children: viewer.name }),
						" ",
						import_jsx_runtime.jsx("code", {
							title: viewer.id,
							children: viewer.id.slice(0, 12)
						})
					]
				}, viewer.id))]
			}),
			import_jsx_runtime.jsx("div", { children: import_jsx_runtime.jsx(Button, {
				type: "submit",
				disabled: !valid || disabled,
				children: "Review selection"
			}) })
		]
	});
}
// client/ui/snapshot-read-at.tsx
function SnapshotReadAt({ row }) {
	const now = useNow();
	return import_jsx_runtime.jsxs("p", {
		className: "text-compact text-sub wrap-anywhere",
		children: [
			"Last known · ",
			import_jsx_runtime.jsx("bdi", { children: row.source }),
			" · Read ",
			clockTime(row.lastRead, now),
			row.refresh === "unknown" ? " · Refresh unknown" : null
		]
	});
}
// client/ui/question-coverage.tsx
var descriptions = {
	missing: "No question snapshot received",
	failed: "Question refresh failed",
	expired: "Question snapshot expired",
	stale: "Question snapshot is out of date"
};
function QuestionCoverage({ selection, className }) {
	const { coverage, count, issues } = selection;
	if (coverage === "off" || coverage === "unknown" && count === 0) return null;
	return import_jsx_runtime.jsxs("section", {
		"aria-label": "Question coverage",
		className,
		children: [count > 0 || coverage === "complete" ? import_jsx_runtime.jsx("p", {
			className: "font-semibold",
			children: questionCountLabel(count, coverage)
		}) : null, coverage === "incomplete" ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [import_jsx_runtime.jsx("p", { children: "Question coverage is incomplete" }), import_jsx_runtime.jsx("ul", {
			className: "mt-2 grid gap-2",
			children: issues.map((row) => import_jsx_runtime.jsxs("li", { children: [import_jsx_runtime.jsxs("p", { children: [
				import_jsx_runtime.jsx("bdi", { children: row.name }),
				" · ",
				import_jsx_runtime.jsx("bdi", { children: row.source })
			] }), import_jsx_runtime.jsxs("p", {
				className: "text-sub",
				children: [descriptions[row.status], row.retained ? " · Earlier copy shown" : ""]
			})] }, questionSourceKey(row)))
		})] }) : coverage === "unknown" ? import_jsx_runtime.jsx("p", { children: "Question coverage is unknown." }) : null]
	});
}
// client/frame/answered.tsx
function Answered({ answer, title, children }) {
	const isConnected = useIsConnected();
	const { data, problem, reload } = answer;
	const retry = async () => {
		await reload();
	};
	if (problem?.code === "not-found") return import_jsx_runtime.jsx(EmptyState, {
		icon: "computer",
		title: "Only on your PC",
		children: "Open the dashboard on the PC that Upshot runs on to see this."
	});
	if (data !== null) return import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [problem?.reason === "refused" ? import_jsx_runtime.jsx(ErrorState, {
		title: `${title} could not be read again`,
		onRetry: retry,
		children: "What you see is from before."
	}) : null, children(data)] });
	if (!isConnected) return import_jsx_runtime.jsx(Notice, {
		icon: "offline",
		title: `${title} cannot be shown now`,
		children: "The server on your PC does not answer. This comes by itself once it does."
	});
	if (problem === null) return import_jsx_runtime.jsx(Loading, { children: `Loading ${title.slice(0, 1).toLowerCase()}${title.slice(1)}` });
	return import_jsx_runtime.jsx(ErrorState, {
		title: `${title} could not be read`,
		onRetry: retry,
		children: "Nothing was changed."
	});
}
// client/sign-in/pair.tsx
var PC_STEPS = [
	import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"On your PC, open Upshot and go to ",
		import_jsx_runtime.jsx("b", {
			className: "text-ink",
			children: "Settings, Devices"
		}),
		"."
	] }),
	import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		"Choose ",
		import_jsx_runtime.jsx("b", {
			className: "text-ink",
			children: "Pair a device"
		}),
		". A code appears."
	] }),
	import_jsx_runtime.jsx(import_jsx_runtime.Fragment, { children: "Enter it here. It works once and lasts 2 minutes." })
];
var RECEIVER_STEPS = [import_jsx_runtime.jsx(import_jsx_runtime.Fragment, { children: "Ask the receiver operator to issue a browser code from the private terminal." }), import_jsx_runtime.jsx(import_jsx_runtime.Fragment, { children: "Enter the code here within 2 minutes. Each code pairs one browser." })];
function PairPhone() {
	const [code, setCode] = import_react.useState("");
	const [name, setName] = import_react.useState(PAGE.isReceiver ? "" : "My phone");
	const [busy, setBusy] = import_react.useState(false);
	const [error, setError] = import_react.useState("");
	const pair = async () => {
		if (busy) return;
		if (code.length !== 6) {
			setError(PAGE.isReceiver ? "Enter all six characters from the private terminal." : "Enter all six characters shown on the PC.");
			return;
		}
		setBusy(true);
		setError("");
		try {
			await pairPhone(code, name.trim() || (PAGE.isReceiver ? "Browser" : "My phone"));
			startLive();
		} catch (problem) {
			if (problem instanceof ConnectionProblem && problem.reason === "refused") {
				const newCode = PAGE.isReceiver ? "Ask the receiver operator for a new code." : "Ask for a new code on your PC.";
				setError(problem.code === "not-found" ? "That code expired or was used. " + newCode : problem.message);
			} else setError(PAGE.isReceiver ? "Can’t reach the receiver. Check Tailscale and try again." : "Can’t reach your PC. Check Tailscale and try again.");
			setBusy(false);
		}
	};
	return import_jsx_runtime.jsxs("main", {
		className: "mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-6 text-[0.9375rem]",
		children: [
			import_jsx_runtime.jsxs("div", {
				className: "flex items-center gap-2 text-lg font-bold tracking-tight text-sub",
				children: [import_jsx_runtime.jsx(Icon, { name: "computer" }), "Upshot"]
			}),
			import_jsx_runtime.jsx("h1", {
				className: "text-[1.6875rem] leading-tight font-bold tracking-tight",
				children: PAGE.isReceiver ? "Pair with the private receiver" : "Pair with your PC"
			}),
			import_jsx_runtime.jsx("ol", {
				className: "grid gap-2.5 text-sub",
				children: (PAGE.isReceiver ? RECEIVER_STEPS : PC_STEPS).map((step, index) => import_jsx_runtime.jsxs("li", {
					className: "flex items-start gap-3",
					children: [import_jsx_runtime.jsx("span", {
						className: "grid size-6 shrink-0 place-items-center rounded-full border border-edge-strong font-mono text-xs font-semibold text-ink",
						children: index + 1
					}), import_jsx_runtime.jsx("span", { children: step })]
				}, index))
			}),
			import_jsx_runtime.jsxs("form", {
				className: "flex flex-1 flex-col gap-4",
				onSubmit: (event) => {
					event.preventDefault();
					pair();
				},
				children: [
					import_jsx_runtime.jsx(Field, {
						label: "Pairing code",
						children: (control) => import_jsx_runtime.jsx("input", {
							...control,
							className: control.className + " h-16 bg-surface! text-center font-mono text-2xl! font-bold tracking-[0.3em]",
							value: code,
							autoComplete: "one-time-code",
							autoCapitalize: "characters",
							autoCorrect: "off",
							spellCheck: false,
							placeholder: "· · · · · ·",
							onChange: (event) => {
								setCode(event.target.value.toUpperCase().replaceAll(/\s/g, "").slice(0, 6));
							}
						})
					}),
					error ? import_jsx_runtime.jsx("p", {
						className: "text-sm text-rose",
						role: "alert",
						children: error
					}) : null,
					import_jsx_runtime.jsx(Field, {
						label: PAGE.isReceiver ? "Name for this browser" : "Name for this phone",
						children: (control) => import_jsx_runtime.jsx("input", {
							...control,
							maxLength: 60,
							autoComplete: "off",
							value: name,
							onChange: (event) => {
								setName(event.target.value);
							}
						})
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-compact text-sub",
						children: PAGE.isReceiver ? "This browser can view shared activity over your private network." : "Pairing works on your private network only. This phone can read, comment and answer. Devices, providers and settings stay on the PC, where you can remove this phone at any time."
					}),
					import_jsx_runtime.jsx("p", {
						className: "text-compact text-sub",
						children: "To install Upshot, choose Share in Safari on iPhone or open the Chrome menu on Android. Choose Add to Home Screen."
					}),
					import_jsx_runtime.jsx(Button, {
						type: "submit",
						tone: "primary",
						className: "mt-auto min-h-12",
						pending: busy,
						children: "Pair"
					})
				]
			})
		]
	});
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
	onSignOut(forgetData);
	const ticket = takeTicket();
	if (ticket !== null && !PAGE.isPhoneListener) try {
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
	await Promise.all([signOut(), unsubscribeAlerts()]);
	forgetData();
}
function SignInGate({ children, keepReceiverShell }) {
	const connection = useConnection();
	const hasData = useHasData();
	if (useHookstate(isLinkRefused).get()) return import_jsx_runtime.jsx(SignInAgain, {
		icon: "clock",
		title: "This link no longer works",
		children: "A sign-in link works once, for 30 seconds."
	});
	switch (connection) {
		case "sign-in-needed":
			if (PAGE.isPhoneListener) return import_jsx_runtime.jsx(PairPhone, {});
			return import_jsx_runtime.jsx(SignInAgain, {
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
		case "unverified": return import_jsx_runtime.jsx(Problem, {
			title: "Server identity could not be verified",
			onRetry: tryAgain,
			children: "The server did not provide a readable identity proof. Try again to check this connection."
		});
		case "live":
		case "demo":
		case "updated":
			if (hasData) return children;
			break;
		case "connecting":
		case "reconnecting":
		case "unreachable": if (hasData || keepReceiverShell && isSignedIn()) return children;
	}
	if (connection === "updated") return import_jsx_runtime.jsx(OldPage, {});
	if (PAGE.isReceiver && connection === "unreachable") return import_jsx_runtime.jsx(Problem, {
		title: "Receiver unreachable",
		onRetry: tryAgain,
		children: "Check your private network connection."
	});
	if (PAGE.isReceiver && (connection === "connecting" || connection === "reconnecting")) return import_jsx_runtime.jsx("p", {
		className: "p-6",
		role: "status",
		children: "Checking the receiver"
	});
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
	if (PAGE.isReceiver) return "Ask the receiver operator if you need a new pairing code.";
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
		children: useIsDemo() ? "upshot dashboard --demo" : "upshot dashboard"
	});
}
// client/frame/links.ts
var PHONE = "(max-width: 700px), (pointer: coarse) and (max-height: 520px)";
var SHARED_PARENTS = {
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
var PARENTS = {
	...SHARED_PARENTS,
	"/hub": PAGE.isPhoneListener ? "/plans" : null
};
var RECEIVER_PARENTS = {
	...SHARED_PARENTS,
	"/open-on-pc": "/plans",
	"/companion": "/plans",
	"/companion/running": "/companion",
	"/companion/plans": "/companion",
	"/companion/needs-you": "/companion",
	"/companion/quota": "/companion",
	"/companion/receiver": "/companion"
};
var ALL_PARENTS = {
	...PARENTS,
	...RECEIVER_PARENTS
};
function parentOf(path) {
	return ALL_PARENTS[path];
}
function isReceiverPath(path) {
	return Object.hasOwn(RECEIVER_PARENTS, path);
}
function isCompanionPath(path) {
	return path === "/companion" || path?.startsWith("/companion/") === true;
}
function linkTo(path, params = {}) {
	const set = Object.entries(params).flatMap(([name, value]) => value === null ? [] : [[name, value]]);
	return set.length === 0 ? path : `${path}?${new URLSearchParams(set).toString()}`;
}
function useParameters() {
	const [search] = useSearchParams();
	return {
		project: search.get("project"),
		area: search.get("area"),
		plan: search.get("plan"),
		worktree: search.get("worktree"),
		slice: search.get("slice"),
		item: search.get("item"),
		of: search.get("of"),
		question: search.get("question"),
		comment: search.get("comment"),
		section: search.get("section"),
		show: ["merged", "open"].find((one) => one === search.get("show")) ?? null,
		status: search.get("status"),
		type: [
			"plan",
			"oneoff",
			"activity",
			"thread"
		].find((one) => one === search.get("type")) ?? null,
		still: search.get("still") === "open" ? "open" : null,
		only: search.get("only") === "archived" ? "archived" : null
	};
}
function usePath() {
	const path = useLocation().pathname.replace(/\/+$/, "").toLowerCase();
	return isPath(path) ? path : null;
}
function isPath(text) {
	return Object.hasOwn(PAGE.isReceiver ? RECEIVER_PARENTS : ALL_PARENTS, text);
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
function useGoBack(openPlan = false) {
	const location = useLocation();
	const { project, area, type } = useParameters();
	const path = usePath();
	const navigate = useNavigate();
	return () => {
		if (!isAtStart(location)) return void navigate(-1);
		const to = openPlan && path !== null ? linkTo(path, {
			project,
			area,
			type
		}) : linkTo((path === null ? null : ALL_PARENTS[path]) ?? "/plans", {
			project,
			area
		});
		navigate(to, {
			replace: true,
			state: replacingState(location, null)
		});
	};
}
function isAtStart({ key, state }) {
	return key === FIRST || typeof state === "object" && state !== null && "atStart" in state;
}
function replacingState(current, own) {
	return isAtStart(current) ? {
		...typeof own === "object" ? own : null,
		atStart: true
	} : own;
}
var FIRST = "default";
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
		if (value === null) next.delete(SHEET$1);
		else next.set(SHEET$1, value);
		return `${location.pathname}?${next.toString()}`.replace(/\?$/, "");
	};
	return {
		isOpen: search.get(SHEET$1) === name,
		link: withSheet(name),
		state: OPENED_HERE,
		close: () => {
			if (closing.current) return;
			closing.current = true;
			if (wasOpenedHere(location.state)) navigate(-1);
			else navigate(withSheet(null), {
				replace: true,
				state: replacingState(location, null)
			});
		}
	};
}
var SHEET$1 = "sheet";
var OPENED_HERE = { openedSheet: true };
function wasOpenedHere(state) {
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
	unverified: { name: "Identity unverified" },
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
	const { link, state } = useSheet(SHEET);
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
var SHEET = "connection";
function ConnectionBanner() {
	const connection = useConnection();
	const server = useServerName();
	const from = useDataFrom();
	const { link, state } = useSheet(SHEET);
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
	if (connection === "unreachable") text = PAGE.isReceiver ? `Can't reach ${server}.` : `Can't reach ${server}. The page shows the last data.`;
	else if (connection === "updated") text = "Upshot was updated. Reload this page to use it.";
	else if (hadTrouble && (connection === "live" || connection === "demo")) text = "Connected again.";
	return import_jsx_runtime.jsx("p", {
		className: "sr-only",
		role: "status",
		children: text
	});
}
function ConnectionSheet() {
	const { isOpen, close } = useSheet(SHEET);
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
		case "unverified":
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
// client/frame/first-view.ts
function useFirstView() {
	const { view } = useGeneral();
	return `/${view}`;
}
// shared/repository-projects.ts
function placeByEvidence(...lines) {
	for (const line of lines) {
		const named = new Set(line.filter((project) => project !== void 0));
		if (named.size === 1) return [...named][0];
	}
}
function sliceOfBranch(branch, slices) {
	const last = branch === null || branch.length >= 120 ? void 0 : branch.split("/").at(-1);
	return last !== void 0 && slices.has(last) ? last : void 0;
}
function countedBranches(records, trees, refs) {
	const slices = new Set(refs.map((ref) => ref.replace("/", "-")));
	const byId = new Map(trees.map((tree) => [tree.id, tree]));
	return [...new Set(records.flatMap(({ worktreeKey, observedAt, endedAt }) => {
		const tree = worktreeKey === void 0 ? void 0 : byId.get(worktreeKey);
		if (tree === void 0 || tree.branch === null || tree.branchSince === void 0) return [];
		return sliceOfBranch(tree.branch, slices) !== void 0 && tree.branchSince <= Math.max(observedAt, endedAt ?? 0) ? [tree.branch] : [];
	}))];
}
function placingOf(listed, plans, refs) {
	const slices = new Map(refs.map((ref) => [ref.replace("/", "-"), `${ref.slice(0, ref.indexOf("/"))}.md`]));
	const names = new Set(slices.keys());
	const ofPlan = (plan) => plans.get(plan);
	const ofBranch = (branch) => {
		const slice = sliceOfBranch(branch, names);
		return slice === void 0 ? void 0 : ofPlan(slices.get(slice) ?? "");
	};
	return {
		names: listed.map(({ name }) => name),
		ofPlan,
		ofBranch,
		ofWork: (records, trees) => {
			const named = records.flatMap(({ sliceRef, planKey }) => {
				const plan = sliceRef?.split("/")[0] ?? planKey;
				return plan !== void 0 && plans.has(`${plan}.md`) ? [`${plan}.md`] : [];
			});
			if (named.length > 0 && named.every((plan) => ofPlan(plan) === void 0)) return void 0;
			return placeByEvidence(named.map(ofPlan), countedBranches(records, trees, refs).map(ofBranch));
		}
	};
}
function projectIn(section, { project, sliceRef, planKey }) {
	const name = sliceRef ? `${sliceRef.slice(0, sliceRef.indexOf("/"))}.md` : planKey;
	if (name === void 0) return project;
	const plan = section.plans.find((one) => one.name === name) ?? section.planVersions.find((one) => one.plan === name);
	return plan === void 0 ? project : plan.project;
}
// shared/project-entry.ts
var UNPLACED = "Not in a project";
function runningWords({ coverage, verified }) {
	if (coverage === "complete") return verified === 0 ? "Nothing running" : `${String(verified)} running`;
	return verified === 0 ? "Running tasks not known" : `At least ${String(verified)} running`;
}
function listedArea(section, area) {
	return !!section.projects?.length && (area === "" || section.projects.includes(area));
}
function areaForPlan(section, plan, slice) {
	if (!section.projects?.length) return void 0;
	const name = slice === null ? plan : slicePlan(slice) ?? plan;
	if (name === null) return void 0;
	const known = section.plans.find((one) => one.name === name) ?? section.planVersions.find((one) => one.plan === name);
	return known === void 0 ? void 0 : known.project ?? "";
}
function slicePlan(slice) {
	const slash = slice.indexOf("/");
	return slash > 0 ? `${slice.slice(0, slash)}.md` : null;
}
function areaForTimelineItem(section, item) {
	if (item?.startsWith("plan:")) return areaForPlan(section, item.slice(5), null);
	if (item?.startsWith("task:")) {
		const task = [...section.tasks, ...section.history ?? []].find(({ id }) => id === item.slice(5));
		return task === void 0 ? void 0 : projectIn(section, task) ?? "";
	}
	if (item?.startsWith("milestone:")) {
		const milestone = section.milestones.find((one) => milestoneId(one) === item.slice(10));
		return milestone === void 0 ? void 0 : projectIn(section, {
			sliceRef: milestone.sliceRef,
			planKey: milestone.plan ?? void 0
		}) ?? "";
	}
}
function dependencyArea(section, from, target) {
	if (target === null) return null;
	const other = areaForPlan(section, null, target);
	return other === void 0 || other === areaForPlan(section, null, from) ? null : other || "Not in a project";
}
function areaForQuestion(section, question) {
	return projectIn(section, {
		sliceRef: question.sliceRef,
		planKey: question.plan ?? void 0
	}) ?? "";
}
function narrowProject(section, area) {
	if (area === null || !listedArea(section, area)) return section;
	const belongs = (item) => (projectIn(section, item) ?? "") === area;
	const plans = section.plans.filter(belongs);
	const names = new Set(plans.map(({ name }) => name));
	const slices = section.slices.filter(({ plan }) => names.has(plan));
	const tasks = section.tasks.filter(belongs);
	const verified = tasks.filter(isRunning).length;
	const hasUnplacedWork = area !== "" && section.tasks.some((task) => isRunning(task) && projectIn(section, task) === void 0);
	return {
		...section,
		plans,
		slices,
		tasks,
		sources: {
			...section.sources,
			worktreesTotal: null
		},
		planVersions: section.planVersions.filter(belongs),
		worktrees: section.worktrees.filter(belongs),
		...section.history && { history: section.history.filter(belongs) },
		...section.reports && { reports: section.reports.filter(belongs) },
		milestones: section.milestones.filter(({ sliceRef, plan }) => belongs({
			sliceRef,
			planKey: plan ?? void 0
		})),
		...section.sharing && { sharing: {
			...section.sharing,
			waits: section.sharing.waits.filter(belongs)
		} },
		decision: area === "" ? section.decision : null,
		progress: section.progress === null ? null : {
			completed: slices.filter(({ state }) => state === "merged").length,
			total: slices.length,
			inProgress: slices.filter(({ state }) => state === "in progress").length
		},
		activeCount: {
			verified,
			coverage: !hasUnplacedWork ? section.activeCount.coverage : "incomplete"
		}
	};
}
function narrowInbox(inbox, section, area) {
	if (area === null || !listedArea(section, area)) return inbox;
	const questions = inbox.questions.filter((question) => question.projectId === section.id && areaForQuestion(section, question) === area);
	const ids = new Set(questions.map(({ id }) => id));
	return {
		...inbox,
		questions,
		replies: inbox.replies.filter(({ target }) => target.kind === "question" ? ids.has(target.questionId) : target.projectId === section.id && (areaForPlan(section, target.plan, null) ?? "") === area)
	};
}
function unplacedThings(section, inbox) {
	const entry = narrowProject(section, "");
	const plans = new Set([...entry.plans.map(({ name }) => name), ...entry.planVersions.map(({ plan }) => plan)]);
	const questions = inbox === null ? [] : narrowInbox(inbox, section, "").questions;
	return plans.size + entry.worktrees.length + entry.tasks.filter((task) => task.sliceRef === null && task.planKey === void 0).length + questions.filter((question) => question.state === "open" && question.plan === null && question.sliceRef === null).length + Number(entry.decision !== null);
}
function hasProjectContent(section, inbox) {
	return section.plans.length > 0 || section.planVersions.length > 0 || section.tasks.length > 0 || !!section.history?.length || !!section.reports?.length || section.milestones.length > 0 || section.worktrees.length > 0 || !!section.sharing?.waits.length || section.decision !== null || !!inbox?.questions.length || !!inbox?.replies.length;
}
// client/frame/project-entry.ts
function entriesOf(section, inbox) {
	const entries = section.projects ?? [];
	if (!entries.length) return [];
	return hasProjectContent(narrowProject(section, ""), inbox === null ? null : narrowInbox(inbox, section, "")) ? [...entries, ""] : entries;
}
var areaColors = [
	"bg-area-1",
	"bg-area-2",
	"bg-area-3",
	"bg-area-4",
	"bg-area-5",
	"bg-area-6"
];
function areaMark(index) {
	return `inline-block size-2 shrink-0 rounded-full ${areaColors[index % areaColors.length] ?? "bg-dim"}`;
}
function areaName(area) {
	return area === "" ? UNPLACED : area;
}
function useRowArea(plan, sliceRef, label, owner) {
	const { project } = useParameters();
	const section = useProject(owner ?? project)?.data;
	const area = useProjectArea();
	return useIsPhone() || area !== null && (owner === void 0 || owner === project) || section?.state !== "available" || !section.projects?.length ? null : areaName(projectIn(section, {
		planKey: plan ?? void 0,
		sliceRef,
		project: label
	}) ?? "");
}
function useProjectArea() {
	const { project, area } = useParameters();
	const section = useProject(project)?.data;
	return !useIsPhone() && !PAGE.isReceiver && !PAGE.isPhoneListener && area !== null && section?.state === "available" && listedArea(section, area) ? area : null;
}
function useProjectLink() {
	const params = useParameters();
	const projects = useProjects();
	const inbox = useInbox()?.data;
	const isPhone = useIsPhone();
	return (path, next) => {
		if (next === void 0) return linkTo(path);
		if (PAGE.isReceiver) return linkTo(path, next);
		const section = projects.find(({ id }) => id === next.project);
		if (section?.state !== "available" || !section.projects?.length) return linkTo(path, next);
		let area = next.area === void 0 && next.project === params.project ? params.area : next.area;
		if (!isPhone && !PAGE.isPhoneListener && area !== null && area !== void 0) {
			const question = inbox?.questions.find(({ id }) => id === next.question);
			area = (question ? areaForQuestion(section, question) : areaForPlan(section, next.plan ?? null, next.slice ?? null)) ?? area;
		}
		return linkTo(path, {
			...next,
			...area !== void 0 && { area }
		});
	};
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
// client/frame/open-on-pc.tsx
function OpenOnPC({ owner }) {
	const { project, of } = useParameters();
	return import_jsx_runtime.jsx(Link, {
		className: buttonClass("quiet") + " self-start",
		to: linkTo("/open-on-pc", { project: owner ?? project ?? of }),
		children: "Open on this PC"
	});
}
// client/frame/screen.tsx
function Screen({ title, place = null, actions = null, top = null, bottom = null, openPlan = false, children }) {
	const isPhone = useIsPhone();
	const { project } = useParameters();
	const area = useProjectArea();
	const repository = useProject(project)?.data.name;
	const path = usePath();
	const showArea = area !== null && [
		"/plan",
		"/list",
		"/board",
		"/graph",
		"/timeline",
		"/running",
		"/needs-you",
		"/question",
		"/replies",
		"/slice"
	].includes(path ?? "");
	import_react.useEffect(() => {
		document.title = `${title} · Upshot`;
	}, [title]);
	if (!isPhone) return import_jsx_runtime.jsxs("main", {
		className: "flex flex-1 flex-col gap-3 px-3.5 pt-3 pb-7",
		children: [
			showArea ? import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-baseline gap-x-3",
				children: [import_jsx_runtime.jsx("h1", {
					className: "text-xl font-semibold tracking-tight",
					tabIndex: -1,
					children: title
				}), import_jsx_runtime.jsxs("p", {
					className: "text-sm text-sub",
					children: [import_jsx_runtime.jsx("strong", {
						className: "font-semibold text-ink",
						children: areaName(area)
					}), repository === void 0 ? null : ` in ${repository}`]
				})]
			}) : import_jsx_runtime.jsx("h1", {
				className: "sr-only",
				tabIndex: -1,
				children: title
			}),
			import_jsx_runtime.jsx(LocalOnly, {}),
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
						openPlan,
						place,
						title
					}),
					import_jsx_runtime.jsx(LocalOnly, {}),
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
function PhoneTitle({ title, place, actions, openPlan }) {
	const path = usePath();
	const goBack = useGoBack(openPlan);
	if (path !== null && parentOf(path) === null) return import_jsx_runtime.jsxs("header", {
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
function LocalOnly() {
	const projects = useProjects();
	const connected = useIsConnected();
	const sender = projects.find((project) => project.sharing?.localOnly)?.sharing;
	if (!sender) return null;
	return import_jsx_runtime.jsxs("p", {
		className: "px-2 py-1 text-compact text-sub phone:px-4",
		children: [import_jsx_runtime.jsx("b", { children: "Local only" }), connected && sender.receiver ? import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [" · ", import_jsx_runtime.jsx("a", {
			className: "underline underline-offset-2",
			href: sender.receiver.origin,
			children: "Open combined dashboard"
		})] }) : null]
	});
}
// shared/insights.ts
var shareSchema = number().min(0).max(1);
var candidateSchema = object({
	model: string(),
	samples: countSchema,
	accepted: countSchema,
	cancelled: countSchema,
	broken: countSchema,
	interval: object({
		lower: shareSchema,
		upper: shareSchema
	}).nullable()
});
var learningGroupSchema = object({
	role: string(),
	taskClass: string(),
	difficulty: string(),
	host: string().nullable(),
	reason: _enum([
		"disabled",
		"fewer-than-two-candidates",
		"insufficient-samples",
		"overlapping-intervals",
		"higher-first-pass-acceptance"
	]),
	preferred: string().nullable(),
	candidates: array(candidateSchema)
});
var learningSchema = object({
	enabled: boolean(),
	chosen: boolean(),
	total: countSchema,
	minSamples: countSchema,
	projects: array(object({
		id: string(),
		count: countSchema
	})),
	groups: array(learningGroupSchema),
	problem: string().nullable()
});
var filterSchema = record(string(), string());
var costSchema = object({
	amount: number(),
	currency: string()
});
var rules = {
	strategy: string().nullable(),
	pin: filterSchema.nullable(),
	allow: array(filterSchema),
	prefer: array(filterSchema)
};
var limitsSchema = object({
	allowMetered: boolean().nullable(),
	maxCost: costSchema.nullable()
});
var layerSchema = object({
	...rules,
	limits: limitsSchema,
	override: object({
		...rules,
		expiresAt: timeSchema
	}).nullable()
});
var fileSchema = object({
	layer: layerSchema.nullable(),
	problem: string().nullable()
});
var policySchema = object({
	personal: fileSchema,
	projects: array(object({
		id: string(),
		name: string(),
		...fileSchema.shape,
		limits: limitsSchema,
		hasTwoCurrencies: boolean()
	}))
});
var profileSchema = object({
	host: string(),
	provider: providerSchema,
	family: string(),
	role: string(),
	quality: number(),
	isDefault: boolean()
});
var insightsSchema = object({
	learning: learningSchema,
	policy: policySchema,
	profiles: array(profileSchema)
});
// shared/build-info.ts
var sha256 = string().regex(/^[0-9a-f]{64}$/);
object({
	build: string().regex(/^[0-9a-f]{12}$/),
	version: string().min(1),
	ready: boolean(),
	source: sha256,
	files: record(string(), sha256)
});
function describeBuild(info) {
	const preview = info.ready ? "" : ", a preview";
	return `Upshot dashboard ${info.version} (build ${info.build}${preview})`;
}
// shared/startup.ts
var startupSchema = object({
	unavailable: _enum(["unsupported", "other-home"]).nullable(),
	login: _enum([
		"on",
		"off",
		"blocked",
		"broken"
	]),
	problem: _enum([
		"python-missing",
		"node-missing",
		"files-missing"
	]).nullable(),
	installed: object({
		version: string(),
		build: string()
	}).nullable(),
	restarts: boolean(),
	lastCrash: object({
		at: timeSchema,
		build: string(),
		reason: string()
	}).nullable(),
	failedBuilds: array(string()),
	ended: object({
		at: timeSchema,
		reason: _enum([
			"crashed",
			"damaged",
			"other-server",
			"data-newer",
			"data-unreadable",
			"data-unsafe",
			"unknown"
		])
	}).nullable()
});
strictObject({ login: _enum(["on", "off"]) });
// shared/checks.ts
var CHECKS_PATH = "/api/slice-checks/v1";
var repositoryName = string().regex(/^[a-z\d-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/i);
var pull = strictObject({
	repository: repositoryName,
	number: int().positive(),
	run: uuid(),
	refs: array(string().max(128).regex(activitySliceRef)).min(1).max(32),
	published: countSchema
});
array(pull).max(16).refine((rows) => {
	const refs = rows.flatMap((row) => row.refs);
	return new Set(refs).size === refs.length && new Set(rows.map((row) => row.number)).size === rows.length;
});
var outcomes = [
	"pending",
	"passed",
	"failed",
	"cancelled",
	"skipped",
	"unknown"
];
var job = strictObject({
	id: int().positive(),
	kind: _enum(["check", "status"]),
	name: string().min(1).max(120).regex(/^[^<>\p{C}]+$/u),
	outcome: _enum(outcomes),
	at: countSchema.nullable(),
	duration: countSchema.nullable()
});
var observation = strictObject({
	head: string().regex(/^[a-f0-9]{40}$/),
	readAt: countSchema,
	incomplete: boolean(),
	jobs: array(job).max(500)
});
var checkSelection = strictObject({
	project: hashSchema,
	ref: string().max(128).regex(activitySliceRef)
});
var checkView = strictObject({
	repository: repositoryName,
	number: int().positive(),
	source: _enum(["host", "source"]),
	stale: boolean(),
	result: observation.nullable()
}).nullable();
var checkSummary = checkSelection.extend({
	stale: boolean(),
	source: _enum(["host", "source"]),
	outcomes: partialRecord(_enum(outcomes), countSchema).nullable(),
	incomplete: boolean()
});
var checkSummaries = array(checkSummary).max(8192);
// shared/attention.ts
function needsYou(inbox, projects, projectId = null) {
	const wanted = (id) => projectId === null || id === projectId;
	const replied = new Set(inbox.replies.flatMap(({ state, target }) => state !== "outdated" && target.kind === "question" ? [target.questionId] : []));
	const open = inbox.questions.filter((question) => question.state === "open" && wanted(question.projectId));
	const questions = open.filter(({ answerIn, id }) => answerIn === "dashboard" && !replied.has(id));
	const read = new Set(inbox.readPlans.map(planKey));
	const plans = projects.flatMap((project) => project.state === "available" && wanted(project.id) ? project.planVersions.filter(({ state, textOnDefaultBranch }) => state === "proposed" && textOnDefaultBranch !== true).map((version) => ({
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
// shared/alerts.ts
var ALERT_PATH = "/api/alerts";
var hour = string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
var quietHours = strictObject({
	start: hour,
	end: hour,
	zone: string().min(1).max(64).refine((zone) => {
		try {
			new Intl.DateTimeFormat("en", { timeZone: zone });
			return true;
		} catch {
			return false;
		}
	})
}).refine((value) => value.start !== value.end);
var endpoint = /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm|wp)\/send\/|updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/|web\.push\.apple\.com\/Q)[A-Za-z0-9_:=.-]{1,1800}$/;
var publicKey = string().regex(/^B[A-Za-z0-9_-]{86}$/);
var subscription = strictObject({
	endpoint: string().max(2048).regex(endpoint).refine((value) => !/\/\.{1,2}$/.test(value)),
	expirationTime: number().positive().nullable(),
	keys: strictObject({
		auth: string().regex(/^[A-Za-z0-9_-]{22}$/),
		p256dh: publicKey
	})
});
var alertChange = discriminatedUnion("action", [
	strictObject({
		action: literal("enable"),
		subscription
	}),
	strictObject({
		action: literal("quiet"),
		quiet: quietHours.nullable()
	}),
	strictObject({ action: literal("disable") })
]);
union([alertChange, strictObject({
	action: literal("resolve"),
	ref: uuid()
})]);
var alertSettings = strictObject({
	publicKey,
	status: _enum([
		"off",
		"enabled",
		"expired"
	]),
	quiet: quietHours.nullable()
});
var alertTarget = strictObject({
	id: uuid(),
	project: hashSchema,
	revision: int(),
	state: _enum([
		"open",
		"stale",
		"resolved"
	])
}).nullable();
// shared/hub-items.ts
var ITEMS_PATH = "/api/hub-items";
var ITEM_CHANGED = "item-changed";
var PLAN_GONE = "plan-not-in-hub";
var itemIdSchema = string().min(1).max(300);
var declinedSchema = union([literal("all"), array(planNameSchema).min(1)]).nullable();
var suggestionsSchema = strictObject({
	before: declinedSchema,
	after: declinedSchema
});
var hubItemSchema = object({
	id: itemIdSchema,
	title: string(),
	type: string(),
	startedAt: timeSchema.nullable(),
	sessions: array(hashSchema),
	link: string().startsWith(T3_APP).nullable(),
	plan: planNameSchema.nullable(),
	declined: declinedSchema
});
var hubArchivedSchema = union([strictObject({ plan: planNameSchema }), strictObject({ item: itemIdSchema })]);
var hubItemsSchema = object({
	items: array(hubItemSchema),
	archived: array(hubArchivedSchema)
});
strictObject({ project: hashSchema });
strictObject({
	project: hashSchema,
	id: itemIdSchema,
	plan: planNameSchema.optional(),
	restore: declinedSchema.optional()
});
var wasSchema = planNameSchema.nullable();
strictObject({
	project: hashSchema,
	id: itemIdSchema,
	was: wasSchema.default(null),
	declined: declinedSchema.default(null)
});
strictObject({
	project: hashSchema,
	id: itemIdSchema,
	plan: planNameSchema.nullable(),
	was: wasSchema,
	isUndo: boolean().optional(),
	suggestions: suggestionsSchema.optional()
});
var attachAnswerSchema = hubItemsSchema.extend({ changed: boolean() });
strictObject({
	project: hashSchema,
	what: hubArchivedSchema
});
var keptAnswerSchema = hubItemsSchema.extend({
	kept: itemIdSchema,
	did: _enum([
		"kept",
		"attached",
		"nothing"
	])
});
// shared/hub-replies.ts
var REPLIES_PATH = `${THREADS_PATH}/replies`;
var replyQuerySchema = strictObject({
	project: hashSchema,
	thread: hashSchema,
	press: uuid(),
	run: string().max(100)
});
replyQuerySchema.extend({
	shown: hashSchema,
	attempt: int().min(1).max(1e6),
	text: string().max(LONGEST_TEXT).refine((text) => titleOf(text) !== "")
});
replyQuerySchema.extend({
	shown: hashSchema,
	seen: hashSchema,
	attempt: int().min(1).max(1e6),
	...threadPullSchema.pick({
		host: true,
		repository: true,
		number: true
	}).shape
});
function approvalWords(repository, number) {
	return `Tested, merge #${String(number)} in ${repository}. This approves the revision I was last given for testing, and no later one. If another thread owns the merge, pass this on to it with the code.`;
}
var replyReasonSchema = _enum([
	"closed",
	"unsupported",
	"unreadable",
	"gone",
	"changed",
	"several",
	"off",
	"stopped",
	"failed",
	"not-open",
	"waiting",
	"new-messages",
	"no-code"
]);
var hubReplySchema = object({
	attempt: int(),
	state: _enum([
		"sending",
		"not-sent",
		"sent",
		"answered",
		"unclear"
	]),
	reason: replyReasonSchema.nullable(),
	isOther: boolean()
});
var replyAnswerSchema = discriminatedUnion("state", [object({
	state: literal("accepted"),
	reply: hubReplySchema
}), object({ state: literal("off") })]);
var replyPressSchema = discriminatedUnion("state", [object({
	state: literal("known"),
	reply: hubReplySchema
}), object({ state: _enum(["never", "forgotten"]) })]);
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
export { ConnectionStatus as $, startKindSchema as $n, sourceConsentPath as $r, useReceiverQuestions as $t, areaMark as A, machineSettings as Ai, useTimelineHistory as An, isLongWait as Ar, Sheet as At, dependencyArea as B, installWorker as Bi, replySchema as Bn, modelName as Br, Button as Bt, outcomes as C, readerSettingsSchema as Ci, useProject as Cn, previewLanes as Cr, EmptyState as Ct, Screen as D, machineCode as Di, useReceiverWorkspace as Dn, workIn as Dr, SaveStatus as Dt, insightsSchema as E, machineAnswer as Ei, useQuota as En, viewOf as Er, Notice as Et, useRowArea as F, paragraphKey as Fi, CLOSED_BY_PERSON as Fn, HOUR$1 as Fr, StageMark as Ft, slicePlan as G, choiceKindSchema as Gn, workSpansOf as Gr, isVerifiedChild as Gt, narrowInbox as H, unsubscribeAlerts as Hi, LONGEST_TEXT as Hn, spanOf as Hr, buttonClass as Ht, UNPLACED as I, plainText$1 as Ii, closeRequestSchema as In, MINUTE$1 as Ir, isLow as It, placingOf as J, hubThreadsSchema as Jn, waitingOn as Jr, useReceiverPlans as Jt, unplacedThings as K, demoT3Schema as Kn, openQuestions as Kr, useSliceSubagents as Kt, areaForPlan as L, planDocumentSchema as Li, dismissRequestSchema as Ln, isRunning as Lr, providerName as Lt, entriesOf as M, summaryDisclosure as Mi, ConnectionProblem as Mn, phaseOf as Mr, Meter as Mt, useProjectArea as N, findVersion as Ni, ask as Nn, waitedFor as Nr, ProviderMark as Nt, OpenOnPC as O, machineConsent as Oi, useServer as On, foldedTask as Or, Popover as Ot, useProjectLink as P, isSameSource as Pi, enterReceiverAdmin as Pn, DAY$1 as Pr, ReplyMark as Pt, ConnectionSheet as Q, startAnswerSchema as Qn, snapshotOwnerSettings as Qr, receiverQuestions as Qt, areaForQuestion as R, hashSchema as Ri, hasNoResult as Rn, isSession as Rr, stageName as Rt, checkView as S, poolState as Si, useProgress as Sn, isInside as Sr, Tabs as St, describeBuild as T, windowName as Ti, useProjects as Tn, timelineOf as Tr, Loading as Tt, narrowProject as U, THREADS_PATH as Un, timeOf as Ur, iconButtonClass as Ut, listedArea as V, loadNewVersion as Vi, buildableSlice as Vn, providerOf as Vr, IconButton as Vt, runningWords as W, buildSentence as Wn, uniteSpans as Wr, Icon as Wt, useFirstView as X, lookAnswerSchema as Xn, milestonesIn as Xr, receiverPlanRows as Xt, projectIn as Y, inThreadRepository as Yn, cluster as Yr, excerptTitle as Yt, ConnectionButton as Z, pressAnswerSchema as Zn, receiverConsentPath as Zr, questionCountLabel as Zt, quietHours as _, generalAnswerSchema as _i, useLastContact as _n, rightNow as _r, clockTime as _t, approvalWords as a, isCurrentMemberBlocker as ai, useAnswer as an, detailSettings as ar, replacingState as at, CHECKS_PATH as b, bindingWindow as bi, useOverview as bn, flatSlices as br, Choice as bt, ITEMS_PATH as c, receiverMachinesPath as ci, useConnection as cn, changePage as cr, usePath as ct, attachAnswerSchema as d, receiverViewersPath as di, useGeneral as dn, taskMachineLabel as dr, SignInGate as dt, questionSourceKey as ei, setHistoryProject as en, threadMessagesSchema as er, RECEIVER_PARENTS as et, hubItemsSchema as f, randomTextSchema as fi, useHistorySources as fn, concurrencyIn as fr, startSignIn as ft, alertTarget as g, deletedSchema as gi, useIsDemo as gn, zoomedTo as gr, SnapshotOwner as gt, alertSettings as h, allowanceSchema as hi, useIsConnected as hn, windowOf as hr, SnapshotReadAt as ht, REPLIES_PATH as i, actionLabel as ii, unpackHistory as in, detailGraph as ir, parentOf as it, areaName as j, machineSettingsPath as ji, shownZone as jn, phaseDuration as jr, LiveDot as jt, ProjectFilter as k, machineLabel as ki, useSettingsVersion as kn, isClosed as kr, Dialog as kt, ITEM_CHANGED as l, receiverViewerResult as li, useDataTime as ln, changeRead as lr, useSheet as lt, ALERT_PATH as m, LIMITS as mi, useInbox as mn, ticksIn as mr, QuestionCoverage as mt, post as n, snapshotViewKey as ni, HISTORY_SETTINGS_PATH as nn, titleOf as nr, isReceiverPath as nt, replyAnswerSchema as o, receiverMachineResult as oi, onForget as on, COMPANION_CHANGES as or, useIsPhone as ot, keptAnswerSchema as p, phoneStatus as pi, useHub as pn, panned as pr, Answered as pt, placeByEvidence as q, hubStartsSchema as qn, waitingLabel as qr, useVerifiedChild as qt, sendWords as r, withoutActionCopies as ri, historySettings as rn, DETAIL_SETTINGS_PATH as rr, linkTo as rt, replyPressSchema as s, receiverMachines as si, useActivityNow as sn, COMPANION_POSITION_PREFIX as sr, useParameters as st, isSame as t, reportIsRecent as ti, HISTORY_AGE as tn, threadsSwitchSchema as tr, isCompanionPath as tt, PLAN_GONE as u, receiverViewers as ui, useDevices as un, receiverActivityCoverage as ur, OpenCommand as ut, subscription as v, readingsSchema as vi, useNow as vn, currentStage as vr, longDuration as vt, startupSchema as w, scopeSchema as wi, useProjectSnapshot as wn, runningNow as wr, ErrorState as wt, checkSummaries as x, describeReaderProblem as xi, usePhoneHub as xn, isAtWork as xr, Tab as xt, needsYou as y, routingAnswerSchema as yi, useOldProjects as yn, earliestIn as yr, shortDuration as yt, areaForTimelineItem as z, PAGE as zi, replyBodySchema as zn, lastNote as zr, Field as zt };
