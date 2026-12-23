import { A as tuple, C as number, D as strictObject, E as record, M as unknown, N as url, O as string, P as uuid, S as map, T as partialRecord, _ as int, b as literal, g as discriminatedUnion, h as custom, j as union, k as templateLiteral, l as datetime, m as boolean, p as array, u as _enum, v as json, w as object, x as looseObject, y as lazy } from "./zod.mjs";
import { homedir } from "node:os";
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";

// shared/build-info.ts
const sha256 = string().regex(/^[0-9a-f]{64}$/);
const buildInfoSchema = object({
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

// shared/timeline/work.ts
const MINUTE = 6e4;
const HOUR = 60 * MINUTE;
const DAY$1 = 24 * HOUR;
function isSession(task) {
	return task.role === "Session";
}
function isRunning(task) {
	return task.state === "started" && task.active && task.evidence === "current";
}

// shared/timeline/segments.ts
function isClosed({ state }) {
	return state === "not kept" || state === "superseded";
}

// shared/timeline/plans.ts
function runningNow({ activeCount, slices, tasks }, plan, live = false) {
	const refs = new Set(slices.filter((slice) => slice.plan === plan).map(({ ref }) => ref));
	const inPlan = () => tasks.filter((task) => isRunning(task) && (live || !isSession(task)) && (task.planKey === plan || task.sliceRef !== null && refs.has(task.sliceRef))).length;
	return {
		count: plan === null ? tasks.filter(isRunning).length : inPlan(),
		isComplete: activeCount.coverage === "complete"
	};
}

// shared/timeline/window.ts
const SECOND = 1e3;
const STEPS = [
	10 * SECOND,
	30 * SECOND,
	MINUTE,
	2 * MINUTE,
	5 * MINUTE,
	10 * MINUTE,
	15 * MINUTE,
	30 * MINUTE,
	HOUR,
	3 * HOUR,
	6 * HOUR,
	12 * HOUR,
	DAY$1,
	2 * DAY$1,
	4 * DAY$1
];

// shared/values.ts
const timeSchema = datetime();
const countSchema = int().nonnegative();
const hashSchema = string().regex(/^[0-9a-f]{64}$/);
const planNameSchema = string().max(200).regex(/^[^\\/\p{Cc}]+\.md$/u);
const sliceRefSchema = string().max(300).regex(/^[^\s\\/]+\/[^\s\\/]+$/);
const tokenSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/);
const executionEnvironmentSchema = string().max(1024).regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9_.:-]|%[a-fA-F0-9]{2})*$/);
const providerSchema = _enum([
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
const planStateSchema = _enum([
	"proposed",
	"active",
	"complete",
	"superseded"
]);
const sliceStateSchema = _enum([
	"proposed",
	"authorized",
	"in progress",
	"merged",
	"not kept",
	"superseded"
]);
const planSourceSchema = discriminatedUnion("kind", [object({ kind: literal("default") }), object({
	kind: literal("worktree"),
	id: hashSchema,
	branch: string().nullable()
})]);
function isSameSource(a, b) {
	return a.kind === "worktree" ? b.kind === "worktree" && a.id === b.id : b.kind === "default";
}
const planVersionSchema = object({
	plan: planNameSchema,
	source: planSourceSchema,
	title: string(),
	state: planStateSchema.nullable(),
	hash: hashSchema,
	textOnDefaultBranch: boolean().optional()
});
const paragraphSchema = object({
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
const linkTargetSchema = discriminatedUnion("to", [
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
const inlineSchema = lazy(() => discriminatedUnion("type", [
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
const place = {
	paragraph: paragraphSchema,
	depth: countSchema,
	quote: countSchema
};
const cellsSchema = array(array(inlineSchema));
const blockSchema = discriminatedUnion("type", [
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
const planSliceSchema = object({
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
const planContentSchema = object({
	...planVersionSchema.omit({ source: true }).shape,
	blocks: array(blockSchema),
	slices: array(planSliceSchema)
});
const planDocumentSchema = object({
	...planContentSchema.shape,
	projectId: hashSchema,
	source: planSourceSchema
});
const planTextQuerySchema = strictObject({
	project: hashSchema,
	plan: planNameSchema,
	worktree: hashSchema.optional()
});
function plainText$1(nodes) {
	return nodes.map((node) => "children" in node ? plainText$1(node.children) : node.type === "break" ? " " : node.text).join("").trim();
}
const planReadSchema = object({
	projectId: hashSchema,
	plan: planNameSchema,
	hash: hashSchema,
	readAt: timeSchema
});

// shared/plan-summary.ts
const summaryDisclosure = "Share default plan keys, slice IDs, states, read times, coverage and an opaque revision. The receiver's paired viewers can see the summary. Compatible receivers also get titles, short excerpts and dependency details by default. Excerpts may be sensitive. Turn off Plan details in Machines to share only the summary. Documents, paths, branches and PR details stay on this PC.";
const SUMMARY_LIFETIME = 6e4;
const key = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
const sliceId$1 = string().regex(/^(?:[a-z0-9][a-z0-9.-]{0,63}|[A-Z][a-z]?)$/);
const slice$2 = strictObject({
	id: sliceId$1,
	state: sliceStateSchema
});
const plan$1 = strictObject({
	key,
	state: planStateSchema.nullable(),
	slices: array(slice$2).max(512)
});
const summaryPlans = array(plan$1).max(128).refine((rows) => new Set(rows.map((row) => row.key)).size === rows.length && rows.reduce((sum, row) => sum + row.slices.length, 0) <= 512 && rows.every((row) => new Set(row.slices.map((one) => one.id)).size === row.slices.length), "Invalid plan or slice set");
const summarySnapshot = discriminatedUnion("coverage", [strictObject({
	coverage: literal("available"),
	readAt: countSchema,
	revision: hashSchema,
	plans: summaryPlans
}), strictObject({
	coverage: literal("unavailable"),
	readAt: countSchema
})]);
const summaryView = strictObject({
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

// shared/project.ts
const sliceReportSchema = object({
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
const time$1 = timeSchema.nullable();
const line = string().nullable();
const taskStateSchema = _enum([
	"reserved",
	"pending",
	"started",
	"completed",
	"cancelled",
	"failed"
]);
const taskSchema = object({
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
	planKey: planNameSchema.optional()
});
const sliceSchema = object({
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
const planSchema = object({
	name: planNameSchema,
	title: string(),
	state: planStateSchema.nullable(),
	startedAt: time$1,
	completedAt: time$1
});
const graphSchema = object({
	columns: array(array(sliceRefSchema)),
	independent: array(sliceRefSchema),
	edges: array(object({
		from: sliceRefSchema,
		to: sliceRefSchema,
		resolved: boolean()
	})),
	cycles: array(array(sliceRefSchema))
});
const milestoneSchema = object({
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
const worktreeSchema = object({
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
const coverage$1 = _enum([
	"available",
	"partial",
	"stale",
	"unavailable"
]);
const sourcesSchema = object({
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
const activeCountSchema = object({
	coverage: _enum(["complete", "incomplete"]),
	verified: countSchema
});
const progressSchema = object({
	completed: countSchema,
	total: countSchema,
	inProgress: countSchema
});
const machineWaitSchema = object({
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
const sharingSchema = object({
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
const subagentCountSchema = object({
	coverage: _enum([
		"complete",
		"partial",
		"unknown"
	]),
	verified: countSchema,
	expiresAt: countSchema.nullable(),
	deadlines: array(countSchema).optional()
});
const identity = {
	id: hashSchema,
	name: string()
};
const subagents = subagentCountSchema.optional();
const projectSectionSchema = discriminatedUnion("state", [object({
	...identity,
	state: literal("available"),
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
	...identity,
	state: literal("unavailable"),
	reason: _enum(["invalid-data", "no-answer"]),
	sharing: sharingSchema.optional(),
	tasks: array(taskSchema).optional(),
	subagents
})]);
const overviewSectionSchema = object({
	projects: array(object({
		...identity,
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

// shared/activity-report.ts
const activityPlanSchema = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
const legacyActivitySliceRef = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*$/;
const activitySliceRef = /^[a-z0-9][a-z0-9-]*\/(?:[a-z0-9][a-z0-9.-]*|[A-Z][a-z]?)$/;
const slice$1 = string().regex(activitySliceRef);
const grant = string().regex(/^[A-Za-z0-9_-]{16,128}$/);
const reference = discriminatedUnion("kind", [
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
const execution = discriminatedUnion("source", [
	strictObject({ source: literal("unknown") }),
	strictObject({ source: literal("reporter") }),
	strictObject({
		source: literal("environment"),
		key: hashSchema
	})
]);
const match = {
	assignmentKey: hashSchema,
	runKey: hashSchema,
	t3Key: hashSchema.optional(),
	execution,
	observedAt: countSchema
};
const role = _enum([
	"implementation",
	"planning",
	"review",
	"session"
]);
const currentState = _enum([
	"reserved",
	"pending",
	"started"
]);
const assignments = discriminatedUnion("kind", [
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
const sample = strictObject({
	t3Key: hashSchema,
	observedAt: countSchema,
	boundOnly: literal(true).optional(),
	state: currentState.exclude(["reserved"]),
	execution: union([execution.options[1], execution.options[2]])
});
const transition = strictObject({
	runKey: hashSchema,
	sliceRef: slice$1,
	state: sliceReportSchema.shape.state,
	at: countSchema,
	lastResetAt: countSchema.optional()
});
const sampleHealthSchema = _enum([
	"disabled",
	"unread",
	"ok",
	"failed"
]);
const childProof = strictObject({
	key: hashSchema,
	observedAt: countSchema,
	t3: literal(true).optional(),
	environment: hashSchema.optional(),
	assignment: hashSchema.optional()
}).refine((proof) => proof.t3 ? proof.environment !== void 0 : proof.assignment !== void 0);
const MAX_CHILD_PROOFS = 128;
function legacyAssignment(row) {
	return row.kind === "suppression" || row.role !== "session" && (row.reference.kind !== "slice" || legacyActivitySliceRef.test(row.reference.key));
}
const activityReportSchema = strictObject({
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

// shared/checks.ts
const CHECKS_PATH = "/api/slice-checks/v1";
const OPEN_FOR = 864e5;
const repositoryName = string().regex(/^[a-z\d-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/i);
const pull = strictObject({
	repository: repositoryName,
	number: int().positive(),
	run: uuid(),
	refs: array(string().max(128).regex(activitySliceRef)).min(1).max(32),
	published: countSchema
});
const pulls = array(pull).max(16).refine((rows) => {
	const refs = rows.flatMap((row) => row.refs);
	return new Set(refs).size === refs.length && new Set(rows.map((row) => row.number)).size === rows.length;
});
const outcomes$2 = [
	"pending",
	"passed",
	"failed",
	"cancelled",
	"skipped",
	"unknown"
];
const job = strictObject({
	id: int().positive(),
	kind: _enum(["check", "status"]),
	name: string().min(1).max(120).regex(/^[^<>\p{C}]+$/u),
	outcome: _enum(outcomes$2),
	at: countSchema.nullable(),
	duration: countSchema.nullable()
});
const observation = strictObject({
	head: string().regex(/^[a-f0-9]{40}$/),
	readAt: countSchema,
	incomplete: boolean(),
	jobs: array(job).max(500)
});
const checkSelection = strictObject({
	project: hashSchema,
	ref: string().max(128).regex(activitySliceRef)
});
const checkView = strictObject({
	repository: repositoryName,
	number: int().positive(),
	source: _enum(["host", "source"]),
	stale: boolean(),
	result: observation.nullable()
}).nullable();
const checkSummary = checkSelection.extend({
	stale: boolean(),
	source: _enum(["host", "source"]),
	outcomes: partialRecord(_enum(outcomes$2), countSchema).nullable(),
	incomplete: boolean()
});
const checkSummaries = array(checkSummary).max(8192);
function summarizeChecks(selection, view) {
	const counts = {};
	for (const { outcome } of view.result?.jobs ?? []) counts[outcome] = (counts[outcome] ?? 0) + 1;
	return {
		...selection,
		stale: view.stale,
		source: view.source,
		outcomes: view.result ? counts : null,
		incomplete: view.result?.incomplete ?? false
	};
}

// shared/human-action.ts
const ACTION_FRESH_MS = 6e4;
const ACTION_SAVED_MS = 864e5;
const ACTION_MAX_AGE_MS = 30 * ACTION_SAVED_MS;
const ACTION_BYTES = 24576;
const plain = (length) => textSchema(length).refine((text) => !/\p{Bidi_Control}/u.test(text));
const actionRequest = strictObject({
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
const actionIdentity = strictObject({
	handle: uuid(),
	epoch: int().positive().max(65535),
	askedAt: timeSchema,
	revision: int().positive()
});
const actionHandoff = actionIdentity.extend({ offer: uuid() });
const actionState = _enum([
	"open",
	"answered",
	"picked-up",
	"resumed",
	"withdrawn",
	"dismissed"
]);
const localAction = strictObject({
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
const transferReceipt = actionIdentity.pick({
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

// shared/machines.ts
const machineSettingsPath = "/api/settings/machines";
const machineMode = _enum([
	"standalone",
	"host",
	"send"
]);
const machineLabel = string().trim().min(1).max(64).regex(/^[^\p{C}]+$/u);
const machineOrigin = string().max(263).regex(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+ts\.net:8443$/);
const machineCode = string().regex(/^[\w-]{1,1024}$/);
const machineConsent = "A guessed repository name can be checked against its fingerprint. Upshot shares this machine’s chosen name, the project fingerprint and opaque registration identifiers with the named receiver. Activity includes plan and slice references, roles, states and times, run correlation keys, read health and, if separately enabled, verified local T3 activity. The receiver’s operator, paired browsers and host administrators can see activity. Reports and short-lived completion evidence stay in memory.";
const machineConsentVersion = 1;
const revision$3 = { revision: hashSchema };
const projectConsent = {
	project: hashSchema,
	fingerprint: hashSchema,
	consentVersion: literal(1),
	...revision$3
};
const machineAction = discriminatedUnion("action", [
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
const invitationInfo = strictObject({
	id: uuid(),
	expiresAt: countSchema
});
const senderSummaryStatus = _enum([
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
const machineGrant = strictObject({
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
const machinePeer = strictObject({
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
const machineSettings = strictObject({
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
const machineAnswer = discriminatedUnion("kind", [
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

// shared/receiver-workspace.ts
const WORKSPACE_VERSION = 1;
const WORKSPACE_PATH = "/api/receiver/workspace";
const QUESTION_COVERAGE = "application/vnd.upshot.question-coverage+json";
const QUESTION_ACTIONS = "application/vnd.upshot.question-actions+json";
const SNAPSHOT_BYTES = 24576;
const SNAPSHOT_SCOPES = 32;
const SNAPSHOT_SKEW = 5e3;
const DAY = 864e5;
const approval = {
	disclosureVersion: literal(1),
	approvalRevision: int().positive(),
	generation: uuid(),
	relationship: uuid(),
	audience: uuid()
};
const project$2 = {
	grant: uuid(),
	project: hashSchema,
	senderGeneration: uuid(),
	receiverGeneration: uuid()
};
const quota$1 = {
	pool: hashSchema,
	window: string().regex(/^[a-zA-Z0-9_.-]{1,48}$/)
};
const snapshotScope = discriminatedUnion("feed", [
	strictObject({
		...approval,
		...project$2,
		feed: literal("plans"),
		sourceGeneration: uuid()
	}),
	strictObject({
		...approval,
		...project$2,
		feed: literal("questions")
	}),
	strictObject({
		...approval,
		...quota$1,
		feed: literal("quota")
	})
]);
const WORKSPACE_QUESTION_LIMIT = 32;
const WORKSPACE_QUESTION_TEXT_LIMIT = 512;
const plainText = textSchema(512).refine((text) => !/\p{Bidi_Control}/u.test(text));
const workspaceQuestion = strictObject({
	id: hashSchema,
	text: plainText,
	deadline: countSchema.nullable(),
	detail: plainText.optional(),
	askedAt: countSchema.optional(),
	revision: int().positive().optional(),
	plan: summaryPlans.element.shape.key.optional(),
	slice: summaryPlans.element.shape.slices.element.shape.id.optional()
}).refine((row) => row.slice === void 0 || row.plan !== void 0);
const questions = array(workspaceQuestion).max(32).refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
const questionScope = snapshotScope.options[1];
const reportedAction = actionIdentity.extend({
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
const actionCopy = strictObject({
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
const actionObservation = strictObject({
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
const actionPublication = strictObject({
	action: literal("human-actions"),
	version: literal(1),
	sentAt: countSchema,
	observations: array(actionObservation).min(1).max(32)
}).refine(({ observations, sentAt }) => observations.every((row) => row.readAt <= sentAt) && new Set(observations.map((row) => row.scope.grant)).size === observations.length);
const actionReceipt = strictObject({
	generation: uuid(),
	result: _enum([
		"accepted",
		"denied",
		"copy-missing"
	]),
	transfers: array(transferReceipt).max(32).optional()
});
const reading = strictObject({
	provider: providerSchema,
	remainingPercent: number().min(0).max(100),
	resetAt: countSchema.max(Date.UTC(9999, 0)).nullable()
});
const result = { readAt: countSchema };
const snapshot = discriminatedUnion("kind", [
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
const snapshotPublication = strictObject({
	action: literal("workspace-update"),
	version: literal(1),
	scope: snapshotScope,
	sentAt: countSchema,
	result: union([snapshot, strictObject({
		...result,
		kind: literal("failed")
	})])
}).refine(({ scope, result }) => result.kind === "failed" || scope.feed === result.kind).refine(({ result }) => result.kind !== "quota" || result.reading.resetAt === null || result.reading.resetAt > result.readAt);
function snapshotDeadline(data, sentAt, receivedAt) {
	const maximum = data.readAt + Math.min(0, receivedAt - sentAt) + (data.kind === "plans" ? 3 * DAY : DAY);
	const reset = data.kind === "quota" ? data.reading.resetAt : null;
	return reset === null ? maximum : Math.min(maximum, reset + Math.min(0, receivedAt - sentAt));
}
const view = {
	source: machineLabel,
	lastRead: countSchema,
	expiresAt: countSchema,
	refresh: _enum(["ok", "unknown"])
};
const saved = discriminatedUnion("kind", [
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
const availability = _enum([
	"off",
	"unknown",
	"last-known"
]);
const workspaceView = strictObject({
	now: countSchema,
	availability: strictObject({
		plans: availability,
		questions: availability,
		quota: availability
	}),
	snapshots: array(saved).max(32)
});
const questionSource = strictObject({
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
const workspaceViewerView = workspaceView.extend({
	questionSources: array(questionSource).max(32).optional(),
	actions: array(actionCopy).max(64 * 32).optional(),
	actionAliases: array(hashSchema).max(64 * 32).optional(),
	actionGaps: array(hashSchema).max(32).optional()
});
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

// shared/timeline-history.ts
const HISTORY_AGE = 2592e5;
const HISTORY_PATH = "/api/receiver/history/v1";
const HISTORY_DETAILS = "application/vnd.upshot.timeline-index+json";
const HISTORY_SETTINGS_PATH = "/api/settings/machines/history";
const time = countSchema.max(Date.UTC(9999, 0));
const index = countSchema.max(1023);
const title = string().min(1).max(160).regex(/^[^\p{C}]+$/u).nullable();
const planKey = string().regex(/^[a-z0-9][a-z0-9-]{0,127}$/);
const sliceKey = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,63}$/);
const sampleState = _enum(["pending", "started"]);
const endState = _enum([
	"completed",
	"cancelled",
	"failed"
]);
const transitionState = _enum([
	"queued",
	"dependency",
	"ci",
	"approval",
	"resumed",
	"cancelled",
	"reset"
]);
const event = union([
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
const historyEvidence = strictObject({
	attempt: hashSchema,
	run: hashSchema,
	plan: tuple([planKey, title]).nullable(),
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
const group = tuple([
	hashSchema,
	index,
	index.nullable(),
	index.nullable(),
	historyEvidence.shape.role,
	historyEvidence.shape.execution,
	historyEvidence.shape.events
]);
const coverage = strictObject({
	earliest: time.nullable(),
	missing: countSchema,
	rejected: countSchema,
	omittedGroups: countSchema,
	omittedEvents: countSchema
});
const historyRecords = strictObject({
	runs: array(hashSchema).max(1024),
	plans: array(tuple([planKey, title])).max(1024),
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
	const usedRuns = /* @__PURE__ */ new Set(), usedPlans = /* @__PURE__ */ new Set(), usedSlices = /* @__PURE__ */ new Set();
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
const historyResult = discriminatedUnion("kind", [strictObject({
	kind: literal("history"),
	readAt: time,
	records: historyRecords
}), strictObject({
	kind: literal("failed"),
	readAt: time
})]);
const historyPermission = strictObject({
	revision: int().positive(),
	enabled: boolean()
});
const DEFAULT_HISTORY_PERMISSION = {
	revision: 1,
	enabled: true
};
const historySettings = strictObject({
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
const historySettingChange = strictObject({
	revision: hashSchema,
	grant: uuid(),
	enabled: boolean()
});
const revision$2 = uuid();
const historySelection = strictObject({
	scope: uuid(),
	revision: revision$2
});
const historyEntry = historySelection.extend({
	project: hashSchema,
	source: machineLabel,
	readAt: time,
	expiresAt: time,
	evidenceOffset: int().min(-5e3).max(0),
	refresh: _enum(["ok", "stale"]),
	coverage
});
const historySourceStatus = strictObject({
	project: hashSchema,
	source: machineLabel,
	liveSource: uuid(),
	scope: revision$2.nullable(),
	state: _enum([
		"available",
		"off",
		"expired",
		"waiting"
	])
});
const historyIndex = strictObject({
	now: time,
	scopes: array(historyEntry).max(32),
	sources: array(historySourceStatus).optional()
});
const historyCopy = strictObject({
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
	const runIndexes = /* @__PURE__ */ new Map(), planIndexes = /* @__PURE__ */ new Map(), sliceIndexes = /* @__PURE__ */ new Map();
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

// shared/sign-in.ts
const randomTextSchema = string().regex(/^[A-Za-z0-9_-]{43}$/);
const base64url = string().regex(/^[A-Za-z0-9_-]{1,512}$/);
const TICKET_NAME = "ticket";
const proofRequestSchema = strictObject({ challenge: randomTextSchema });
const proofSchema = object({
	run: uuid(),
	signature: base64url
});
function proofText(address, run, challenge) {
	return `upshot dashboard proof 1\n${address}\n${run}\n${challenge}`;
}
const signInRequestSchema = strictObject({ ticket: randomTextSchema });
const signInSchema = object({
	token: randomTextSchema,
	publicKey: base64url
});
const sessionSchema = object({
	build: string(),
	version: string(),
	ready: boolean()
});
const problemSchema = object({ error: object({
	code: string(),
	message: string()
}) });
const SESSION_ENDED = "session-ended";
const SIGNED_OUT = "signed-out";
const SERVER_STOPPING = "stopping";

// shared/quota.ts
const quotaWindowSchema = object({
	window: string().nullable(),
	remaining: number().nullable(),
	reserved: number().nullable(),
	available: number().nullable(),
	unit: string().nullable(),
	observedAt: timeSchema.nullable(),
	resetAt: timeSchema.nullable(),
	stale: boolean()
});
const WINDOWS = /* @__PURE__ */ new Map([
	["five_hour", "session"],
	["300 min", "session"],
	["seven_day", "week"],
	["10080 min", "week"],
	["weekly", "week"]
]);
function windowName(window) {
	return window === null ? "limit" : WINDOWS.get(window) ?? window;
}
const quotaPoolSchema = object({
	id: string(),
	provider: providerSchema,
	name: string().nullable(),
	subscription: string().nullable(),
	windows: array(quotaWindowSchema)
});
const readerProviderSchema = _enum([
	"codex",
	"claude",
	"antigravity"
]);
const READER_PROVIDERS = readerProviderSchema.options;
const readerProblemSchema = _enum([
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
const quotaReaderSchema = object({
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
const quotaSectionSchema = object({
	coverage: _enum([
		"available",
		"partial",
		"unavailable"
	]),
	pools: array(quotaPoolSchema),
	readers: array(quotaReaderSchema).optional()
});
const scopeSchema = string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/);
const enableReaderSchema = strictObject({
	provider: readerProviderSchema,
	scope: scopeSchema.optional(),
	canSpendCredits: boolean().optional()
}).refine(({ provider, canSpendCredits }) => provider === "claude" || canSpendCredits === void 0);
const disableReaderSchema = strictObject({ provider: readerProviderSchema });
const readerSettingsSchema = object({ readers: array(object({
	...quotaReaderSchema.shape,
	scope: string().nullable(),
	scopes: array(string()),
	credits: object({
		canSpend: boolean(),
		at: timeSchema,
		until: timeSchema
	}).nullable()
})) });
const PROGRAMS = {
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
const generalSchema = strictObject({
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
const DEFAULT_GENERAL = {
	timeZone: "local",
	openOnly: true,
	view: "timeline"
};
const revisionSchema$1 = hashSchema.nullable();
const generalAnswerSchema = object({
	general: generalSchema,
	revision: revisionSchema$1,
	problem: string().nullable()
});
const generalChangeSchema = strictObject({
	general: generalSchema,
	revision: revisionSchema$1
});
const rules$1 = {
	strategy: string().nullable(),
	pin: json(),
	allow: json(),
	prefer: json()
};
const routingValuesSchema = strictObject({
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
const routingAnswerSchema = object({
	values: routingValuesSchema,
	exists: boolean(),
	revision: revisionSchema$1,
	problem: string().nullable()
});
const routingCheckSchema = strictObject({ values: routingValuesSchema });
const routingChangeSchema = strictObject({
	values: routingValuesSchema,
	revision: revisionSchema$1
});
const routingClearSchema = strictObject({ revision: revisionSchema$1 });
const learningChangeSchema = strictObject({ enabled: boolean() });
const learningForgetSchema = strictObject({ project: string().min(1).max(128) });
const learningResetSchema = strictObject({ confirm: literal(true) });
const deletedSchema = object({ deleted: countSchema });
const allowanceSchema = discriminatedUnion("provider", [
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
const readingChangeSchema = strictObject({
	allowance: allowanceSchema,
	windows: array(strictObject({
		window: string(),
		remaining: number().min(0).max(100),
		resetAt: timeSchema.nullable()
	})).min(1).max(2)
});
const readingsSchema = object({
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
const readingRemovalSchema = union([strictObject({
	source: readingsSchema.shape.readings.element.shape.source,
	scope: scopeSchema
}), strictObject({ all: literal(true) })]);

// shared/server.ts
const serverSectionSchema = object({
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
const pairingSchema = discriminatedUnion("kind", [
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
const pairRequest = strictObject({
	name: lineSchema(60),
	code: string().max(64)
});
const phoneStatus = object({
	enabled: boolean(),
	online: boolean(),
	address: string().nullable(),
	problem: string().nullable(),
	change: string().nullable()
});
const devicesSectionSchema = object({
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

// server/routing/capacity.ts
const BALANCE_SOURCES = [
	"telemetry",
	"estimate",
	"user"
];
const HOUR_MS$1 = 36e5;
const limitKey = ({ poolId, window }) => JSON.stringify([poolId, window]);
const amount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const hasUnit = (unit) => typeof unit === "string" && unit.length > 0;
function createCapacityContext({ now, maxAgeMs, pools, observations = [], reservations = [], usage = [] }) {
	if (!Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) throw new RangeError("Capacity requires a clock and a positive maximum evidence age");
	const byId = new Map(pools.map((pool) => [pool.id, pool]));
	if (byId.size !== pools.length) throw new Error("Duplicate capacity pool ID");
	function canonicalPool(poolId, path = /* @__PURE__ */ new Set()) {
		if (path.has(poolId)) throw new Error("Cycle in shared capacity pools");
		const sharedPoolId = byId.get(poolId)?.sharedPoolId;
		if (sharedPoolId == null) return poolId;
		return canonicalPool(sharedPoolId, /* @__PURE__ */ new Set([...path, poolId]));
	}
	function resolveLimits(poolIds) {
		const limits = /* @__PURE__ */ new Map();
		const visited = /* @__PURE__ */ new Set();
		function visit(poolId, path) {
			if (path.has(poolId)) throw new Error("Cycle in capacity pool relationships");
			if (visited.has(poolId)) return;
			const pool = byId.get(poolId);
			const nextPath = /* @__PURE__ */ new Set([...path, poolId]);
			if (pool?.sharedPoolId != null) visit(pool.sharedPoolId, nextPath);
			else {
				const windows = pool?.windows?.length ? pool.windows : [null];
				for (const window of windows) {
					const limit = {
						poolId,
						window
					};
					limits.set(limitKey(limit), limit);
				}
			}
			if (pool?.parentPoolId != null) visit(pool.parentPoolId, nextPath);
			visited.add(poolId);
		}
		for (const poolId of poolIds) visit(poolId, /* @__PURE__ */ new Set());
		return limits;
	}
	const canonicalRecord = (record) => ({
		...record,
		poolId: canonicalPool(record.poolId)
	});
	function index(records) {
		const groups = /* @__PURE__ */ new Map();
		for (const record of records) {
			const canonical = canonicalRecord(record);
			const key = limitKey(canonical);
			const existing = groups.get(key);
			if (existing === void 0) groups.set(key, [canonical]);
			else existing.push(canonical);
		}
		return groups;
	}
	const balances = index(observations);
	const holds = index(reservations);
	const measurements = index(usage);
	function currentLimit(limit) {
		const key = limitKey(limit);
		return readLimit(limit, {
			now,
			maxAgeMs,
			observations: balances.get(key) ?? [],
			reservations: holds.get(key) ?? [],
			usage: measurements.get(key) ?? []
		});
	}
	return {
		resolveLimits,
		canonicalRecord,
		readLimit: currentLimit
	};
}
function datedObservations(observations, now) {
	return observations.filter((entry) => Number.isFinite(entry.observedAt) && entry.observedAt <= now && (entry.resetAt == null || Number.isFinite(entry.resetAt) && entry.resetAt > entry.observedAt) && (entry.expiresAt == null || Number.isFinite(entry.expiresAt) && entry.expiresAt > entry.observedAt));
}
function chooseBalance(observations, now, maxAgeMs) {
	const dated = datedObservations(observations, now);
	const balances = dated.filter((entry) => BALANCE_SOURCES.includes(entry.source) && amount(entry.remaining) && hasUnit(entry.unit)).sort((left, right) => BALANCE_SOURCES.indexOf(left.source) - BALANCE_SOURCES.indexOf(right.source) || right.observedAt - left.observedAt);
	const latestRejection = dated.filter((entry) => entry.source === "rejection").sort((left, right) => right.observedAt - left.observedAt || (right.resetAt ?? 1e400) - (left.resetAt ?? 1e400))[0];
	const latestTelemetry = balances.find((entry) => entry.source === "telemetry");
	const confirmed = latestTelemetry !== void 0 && latestRejection !== void 0 && latestTelemetry.observedAt > latestRejection.observedAt;
	if (latestRejection && !confirmed && (latestRejection.resetAt == null || latestRejection.resetAt > now)) return {
		...latestRejection,
		remaining: 0
	};
	const reportedReset = balances.find((entry) => entry.source !== "estimate" && entry.resetAt != null);
	const boundary = latestRejection?.resetAt != null && latestRejection.observedAt >= (reportedReset?.observedAt ?? -1e400) ? latestRejection : reportedReset;
	const lastReset = boundary?.resetAt != null && boundary.resetAt <= now ? boundary.resetAt : -1e400;
	const fresh = balances.filter((entry) => entry.observedAt >= lastReset && entry.observedAt >= (latestTelemetry?.observedAt ?? -1e400) && entry.observedAt > (latestRejection?.observedAt ?? -1e400) && now - entry.observedAt < maxAgeMs && (entry.resetAt == null || entry.resetAt > now) && (entry.expiresAt == null || entry.expiresAt > now));
	const best = fresh[0];
	if (best && fresh.some((entry) => entry.source === best.source && entry.observedAt === best.observedAt && (entry.remaining !== best.remaining || entry.unit !== best.unit || (entry.resetAt ?? null) !== (best.resetAt ?? null)))) return null;
	return best ?? null;
}
function activeReservations(reservations, now) {
	const active = /* @__PURE__ */ new Map();
	for (const entry of reservations) {
		if (!Number.isFinite(entry.expiresAt) || entry.expiresAt <= now) continue;
		const previous = active.get(entry.id);
		if (!entry.id || previous && (previous.amount !== entry.amount || previous.unit !== entry.unit || previous.expiresAt !== entry.expiresAt)) throw new Error("Active reservations require distinct IDs within each limit");
		active.set(entry.id, entry);
	}
	return [...active.values()].map(({ id, amount, unit, expiresAt }) => ({
		id,
		amount,
		unit,
		expiresAt
	}));
}
function recentBurnRate(usage, now, maxAgeMs, unit) {
	const measured = usage.filter((entry) => hasUnit(entry.unit) && (unit == null || entry.unit === unit) && amount(entry.amount) && Number.isFinite(entry.startedAt) && entry.endedAt > entry.startedAt && entry.endedAt <= now && now - entry.startedAt < maxAgeMs).sort((left, right) => right.endedAt - left.endedAt || right.startedAt - left.startedAt)[0];
	if (!measured) return null;
	const { amount: consumed, unit: measuredUnit, source, startedAt, endedAt } = measured;
	return {
		perHour: consumed / ((endedAt - startedAt) / HOUR_MS$1),
		unit: measuredUnit,
		source,
		startedAt,
		endedAt
	};
}
function readLimit(limit, { now, maxAgeMs, observations, reservations, usage }) {
	const balance = limit.window == null ? null : chooseBalance(observations, now, maxAgeMs);
	const unit = balance?.unit ?? null;
	const active = activeReservations(reservations, now);
	const reserved = active.every((entry) => entry.unit === unit && amount(entry.amount)) ? active.reduce((total, entry) => total + (amount(entry.amount) ? entry.amount : 0), 0) : null;
	const remaining = balance?.remaining ?? null;
	let available = null;
	if (remaining === 0) available = 0;
	else if (remaining != null && reserved != null) available = Math.max(0, remaining - reserved);
	const resetAt = balance?.resetAt ?? null;
	return {
		...limit,
		remaining,
		reserved,
		available,
		unit,
		resetAt,
		timeToResetMs: resetAt == null ? null : resetAt - now,
		status: available == null ? "unknown" : available === 0 ? "exhausted" : "available",
		source: balance?.source ?? null,
		observedAt: balance?.observedAt ?? null,
		reservations: active,
		burnRate: recentBurnRate(usage, now, maxAgeMs, unit)
	};
}
function interpretCapacity({ poolIds, ...inputs }) {
	const context = createCapacityContext(inputs);
	const limits = [...context.resolveLimits(poolIds).values()].map(context.readLimit);
	const statuses = new Set(limits.map((limit) => limit.status));
	return {
		status: statuses.has("exhausted") ? "exhausted" : limits.length === 0 || statuses.has("unknown") ? "unknown" : "available",
		limits
	};
}
function capacityEvidence({ poolIds, ...inputs }) {
	const context = createCapacityContext(inputs);
	const { now, maxAgeMs } = inputs;
	const observations = datedObservations(inputs.observations ?? [], now).filter((entry) => entry.source === "rejection" || BALANCE_SOURCES.includes(entry.source) && amount(entry.remaining) && hasUnit(entry.unit));
	const latestByLimit = /* @__PURE__ */ new Map();
	for (const entry of observations) {
		const canonical = context.canonicalRecord(entry);
		const key = limitKey(canonical);
		if (entry.observedAt > (latestByLimit.get(key)?.observedAt ?? -1e400)) latestByLimit.set(key, canonical);
	}
	return [...context.resolveLimits(poolIds).values()].map((limit) => {
		const reading = context.readLimit(limit);
		const latest = latestByLimit.get(limitKey(limit));
		const stale = reading.observedAt == null && latest != null && (latest.resetAt != null && latest.resetAt <= now || latest.expiresAt != null && latest.expiresAt <= now || latest.source !== "rejection" && now - latest.observedAt >= maxAgeMs);
		return stale ? {
			...reading,
			stale,
			observedAt: latest.observedAt,
			resetAt: latest.resetAt ?? null
		} : {
			...reading,
			stale: false
		};
	});
}
function sumEstimates(estimates) {
	const unit = estimates[0]?.unit;
	if (!hasUnit(unit)) return null;
	let min = 0;
	let max = 0;
	for (const entry of estimates) {
		if (entry?.unit !== unit || !amount(entry.min) || !amount(entry.max) || entry.min > entry.max) return null;
		min += entry.min;
		max += entry.max;
	}
	return amount(max) ? {
		min,
		max,
		unit
	} : null;
}
function demandFit(limit, demand) {
	if (limit.available === 0 && demand?.max !== 0) return "shortfall";
	if (limit.available == null || demand?.unit !== limit.unit) return "unknown";
	if (demand.min > limit.available) return "shortfall";
	return demand.max <= limit.available ? "fits" : "uncertain";
}
function estimateBuild({ jobs, ...inputs }) {
	const context = createCapacityContext(inputs);
	const buildLimits = /* @__PURE__ */ new Map();
	for (const job of jobs) {
		const jobLimits = context.resolveLimits(job.poolIds);
		if (jobLimits.size === 0) throw new Error("A build job must name its capacity pools");
		const estimates = /* @__PURE__ */ new Map();
		for (const entry of job.estimates ?? []) {
			const key = limitKey(context.canonicalRecord(entry));
			const previous = estimates.get(key);
			if (previous && (previous.min !== entry.min || previous.max !== entry.max || previous.unit !== entry.unit)) throw new Error("Conflicting estimates for the same job and limit");
			estimates.set(key, entry);
		}
		for (const [key, limit] of jobLimits) {
			const existing = buildLimits.get(key);
			if (existing === void 0) buildLimits.set(key, {
				limit,
				estimates: [estimates.get(key)]
			});
			else existing.estimates.push(estimates.get(key));
		}
	}
	const limits = [...buildLimits.values()].map(({ limit, estimates }) => {
		const capacity = context.readLimit(limit);
		const demand = sumEstimates(estimates);
		return {
			...capacity,
			demand,
			fit: demandFit(capacity, demand)
		};
	});
	const statuses = new Set(limits.map((limit) => limit.fit));
	return {
		status: [
			"shortfall",
			"unknown",
			"uncertain"
		].find((value) => statuses.has(value)) ?? "fits",
		limits
	};
}

// server/routing/learning.ts
const recordSchema$3 = custom((value) => value !== null && typeof value === "object");
const resultSchema = _enum([
	"accepted",
	"rejected",
	"cancelled",
	"infrastructure-failure"
]);
const confidenceSchema = _enum([
	"low",
	"medium",
	"high"
]);
const storedOutcomeSchema = string();
const MIN_SAMPLES = 10;
const Z_95 = 1.96;
const APPLICATION_ID = 0x5550534c;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;
const EFFORT_SUFFIXES = [
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
const OPEN_STATES = /* @__PURE__ */ new Set([
	"reserved",
	"pending",
	"started"
]);
function identifier(value, field) {
	if (typeof value !== "string" || !IDENTIFIER.test(value)) throw new TypeError(`Expected an opaque identifier for ${field}`);
	return value;
}
function modelRevision({ modelProvider, modelId } = {}) {
	if (typeof modelProvider !== "string" || typeof modelId !== "string") return null;
	const revision = `${modelProvider}:${modelId}`;
	return IDENTIFIER.test(revision) ? revision : null;
}
function withoutEffort(id) {
	const suffix = EFFORT_SUFFIXES.find((value) => id.endsWith(`-${value}`));
	return suffix ? id.slice(0, -(suffix.length + 1)) : id;
}
function sameDispatchedModel(dispatchedModelId, executedModelId) {
	return typeof dispatchedModelId === "string" && typeof executedModelId === "string" && withoutEffort(dispatchedModelId) === withoutEffort(executedModelId);
}
function count(value, field, minimum = 0) {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) throw new TypeError(`Expected an integer of at least ${String(minimum)} for ${field}`);
	return value;
}
function workClass({ role, taskClass, difficulty }) {
	return {
		role: identifier(role, "role"),
		taskClass: identifier(taskClass, "taskClass"),
		difficulty: identifier(difficulty, "difficulty")
	};
}
function measuredUsage(input) {
	if (input === null) throw new TypeError("Cannot destructure property 'amount' of 'object null' as it is null.");
	const record = recordSchema$3.safeParse(input);
	if (!record.success) throw new TypeError("Expected nonnegative measured usage and a confidence level");
	const { amount, unit, confidence } = record.data;
	const level = confidenceSchema.safeParse(confidence);
	if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || !level.success) throw new TypeError("Expected nonnegative measured usage and a confidence level");
	return {
		amount,
		unit: identifier(unit, "usage.unit"),
		confidence: level.data
	};
}
function outcomeRecord(input) {
	if (input == null) throw new TypeError(`Cannot destructure property 'result' of 'input' as it is ${String(input)}.`);
	const record = recordSchema$3.safeParse(input);
	if (!record.success) throw new TypeError("Expected a terminal task result");
	const { result: rawResult, elapsedMs, usage } = record.data;
	const parsed = resultSchema.safeParse(rawResult);
	if (!parsed.success) throw new TypeError("Expected a terminal task result");
	const result = parsed.data;
	const attemptedWork = result === "accepted" || result === "rejected";
	const attempts = count(record.data["attempts"], "attempts", attemptedWork ? 1 : 0);
	const rework = count(record.data["rework"], "rework");
	return {
		...workClass(record.data),
		projectId: identifier(record.data["projectId"], "projectId"),
		taskId: identifier(record.data["taskId"], "taskId"),
		modelRevision: identifier(record.data["modelRevision"], "modelRevision"),
		result,
		attempts,
		rework,
		firstPassAccepted: result === "accepted" && attempts === 1 && rework === 0,
		...elapsedMs === void 0 ? {} : { elapsedMs: count(elapsedMs, "elapsedMs") },
		...usage === void 0 ? {} : { usage: measuredUsage(usage) }
	};
}
function enabled(db) {
	return db.prepare("SELECT enabled FROM settings WHERE id = 1").get()?.["enabled"] === 1;
}
function outcomes$1(db) {
	return db.prepare("SELECT outcome FROM outcomes ORDER BY project, task").all().map(({ outcome }) => outcomeRecord(JSON.parse(storedOutcomeSchema.parse(outcome))));
}
function interval95(successes, samples) {
	if (samples === 0) return null;
	const rate = successes / samples;
	const variance = Z_95 * Z_95 / samples;
	const center = rate + variance / 2;
	const margin = Z_95 * Math.sqrt((rate * (1 - rate) + variance / 4) / samples);
	return {
		lower: Math.max(0, (center - margin) / (1 + variance)),
		upper: Math.min(1, (center + margin) / (1 + variance))
	};
}
function comparison(history, request) {
	const { role, taskClass, difficulty } = workClass(request);
	const { modelRevisions } = request;
	if (!Array.isArray(modelRevisions)) throw new TypeError("Expected a list of model revisions");
	const candidates = new Map(modelRevisions.map((value) => {
		const modelRevision = identifier(value, "modelRevision");
		return [modelRevision, {
			modelRevision,
			samples: 0,
			firstPassAccepted: 0,
			cancellations: 0,
			infrastructureFailures: 0
		}];
	}));
	for (const entry of history) {
		const candidate = candidates.get(entry.modelRevision);
		if (!candidate || entry.role !== role || entry.taskClass !== taskClass || entry.difficulty !== difficulty) continue;
		if (entry.result === "cancelled") candidate.cancellations += 1;
		else if (entry.result === "infrastructure-failure") candidate.infrastructureFailures += 1;
		else {
			candidate.samples += 1;
			if (entry.firstPassAccepted) candidate.firstPassAccepted += 1;
		}
	}
	const statistics = [...candidates.values()].map((candidate) => ({
		...candidate,
		interval: interval95(candidate.firstPassAccepted, candidate.samples)
	}));
	const undecided = {
		preferredModelRevision: null,
		candidates: statistics
	};
	if (statistics.length < 2) return {
		...undecided,
		reason: "fewer-than-two-candidates"
	};
	if (statistics.some(({ samples }) => samples < MIN_SAMPLES)) return {
		...undecided,
		reason: "insufficient-samples"
	};
	const preferred = statistics.find((candidate) => statistics.every((other) => candidate === other || (candidate.interval?.lower ?? -1e400) > (other.interval?.upper ?? 1e400)));
	if (!preferred) return {
		...undecided,
		reason: "overlapping-intervals"
	};
	return {
		...undecided,
		preferredModelRevision: preferred.modelRevision,
		reason: "higher-first-pass-acceptance"
	};
}
function fileState(path) {
	return lstatSync(path, { throwIfNoEntry: false });
}
function rejectLinkedFile(path) {
	const state = fileState(path);
	if (state && (!state.isFile() || state.nlink !== 1)) throw new Error("Unsafe learning database path");
	return state;
}
function ensureSchema(db, create) {
	const version = db.prepare("PRAGMA user_version").get()?.["user_version"];
	const applicationId = db.prepare("PRAGMA application_id").get()?.["application_id"];
	if (applicationId === APPLICATION_ID && version === 1) return;
	const existing = db.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get();
	if (!create || applicationId !== 0 || version !== 0 || existing) throw new Error("Unsupported learning database schema");
	db.exec(`
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL);
    INSERT INTO settings VALUES (1, 0);
    CREATE TABLE outcomes (
      project TEXT NOT NULL,
      task TEXT NOT NULL,
      outcome TEXT NOT NULL,
      PRIMARY KEY (project, task)
    ) WITHOUT ROWID;
    PRAGMA application_id = ${String(APPLICATION_ID)};
    PRAGMA user_version = 1;
  `);
}
function openLearningStore(homeDirectory = homedir()) {
	if (!isAbsolute(homeDirectory)) throw new TypeError("Expected an absolute user home directory");
	const directory = join(realpathSync(homeDirectory), ".upshot-learning");
	const file = join(directory, "outcomes.sqlite");
	function access(action, empty, { write = false, create = false } = {}) {
		if (create) mkdirSync(directory, {
			recursive: true,
			mode: 448
		});
		const root = fileState(directory);
		if (root && (!root.isDirectory() || process.platform !== "win32" && (root.mode & 63) !== 0)) throw new Error("Expected a private learning directory");
		if (!rejectLinkedFile(file) && !create) return empty;
		for (const suffix of [
			"-journal",
			"-wal",
			"-shm"
		]) rejectLinkedFile(file + suffix);
		const db = new DatabaseSync(file, { readOnly: !write });
		try {
			db.exec("PRAGMA busy_timeout = 5000");
			if (write) db.exec("PRAGMA secure_delete = ON; BEGIN IMMEDIATE");
			else db.exec("BEGIN");
			ensureSchema(db, create);
			const result = action(db);
			db.exec("COMMIT");
			return result;
		} finally {
			db.close();
		}
	}
	function save(input) {
		return access((db) => {
			if (!enabled(db)) return "disabled";
			const entry = outcomeRecord(input);
			const { changes } = db.prepare("INSERT INTO outcomes VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(entry.projectId, entry.taskId, JSON.stringify(entry));
			return changes === 1 ? "recorded" : "duplicate";
		}, "disabled", { write: true });
	}
	return {
		setEnabled(value) {
			if (typeof value !== "boolean") throw new TypeError("Expected a boolean learning preference");
			access((db) => db.prepare("UPDATE settings SET enabled = ? WHERE id = 1").run(Number(value)), void 0, {
				write: true,
				create: true
			});
		},
		inspect() {
			return access((db) => ({
				enabled: enabled(db),
				chosen: true,
				outcomes: outcomes$1(db)
			}), {
				enabled: false,
				chosen: false,
				outcomes: []
			});
		},
		record: save,
		settle({ assignments, ...input }) {
			if (!Array.isArray(assignments)) throw new TypeError("Expected the run assignment ledger");
			const attempts = assignments.map((record) => {
				if (record == null) throw new TypeError(`Cannot read properties of ${String(record)} (reading 'id')`);
				return recordSchema$3.safeParse(record).data ?? {};
			}).filter((record) => record["id"] === input.taskId);
			if (attempts.some((record) => typeof record["state"] === "string" && OPEN_STATES.has(record["state"]))) throw new Error("Settle a task only after its attempts settle");
			const final = attempts.at(-1);
			if ((input.result === "accepted" || input.result === "rejected") && final?.["state"] !== "completed") throw new Error(`Settle a ${input.result} task only when its last attempt completed`);
			if (!final) return {
				status: "skipped",
				reason: "no-attempt"
			};
			const revision = modelRevision(final);
			if (revision === null) return {
				status: "skipped",
				reason: "model-revision-unknown"
			};
			if (typeof final["actualModelId"] !== "string") return {
				status: "skipped",
				reason: "executed-model-unknown"
			};
			if (!sameDispatchedModel(final["modelId"], final["actualModelId"])) return {
				status: "skipped",
				reason: "executed-model-differs"
			};
			return { status: save({
				...input,
				modelRevision: revision,
				attempts: attempts.length
			}) };
		},
		correct(input) {
			const entry = outcomeRecord(input);
			return access((db) => db.prepare("UPDATE outcomes SET outcome = ? WHERE project = ? AND task = ?").run(JSON.stringify(entry), entry.projectId, entry.taskId).changes === 1, false, { write: true });
		},
		forgetProject(value) {
			const projectId = identifier(value, "projectId");
			return access((db) => db.prepare("DELETE FROM outcomes WHERE project = ?").run(projectId).changes, 0, { write: true });
		},
		reset() {
			return access((db) => db.prepare("DELETE FROM outcomes").run().changes, 0, { write: true });
		},
		compare(request) {
			const off = {
				preferredModelRevision: null,
				reason: "disabled",
				candidates: []
			};
			return access((db) => enabled(db) ? comparison(outcomes$1(db), request) : off, off);
		}
	};
}

// server/routing/selector.ts
const SCOPES = [
	"task",
	"project",
	"personal"
];
const ROUTE_FIELDS = [
	"routeId",
	"modelId",
	"modelRevision",
	"modelProvider",
	"host",
	"harness",
	"providerInstance",
	"subscriptionId"
];
const STRATEGIES = [
	"balanced",
	"quality",
	"conserve",
	"utilize",
	"manual"
];
const HOUR_MS = 36e5;
const approvalSchema = object({ routeId: string().min(1) });
const reason = (code, evidence = {}) => ({
	code,
	...evidence
});
const nonnegative = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
function routeMatches(candidate, filter) {
	return Object.entries(filter).every(([field, value]) => {
		return Reflect.get(candidate, field) === value;
	});
}
function validateFilter(filter) {
	const entries = Object.entries(filter);
	if (!entries.length || entries.some(([key, value]) => !ROUTE_FIELDS.includes(key) || typeof value !== "string" || !value)) throw new TypeError("Expected a route filter");
}
function routingPolicy(preferences, now) {
	const scopes = SCOPES.map((scope) => {
		const { override, ...saved } = preferences[scope] ?? {};
		const temporary = override != null && Number.isFinite(override.expiresAt) && override.expiresAt > now ? override : {};
		const pins = [saved.pin, temporary.pin].filter((pin) => pin != null);
		const allow = [saved.allow, temporary.allow].filter((filters) => filters != null);
		const prefer = temporary.prefer ?? saved.prefer ?? [];
		for (const filter of [
			...pins,
			...allow.flat(),
			...prefer
		]) validateFilter(filter);
		return {
			scope,
			pins,
			allow,
			prefer,
			strategy: temporary.strategy ?? saved.strategy
		};
	});
	const strategy = scopes.find((entry) => entry.strategy != null)?.strategy ?? "balanced";
	if (!STRATEGIES.includes(strategy)) throw new TypeError("Unknown routing strategy");
	const pins = Object.fromEntries(scopes.flatMap((entry) => entry.pins.flatMap((pin) => Object.entries(pin))));
	const conflicts = scopes.flatMap((entry) => entry.pins.flatMap((pin) => Object.keys(pin).filter((field) => pins[field] !== pin[field])));
	return {
		scopes,
		strategy,
		pins,
		conflicts: [...new Set(conflicts)]
	};
}
const creditApproved = (candidate, task) => candidate.cost?.kind === "metered" && candidate.cost.includedExhausted === true && approvalSchema.safeParse(task.creditApproval).data?.routeId === candidate.routeId;
function costBlock(candidate, task, limits) {
	const { cost } = candidate;
	if (cost?.kind === "included") return null;
	if (cost?.kind !== "metered") return reason("cost-unverified");
	if (cost.includedExhausted === true) {
		if (!creditApproved(candidate, task)) return reason("credits-need-approval");
	} else if (limits.allowMetered !== true) return reason("metered-cost-not-authorized");
	if (limits.maxCost == null) return null;
	if (!nonnegative(cost.upper) || !cost.currency || cost.currency !== limits.maxCost.currency) return reason("cost-unverified");
	return cost.upper > limits.maxCost.amount ? reason("cost-limit-exceeded") : null;
}
function checkCapabilityFilter(required) {
	if (required != null && typeof Reflect.get(Object(required), "filter") !== "function") throw new TypeError("required.filter is not a function");
}
function routeBlock(candidate, task, policy, limits) {
	for (const scope of policy.scopes) {
		if (!scope.pins.every((pin) => routeMatches(candidate, pin))) return reason("pin-mismatch", { scope: scope.scope });
		if (!scope.allow.every((filters) => filters.some((filter) => routeMatches(candidate, filter)))) return reason("route-outside-allowlist", { scope: scope.scope });
	}
	if (task.active && task.active.routeId !== candidate.routeId) return reason("cycle-owner");
	if (task.independentOf?.length) {
		if (typeof candidate.modelProvider !== "string" || !candidate.modelProvider.trim()) return reason("model-provider-unverified");
		if (task.independentOf.includes(candidate.modelProvider)) return reason("same-model-provider");
	}
	const discovery = candidate.discovery ?? {};
	if (discovery.enabled === false) return reason("provider-disabled");
	if (discovery.attempt === "rejected") return reason("dispatch-rejected");
	if (discovery.attempt === "pending") return reason("dispatch-pending");
	if (!(discovery.listed === true && discovery.enabled === true && discovery.dispatchSupported === true)) return reason("dispatch-unverified");
	if (task.active && (!task.active.childHandle || discovery.attempt !== "started")) return reason("continuation-unverified");
	const required = task.active ? [.../* @__PURE__ */ new Set([...task.requiredCapabilities, "continue"])] : task.requiredCapabilities;
	checkCapabilityFilter(required);
	const missing = required.filter((key) => candidate.capabilities?.[key] !== true);
	if (missing.length) return reason("capability-unverified", { requirements: missing });
	if (!nonnegative(candidate.profile?.quality) && task.bounded !== true) return reason("unprofiled-unbounded-work");
	return costBlock(candidate, task, limits);
}
function capacityAssessment(candidate, inputs, limits, approved = false) {
	const poolIds = candidate.poolIds ?? [];
	const capacity = interpretCapacity({
		...inputs,
		poolIds
	});
	const build = poolIds.length ? estimateBuild({
		...inputs,
		jobs: [...inputs.concurrentJobs ?? [], {
			poolIds,
			estimates: candidate.estimates
		}]
	}) : {
		status: "unknown",
		limits: []
	};
	const windows = capacity.limits.map((limit) => {
		const window = build.limits.find((entry) => entry.poolId === limit.poolId && entry.window === limit.window);
		if (window === void 0) throw new Error("Missing capacity window for this route");
		return window;
	});
	const counted = approved ? [] : windows;
	const unknown = !windows.length || counted.some((window) => window.fit === "unknown");
	const uncertain = counted.filter((window) => window.fit === "uncertain");
	const shortfalls = counted.filter((window) => window.fit === "shortfall");
	const unverifiableReserve = counted.some((window) => window.reservations.length > 0 && window.fit === "unknown" && (window.demand != null || window.reservations.some((hold) => hold.amount != null)));
	const exhausted = !approved && capacity.status === "exhausted";
	const uncertainReserve = uncertain.some((window) => (window.reserved ?? 0) > 0);
	let block = null;
	if (shortfalls.length || exhausted) block = reason("capacity-shortfall");
	else if (unverifiableReserve || limits.requireCapacity === true && unknown) block = reason("capacity-unverified");
	else if (uncertainReserve || limits.requireCapacity === true && uncertain.length) block = reason("capacity-fit-uncertain");
	const resets = shortfalls.map((window) => window.resetAt);
	const resetAt = block?.code === "capacity-shortfall" && !unknown && !unverifiableReserve && uncertain.length === 0 && resets.length > 0 && resets.every((reset) => reset !== null) ? Math.max(...resets) : null;
	return {
		capacity,
		windows,
		block,
		resetAt
	};
}
function projectedPressure(windows) {
	if (!windows.length || windows.some((window) => window.fit === "unknown")) return null;
	return Math.max(...windows.map((window) => {
		const burn = window.burnRate && window.timeToResetMs != null ? window.burnRate.perHour * window.timeToResetMs / HOUR_MS : 0;
		if (window.available === 0) return 1e400;
		if (window.demand === null || window.available === null) throw new Error("Missing demand for a rated window");
		return (window.demand.max + burn) / window.available;
	}));
}
function preferenceRank(candidate, filters) {
	const index = filters.findIndex((filter) => routeMatches(candidate, filter));
	return index === -1 ? 1e400 : index;
}
function ranking(candidate, assessment, policy, history) {
	const pressure = projectedPressure(assessment.windows);
	const fits = assessment.windows.length > 0 && assessment.windows.every((window) => window.fit === "fits");
	const resetTimes = assessment.windows.map((window) => window.timeToResetMs);
	const nextReset = fits && resetTimes.every((time) => time != null) ? Math.min(...resetTimes) : 1e400;
	const metered = candidate.cost?.kind === "metered" ? 1 : 0;
	const handoff = nonnegative(candidate.handoffMs) ? candidate.handoffMs : 1e400;
	const profile = ["curated-profile", -(candidate.profile?.quality ?? 0)];
	const capacity = ["capacity-pressure", pressure ?? 1e400];
	const cost = ["included-allowance", metered];
	const tradeoffs = {
		balanced: [
			profile,
			capacity,
			cost
		],
		quality: [
			profile,
			["handoff-cost", handoff],
			capacity,
			cost
		],
		conserve: [
			cost,
			capacity,
			profile
		],
		utilize: [
			["earliest-verified-reset", nextReset],
			capacity,
			profile,
			cost
		],
		manual: []
	};
	return [
		...policy.scopes.map(({ scope, prefer }) => [`${scope}-preference`, preferenceRank(candidate, prefer)]),
		["comparable-history", typeof history?.preferredModelRevision === "string" && candidate.modelRevision !== history.preferredModelRevision ? 1 : 0],
		...tradeoffs[policy.strategy],
		["provider-default", candidate.profile?.default === true ? 0 : 1],
		["handoff-cost", handoff],
		["stable-route-order", candidate.routeId]
	];
}
function difference(left, right) {
	if (left.rank === void 0 || right.rank === void 0) return null;
	for (const [index, [code, value]] of left.rank.entries()) {
		const against = right.rank[index]?.[1];
		if (against !== void 0 && value !== against) return {
			code,
			order: value < against ? -1 : 1
		};
	}
	return null;
}
function unavailableReason(entries, policy, task) {
	const active = task.active;
	const incumbent = active && entries.find((entry) => entry.candidate.routeId === active.routeId);
	if (active) return incumbent?.block ?? reason("cycle-owner-unresolved");
	if (!entries.some((entry) => routeMatches(entry.candidate, policy.pins)) && Object.keys(policy.pins).length) return reason("pinned-route-unresolved");
	const blocks = entries.map((entry) => entry.block).filter((block) => block !== null && block.code !== "pin-mismatch");
	const first = blocks[0];
	if (first !== void 0 && blocks.every((block) => block.code === first.code)) return first;
	return reason("no-eligible-route");
}
function reconsideration(optimization, entries, winner, task, strategy, now) {
	if (optimization?.enabled !== true || task.active || strategy === "manual" || !winner) return null;
	const target = entries.find((entry) => entry.candidate.routeId === optimization.routeId);
	const at = target?.assessment?.resetAt;
	if (target === void 0 || at == null || !Number.isFinite(at) || at <= now || !Number.isFinite(optimization.latestAt) || at > optimization.latestAt) return null;
	const advantage = difference(target, winner);
	if (advantage === null || advantage.order >= 0 || advantage.code === "stable-route-order") return null;
	const scheduler = optimization.scheduler;
	const canSchedule = scheduler?.supported === true && scheduler.authorized === true && at <= scheduler.through;
	return {
		routeId: target.candidate.routeId,
		at,
		mode: canSchedule ? "scheduler" : "live-session"
	};
}
function selectAssignment({ task, candidates, capacity, preferences = {}, limits = {}, optimization, learningHome }) {
	if (!Number.isFinite(capacity.now)) throw new RangeError("Selection requires a clock");
	const policy = routingPolicy(preferences, capacity.now);
	if (limits.maxCost != null && (!nonnegative(limits.maxCost.amount) || !limits.maxCost.currency)) throw new TypeError("Expected a nonnegative cost limit with a currency");
	if (task.creditApproval != null && !approvalSchema.safeParse(task.creditApproval).success) throw new TypeError("Expected a credit approval for one route");
	const entries = candidates.map((candidate) => ({
		candidate,
		block: null,
		assessment: null
	}));
	const ids = candidates.map((candidate) => candidate.routeId);
	if (ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) throw new TypeError("Expected distinct nonempty route IDs");
	let history = null;
	let eligibleRouteIds = [];
	function result(status, decisive, selection = null, resume = null) {
		return {
			status,
			strategy: policy.strategy,
			decisive,
			routeId: selection?.candidate.routeId ?? null,
			childHandle: status === "continued" ? task.active?.childHandle : null,
			history,
			resume,
			eligibleRouteIds,
			alternatives: entries.map((entry) => {
				const comparison = selection && entry.rank && entry !== selection ? difference(selection, entry) : null;
				return {
					routeId: entry.candidate.routeId,
					modelRevision: entry.candidate.modelRevision ?? null,
					decision: entry.block ?? (comparison ? reason(comparison.code) : null),
					capacity: entry.assessment?.capacity ?? null,
					demand: entry.assessment?.windows ?? null
				};
			})
		};
	}
	if (task.authorized !== true || task.foreground === true || policy.conflicts.length) {
		const block = task.authorized !== true ? reason("assignment-not-authorized") : task.foreground === true ? reason("foreground-model-unchanged") : reason("conflicting-pins", { fields: policy.conflicts });
		for (const entry of entries) entry.block = block;
		return result("held", block);
	}
	for (const route of entries) {
		route.block = routeBlock(route.candidate, task, policy, limits);
		if (route.block?.code === "credits-need-approval") {
			route.assessment = capacityAssessment(route.candidate, capacity, limits);
			const resets = route.assessment.capacity.limits.filter((limit) => limit.remaining === 0).map((limit) => limit.resetAt);
			const resetAt = resets.length > 0 && resets.every((reset) => reset !== null) ? Math.max(...resets) : null;
			route.block = reason("credits-need-approval", { resetAt });
			continue;
		}
		if (route.block) continue;
		route.assessment = capacityAssessment(route.candidate, capacity, limits, creditApproved(route.candidate, task));
		route.block = route.assessment.block;
	}
	const eligible = entries.filter((entry) => !entry.block);
	const first = eligible[0];
	if (first === void 0) return result("held", unavailableReason(entries, policy, task));
	eligibleRouteIds = eligible.map((entry) => entry.candidate.routeId);
	if (task.active) return result("continued", reason("cycle-owner"), first);
	if (policy.strategy === "manual" && (eligible.length !== 1 || !Object.keys(policy.pins).length)) return result("held", reason("manual-selection-required"));
	const modelRevisions = [...new Set(eligible.map((entry) => entry.candidate.modelRevision).filter((revision) => revision != null))];
	if (modelRevisions.length > 1 && eligible.every((entry) => entry.candidate.modelRevision != null)) history = openLearningStore(learningHome).compare({
		...task,
		modelRevisions
	});
	for (const route of entries) if (route.assessment !== null) route.rank = ranking(route.candidate, route.assessment, policy, history);
	eligible.sort((left, right) => difference(left, right)?.order ?? 0);
	eligibleRouteIds = eligible.map((entry) => entry.candidate.routeId);
	const [winner = first, runnerUp] = eligible;
	const resume = reconsideration(optimization, entries, winner, task, policy.strategy, capacity.now);
	if (resume) return result("deferred", reason("opt-in-reset-recheck"), null, resume);
	return result("assigned", runnerUp ? reason(difference(winner, runnerUp)?.code ?? "stable-route-order") : reason(policy.strategy === "manual" ? "manual-pin" : "only-eligible-route"), winner);
}

// server/routing/assignments.ts
const terminal = /* @__PURE__ */ new Set([
	"completed",
	"cancelled",
	"failed"
]);
const starts = /* @__PURE__ */ new Set([
	"reserved",
	"pending",
	"started"
]);
const replacementFailures = /* @__PURE__ */ new Set(["model-availability", "model-quota"]);
const named$1 = (value) => typeof value === "string" && value.trim().length > 0;
function hasReviewScope(review) {
	return named$1(review.scopeId) && Array.isArray(review.independentOf) && review.independentOf.length > 0 && review.independentOf.every(named$1);
}
function permitsReplacement(request, latest, review) {
	const { replacement } = request;
	if (latest === void 0 || latest.attemptId !== replacement?.previous?.attemptId) return false;
	return latest.kind === "review" && latest.state === "failed" && latest.scopeId === review.scopeId && !latest.replacesAttemptId && latest.failure != null && replacementFailures.has(latest.failure) && latest.substantiveOutput === false && isDeepStrictEqual(latest.independentOf, [...new Set(review.independentOf)].sort()) && isDeepStrictEqual(latest.preferences, request.preferences ?? {}) && isDeepStrictEqual(latest.limits, request.limits ?? {}) && replacement.allowedRouteIds?.some((routeId) => routeId !== latest.routeId) === true;
}
function heldReason(request, latest, active, { mode, maxConcurrent, now }) {
	const { task, review, replacement } = request;
	if (latest && starts.has(latest.state)) return "assignment-exists";
	if (task.active) return "cycle-owner-requires-continuation";
	if (mode === "reserve" && task.authorized !== true) return "assignment-not-authorized";
	if (review && (mode === "reserve" || replacement) && review.approved !== true) return "review-not-approved";
	if (review && !hasReviewScope(review)) return "review-scope-unverified";
	if (replacement && (!review || !permitsReplacement(request, latest, review))) return "review-replacement-not-authorized";
	if (latest && !replacement) return review ? "review-attempt-settled" : "assignment-already-settled";
	if (active.length >= maxConcurrent) return "concurrency-limit";
	if (active.some((record) => record.expiresAt <= now)) return "reservation-needs-reconciliation";
	return null;
}
function reserve(request, route, capacity, expiresAt) {
	const { id, attemptId, review, replacement } = request;
	const poolIds = [...route.poolIds ?? []];
	const job = {
		poolIds,
		estimates: route.estimates
	};
	const windows = poolIds.length ? estimateBuild({
		...capacity,
		jobs: [job]
	}).limits : [];
	return {
		id,
		attemptId,
		kind: review ? "review" : "work",
		state: "reserved",
		routeId: route.routeId,
		modelProvider: route.modelProvider ?? null,
		modelId: route.modelId,
		childHandle: null,
		actualModelId: null,
		expiresAt,
		poolIds,
		reservations: windows.map(({ poolId, window, demand }) => ({
			id: JSON.stringify([
				attemptId,
				poolId,
				window
			]),
			poolId,
			window,
			amount: demand?.max ?? null,
			unit: demand?.unit ?? null,
			expiresAt
		})),
		...review && {
			scopeId: review.scopeId,
			independentOf: [...new Set(review.independentOf)].sort(),
			preferences: structuredClone(request.preferences ?? {}),
			limits: structuredClone(request.limits ?? {}),
			replacesAttemptId: replacement?.previous?.attemptId ?? null
		}
	};
}
function routeAssignments({ requests, candidates, capacity, assignments = [], maxConcurrent, expiresAt, mode = "reserve", learningHome }) {
	const { now } = capacity;
	if (!["preview", "reserve"].includes(mode) || !Number.isInteger(maxConcurrent) || maxConcurrent < 0 || !Number.isFinite(now) || !Number.isFinite(expiresAt) || expiresAt <= now) throw new RangeError("Expected a mode, slot count, clock and future reservation expiry");
	const attempts = new Map(assignments.map((record) => [record.attemptId, record.id]));
	const requestAttempts = new Set(requests.map((request) => request.attemptId));
	if (attempts.size !== assignments.length || requestAttempts.size !== requests.length || [...attempts.keys(), ...requestAttempts].some((id) => !named$1(id)) || requests.some(({ id, attemptId }) => attempts.has(attemptId) && attempts.get(attemptId) !== id) || requests.some((request) => !named$1(request.id)) || new Set(requests.map((request) => request.id)).size !== requests.length) throw new TypeError("Expected distinct attempt IDs and one request per task");
	const latestByTask = new Map(assignments.map((record) => [record.id, record]));
	const active = assignments.filter((record) => starts.has(record.state));
	if (active.some((record) => latestByTask.get(record.id) !== record)) throw new Error("Reconcile the active attempt before supplying a later one");
	const holdInputs = () => ({
		...capacity,
		reservations: [...capacity.reservations ?? [], ...active.flatMap((record) => record.reservations)]
	});
	const baseline = holdInputs();
	const decisions = [];
	const wave = [];
	const jobs = [];
	for (const request of requests) {
		const { id, task, review, replacement, preferences, limits } = request;
		const latest = latestByTask.get(id);
		if (attempts.has(request.attemptId) && latest?.attemptId !== request.attemptId) throw new Error("Cannot reuse an earlier assignment attempt ID");
		const block = heldReason(request, latest, active, {
			mode,
			maxConcurrent,
			now
		});
		if (block) {
			decisions.push({
				id,
				status: "held",
				routeId: null,
				reason: { code: block },
				decision: null
			});
			continue;
		}
		if (attempts.has(request.attemptId)) throw new Error("A replacement needs a fresh attempt ID");
		const routes = (request.candidates ?? candidates).filter((route) => !replacement || route.routeId !== latest?.routeId && replacement.allowedRouteIds?.includes(route.routeId));
		const decision = selectAssignment({
			candidates: routes,
			preferences,
			limits,
			learningHome,
			task: review ? {
				...task,
				authorized: true,
				independentOf: review.independentOf,
				requiredCapabilities: [.../* @__PURE__ */ new Set([...task.requiredCapabilities, "read-only"])]
			} : {
				...task,
				authorized: true
			},
			capacity: holdInputs()
		});
		const { routeId, decisive: reason } = decision;
		const status = decision.status === "assigned" ? mode === "preview" ? "proposed" : "reserved" : "held";
		decisions.push({
			id,
			status,
			routeId,
			reason,
			decision
		});
		if (decision.status !== "assigned") continue;
		const route = routes.find((candidate) => candidate.routeId === routeId);
		if (route === void 0) throw new Error("Missing route for the selected assignment");
		const record = reserve(request, route, baseline, expiresAt);
		active.push(record);
		wave.push(record);
		if (record.poolIds.length) jobs.push({
			poolIds: record.poolIds,
			estimates: route.estimates
		});
	}
	const impact = jobs.length ? estimateBuild({
		...baseline,
		jobs: [...capacity.concurrentJobs ?? [], ...jobs]
	}) : {
		status: "unknown",
		limits: []
	};
	return {
		mode,
		decisions,
		concurrency: active.length,
		impact,
		assignments: mode === "reserve" ? [...assignments, ...wave] : [...assignments]
	};
}
function reconcileAssignment(record, event) {
	const { attemptId, state, confirmed, failure, substantiveOutput, actualModelId } = event;
	const childHandle = event.childHandle ?? record.childHandle;
	if (!(attemptId === record.attemptId && starts.has(record.state) && (terminal.has(state) ? confirmed === true : state === "started" || state === "pending" && record.state !== "started") && (state !== "started" || named$1(childHandle)) && (!record.childHandle || childHandle === record.childHandle))) throw new Error("Expected an observed transition for the active assignment attempt");
	return {
		...record,
		state,
		childHandle,
		actualModelId: actualModelId ?? record.actualModelId,
		reservations: terminal.has(state) ? [] : record.reservations,
		failure: state === "failed" ? failure ?? null : null,
		substantiveOutput: record.substantiveOutput === true || substantiveOutput === true ? true : substantiveOutput ?? record.substantiveOutput ?? null
	};
}

// server/routing/codex-capacity.ts
const token$1 = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const isToken$1 = (value) => typeof value === "string" && token$1.test(value);
const capacityAge = 36e5;
const subscriptionName = "Codex ChatGPT";
const recordSchema$2 = custom((value) => value !== null && typeof value === "object");
function bucketId(bucket) {
	const id = bucket?.["limitId"];
	return isToken$1(id) ? id : void 0;
}
function minutes(window) {
	const duration = recordSchema$2.safeParse(window).data?.["windowDurationMins"];
	return typeof duration === "number" && Number.isSafeInteger(duration) && duration > 0 ? duration : void 0;
}
function quotaWindows(bucket) {
	const primary = minutes(bucket["primary"]);
	const secondary = minutes(bucket["secondary"]);
	return ["primary", "secondary"].flatMap((slot) => {
		const reading = recordSchema$2.safeParse(bucket[slot]).data;
		if (!reading) return [];
		const duration = minutes(reading);
		const name = slot === "primary" ? "Primary" : "Secondary";
		return [{
			window: duration === void 0 ? name : primary === secondary ? `${name} · ${String(duration)} min` : `${String(duration)} min`,
			reading
		}];
	});
}
function codexBuckets(result) {
	const buckets = /* @__PURE__ */ new Map();
	const { rateLimits, rateLimitsByLimitId } = recordSchema$2.safeParse(result).data ?? {};
	const legacy = recordSchema$2.safeParse(rateLimits).data;
	const legacyId = bucketId(legacy);
	if (legacyId && legacy) buckets.set(legacyId, legacy);
	for (const [id, value] of Object.entries(recordSchema$2.safeParse(rateLimitsByLimitId).data ?? {})) {
		const bucket = recordSchema$2.safeParse(value).data;
		if (bucket && id === bucketId(bucket)) buckets.set(id, bucket);
	}
	if (!buckets.size) buckets.set("codex", {});
	return buckets;
}
function codexCapacity(input, now) {
	const { version, subscription, observedAt, result } = recordSchema$2.safeParse(input).data ?? {};
	if (version !== 1 || !isToken$1(subscription) || typeof observedAt !== "number" || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Codex capacity evidence.");
	const buckets = codexBuckets(result);
	const pools = [];
	const observations = [];
	for (const [id, bucket] of buckets) {
		const poolId = `codex-chatgpt:${subscription}:${id}`;
		const windows = quotaWindows(bucket);
		pools.push({
			id: poolId,
			name: id === "codex" ? subscriptionName : `${subscriptionName} · ${id}`,
			subscription: subscriptionName,
			windows: windows.map((entry) => entry.window)
		});
		for (const { window, reading } of windows) {
			const { usedPercent, resetsAt } = reading;
			const resetAt = typeof resetsAt === "number" ? resetsAt * 1e3 : void 0;
			if (typeof usedPercent !== "number" || !Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 || resetsAt != null && (resetAt === void 0 || !Number.isSafeInteger(resetsAt) || !Number.isSafeInteger(resetAt) || resetAt <= observedAt || resetAt > 864e13)) continue;
			observations.push({
				poolId,
				window,
				source: "telemetry",
				observedAt,
				resetAt,
				remaining: 100 - usedPercent,
				unit: "%"
			});
		}
	}
	return {
		pools,
		observations,
		maxAgeMs: capacityAge
	};
}

// server/routing/evidence.ts
const claudeWindows = ["five_hour", "seven_day"];
function resetTime(resets, observedAt) {
	if (typeof resets !== "number" || !Number.isSafeInteger(resets)) return void 0;
	const milliseconds = resets * 1e3;
	return Number.isSafeInteger(milliseconds) && milliseconds > observedAt && milliseconds <= 864e13 ? milliseconds : void 0;
}
const token = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const maxAgeMs = 36e5;
const windowNames = ["five_hour", "weekly"];
const geminiModel = /^gemini(?:$|[-_.])/;
const claudeGptModel = /^(?:claude|gpt)(?:$|[-_.])/;
const antigravityHarness = /^antigravity(?:$|[-_])/;
const questionReasons = /* @__PURE__ */ new Set(["capacity-unverified", "cost-unverified"]);
const isToken = (value) => typeof value === "string" && token.test(value);
const recordSchema$1 = custom((value) => value !== null && typeof value === "object");
const ANTIGRAVITY_GROUPS = Object.freeze(["gemini", "claude_gpt"]);
function antigravityGroupFor(modelId) {
	if (typeof modelId !== "string") return null;
	const id = modelId.toLowerCase();
	if (geminiModel.test(id)) return "gemini";
	if (claudeGptModel.test(id)) return "claude_gpt";
	return null;
}
function isAntigravityRoute(candidate) {
	if (candidate === void 0) return false;
	const { host, harness } = candidate;
	if (host != null) return host === "antigravity";
	if (harness != null) return typeof harness === "string" && antigravityHarness.test(harness.toLowerCase());
	return true;
}
function antigravityQuestionGroups(selection, candidates) {
	const chosen = recordSchema$1.safeParse(selection).data;
	if (chosen?.["status"] !== "held" || !Array.isArray(chosen["alternatives"]) || !Array.isArray(candidates)) return [];
	const byRoute = /* @__PURE__ */ new Map();
	const candidateList = candidates;
	for (const input of candidateList) {
		const candidate = recordSchema$1.safeParse(input).data;
		if (candidate !== void 0) byRoute.set(candidate["routeId"], candidate);
	}
	const needed = /* @__PURE__ */ new Set();
	const alternatives = chosen["alternatives"];
	for (const input of alternatives) {
		const entry = recordSchema$1.safeParse(input).data;
		if (entry === void 0) continue;
		const code = recordSchema$1.safeParse(entry["decision"]).data?.["code"];
		if (typeof code !== "string" || !questionReasons.has(code)) continue;
		const candidate = byRoute.get(entry["routeId"]);
		if (!isAntigravityRoute(candidate)) continue;
		const group = antigravityGroupFor(candidate["modelId"]);
		if (group) needed.add(group);
	}
	return ANTIGRAVITY_GROUPS.filter((group) => needed.has(group));
}
function antigravityRoutingEvidence(input, now) {
	const { version, account, observedAt, groups, creditOveragesOff } = recordSchema$1.safeParse(input).data ?? {};
	if (version !== 1 || !isToken(account) || typeof observedAt !== "number" || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Antigravity capacity evidence.");
	const pools = [];
	const observations = [];
	for (const [group, input] of Object.entries(recordSchema$1.safeParse(groups).data ?? {})) {
		const report = recordSchema$1.safeParse(input).data;
		if (!isToken(group) || report === void 0) continue;
		const poolId = `antigravity:${account}:${group}`;
		const present = windowNames.filter((window) => recordSchema$1.safeParse(report[window]).success);
		pools.push({
			id: poolId,
			name: `Antigravity · ${group}`,
			subscription: "Antigravity",
			windows: present
		});
		for (const window of present) {
			const { remainingPercent: remaining, resetsAt: resets } = recordSchema$1.parse(report[window]);
			const resetAt = resetTime(resets, observedAt);
			if (typeof remaining !== "number" || !Number.isFinite(remaining) || remaining < 0 || remaining > 100 || resets != null && resetAt === void 0) continue;
			observations.push({
				poolId,
				window,
				source: "user",
				observedAt,
				resetAt,
				remaining,
				unit: "%"
			});
		}
	}
	return {
		pools,
		observations,
		maxAgeMs,
		cost: creditOveragesOff === true ? { kind: "included" } : null
	};
}
function claudeRoutingEvidence(input, now) {
	const { version, subscription, source, observedAt, rateLimits, usageCreditsSpendable } = recordSchema$1.safeParse(input).data ?? {};
	if (version !== 1 || typeof subscription !== "string" || !token.test(subscription) || source !== "telemetry" && source !== "user" || typeof observedAt !== "number" || !Number.isSafeInteger(observedAt) || observedAt < 0 || observedAt > now) throw new Error("Invalid Claude capacity evidence.");
	const poolId = `claude-subscription:${subscription}`;
	const pool = {
		id: poolId,
		name: "Claude subscription",
		subscription: "Claude",
		windows: [...claudeWindows]
	};
	const observations = [];
	const rates = recordSchema$1.safeParse(rateLimits).data;
	for (const window of claudeWindows) {
		const reading = recordSchema$1.safeParse(rates?.[window]).data;
		if (reading === void 0) continue;
		const { used_percentage: used, resets_at: resets } = reading;
		const resetAt = resetTime(resets, observedAt);
		if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100 || resets != null && resetAt === void 0) continue;
		observations.push({
			poolId,
			window,
			source,
			observedAt,
			resetAt,
			remaining: 100 - used,
			unit: "%"
		});
	}
	const spendable = typeof usageCreditsSpendable === "boolean" ? usageCreditsSpendable : void 0;
	return {
		pools: [pool],
		observations,
		maxAgeMs,
		costs: { [poolId]: allowanceCost({
			pool,
			observations,
			spendable,
			now,
			maxAgeMs
		}) }
	};
}
function allowanceCost({ pool, observations, spendable, now, maxAgeMs: maximumAge }) {
	const usable = pool.windows.map((window) => observations.find((entry) => entry.poolId === pool.id && entry.window === window && now - entry.observedAt < maximumAge && (entry.resetAt === void 0 || (entry.resetAt ?? 0) > now)));
	if (usable.some((entry) => entry?.remaining !== void 0 && entry.remaining <= 0)) {
		if (spendable === true) return {
			kind: "metered",
			includedExhausted: true
		};
		return spendable === false ? { kind: "included" } : null;
	}
	return usable.length > 0 && usable.every((entry) => entry?.remaining !== void 0 && entry.remaining > 0) ? { kind: "included" } : null;
}
const codexCapacitySchema = object({
	pools: array(object({
		id: string(),
		name: string(),
		subscription: string(),
		windows: array(string())
	})),
	observations: array(object({
		poolId: string(),
		window: string(),
		source: string(),
		observedAt: number(),
		resetAt: number().optional(),
		remaining: number(),
		unit: string()
	})),
	maxAgeMs: number()
});
const codexBucketsSchema = map(string(), object({ creditsSpendable: unknown().optional() }));
function codexRoutingEvidence(input, now) {
	const rawCapacity = codexCapacity(input, now);
	const { pools, observations, maxAgeMs: maximumAge } = codexCapacitySchema.parse(rawCapacity);
	const { result, subscription } = recordSchema$1.parse(input);
	const rawBuckets = codexBuckets(result);
	const buckets = codexBucketsSchema.parse(rawBuckets);
	const costs = {};
	for (const pool of pools) {
		const limitId = pool.id.slice(`codex-chatgpt:${String(subscription)}:`.length);
		const spendable = buckets.get(limitId)?.creditsSpendable;
		costs[pool.id] = allowanceCost({
			pool,
			observations,
			spendable,
			now,
			maxAgeMs: maximumAge
		});
	}
	return {
		pools,
		observations,
		maxAgeMs: maximumAge,
		costs
	};
}

// server/routing/learning-cli.ts
const USAGE$1 = "Usage: upshot learning on | off | inspect | reset | forget <project-id>";
const outcomes = (n) => `${String(n)} saved outcome${n === 1 ? "" : "s"}`;
function runLearning(args, home = homedir()) {
	const [command, ...rest] = args;
	const arity = /* @__PURE__ */ new Map([
		["on", 0],
		["off", 0],
		["inspect", 0],
		["reset", 0],
		["forget", 1]
	]);
	if (command === void 0 || rest.length !== arity.get(command)) return {
		code: 2,
		stdout: "",
		stderr: `${command === void 0 ? "Expected a learning command." : arity.has(command) ? `Wrong arguments for learning ${command}.` : `Unknown learning command: ${command}`}\n${USAGE$1}`
	};
	try {
		const store = openLearningStore(home);
		let stdout;
		if (command === "on") {
			store.setEnabled(true);
			stdout = "Local routing learning is on.";
		} else if (command === "off") {
			store.setEnabled(false);
			stdout = "Local routing learning is off. Saved outcomes are kept until you run: learning reset";
		} else if (command === "inspect") {
			const state = store.inspect();
			const setting = !state.chosen ? "not-chosen" : state.enabled ? "on" : "off";
			stdout = JSON.stringify({
				setting,
				outcomes: state.outcomes
			}, null, 2);
		} else if (command === "reset") stdout = `Deleted ${outcomes(store.reset())}.`;
		else stdout = `Deleted ${outcomes(store.forgetProject(rest[0]))} for that project.`;
		return {
			code: 0,
			stdout,
			stderr: ""
		};
	} catch (error) {
		return {
			code: 1,
			stdout: "",
			stderr: error instanceof Error ? error.message : String(error)
		};
	}
}

// server/routing/preferences.ts
const objectSchema = custom((value) => value !== null && typeof value === "object" && !Array.isArray(value));
const filterSchema$1 = record(string(), string());
const strategySchema = _enum([
	"balanced",
	"quality",
	"conserve",
	"utilize",
	"manual"
]);
const PROJECT_PREFERENCES_FILE = ".upshot-routing.json";
const SHARED_FIELDS = [
	"modelProvider",
	"modelId",
	"modelRevision",
	"host",
	"harness"
];
const FILTER_FIELDS = {
	personal: [
		...SHARED_FIELDS,
		"providerInstance",
		"subscriptionId"
	],
	project: SHARED_FIELDS
};
const SESSION_KEYS = [
	"pin",
	"allow",
	"prefer",
	"strategy",
	"limits",
	"loosenLimits"
];
const TOP_KEYS = [
	"version",
	"pin",
	"allow",
	"prefer",
	"strategy",
	"limits",
	"override"
];
const OVERRIDE_KEYS = [
	"pin",
	"allow",
	"prefer",
	"strategy",
	"expiresAt"
];
const EXPIRY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const CURRENCY = /^[A-Z]{3}$/;
const defined = (value) => value !== void 0;
function absolute(path, name) {
	if (typeof path !== "string" || !isAbsolute(path)) throw new TypeError(`Expected an absolute ${name}`);
	return path;
}
function personalPreferencesPath(home = homedir()) {
	return join(absolute(home, "home folder"), ".upshot-routing", "preferences.json");
}
function projectPreferencesPath(projectRoot) {
	return join(absolute(projectRoot, "project root"), PROJECT_PREFERENCES_FILE);
}
function checker(scope) {
	const fail = (message) => {
		throw new TypeError(`${scope} routing preferences: ${message}`);
	};
	const object = (value, name) => {
		const result = objectSchema.safeParse(value);
		if (!result.success) return fail(`${name} must be an object`);
		return result.data;
	};
	const only = (value, keys, prefix) => {
		for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`unknown field "${prefix}${key}"`);
	};
	const filter = (raw, name) => {
		const value = object(raw, name);
		if (!Object.keys(value).length) fail(`${name} must name at least one route field`);
		for (const [key, field] of Object.entries(value)) {
			if (!FILTER_FIELDS[scope].includes(key)) fail(`unknown field "${name}.${key}"`);
			if (typeof field !== "string" || !field) fail(`${name}.${key} must be a nonempty string`);
		}
		return filterSchema$1.parse(value);
	};
	const list = (value, name, empty) => {
		if (!Array.isArray(value) || !empty && !value.length) return fail(`${name} must be ${empty ? "an array" : "a nonempty array"} of filters`);
		return value.map((entry, index) => filter(entry, `${name}[${String(index)}]`));
	};
	const strategy = (value, name) => {
		const result = strategySchema.safeParse(value);
		if (!result.success) return fail(`${name} must be one of ${strategySchema.options.join(", ")}`);
		return result.data;
	};
	return {
		fail,
		object,
		only,
		filter,
		list,
		strategy
	};
}
function parseLimits(raw, check) {
	const value = check.object(raw, "limits");
	check.only(value, ["allowMetered", "maxCost"], "limits.");
	const limits = {};
	if (defined(value["allowMetered"])) {
		if (typeof value["allowMetered"] !== "boolean") return check.fail("limits.allowMetered must be a boolean");
		limits.allowMetered = value["allowMetered"];
	}
	if (defined(value["maxCost"])) {
		const maxCost = check.object(value["maxCost"], "limits.maxCost");
		check.only(maxCost, ["amount", "currency"], "limits.maxCost.");
		if (typeof maxCost["amount"] !== "number" || !Number.isFinite(maxCost["amount"]) || maxCost["amount"] < 0) return check.fail("limits.maxCost.amount must be a nonnegative number");
		if (typeof maxCost["currency"] !== "string" || !CURRENCY.test(maxCost["currency"])) return check.fail("limits.maxCost.currency must be a three-letter uppercase code");
		limits.maxCost = {
			amount: maxCost["amount"],
			currency: maxCost["currency"]
		};
	}
	return limits;
}
function parseShared(value, check, out) {
	if (defined(value["pin"])) out.pin = check.filter(value["pin"], "pin");
	if (defined(value["allow"])) out.allow = check.list(value["allow"], "allow", false);
	if (defined(value["prefer"])) out.prefer = check.list(value["prefer"], "prefer", true);
	if (defined(value["strategy"])) out.strategy = check.strategy(value["strategy"], "strategy");
}
function parseOverride(raw, check) {
	const value = check.object(raw, "override");
	check.only(value, OVERRIDE_KEYS, "override.");
	const expiresAt = typeof value["expiresAt"] === "string" && EXPIRY.test(value["expiresAt"]) ? Date.parse(value["expiresAt"]) : NaN;
	if (!Number.isFinite(expiresAt)) check.fail("override.expiresAt must be an ISO 8601 date-time with a zone");
	if (![
		"pin",
		"allow",
		"prefer",
		"strategy"
	].some((key) => defined(value[key]))) check.fail("override must set a pin, allow, prefer or strategy");
	const override = {};
	parseShared(value, {
		...check,
		filter: (entry, name) => check.filter(entry, `override.${name}`),
		list: (entry, name, empty) => check.list(entry, `override.${name}`, empty),
		strategy: (entry, name) => check.strategy(entry, `override.${name}`)
	}, override);
	return {
		...override,
		expiresAt
	};
}
function parseRoutingPreferences(raw, scope) {
	if (scope !== "personal" && scope !== "project") throw new TypeError("Expected a personal or project scope");
	const check = checker(scope);
	const value = check.object(raw, "file");
	check.only(value, TOP_KEYS, "");
	if (value["version"] !== 1) check.fail("version must be 1");
	const out = {};
	parseShared(value, check, out);
	if (defined(value["limits"])) out.limits = parseLimits(value["limits"], check);
	if (defined(value["override"])) out.override = parseOverride(value["override"], check);
	return out;
}
function readScope(path, scope) {
	let text;
	try {
		text = readFileSync(path, "utf8");
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
		throw error;
	}
	let value;
	try {
		value = JSON.parse(text.replace(/^\uFEFF/, ""));
	} catch (error) {
		throw new TypeError(`${scope} routing preferences: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
	}
	return parseRoutingPreferences(value, scope);
}
function readRoutingPreferences({ home = homedir(), projectRoot } = {}) {
	return {
		personal: readScope(personalPreferencesPath(home), "personal"),
		project: projectRoot === void 0 ? null : readScope(projectPreferencesPath(projectRoot), "project")
	};
}
function checkSession(raw) {
	const fail = (message) => {
		throw new TypeError(`session routing preferences: ${message}`);
	};
	const checked = objectSchema.safeParse(raw);
	if (!checked.success) return fail("session must be an object");
	const session = checked.data;
	for (const key of Object.keys(session)) if (!SESSION_KEYS.includes(key)) fail(`unknown field "${key}"`);
	if (defined(session["loosenLimits"]) && typeof session["loosenLimits"] !== "boolean") fail("loosenLimits must be a boolean");
	const rawLimits = session["limits"];
	if (rawLimits == null) return;
	const checkedLimits = objectSchema.safeParse(rawLimits);
	if (!checkedLimits.success) return fail("limits must be an object");
	const limits = checkedLimits.data;
	for (const key of Object.keys(limits)) if (![
		"allowMetered",
		"maxCost",
		"requireCapacity"
	].includes(key)) fail(`unknown field "limits.${key}"`);
	for (const key of ["allowMetered", "requireCapacity"]) if (defined(limits[key]) && typeof limits[key] !== "boolean") fail(`limits.${key} must be a boolean`);
	if (limits["maxCost"] !== void 0) {
		const cost = objectSchema.safeParse(limits["maxCost"]);
		if (!cost.success) return fail("limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency");
		const { amount, currency } = cost.data;
		if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || typeof currency !== "string" || !CURRENCY.test(currency)) fail("limits.maxCost must hold a nonnegative amount and a three-letter uppercase currency");
	}
}
function scopeRecord(source) {
	const record = {
		...source?.pin == null ? {} : { pin: source.pin },
		...source?.allow == null ? {} : { allow: source.allow },
		...source?.prefer == null ? {} : { prefer: source.prefer },
		...source?.strategy == null ? {} : { strategy: source.strategy },
		...source?.override == null ? {} : { override: source.override }
	};
	return Object.keys(record).length ? record : void 0;
}
function mergeMetered(stored, session, loosen, notes) {
	const wanted = session.limits?.allowMetered;
	if (loosen && typeof wanted === "boolean") {
		if (wanted) {
			for (const [scope, entry] of stored) if (entry?.limits?.allowMetered === false) notes.push({
				code: "loosened-by-member",
				scope,
				field: "allowMetered"
			});
		}
		return wanted;
	}
	const values = [...stored.map(([, entry]) => entry?.limits?.allowMetered), wanted].filter(defined);
	if (values.includes(false)) return false;
	return values.includes(true) ? true : void 0;
}
function mergeMaxCost(stored, session, loosen, notes) {
	const wanted = session.limits?.maxCost;
	if (loosen && wanted != null) {
		for (const [scope, entry] of stored) {
			const own = entry?.limits?.maxCost;
			if (own && (own.currency !== wanted.currency || wanted.amount > own.amount)) notes.push({
				code: "loosened-by-member",
				scope,
				field: "maxCost"
			});
		}
		return { maxCost: {
			amount: wanted.amount,
			currency: wanted.currency
		} };
	}
	const costs = [...stored.map(([, entry]) => entry?.limits?.maxCost), wanted].filter((cost) => cost != null);
	if (!costs.length) return {};
	if (new Set(costs.map((cost) => cost.currency)).size > 1) {
		notes.push({ code: "max-cost-currency-mismatch" });
		return { mismatch: true };
	}
	const lowest = costs.reduce((best, cost) => cost.amount < best.amount ? cost : best);
	return { maxCost: {
		amount: lowest.amount,
		currency: lowest.currency
	} };
}
function mergeRoutingPreferences({ personal = null, project = null, session = {}, now }) {
	if (now === void 0 || !Number.isFinite(now)) throw new RangeError("Merging preferences requires a clock");
	checkSession(session);
	const notes = [];
	const stored = [["project", project ? structuredClone(project) : null], ["personal", personal ? structuredClone(personal) : null]];
	for (const [scope, entry] of stored) if (entry?.override && entry.override.expiresAt <= now) {
		delete entry.override;
		notes.push({
			code: "override-expired",
			scope
		});
	}
	for (const field of ["pin", "allow"]) for (const [scope, entry] of stored) {
		const replaced = session[field] != null || field === "allow" && scope === "personal" && session.pin != null;
		if (!entry || !replaced) continue;
		if (entry[field] != null) {
			if (field === "pin") delete entry.pin;
			else delete entry.allow;
			notes.push({
				code: "replaced-by-session",
				scope,
				field
			});
		}
		if (entry.override?.[field] != null) {
			if (field === "pin") delete entry.override.pin;
			else delete entry.override.allow;
			notes.push({
				code: "replaced-by-session",
				scope,
				field: `override.${field}`
			});
			if (Object.keys(entry.override).length === 1) delete entry.override;
		}
	}
	const preferences = {};
	const task = scopeRecord(session);
	if (task) preferences.task = task;
	for (const [scope, entry] of stored) {
		const record = scopeRecord(entry);
		if (record) preferences[scope] = record;
	}
	const loosen = session.loosenLimits === true;
	const metered = mergeMetered(stored, session, loosen, notes);
	const cost = mergeMaxCost(stored, session, loosen, notes);
	const limits = {};
	const allowMetered = cost.mismatch ? false : metered;
	if (allowMetered !== void 0) limits.allowMetered = allowMetered;
	if (cost.maxCost) limits.maxCost = cost.maxCost;
	if (typeof session.limits?.requireCapacity === "boolean") limits.requireCapacity = session.limits.requireCapacity;
	return {
		preferences,
		limits,
		notes
	};
}
function loadRoutingPreferences({ home, projectRoot, session, now } = {}) {
	return mergeRoutingPreferences({
		...readRoutingPreferences({
			...home === void 0 ? {} : { home },
			projectRoot
		}),
		session,
		now
	});
}

// server/routing/profiles.ts
const MODEL_PROVIDERS = Object.freeze({
	anthropic: Object.freeze({
		prefix: "claude",
		bareAlias: true
	}),
	openai: Object.freeze({ prefix: "gpt" }),
	google: Object.freeze({ prefix: "gemini" })
});
const PROFILE_KEYS = Object.freeze([
	"planner",
	"planner.deep",
	"worker.narrow",
	"worker.routine",
	"worker.difficult"
]);
const row = (host, modelProvider, family, key, quality, isDefault) => Object.freeze({
	host,
	modelProvider,
	family,
	key,
	quality,
	default: isDefault
});
const PROFILES = Object.freeze([
	row("claude-code", "anthropic", "opus", "planner", 2, true),
	row("claude-code", "anthropic", "fable", "planner.deep", 2, true),
	row("claude-code", "anthropic", "opus", "planner.deep", 1, false),
	row("claude-code", "anthropic", "haiku", "worker.narrow", 2, true),
	row("claude-code", "anthropic", "sonnet", "worker.routine", 2, true),
	row("claude-code", "anthropic", "opus", "worker.difficult", 2, true),
	row("codex", "openai", "astra", "planner", 2, true),
	row("codex", "openai", "astra", "planner.deep", 2, true),
	row("codex", "openai", "luna", "worker.narrow", 2, true),
	row("codex", "openai", "terra", "worker.routine", 2, true),
	row("codex", "openai", "sol", "worker.routine", 2, false),
	row("codex", "openai", "sol", "worker.difficult", 2, true),
	row("codex", "openai", "astra", "worker.difficult", 2, false),
	row("antigravity", "google", "neon", "planner", 2, true),
	row("antigravity", "google", "neon", "planner.deep", 2, true),
	row("antigravity", "google", "hydrogen", "worker.narrow", 2, true),
	row("antigravity", "google", "hydrogen", "worker.routine", 2, true),
	row("antigravity", "google", "neon", "worker.routine", 2, false),
	row("antigravity", "google", "neon", "worker.difficult", 2, true)
]);
function modelFamily(modelId) {
	if (typeof modelId !== "string") return null;
	const id = modelId.toLowerCase();
	const tokens = id.split("-");
	for (const [modelProvider, rule] of Object.entries(MODEL_PROVIDERS)) {
		const known = new Set(PROFILES.filter((entry) => entry.modelProvider === modelProvider).map((entry) => entry.family));
		if ("bareAlias" in rule && known.has(id)) return {
			modelProvider,
			family: id
		};
		if (tokens[0] !== rule.prefix) continue;
		const rest = tokens.slice(1).filter((token) => !/^\d+(\.\d+)*$/.test(token));
		const [family] = rest;
		if (rest.length === 1 && family !== void 0 && known.has(family)) return {
			modelProvider,
			family
		};
	}
	return null;
}
function profileFor(modelId, key, host) {
	if (typeof key !== "string" || !PROFILE_KEYS.includes(key)) throw new TypeError(`unknown profile key: ${String(key)}`);
	if (typeof host !== "string" || !host) return null;
	const found = modelFamily(modelId);
	const match = found && PROFILES.find((entry) => entry.host === host && entry.modelProvider === found.modelProvider && entry.family === found.family && entry.key === key);
	return match ? {
		quality: match.quality,
		default: match.default
	} : null;
}
function attachProfile(candidate, key) {
	if (candidate == null) throw new TypeError(`Cannot destructure property 'profile' of 'candidate' as it is ${String(candidate)}.`);
	const rest = { ...candidate };
	Reflect.deleteProperty(rest, "profile");
	const curated = profileFor(candidate.modelId, key, candidate.host);
	return curated ? {
		...rest,
		profile: curated
	} : rest;
}

// server/routing/recovery.ts
const partySchema = object({
	store: string(),
	owner: string()
});
const revisionSchema = object({
	commit: string(),
	branch: string(),
	dirty: string().nullable(),
	pr: object({
		id: string(),
		head: string()
	}).nullable(),
	design: object({
		id: string(),
		revision: number()
	}).nullable()
});
const grantSchema = object({
	source: string(),
	constraints: array(string())
});
const recordSchema = looseObject({
	version: literal(1),
	token: string(),
	generation: number(),
	store: string(),
	task: string(),
	owner: string(),
	attempt: string(),
	kind: _enum(["work", "review"]),
	scope: string().nullable(),
	state: _enum([
		"active",
		"paused",
		"released"
	]),
	revision: revisionSchema,
	grant: grantSchema,
	to: partySchema.optional()
});
const ownershipRecordSchema = custom((value) => recordSchema.safeParse(value).success);
const ownershipManifestSchema = looseObject({
	version: number(),
	taskOwnership: object({
		task: string(),
		owner: string()
	}).optional(),
	sourceCommit: string(),
	assets: array(object({
		path: string(),
		sha256: string(),
		size: number()
	})).optional(),
	constraints: array(string())
});
const named = (value) => typeof value === "string" && value.trim().length > 0 && value.length <= 2048;
const sha = (value) => typeof value === "string" && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(value);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const stopped = /* @__PURE__ */ new Set([
	"completed",
	"cancelled",
	"failed"
]);
const operations = /* @__PURE__ */ new Set([
	"begin",
	"checkpoint",
	"pause",
	"resume",
	"release",
	"accept"
]);
function requireEvidence(condition, message) {
	if (!condition) throw new Error(message);
}
function publish(path, contents) {
	const temporary = `${path}.${randomUUID()}.tmp`;
	writeFileSync(temporary, contents, {
		flag: "wx",
		mode: 384,
		flush: true
	});
	try {
		linkSync(temporary, path);
		return true;
	} catch (error) {
		if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
		return false;
	} finally {
		unlinkSync(temporary);
	}
}
function latest(directory) {
	const names = readdirSync(directory).filter((name) => /^\d{12}\.json$/.test(name)).sort();
	const filename = names.at(-1);
	if (!filename) return {
		record: null,
		index: 0
	};
	const index = Number(filename.slice(0, 12));
	const raw = JSON.parse(readFileSync(join(directory, filename), "utf8"));
	const { data: record } = ownershipRecordSchema.safeParse(raw);
	requireEvidence(record && index === names.length && named(record.token), "Incomplete or unsupported ownership history");
	return {
		record,
		index
	};
}
function verifiedRevision(value) {
	requireEvidence(value != null && sha(value.commit) && named(value.branch) && (value.dirty === null || typeof value.dirty === "string" && /^[0-9a-f]{64}$/.test(value.dirty)) && (value.pr === null || named(value.pr?.id) && sha(value.pr.head)) && (value.design === null || named(value.design?.id) && Number.isSafeInteger(value.design.revision) && value.design.revision > 0), "Git, dirty files, pull request or design revision unverified");
	return {
		commit: value.commit,
		branch: value.branch,
		dirty: value.dirty,
		pr: value.pr && {
			id: value.pr.id,
			head: value.pr.head
		},
		design: value.design && {
			id: value.design.id,
			revision: value.design.revision
		}
	};
}
function verifyAuthority(authority, { task, owner, kind, scope, operation, revision }) {
	requireEvidence(authority && named(authority.source) && authority.task === task && authority.owner === owner && authority.kind === kind && authority.scope === scope && authority.operation === operation && isDeepStrictEqual(authority.revision, revision) && Array.isArray(authority.constraints) && authority.constraints.length <= 32 && authority.constraints.every(named), "Expected verified original authority for this action");
	return {
		source: authority.source,
		constraints: [...authority.constraints]
	};
}
function verifyStopped(current, assignment, observation) {
	requireEvidence(observation?.state === "stopped" && observation.owner === current.owner && observation.attempt === current.attempt && named(observation.source) && stopped.has(assignment.state), "Confirm the outgoing owner and assigned child stopped");
}
function ownershipReleaseDigest(record) {
	return digest(JSON.stringify(record));
}
function verifyIncoming(current, command, live, assignment, store, revision) {
	const { released, manifest, owner } = command;
	const to = {
		store,
		owner
	};
	requireEvidence(released?.version === 1 && released.state === "released" && isDeepStrictEqual(released.to, to) && released.store !== store, "Expected a release addressed to this recipient");
	const releaseDigest = ownershipReleaseDigest(released);
	requireEvidence(named(live.release?.source) && live.release.digest === releaseDigest && live.release.token === released.token && isDeepStrictEqual(live.release.to, to), "Expected a verified release");
	requireEvidence(manifest?.version === 1 && manifest.taskOwnership?.task === released.task && manifest.taskOwnership.owner === released.owner && manifest.sourceCommit === revision.commit && manifest.assets?.some((asset) => asset.path === "ownership.json" && asset.sha256 === releaseDigest && asset.size === Buffer.byteLength(JSON.stringify(released))) && isDeepStrictEqual(manifest.constraints, released.grant.constraints), "Portable manifest disagrees with the release");
	requireEvidence(isDeepStrictEqual(released.revision, revision), "Portable handoff revision changed");
	requireEvidence(stopped.has(assignment.state), "Confirm the outgoing owner and assigned child stopped");
	requireEvidence(Number.isSafeInteger(released.generation) && released.generation > 0 && (!current || current.state === "released" && released.generation > current.generation), "Stale or already consumed release");
	return released;
}
function verifyAssignment(prior, assignment, operation, live) {
	const { id, kind, attemptId, scopeId = null, replacesAttemptId } = assignment;
	const previous = live.previousAssignment;
	const replacement = operation === "checkpoint" && prior.kind === "review" && replacesAttemptId === prior.attempt && previous?.attemptId === prior.attempt && previous.id === id && previous.scopeId === scopeId && previous.state === "failed";
	requireEvidence(prior.task === id && prior.kind === kind && prior.scope === scopeId && (prior.attempt === attemptId || replacement), "Reconcile the latest live assignment and scope first");
}
function nextRecord(current, command, store) {
	const { operation, owner, assignment, expected, live, authority, to } = command;
	requireEvidence(assignment, "Invalid ownership request");
	const { id: task, attemptId: attempt, kind, scopeId: scope = null } = assignment;
	requireEvidence(named(task) && named(attempt) && named(owner) && operations.has(operation) && (kind === "work" && scope === null || kind === "review" && named(scope)), "Invalid ownership request");
	requireEvidence(expected === (current?.token ?? null), "Ownership checkpoint is stale");
	requireEvidence(live?.processesReconciled === true, "Reconcile runtime and harness processes first");
	const revision = verifiedRevision(live.revision);
	const grant = verifyAuthority(authority, {
		task,
		owner,
		kind,
		scope,
		operation,
		revision
	});
	const prior = operation === "accept" ? verifyIncoming(current, command, live, assignment, store, revision) : current;
	if (operation === "begin") {
		const initial = live.initialOwner;
		requireEvidence(!prior && [
			"reserved",
			"pending",
			"started"
		].includes(assignment.state) && initial?.owner === owner && initial.attempt === attempt && named(initial.source), "Verify the original owner of the live assignment");
	} else {
		requireEvidence(prior, "No existing owner to reconcile");
		verifyAssignment(prior, assignment, operation, live);
		requireEvidence(isDeepStrictEqual(prior.grant, grant), "Original authority changed");
	}
	if (operation === "checkpoint" || operation === "pause") requireEvidence(prior?.state === "active" && prior.owner === owner, "Expected the active owner");
	if (operation === "resume" || operation === "release") {
		requireEvidence(prior !== null && prior.state !== "released", "Ownership has already been released");
		verifyStopped(prior, assignment, live.outgoing);
	}
	if (operation === "resume") requireEvidence(prior !== null && prior.owner !== owner, "Resume with a fresh owner identity");
	if (prior && !isDeepStrictEqual(prior.revision, revision)) requireEvidence(kind === "work" && (operation === "checkpoint" || operation === "pause" || operation === "resume" && live.reconciledFrom === prior.token), "Checkpoint revision changed");
	if (operation === "release") requireEvidence(prior?.owner === owner && named(to?.store) && named(to.owner) && to.store !== store && named(live.release?.source) && live.release.token === prior.token && isDeepStrictEqual(live.release.to, to), "Expected an explicit release to the new owner for this checkpoint");
	const state = operation === "pause" ? "paused" : operation === "release" ? "released" : "active";
	return {
		version: 1,
		token: randomUUID(),
		generation: (prior?.generation ?? 0) + 1,
		store,
		task,
		attempt,
		owner,
		kind,
		scope,
		state,
		revision,
		grant,
		...operation === "release" && to != null && { to: {
			store: to.store,
			owner: to.owner
		} }
	};
}
function openOwnershipLedger(gitCommonDir) {
	const root = join(realpathSync(gitCommonDir), "upshot", "ownership");
	mkdirSync(root, {
		recursive: true,
		mode: 448
	});
	const identity = join(root, "identity");
	const readIdentity = () => readFileSync(identity, "utf8");
	let id;
	try {
		id = readIdentity();
	} catch (error) {
		if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
		publish(identity, randomUUID());
		id = readIdentity();
	}
	requireEvidence(/^[0-9a-f-]{36}$/.test(id), "Invalid ownership ledger identity");
	const directoryFor = (task) => {
		requireEvidence(named(task), "Expected a task ID");
		return join(root, digest(task));
	};
	return {
		id,
		read(task) {
			try {
				return latest(directoryFor(task)).record;
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
				if ("syscall" in error && error.syscall === "scandir") return null;
				throw error;
			}
		},
		change(command) {
			const directory = directoryFor(command.assignment?.id);
			mkdirSync(directory, {
				recursive: true,
				mode: 448
			});
			const { record, index } = latest(directory);
			const next = nextRecord(record, command, id);
			const filename = `${String(index + 1).padStart(12, "0")}.json`;
			requireEvidence(publish(join(directory, filename), JSON.stringify(next)), "Ownership checkpoint is stale");
			return next;
		}
	};
}

// server/plan-tools/plan-status.ts
const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const PLAN_EXPECTED = "Expected a line **Status:** <proposed | active | complete | superseded>.";
const PLAN_STATUS = /^\*\*Status:\*\* (proposed|active|complete|superseded)$/;
const STATE = new RegExp(`^(?:proposed|authorized on (?:${MONTHS}) \\d{1,2}, \\d{4}|in progress|merged in #\\d+(?:(?:, and |, | and )#\\d+)*|not kept)$`);
const FIELD = /^- \*\*([^*:]+):\*\* ?(.*)$/;
const LIST_ITEM = /^(?:[-*+]|\d+\.)\s/;
const BASE_FIELDS = [
	"Merge",
	"Depends on",
	"Gates"
];
const LINK$1 = /\[[^\]]*\]\(([^)]*)\)/g;
const MASK = "";
const extraNames = (options) => Object.keys(options?.fields ?? {});
function joinNames(names) {
	if (names.length <= 2) return names.join(" and ");
	return `${names.slice(0, -1).join(", ")}, and ${String(names[names.length - 1])}`;
}
const allFieldNames = (options) => [
	"Status",
	...BASE_FIELDS,
	...extraNames(options)
];
function expectedFormat(options) {
	const optional = [
		`- **Merge:** <on green | after testing>`,
		"- **Depends on:** …",
		"- **Gates:** …",
		...extraNames(options).map((name) => `- **${name}:** …`)
	];
	return `Expected a field list directly under the heading: - **Status:** <proposed | authorized on Mon D, YYYY | in progress | merged in #N | not kept | superseded by …>, then optional ${`${optional.slice(0, -1).join(", ")}, and ${String(optional[optional.length - 1])}`} items, one per line.`;
}
function headingAnchor(heading) {
	return heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");
}
function namedSlice(item) {
	return /^Slice (\S+)$/.exec(item)?.[1]?.replace(/[:.,;—–-]+$/, "");
}
function withoutFences(lines) {
	let fence;
	return lines.map((line) => {
		if (fence === void 0) {
			fence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
			return fence === void 0 ? line : "";
		}
		const closing = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
		if (closing !== void 0 && closing.startsWith(fence.charAt(0)) && closing.length >= fence.length) fence = void 0;
		return "";
	});
}
function setKey(object, name, value) {
	Object.defineProperty(object, name, {
		value,
		enumerable: true,
		writable: true,
		configurable: true
	});
}
const SLICE_ID = /^(?:\d+[a-z]?|[A-Z][a-z]?)$/;
const BARE_REF = /^([a-z0-9][a-z0-9-]*)\/(\S+)$/;
function namedRef(item) {
	const match = BARE_REF.exec(item);
	return match === null ? void 0 : {
		plan: match[1] ?? "",
		id: match[2] ?? ""
	};
}
function sliceId(heading) {
	const token = /^Slice (\S+)/.exec(heading)?.[1];
	const id = token !== void 0 ? token.replace(/[:.,;—–-]+$/, "") : /^(\d+[a-z]?)\.\s/.exec(heading)?.[1];
	return id !== void 0 && SLICE_ID.test(id) ? id : void 0;
}
function splitList(value) {
	const links = [];
	return value.replace(LINK$1, (link) => {
		links.push(link);
		return `${MASK}${String(links.length - 1)}${MASK}`;
	}).split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((item) => item.replace(new RegExp(`${MASK}(\\d+)${MASK}`, "g"), (_, n) => links[Number(n)] ?? "").trim()).filter((item) => item !== "");
}
function stateOf(text) {
	if (text.startsWith("authorized on ")) return {
		state: "authorized",
		authorizedOn: text.slice(14),
		prs: []
	};
	if (text.startsWith("merged in ")) return {
		state: "merged",
		authorizedOn: null,
		prs: Array.from(text.matchAll(/#(\d+)/g), (match) => Number(match[1]))
	};
	if (text === "in progress" || text === "not kept") return {
		state: text,
		authorizedOn: null,
		prs: []
	};
	return {
		state: "proposed",
		authorizedOn: null,
		prs: []
	};
}
function parseSliceStatus(block, options) {
	const fieldNames = allFieldNames(options);
	const names = joinNames(fieldNames);
	const items = [];
	for (const line of block) {
		const field = FIELD.exec(line);
		if (field !== null) items.push({
			name: field[1] ?? "",
			value: (field[2] ?? "").trim()
		});
		else if (/^\s+\S/.test(line) && items.length > 0) {
			const last = items[items.length - 1];
			if (last !== void 0) last.value = `${last.value} ${line.trim()}`.trim();
		} else if (line.startsWith("- ")) return {
			ok: false,
			reason: `"${line.trim()}" is not a field; fields are ${names}, written as - **Name:** value`
		};
		else return {
			ok: false,
			reason: `"${line.trim()}" directly follows the field list; leave a blank line after the list`
		};
	}
	const status = items[0];
	if (status?.name !== "Status") return {
		ok: false,
		reason: "Status must be the first item"
	};
	let info;
	if (STATE.test(status.value)) info = stateOf(status.value);
	else if (status.value.startsWith("superseded by ")) {
		if (status.value.slice(14).trim() === "") return {
			ok: false,
			reason: "superseded by names nothing"
		};
		info = {
			state: "superseded",
			authorizedOn: null,
			prs: []
		};
	} else if (status.value.startsWith("merged")) return {
		ok: false,
		reason: "a merged slice must name its PR, as merged in #N, with no trailing period"
	};
	else return {
		ok: false,
		reason: "the state is not one of the allowed states, or has a trailing period"
	};
	const seen = /* @__PURE__ */ new Set();
	let dependsOn = [];
	let gates = null;
	let merge = null;
	const fields = {};
	for (const { name, value } of items.slice(1)) {
		if (!fieldNames.slice(1).includes(name)) return {
			ok: false,
			reason: `${name} is not a field; fields are ${names}`
		};
		if (seen.has(name)) return {
			ok: false,
			reason: `${name} is given more than once`
		};
		seen.add(name);
		if (value === "") return {
			ok: false,
			reason: `${name} is empty`
		};
		if (name === "Depends on") dependsOn = splitList(value);
		else if (name === "Gates") gates = value;
		else if (name === "Merge") {
			if (value !== "on green" && value !== "after testing") return {
				ok: false,
				reason: `Merge must be "on green" or "after testing", not "${value}"`
			};
			merge = value;
		} else {
			const items = splitList(value);
			const pattern = Object.hasOwn(options?.fields ?? {}, name) ? options?.fields?.[name]?.pattern : void 0;
			const bad = pattern === void 0 ? [] : items.filter((item) => !pattern.test(item));
			if (bad.length > 0) return {
				ok: false,
				reason: `${name} items must match ${String(pattern)}, not ${bad.join(", ")}`
			};
			setKey(fields, name, items);
		}
	}
	return {
		ok: true,
		...info,
		dependsOn,
		gates,
		fields,
		merge
	};
}
function dependencyProblems(path, slice, ids, planNames) {
	const found = [];
	const where = `${path}:${String(slice.line)}: Slice "${slice.id}"`;
	for (const item of slice.dependsOn) {
		const id = namedSlice(item);
		if (id !== void 0) {
			if (!ids.has(id)) found.push(`${where} depends on Slice ${id}, which is not a slice of this plan.`);
			continue;
		}
		for (const link of item.matchAll(LINK$1)) {
			const file = (link[1] ?? "").split("#")[0]?.replace(/^\.\//, "") ?? "";
			if (file === "" || file.includes("://")) continue;
			if (!planNames.has(file)) found.push(`${where} depends on ${file}, which is not a file in docs/plans/.`);
		}
	}
	return found;
}
function tableProblems(path, lines) {
	const found = [];
	lines.forEach((line, index) => {
		const next = lines[index + 1] ?? "";
		if (!line.trimStart().startsWith("|") || !/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(next)) return;
		if (line.split("|").map((cell) => cell.trim().toLowerCase()).includes("status")) found.push(`${path}:${String(index + 1)}: Plans no longer carry slice tables. Remove this Status table; status lives in each slice's Status item.`);
	});
	return found;
}
function inspectPlan(path, text, planNames, options) {
	const expected = expectedFormat(options);
	const lines = withoutFences(text.split(/\r?\n/));
	const problems = [];
	const h1 = lines.findIndex((line) => line.startsWith("# "));
	const header = lines.slice(h1 + 1, h1 + 11);
	const statusLine = h1 < 0 ? void 0 : header.find((line) => line.startsWith("**Status:**"));
	const planState = statusLine === void 0 ? void 0 : PLAN_STATUS.exec(statusLine.trimEnd())?.[1];
	if (statusLine === void 0 || planState === void 0) {
		const old = h1 < 0 ? void 0 : header.find((line) => line.startsWith("Status:"));
		const shown = statusLine ?? old;
		const at = shown === void 0 ? Math.max(h1, 0) : h1 + 1 + header.indexOf(shown);
		const lead = old !== void 0 && statusLine === void 0 ? "The plan uses the old Status line." : "The plan needs a status line within 10 lines of its heading.";
		problems.push(`${path}:${String(at + 1)}: ${lead} ${PLAN_EXPECTED} Put any explanation in its own paragraph after a blank line.`);
	}
	const slices = [];
	const model = [];
	const anchors = /* @__PURE__ */ new Map();
	const idLines = /* @__PURE__ */ new Map();
	const planName = path.replace(/^.*\//, "");
	lines.forEach((line, index) => {
		const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line)?.[1];
		if (heading === void 0) return;
		const start = lines.findIndex((candidate, at) => at > index && candidate.trim() !== "");
		const first = lines[start];
		const named = /^Slice \S+/.test(heading) || /^\d+[a-z]?\.\s/.test(heading);
		if (first?.startsWith("Status:") === true) {
			const oldId = sliceId(heading) ?? heading;
			slices.push({
				id: oldId,
				line: start + 1,
				dependsOn: []
			});
			problems.push(`${path}:${String(start + 1)}: Slice "${oldId}" uses the old Status line. ${expected}`);
			return;
		}
		if (first?.startsWith("- **Status:**") !== true) {
			if (named) problems.push(`${path}:${String(index + 1)}: Slice "${sliceId(heading) ?? heading}" has no field list with a Status item directly under its heading. ${expected}`);
			return;
		}
		const id = sliceId(heading);
		if (id === void 0) {
			problems.push(`${path}:${String(start + 1)}: Slice "${heading}" needs an id: start its heading with "Slice <n>" (or "<n>."), using the next unused number or a letter suffix such as 3a. Slices are never renumbered.`);
			return;
		}
		const earlier = idLines.get(id);
		if (earlier !== void 0) problems.push(`${path}:${String(start + 1)}: Slice id "${id}" is already used by the slice at line ${String(earlier)}. Slice ids must be unique within a plan; use the next unused number or a letter suffix such as 3a.`);
		else idLines.set(id, start + 1);
		let end = start;
		while (end < lines.length && (lines[end] ?? "").trim() !== "" && !/^#{1,6}\s/.test(lines[end] ?? "")) end += 1;
		const block = lines.slice(start, end).map((row) => row.trimEnd());
		const after = lines.slice(end).find((candidate) => candidate.trim() !== "");
		const parsed = after !== void 0 && LIST_ITEM.test(after) && (lines[end] ?? "").trim() === "" ? {
			ok: false,
			reason: "a list follows the field list, and Markdown would render them as one list; add a lead-in sentence or prose between them"
		} : parseSliceStatus(block, options);
		if (parsed.ok) {
			slices.push({
				id,
				line: start + 1,
				dependsOn: parsed.dependsOn
			});
			const base = headingAnchor(heading);
			const seen = anchors.get(base) ?? 0;
			anchors.set(base, seen + 1);
			model.push({
				id,
				ref: `${planName.replace(/\.md$/, "")}/${id}`,
				heading,
				anchor: seen === 0 ? base : `${base}-${String(seen)}`,
				line: start + 1,
				state: parsed.state,
				authorizedOn: parsed.authorizedOn,
				prs: parsed.prs,
				dependsOn: parsed.dependsOn,
				gates: parsed.gates,
				fields: parsed.fields,
				merge: parsed.merge
			});
		} else {
			slices.push({
				id,
				line: start + 1,
				dependsOn: []
			});
			problems.push(`${path}:${String(start + 1)}: Slice "${id}" has a malformed field list: ${parsed.reason}. ${expected}`);
		}
	});
	const ids = new Set(slices.map((slice) => slice.id));
	for (const slice of slices) problems.push(...dependencyProblems(path, slice, ids, planNames));
	problems.push(...tableProblems(path, lines));
	return {
		problems,
		slices: slices.length,
		info: {
			name: planName,
			state: planState ?? null,
			slices: model
		}
	};
}
function parsePlans(plans, options) {
	const names = new Set(plans.map((plan) => plan.name));
	return plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options).info);
}
const FIELDS_EXPECTED = "Expected a level-two heading ## Slice fields, then one list item per field: - **Name**, or - **Name:** `pattern` when every item of the field must match a regular expression.";
function codeSpan(value) {
	const ticks = /^`+/.exec(value)?.[0];
	if (ticks === void 0 || value.length <= ticks.length * 2 || !value.endsWith(ticks)) return void 0;
	const inner = value.slice(ticks.length, -ticks.length);
	if (inner.startsWith("`") || inner.endsWith("`")) return void 0;
	if ((inner.match(/`+/g) ?? []).some((run) => run.length === ticks.length)) return void 0;
	return inner.trim() !== "" && inner.startsWith(" ") && inner.endsWith(" ") ? inner.slice(1, -1) : inner;
}
function declaredField(line) {
	const item = /^- \*\*([^*]*)\*\*(.*)$/.exec(line);
	if (item === null) return { reason: `"${line.trim()}" does not declare a field.` };
	const colon = (item[1] ?? "").endsWith(":");
	const name = colon ? (item[1] ?? "").slice(0, -1) : item[1] ?? "";
	const rest = (item[2] ?? "").trim();
	if (name === "" || name !== name.trim() || name.includes(":")) return { reason: `"${name}" is not a usable field name; a name cannot be empty, start or end with a space, or hold * or :.` };
	if (name === "Status" || BASE_FIELDS.includes(name)) return { reason: `${name} is already a built-in field (${["Status", ...BASE_FIELDS].join(", ")}); declare only extra fields.` };
	if (!colon) {
		if (rest === "") return {
			name,
			field: {}
		};
		return {
			name,
			field: {},
			reason: `${name} is followed by text; a pattern goes after a colon inside the bold name, as - **${name}:** \`pattern\`.`
		};
	}
	if (rest === "") return {
		name,
		field: {},
		reason: `${name} has a colon but no pattern; write - **${name}** for a field without one.`
	};
	const source = codeSpan(rest);
	if (source === void 0) return {
		name,
		field: {},
		reason: `The pattern of ${name} must be one code span with nothing after it, such as \`^T\\d+$\`.`
	};
	try {
		return {
			name,
			field: { pattern: new RegExp(source) }
		};
	} catch (error) {
		return {
			name,
			field: {},
			reason: `The pattern of ${name} is not a valid regular expression: ${source} (${error instanceof Error ? error.message : String(error)}).`
		};
	}
}
function sliceFields(indexText, path = "docs/plans.md") {
	const fields = {};
	const problems = [];
	const report = (index, reason) => {
		problems.push(`${path}:${String(index + 1)}: ${reason} ${FIELDS_EXPECTED}`);
	};
	let inside = false;
	let first;
	withoutFences(indexText.split(/\r?\n/)).forEach((raw, index) => {
		const line = raw.trimEnd();
		const heading = /^(#{1,6})\s+(.+)$/.exec(line);
		if (heading !== null) {
			inside = (heading[2] ?? "").toLowerCase() === "slice fields";
			if (!inside) return;
			if (line !== "## Slice fields") report(index, `The heading "${line}" must be written exactly as ## Slice fields.`);
			else if (first !== void 0) report(index, `The Slice fields section is already given at line ${String(first)}; keep one.`);
			else first = index + 1;
			return;
		}
		if (!inside || !/^\s*(?:[-*+]|\d+\.)\s/.test(line)) return;
		const declared = declaredField(line);
		if (declared.reason !== void 0) report(index, declared.reason);
		if (declared.name === void 0) return;
		if (Object.hasOwn(fields, declared.name)) {
			if (declared.reason === void 0) report(index, `${declared.name} is declared more than once; keep one item.`);
			return;
		}
		setKey(fields, declared.name, declared.field);
	});
	return {
		fields,
		problems
	};
}
function indexProblems(path, text, planNames) {
	const rows = /* @__PURE__ */ new Map();
	withoutFences(text.split(/\r?\n/)).forEach((line, index) => {
		if (!line.trimStart().startsWith("|")) return;
		const linked = new Set(Array.from(line.matchAll(/\]\(plans\/([^)#\s]+\.md)(?:#[^)]*)?\)/g), (match) => match[1] ?? ""));
		for (const name of linked) rows.set(name, [...rows.get(name) ?? [], index + 1]);
	});
	const found = [];
	for (const [name, at] of rows) {
		if (!planNames.has(name)) found.push(`${path}:${String(at[0])}: The row links plans/${name}, which does not exist.`);
		for (const line of at.slice(1)) found.push(`${path}:${String(line)}: plans/${name} appears in more than one row; keep exactly one.`);
	}
	for (const name of [...planNames].sort()) if (!rows.has(name)) found.push(`${path}:1: plans/${name} has no row in the planning index. Add one so agents can find it.`);
	found.push(...sliceFields(text, path).problems);
	return found;
}
function checkPlanDocs(indexText, plans, options) {
	const names = new Set(plans.map((plan) => plan.name));
	const problems = indexProblems("docs/plans.md", indexText, names);
	let slices = 0;
	const inspected = plans.map((plan) => inspectPlan(`docs/plans/${plan.name}`, plan.text, names, options));
	const refs = new Set(inspected.flatMap((result) => result.info.slices.map((slice) => slice.ref)));
	for (const result of inspected) {
		problems.push(...result.problems);
		slices += result.slices;
		for (const slice of result.info.slices) for (const item of slice.dependsOn) {
			const ref = namedRef(item);
			if (ref !== void 0 && names.has(`${ref.plan}.md`) && !refs.has(item)) problems.push(`docs/plans/${result.info.name}:${String(slice.line)}: Slice "${slice.id}" depends on ${item}, which is not a slice of ${ref.plan}.md.`);
		}
	}
	return {
		problems,
		plans: plans.length,
		slices
	};
}

// server/plan-tools/plan-queries.ts
const LINK = /\[[^\]]*\]\(([^)]*)\)/;
const USAGE = [
	"Usage:",
	"  upshot plans check",
	"  upshot plans status [plan | plan/id] [--json]",
	"  upshot plans ready [--all] [--json]"
].join("\n");
function dependencyTarget(item, plan, plans) {
	const id = namedSlice(item);
	if (id !== void 0) return plan.slices.find((slice) => slice.id === id);
	const ref = namedRef(item);
	if (ref !== void 0) {
		const owner = plans.find((candidate) => candidate.name === `${ref.plan}.md`);
		if (owner !== void 0) return owner.slices.find((slice) => slice.id === ref.id);
	}
	const target = LINK.exec(item)?.[1];
	if (target === void 0) return void 0;
	const [file = "", anchor] = target.split("#");
	if (anchor === void 0 || anchor === "" || file.includes("://")) return void 0;
	const name = file.replace(/^\.\//, "");
	return (name === "" ? plan : plans.find((candidate) => candidate.name === name))?.slices.find((slice) => slice.anchor === anchor);
}
function rows(plans, dependencyTargets = false) {
	return plans.flatMap((plan) => plan.slices.map((slice) => {
		const dependsOn = slice.dependsOn.map((text) => {
			const target = dependencyTarget(text, plan, plans);
			return {
				text,
				resolved: target?.state === "merged",
				...dependencyTargets ? { target: target?.ref ?? null } : {}
			};
		});
		const reasons = [...slice.gates === null ? [] : [`gates: ${slice.gates}`], ...dependsOn.filter((item) => !item.resolved).map((item) => `waits on: ${item.text}`)];
		return {
			plan: plan.name,
			slice,
			dependsOn,
			ready: slice.state === "authorized" && reasons.length === 0,
			reasons
		};
	}));
}
function statusSlices(plans, plan, { dependencyTargets = false } = {}) {
	if (plan === void 0) return rows(plans, dependencyTargets);
	if (plan.includes("/")) {
		const found = rows(plans, dependencyTargets).filter((row) => row.slice.ref === plan);
		return found.length === 0 ? void 0 : found;
	}
	const name = plan.endsWith(".md") ? plan : `${plan}.md`;
	return plans.some((candidate) => candidate.name === name) ? rows(plans, dependencyTargets).filter((row) => row.plan === name) : void 0;
}

// server/plan-tools/cli.ts
function loadPlans(root) {
	const dir = join(root, "docs", "plans");
	const index = join(root, "docs", "plans.md");
	if (!existsSync(dir) || !existsSync(index)) return { error: "No plans found: expected docs/plans.md and a docs/plans/ folder under the current directory. Run this from the repository root." };
	const names = readdirSync(dir).filter((name) => name.endsWith(".md")).sort();
	return {
		indexText: readFileSync(index, "utf8"),
		plans: names.map((name) => ({
			name,
			text: readFileSync(join(dir, name), "utf8")
		}))
	};
}

// server/library/slice-view-code.ts
const sliceViewCode = "function object(value) {\n    if (!value || typeof value !== 'object')\n        return undefined;\n    return Object.fromEntries(Object.entries(value));\n}\nfunction array(value) {\n    return Array.isArray(value) ? value : [];\n}\nfunction string(value) {\n    return typeof value === 'string' ? value : undefined;\n}\nfunction nonempty(value) {\n    return typeof value === 'string' && value.length > 0 ? value : undefined;\n}\nfunction strings(value) {\n    return array(value).filter(value => typeof value === 'string');\n}\nconst SLICE_STATES = [\n    [\"in progress\", \"In progress\"],\n    [\"authorized\", \"Authorized\"],\n    [\"proposed\", \"Proposed\"],\n    [\"merged\", \"Merged\"],\n    [\"not kept\", \"Not kept\"],\n    [\"superseded\", \"Superseded\"],\n];\nconst STATE_LABELS = new Map(SLICE_STATES);\nconst ARCHIVED_STATES = new Set([\"not kept\", \"superseded\"]);\nconst VALID_VIEWS = new Set([\"list\", \"board\", \"graph\"]);\n/** Normalize a slices snapshot defensively so partial fixtures never throw. */\nexport function normalizeSliceSnapshot(value) {\n    const snapshot = object(value);\n    const planMap = new Map();\n    for (const input of array(snapshot?.['plans'])) {\n        const plan = object(input);\n        const name = string(plan?.['name']);\n        if (plan && name !== undefined)\n            planMap.set(name, { name, title: nonempty(plan['title']) ?? name });\n    }\n    const slices = [];\n    for (const input of array(snapshot?.['slices'])) {\n        const slice = object(input);\n        const ref = string(slice?.['ref']);\n        if (!slice || ref === undefined)\n            continue;\n        const plan = nonempty(slice['plan']) ?? 'default';\n        if (!planMap.has(plan))\n            planMap.set(plan, { name: plan, title: plan });\n        const prs = array(slice['prs']).flatMap(input => {\n            const pr = object(input);\n            const number = pr?.['number'];\n            return typeof number === 'number' ? [{ number, url: string(pr?.['url']) ?? null }] : [];\n        });\n        const dependsOn = array(slice['dependsOn']).flatMap(input => {\n            const dependency = object(input);\n            return dependency ? [{\n                    target: string(dependency['target']) ?? null,\n                    text: string(dependency['text']) ?? '',\n                    resolved: Boolean(dependency['resolved']),\n                }] : [];\n        });\n        slices.push({\n            ...slice,\n            ref,\n            plan,\n            title: nonempty(slice['title']) ?? ref,\n            summary: string(slice['summary']) ?? '',\n            state: string(slice['state']) ?? 'proposed',\n            ready: Boolean(slice['ready']),\n            prs,\n            dependsOn,\n            authorizedOn: string(slice['authorizedOn']),\n            gates: string(slice['gates']),\n            merge: string(slice['merge']),\n            planUrl: string(slice['planUrl']),\n            path: string(slice['path']),\n            anchor: string(slice['anchor']),\n        });\n    }\n    const rawGraph = object(snapshot?.['graph']);\n    const edges = array(rawGraph?.['edges']).flatMap(input => {\n        const edge = object(input);\n        const from = string(edge?.['from']);\n        const to = string(edge?.['to']);\n        return from && to ? [{ from, to, resolved: Boolean(edge?.['resolved']) }] : [];\n    });\n    const graph = {\n        columns: array(rawGraph?.['columns']).map(strings),\n        independent: strings(rawGraph?.['independent']),\n        edges,\n        cycles: array(rawGraph?.['cycles']).map(strings),\n    };\n    return {\n        project: string(snapshot?.['project']) ?? '',\n        plans: [...planMap.values()],\n        slices,\n        problems: array(snapshot?.['problems']).map(problem => String(problem)),\n        graph,\n    };\n}\n/** Return the Study 02 badge descriptor for a slice. */\nexport function describeSliceTag(slice) {\n    if (slice.state === \"in progress\")\n        return { label: \"In progress\", toneClass: \"t-prog\" };\n    if (slice.state === \"merged\")\n        return { label: \"Merged\", toneClass: \"t-merg\" };\n    if (slice.state === \"authorized\") {\n        return slice.ready\n            ? { label: \"Ready\", toneClass: \"t-auth\" }\n            : { label: \"Blocked\", toneClass: \"t-blk\" };\n    }\n    if (slice.state === \"not kept\")\n        return { label: \"Not kept\", toneClass: \"t-prop\" };\n    if (slice.state === \"superseded\")\n        return { label: \"Superseded\", toneClass: \"t-prop\" };\n    return { label: \"Proposed\", toneClass: \"t-prop\" };\n}\n/** Compute per-plan progress bars and summary labels from a slices snapshot. */\nexport function computePlanProgress(snapshot) {\n    const normalized = normalizeSliceSnapshot(snapshot);\n    const byPlan = new Map(normalized.plans.map((plan) => [plan.name, {\n            id: plan.name,\n            name: plan.name,\n            title: plan.title,\n            total: 0,\n            merged: 0,\n            inProgress: 0,\n            authorized: 0,\n            ready: 0,\n            blocked: 0,\n            proposed: 0,\n            archived: 0,\n            open: 0,\n        }]));\n    for (const slice of normalized.slices) {\n        const entry = byPlan.get(slice.plan);\n        if (!entry)\n            continue;\n        entry.total += 1;\n        if (slice.state === \"merged\") {\n            entry.merged += 1;\n        }\n        else {\n            entry.open += 1;\n            if (slice.state === \"in progress\")\n                entry.inProgress += 1;\n            else if (slice.state === \"authorized\") {\n                entry.authorized += 1;\n                if (slice.ready)\n                    entry.ready += 1;\n                else\n                    entry.blocked += 1;\n            }\n            else if (slice.state === \"proposed\")\n                entry.proposed += 1;\n            else if (ARCHIVED_STATES.has(slice.state))\n                entry.archived += 1;\n        }\n    }\n    const plans = [...byPlan.values()].map((entry) => {\n        const pct = entry.total > 0 ? Math.round((entry.merged / entry.total) * 100) : 0;\n        return {\n            ...entry,\n            pct,\n            optionLabel: entry.title + \" (\" + String(entry.merged) + \"/\" + String(entry.total) + \" merged)\",\n        };\n    });\n    const total = plans.reduce((sum, plan) => sum + plan.total, 0);\n    const merged = plans.reduce((sum, plan) => sum + plan.merged, 0);\n    const inProgress = plans.reduce((sum, plan) => sum + plan.inProgress, 0);\n    const blocked = plans.reduce((sum, plan) => sum + plan.blocked, 0);\n    const open = plans.reduce((sum, plan) => sum + plan.open, 0);\n    const openPlans = plans.filter((plan) => plan.open > 0).length;\n    const pct = total > 0 ? Math.round((merged / total) * 100) : 0;\n    const allOptionLabel = openPlans > 0\n        ? \"All plans (\" + String(openPlans) + \" open)\"\n        : \"All plans (\" + String(plans.length) + \")\";\n    return {\n        plans,\n        byPlan: new Map(plans.map((plan) => [plan.name, plan])),\n        summary: {\n            totalPlans: plans.length,\n            openPlans,\n            total,\n            merged,\n            inProgress,\n            blocked,\n            open,\n            pct,\n            allOptionLabel,\n        },\n    };\n}\n/** Check whether a slice matches a quick-search query across ref, title, summary, and plan title. */\nexport function matchesSliceQuery(slice, query, planTitle = \"\") {\n    const trimmed = typeof query === \"string\" ? query.trim().toLowerCase() : \"\";\n    if (!trimmed)\n        return true;\n    const haystack = [slice.ref, slice.title, slice.summary, planTitle].join(\" \").toLowerCase();\n    const tokens = trimmed.split(/\\s+/).filter(Boolean);\n    return tokens.every((token) => haystack.includes(token));\n}\nfunction matchesStatusFilter(slice, statusFilter) {\n    if (!statusFilter || statusFilter === \"all\")\n        return true;\n    if (statusFilter === \"blocked\")\n        return slice.state === \"authorized\" && !slice.ready;\n    return slice.state === statusFilter;\n}\n/** Filter slices by plan, Open-only toggle, status chip, and quick search. */\nexport function filterSlices(snapshot, { planFilter = \"all\", openOnly = true, statusFilter = \"all\", query = \"\", } = {}) {\n    const normalized = normalizeSliceSnapshot(snapshot);\n    const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));\n    const activePlan = planFilter && planFilter !== \"all\" && planTitles.has(planFilter) ? planFilter : \"all\";\n    const planScoped = activePlan === \"all\"\n        ? normalized.slices\n        : normalized.slices.filter((slice) => slice.plan === activePlan);\n    const scopeSlices = openOnly\n        ? planScoped.filter((slice) => slice.state !== \"merged\")\n        : planScoped;\n    const queryMatchedScope = scopeSlices.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));\n    const mergedInPlan = planScoped.filter((slice) => slice.state === \"merged\");\n    const mergedMatches = mergedInPlan.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));\n    const effectiveStatus = openOnly && statusFilter === \"merged\" ? \"all\" : (statusFilter || \"all\");\n    const slices = queryMatchedScope.filter((slice) => matchesStatusFilter(slice, effectiveStatus));\n    const counts = {\n        all: queryMatchedScope.length,\n        \"in progress\": 0,\n        authorized: 0,\n        blocked: 0,\n        proposed: 0,\n        merged: 0,\n        \"not kept\": 0,\n        superseded: 0,\n    };\n    for (const slice of queryMatchedScope) {\n        if (Object.hasOwn(counts, slice.state))\n            counts[slice.state] = (counts[slice.state] ?? 0) + 1;\n        if (slice.state === \"authorized\" && !slice.ready)\n            counts.blocked += 1;\n    }\n    const chips = [{ key: \"all\", label: \"All\", count: counts.all }];\n    const orderedChips = [\n        [\"in progress\", \"In progress\"],\n        [\"authorized\", \"Authorized\"],\n        [\"blocked\", \"Blocked\"],\n        [\"proposed\", \"Proposed\"],\n        [\"merged\", \"Merged\"],\n        [\"not kept\", \"Not kept\"],\n        [\"superseded\", \"Superseded\"],\n    ];\n    for (const [key, label] of orderedChips) {\n        if (key === \"merged\" && openOnly)\n            continue;\n        const count = counts[key] ?? 0;\n        if (count > 0 || key === effectiveStatus) {\n            chips.push({ key, label, count });\n        }\n    }\n    return {\n        planFilter: activePlan,\n        openOnly: openOnly,\n        statusFilter: effectiveStatus,\n        query: typeof query === \"string\" ? query : \"\",\n        planScoped,\n        scopeSlices,\n        slices,\n        mergedCount: mergedInPlan.length,\n        mergedMatches,\n        counts,\n        chips,\n    };\n}\n/** Group slices into Study 02 Board lanes with collapsible Merged lane and non-empty archived grouping. */\nexport function groupBoardLanes(snapshot, { planFilter = \"all\", openOnly = true, query = \"\", mergedExpanded, } = {}) {\n    const normalized = normalizeSliceSnapshot(snapshot);\n    const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));\n    const activePlan = planFilter && planFilter !== \"all\" && planTitles.has(planFilter) ? planFilter : \"all\";\n    const planScoped = activePlan === \"all\"\n        ? normalized.slices\n        : normalized.slices.filter((slice) => slice.plan === activePlan);\n    const queryMatched = planScoped.filter((slice) => matchesSliceQuery(slice, query, planTitles.get(slice.plan)));\n    const inProgress = [];\n    const authorized = [];\n    const proposed = [];\n    const notKept = [];\n    const superseded = [];\n    const merged = [];\n    for (const slice of queryMatched) {\n        if (slice.state === \"in progress\")\n            inProgress.push(slice);\n        else if (slice.state === \"authorized\")\n            authorized.push(slice);\n        else if (slice.state === \"proposed\")\n            proposed.push(slice);\n        else if (slice.state === \"not kept\")\n            notKept.push(slice);\n        else if (slice.state === \"superseded\")\n            superseded.push(slice);\n        else if (slice.state === \"merged\")\n            merged.push(slice);\n    }\n    const lanes = [\n        { id: \"in progress\", label: \"In progress\", tone: \"mint\", slices: inProgress },\n        { id: \"authorized\", label: \"Authorized\", tone: \"violet\", slices: authorized },\n        { id: \"proposed\", label: \"Proposed\", tone: \"sub\", slices: proposed },\n    ];\n    const archivedSlices = [...notKept, ...superseded];\n    if (archivedSlices.length > 0) {\n        const label = notKept.length > 0 && superseded.length > 0\n            ? \"Not kept / Superseded\"\n            : notKept.length > 0 ? \"Not kept\" : \"Superseded\";\n        lanes.push({ id: \"archived\", label, tone: \"dim\", slices: archivedSlices });\n    }\n    const totalMergedInPlan = planScoped.filter((slice) => slice.state === \"merged\").length;\n    const expanded = typeof mergedExpanded === \"boolean\" ? mergedExpanded : !openOnly;\n    return {\n        planFilter: activePlan,\n        lanes,\n        merged: {\n            count: merged.length,\n            totalInPlan: totalMergedInPlan,\n            expanded,\n            slices: merged,\n        },\n    };\n}\nfunction finishOrder(refs, adjacency) {\n    const seen = new Set();\n    const ordered = [];\n    for (const start of refs) {\n        if (seen.has(start))\n            continue;\n        seen.add(start);\n        const stack = [[start, (adjacency.get(start) ?? new Set()).values()]];\n        while (stack.length) {\n            const frame = stack.at(-1);\n            if (!frame)\n                break;\n            const [ref, next] = frame;\n            const step = next.next();\n            if (step.done) {\n                ordered.push(ref);\n                stack.pop();\n            }\n            else if (!seen.has(step.value)) {\n                seen.add(step.value);\n                stack.push([step.value, (adjacency.get(step.value) ?? new Set()).values()]);\n            }\n        }\n    }\n    return ordered;\n}\n/** Build a plan-scoped dependency graph with cross-plan external dependency badges and SCC-safe columns. */\nexport function buildScopedGraph(snapshot, { planFilter = \"all\", openOnly = true, } = {}) {\n    const normalized = normalizeSliceSnapshot(snapshot);\n    const progress = computePlanProgress(normalized);\n    const byRef = new Map(normalized.slices.map((slice) => [slice.ref, slice]));\n    const planTitles = new Map(normalized.plans.map((plan) => [plan.name, plan.title]));\n    const activePlan = planFilter && planFilter !== \"all\" && planTitles.has(planFilter) ? planFilter : \"all\";\n    let scopedSlices = [];\n    let scopeLabel = \"\";\n    let hiddenCompletedPlans = 0;\n    if (activePlan !== \"all\") {\n        scopedSlices = normalized.slices.filter((slice) => slice.plan === activePlan);\n        const planMeta = progress.byPlan.get(activePlan);\n        scopeLabel = planMeta ? planMeta.optionLabel : activePlan;\n    }\n    else if (openOnly) {\n        const activePlanIds = new Set(progress.plans.filter((plan) => plan.open > 0).map((plan) => plan.name));\n        hiddenCompletedPlans = progress.plans.length - activePlanIds.size;\n        scopedSlices = normalized.slices.filter((slice) => activePlanIds.has(slice.plan));\n        scopeLabel = activePlanIds.size > 0\n            ? \"All active plans (\" + String(activePlanIds.size) + \" open)\"\n            : \"No active plans\";\n    }\n    else {\n        scopedSlices = normalized.slices;\n        scopeLabel = progress.summary.allOptionLabel;\n    }\n    const refs = scopedSlices.map((slice) => slice.ref);\n    const scopedSet = new Set(refs);\n    const forward = new Map(refs.map((ref) => [ref, new Set()]));\n    const reverse = new Map(refs.map((ref) => [ref, new Set()]));\n    const edges = [];\n    const externalDepsByRef = new Map();\n    for (const slice of scopedSlices) {\n        const external = [];\n        for (const dep of slice.dependsOn) {\n            if (!dep.target)\n                continue;\n            if (scopedSet.has(dep.target)) {\n                if (!reverse.get(slice.ref)?.has(dep.target)) {\n                    forward.get(dep.target)?.add(slice.ref);\n                    reverse.get(slice.ref)?.add(dep.target);\n                    edges.push({ from: dep.target, to: slice.ref, resolved: dep.resolved });\n                }\n            }\n            else {\n                const targetSlice = byRef.get(dep.target);\n                external.push({\n                    target: dep.target,\n                    plan: targetSlice?.plan ?? dep.target.split(\"/\")[0] ?? \"\",\n                    planTitle: targetSlice ? (nonempty(planTitles.get(targetSlice.plan)) ?? targetSlice.plan) : \"\",\n                    title: targetSlice?.title ?? \"\",\n                    resolved: dep.resolved,\n                });\n            }\n        }\n        if (external.length > 0)\n            externalDepsByRef.set(slice.ref, external);\n    }\n    // Collapse cycles via Kosaraju SCC so depth assignment always terminates cleanly.\n    const owner = new Map();\n    const components = [];\n    for (const ref of finishOrder(refs, forward).reverse()) {\n        if (owner.has(ref))\n            continue;\n        const members = [ref];\n        const index = components.length;\n        components.push({ members, depth: 0 });\n        owner.set(ref, index);\n        for (const member of members) {\n            for (const prior of reverse.get(member) ?? []) {\n                if (owner.has(prior))\n                    continue;\n                owner.set(prior, index);\n                members.push(prior);\n            }\n        }\n    }\n    const cycles = [];\n    for (const [index, { members, depth }] of components.entries()) {\n        if (members.length > 1 || members.some(member => forward.get(member)?.has(member)))\n            cycles.push(members);\n        for (const ref of members) {\n            for (const next of forward.get(ref) ?? []) {\n                const target = owner.get(next);\n                const component = target === undefined ? undefined : components[target];\n                if (component && target !== index)\n                    component.depth = Math.max(component.depth, depth + 1);\n            }\n        }\n    }\n    const columns = [];\n    const independent = [];\n    const connected = new Set();\n    for (const slice of scopedSlices) {\n        const ref = slice.ref;\n        if (reverse.get(ref)?.size === 0 && forward.get(ref)?.size === 0) {\n            independent.push(ref);\n        }\n        else {\n            connected.add(ref);\n            const index = owner.get(ref);\n            const depth = index === undefined ? undefined : components[index]?.depth;\n            if (depth === undefined)\n                continue;\n            columns[depth] ??= [];\n            columns[depth].push(ref);\n        }\n    }\n    return {\n        planFilter: activePlan,\n        openOnly: openOnly,\n        scopeLabel,\n        hiddenCompletedPlans,\n        slices: scopedSlices,\n        scopedSet,\n        connected,\n        columns,\n        independent,\n        edges,\n        cycles,\n        externalDepsByRef,\n    };\n}\n/** Compute full transitive upstream and downstream dependency chains for a selected slice. */\nexport function computeDependencyChain(edges, selectedRef) {\n    const upstream = new Set();\n    const downstream = new Set();\n    const upstreamEdges = new Set();\n    const downstreamEdges = new Set();\n    if (!selectedRef) {\n        return {\n            selected: null,\n            upstream,\n            downstream,\n            chain: new Set(),\n            edges: new Set(),\n            upstreamEdges,\n            downstreamEdges,\n        };\n    }\n    const incoming = new Map();\n    const outgoing = new Map();\n    for (const edge of edges) {\n        if (!edge.from || !edge.to)\n            continue;\n        if (!incoming.has(edge.to))\n            incoming.set(edge.to, []);\n        incoming.get(edge.to)?.push(edge);\n        if (!outgoing.has(edge.from))\n            outgoing.set(edge.from, []);\n        outgoing.get(edge.from)?.push(edge);\n    }\n    const upVisited = new Set([selectedRef]);\n    const upQueue = [selectedRef];\n    while (upQueue.length) {\n        const current = upQueue.shift();\n        for (const edge of (current === undefined ? [] : incoming.get(current)) ?? []) {\n            upstreamEdges.add(edge.from + \"->\" + edge.to);\n            if (!upVisited.has(edge.from)) {\n                upVisited.add(edge.from);\n                upstream.add(edge.from);\n                upQueue.push(edge.from);\n            }\n        }\n    }\n    const downVisited = new Set([selectedRef]);\n    const downQueue = [selectedRef];\n    while (downQueue.length) {\n        const current = downQueue.shift();\n        for (const edge of (current === undefined ? [] : outgoing.get(current)) ?? []) {\n            downstreamEdges.add(edge.from + \"->\" + edge.to);\n            if (!downVisited.has(edge.to)) {\n                downVisited.add(edge.to);\n                downstream.add(edge.to);\n                downQueue.push(edge.to);\n            }\n        }\n    }\n    const chain = new Set([selectedRef, ...upstream, ...downstream]);\n    const chainEdges = new Set([...upstreamEdges, ...downstreamEdges]);\n    return {\n        selected: selectedRef,\n        upstream,\n        downstream,\n        chain,\n        edges: chainEdges,\n        upstreamEdges,\n        downstreamEdges,\n    };\n}\nfunction normalizeViewMode(mode) {\n    if (typeof mode !== \"string\")\n        return null;\n    const lower = mode.trim().toLowerCase();\n    return VALID_VIEWS.has(lower) ? lower : null;\n}\nfunction isNarrowViewport() {\n    return typeof globalThis.matchMedia === \"function\" && globalThis.matchMedia(\"(max-width: 820px)\").matches;\n}\n/** Mount the Study 02 plan-isolated List, Board, and Graph slice explorer. */\nexport function mountSliceView(root, initialSnapshot, initialOptions = {}) {\n    const doc = initialOptions.document ?? root.ownerDocument;\n    let currentOptions = { ...initialOptions };\n    let snapshot = normalizeSliceSnapshot(initialSnapshot);\n    let byRef = new Map();\n    let planNames = new Map();\n    let dependents = new Map();\n    let cycleByRef = new Map();\n    let planProgress = computePlanProgress(snapshot);\n    function reindexSnapshot(nextSnap) {\n        snapshot = normalizeSliceSnapshot(nextSnap);\n        byRef = new Map(snapshot.slices.map((slice) => [slice.ref, slice]));\n        planNames = new Map(snapshot.plans.map(({ name, title }) => [name, title]));\n        dependents = new Map(snapshot.slices.map(({ ref }) => [ref, []]));\n        for (const slice of snapshot.slices) {\n            for (const dep of slice.dependsOn) {\n                if (!dep.target || !dependents.has(dep.target))\n                    continue;\n                const list = dependents.get(dep.target);\n                if (list && !list.some((edge) => edge.to === slice.ref)) {\n                    list.push({ from: dep.target, to: slice.ref, resolved: dep.resolved });\n                }\n            }\n        }\n        cycleByRef = new Map(snapshot.graph.cycles.flatMap((cycle) => cycle.map((ref) => [ref, cycle])));\n        planProgress = computePlanProgress(snapshot);\n    }\n    reindexSnapshot(initialSnapshot);\n    let lastOptionOpenOnly = typeof currentOptions.openOnly === \"boolean\" ? currentOptions.openOnly : undefined;\n    let view = \"list\";\n    let planFilter = typeof currentOptions.planFilter === \"string\" ? (currentOptions.planFilter || \"all\") : \"all\";\n    let openOnly = lastOptionOpenOnly ?? true;\n    let boardMergedExpanded = !openOnly;\n    let statusFilter = \"all\";\n    let searchQuery = \"\";\n    let selected = null;\n    let standaloneSheetOpen = false;\n    let sliceNodes = new Map();\n    let graphState = null;\n    let edgeNodes = [];\n    let restoreToken = 0;\n    let pendingRafId = null;\n    function isPlanControlled() {\n        return typeof currentOptions.planFilter === \"string\";\n    }\n    function isOpenOnlyControlled() {\n        return typeof currentOptions.openOnly === \"boolean\";\n    }\n    function cancelPendingRestore() {\n        restoreToken += 1;\n        if (pendingRafId !== null && typeof globalThis.cancelAnimationFrame === \"function\") {\n            globalThis.cancelAnimationFrame(pendingRafId);\n            pendingRafId = null;\n        }\n    }\n    function pickDefaultSelection() {\n        const filtered = filterSlices(snapshot, { planFilter, openOnly, statusFilter, query: searchQuery });\n        const pool = filtered.slices.length ? filtered.slices\n            : filtered.planScoped.length ? filtered.planScoped\n                : snapshot.slices;\n        const candidate = pool.find((slice) => slice.state === \"in progress\")\n            ?? pool.find((slice) => slice.state === \"authorized\" && !slice.ready)\n            ?? pool.find((slice) => slice.state === \"authorized\")\n            ?? pool[0];\n        return candidate?.ref ?? null;\n    }\n    selected = pickDefaultSelection();\n    function make(tag, attributes = {}, text) {\n        const node = doc.createElement(tag);\n        for (const [name, value] of Object.entries(attributes)) {\n            if (value === undefined || value === null || name.toLowerCase() === \"style\")\n                continue;\n            node.setAttribute(name, String(value));\n        }\n        if (text !== undefined)\n            node.textContent = text;\n        return node;\n    }\n    function svgShape(tag, attributes = {}) {\n        const node = doc.createElementNS(\"http://www.w3.org/2000/svg\", tag);\n        for (const [name, value] of Object.entries(attributes)) {\n            if (value === undefined || value === null || name.toLowerCase() === \"style\")\n                continue;\n            node.setAttribute(name, String(value));\n        }\n        return node;\n    }\n    function button(text, attributes, action) {\n        const node = make(\"button\", { type: \"button\", ...attributes }, text);\n        if (action)\n            node.addEventListener(\"click\", action);\n        return node;\n    }\n    function externalLink(value, label) {\n        try {\n            const url = new URL(value);\n            if (url.origin !== \"https://github.com\" || url.username || url.password)\n                return label;\n            return make(\"a\", { href: url.href, target: \"_blank\", rel: \"noopener noreferrer\" }, label);\n        }\n        catch {\n            return label;\n        }\n    }\n    function countWord(number, word) {\n        return String(number) + \" \" + word + (number === 1 ? \"\" : \"s\");\n    }\n    function createTagNode(slice) {\n        const { label, toneClass } = describeSliceTag(slice);\n        return make(\"span\", { class: \"tag \" + toneClass }, label);\n    }\n    // Persistent DOM skeleton so in-place update() preserves search focus and scroll.\n    root.classList.add(\"upshot-slices\");\n    root.addEventListener(\"pointerdown\", cancelPendingRestore);\n    root.addEventListener(\"keydown\", (event) => {\n        cancelPendingRestore();\n        if (event.key === \"Escape\" && standaloneSheetOpen && !currentOptions.inspectorEl) {\n            closeStandaloneSheet();\n        }\n    });\n    const header = make(\"header\", { class: \"header\" });\n    const headerTitle = make(\"div\", { class: \"header-title\" });\n    const heading = make(\"h2\", {}, \"Slices\");\n    const counts = make(\"p\", { class: \"dim\" });\n    headerTitle.append(heading, counts);\n    const headerControls = make(\"div\", { class: \"header-controls\" });\n    const planWrap = make(\"div\", { class: \"sel-wrap slice-plan-wrap\" });\n    const planLabel = make(\"label\", { for: \"slice-plan-sel\" }, \"Plan\");\n    const planSelect = make(\"select\", { id: \"slice-plan-sel\", \"aria-label\": \"Filter by plan\" });\n    planSelect.addEventListener(\"change\", () => {\n        const nextPlan = planSelect.value || \"all\";\n        planFilter = nextPlan;\n        standaloneSheetOpen = false;\n        renderAll();\n    });\n    planWrap.append(planLabel, planSelect);\n    const modes = make(\"div\", { class: \"seg views\", role: \"group\", \"aria-label\": \"Slice view\" });\n    const views = [[\"list\", \"List\"], [\"board\", \"Board\"], [\"graph\", \"Graph\"]];\n    for (const [modeKey, modeLabel] of views) {\n        modes.append(button(modeLabel, { \"data-mode\": modeKey }, () => {\n            if (view === modeKey)\n                return;\n            view = modeKey;\n            standaloneSheetOpen = false;\n            renderAll();\n        }));\n    }\n    const standaloneScope = make(\"div\", { class: \"chips slice-scope-chips\", role: \"group\", \"aria-label\": \"Slice scope\" });\n    const scopeOpenBtn = button(\"Open only\", { class: \"chip\", \"data-scope\": \"open\" }, () => {\n        if (openOnly)\n            return;\n        openOnly = true;\n        boardMergedExpanded = false;\n        if (statusFilter === \"merged\")\n            statusFilter = \"all\";\n        renderAll();\n    });\n    const scopeAllBtn = button(\"Include merged\", { class: \"chip\", \"data-scope\": \"all\" }, () => {\n        if (!openOnly)\n            return;\n        openOnly = false;\n        boardMergedExpanded = true;\n        renderAll();\n    });\n    standaloneScope.append(scopeOpenBtn, scopeAllBtn);\n    headerControls.append(planWrap, modes, standaloneScope);\n    header.append(headerTitle, headerControls);\n    const notices = make(\"div\", { class: \"slice-notices\" });\n    // Persistent compact toolbar (status chips + quick search).\n    const toolbar = make(\"div\", { class: \"slice-toolbar\" });\n    const statusChipsEl = make(\"div\", { class: \"chips slice-status-chips\", role: \"group\", \"aria-label\": \"Filter by status\" });\n    const searchWrap = make(\"div\", { class: \"slice-search-wrap\" });\n    const searchInput = make(\"input\", {\n        type: \"search\",\n        class: \"slice-search\",\n        placeholder: \"Search ref, title, or summary…\",\n        \"aria-label\": \"Search slices\",\n        autocapitalize: \"none\",\n        autocorrect: \"off\",\n        spellcheck: \"false\",\n        enterkeyhint: \"search\",\n    });\n    const searchClearBtn = button(\"×\", {\n        class: \"slice-search-clear\",\n        \"aria-label\": \"Clear search\",\n        title: \"Clear search\",\n    }, () => {\n        if (!searchQuery)\n            return;\n        searchQuery = \"\";\n        searchInput.value = \"\";\n        syncSearchClear();\n        renderWorkspace({ preserveFocus: false });\n        focusNoScroll(searchInput);\n    });\n    searchClearBtn.hidden = true;\n    function syncSearchClear() {\n        searchClearBtn.hidden = !searchQuery;\n    }\n    searchInput.addEventListener(\"input\", () => {\n        searchQuery = searchInput.value;\n        syncSearchClear();\n        renderWorkspace();\n    });\n    searchInput.addEventListener(\"keydown\", (event) => {\n        if (event.key === \"Escape\" && searchQuery) {\n            searchQuery = \"\";\n            searchInput.value = \"\";\n            syncSearchClear();\n            renderWorkspace();\n        }\n    });\n    searchWrap.append(searchInput, searchClearBtn);\n    toolbar.append(statusChipsEl, searchWrap);\n    const layout = make(\"div\", { class: \"slice-layout\" });\n    const mainSurface = make(\"div\", { class: \"slice-surface\" });\n    const workspace = make(\"div\", { class: \"slice-workspace\" });\n    mainSurface.append(toolbar, workspace);\n    const standaloneBackdrop = make(\"div\", {\n        class: \"slice-sheet-backdrop\",\n        \"aria-hidden\": \"true\",\n    });\n    const standaloneSheet = make(\"div\", { class: \"slice-inspector-sheet\" });\n    const standaloneSheetHandle = make(\"span\", { class: \"slice-sheet-handle\", \"aria-hidden\": \"true\" });\n    const standaloneSheetTitle = make(\"span\", { class: \"slice-sheet-title\" }, \"Slice details\");\n    const standaloneCloseBtn = button(\"Close ×\", {\n        class: \"slice-sheet-close\",\n        \"aria-label\": \"Close slice details\",\n    }, () => closeStandaloneSheet());\n    const standaloneSheetRow = make(\"div\", { class: \"slice-sheet-bar-row\" });\n    standaloneSheetRow.append(standaloneSheetTitle, standaloneCloseBtn);\n    const standaloneSheetBar = make(\"div\", { class: \"slice-sheet-bar\" });\n    standaloneSheetBar.append(standaloneSheetHandle, standaloneSheetRow);\n    const standaloneInspector = make(\"aside\", {\n        class: \"inspector slice-inspector\",\n        \"aria-label\": \"Selected slice details\",\n    });\n    standaloneInspector.addEventListener(\"pointerdown\", cancelPendingRestore);\n    standaloneInspector.addEventListener(\"keydown\", cancelPendingRestore);\n    standaloneSheet.append(standaloneSheetBar, standaloneInspector);\n    standaloneBackdrop.addEventListener(\"click\", () => closeStandaloneSheet());\n    function syncStandaloneSheet() {\n        const open = standaloneSheetOpen && !currentOptions.inspectorEl;\n        standaloneSheet.classList.toggle(\"mobile-inspector-open\", open);\n        standaloneBackdrop.classList.toggle(\"mobile-inspector-open\", open);\n    }\n    function openStandaloneSheet() {\n        if (currentOptions.inspectorEl)\n            return;\n        standaloneSheetOpen = true;\n        standaloneInspector.scrollTop = 0;\n        syncStandaloneSheet();\n    }\n    function closeStandaloneSheet() {\n        if (!standaloneSheetOpen)\n            return;\n        standaloneSheetOpen = false;\n        syncStandaloneSheet();\n    }\n    layout.append(mainSurface);\n    root.replaceChildren(header, notices, layout);\n    function getInspectorTarget() {\n        return currentOptions.inspectorEl ?? standaloneInspector;\n    }\n    function syncLayoutChrome() {\n        const externalInspector = Boolean(currentOptions.inspectorEl);\n        layout.classList.toggle(\"slice-split\", !externalInspector);\n        if (externalInspector) {\n            standaloneSheetOpen = false;\n            if (standaloneBackdrop.parentNode === layout)\n                standaloneBackdrop.remove();\n            if (standaloneSheet.parentNode === layout)\n                standaloneSheet.remove();\n        }\n        else {\n            if (standaloneBackdrop.parentNode !== layout)\n                layout.append(standaloneBackdrop);\n            if (standaloneSheet.parentNode !== layout)\n                layout.append(standaloneSheet);\n        }\n        syncStandaloneSheet();\n        const controlledPlan = isPlanControlled();\n        planWrap.hidden = controlledPlan || planProgress.plans.length === 0;\n        const controlledOpenOnly = isOpenOnlyControlled();\n        standaloneScope.hidden = controlledOpenOnly;\n    }\n    function renderHeader() {\n        counts.textContent = [\n            countWord(planProgress.summary.totalPlans, \"plan\"),\n            countWord(planProgress.summary.total, \"slice\"),\n            String(planProgress.summary.inProgress) + \" in progress\",\n            String(planProgress.summary.blocked) + \" blocked\",\n        ].join(\" · \");\n        planSelect.replaceChildren();\n        const allOpt = make(\"option\", { value: \"all\" }, planProgress.summary.allOptionLabel);\n        if (planFilter === \"all\")\n            allOpt.selected = true;\n        planSelect.append(allOpt);\n        for (const plan of planProgress.plans) {\n            const opt = make(\"option\", { value: plan.name }, plan.optionLabel);\n            if (plan.name === planFilter)\n                opt.selected = true;\n            planSelect.append(opt);\n        }\n        planSelect.value = planFilter;\n        for (const control of modes.children) {\n            control.setAttribute(\"aria-pressed\", String(control.getAttribute(\"data-mode\") === view));\n        }\n        scopeOpenBtn.setAttribute(\"aria-pressed\", String(openOnly));\n        scopeAllBtn.setAttribute(\"aria-pressed\", String(!openOnly));\n    }\n    function renderNotices() {\n        notices.replaceChildren();\n        if (!snapshot.problems.length)\n            return;\n        const notice = make(\"details\", { class: \"panel notice\" });\n        const list = make(\"ul\", { class: \"notice-list\" });\n        for (const problem of snapshot.problems) {\n            list.append(make(\"li\", {}, problem));\n        }\n        notice.append(make(\"summary\", {}, countWord(snapshot.problems.length, \"plan issue\")), list);\n        notices.append(notice);\n    }\n    function renderStatusChips(filtered) {\n        statusChipsEl.replaceChildren();\n        if (view !== \"list\") {\n            statusChipsEl.hidden = true;\n            return;\n        }\n        statusChipsEl.hidden = false;\n        for (const chip of filtered.chips) {\n            const node = button(chip.label + \" \" + String(chip.count), {\n                class: \"chip\",\n                \"data-filter\": chip.key,\n                \"aria-pressed\": String(filtered.statusFilter === chip.key),\n            }, () => {\n                if (statusFilter === chip.key)\n                    return;\n                statusFilter = chip.key;\n                renderWorkspace();\n            });\n            statusChipsEl.append(node);\n        }\n    }\n    function focusNoScroll(node) {\n        const focus = node && 'focus' in node ? node.focus : undefined;\n        if (typeof focus !== 'function')\n            return;\n        try {\n            Reflect.apply(focus, node, [{ preventScroll: true }]);\n        }\n        catch {\n            Reflect.apply(focus, node, []);\n        }\n    }\n    function focusInspector() {\n        cancelPendingRestore();\n        focusNoScroll(getInspectorTarget().querySelector(\".insp-title\"));\n    }\n    function selectInternal(ref, { jump = false, notify = false, fromInspector = false } = {}) {\n        const slice = byRef.get(ref);\n        if (!slice)\n            return false;\n        const planControlled = isPlanControlled();\n        const openOnlyControlled = isOpenOnlyControlled();\n        const canRevealMerged = !openOnlyControlled || (!fromInspector && jump);\n        const canSwitchPlan = !planControlled;\n        let needsRender = false;\n        if (slice.state === \"merged\") {\n            if (openOnly && canRevealMerged) {\n                openOnly = false;\n                needsRender = true;\n            }\n            if (!boardMergedExpanded && (!openOnly || canRevealMerged)) {\n                boardMergedExpanded = true;\n                needsRender = true;\n            }\n        }\n        if (planFilter !== \"all\" && slice.plan !== planFilter && canSwitchPlan) {\n            planFilter = slice.plan;\n            needsRender = true;\n        }\n        const hiddenByControlledFilter = (planFilter !== \"all\" && slice.plan !== planFilter)\n            || (openOnly && slice.state === \"merged\");\n        if (!hiddenByControlledFilter) {\n            if (statusFilter !== \"all\" && !matchesStatusFilter(slice, statusFilter)) {\n                statusFilter = \"all\";\n                needsRender = true;\n            }\n            if (searchQuery && !matchesSliceQuery(slice, searchQuery, planNames.get(slice.plan))) {\n                searchQuery = \"\";\n                searchInput.value = \"\";\n                syncSearchClear();\n                needsRender = true;\n            }\n        }\n        selected = ref;\n        if (needsRender) {\n            renderAll({ preserveFocus: !jump });\n        }\n        else {\n            applySelectionHighlights();\n            renderInspector();\n        }\n        if (notify && typeof currentOptions.onSelect === \"function\") {\n            currentOptions.onSelect(ref);\n        }\n        if (notify && !currentOptions.inspectorEl) {\n            openStandaloneSheet();\n        }\n        if (jump)\n            focusInspector();\n        return true;\n    }\n    function renderPlanHeader(planMeta) {\n        const hdr = make(\"div\", { class: \"plan-hdr\" });\n        hdr.append(make(\"strong\", {}, planMeta.title));\n        const prog = make(\"span\", { class: \"plan-prog\" });\n        prog.append(make(\"span\", {}, String(planMeta.merged) + \"/\" + String(planMeta.total) + \" merged\"));\n        if (planMeta.inProgress > 0) {\n            prog.append(make(\"span\", { class: \"plan-prog-active\" }, \"· \" + String(planMeta.inProgress) + \" in progress\"));\n        }\n        const bar = make(\"span\", { class: \"prog-bar\", \"aria-hidden\": \"true\" });\n        const fill = make(\"i\");\n        fill.style.setProperty(\"--w\", String(planMeta.pct) + \"%\");\n        bar.append(fill);\n        prog.append(bar);\n        hdr.append(prog);\n        return hdr;\n    }\n    function renderSliceRow(slice) {\n        const node = button(undefined, {\n            class: \"slice-row\",\n            \"data-ref\": slice.ref,\n            \"data-slice\": slice.ref,\n            \"data-state\": slice.state,\n            \"aria-pressed\": String(slice.ref === selected),\n            title: slice.title,\n        }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));\n        const textCol = make(\"span\", { class: \"slice-row-main\" });\n        textCol.append(make(\"span\", { class: \"ref\" }, slice.ref), make(\"span\", { class: \"stitle\" }, slice.title));\n        node.append(textCol, createTagNode(slice));\n        sliceNodes.set(slice.ref, node);\n        return node;\n    }\n    function renderBoardCard(slice, showTag = false) {\n        const node = button(undefined, {\n            class: \"card\",\n            \"data-ref\": slice.ref,\n            \"data-slice\": slice.ref,\n            \"data-state\": slice.state,\n            \"aria-pressed\": String(slice.ref === selected),\n            title: slice.title,\n        }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));\n        node.append(make(\"span\", { class: \"ref\" }, slice.ref), make(\"span\", { class: \"stitle\" }, slice.title));\n        if (showTag || slice.state === \"authorized\" || ARCHIVED_STATES.has(slice.state)) {\n            const tagRow = make(\"div\", { class: \"card-tags\" });\n            tagRow.append(createTagNode(slice));\n            node.append(tagRow);\n        }\n        sliceNodes.set(slice.ref, node);\n        return node;\n    }\n    function renderListView(filtered) {\n        const container = make(\"div\", { class: \"list-view\" });\n        const grouped = new Map();\n        for (const slice of filtered.slices) {\n            if (!grouped.has(slice.plan))\n                grouped.set(slice.plan, []);\n            grouped.get(slice.plan)?.push(slice);\n        }\n        for (const planMeta of planProgress.plans) {\n            const list = grouped.get(planMeta.name);\n            if (!list?.length)\n                continue;\n            const group = make(\"section\", { class: \"plan-group\" });\n            group.append(renderPlanHeader(planMeta));\n            for (const slice of list)\n                group.append(renderSliceRow(slice));\n            container.append(group);\n        }\n        if (!filtered.slices.length) {\n            const empty = make(\"div\", { class: \"slice-empty\", role: \"status\" });\n            if (openOnly && filtered.mergedCount > 0 && !searchQuery) {\n                empty.append(make(\"p\", { class: \"dim\" }, \"All \" + String(filtered.mergedCount) + \" slices in this view are merged.\"));\n                if (isOpenOnlyControlled()) {\n                    empty.append(make(\"p\", { class: \"dim\" }, \"Switch to Include merged above to view them.\"));\n                }\n                else {\n                    empty.append(button(\"Include merged (\" + String(filtered.mergedCount) + \")\", { class: \"slice-action-btn\" }, () => {\n                        openOnly = false;\n                        boardMergedExpanded = true;\n                        renderAll();\n                    }));\n                }\n            }\n            else {\n                empty.append(make(\"p\", { class: \"dim\" }, \"No slices match this filter.\"));\n            }\n            container.append(empty);\n        }\n        return container;\n    }\n    function renderBoardView() {\n        const model = groupBoardLanes(snapshot, {\n            planFilter,\n            openOnly,\n            query: searchQuery,\n            mergedExpanded: boardMergedExpanded,\n        });\n        const wrap = make(\"div\", { class: \"board-view\" });\n        const board = make(\"div\", {\n            class: model.lanes.length > 3 ? \"board has-archived\" : \"board\",\n        });\n        for (const lane of model.lanes) {\n            const section = make(\"section\", { class: \"lane\", \"data-lane\": lane.id, \"data-tone\": lane.tone });\n            const headerRow = make(\"div\", { class: \"lane-h\" });\n            headerRow.append(make(\"span\", { class: \"lane-title\" }, lane.label), make(\"span\", { class: \"lane-count\" }, String(lane.slices.length)));\n            const list = make(\"div\", { class: \"lane-list\", \"data-lane\": lane.id });\n            if (lane.slices.length) {\n                for (const slice of lane.slices)\n                    list.append(renderBoardCard(slice));\n            }\n            else {\n                list.append(make(\"span\", { class: \"lane-empty\" }, \"None\"));\n            }\n            section.append(headerRow, list);\n            board.append(section);\n        }\n        wrap.append(board);\n        if (model.merged.totalInPlan > 0) {\n            const bannerCount = searchQuery\n                ? String(model.merged.count) + \"/\" + String(model.merged.totalInPlan)\n                : String(model.merged.count);\n            const bannerText = model.merged.expanded\n                ? \"Merged (\" + bannerCount + \")\"\n                : \"Merged (\" + bannerCount + \") collapsed — keeps lanes & sticky inspector crisp\";\n            const toggleText = model.merged.expanded ? \"Hide merged ▾\" : \"Show merged ▸\";\n            const banner = button(undefined, {\n                class: \"merged-banner\",\n                \"aria-expanded\": String(model.merged.expanded),\n                \"data-toggle-merged\": \"1\",\n            }, () => {\n                boardMergedExpanded = !boardMergedExpanded;\n                renderWorkspace();\n            });\n            banner.append(make(\"span\", {}, bannerText), make(\"span\", { class: \"merged-toggle\" }, toggleText));\n            wrap.append(banner);\n            if (model.merged.expanded) {\n                const mergedSection = make(\"section\", {\n                    class: \"lane merged-lane\",\n                    \"data-lane\": \"merged\",\n                    \"data-tone\": \"sky\",\n                });\n                const mergedList = make(\"div\", { class: \"lane-list merged-grid\", \"data-lane\": \"merged\" });\n                if (model.merged.slices.length) {\n                    for (const slice of model.merged.slices)\n                        mergedList.append(renderBoardCard(slice, true));\n                }\n                else {\n                    mergedList.append(make(\"span\", { class: \"lane-empty\" }, \"No merged slices match this search.\"));\n                }\n                mergedSection.append(mergedList);\n                wrap.append(mergedSection);\n            }\n        }\n        return wrap;\n    }\n    function renderGraphNode(slice, externalDeps, isSearchMatch) {\n        const classes = [\"g-node\"];\n        if (slice.state === \"merged\")\n            classes.push(\"merged\");\n        if (isSearchMatch)\n            classes.push(\"search-match\");\n        const node = button(undefined, {\n            class: classes.join(\" \"),\n            \"data-ref\": slice.ref,\n            \"data-slice\": slice.ref,\n            \"data-state\": slice.state,\n            \"aria-pressed\": String(slice.ref === selected),\n            title: slice.title,\n        }, () => selectInternal(slice.ref, { jump: isNarrowViewport(), notify: true }));\n        node.append(make(\"span\", { class: \"ref\" }, slice.ref), make(\"span\", { class: \"stitle\" }, slice.title));\n        const metaRow = make(\"div\", { class: \"g-node-meta\" });\n        metaRow.append(createTagNode(slice));\n        if (externalDeps?.length) {\n            for (const ext of externalDeps) {\n                const badge = make(\"span\", {\n                    class: \"ext-badge \" + (ext.resolved ? \"ext-resolved\" : \"ext-waiting\"),\n                    title: \"External prerequisite: \" + ext.target + (ext.resolved ? \" (Merged)\" : \" (Waiting)\"),\n                }, \"↗ \" + ext.target);\n                metaRow.append(badge);\n            }\n        }\n        node.append(metaRow);\n        sliceNodes.set(slice.ref, node);\n        return node;\n    }\n    function drawGraphEdges(image, edges, positions, width, height) {\n        for (const edge of edges) {\n            const source = positions.get(edge.from);\n            const target = positions.get(edge.to);\n            if (!source || !target)\n                continue;\n            const start = source.x + width;\n            const y = source.y + height / 2;\n            const ahead = target.x > source.x;\n            const end = ahead ? target.x : target.x + width;\n            const targetY = target.y + height / 2;\n            const bend = ahead ? (start + end) / 2 : start + 30;\n            const endY = edge.from === edge.to ? targetY + 20 : targetY;\n            const tip = ahead ? end - 8 : end + 8;\n            const group = svgShape(\"g\", {\n                class: edge.resolved ? \"edge\" : \"edge waiting\",\n                \"data-edge\": edge.from + \"->\" + edge.to,\n            });\n            group.append(svgShape(\"path\", {\n                d: `M${String(start)} ${String(y)} C${String(bend)} ${String(y)} ${String(bend)} ${String(endY)} ${String(tip)} ${String(endY)}`,\n            }), svgShape(\"polygon\", {\n                points: `${String(end)},${String(endY)} ${String(tip)},${String(endY - 5)} ${String(tip)},${String(endY + 5)}`,\n            }));\n            image.append(group);\n            edgeNodes.push([edge, group]);\n        }\n    }\n    function renderGraphView() {\n        graphState = buildScopedGraph(snapshot, { planFilter, openOnly });\n        const wrap = make(\"div\", { class: \"graph-wrap\" });\n        const bar = make(\"div\", { class: \"graph-bar\" });\n        const scopeEl = make(\"span\", { class: \"graph-scope\" }, \"Scoped to: \");\n        scopeEl.append(make(\"strong\", {}, graphState.scopeLabel));\n        if (graphState.hiddenCompletedPlans > 0) {\n            scopeEl.append(make(\"span\", { class: \"graph-note\" }, \" · \" + countWord(graphState.hiddenCompletedPlans, \"completed plan\") + \" hidden\"));\n        }\n        const legend = make(\"span\", { class: \"graph-legend\" });\n        const mergedLeg = make(\"span\", { class: \"graph-legend-item\" });\n        mergedLeg.append(make(\"i\", { class: \"graph-leg-line\", \"aria-hidden\": \"true\" }), \"Merged prereq\");\n        const waitLeg = make(\"span\", { class: \"graph-legend-item\" });\n        waitLeg.append(make(\"i\", { class: \"graph-leg-line dash\", \"aria-hidden\": \"true\" }), \"Waiting\");\n        legend.append(mergedLeg, waitLeg);\n        bar.append(scopeEl, legend);\n        wrap.append(bar);\n        if (!graphState.slices.length) {\n            const empty = make(\"div\", { class: \"slice-empty\", role: \"status\" });\n            if (openOnly && snapshot.slices.length > 0) {\n                empty.append(make(\"p\", { class: \"dim\" }, \"No active plans to graph in Open-only mode.\"));\n                if (isOpenOnlyControlled()) {\n                    empty.append(make(\"p\", { class: \"dim\" }, \"Switch to Include merged above to view completed plans.\"));\n                }\n                else {\n                    empty.append(button(\"Include merged plans\", { class: \"slice-action-btn\" }, () => {\n                        openOnly = false;\n                        boardMergedExpanded = true;\n                        renderAll();\n                    }));\n                }\n            }\n            else {\n                empty.append(make(\"p\", { class: \"dim\" }, \"No slices in this plan scope.\"));\n            }\n            wrap.append(empty);\n            return wrap;\n        }\n        const hasQuery = Boolean(searchQuery.trim());\n        const matchingRefs = new Set(graphState.slices\n            .filter((slice) => matchesSliceQuery(slice, searchQuery, planNames.get(slice.plan)))\n            .map((slice) => slice.ref));\n        if (hasQuery) {\n            scopeEl.append(make(\"span\", { class: \"graph-note\" }, \" · \" + (matchingRefs.size ? countWord(matchingRefs.size, \"match\").replace(\"matchs\", \"matches\") : \"No matches\")));\n        }\n        if (graphState.columns.length) {\n            const hasExternal = graphState.externalDepsByRef.size > 0;\n            const width = 196;\n            const height = hasExternal ? 104 : 90;\n            const gapX = 52;\n            const gapY = 12;\n            const viewport = make(\"div\", {\n                class: \"viewport\",\n                tabindex: \"0\",\n                role: \"region\",\n                \"aria-label\": \"Dependency graph\",\n            });\n            const chart = make(\"div\", { class: \"graph\" });\n            const positions = new Map();\n            const rows = Math.max(...graphState.columns.map((col) => col.length));\n            chart.style.gridTemplateColumns = \"repeat(\" + String(graphState.columns.length) + \", \" + String(width) + \"px)\";\n            chart.style.gridAutoRows = String(height) + \"px\";\n            chart.style.gap = String(gapY) + \"px \" + String(gapX) + \"px\";\n            chart.style.paddingRight = String(gapX / 2) + \"px\";\n            const image = svgShape(\"svg\", {\n                class: \"graph-svg\",\n                width: graphState.columns.length * (width + gapX) - gapX / 2,\n                height: rows * (height + gapY) - gapY,\n                \"aria-hidden\": \"true\",\n            });\n            chart.append(image);\n            graphState.columns.forEach((column, colIdx) => {\n                column.forEach((ref, rowIdx) => {\n                    const slice = byRef.get(ref);\n                    if (!slice)\n                        return;\n                    const node = renderGraphNode(slice, graphState?.externalDepsByRef.get(ref), hasQuery && matchingRefs.has(ref));\n                    positions.set(ref, { x: colIdx * (width + gapX), y: rowIdx * (height + gapY) });\n                    node.style.gridArea = String(rowIdx + 1) + \" / \" + String(colIdx + 1);\n                    node.style.height = String(height) + \"px\";\n                    chart.append(node);\n                });\n            });\n            drawGraphEdges(image, graphState.edges, positions, width, height);\n            viewport.append(chart);\n            wrap.append(viewport);\n        }\n        if (graphState.independent.length) {\n            const indHeading = make(\"h3\", { class: \"graph-foot\" }, graphState.columns.length ? \"Independent slices\" : \"Slices in scope (no intra-plan dependencies)\");\n            const grid = make(\"div\", { class: \"independent\" });\n            for (const ref of graphState.independent) {\n                const slice = byRef.get(ref);\n                if (!slice)\n                    continue;\n                grid.append(renderGraphNode(slice, graphState.externalDepsByRef.get(ref), hasQuery && matchingRefs.has(ref)));\n            }\n            wrap.append(indHeading, grid);\n        }\n        return wrap;\n    }\n    function applySelectionHighlights() {\n        for (const [ref, node] of sliceNodes) {\n            node.setAttribute(\"aria-pressed\", String(ref === selected));\n        }\n        if (view !== \"graph\" || !graphState)\n            return;\n        const hasConnectedSelection = Boolean(selected && graphState.connected.has(selected));\n        const hasQuery = Boolean(searchQuery.trim());\n        const chain = hasConnectedSelection\n            ? computeDependencyChain(graphState.edges, selected)\n            : null;\n        for (const [ref, node] of sliceNodes) {\n            if (chain) {\n                const inChain = chain.chain.has(ref);\n                node.classList.toggle(\"chain-upstream\", chain.upstream.has(ref));\n                node.classList.toggle(\"chain-downstream\", chain.downstream.has(ref));\n                node.classList.toggle(\"dimmed\", !inChain);\n            }\n            else {\n                node.classList.remove(\"chain-upstream\", \"chain-downstream\");\n                if (hasQuery) {\n                    node.classList.toggle(\"dimmed\", !node.classList.contains(\"search-match\"));\n                }\n                else {\n                    node.classList.remove(\"dimmed\");\n                }\n            }\n        }\n        for (const [edge, group] of edgeNodes) {\n            const key = edge.from + \"->\" + edge.to;\n            if (chain) {\n                const related = chain.edges.has(key);\n                group.classList.toggle(\"related\", related);\n                group.classList.toggle(\"dimmed\", !related);\n            }\n            else {\n                group.classList.remove(\"related\", \"dimmed\");\n            }\n        }\n    }\n    function addFact(facts, label, value) {\n        const row = make(\"div\", { class: \"fact-row\" });\n        const dt = make(\"dt\", {}, label);\n        const dd = make(\"dd\");\n        if (value !== null)\n            dd.append(value);\n        row.append(dt, dd);\n        facts.append(row);\n    }\n    function renderFactList(values, renderItem) {\n        if (!values.length)\n            return make(\"span\", { class: \"fact-none\" }, \"None\");\n        const list = make(\"ul\", { class: \"fact-list\" });\n        for (const value of values) {\n            const item = make(\"li\", { class: \"fact-item\" });\n            renderItem(item, value);\n            list.append(item);\n        }\n        return list;\n    }\n    function refButton(ref, currentPlan, section = \"\") {\n        const target = byRef.get(ref);\n        const label = target ? ref + \" · \" + target.title : ref;\n        const node = button(label, {\n            class: \"insp-link\",\n            \"data-insp-ref\": ref,\n            \"data-insp-section\": section || undefined,\n        }, () => selectInternal(ref, { jump: true, notify: true, fromInspector: true }));\n        if (target && currentPlan && target.plan !== currentPlan) {\n            node.setAttribute(\"data-cross-plan\", target.plan);\n        }\n        return node;\n    }\n    function renderInspector() {\n        const target = getInspectorTarget();\n        const slice = selected ? byRef.get(selected) : null;\n        if (!slice) {\n            const emptyHead = make(\"div\", { class: \"insp-head\" });\n            emptyHead.append(make(\"span\", {}, \"Slice\"), make(\"span\", { class: \"sticky-tag\" }, \"Sticky\"));\n            target.replaceChildren(emptyHead, make(\"p\", { class: \"insp-desc\" }, \"No slices available in this project.\"));\n            return;\n        }\n        const wrapper = make(\"div\", { class: \"slice-insp\", \"data-state\": slice.state });\n        const head = make(\"div\", { class: \"insp-head\" });\n        head.append(make(\"span\", {}, slice.ref), make(\"span\", { class: \"sticky-tag\" }, \"Sticky\"));\n        const titleNode = make(\"h4\", { class: \"insp-title\", tabindex: \"-1\" }, slice.title);\n        const planTitle = nonempty(planNames.get(slice.plan)) ?? slice.plan;\n        const statusRow = make(\"div\", { class: \"slice-insp-meta\" });\n        statusRow.append(createTagNode(slice), make(\"span\", { class: \"slice-insp-plan\" }, planTitle));\n        wrapper.append(head, titleNode, statusRow);\n        const hiddenByPlan = planFilter !== \"all\" && slice.plan !== planFilter;\n        const hiddenByOpenOnly = openOnly && slice.state === \"merged\" && (view === \"list\"\n            || (view === \"board\" && !boardMergedExpanded)\n            || (view === \"graph\" && (!graphState?.scopedSet.has(slice.ref))));\n        let filterNote = \"\";\n        if (hiddenByPlan && hiddenByOpenOnly) {\n            filterNote = \"In plan \" + planTitle + \" and hidden by current Open only filter (switch Plan and scope filters to view in list/board/graph)\";\n        }\n        else if (hiddenByPlan) {\n            filterNote = \"In plan \" + planTitle + \" (switch Plan filter to view in list/board/graph)\";\n        }\n        else if (hiddenByOpenOnly) {\n            filterNote = \"Hidden by current Open only filter\";\n        }\n        if (filterNote) {\n            wrapper.append(make(\"p\", { class: \"slice-insp-note\", role: \"status\" }, filterNote));\n        }\n        if (slice.summary) {\n            wrapper.append(make(\"p\", { class: \"insp-desc\" }, slice.summary));\n        }\n        const facts = make(\"dl\", { class: \"facts slice-facts\" });\n        addFact(facts, \"Status\", STATE_LABELS.get(slice.state) ?? slice.state);\n        if (slice.state === \"authorized\") {\n            addFact(facts, \"Readiness\", make(\"span\", { class: slice.ready ? \"ready\" : \"waiting\" }, slice.ready ? \"Ready to build\" : \"Blocked\"));\n        }\n        if (slice.authorizedOn)\n            addFact(facts, \"Authorized\", slice.authorizedOn);\n        if (slice.gates)\n            addFact(facts, \"Gates\", slice.gates);\n        if (slice.merge)\n            addFact(facts, \"Merge\", slice.merge);\n        const planValue = slice.planUrl\n            ? externalLink(slice.planUrl, \"Open plan section\")\n            : (slice.path ? slice.path + (slice.anchor ? \"#\" + slice.anchor : \"\") : slice.plan);\n        addFact(facts, \"Plan\", planValue);\n        if (slice.prs.length) {\n            addFact(facts, \"Delivered in\", renderFactList(slice.prs, (item, pr) => {\n                const label = \"PR #\" + String(pr.number);\n                item.append(pr.url ? externalLink(pr.url, label) : label);\n            }));\n        }\n        if (cycleByRef.has(slice.ref)) {\n            addFact(facts, \"Cycle\", renderFactList(cycleByRef.get(slice.ref) ?? [], (item, ref) => {\n                item.append(refButton(ref, slice.plan, \"cycle\"));\n            }));\n        }\n        addFact(facts, \"Depends on\", renderFactList(slice.dependsOn, (item, dependency) => {\n            if (!dependency.target) {\n                item.append(make(\"span\", {}, dependency.text || \"Unresolved\"), make(\"span\", { class: \"fact-status waiting\" }, \"Unresolved\"));\n            }\n            else {\n                item.append(refButton(dependency.target, slice.plan, \"depends\"), make(\"span\", { class: \"fact-status \" + (dependency.resolved ? \"ready\" : \"waiting\") }, dependency.resolved ? \"Merged\" : \"Waiting\"));\n            }\n        }));\n        const depsOut = dependents.get(slice.ref) ?? [];\n        addFact(facts, \"Dependents\", renderFactList(depsOut, (item, edge) => {\n            item.append(refButton(edge.to, slice.plan, \"dependents\"));\n        }));\n        wrapper.append(facts);\n        target.replaceChildren(wrapper);\n    }\n    function isNodeInside(container, target) {\n        if (!container || !target)\n            return false;\n        if (typeof container.contains === \"function\")\n            return container.contains(target);\n        let cursor = target;\n        while (cursor) {\n            if (cursor === container)\n                return true;\n            cursor = cursor.parentNode;\n        }\n        return false;\n    }\n    function canRestoreFocus() {\n        const active = doc.activeElement;\n        if (!active)\n            return true;\n        if (active === doc.body || active === doc.documentElement)\n            return true;\n        return isNodeInside(root, active) || isNodeInside(getInspectorTarget(), active);\n    }\n    function captureFocus() {\n        const active = doc.activeElement;\n        if (!active)\n            return null;\n        const inspTarget = getInspectorTarget();\n        const inRoot = isNodeInside(root, active);\n        const inInspector = isNodeInside(inspTarget, active);\n        if (!inRoot && !inInspector)\n            return null;\n        if (active === searchInput) {\n            return {\n                kind: \"search\",\n                start: Number.isInteger(searchInput.selectionStart) ? searchInput.selectionStart : null,\n                end: Number.isInteger(searchInput.selectionEnd) ? searchInput.selectionEnd : null,\n            };\n        }\n        if (active === planSelect)\n            return { kind: \"plan-select\" };\n        if (active === searchClearBtn)\n            return { kind: \"search-clear\" };\n        const filterKey = active.getAttribute(\"data-filter\");\n        if (filterKey)\n            return { kind: \"status-chip\", key: filterKey };\n        const scopeKey = active.getAttribute(\"data-scope\");\n        if (scopeKey)\n            return { kind: \"scope-chip\", key: scopeKey };\n        const modeKey = active.getAttribute(\"data-mode\");\n        if (modeKey)\n            return { kind: \"mode-btn\", key: modeKey };\n        if (active.getAttribute(\"data-toggle-merged\"))\n            return { kind: \"merged-banner\" };\n        const ref = active.getAttribute(\"data-ref\");\n        if (ref)\n            return { kind: \"slice-node\", ref, view };\n        if (inInspector) {\n            const inspRef = active.getAttribute(\"data-insp-ref\");\n            if (inspRef) {\n                return {\n                    kind: \"insp-link\",\n                    ref: inspRef,\n                    section: active.getAttribute(\"data-insp-section\") ?? \"\",\n                };\n            }\n            if (active.classList.contains(\"insp-title\"))\n                return { kind: \"insp-title\" };\n        }\n        return null;\n    }\n    function captureUiState(preserveFocus = true) {\n        const laneScroll = new Map();\n        for (const laneList of workspace.querySelectorAll(\".lane-list\")) {\n            const id = laneList.getAttribute(\"data-lane\");\n            if (id)\n                laneScroll.set(id, laneList.scrollTop || 0);\n        }\n        const viewport = workspace.querySelector(\".viewport\");\n        const graphScroll = viewport\n            ? { left: viewport.scrollLeft || 0, top: viewport.scrollTop || 0 }\n            : null;\n        return {\n            laneScroll,\n            graphScroll,\n            focus: preserveFocus ? captureFocus() : null,\n        };\n    }\n    function restoreScrollPositions({ laneScroll, graphScroll }) {\n        if (laneScroll.size) {\n            for (const laneList of workspace.querySelectorAll(\".lane-list\")) {\n                const id = laneList.getAttribute(\"data-lane\");\n                if (id && laneScroll.has(id))\n                    laneList.scrollTop = laneScroll.get(id) ?? 0;\n            }\n        }\n        if (graphScroll) {\n            const viewport = workspace.querySelector(\".viewport\");\n            if (viewport) {\n                viewport.scrollLeft = graphScroll.left;\n                viewport.scrollTop = graphScroll.top;\n            }\n        }\n    }\n    function findFocusTarget(focusInfo) {\n        if (!focusInfo)\n            return null;\n        if (focusInfo.kind === \"search\")\n            return searchInput;\n        if (focusInfo.kind === \"plan-select\")\n            return planWrap.hidden ? null : planSelect;\n        if (focusInfo.kind === \"search-clear\")\n            return searchClearBtn.hidden ? null : searchClearBtn;\n        if (focusInfo.kind === \"status-chip\") {\n            return [...statusChipsEl.children].find((node) => node.getAttribute(\"data-filter\") === focusInfo.key) ?? null;\n        }\n        if (focusInfo.kind === \"scope-chip\") {\n            return standaloneScope.hidden\n                ? null\n                : ([...standaloneScope.children].find((node) => node.getAttribute(\"data-scope\") === focusInfo.key) ?? null);\n        }\n        if (focusInfo.kind === \"mode-btn\") {\n            return [...modes.children].find((node) => node.getAttribute(\"data-mode\") === focusInfo.key) ?? null;\n        }\n        if (focusInfo.kind === \"merged-banner\") {\n            return workspace.querySelector(\".merged-banner\") ?? null;\n        }\n        if (focusInfo.kind === \"slice-node\") {\n            return focusInfo.view === view ? (sliceNodes.get(focusInfo.ref) ?? null) : null;\n        }\n        const inspTarget = getInspectorTarget();\n        if (focusInfo.kind === \"insp-link\") {\n            const links = [...inspTarget.querySelectorAll(\".insp-link\")];\n            return links.find((node) => (node.getAttribute(\"data-insp-ref\") === focusInfo.ref\n                && (!focusInfo.section || node.getAttribute(\"data-insp-section\") === focusInfo.section))) ?? links.find((node) => node.getAttribute(\"data-insp-ref\") === focusInfo.ref) ?? null;\n        }\n        return inspTarget.querySelector(\".insp-title\");\n    }\n    function restoreFocus(focusInfo) {\n        if (!focusInfo || !canRestoreFocus())\n            return;\n        const target = findFocusTarget(focusInfo);\n        if (!target)\n            return;\n        focusNoScroll(target);\n        if (focusInfo.kind === \"search\"\n            && target === searchInput\n            && typeof searchInput.setSelectionRange === \"function\"\n            && focusInfo.start !== null\n            && focusInfo.end !== null) {\n            try {\n                searchInput.setSelectionRange(focusInfo.start, focusInfo.end);\n            }\n            catch {\n                // Ignore selection range errors on non-selectable inputs.\n            }\n        }\n    }\n    function applyRestoredState(saved) {\n        restoreScrollPositions(saved);\n        restoreFocus(saved.focus);\n    }\n    function scheduleDeferredRestore(saved) {\n        cancelPendingRestore();\n        const token = restoreToken;\n        const hasScroll = (saved.graphScroll !== null && (saved.graphScroll.left > 0 || saved.graphScroll.top > 0))\n            || [...saved.laneScroll.values()].some((value) => value > 0);\n        if (!saved.focus && !hasScroll)\n            return;\n        const run = () => {\n            if (token !== restoreToken || !root.isConnected)\n                return;\n            applyRestoredState(saved);\n        };\n        if (typeof globalThis.queueMicrotask === \"function\") {\n            globalThis.queueMicrotask(run);\n        }\n        else {\n            void Promise.resolve().then(run);\n        }\n        if (typeof globalThis.requestAnimationFrame === \"function\") {\n            pendingRafId = globalThis.requestAnimationFrame(() => {\n                pendingRafId = null;\n                run();\n            });\n        }\n    }\n    function renderWorkspace({ saved, preserveFocus = true } = {}) {\n        const uiState = saved ?? captureUiState(preserveFocus);\n        sliceNodes = new Map();\n        edgeNodes = [];\n        graphState = null;\n        if (!snapshot.slices.length) {\n            statusChipsEl.replaceChildren();\n            statusChipsEl.hidden = true;\n            workspace.replaceChildren(make(\"p\", { class: \"panel dim\", role: \"status\" }, \"No slices in this project.\"));\n            renderInspector();\n            applyRestoredState(uiState);\n            scheduleDeferredRestore(uiState);\n            return;\n        }\n        const filtered = filterSlices(snapshot, {\n            planFilter,\n            openOnly,\n            statusFilter,\n            query: searchQuery,\n        });\n        renderStatusChips(filtered);\n        if (!selected || !byRef.has(selected)) {\n            selected = pickDefaultSelection();\n        }\n        let surface;\n        if (view === \"board\")\n            surface = renderBoardView();\n        else if (view === \"graph\")\n            surface = renderGraphView();\n        else\n            surface = renderListView(filtered);\n        workspace.replaceChildren(surface);\n        applySelectionHighlights();\n        renderInspector();\n        applyRestoredState(uiState);\n        scheduleDeferredRestore(uiState);\n    }\n    function renderAll({ preserveFocus = true } = {}) {\n        const saved = captureUiState(preserveFocus);\n        syncLayoutChrome();\n        renderHeader();\n        renderNotices();\n        renderWorkspace({ saved, preserveFocus });\n    }\n    function update(nextSnapshot, nextOptions) {\n        if (nextOptions && typeof nextOptions === \"object\") {\n            currentOptions = { ...currentOptions, ...nextOptions };\n            if (typeof nextOptions.planFilter === \"string\") {\n                planFilter = nextOptions.planFilter || \"all\";\n            }\n            if (typeof nextOptions.openOnly === \"boolean\") {\n                const openOnlyChanged = nextOptions.openOnly !== lastOptionOpenOnly;\n                openOnly = nextOptions.openOnly;\n                lastOptionOpenOnly = nextOptions.openOnly;\n                if (openOnlyChanged) {\n                    boardMergedExpanded = !openOnly;\n                }\n                if (openOnly && statusFilter === \"merged\")\n                    statusFilter = \"all\";\n            }\n        }\n        if (nextSnapshot !== undefined) {\n            reindexSnapshot(nextSnapshot);\n        }\n        if (planFilter !== \"all\" && !planNames.has(planFilter)) {\n            planFilter = \"all\";\n        }\n        if (selected && !byRef.has(selected)) {\n            selected = pickDefaultSelection();\n        }\n        renderAll();\n    }\n    function setView(mode) {\n        const next = normalizeViewMode(mode);\n        if (!next || next === view)\n            return false;\n        view = next;\n        renderAll();\n        return true;\n    }\n    function select(ref, jump = false) {\n        return selectInternal(ref, { jump, notify: false, fromInspector: false });\n    }\n    renderAll();\n    return {\n        update,\n        select,\n        setView,\n        renderInspector,\n    };\n}\n";

// shared/inbox.ts
const idSchema = uuid();
const optionSchema = object({
	id: lineSchema(40),
	label: lineSchema(120),
	effect: textSchema(400).nullable(),
	suggested: boolean()
});
const questionTextSchema = object({
	text: textSchema(500),
	detail: textSchema(2e3).nullable(),
	options: array(optionSchema).max(6).refine((options) => new Set(options.map(({ id }) => id)).size === options.length, "Give each option its own id."),
	allowText: boolean()
});
const questionSchema = object({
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
const replyBodySchema = object({
	option: lineSchema(40).nullable(),
	note: textSchema(4e3).nullable()
}).refine(({ option, note }) => option !== null || note !== null, "Choose an option or write a note.");
const replyTargetSchema = discriminatedUnion("kind", [object({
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
const outdatedReasonSchema = _enum([
	"question-changed",
	"answered-in-chat",
	"withdrawn",
	"dismissed",
	"paragraph-changed",
	"version-gone"
]);
const replySchema = object({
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
const inboxSectionSchema = object({
	questions: array(questionSchema),
	replies: array(replySchema),
	readPlans: array(planReadSchema)
});
const CLOSED_BY_PERSON = "Closed by you";
const NO_RESULT_AFTER = 72e5;
function hasNoResult({ state, pickedUpAt }, now) {
	return state === "picked-up" && pickedUpAt !== null && now - Date.parse(pickedUpAt) > NO_RESULT_AFTER;
}
const paragraphPlaceSchema = strictObject({
	kind: literal("paragraph"),
	projectId: hashSchema,
	plan: planNameSchema,
	source: planSourceSchema,
	paragraph: paragraphSchema
});
const sendRequestSchema = strictObject({
	id: idSchema,
	target: discriminatedUnion("kind", [strictObject({
		kind: literal("question"),
		questionId: idSchema,
		revision: int().positive()
	}), paragraphPlaceSchema]),
	body: replyBodySchema
});
const editRequestSchema = strictObject({
	id: idSchema,
	version: int().positive(),
	body: replyBodySchema
});
const closeRequestSchema = strictObject({ id: idSchema });
const dismissRequestSchema = strictObject({ questionId: idSchema });
const readRequestSchema = planReadSchema.omit({ readAt: true }).strict();
const inboxRefusalSchema = _enum([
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

// shared/plan-detail.ts
const PLAN_DETAIL_PATH = "/api/receiver/plan-detail/v1";
const PLAN_DETAIL_EVENTS = "application/vnd.upshot.plan-detail-events+json";
const PLAN_DETAIL_STATUS = "application/vnd.upshot.plan-detail-status+json";
const DETAIL_SETTINGS_PATH = "/api/settings/machines/plan-detail";
const detailPermission = strictObject({
	enabled: boolean(),
	revision: int().positive()
});
const defaultDetail = {
	enabled: true,
	revision: 1
};
const detailSettings = strictObject({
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
const detailChange = strictObject({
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
const excerpt = (max) => strictObject({
	text: string().max(max * 2).refine((value) => safeExcerpt(value) && Array.from(value).length <= max),
	quality: _enum([
		"full",
		"shortened",
		"partial",
		"omitted"
	])
}).refine((row) => row.quality === "omitted" ? !row.text : row.quality === "full" || !!row.text);
const plan = summaryPlans.element;
const slice = plan.shape.slices.element.extend({
	title: excerpt(160),
	summary: excerpt(480),
	merge: planSliceSchema.shape.merge,
	gated: boolean(),
	ready: boolean(),
	waits: countSchema,
	targets: array(tuple([int().min(0).max(511), boolean()])).max(512)
});
const detailPlans = array(plan.extend({
	title: excerpt(160),
	slices: array(slice).max(512)
})).max(128).refine((plans) => {
	const slices = plans.flatMap((row) => row.slices);
	return slices.length <= 512 && new Set(plans.map((row) => row.key)).size === plans.length && plans.every((row) => new Set(row.slices.map((one) => one.id)).size === row.slices.length) && slices.every((row) => new Set(row.targets.map(([n]) => n)).size === row.targets.length && row.targets.every(([n]) => n < slices.length));
});
const detailSelection = strictObject({
	project: hashSchema,
	revision: uuid()
});
const entry = strictObject({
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
const detailIndex = strictObject({
	now: countSchema,
	projects: array(entry)
});
const detailCopy = strictObject({
	now: countSchema,
	project: entry,
	plans: detailPlans
});

// shared/snapshot-consent.ts
const SNAPSHOT_DISCLOSURE = 1;
const SNAPSHOT_VIEWER_LIMIT = 32;
const sourceConsentPath = "/api/settings/machines/snapshots";
const receiverConsentPath = "/api/receiver-admin/machines/snapshots";
const snapshotFeed = _enum([
	"plans",
	"questions",
	"quota"
]);
const questionOverflow = _enum(["question-limit", "byte-limit"]);
const snapshotWindow = string().regex(/^[a-zA-Z0-9_.-]{1,48}$/);
const snapshotDisclosures = {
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
const quota = {
	pool: hashSchema,
	window: snapshotWindow
};
const project$1 = {
	grant: uuid(),
	project: hashSchema,
	senderGeneration: uuid(),
	receiverGeneration: uuid()
};
const snapshotOfferTarget = discriminatedUnion("feed", [
	strictObject({
		feed: literal("plans"),
		...project$1,
		summaryRevision: int().positive()
	}),
	strictObject({
		feed: literal("questions"),
		...project$1
	}),
	strictObject({
		feed: literal("quota"),
		...quota
	})
]);
const snapshotOffer = strictObject({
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
const viewer = strictObject({
	id: hashSchema,
	name: lineSchema(60)
});
const unique = (rows) => new Set(rows).size === rows.length;
const viewerIds = array(hashSchema).min(1).max(32).refine(unique);
const snapshotSelection = strictObject({
	scope: snapshotScope,
	viewers: array(viewer).min(1).max(32).refine((rows) => unique(rows.map((row) => row.id)))
});
const snapshotWithdrawal = strictObject({
	offer: snapshotOffer,
	token: uuid()
});
const revision$1 = { revision: hashSchema };
const review = {
	...revision$1,
	disclosureVersion: literal(1)
};
const snapshotRevoke = strictObject({
	action: literal("withdraw"),
	id: uuid(),
	...revision$1
});
const snapshotOwnerAction = discriminatedUnion("action", [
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
const snapshotOwnerSettings = strictObject({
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

// shared/companion-changes.ts
const COMPANION_CHANGES = "/api/receiver/companion-changes/v1";
const CHANGE_AGE = 864e5;
const CHANGE_PAGE = 24;
const state = _enum([
	"pending",
	"passed",
	"failed",
	"other"
]);
const changeRef = string().max(193).regex(activitySliceRef);
const change = discriminatedUnion("kind", [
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
const changeRead = strictObject({
	project: hashSchema,
	cursor: uuid().nullable()
});
const changePage = strictObject({
	cursor: uuid(),
	gap: boolean(),
	partial: boolean(),
	more: boolean(),
	rows: array(change).max(24)
});

// shared/receiver-admin.ts
const receiverMachinesPath = "/api/receiver-admin/machines";
const receiverViewersPath = "/api/receiver-admin/viewers";
const receiverTicketPath = "/api/receiver-admin/sign-in";
const receiverSessionPath = "/api/receiver-admin/session";
const receiverSignIn = signInSchema.extend({ run: uuid() }).strict();
const receiverTicket = strictObject({ ticket: randomTextSchema });
const receiverHeartbeat = 3e3;
const revision = { revision: hashSchema };
const senders = array(hashSchema).min(1).max(32);
const project = { project: hashSchema };
const receiverMachineAction = discriminatedUnion("action", [
	strictObject({
		action: literal("invite"),
		label: machineLabel,
		...revision
	}),
	strictObject({
		action: literal("invite-cancel"),
		invitation: uuid()
	}),
	strictObject({
		action: literal("revoke"),
		id: union([hashSchema, uuid()]),
		...revision
	}),
	strictObject({
		action: literal("project-add"),
		label: machineLabel,
		fingerprint: hashSchema,
		senders,
		...revision
	}),
	strictObject({
		action: literal("project-expect"),
		id: hashSchema,
		senders,
		...revision
	}),
	strictObject({
		action: literal("project-remove"),
		id: hashSchema,
		...revision
	}),
	strictObject({
		action: literal("approve"),
		grant: uuid(),
		...project,
		fingerprint: hashSchema,
		consentVersion: literal(1),
		...revision
	}),
	strictObject({
		action: literal("summary-select"),
		grant: uuid(),
		...project,
		previous: uuid().nullable(),
		consentVersion: literal(1),
		...revision
	}),
	strictObject({
		action: literal("summary-revoke"),
		...project,
		previous: uuid(),
		...revision
	})
]);
const receiverViewerAction = discriminatedUnion("action", [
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
const invitation = strictObject({
	id: uuid(),
	expiresAt: countSchema
});
const receiverMachines = strictObject({
	...revision,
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
const receiverViewers = strictObject({
	address: string().nullable(),
	revision: countSchema,
	expiresAt: countSchema.nullable(),
	viewers: devicesSectionSchema.shape.devices
});
const receiverMachineResult = strictObject({
	code: machineCode.optional(),
	invitation: invitation.optional()
});
const receiverViewerResult = strictObject({
	code: string().optional(),
	revision: countSchema.optional(),
	expiresAt: countSchema.optional()
});

// shared/alerts.ts
const ALERT_PATH = "/api/alerts";
const hour = string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const quietHours = strictObject({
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
const endpoint = /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm|wp)\/send\/|updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/|web\.push\.apple\.com\/Q)[A-Za-z0-9_:=.-]{1,1800}$/;
const publicKey = string().regex(/^B[A-Za-z0-9_-]{86}$/);
const subscription = strictObject({
	endpoint: string().max(2048).regex(endpoint).refine((value) => !/\/\.{1,2}$/.test(value)),
	expirationTime: number().positive().nullable(),
	keys: strictObject({
		auth: string().regex(/^[A-Za-z0-9_-]{22}$/),
		p256dh: publicKey
	})
});
const alertChange = discriminatedUnion("action", [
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
const alertRequest = union([alertChange, strictObject({
	action: literal("resolve"),
	ref: uuid()
})]);
const alertSettings = strictObject({
	publicKey,
	status: _enum([
		"off",
		"enabled",
		"expired"
	]),
	quiet: quietHours.nullable()
});
const alertTarget = strictObject({
	id: uuid(),
	project: hashSchema,
	revision: int(),
	state: _enum([
		"open",
		"stale",
		"resolved"
	])
}).nullable();

// shared/sections.ts
const envelope = {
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
const sectionSchema = union([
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
function maySee(audience, name) {
	return audience === "pc" || name !== "devices";
}
const streamEventSchema = discriminatedUnion("event", [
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

// shared/insights.ts
const shareSchema = number().min(0).max(1);
const candidateSchema = object({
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
const learningGroupSchema = object({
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
const learningSchema = object({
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
const filterSchema = record(string(), string());
const costSchema = object({
	amount: number(),
	currency: string()
});
const rules = {
	strategy: string().nullable(),
	pin: filterSchema.nullable(),
	allow: array(filterSchema),
	prefer: array(filterSchema)
};
const limitsSchema = object({
	allowMetered: boolean().nullable(),
	maxCost: costSchema.nullable()
});
const layerSchema = object({
	...rules,
	limits: limitsSchema,
	override: object({
		...rules,
		expiresAt: timeSchema
	}).nullable()
});
const fileSchema = object({
	layer: layerSchema.nullable(),
	problem: string().nullable()
});
const policySchema = object({
	personal: fileSchema,
	projects: array(object({
		id: string(),
		name: string(),
		...fileSchema.shape,
		limits: limitsSchema,
		hasTwoCurrencies: boolean()
	}))
});
const profileSchema = object({
	host: string(),
	provider: providerSchema,
	family: string(),
	role: string(),
	quality: number(),
	isDefault: boolean()
});
const insightsSchema = object({
	learning: learningSchema,
	policy: policySchema,
	profiles: array(profileSchema)
});

// shared/startup.ts
const startupSchema = object({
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
const startupChangeSchema = strictObject({ login: _enum(["on", "off"]) });

export { hasNoResult as $, WORKSPACE_PATH as $n, summaryDisclosure as $r, generalChangeSchema as $t, snapshotOwnerAction as A, proofText as An, checkView as Ar, ANTIGRAVITY_GROUPS as At, detailChange as B, historyCopy as Bn, sampleHealthSchema as Br, routeAssignments as Bt, changeRead as C, buildInfoSchema as Ci, SERVER_STOPPING as Cn, actionRequest as Cr, loadRoutingPreferences as Ct, snapshotDestination as D, problemSchema as Dn, OPEN_FOR as Dr, projectPreferencesPath as Dt, receiverConsentPath as E, TICKET_NAME as En, CHECKS_PATH as Er, personalPreferencesPath as Et, DETAIL_SETTINGS_PATH as F, HISTORY_AGE as Fn, activityPlanSchema as Fr, claudeRoutingEvidence as Ft, detailSelection as G, historySelection as Gn, projectSectionSchema as Gr, sameDispatchedModel as Gt, detailIndex as H, historyIndex as Hn, milestoneSchema as Hr, EFFORT_SUFFIXES as Ht, PLAN_DETAIL_EVENTS as I, HISTORY_DETAILS as In, activityReportSchema as Ir, codexRoutingEvidence as It, safeExcerpt as J, packHistory as Jn, sliceSchema as Jr, interpretCapacity as Jt, detailSettings as K, historySettingChange as Kn, receiverActivityCoverage as Kr, capacityEvidence as Kt, PLAN_DETAIL_PATH as L, HISTORY_PATH as Ln, activitySliceRef as Lr, codexBuckets as Lt, snapshotWindow as M, sessionSchema as Mn, pull as Mr, antigravityGroupFor as Mt, snapshotWithdrawal as N, signInRequestSchema as Nn, pulls as Nr, antigravityQuestionGroups as Nt, snapshotDisclosures as O, proofRequestSchema as On, checkSelection as Or, readRoutingPreferences as Ot, sourceConsentPath as P, DEFAULT_HISTORY_PERMISSION as Pn, summarizeChecks as Pr, antigravityRoutingEvidence as Pt, editRequestSchema as Q, SNAPSHOT_SKEW as Qn, SUMMARY_LIFETIME as Qr, DEFAULT_GENERAL as Qt, PLAN_DETAIL_STATUS as R, HISTORY_SETTINGS_PATH as Rn, legacyActivitySliceRef as Rr, codexCapacity as Rt, changePage as S, isRunning as Si, windowName as Sn, actionHandoff as Sr, PROJECT_PREFERENCES_FILE as St, narrowerAudience as T, SIGNED_OUT as Tn, isCurrentMemberBlocker as Tr, parseRoutingPreferences as Tt, detailPermission as U, historyPermission as Un, overviewOf as Ur, modelRevision as Ut, detailCopy as V, historyEvidence as Vn, graphSchema as Vr, selectAssignment as Vt, detailPlans as W, historyResult as Wn, planSchema as Wr, openLearningStore as Wt, closeRequestSchema as X, QUESTION_COVERAGE as Xn, taskSchema as Xr, pairRequest as Xt, CLOSED_BY_PERSON as Y, QUESTION_ACTIONS as Yn, sourcesSchema as Yr, devicesSectionSchema as Yt, dismissRequestSchema as Z, SNAPSHOT_BYTES as Zn, worktreeSchema as Zr, phoneStatus as Zt, receiverTicketPath as _, sliceRefSchema as _i, quotaSectionSchema as _n, machineSettingsPath as _r, PROFILES as _t, learningGroupSchema as a, planContentSchema as ai, readingRemovalSchema as an, snapshotDeadline as ar, sendRequestSchema as at, CHANGE_AGE as b, tokenSchema as bi, readerProviderSchema as bn, ACTION_MAX_AGE_MS as br, modelFamily as bt, ALERT_PATH as c, planSliceSchema as ci, routingCheckSchema as cn, snapshotViewKey as cr, statusSlices as ct, subscription as d, countSchema as di, READER_PROVIDERS as dn, workspaceViewerView as dr, sliceFields as dt, summarySnapshot as ei, generalSchema as en, actionPublication as er, optionSchema as et, receiverHeartbeat as f, executionEnvironmentSchema as fi, describeReaderProblem as fn, machineAction as fr, openOwnershipLedger as ft, receiverTicket as g, providerSchema as gi, quotaReaderSchema as gn, machineOrigin as gr, MODEL_PROVIDERS as gt, receiverSessionPath as h, planNameSchema as hi, quotaPoolSchema as hn, machineMode as hr, ownershipReleaseDigest as ht, insightsSchema as i, plainText$1 as ii, readingChangeSchema as in, reportedAction as ir, replySchema as it, snapshotSelection as j, randomTextSchema as jn, observation as jr, allowanceCost as jt, snapshotOffer as k, proofSchema as kn, checkSummaries as kr, runLearning as kt, alertRequest as l, planStateSchema as li, routingClearSchema as ln, workspaceQuestion as lr, checkPlanDocs as lt, receiverMachinesPath as m, lineSchema as mi, enableReaderSchema as mn, machineLabel as mr, ownershipRecordSchema as mt, costSchema as n, isSameSource as ni, learningForgetSchema as nn, currentSnapshots as nr, questionTextSchema as nt, maySee as o, planDocumentSchema as oi, readingsSchema as on, snapshotPublication as or, sliceViewCode as ot, receiverMachineAction as p, hashSchema as pi, disableReaderSchema as pn, machineConsent as pr, ownershipManifestSchema as pt, redactExcerpt as q, historySettings as qn, sliceReportSchema as qr, estimateBuild as qt, filterSchema as r, paragraphKey as ri, learningResetSchema as rn, questionScope as rr, readRequestSchema as rt, sectionSchema as s, planReadSchema as si, routingChangeSchema as sn, snapshotScope as sr, loadPlans as st, startupChangeSchema as t, summaryView as ti, learningChangeSchema as tn, actionReceipt as tr, questionSchema as tt, quietHours as u, planTextQuerySchema as ui, routingValuesSchema as un, workspaceView as ur, parsePlans as ut, receiverViewerAction as v, textSchema as vi, quotaWindowSchema as vn, ACTION_BYTES as vr, PROFILE_KEYS as vt, changeRef as w, describeBuild as wi, SESSION_ENDED as wn, actionState as wr, mergeRoutingPreferences as wt, COMPANION_CHANGES as x, isClosed as xi, scopeSchema as xn, ACTION_SAVED_MS as xr, profileFor as xt, receiverViewersPath as y, timeSchema as yi, readerProblemSchema as yn, ACTION_FRESH_MS as yr, attachProfile as yt, defaultDetail as z, currentHistory as zn, legacyAssignment as zr, reconcileAssignment as zt };