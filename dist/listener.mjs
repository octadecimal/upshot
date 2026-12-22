import { o as __toESM } from "./rolldown-runtime.mjs";
import { C as number$1, D as string, E as strictObject, F as _regex, N as uuid$1, P as ZodError, T as record$1, _ as int, a as number, b as literal, c as string$1, f as _undefined, g as discriminatedUnion, i as nullable, j as unknown, l as datetime, m as boolean$1, n as boolean, o as object$1, p as array$1, r as looseObject, s as record, t as array, u as _enum, v as json, w as object, x as looseObject$1 } from "./zod.mjs";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, randomInt, randomUUID, sign, timingSafeEqual, verify } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, relative } from "node:path";
import { t as require_fastify } from "./fastify.mjs";
import { $n as receiverActivityCoverage, $t as quotaReaderSchema, A as hasNoResult, Bt as learningResetSchema, Cr as providerSchema, D as closeRequestSchema, Dr as tokenSchema, Dt as openLearningStore, E as CLOSED_BY_PERSON, F as replySchema$1, Fn as currentSnapshots, Ft as DEFAULT_GENERAL, Gt as routingCheckSchema, Ht as readingRemovalSchema, I as sendRequestSchema, In as snapshotDeadline, It as generalChangeSchema, Jt as READER_PROVIDERS, Kt as routingClearSchema, Lt as generalSchema, M as questionSchema, Nt as pairRequest, O as dismissRequestSchema, On as historySelection, Or as isClosed, P as readRequestSchema, Pn as WORKSPACE_PATH, Rt as learningChangeSchema, Sn as currentHistory, Ut as readingsSchema, Vn as workspaceView, Vt as readingChangeSchema, Wt as routingChangeSchema, Xn as overviewOf, Xt as disableReaderSchema, Zt as enableReaderSchema, _r as planTextQuerySchema, _t as antigravityRoutingEvidence, a as learningGroupSchema, bn as HISTORY_PATH, cn as SIGNED_OUT$1, ct as parseRoutingPreferences, dn as proofRequestSchema, dr as plainText$1, gn as signInRequestSchema, ht as antigravityGroupFor, i as insightsSchema, in as scopeSchema, jn as packHistory, k as editRequestSchema, kr as isRunning, ln as TICKET_NAME, lr as isSameSource, mr as planReadSchema, mt as allowanceCost, n as costSchema$1, nn as readerProblemSchema, o as maySee, on as SERVER_STOPPING, pn as proofText, pr as planDocumentSchema, qt as routingValuesSchema, r as filterSchema, rn as readerProviderSchema, s as sectionSchema, sn as SESSION_ENDED, t as startupChangeSchema, ur as paragraphKey, vn as HISTORY_AGE, yn as HISTORY_DETAILS, yt as codexRoutingEvidence, zt as learningForgetSchema } from "./library.mjs";
import { $ as clearCapacity, C as writeUiPrefs, D as t3AttemptId, O as t3SessionKey, P as parseWorktreePorcelainZ, _ as loadedPlansSchema, at as saveCapacity, bt as readBuildInfo, c as storeFolder, ct as openRegistry, d as SNAPSHOT_DEADLINE_MS, et as describePoolIdentity, f as builtProjectSchema, gt as openPrivateFolder, h as scanSchema, ht as waitForLock, i as HistorySamples, it as readPersistedCapacity, k as buildDashboardInsights, l as readLocalActivity, mt as takeLock, n as readPlanSet, o as isRegistered, ot as canonicalPath, p as messageSchema, r as readLocalHistory, rt as normalizePoolId, s as readRegistrations, tt as listCapacity, u as SAMPLE_FRESH_MS, v as versionKey, vt as removeFile, x as readUiPrefs, y as readPlan, yt as replace } from "./builder.mjs";
import fs, { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync, watch, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import { a as runProgram, d as localWindowsPath, f as t3Launch, i as runGitText, l as findProgram, p as EXIT_CODES, u as isT3Id } from "./programs.mjs";
import { Worker } from "node:worker_threads";
import { F as loadProjectPlans, H as safePlanSource, P as isLocalPath, _ as openMachines, d as turnOn, f as LoginRefused, l as loginEntry, m as Pairing, p as openDevices, u as readStartup, v as REPORT_CLOCK_TOLERANCE, w as resetOutstanding, y as reportAge } from "./machines.mjs";
import { rm } from "node:fs/promises";
import { once } from "node:events";
import { gzipSync } from "node:zlib";
import { connect } from "node:net";

// demo/describe.ts
function task$1(model, provider, role, from, to = 0, more = {}) {
	return {
		model,
		provider,
		role,
		from,
		to,
		...more
	};
}
function merged$1(title, pr, to, length = 70) {
	return {
		title,
		state: "merged",
		pr,
		from: to - length,
		to,
		tasks: [task$1("Sol", "codex", "Implementation", to - length, to - 22)]
	};
}
function planText({ title, state, body, slices }) {
	return [
		`# ${title}`,
		`**Status:** ${state}`,
		body.trim(),
		"## Slices",
		...slices.flatMap(sliceText)
	].join("\n\n") + "\n";
}
function sliceText(slice, index) {
	const { title, merge, dependsOn = [], text = `${title}.`, done = [] } = slice;
	const fields = [
		`- **Status:** ${statusOf(slice)}`,
		...merge === void 0 ? [] : [`- **Merge:** ${merge}`],
		...dependsOn.length === 0 ? [] : [`- **Depends on:** ${dependsOn.map((id) => `Slice ${String(id)}`).join(", ")}`]
	];
	return [
		`### Slice ${String(index + 1)}: ${title}`,
		fields.join("\n"),
		text,
		...done.length === 0 ? [] : ["#### Done when", done.map((item) => `- ${item}`).join("\n")]
	];
}
function statusOf({ state, pr = 0 }) {
	return {
		merged: `merged in #${String(pr)}`,
		active: "in progress",
		authorized: "authorized on Dec 17, 2026",
		proposed: "proposed"
	}[state];
}
function indexText(plans) {
	return ["# Plans", [
		"| Plan | Read it when working on |",
		"| --- | --- |",
		...plans.map(({ name, title }) => `| [${title}](plans/${name}.md) | ${title} |`)
	].join("\n")].join("\n\n") + "\n";
}

// demo/phone-plans.ts
const CONFLICT_RULES = "Defines what happens for each kind of conflict. Field against field uses the later change. Edit against delete is not decided yet and waits for an answer.";
const EARLIER_CONFLICT_RULES = "Defines what happens for each kind of conflict.";
const BADGES = "The header shows one sync state for the whole app. Each record shows a small badge while it is saved here only or sending.";
const RETRY_LIMIT = "Retries stop 24 hours after the first attempt, not after a fixed number of tries.";
const RETRY_SCHEDULE = "A worker picks up failed deliveries and tries again on a growing schedule: 30 seconds, 2 minutes, 10 minutes, then every hour until the 24 hour limit.";
function syncPlan(conflictRules) {
	return {
		name: "sync",
		title: "Offline sync and conflict handling",
		state: "active",
		body: `## Goal

Atlas should keep working with no connection. Changes made offline are saved on the device, sent when the connection returns, and merged without losing anyone's work.

## Decisions

- Every change is stored as an entry in a local log and sent in order.
- When two devices change the same field, the later change wins.
- People always see whether a record is saved here only, sending, or synced.

## Out of scope

- Live editing by two people at once.
- Syncing attachments larger than 25 MB.`,
		slices: [
			{
				...merged$1("Local change log and outbox queue", 212, -300, 80),
				text: "A local log records each change, and an outbox sends entries in order when a connection is available."
			},
			{
				title: "Conflict detection on reconnect",
				state: "active",
				from: -150,
				dependsOn: [1],
				merge: "after testing",
				tasks: [task$1("Sol", "codex", "Implementation", -150, -26), task$1("Sonnet 5.5", "claude", "Review", -26, 0, { said: [-2, "Reading the diff for missed conflict cases"] })],
				text: "On reconnect, the server compares incoming entries with what changed since the device was last seen and marks each one clean or in conflict.",
				done: ["Conflicts are found for edits to the same field and for edits to a deleted record.", "Clean entries apply without any prompt."]
			},
			{
				title: "Merge rules for records edited and deleted at once",
				state: "active",
				from: -70,
				dependsOn: [2],
				merge: "after testing",
				tasks: [task$1("Opus 5.5", "claude", "Planning", -70, -58), task$1("Opus 5.5", "claude", "Implementation", -58, 0, {
					said: [-23, "Stopped before the rule for edit against delete"],
					rationale: "The rules touch every record type, so the strongest model writes them."
				})],
				text: conflictRules,
				done: ["Every conflict kind has one rule and a test.", "No rule drops a change without leaving a way to get it back."]
			},
			{
				title: "Sync status in the header and per-record badges",
				state: "active",
				from: -44,
				dependsOn: [1],
				merge: "on green",
				tasks: [task$1("Gemini 3", "antigravity", "Implementation", -44, 0, { said: [-1, "Wiring the per-record badge states"] })],
				text: BADGES,
				done: ["The header state is correct after going offline and back.", "Badges clear within a second of a successful sync."]
			},
			{
				title: "Background retry with backoff and battery limits",
				state: "authorized",
				dependsOn: [3],
				merge: "after testing",
				text: "Failed sends are retried with growing gaps. Retries pause on low battery and resume when charging."
			}
		]
	};
}
function cartsPlan(quiet) {
	return {
		name: "carts",
		title: "Saved carts and express checkout",
		state: "active",
		body: "## Goal\n\nPeople can save a cart, come back later and pay in two taps.",
		slices: [
			merged$1("Cart model and persistence", 198, -900),
			merged$1("Save for later and restore", 203, -700),
			merged$1("Express checkout button and sheet", 219, -420),
			merged$1("Address and payment prefill", 224, -190),
			{
				title: "Saved cart expiry and cleanup",
				state: quiet ? "merged" : "active",
				from: -160,
				...quiet ? { to: -20 } : {},
				pr: 231,
				dependsOn: [1],
				merge: "after testing",
				tasks: [task$1("Sol", "codex", "Implementation", -160, -48), task$1("Sonnet 5.5", "claude", "Review", -48, -40)],
				text: "Saved carts are removed after a set time, with a nightly cleanup job."
			}
		]
	};
}
const MEDIA = {
	name: "media",
	title: "Media library uploads",
	state: "active",
	body: "## Goal\n\nTeams upload images to a shared library with clear limits.",
	slices: [
		merged$1("Upload endpoint and storage layout", 228, -200, 60),
		{
			title: "Upload limits and quota messages",
			state: "active",
			from: -66,
			dependsOn: [1],
			merge: "on green",
			tasks: [task$1("Sol", "codex", "Implementation", -66, 0, { said: [-9, "Asked about the limit for video too"] })],
			text: "Uploads over the limit are refused with a message that says what the limit is."
		},
		{
			title: "Video uploads and thumbnails",
			state: "authorized",
			dependsOn: [2],
			merge: "after testing"
		}
	]
};
const SEARCH = {
	name: "search",
	title: "Search index rebuild without downtime",
	state: "active",
	body: `## Goal

Rebuild the search index on a new layout while search stays up.

## Steps

1. Write every change to both indexes.
2. Copy the existing documents, shard by shard:
   - A shard ends with a checkpoint, so a stop costs *one shard* at most.
   - The copy slows down when search gets slower.
3. Switch reads to the new index. The [cutover slice](#slice-3-cutover-switch-and-rollback-check) holds the steps.

| Index | Shards | Size |
| --- | ---: | ---: |
| Old | 4 | 38 GB |
| New | 8 | 31 GB |

The job can be stopped and started again:

\`\`\`text
grove index backfill --from-checkpoint
\`\`\`

The [layout notes](https://example.com/grove/index-layout) explain the fields.`,
	slices: [
		merged$1("Shadow index and dual writes", 87, -420, 80),
		{
			title: "Backfill job with checkpoints",
			state: "active",
			from: -131,
			dependsOn: [1],
			merge: "on green",
			tasks: [task$1("Sol", "codex", "Implementation", -131, 0, {
				said: [-48, "Backfilled 3 of 8 shards"],
				quiet: true
			})],
			text: "Copies existing documents into the new index in batches, saving a checkpoint after each shard."
		},
		{
			title: "Cutover switch and rollback check",
			state: "active",
			from: -62,
			dependsOn: [2],
			merge: "after testing",
			tasks: [task$1("Opus 5.5", "claude", "Planning", -62, -35)],
			text: "Switches reads to the new index and checks that the old one can be restored."
		},
		{
			title: "Remove the old index",
			state: "authorized",
			dependsOn: [3],
			merge: "after testing"
		}
	]
};
const ONBOARD = {
	name: "onboard",
	title: "Onboarding checklist",
	state: "active",
	body: "## Goal\n\nA short checklist walks new teams through setup.",
	slices: [
		{
			title: "Checklist model and progress API",
			state: "active",
			from: -31,
			merge: "on green",
			tasks: [task$1("Sonnet 5.5", "claude", "Implementation", -31, 0, { said: [-9, "Asked what a finished checklist does"] })],
			text: "Stores checklist steps and each team's progress."
		},
		{
			title: "Checklist panel on the home screen",
			state: "authorized",
			dependsOn: [1],
			merge: "after testing"
		},
		{
			title: "Nudges for unfinished steps",
			state: "proposed",
			dependsOn: [2],
			merge: "after testing"
		}
	]
};
const KEYS = {
	name: "keys",
	title: "Scoped API keys",
	state: "active",
	body: "## Goal\n\nAPI keys carry only the permissions their owner chooses.",
	slices: [
		merged$1("Key scopes and permission checks", 54, -240, 60),
		{
			title: "Key rotation with an overlap window",
			state: "active",
			from: -52,
			reports: [[-62, "queued"]],
			dependsOn: [1],
			merge: "after testing",
			tasks: [task$1("Sol", "codex", "Implementation", -52, 0, { said: [-3, "Writing the overlap expiry test"] })],
			text: "A new key can be issued while the old one keeps working for a set time."
		},
		{
			title: "Usage log per key",
			state: "active",
			from: -15,
			reports: [[-15, "queued"]],
			dependsOn: [1],
			merge: "on green"
		}
	]
};
const KEY_TEST = {
	title: "Test key scopes before slice 2 goes on",
	detail: "Slice 1 is merged and runs in the preview. The overlap window builds on it.",
	checklist: ["Create a key that can only read.", "Try to write with it. It should be refused."]
};
const HOOKS = {
	name: "hooks",
	title: "Webhook delivery retries",
	state: "proposed",
	body: `## Goal

When a customer's server is down, Relay tries a webhook once and then gives up, so the event is lost. This plan adds retries with growing gaps, a place to see what failed, and a way to send a delivery again by hand.

## Why now

Three of the last five support threads were about missing events. Scoped API keys ships first, so retries can sign with the new keys from day one.

## Decisions

- ${RETRY_LIMIT}
- Gaps grow from 30 seconds to 1 hour, with a little randomness so retries do not arrive in bursts.
- An endpoint that fails for the full 24 hours is paused, and its owner is told once.
- Every attempt is recorded: time, status code, and how long it took.

## Out of scope

- Changing the payload format.
- Delivery order. Events can still arrive out of order.
- Email alerts. Owners see paused endpoints in Relay only.`,
	slices: [
		{
			title: "Attempt log and delivery states",
			state: "proposed",
			merge: "on green",
			text: "Adds a record for each delivery attempt and gives every delivery a state: pending, delivered, retrying or failed. Nothing retries yet. This slice only makes failures visible.",
			done: [
				"Each attempt stores its time, status code and duration.",
				"A delivery's state can be read through the API.",
				"Existing deliveries are migrated as delivered or failed."
			]
		},
		{
			title: "Retry schedule with backoff",
			state: "proposed",
			dependsOn: [1],
			merge: "after testing",
			text: `${RETRY_SCHEDULE}\n\nEach retry is signed with the key that is current when it is sent, so a rotated key does not break older deliveries.`,
			done: [
				"A failed delivery is retried on the schedule without manual action.",
				"Retries stop at 24 hours and the delivery is marked failed.",
				"Two workers never send the same retry."
			]
		},
		{
			title: "Endpoint pause and owner notice",
			state: "proposed",
			dependsOn: [2],
			merge: "after testing",
			text: "When every retry for an endpoint has failed for 24 hours, Relay stops sending to it and shows the owner a notice with the last error. The owner turns it back on with one action.",
			done: ["A paused endpoint receives nothing until it is resumed.", "The notice appears once, not once per event."]
		},
		{
			title: "Failed deliveries view and manual resend",
			state: "proposed",
			dependsOn: [1],
			merge: "after testing",
			text: "A list of failed deliveries with their attempts, filtered by endpoint and time. Any delivery can be sent again by hand, and that attempt is recorded like the others.",
			done: ["An owner can find a failed delivery and read why it failed.", "Resend works for one delivery and for a selected group."]
		}
	]
};
function atlasPlans(quiet) {
	return [
		syncPlan(CONFLICT_RULES),
		cartsPlan(quiet),
		MEDIA
	];
}
const GROVE_PLANS = [SEARCH, ONBOARD];
const RELAY_PLANS = [KEYS];

// demo/project.ts
function timeAt(now) {
	return (minutes) => new Date(now + minutes * 6e4).toISOString();
}
function idOf(number) {
	return number.toString(16).padStart(4, "0").repeat(16);
}
function demoProject({ number, name, now, plans, worktreePlans = [], sessions = [], decision = null }, reader) {
	const at = timeAt(now);
	const id = idOf(number);
	const index = indexText(plans);
	const set = reader.set(index, plans.map(fileOf));
	const described = new Map(plans.flatMap((plan) => plan.slices.map((slice, position) => [`${plan.name}/${String(position + 1)}`, slice])));
	const slices = set.slices.map((slice) => {
		const { from, to, pr, state } = described.get(slice.ref) ?? {};
		return {
			...slice,
			authorizedAt: state === "proposed" ? null : at((from ?? -1440) - 180),
			startedAt: from === void 0 ? null : at(from),
			mergedAt: to === void 0 ? null : at(to),
			mergePr: state === "merged" ? pr ?? null : null
		};
	});
	const tasks = [...[...described].flatMap(([ref, slice]) => (slice.tasks ?? []).map((one, position) => taskOf$1(one, at, {
		id: `${ref.replace("/", "-")}-${String(position + 1)}`,
		sliceRef: ref,
		title: one.title ?? slice.title,
		...slice.state === "active" && slice.pr !== void 0 ? {
			prOpenedAt: at(one.to - 8),
			ciGreenAt: at(one.to)
		} : {}
	}))), ...sessions.map((one, position) => taskOf$1(one, at, {
		id: `session-${String(position + 1)}`,
		source: "claude-hook"
	}))];
	const running = tasks.filter(({ active }) => active);
	const worktreeId = (position) => idOf(number * 256 + position);
	const documentOf = (plan, source) => ({
		...reader.content(fileOf(plan), index),
		projectId: id,
		source
	});
	const documents = [...plans.map((plan) => documentOf(plan, { kind: "default" })), ...worktreePlans.map(({ plan, branch }, position) => documentOf(plan, {
		kind: "worktree",
		id: worktreeId(position),
		branch
	}))];
	const worktrees = [...worktreePlans.map(({ branch }, position) => worktreeOf(worktreeId(position), branch, { ahead: 1 })), ...running.filter(({ sliceRef }) => sliceRef !== null).map(({ id: branch }, position) => worktreeOf(worktreeId(128 + position), branch, {
		dirty: position % 2 === 0,
		ahead: position,
		behind: position * 2,
		locked: position === 1
	}))];
	const count = (state) => slices.filter((slice) => slice.state === state).length;
	return {
		documents,
		section: {
			id,
			name,
			state: "available",
			...set,
			slices,
			tasks,
			worktrees,
			reports: [...described].flatMap(([sliceRef, slice]) => (slice.reports ?? []).map(([when, state]) => ({
				sliceRef,
				state,
				at: Date.parse(at(when))
			}))),
			plans: set.plans.map((plan) => ({
				...plan,
				startedAt: slices.find((slice) => slice.plan === plan.name)?.startedAt ?? null
			})),
			planVersions: documents.map(({ plan, source, title, state, hash }) => ({
				plan,
				source,
				title,
				state,
				hash
			})),
			progress: {
				completed: count("merged"),
				total: slices.length,
				inProgress: count("in progress")
			},
			activeCount: {
				coverage: "complete",
				verified: running.length
			},
			decision,
			sources: {
				plans: "available",
				assignments: "available",
				worktrees: "available",
				assignmentsObservedAt: at(-1),
				noPlans: false,
				plansRef: null,
				plansBehindRef: null,
				plansCheckoutBehind: null,
				worktreesTotal: worktrees.length
			},
			milestones: slices.flatMap(({ ref, plan, title, mergedAt, mergePr }) => mergedAt === null ? [] : [{
				kind: "pr-merged",
				at: mergedAt,
				plan,
				sliceRef: ref,
				prNumber: mergePr,
				label: title
			}]),
			poolIds: [...new Set(tasks.flatMap(({ poolIds }) => poolIds))]
		}
	};
}
function fileOf(plan) {
	return {
		name: `${plan.name}.md`,
		text: planText(plan)
	};
}
function poolsFor$1({ provider, model }) {
	if (provider === "claude") return model.startsWith("Opus") ? ["claude", "claude-opus"] : ["claude"];
	return provider === "codex" ? ["codex"] : ["antigravity-a"];
}
function taskOf$1(task, at, more) {
	const { from, to, said, quiet = false, rationale = null, role, model, provider, title = model } = task;
	const active = to === 0;
	const reported = active ? said?.[0] ?? -1 : to;
	return {
		title,
		role,
		rationale,
		model,
		source: null,
		sliceRef: null,
		state: active ? "started" : "completed",
		active,
		evidence: reported > -60 ? "current" : "stale",
		reportedAt: at(reported),
		note: said?.[1] ?? null,
		noteAt: said === void 0 ? null : at(said[0]),
		quietSince: quiet ? at(reported) : null,
		startedAt: at(from),
		endedAt: active ? null : at(to),
		prOpenedAt: null,
		ciGreenAt: null,
		harness: provider,
		subscription: provider === "claude" ? "Max" : null,
		learning: null,
		poolIds: poolsFor$1(task),
		...more
	};
}
function worktreeOf(id, branch, state) {
	return {
		id,
		label: branch,
		branch,
		head: id.slice(0, 40),
		detached: false,
		locked: false,
		prunable: false,
		dirty: false,
		ahead: 0,
		behind: 0,
		...state
	};
}

// demo/inbox.ts
function uuid(kind, number) {
	return `00000000-0000-4000-8000-${{
		question: "1",
		reply: "2",
		answer: "3"
	}[kind]}${String(number).padStart(11, "0")}`;
}
const QUESTIONS = [
	{
		number: 1,
		ref: "sync/3",
		provider: "claude",
		asked: -23,
		suggested: 0,
		text: "A record was edited on one device and deleted on another. Which change wins?",
		detail: "The plan says the later change wins, but a delete has no content to compare. I stopped before writing the rule because the choice changes what people see after they reconnect.",
		options: [
			["Keep the edit", "The record comes back on the device that deleted it. Nothing is lost."],
			["Keep the delete", "The edit is dropped. The record stays in Recently deleted for 30 days."],
			["Ask the person", "They choose the next time they open the record. Adds one screen and about a day of work."]
		]
	},
	{
		number: 5,
		ref: "media/2",
		provider: "codex",
		asked: -41,
		suggested: 1,
		text: "What is the largest upload we accept, and should video have a higher limit?",
		detail: "I need the numbers to write the limit check and the message people see when a file is refused.",
		options: [
			["25 MB for everything", "Simplest. Most video will be refused until slice 3 changes it."],
			["25 MB images, 200 MB video", "Two limits and two messages. Fits what slice 3 plans."],
			["25 MB images, no video yet", "Video is refused with a message that it is coming."]
		]
	},
	{
		number: 2,
		ref: "search/3",
		provider: "claude",
		asked: -35,
		suggested: 0,
		text: "The cutover needs search to be read-only for about 40 minutes. When should it run?",
		detail: "Nothing happens until the backfill finishes. I need the window now so I can write the cutover steps and the rollback check.",
		options: [
			["Tonight after 22:00", "Lowest traffic. I schedule it and write the rollback check."],
			["As soon as the backfill finishes", "Could land during working hours."],
			["Two shorter windows", "Two 20-minute windows on different days. Needs one more slice."]
		]
	},
	{
		number: 6,
		ref: "onboard/1",
		provider: "claude",
		asked: -9,
		text: "Should a finished checklist hide itself or stay with a done mark?",
		detail: "The plan does not say. It changes one field in the progress API.",
		options: [["Hide it"], ["Stay, with a done mark"]]
	},
	{
		number: 3,
		ref: "keys/2",
		provider: "codex",
		asked: -27,
		more: { state: "answered" },
		text: "Should old keys keep working during rotation?",
		detail: "If they stop at once, anything still using the old key fails until it is updated.",
		options: [
			["Yes, for 24 hours"],
			["Yes, until the owner turns them off"],
			["No, switch at once"]
		]
	},
	{
		number: 4,
		ref: "carts/5",
		provider: "codex",
		asked: -95,
		more: { state: "answered" },
		text: "How long should a saved cart be kept?",
		detail: "The plan says saved carts expire but gives no time.",
		options: [
			["30 days"],
			["90 days"],
			["Until the person removes it"]
		]
	},
	{
		number: 7,
		ref: "carts/5",
		provider: "codex",
		asked: -40,
		more: {
			answerIn: "chat",
			allowText: false
		},
		text: "Saved cart expiry is ready for your test. Shall I merge it?",
		detail: "The test steps are in the chat of this session. A merge needs your answer there.",
		options: []
	},
	{
		number: 8,
		ref: "search/2",
		provider: "codex",
		asked: -125,
		more: { state: "withdrawn" },
		text: "May the backfill use four workers?",
		detail: "Two were fast enough in the end.",
		options: [["Yes"], ["No"]]
	},
	{
		number: 9,
		ref: "media/1",
		provider: "codex",
		asked: -230,
		more: { state: "dismissed" },
		text: "Should uploads keep their original file name?",
		detail: "The session that asked this has ended.",
		options: [["Yes"], ["No"]]
	}
];
function phoneStudyQuestions(now) {
	return QUESTIONS.filter(({ number }) => number === 1 || number === 2 || number === 5).map(({ number, ref, asked, text }) => ({
		number,
		ref,
		text,
		askedAt: Date.parse(timeAt(now)(number === 5 ? -9 : asked))
	}));
}
function busyInbox({ now, documents, projectOf, conflictRules }) {
	const at = timeAt(now);
	const questions = QUESTIONS.map(({ number, ref, provider, asked, text, detail, options, suggested, more }) => {
		const plan = `${ref.split("/")[0] ?? ""}.md`;
		return {
			id: uuid("question", number),
			projectId: projectOf(plan),
			plan,
			sliceRef: ref,
			provider,
			text,
			detail,
			options: options.map(([label, effect = null], index) => ({
				id: "abc".charAt(index),
				label,
				effect,
				suggested: index === suggested
			})),
			allowText: true,
			revision: 1,
			previous: null,
			askedAt: at(asked),
			answerIn: "dashboard",
			state: "open",
			...number === 5 ? {
				revision: 2,
				previous: {
					text: "What is the largest upload we accept?",
					reason: "Slice 3 adds video. One limit will not fit both, so I widened the question before going on.",
					changedAt: at(-9)
				}
			} : {},
			...more
		};
	});
	const reply = (number, sent, more) => ({
		id: uuid("reply", number),
		version: 1,
		state: "waiting",
		from: {
			kind: "device",
			name: "Pocket phone"
		},
		delivery: "checkpoint",
		sentAt: at(sent),
		pickedUpAt: null,
		pickedUpBy: null,
		doneAt: null,
		outdatedAt: null,
		result: null,
		...more
	});
	const toQuestion = (number) => ({
		kind: "question",
		questionId: uuid("question", number),
		revision: 1
	});
	const choice = (number, option, text = null) => {
		const label = questions.find(({ id }) => id === uuid("question", number))?.options.find(({ id }) => id === option)?.label;
		if (label === void 0) throw new Error(`The demo's question ${String(number)} has no option ${option}.`);
		return {
			body: {
				option,
				note: text
			},
			optionLabel: label
		};
	};
	const note = (text) => ({
		option: null,
		note: text
	});
	return {
		questions,
		replies: [
			reply(6, -4, {
				target: toQuestion(6),
				...choice(6, "b")
			}),
			reply(3, -21, {
				target: toQuestion(3),
				...choice(3, "a", "Show the time left on the key list."),
				version: 2,
				state: "picked-up",
				pickedUpAt: at(-6),
				pickedUpBy: "codex"
			}),
			reply(4, -90, {
				target: toQuestion(4),
				...choice(4, "a"),
				from: { kind: "pc" },
				state: "done",
				pickedUpAt: at(-78),
				pickedUpBy: "codex",
				doneAt: at(-72),
				result: "Used 30 days. Added a nightly cleanup job and a test for it. The slice is ready for you to test."
			}),
			reply(5, -27, {
				target: toQuestion(5),
				body: note("25 MB"),
				state: "outdated",
				outdatedAt: at(-9),
				outdatedBecause: "question-changed"
			}),
			reply(11, -58, {
				target: paragraphIn(find(documents, "hooks.md"), RETRY_LIMIT),
				from: { kind: "pc" },
				body: note("A fixed count is hard to explain to customers. Can retries stop after a time limit instead?"),
				state: "done",
				pickedUpAt: at(-52),
				pickedUpBy: "claude",
				doneAt: at(-41),
				result: "Changed. Retries now stop 24 hours after the first attempt. Slices 2 and 3 use the same limit."
			}),
			reply(12, -12, {
				target: paragraphIn(find(documents, "hooks.md"), RETRY_SCHEDULE),
				body: note("Hourly for a day is a lot of attempts against a dead endpoint. Can the gap keep growing to 4 hours?")
			}),
			reply(13, -30, {
				target: paragraphIn(find(documents, "sync.md"), BADGES),
				body: note("Use the same colors for badges as the header state."),
				state: "picked-up",
				pickedUpAt: at(-12),
				pickedUpBy: "antigravity"
			}),
			reply(14, -75, {
				target: paragraphIn(conflictRules.document, conflictRules.text),
				body: note("Keep it simple here: the later change wins."),
				state: "outdated",
				outdatedAt: at(-23),
				outdatedBecause: "paragraph-changed"
			})
		],
		readPlans: []
	};
}
function quietInbox(options) {
	const at = timeAt(options.now);
	const { questions, replies } = busyInbox(options);
	const finish = (reply) => reply.state === "done" ? reply : {
		...reply,
		state: "done",
		outdatedAt: null,
		outdatedBecause: void 0,
		pickedUpAt: reply.pickedUpAt ?? at(-3),
		pickedUpBy: reply.pickedUpBy ?? "claude",
		doneAt: at(-2),
		result: "Done. The text follows your comment now."
	};
	const open = questions.filter(({ state }) => state === "open");
	return {
		questions: questions.map((question) => question.state === "open" ? {
			...question,
			state: "answered",
			revision: 1,
			previous: null
		} : question),
		replies: [...open.filter(({ answerIn }) => answerIn === "dashboard").map((question, index) => ({
			id: uuid("answer", index + 1),
			target: {
				kind: "question",
				questionId: question.id,
				revision: 1
			},
			...chosen(question.options.find(({ suggested }) => suggested) ?? question.options[0]),
			version: 1,
			state: "done",
			from: { kind: "pc" },
			delivery: "checkpoint",
			sentAt: at(-5),
			pickedUpAt: at(-4),
			pickedUpBy: question.provider,
			doneAt: at(-2),
			outdatedAt: null,
			result: "Used your reply and went on with the slice."
		})), ...replies.filter(({ target }) => target.kind === "paragraph" || !open.some(({ id }) => id === target.questionId)).map(finish)],
		readPlans: options.documents.filter(({ state }) => state === "proposed").map(({ projectId, plan, hash }) => ({
			projectId,
			plan,
			hash,
			readAt: at(-3)
		}))
	};
}
function chosen(option) {
	return option === void 0 ? { body: {
		option: null,
		note: "Yes"
	} } : {
		body: {
			option: option.id,
			note: null
		},
		optionLabel: option.label
	};
}
function find(documents, plan) {
	const found = documents.find((document) => document.plan === plan);
	if (found === void 0) throw new Error(`The demo has no plan ${plan}.`);
	return found;
}
function paragraphIn({ projectId, plan, source, blocks }, text) {
	const block = blocks.find((one) => (one.type === "paragraph" || one.type === "item") && plainText(one.text) === text);
	if (block === void 0) throw new Error(`The demo plan ${plan} has no paragraph "${text}".`);
	return {
		kind: "paragraph",
		projectId,
		plan,
		source,
		paragraph: block.paragraph,
		excerpt: text
	};
}
function plainText(nodes) {
	return nodes.map((node) => "children" in node ? plainText(node.children) : "text" in node ? node.text : " ").join("");
}

// demo/quota.ts
const DAY = 1440;
function pool(now, id, provider, name, windows) {
	const at = timeAt(now);
	return {
		id,
		provider,
		name,
		subscription: provider === "claude" ? "Max" : null,
		windows: windows.map(({ window, left, resets, staleFor }) => ({
			window,
			remaining: left,
			reserved: null,
			available: left,
			unit: left === null ? null : "percent",
			observedAt: left === null ? null : at(-(staleFor ?? 4)),
			resetAt: resets === void 0 ? null : at(resets),
			stale: staleFor !== void 0
		}))
	};
}
function phoneQuota(now) {
	const monday = 3418;
	return {
		coverage: "partial",
		pools: [
			pool(now, "claude", "claude", "All models", [{
				window: "session",
				left: 78,
				resets: 130
			}, {
				window: "weekly",
				left: 41,
				resets: monday
			}]),
			pool(now, "claude-opus", "claude", "Opus only", [{
				window: "weekly",
				left: 12,
				resets: monday
			}]),
			pool(now, "codex", "codex", "All models", [{
				window: "weekly",
				left: 64,
				resets: 4558
			}]),
			pool(now, "antigravity-a", "antigravity", "Group A: Pro models", [{
				window: "session",
				left: 100,
				resets: 185
			}, {
				window: "weekly",
				left: 0,
				resets: 1808
			}]),
			pool(now, "antigravity-b", "antigravity", "Group B: Fast models", [{
				window: "session",
				left: 55,
				resets: 80,
				staleFor: 52
			}, {
				window: "weekly",
				left: null
			}])
		]
	};
}
function timelineQuota(now) {
	return {
		coverage: "partial",
		pools: [
			pool(now, "claude", "claude", "All models", [{
				window: "session",
				left: 62,
				resets: 142
			}, {
				window: "weekly",
				left: 81,
				resets: 4 * DAY
			}]),
			pool(now, "codex", "codex", "All models", [{
				window: "session",
				left: 36,
				resets: 180,
				staleFor: 47
			}]),
			pool(now, "antigravity-a", "antigravity", "Group A: Pro models", [])
		],
		readers: [
			{
				provider: "codex",
				state: "on",
				problem: "too-slow",
				needs: null,
				triedAt: timeAt(now)(-1),
				readAt: timeAt(now)(-47)
			},
			{
				provider: "claude",
				state: "on",
				problem: null,
				needs: null,
				triedAt: timeAt(now)(-1),
				readAt: timeAt(now)(-1)
			},
			{
				provider: "antigravity",
				state: "off",
				problem: null,
				needs: null,
				triedAt: null,
				readAt: null
			}
		]
	};
}
function pairedDevices(now) {
	const at = timeAt(now);
	return { devices: [
		{
			id: idOf(209),
			name: "Pocket phone",
			kind: "phone",
			pairedAt: at(-7 * DAY),
			seenAt: at(0)
		},
		{
			id: idOf(210),
			name: "Kitchen tablet",
			kind: "tablet",
			pairedAt: at(-16 * DAY),
			seenAt: at(-1038)
		},
		{
			id: idOf(211),
			name: "Old phone",
			kind: "phone",
			pairedAt: at(-31 * DAY),
			seenAt: at(-22 * DAY)
		}
	] };
}

// demo/timeline-plans.ts
const TITLES = [
	"Schema and migration scaffolding",
	"Read path and cache keys",
	"Write path with idempotent retries",
	"Settings surface and defaults",
	"Empty and error states",
	"Audit events and admin view"
];
function earlier(count, offset) {
	return Array.from({ length: count }, (_, index) => {
		const title = TITLES[(index + offset / 7) % TITLES.length] ?? "";
		return merged$1(title, 180 + index + offset, -(150 + offset + (count - 1 - index) * 205), 110);
	});
}
const active$1 = (title, from, tasks, more = {}) => ({
	title,
	state: "active",
	from,
	tasks,
	...more
});
const waiting = (title, dependsOn) => ({
	title,
	state: "authorized",
	dependsOn
});
const goal = (text) => `## Goal\n\n${text}`;
const TIMELINE_PLANS = [
	{
		name: "checkout",
		title: "Saved carts & express checkout",
		state: "active",
		body: goal("People can save a cart and pay in two taps."),
		slices: [...earlier(6, 0), active$1("Wallet tokenization fallback and retry ledger", -99, [task$1("Opus 5.5", "claude", "Implementation", -99)], { reports: [[-109, "queued"]] })]
	},
	{
		name: "media",
		title: "Media library uploads & theme kit",
		state: "active",
		body: goal("Projects share images and one theme."),
		slices: [
			...earlier(1, 35),
			active$1("Content-addressed asset store and upload endpoints", -111, [task$1("Opus 5.5", "claude", "Planning", -111, -99), task$1("Opus 5.5", "claude", "Implementation", -99)], {
				dependsOn: [1],
				text: "Saved projects get content-addressed asset storage with authenticated upload, list, fetch and delete routes, strict quota, and reference-in-use enforcement."
			}),
			active$1("Theme kit token editor with live preview", -64, [task$1("Sol", "codex", "Implementation", -64, -14), task$1("Sonnet 5.5", "claude", "Review", -14)]),
			active$1("Asset propagation across duplicate and template flows", -50, [task$1("Gemini 3", "antigravity", "Implementation", -50, -22)], {
				dependsOn: [2],
				reports: [[-22, "ci"]]
			}),
			active$1("Admin storage telemetry dashboard", -20, [], { reports: [[-20, "queued"]] }),
			active$1("Bulk import from archive", -20, [])
		]
	},
	{
		name: "playtest",
		title: "Playtest harness & drop animations",
		state: "active",
		body: goal("A recorded playtest shows whether a drop still feels right."),
		slices: [
			active$1("Cascade drop animation timing verifier", -14, [task$1("Sol", "codex", "Implementation", -10)]),
			active$1("Recorded playtest replays in CI", -9, [task$1("Gemini 3", "antigravity", "Implementation", -9)]),
			waiting("Flake triage report", [2])
		]
	},
	{
		name: "engine",
		title: "Parallel engine execution and fast-path acceleration",
		state: "active",
		body: goal("Discovery uses every core without a different result."),
		slices: [
			{
				...merged$1("Work-stealing scheduler behind a feature flag", 212, -21, 129),
				tasks: [task$1("Opus 5.5", "claude", "Implementation", -150, -52)]
			},
			active$1("Fast-screened discovery with checkpoint restore", -99, [task$1("Opus 5.5", "claude", "Implementation", -99, 0, { title: "Discovery screen and checkpoint restore" }), task$1("Gemini 3", "antigravity", "Implementation", -41, 0, { title: "Discovery replay tests" })], { dependsOn: [1] }),
			active$1("Optimizer evolution with chunked holdout confirmation", -99, [task$1("Opus 5.5", "claude", "Implementation", -99)], { dependsOn: [1] }),
			active$1("Bounded compute pool and worker telemetry", -6, [task$1("Opus 5.5", "claude", "Planning", -6)])
		]
	},
	{
		name: "sound",
		title: "Global sound & studio preferences",
		state: "active",
		body: goal("Sound settings follow a person between projects."),
		slices: [...earlier(3, 70), active$1("Per-device volume profiles and mute persistence", -99, [task$1("Sol", "codex", "Implementation", -99, -31), task$1("Opus 5.5", "claude", "Review", -31)])]
	}
];
const SESSIONS = [
	[-27, -24],
	[-12, -11],
	[-83, -71],
	[-200, -170],
	[-410, -380],
	[-700, -640]
].map(([from, to]) => task$1("Sonnet 5.5", "claude", "Session", from, to, { title: "Ad-hoc session" }));

// demo/receiver.ts
const RECEIVER_DEMOS = [
	"phone",
	"live",
	"sleep",
	"sleep-empty",
	"sleep-expired",
	"lost",
	"off"
];
function receiverDemoOf(value) {
	return RECEIVER_DEMOS.find((example) => example === value);
}
const SECOND$1 = 1e3;
const MINUTE$10 = 60 * SECOND$1;
const HOUR$3 = 60 * MINUTE$10;
const NOW = Date.UTC(2026, 11, 19, 18, 30);
const ATLAS = idOf(177);
const MOSAIC = idOf(178);
const MACHINES = ["Desktop", "Laptop"];
const DESKTOP_GRANT = "f0b8b8b4-095d-4705-8c4a-8c31fab5f60f";
const LAPTOP_GRANT = "a9e1ecce-2b2a-4c43-8c55-236fca5f30be";
const ATLAS_HISTORY = "166a395b-3223-4cb1-b39c-50e3f985472d";
function receiverDemoHistorySources(scenario, copy) {
	if (scenario === "phone" || scenario === "off") return [];
	return [{
		project: ATLAS,
		liveSource: DESKTOP_GRANT,
		source: "Desktop",
		scope: copy?.scope.scope ?? null,
		state: copy ? "available" : "expired"
	}, {
		project: ATLAS,
		liveSource: LAPTOP_GRANT,
		source: "Laptop",
		scope: null,
		state: "off"
	}];
}
function receiverDemoHistory(scenario, now) {
	if (scenario === "phone" || scenario === "off" || scenario === "sleep-expired" || now >= NOW + 2592e5) return null;
	const rows = scenario === "sleep-empty" ? [] : [{
		attempt: idOf(180),
		run: idOf(181),
		plan: ["offline-maps", "Offline maps"],
		slice: ["Aa", "Cache the walking route"],
		role: "implementation",
		execution: "reporter",
		events: [
			["start", NOW - 60 * HOUR$3],
			[
				"sample",
				NOW - 59 * HOUR$3,
				NOW - 56 * HOUR$3,
				"started"
			],
			[
				"end",
				NOW - 55 * HOUR$3,
				"completed"
			]
		]
	}];
	if (scenario === "live" || scenario === "lost") rows.push({
		attempt: idOf(182),
		run: idOf(183),
		plan: ["offline-maps", "Offline maps"],
		slice: ["Aa", "Cache the walking route"],
		role: "implementation",
		execution: "reporter",
		events: [["start", NOW - 26 * MINUTE$10], [
			"sample",
			NOW - 25 * MINUTE$10,
			NOW - 6 * SECOND$1,
			"started"
		]]
	});
	const records = currentHistory(packHistory(rows, scenario === "sleep" ? {
		missing: 2,
		rejected: 1,
		omittedGroups: 18,
		omittedEvents: 42
	} : {
		missing: 0,
		rejected: 0,
		omittedGroups: 0,
		omittedEvents: 0
	}), now);
	return {
		now,
		records,
		scope: {
			scope: ATLAS_HISTORY,
			revision: "db733ed5-cfa2-4cc6-aad7-a2bb77d3632e",
			readAt: NOW,
			expiresAt: NOW + HISTORY_AGE,
			evidenceOffset: 0,
			project: ATLAS,
			source: "Desktop",
			refresh: scenario === "live" ? "ok" : "stale",
			coverage: records.coverage
		}
	};
}
function buildReceiverDemo$1(scenario, reader) {
	const live = scenario === "live" || scenario === "lost";
	const projects = scenario === "off" ? [] : [project(177, "Atlas", live, [task("offline-maps/Aa", "Implementation", "Desktop", 26), task("offline-maps/Aa", "Review", "Laptop", 8)], reader), project(178, "Mosaic", live, [task("color-tools/3", "Implementation", "Laptop", 18), task(null, "Planning", "Desktop", 6)], reader)];
	return {
		now: NOW,
		documents: [],
		stale: [],
		sections: [...projects.map((data) => ({
			name: `project:${data.id}`,
			data
		})), {
			name: "overview",
			data: overviewOf(projects)
		}]
	};
}
function phoneStudyReceiver({ sections, now }, reader) {
	const inbox = sections.find((section) => section.name === "inbox");
	const paused = new Set(inbox?.data.questions.filter((question) => question.state === "open").map((question) => question.sliceRef));
	const projects = sections.flatMap(({ data }) => {
		if (!("state" in data) || data.state !== "available") return [];
		const source = data.name === "Grove" ? MACHINES[1] : MACHINES[0];
		const tasks = data.tasks.filter((task) => isRunning(task) && !paused.has(task.sliceRef)).map(({ id, role, sliceRef, startedAt, quietSince }) => ({
			...task(sliceRef, role, source, 0),
			id,
			startedAt,
			quietSince,
			reportedAt: (/* @__PURE__ */ new Date(now - SECOND$1)).toISOString(),
			expiresAt: now + MINUTE$10
		}));
		const { section } = demoProject({
			number: 0,
			name: data.name,
			now,
			plans: []
		}, reader);
		return [{
			...section,
			id: data.id,
			progress: null,
			tasks,
			activeCount: {
				coverage: "complete",
				verified: tasks.length
			},
			sharing: {
				localOnly: false,
				receiver: null,
				waits: [],
				activityCoverage: "complete",
				sources: [{
					name: source,
					status: "current",
					lastContact: now,
					lastRead: now - SECOND$1,
					expiresAt: now + MINUTE$10
				}]
			}
		}];
	});
	return {
		now,
		documents: [],
		stale: [],
		sections: [...projects.map((data) => ({
			name: `project:${data.id}`,
			data
		})), {
			name: "overview",
			data: overviewOf(projects)
		}]
	};
}
function project(number, name, live, tasks, reader) {
	const { section } = demoProject({
		number,
		name,
		now: NOW,
		plans: []
	}, reader);
	const sources = MACHINES.map((name, index) => {
		const lastContact = NOW - (live ? (index + 1) * 3 * SECOND$1 : (index === 0 ? 18 : 42) * MINUTE$10);
		return {
			name,
			status: live ? "current" : "no report",
			lastContact,
			lastRead: lastContact - SECOND$1,
			...live ? { expiresAt: lastContact + MINUTE$10 } : {}
		};
	});
	return {
		...section,
		progress: null,
		tasks: live ? tasks : [],
		sources: {
			...section.sources,
			plans: "unavailable",
			assignments: "unavailable",
			worktrees: "unavailable",
			assignmentsObservedAt: null,
			worktreesTotal: null
		},
		activeCount: {
			coverage: live ? "complete" : "incomplete",
			verified: live ? tasks.length : 0
		},
		sharing: {
			localOnly: false,
			receiver: null,
			waits: live && section.id === ATLAS ? [{
				id: "atlas-ci",
				machine: MACHINES[0],
				sliceRef: "offline-maps/5",
				state: "ci",
				at: NOW - 20 * SECOND$1,
				expiresAt: NOW + 54 * SECOND$1
			}] : [],
			sources,
			activityCoverage: live ? "complete" : "unknown"
		}
	};
}
function task(sliceRef, role, machine, minutes) {
	const read = NOW - 6 * SECOND$1;
	return {
		id: sliceRef === "offline-maps/Aa" && machine === "Desktop" && role === "Implementation" ? DESKTOP_GRANT + ":" + idOf(182) : `demo-receiver-${machine}-${role}`,
		title: sliceRef ?? "Plan the next release",
		sliceRef,
		role,
		machine,
		model: null,
		source: null,
		state: "started",
		active: true,
		evidence: "current",
		expiresAt: read + MINUTE$10,
		reportedAt: new Date(read).toISOString(),
		startedAt: (/* @__PURE__ */ new Date(NOW - minutes * MINUTE$10)).toISOString(),
		endedAt: null,
		quietSince: null,
		note: null,
		noteAt: null,
		rationale: null,
		prOpenedAt: null,
		ciGreenAt: null,
		harness: null,
		subscription: null,
		learning: null,
		poolIds: []
	};
}
function receiverDemoWorkspace(scenario, now) {
	if (scenario === "phone") {
		const questions = phoneStudyQuestions(now);
		const snapshots = [{
			project: idOf(161),
			source: MACHINES[0],
			rows: questions.filter((row) => row.ref !== "search/3")
		}, {
			project: idOf(162),
			source: MACHINES[1],
			rows: questions.filter((row) => row.ref === "search/3")
		}].map(({ project, source, rows }) => {
			const questions = rows.map(({ number, text, askedAt, ref }) => {
				const [plan, slice] = ref.split("/");
				return {
					id: idOf(number),
					text,
					askedAt,
					deadline: null,
					...plan && slice ? {
						plan,
						slice
					} : {}
				};
			});
			return {
				kind: "questions",
				project,
				source,
				questions,
				lastRead: now,
				refresh: "ok",
				expiresAt: snapshotDeadline({
					kind: "questions",
					questions,
					readAt: now
				}, now, now)
			};
		});
		return workspaceView.parse({
			now,
			snapshots,
			availability: {
				questions: "last-known",
				plans: "unknown",
				quota: "unknown"
			}
		});
	}
	if (scenario === "off") return workspaceView.parse({
		now,
		availability: {
			plans: "off",
			questions: "off",
			quota: "off"
		},
		snapshots: []
	});
	const live = scenario === "live" || scenario === "lost";
	const desktop = live ? NOW : NOW - 19 * MINUTE$10;
	const laptop = live ? NOW : NOW - 43 * MINUTE$10;
	const questionRead = scenario === "sleep-expired" ? NOW - 24 * HOUR$3 - 10 * MINUTE$10 : laptop;
	const timestamps = (result) => ({
		lastRead: result.readAt,
		expiresAt: snapshotDeadline(result, result.readAt, result.readAt),
		refresh: "ok"
	});
	const plan = (project, key, merged, ongoing, count, readAt, source) => {
		const plans = [{
			key,
			state: "active",
			slices: Array.from({ length: count }, (_, index) => ({
				id: key === "offline-maps" && index === 3 ? "Aa" : String(index + 1),
				state: index < merged ? "merged" : index < merged + ongoing ? "in progress" : index === count - 1 ? "authorized" : "proposed"
			}))
		}];
		return {
			kind: "plans",
			project,
			source,
			plans,
			...timestamps({
				kind: "plans",
				plans,
				readAt
			})
		};
	};
	const questions = scenario === "sleep-empty" ? [] : [{
		id: idOf(179),
		text: "Keep the last-used palette for this project?",
		deadline: NOW + HOUR$3
	}];
	const snapshots = currentSnapshots([
		plan(ATLAS, "offline-maps", 3, 2, 7, desktop, "Desktop"),
		plan(MOSAIC, "color-tools", 2, 1, 5, laptop, "Laptop"),
		{
			kind: "questions",
			project: MOSAIC,
			source: "Laptop",
			questions,
			...timestamps({
				kind: "questions",
				questions,
				readAt: questionRead
			})
		},
		...[
			"codex",
			"claude",
			"antigravity"
		].map((provider, index) => {
			const reading = {
				provider,
				remainingPercent: [
					72,
					38,
					14
				][index] ?? 0,
				resetAt: NOW + (index === 2 ? 21 : 48) * HOUR$3
			};
			const readAt = live ? NOW - 2 * MINUTE$10 : NOW - 22 * MINUTE$10;
			return {
				kind: "quota",
				pool: idOf(180 + index),
				window: "weekly",
				source: "Desktop",
				reading,
				...timestamps({
					kind: "quota",
					reading,
					readAt
				})
			};
		})
	], now);
	const availability = (kind) => snapshots.some((row) => row.kind === kind) ? "last-known" : "unknown";
	return workspaceView.parse({
		now,
		snapshots,
		availability: {
			plans: availability("plans"),
			questions: availability("questions"),
			quota: availability("quota")
		}
	});
}

// demo/index.ts
const PHONE_NOW = Date.UTC(2026, 11, 19, 14, 32);
const TIMELINE_NOW = Date.UTC(2026, 11, 19, 0, 48);
const EMPTY_INBOX = {
	name: "inbox",
	data: {
		questions: [],
		replies: [],
		readPlans: []
	}
};
const NO_DEVICES = {
	name: "devices",
	data: { devices: [] }
};
function buildDemo(scenario, reader) {
	switch (scenario) {
		case "combined": return phoneDemo(false, reader, true);
		case "busy":
		case "quiet": return phoneDemo(scenario === "quiet", reader);
		case "timeline": {
			const { section, documents } = demoProject({
				number: 161,
				name: "Atlas",
				now: TIMELINE_NOW,
				plans: TIMELINE_PLANS,
				sessions: SESSIONS
			}, reader);
			return demoOf(TIMELINE_NOW, [section], documents, [
				{
					name: "quota",
					data: timelineQuota(TIMELINE_NOW)
				},
				EMPTY_INBOX,
				NO_DEVICES
			]);
		}
		case "trouble": {
			const { now, sections, documents } = phoneDemo(false, reader);
			const projects = sections.flatMap(({ data }) => "state" in data ? [data] : []).map((project) => project.name === "Relay" ? {
				id: project.id,
				name: project.name,
				state: "unavailable",
				reason: "invalid-data"
			} : project);
			return {
				...demoOf(now, projects, documents, sections.filter(({ name }) => name !== "overview" && !name.startsWith("project:"))),
				stale: projects.filter(({ name }) => name === "Grove").map(({ id }) => `project:${id}`)
			};
		}
		case "empty": return demoOf(PHONE_NOW, [], [], [
			{
				name: "quota",
				data: {
					coverage: "unavailable",
					pools: []
				}
			},
			EMPTY_INBOX,
			NO_DEVICES
		]);
	}
}
function buildReceiverDemo(scenario, reader) {
	return scenario === "phone" ? phoneStudyReceiver(phoneDemo(false, reader), reader) : buildReceiverDemo$1(scenario, reader);
}
function phoneDemo(quiet, reader, combined = false) {
	const now = PHONE_NOW;
	const decided = syncPlan("Defines what happens for each kind of conflict. The later change wins, and an edit brings a deleted record back.");
	const atlas = demoProject({
		number: 161,
		name: "Atlas",
		now,
		plans: atlasPlans(quiet),
		worktreePlans: [{
			plan: decided,
			branch: "sync-3"
		}]
	}, reader);
	const projects = [
		atlas,
		demoProject({
			number: 162,
			name: "Grove",
			now,
			plans: GROVE_PLANS
		}, reader),
		demoProject({
			number: 163,
			name: "Relay",
			now,
			plans: RELAY_PLANS,
			worktreePlans: [{
				plan: HOOKS,
				branch: "plan-hooks"
			}],
			decision: quiet ? null : KEY_TEST
		}, reader)
	];
	const documents = projects.flatMap((project) => project.documents);
	const seen = quiet ? CONFLICT_RULES : EARLIER_CONFLICT_RULES;
	const earlierSync = reader.content(fileOf(syncPlan(seen)), indexText(atlasPlans(quiet)));
	const inbox = (quiet ? quietInbox : busyInbox)({
		now,
		documents,
		projectOf: (plan) => documents.find((document) => document.plan === plan)?.projectId ?? "",
		conflictRules: {
			document: {
				...earlierSync,
				projectId: atlas.section.id,
				source: { kind: "default" }
			},
			text: seen
		}
	});
	return demoOf(now, projects.map(({ section }) => combined && section.name === "Atlas" ? machinesDemo(section, now) : section), documents, [
		{
			name: "quota",
			data: phoneQuota(now)
		},
		{
			name: "inbox",
			data: inbox
		},
		{
			name: "devices",
			data: pairedDevices(now)
		}
	]);
}
function demoOf(now, projects, documents, others) {
	return {
		now,
		documents,
		stale: [],
		sections: [
			...projects.map((data) => ({
				name: `project:${data.id}`,
				data
			})),
			{
				name: "overview",
				data: overviewOf(projects)
			},
			...others
		]
	};
}
function machinesDemo(section, now) {
	const expiresAt = now + 6e4;
	const tasks = section.tasks.map((task) => isRunning(task) ? {
		...task,
		machine: "Desktop",
		expiresAt
	} : task);
	const current = tasks.find((task) => task.sliceRef !== null && isRunning(task) && task.quietSince === null);
	if (current) tasks.push({
		...current,
		id: "demo-laptop-review",
		role: "Review",
		machine: "Laptop",
		note: null,
		noteAt: null
	});
	return {
		...section,
		tasks,
		sharing: {
			localOnly: false,
			receiver: null,
			waits: [{
				id: "demo-laptop-wait",
				machine: "Laptop",
				sliceRef: "worker-sync/28",
				state: "ci",
				at: now - 2e4,
				expiresAt
			}],
			sources: [{
				name: "Laptop",
				status: "current",
				lastContact: now,
				expiresAt: now + 6e4
			}, {
				name: "Spare PC",
				status: "offline",
				lastContact: now - 12e4
			}]
		},
		activeCount: {
			...section.activeCount,
			coverage: "incomplete"
		}
	};
}

// server/demo-home/index.ts
const PREFIX = "upshot-demo-";
const MARK = "demo";
function createDemoHome(receiver) {
	const home = mkdtempSync(join(realpathSync.native(tmpdir()), PREFIX));
	openPrivateFolder(home, { create: true }).write(MARK, receiver ?? "");
	return home;
}
function readReceiverDemo(home) {
	if (!isDemoHome(home)) return void 0;
	return receiverDemoOf(openPrivateFolder(home, { create: false })?.read(MARK) ?? "");
}
function isDemoHome(home) {
	if (!basename(home).startsWith(PREFIX)) return false;
	try {
		const real = realpathSync.native(home);
		return dirname(real) === realpathSync.native(tmpdir()) && (openPrivateFolder(real, { create: false })?.read(MARK) ?? null) !== null;
	} catch {
		return false;
	}
}
function clearDemoHome(home) {
	if (!isDemoHome(home)) return;
	const folder = openPrivateFolder(home, { create: true });
	for (const suffix of [
		"",
		"-wal",
		"-shm"
	]) removeFile(folder.file(`dashboard.sqlite${suffix}`));
}
async function removeDemoHome(home) {
	if (!isDemoHome(home)) return;
	if (!relative(realpathSync.native(home), realpathSync.native(process.cwd())).startsWith("..")) process.chdir(dirname(home));
	await rm(home, {
		recursive: true,
		force: true,
		maxRetries: 10,
		retryDelay: 100
	});
}

// server/instance/index.ts
const FILE$4 = "server.json";
const RECEIVER_FILE = "private-receiver.json";
function receiverConfigured(folder) {
	return folder.read(RECEIVER_FILE) !== null;
}
const recordSchema = object({
	port: int().min(1).max(65535),
	run: object({
		id: string(),
		pid: int().positive(),
		control: string()
	}).nullable()
});
function hasServerRecord(folder) {
	return folder.read(FILE$4) !== null;
}
function readRecord(folder) {
	const text = folder.read(FILE$4);
	if (text === null) return null;
	try {
		return recordSchema.parse(JSON.parse(text));
	} catch {
		return null;
	}
}
function writeRecord(folder, record) {
	folder.write(FILE$4, `${JSON.stringify(record)}\n`);
}

// server/installed/copies.ts
const VERSIONS = "versions";
const MANIFEST = "build.json";
const manifestSchema = object$1({
	version: string$1().check(_regex(/^\d[0-9A-Za-z.+-]{0,60}$/)),
	build: string$1().check(_regex(/^[0-9a-f]{12}$/)),
	files: record(string$1().check(_regex(/^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/)), string$1())
});
function nameOf({ version, build }) {
	return `${version}-${build}`;
}
function buildOf(name) {
	return {
		version: name.slice(0, -13),
		build: name.slice(-12)
	};
}
function copyFolder(folder, name) {
	return join(folder.path, VERSIONS, name);
}
function readManifest(folder) {
	return manifestSchema.parse(JSON.parse(fs.readFileSync(join(folder, MANIFEST), "utf8")));
}
function readBuild(folder) {
	const { version, build } = readManifest(folder);
	return {
		version,
		build
	};
}
function refuseLink(path) {
	if (fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() !== true) return;
	throw new Error(`${path} is a link. Nothing behind it was changed. Move it somewhere else, then try again.`);
}
function hasCopy(folder, name) {
	return [folder.file(VERSIONS), copyFolder(folder, name)].every((path) => fs.lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true);
}
function isIntactIn(path, name) {
	try {
		const manifest = readManifest(path);
		return nameOf(manifest) === name && Object.entries(manifest.files).every(([file, hash]) => createHash("sha256").update(fs.readFileSync(join(path, file))).digest("hex") === hash);
	} catch {
		return false;
	}
}
async function installCopy(folder, source) {
	const manifest = readManifest(source);
	const name = nameOf(manifest);
	const target = copyFolder(folder, name);
	refuseLink(folder.file(VERSIONS));
	refuseLink(target);
	if (isIntactIn(target, name)) return name;
	const pending = copyFolder(folder, `.${randomUUID()}`);
	try {
		for (const file of [...Object.keys(manifest.files), MANIFEST]) {
			fs.mkdirSync(dirname(join(pending, file)), {
				recursive: true,
				mode: 448
			});
			fs.copyFileSync(join(source, file), join(pending, file), fs.constants.COPYFILE_EXCL);
		}
		if (!isIntactIn(pending, name)) throw new Error("This plugin's built files are damaged. Install Upshot again.");
		await removeFolder(target, 5);
		replace(pending, target);
	} finally {
		await removeFolder(pending, 5);
	}
	return name;
}
function removeFolder(path, maxRetries) {
	return fs.promises.rm(path, {
		recursive: true,
		force: true,
		maxRetries
	});
}
async function keepCopies(folder, names) {
	const versions = folder.file(VERSIONS);
	refuseLink(versions);
	if (!fs.existsSync(versions)) return;
	for (const name of fs.readdirSync(versions)) {
		const path = join(versions, name);
		if (names.includes(name) || fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true) continue;
		try {
			await removeFolder(path, 2);
		} catch {}
	}
	if (fs.readdirSync(versions).length === 0) fs.rmdirSync(versions);
}

// server/installed/state.ts
const STATE_FILE = "startup.json";
const LOCK_LIMIT = 2e4;
const nameSchema = string$1().check(_regex(/^\d[0-9A-Za-z.+-]{0,60}-[0-9a-f]{12}$/));
const crashSchema = looseObject({
	at: number(),
	build: string$1(),
	reason: string$1()
});
const END_REASONS = [
	"crashed",
	"damaged",
	"other-server",
	"data-newer",
	"data-unreadable",
	"data-unsafe"
];
const stateSchema = looseObject({
	current: nullable(nameSchema),
	previous: nullable(nameSchema),
	wanted: boolean(),
	node: string$1(),
	python: string$1(),
	failed: array(crashSchema),
	lastCrash: nullable(crashSchema),
	ended: nullable(looseObject({
		at: number(),
		reason: string$1()
	}))
});
const NOTHING = {
	current: null,
	previous: null,
	wanted: false,
	node: "",
	python: "",
	failed: [],
	lastCrash: null,
	ended: null
};
function readState(folder) {
	const text = folder.read(STATE_FILE);
	if (text === null) return NOTHING;
	try {
		return stateSchema.parse(JSON.parse(text));
	} catch {
		return NOTHING;
	}
}
async function changeState(folder, change, finish = () => Promise.resolve()) {
	const release = await waitForLock(folder, "startup.lock", LOCK_LIMIT);
	if (release === null) throw new Error("Another Upshot command is changing how the dashboard starts. Try again in a moment.");
	try {
		const before = readState(folder);
		const after = await change(before);
		if (after === before) return after;
		folder.write(STATE_FILE, `${JSON.stringify(after, null, 2)}\n`);
		await finish(after);
		return after;
	} finally {
		release();
	}
}
function hasFailed(state, build) {
	return state.failed.some((failure) => failure.build === build);
}

// server/steps/index.ts
async function tryEach(...steps) {
	const failures = [];
	for (const step of steps) try {
		await step();
	} catch (error) {
		failures.push(error instanceof Error ? error : new Error(String(error)));
	}
	return failures;
}
function messagesOf(failures) {
	return failures.map(({ message }) => message).join("\n");
}

// server/installed/versions.ts
function compareVersions(one, other) {
	const [first, second] = [parse(one), parse(other)];
	const release = compareParts(first.release, second.release);
	if (release !== 0) return release;
	if (first.preview.length === 0 || second.preview.length === 0) return second.preview.length - first.preview.length;
	return compareParts(first.preview, second.preview);
}
function parse(version) {
	const [text = ""] = version.split("+");
	const dash = text.indexOf("-");
	return dash < 0 ? {
		release: text.split("."),
		preview: []
	} : {
		release: text.slice(0, dash).split("."),
		preview: text.slice(dash + 1).split(".")
	};
}
function compareParts(first, second) {
	for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
		const [one, other] = [first[index], second[index]];
		if (one === void 0 || other === void 0) return one === void 0 ? -1 : 1;
		if (one === other) continue;
		const [isNumber, isOtherNumber] = [/^\d+$/.test(one), /^\d+$/.test(other)];
		if (isNumber && isOtherNumber && Number(one) !== Number(other)) return Number(one) - Number(other);
		if (isNumber !== isOtherNumber) return isNumber ? -1 : 1;
		if (!isNumber) return one < other ? -1 : 1;
	}
	return 0;
}

// server/installed/update.ts
function judge(plugin, current, state, { replace, retry }) {
	if (hasFailed(state, plugin.build) && !retry) return "failed";
	const order = compareVersions(plugin.version, current.version);
	if (order === 0 && plugin.build === current.build) return "same";
	if (order > 0 || replace) return "newer";
	return order < 0 ? "older" : "different";
}
const STABLE = ["launcher.mjs", "login.pyw"];
async function installBuild(folder, source, force, programs) {
	const plugin = readBuild(source);
	let verdict = "newer";
	await changeState(folder, async (before) => {
		const runs = before.current === null || hasFailed(before, buildOf(before.current).build) ? plugin : buildOf(before.current);
		verdict = judge(plugin, runs, before, force);
		if (verdict === "failed") return before;
		const state = {
			...before,
			node: fs.existsSync(before.node) && programs.python === void 0 ? before.node : programs.node,
			python: programs.python ?? before.python,
			wanted: true
		};
		const current = nameOf(plugin);
		if (verdict === "older" || verdict === "different") return state;
		await installCopy(folder, source);
		for (const file of STABLE) {
			const text = fs.readFileSync(join(copyFolder(folder, current), file), "utf8");
			if (folder.read(file) !== text) folder.write(file, text);
		}
		const previous = before.current === current ? before.previous : before.current;
		const kept = previous === null || hasFailed(before, buildOf(previous).build) ? null : previous;
		return {
			...state,
			current,
			previous: kept,
			failed: before.failed.filter(({ build }) => build !== plugin.build),
			ended: null
		};
	}, ({ current, previous }) => keepCopies(folder, [current, previous]));
	return verdict;
}
async function removeInstalled(folder, isUnused = () => Promise.resolve(true)) {
	await changeState(folder, async (state) => await isUnused() ? {
		...state,
		current: null,
		previous: null,
		wanted: false,
		node: "",
		python: "",
		lastCrash: null,
		ended: null
	} : state, async ({ failed }) => {
		const failures = await tryEach(() => keepCopies(folder, []), ...(failed.length === 0 ? [...STABLE, STATE_FILE] : STABLE).map((file) => () => {
			removeFile(folder.file(file));
		}));
		if (failures.length > 0) throw new Error(messagesOf(failures));
	});
}

// server/identity/index.ts
const FILE$3 = "installation-key.pem";
const FORM = { dsaEncoding: "ieee-p1363" };
function randomText() {
	return randomBytes(32).toString("base64url");
}
var Identity = class {
	#key;
	constructor(key = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey) {
		this.#key = key;
	}
	get publicKey() {
		return createPublicKey(this.#key).export({
			type: "spki",
			format: "der"
		}).toString("base64url");
	}
	prove(address, run, challenge) {
		return sign("sha256", Buffer.from(proofText(address, run, challenge)), {
			key: this.#key,
			...FORM
		}).toString("base64url");
	}
	proves(address, run, challenge, signature) {
		const key = {
			key: createPublicKey(this.#key),
			...FORM
		};
		return verify("sha256", Buffer.from(proofText(address, run, challenge)), key, Buffer.from(signature, "base64url"));
	}
	toPem() {
		return this.#key.export({
			type: "pkcs8",
			format: "pem"
		}).toString();
	}
};
function readIdentity(folder) {
	const pem = folder.read(FILE$3);
	if (pem === null) return null;
	try {
		return new Identity(createPrivateKey(pem));
	} catch {
		throw new Error(`${folder.file(FILE$3)} is damaged. Delete it to make a new key, which ends every sign-in.`);
	}
}
function openIdentity(folder) {
	const existing = readIdentity(folder);
	if (existing !== null) return existing;
	const identity = new Identity();
	folder.write(FILE$3, identity.toPem());
	return identity;
}

// server/port/index.ts
const HOST = "127.0.0.1";
const ATTEMPTS = 20;
const LOOK_DEADLINE = 1e3;
function randomPort() {
	return randomInt(2e4, 3e4);
}
async function listenOnFreePort(listen, saved, pickPort = randomPort) {
	for (let attempt = 1, port = saved ?? pickPort(); attempt <= ATTEMPTS; attempt += 1, port = pickPort()) {
		if (await isAnswered(port)) continue;
		try {
			await listen(port);
			return port;
		} catch (error) {
			if (!(error instanceof Error && "code" in error && (error.code === "EADDRINUSE" || error.code === "EACCES"))) throw error;
		}
	}
	throw Object.assign(/* @__PURE__ */ new Error("Every port that the dashboard's server tried is taken."), { code: "EADDRINUSE" });
}
async function isAnswered(port, timeout = LOOK_DEADLINE) {
	const { promise, resolve } = Promise.withResolvers();
	const socket = connect({
		host: HOST,
		port
	});
	socket.on("connect", () => {
		resolve(true);
	});
	socket.on("error", (error) => {
		resolve(!("code" in error && error.code === "ECONNREFUSED"));
	});
	const deadline = setTimeout(() => {
		resolve(true);
	}, timeout);
	const answered = await promise;
	clearTimeout(deadline);
	socket.destroy();
	return answered;
}

// server/database/migrations/activity.ts
const activity = {
	area: "activity",
	steps: [`CREATE TABLE reports (
      project TEXT NOT NULL,
      attempt TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (project, attempt, at)
    ) STRICT, WITHOUT ROWID`]
};

// server/database/migrations/devices.ts
const devices = {
	area: "devices",
	steps: [`CREATE TABLE phones (
    id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, name TEXT NOT NULL, paired INTEGER NOT NULL, seen INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE phone_access (id INTEGER PRIMARY KEY CHECK(id = 1), settings TEXT NOT NULL) STRICT;`]
};

// server/database/migrations/inbox.ts
const inbox = {
	area: "inbox",
	steps: [`CREATE TABLE inbox_sessions (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      started_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE inbox_questions (
      id TEXT PRIMARY KEY,
      session TEXT NOT NULL REFERENCES inbox_sessions (id),
      told INTEGER NOT NULL DEFAULT 0,
      record TEXT NOT NULL,
      project TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.projectId'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE INDEX inbox_questions_by_session ON inbox_questions (session, state);
    CREATE TABLE inbox_replies (
      id TEXT PRIMARY KEY,
      taken_by TEXT REFERENCES inbox_sessions (id),
      record TEXT NOT NULL,
      question TEXT GENERATED ALWAYS AS (record ->> '$.target.questionId'),
      project TEXT GENERATED ALWAYS AS (record ->> '$.target.projectId'),
      plan TEXT GENERATED ALWAYS AS (record ->> '$.target.plan'),
      state TEXT NOT NULL GENERATED ALWAYS AS (record ->> '$.state')
    ) STRICT;
    CREATE UNIQUE INDEX inbox_one_waiting_reply ON inbox_replies (question) WHERE state = 'waiting';
    CREATE INDEX inbox_comments ON inbox_replies (project, plan, state);
    CREATE TABLE inbox_read_plans (
      project TEXT NOT NULL,
      plan TEXT NOT NULL,
      hash TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (project, plan, hash)
    ) STRICT, WITHOUT ROWID`]
};

// server/database/migrations/quota.ts
const quota = {
	area: "quota",
	steps: [`CREATE TABLE quota_readers (
      provider TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      scope TEXT NOT NULL,
      credits INTEGER,
      credits_at INTEGER,
      problem TEXT,
      needs TEXT,
      failures INTEGER NOT NULL DEFAULT 0,
      unproven INTEGER NOT NULL DEFAULT 0,
      tried_at INTEGER,
      reading TEXT,
      run TEXT,
      run_until INTEGER
    ) STRICT`]
};

// server/database/migrations/settings.ts
const settings = {
	area: "settings",
	steps: ["CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT"]
};

// server/database/index.ts
const AREAS$1 = [
	activity,
	devices,
	inbox,
	quota,
	settings
];
const FILE$2 = "dashboard.sqlite";
const LOCK_WAIT_MS = 5e3;
const CHECK_MS$1 = 500;
var DatabaseRefused = class extends Error {
	reason;
	constructor(reason, cause) {
		super({
			newer: "The dashboard's data was written by a newer version of Upshot.",
			unreadable: "The dashboard's data file cannot be read.",
			unsafe: "The dashboard's data file is not a private file of its own."
		}[reason], { cause });
		this.name = "DatabaseRefused";
		this.reason = reason;
	}
};
function openDatabase(folder, areas = AREAS$1) {
	const file = join(folder, FILE$2);
	for (const suffix of [
		"",
		"-wal",
		"-shm"
	]) {
		const entry = lstatSync(file + suffix, { throwIfNoEntry: false });
		if (entry !== void 0 && (!entry.isFile() || entry.nlink > 1)) throw new DatabaseRefused("unsafe");
	}
	const sql = new DatabaseSync(file, { timeout: LOCK_WAIT_MS });
	try {
		versionsIn(sql, areas);
		turnOnLog(sql);
		sql.exec("PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON");
		migrate(sql, areas);
		return new SharedDatabase(sql);
	} catch (error) {
		sql.close();
		throw error instanceof DatabaseRefused ? error : new DatabaseRefused("unreadable", error);
	}
}
function turnOnLog(sql) {
	const limit = performance.now() + LOCK_WAIT_MS;
	for (;;) try {
		sql.exec("PRAGMA journal_mode = WAL");
		return;
	} catch (error) {
		if (!busySchema.safeParse(error).success || performance.now() > limit) throw error;
		Atomics.wait(PAUSE, 0, 0, 10);
	}
}
const PAUSE = new Int32Array(new SharedArrayBuffer(4));
const busySchema = object({ errcode: literal(5) });
const versionSchema = object({
	area: string(),
	version: int().positive()
});
function versionsIn(sql, areas) {
	const rows = sql.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'areas'").get() !== void 0 ? array$1(versionSchema).parse(sql.prepare("SELECT area, version FROM areas WHERE version > 0").all()) : [];
	const known = new Map(areas.map(({ area, steps }) => [area, steps.length]));
	if (rows.some(({ area, version }) => version > (known.get(area) ?? 0))) throw new DatabaseRefused("newer");
	return new Map(rows.map(({ area, version }) => [area, version]));
}
function migrate(sql, areas) {
	const behind = () => {
		const versions = versionsIn(sql, areas);
		return areas.filter(({ area, steps }) => (versions.get(area) ?? 0) < steps.length).map((one) => ({
			...one,
			from: versions.get(one.area) ?? 0
		}));
	};
	transaction(sql, "IMMEDIATE", () => {
		sql.exec("CREATE TABLE IF NOT EXISTS areas (area TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, changes INTEGER NOT NULL DEFAULT 0) STRICT");
		for (const { area, steps, from } of behind()) {
			for (const step of steps.slice(from)) sql.exec(step);
			sql.prepare("INSERT INTO areas (area, version) VALUES (?, ?) ON CONFLICT (area) DO UPDATE SET version = excluded.version").run(area, steps.length);
		}
	});
}
function transaction(sql, kind, work) {
	sql.exec(`BEGIN ${kind}`);
	try {
		const result = work();
		sql.exec("COMMIT");
		return result;
	} catch (error) {
		if (sql.isTransaction) sql.exec("ROLLBACK");
		throw error;
	}
}
var SharedDatabase = class {
	#sql;
	#watchers = /* @__PURE__ */ new Map();
	#timer;
	#dataVersion;
	#changes;
	constructor(sql) {
		this.#sql = sql;
		this.#dataVersion = this.#readDataVersion();
		this.#changes = this.#readChanges();
		this.#timer = setInterval(() => {
			this.#look();
		}, CHECK_MS$1);
		this.#timer.unref();
	}
	read(query) {
		return transaction(this.#sql, "DEFERRED", () => query(this.#sql));
	}
	write(area, change) {
		const result = transaction(this.#sql, "IMMEDIATE", () => {
			const changed = change(this.#sql);
			this.#sql.prepare("INSERT INTO areas (area, changes) VALUES (?, 1) ON CONFLICT (area) DO UPDATE SET changes = changes + 1").run(area);
			return changed;
		});
		this.#announce();
		return result;
	}
	watch(area, changed) {
		const watchers = this.#watchers.get(area) ?? /* @__PURE__ */ new Set();
		this.#watchers.set(area, watchers.add(changed));
		return () => {
			watchers.delete(changed);
		};
	}
	close() {
		clearInterval(this.#timer);
		this.#watchers.clear();
		if (this.#sql.isOpen) this.#sql.close();
	}
	#look() {
		try {
			const version = this.#readDataVersion();
			if (version === this.#dataVersion) return;
			this.#announce();
			this.#dataVersion = version;
		} catch {}
	}
	#announce() {
		const before = this.#changes;
		this.#changes = this.#readChanges();
		for (const [area, changes] of this.#changes) if (changes !== (before.get(area) ?? 0)) for (const changed of this.#watchers.get(area) ?? []) changed();
	}
	#readDataVersion() {
		return object({ data_version: number$1() }).parse(this.#sql.prepare("PRAGMA data_version").get()).data_version;
	}
	#readChanges() {
		const rows = array$1(object({
			area: string(),
			changes: number$1()
		})).parse(this.#sql.prepare("SELECT area, changes FROM areas").all());
		return new Map(rows.map(({ area, changes }) => [area, changes]));
	}
};

// server/http/problem.ts
var Problem = class extends Error {
	status;
	code;
	constructor(status, code, message) {
		super(message);
		this.status = status;
		this.code = code;
	}
};

// server/log/index.ts
const FILE$1 = "server.log";
const LIMIT$1 = 1048576;
const noLog = () => void 0;
function openLog(folder) {
	const file = folder.file(FILE$1);
	folder.ensure(FILE$1);
	if (statSync(file).size >= LIMIT$1) folder.write(FILE$1, "");
	return (event, details = {}) => {
		const { code, count } = details;
		const line = {
			at: (/* @__PURE__ */ new Date()).toISOString(),
			event,
			code: code === void 0 || /^[\w-]{1,60}$/.test(code) ? code : "unnamed",
			count
		};
		try {
			appendFileSync(file, `${JSON.stringify(line)}\n`);
		} catch {}
	};
}
function codeOf(error) {
	if (!(error instanceof Error)) return "unknown";
	return "code" in error && typeof error.code === "string" ? error.code : error.name;
}

// server/http/checks.ts
const SECURITY_HEADERS = {
	"cache-control": "no-store",
	"content-security-policy": [
		"default-src 'none'",
		"script-src 'self'",
		"style-src 'self'",
		"img-src 'self' data:",
		"font-src 'self'",
		"connect-src 'self'",
		"manifest-src 'self'",
		"worker-src 'self'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'"
	].join("; "),
	"cross-origin-opener-policy": "same-origin",
	"cross-origin-resource-policy": "same-origin",
	"referrer-policy": "no-referrer",
	"x-content-type-options": "nosniff",
	"x-frame-options": "DENY"
};
const READS = /* @__PURE__ */ new Set(["GET", "HEAD"]);
const FORWARDED = /^(?:tailscale-|x-forwarded-|forwarded$|x-real-ip$|via$)/;
function addChecks(server, checks) {
	server.decorateRequest("session", null);
	server.removeContentTypeParser("text/plain");
	server.addHook("onRequest", async (request, reply) => {
		reply.headers(SECURITY_HEADERS);
		const address = checks.address();
		const { phone } = checks;
		const login = request.headers["tailscale-user-login"];
		const marker = request.headers["x-upshot-check"];
		if (phone && request.url === "/api/proof") phone.observe(typeof marker === "string" ? marker : void 0, request.headers.host, typeof login === "string" ? login : void 0);
		if (address === null || !isOwnHost(request, address)) return reply.code(421).send();
		if (phone) {
			if (!phone.owner || login !== phone.owner || request.headers["tailscale-funnel-request"] !== void 0) return reply.code(403).send();
			if (!phone.ready() && request.url !== "/api/proof") return reply.code(503).send();
		}
		checkOrigin(request, address, phone !== void 0);
		if (checks.stopping()) throw new Problem(503, SERVER_STOPPING, "The dashboard's server is stopping. Open the dashboard again in a moment.");
		if (phone && request.routeOptions.url === "/api/pair" && phone.paired.state.kind !== "active") return reply.code(404).send();
		if (!READS.has(request.method) && !isJson(request)) throw new Problem(415, "json-only", "This server accepts only JSON.");
		if (!isPage(request)) checkAccess(request, checks);
	});
	server.setNotFoundHandler((request, reply) => {
		if (isPage(request)) return checks.sendPage(request, reply);
		throw new Problem(404, "not-found", "This server has nothing at that address.");
	});
	server.setErrorHandler((error, _request, reply) => sendProblem(reply, error, checks.log));
}
function isOwnHost(request, address) {
	return `${address?.startsWith("https://") ? "https" : "http"}://${request.headers.host ?? ""}` === address;
}
function refuseUnreadable(error, request, reply, { address, log }) {
	if (isOwnHost(request, address())) sendProblem(reply, error, log);
	else reply.code(421).headers(SECURITY_HEADERS).send();
}
function sendProblem(reply, error, log) {
	const problem = error instanceof Problem ? error : frameworkProblem(error);
	if (problem.status >= 500 && problem.code !== "stopping") log("request-failed", { code: codeOf(error) });
	return reply.code(problem.status).headers(SECURITY_HEADERS).send({ error: {
		code: problem.code,
		message: problem.message
	} });
}
function frameworkProblem(error) {
	const status = error instanceof Error && "statusCode" in error ? error.statusCode : 500;
	if (status === 413) return new Problem(413, "too-large", "The request is larger than this server accepts.");
	if (status === 415) return new Problem(415, "json-only", "This server accepts only JSON.");
	if (typeof status === "number" && status >= 400 && status < 500) return new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
	return new Problem(500, "internal", "Something went wrong in the dashboard's server. Try again.");
}
function checkOrigin(request, address, phone) {
	const { headers } = request;
	if (!phone && Object.keys(headers).some((name) => FORWARDED.test(name))) throw new Problem(403, "forwarded", "This address does not accept forwarded requests.");
	const { origin, "sec-fetch-site": site } = headers;
	const fromAnotherOrigin = origin !== void 0 && origin !== address;
	const fromAnotherSite = site !== void 0 && site !== "same-origin" && site !== "none";
	if (!(isPage(request) ? !fromAnotherOrigin && (!fromAnotherSite || isNavigation(request)) : !fromAnotherOrigin && !fromAnotherSite && (origin === address || READS.has(request.method) && site === "same-origin"))) throw new Problem(403, "cross-site", "Only the dashboard's own page may ask this.");
}
function isPage(request) {
	if (request.is404) return isNavigation(request) && !/^\/api(?:[/?]|$)/.test(request.url);
	return request.routeOptions.config.access === "page";
}
function isNavigation({ method, headers }) {
	return method === "GET" && headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document";
}
function isJson(request) {
	return /^application\/json\s*(?:;|$)/i.test(request.headers["content-type"] ?? "");
}
function checkAccess(request, { sessions, control, phone }) {
	const access = request.is404 ? "session" : request.routeOptions.config.access ?? "session";
	if (access === "open") return;
	if (access === "machine-proof") {
		if (!phone || request.headers.authorization !== void 0 || request.headers["sec-fetch-site"] !== void 0 || request.url !== request.routeOptions.url) throw new Problem(403, "machine-proof-needed", "Use a paired machine's private channel.");
		return;
	}
	const [, scheme, secret = ""] = /^(Bearer|Upshot-Command) ([\w-]{43})$/.exec(request.headers.authorization ?? "") ?? [];
	if (access === "command") {
		if (scheme !== "Upshot-Command" || !isSame(secret, control)) throw signInNeeded();
		return;
	}
	if (scheme !== "Bearer") throw signInNeeded();
	const session = sessions.find(secret);
	if (session === "signed-out") throw new Problem(401, SIGNED_OUT$1, "You signed out of the dashboard.");
	if (session === "session-ended") throw new Problem(401, SESSION_ENDED, "This sign-in has ended. Open the dashboard again.");
	if (!READS.has(request.method) && !session.mayWrite()) throw new Problem(429, "too-many-writes", "That was a lot at once. Wait a minute, then try again.");
	request.session = session;
}
function signInNeeded() {
	return new Problem(401, "sign-in-needed", "This needs a sign-in. Open the dashboard again.");
}
function isSame(a, b) {
	const [left, right] = [a, b].map((text) => createHash("sha256").update(text).digest());
	return left !== void 0 && right !== void 0 && timingSafeEqual(left, right);
}

// server/http/index.ts
function route(description) {
	return define(description, "session", (input) => {
		const { session } = input.request;
		if (session === null) throw new Error("A session route ran without a session.");
		return description.handle({
			...input,
			session
		});
	});
}
function routeWithoutSession(description) {
	return define(description, description.access, description.handle);
}
const noBody = _undefined();
const emptyBody = strictObject({});
function define(description, access, handle) {
	const { method, path, audience = "pc", body } = description;
	return {
		method,
		path,
		audience,
		access,
		handle: (request, reply) => {
			const checked = body.safeParse(request.body);
			if (!checked.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
			return handle({
				body: checked.data,
				request,
				reply
			});
		}
	};
}
function addRoutes(server, routes) {
	for (const { method, path: url, access, handle } of routes) server.route({
		method,
		url,
		config: { access },
		handler: async (request, reply) => handle(request, reply)
	});
}

// server/inbox/plans.ts
const LONGEST_EXCERPT = 400;
const BELIEVED_GONE_AFTER = 12e4;
function paragraphsIn(blocks) {
	const keys = new Set(blocks.map(({ paragraph }) => paragraphKey(paragraph)));
	return (paragraph) => keys.has(paragraphKey(paragraph));
}
var LivePlans = class {
	#data;
	#now;
	#missingSince = /* @__PURE__ */ new Map();
	constructor(data, now) {
		this.#data = data;
		this.#now = now;
	}
	placeOf({ projectId, plan, source, paragraph }) {
		const document = this.#data.plan(projectId, plan, source);
		if (document === null) return "version-gone";
		const block = document.blocks.find((one) => paragraphKey(one.paragraph) === paragraphKey(paragraph));
		return block === void 0 ? "paragraph-changed" : {
			source: document.source,
			excerpt: excerptOf(block)
		};
	}
	isProposed(read) {
		return this.#versions(read).some(({ hash, state }) => hash === read.hash && state === "proposed");
	}
	isCurrent(read) {
		return this.#project(read.projectId) === null || this.#versions(read).some(({ hash }) => hash === read.hash);
	}
	fateOf(target) {
		const { projectId, plan, source, paragraph } = target;
		const project = this.#project(projectId);
		if (project === null || this.#data.sections.get(`project:${projectId}`)?.stale !== null) return "stays";
		const documents = this.#versions(target).map((version) => ({
			source: version.source,
			document: this.#data.plan(projectId, plan, version.source)
		}));
		const own = documents.find((one) => isSameSource(one.source, source));
		const key = JSON.stringify([
			projectId,
			plan,
			source.kind === "worktree" ? source.id : null
		]);
		if (own !== void 0) {
			this.#missingSince.delete(key);
			return own.document === null || has(own.document, paragraph) ? "stays" : "paragraph-changed";
		}
		const certainty = howGone(project, source);
		if (certainty === "unknown") return "stays";
		if (certainty === "unlikely") {
			const since = this.#missingSince.get(key) ?? this.#now();
			this.#missingSince.set(key, since);
			if (this.#now() - since < BELIEVED_GONE_AFTER) return "stays";
		}
		return documents.filter((one) => one.source.kind === "default" || source.kind === "worktree" && certainty === "unlikely").find(({ document }) => has(document, paragraph))?.source ?? "version-gone";
	}
	#versions({ projectId, plan }) {
		return this.#project(projectId)?.planVersions.filter((version) => version.plan === plan) ?? [];
	}
	#project(projectId) {
		const section = this.#data.sections.get(`project:${projectId}`);
		return section !== void 0 && "state" in section.data && section.data.state === "available" ? section.data : null;
	}
};
function howGone({ planVersions, worktrees, sources }, source) {
	if (sources.plans === "unavailable" && !sources.noPlans && !planVersions.some((version) => version.source.kind === "default")) return "unknown";
	if (source.kind === "default") return "unlikely";
	const worktree = worktrees.find(({ id }) => id === source.id);
	if (worktree !== void 0) return worktree.prunable ? "certain" : "unlikely";
	return sources.worktrees === "available" && sources.worktreesTotal === null ? "certain" : "unknown";
}
function has(document, paragraph) {
	return document !== null && paragraphsIn(document.blocks)(paragraph);
}
function excerptOf(block) {
	const text = textOf(block).replace(/\s+/g, " ").trim();
	return text.length <= LONGEST_EXCERPT ? text : `${text.slice(0, 399).replace(/[\uD800-\uDBFF]$/, "")}…`;
}
function textOf(block) {
	switch (block.type) {
		case "heading":
		case "paragraph":
		case "item": return plainText$1(block.text);
		case "code":
		case "html": return block.text;
		case "table": return [block.header, ...block.rows].map((row) => row.map(plainText$1).join(" | ")).join("\n");
		case "rule": return "";
	}
}

// server/inbox/refused.ts
var Refused = class extends Error {
	kind;
	code;
	constructor(kind, code, message) {
		super(message);
		this.name = "Refused";
		this.kind = kind;
		this.code = code;
	}
};
const BUSY = 5;
const FULL = 13;
const sqliteErrorSchema = object({ errcode: int() });
function storageRefusal(error) {
	const code = ((sqliteErrorSchema.safeParse(error).data ?? sqliteErrorSchema.safeParse(error instanceof Error ? error.cause : null).data)?.errcode ?? 0) & 255;
	if (code === BUSY) return new Refused("unsaved", "busy", "The dashboard's data is in use by another program. Nothing was changed. Try again.");
	return code === FULL ? new Refused("unsaved", "disk-full", "The disk is full, so nothing was changed. Make room, then try again.") : null;
}

// server/inbox/records.ts
const questionRows = array$1(object({
	record: string(),
	session: string()
}));
const replyRows = array$1(object({
	record: string(),
	taken_by: string().nullable()
}));
function questionsIn(sql, rest, ...values) {
	return questionRows.parse(sql.prepare(`SELECT record, session FROM inbox_questions ${rest}`).all(...values)).map(({ record, session }) => ({
		question: questionSchema.parse(JSON.parse(record)),
		session
	}));
}
function repliesIn(sql, rest, ...values) {
	return replyRows.parse(sql.prepare(`SELECT record, taken_by FROM inbox_replies ${rest}`).all(...values)).map(({ record, taken_by: takenBy }) => ({
		reply: replySchema$1.parse(JSON.parse(record)),
		takenBy
	}));
}
function addQuestion(sql, question, session) {
	sql.prepare("INSERT INTO inbox_questions (id, session, record) VALUES (?, ?, ?)").run(question.id, session, questionText(question));
}
function saveQuestion(sql, question) {
	sql.prepare("UPDATE inbox_questions SET record = ? WHERE id = ?").run(questionText(question), question.id);
}
function addReply(sql, reply, takenBy = null) {
	sql.prepare("INSERT INTO inbox_replies (id, taken_by, record) VALUES (?, ?, ?)").run(reply.id, takenBy, replyText(reply));
}
function saveReply(sql, reply, takenBy) {
	sql.prepare("UPDATE inbox_replies SET record = ?, taken_by = ? WHERE id = ?").run(replyText(reply), takenBy, reply.id);
}
function addReadPlan(sql, { projectId, plan, hash, readAt }) {
	sql.prepare("INSERT OR IGNORE INTO inbox_read_plans (project, plan, hash, read_at) VALUES (?, ?, ?, ?)").run(projectId, plan, hash, readAt);
}
function readPlansIn(sql) {
	return array$1(planReadSchema).parse(sql.prepare("SELECT project AS projectId, plan, hash, read_at AS readAt FROM inbox_read_plans ORDER BY read_at, project, plan, hash").all());
}
function questionText(question) {
	return JSON.stringify(questionSchema.parse(question));
}
function replyText(reply) {
	return JSON.stringify(replySchema$1.parse(reply));
}

// server/inbox/service.ts
const MOST_OPEN_QUESTIONS = 200;
const KEPT_FOR = 2592e6;
const AGENTS = {
	claude: "Claude",
	codex: "Codex",
	antigravity: "Antigravity",
	other: "An agent"
};
var Inbox = class {
	#database;
	#now;
	constructor(database, now) {
		this.#database = database;
		this.#now = now;
	}
	addSession({ id, provider }, key) {
		this.#write((sql) => sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, ?, ?, ?)").run(id, hashOf$1(key), provider, this.#time()));
	}
	findSession(key) {
		const row = this.#read((sql) => sql.prepare("SELECT id, provider FROM inbox_sessions WHERE key_hash = ?").get(hashOf$1(key)));
		return row === void 0 ? null : object({
			id: string(),
			provider: providerSchema
		}).parse(row);
	}
	ask(session, asked) {
		return this.#write((sql) => {
			if (questionsIn(sql, "WHERE project = ? AND state = 'open'", asked.projectId).length >= MOST_OPEN_QUESTIONS) throw new Refused("not-allowed", "too-many-questions", `This project has ${String(MOST_OPEN_QUESTIONS)} open questions already. Withdraw some first.`);
			const question = {
				...asked,
				id: randomUUID(),
				provider: session.provider,
				revision: 1,
				previous: null,
				askedAt: this.#time(),
				state: "open"
			};
			addQuestion(sql, question, session.id);
			return question;
		});
	}
	revise(session, id, { reason, ...changes }) {
		return this.#write((sql) => {
			const question = this.#ownOpenQuestion(sql, session, id);
			const { text, detail, options, allowText } = question;
			const next = {
				text: changes.text ?? text,
				detail: changes.detail === void 0 ? detail : changes.detail,
				options: changes.options ?? options,
				allowText: changes.allowText ?? allowText
			};
			if (JSON.stringify(next) === JSON.stringify({
				text,
				detail,
				options,
				allowText
			})) return question;
			const revised = {
				...question,
				...next,
				revision: question.revision + 1,
				previous: {
					text,
					reason,
					changedAt: this.#time()
				}
			};
			checkAnswerable(revised);
			saveQuestion(sql, revised);
			this.#outdateReply(sql, id, "question-changed");
			return revised;
		});
	}
	withdraw(session, id, because) {
		return this.#write((sql) => {
			const withdrawn = this.#closed(this.#ownOpenQuestion(sql, session, id), "withdrawn");
			saveQuestion(sql, withdrawn);
			this.#outdateReply(sql, id, because);
			return withdrawn;
		});
	}
	take(session, copy) {
		return this.#changeIfAny((sql) => {
			const replies = repliesIn(sql, "WHERE state = 'waiting' AND question IN (SELECT id FROM inbox_questions WHERE session = ?)", session.id);
			const dismissed = questionsIn(sql, "WHERE session = ? AND state = 'dismissed' AND told = 0", session.id).map(({ question }) => question);
			const comments = copy === null ? [] : waitingComments(sql, copy.projectId, copy.plan).map((comment) => ({
				...comment,
				fate: copy.fateOf(comment.target)
			}));
			const lost = comments.flatMap(({ reply, fate }) => fate === "there" || fate === "unknown" ? [] : [{
				reply,
				fate
			}]);
			const matching = comments.filter(({ target, fate }) => fate === "there" && copy?.has(target.paragraph));
			return replies.length + dismissed.length + lost.length + matching.length === 0 ? null : {
				replies,
				dismissed,
				lost,
				matching
			};
		}, (sql, { replies, dismissed, lost, matching }) => {
			const pickUp = (reply) => {
				const picked = {
					...reply,
					state: "picked-up",
					pickedUpAt: this.#time(),
					pickedUpBy: session.provider
				};
				saveReply(sql, picked, session.id);
				return picked;
			};
			for (const { reply, fate } of lost) this.#outdate(sql, reply, fate);
			const tell = sql.prepare("UPDATE inbox_questions SET told = 1 WHERE id = ?");
			for (const { id } of dismissed) tell.run(id);
			return {
				dismissed,
				comments: matching.map(({ reply }) => pickUp(reply)),
				replies: replies.flatMap(({ reply }) => {
					const [held] = reply.target.kind === "question" ? questionsIn(sql, "WHERE id = ?", reply.target.questionId) : [];
					if (held === void 0) return [];
					const question = this.#closed(held.question, "answered");
					saveQuestion(sql, question);
					return [{
						reply: pickUp(reply),
						question
					}];
				})
			};
		}) ?? {
			replies: [],
			comments: [],
			dismissed: []
		};
	}
	sourcesOfComments(projectId, plan) {
		return this.#read((sql) => waitingComments(sql, projectId, plan)).map(({ target }) => target.source);
	}
	hasOpenQuestion(session) {
		return this.#read((sql) => questionsIn(sql, "WHERE session = ? AND state = 'open'", session.id)).some(({ question }) => question.answerIn === "dashboard");
	}
	finish(session, id, result) {
		return this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (takenBy !== session.id) throw new Refused("not-allowed", "wrong-key", "This session did not take that, so it cannot finish it.");
			if (reply.state !== "picked-up") throw new Refused("conflict", "finished", reply.result === "Closed by you" ? "The person closed this, because it had no result for more than two hours. Nothing was changed." : "This is already finished. Nothing was changed.");
			const done = {
				...reply,
				state: "done",
				doneAt: this.#time(),
				result
			};
			saveReply(sql, done, takenBy);
			return done;
		});
	}
	send({ id, target, body }, from, placeOf) {
		return this.#write((sql) => {
			const [saved] = repliesIn(sql, "WHERE id = ?", id);
			if (saved !== void 0) {
				if (isSameTarget(saved.reply.target, target)) return saved.reply;
				throw new Refused("conflict", "edited", "Something else was saved under this ID.");
			}
			const reply = withLabel({
				id,
				target: target.kind === "question" ? this.#openTarget(sql, target, body) : commentTarget(target, body, placeOf),
				body,
				version: 1,
				state: "waiting",
				from,
				delivery: "checkpoint",
				sentAt: this.#time(),
				pickedUpAt: null,
				pickedUpBy: null,
				doneAt: null,
				outdatedAt: null,
				result: null
			}, this.#optionsOf(sql, target));
			addReply(sql, reply);
			return reply;
		});
	}
	edit({ id, version, body }, from) {
		return this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (reply.version > version && JSON.stringify(reply.body) === JSON.stringify(body)) return reply;
			switch (reply.state) {
				case "picked-up": throw new Refused("conflict", "picked-up", `${AGENTS[reply.pickedUpBy ?? "other"]} already picked this up. Your text was not sent.`);
				case "done": throw new Refused("conflict", "finished", "This is already finished. Your text was not sent.");
				case "outdated": throw new Refused("conflict", "outdated", "This is outdated, because what it was about changed. Your text was not sent.");
			}
			if (reply.version !== version) throw new Refused("conflict", "edited", "This was edited somewhere else. Your text was not sent.");
			if (reply.target.kind === "question") checkBody(this.#heldQuestion(sql, reply.target.questionId).question, body);
			else checkComment(body);
			const edited = withLabel({
				...reply,
				body,
				from,
				version: version + 1
			}, this.#optionsOf(sql, reply.target));
			saveReply(sql, edited, takenBy);
			return edited;
		});
	}
	close(id) {
		this.#write((sql) => {
			const { reply, takenBy } = this.#heldReply(sql, id);
			if (reply.result === "Closed by you") return;
			if (reply.state === "done") throw new Refused("conflict", "finished", "The agent finished this a moment ago.");
			if (!hasNoResult(reply, this.#now())) throw new Refused("conflict", "too-early", "You can close this once an agent has had it for two hours without a result.");
			saveReply(sql, {
				...reply,
				state: "done",
				doneAt: this.#time(),
				result: CLOSED_BY_PERSON
			}, takenBy);
		});
	}
	dismiss(questionId) {
		this.#write((sql) => {
			const { question } = this.#heldQuestion(sql, questionId);
			if (question.state === "dismissed") return;
			if (question.state !== "open") throw new Refused("conflict", "question-closed", question.state === "answered" ? "The agent already picked up your reply." : "The agent already withdrew this question.");
			saveQuestion(sql, this.#closed(question, "dismissed"));
			this.#outdateReply(sql, questionId, "dismissed");
		});
	}
	markRead(read) {
		this.#write((sql) => {
			addReadPlan(sql, {
				...read,
				readAt: this.#time()
			});
		});
	}
	openQuestionsFor(projectId) {
		return this.#read((sql) => questionsIn(sql, "WHERE project = ? AND state = 'open' ORDER BY record ->> '$.askedAt', id", projectId).map(({ question }) => question));
	}
	section() {
		return this.#read((sql) => ({
			questions: questionsIn(sql, "ORDER BY record ->> '$.askedAt', id").map(({ question }) => question),
			replies: repliesIn(sql, "ORDER BY record ->> '$.sentAt', rowid").map(({ reply }) => reply),
			readPlans: readPlansIn(sql)
		}));
	}
	settleComments(fateOf) {
		this.#changeIfAny((sql) => {
			const fates = waitingComments(sql).map(({ reply, target }) => ({
				reply,
				target,
				fate: fateOf(target)
			})).filter(({ fate }) => fate !== "stays");
			return fates.length === 0 ? null : fates;
		}, (sql, fates) => {
			for (const { reply, target, fate } of fates) if (typeof fate === "object") saveReply(sql, {
				...reply,
				target: {
					...target,
					source: fate
				}
			}, null);
			else if (fate !== "stays") this.#outdate(sql, reply, fate);
		});
	}
	forgetProjects(isRegistered) {
		this.#changeIfAny((sql) => {
			const rows = sql.prepare("SELECT project FROM inbox_questions UNION SELECT project FROM inbox_replies WHERE project IS NOT NULL UNION SELECT project FROM inbox_read_plans").all();
			const gone = array$1(object({ project: string() })).parse(rows).filter(({ project }) => !isRegistered(project));
			return gone.length === 0 ? null : gone;
		}, (sql, gone) => {
			for (const { project } of gone) {
				sql.prepare("DELETE FROM inbox_replies WHERE project = ?1 OR question IN (SELECT id FROM inbox_questions WHERE project = ?1)").run(project);
				sql.prepare("DELETE FROM inbox_questions WHERE project = ?").run(project);
				sql.prepare("DELETE FROM inbox_read_plans WHERE project = ?").run(project);
			}
		});
	}
	prune(isCurrent) {
		const limit = this.#limit();
		this.#changeIfAny((sql) => {
			const replies = repliesIn(sql, "WHERE state IN ('done', 'outdated')").map(({ reply }) => reply).filter(({ doneAt, outdatedAt }) => (doneAt ?? outdatedAt ?? limit) < limit);
			const questions = questionsIn(sql, "WHERE state <> 'open'").map(({ question }) => question).filter(({ id, closedAt = limit }) => closedAt < limit && repliesIn(sql, "WHERE question = ?", id).every(({ reply }) => replies.some((one) => one.id === reply.id)));
			const reads = readPlansIn(sql).filter((read) => read.readAt < limit && !isCurrent(read));
			return replies.length + questions.length + reads.length === 0 ? null : {
				replies,
				questions,
				reads
			};
		}, (sql, { replies, questions, reads }) => {
			for (const { id } of replies) sql.prepare("DELETE FROM inbox_replies WHERE id = ?").run(id);
			for (const { id } of questions) sql.prepare("DELETE FROM inbox_questions WHERE id = ?").run(id);
			for (const { projectId, plan, hash } of reads) sql.prepare("DELETE FROM inbox_read_plans WHERE project = ? AND plan = ? AND hash = ?").run(projectId, plan, hash);
		});
	}
	forgetOldSessions() {
		return this.#changeIfAny((sql) => {
			const rows = sql.prepare(`SELECT id FROM inbox_sessions WHERE started_at < ?
        AND id NOT IN (SELECT session FROM inbox_questions) AND id NOT IN (SELECT taken_by FROM inbox_replies WHERE taken_by IS NOT NULL)`).all(this.#limit());
			const ids = array$1(object({ id: string() })).parse(rows).map(({ id }) => id);
			return ids.length === 0 ? null : ids;
		}, (sql, ids) => {
			for (const id of ids) sql.prepare("DELETE FROM inbox_sessions WHERE id = ?").run(id);
			return ids;
		}) ?? [];
	}
	#heldQuestion(sql, id) {
		const [held] = questionsIn(sql, "WHERE id = ?", id);
		if (held === void 0) throw new Refused("not-found", "not-found", "There is no such question. Its project may have been removed, or it ended more than 30 days ago.");
		return held;
	}
	#heldReply(sql, id) {
		const [held] = repliesIn(sql, "WHERE id = ?", id);
		if (held === void 0) throw new Refused("not-found", "not-found", "There is no such reply or comment. Its project may have been removed, or it ended more than 30 days ago.");
		return held;
	}
	#optionsOf(sql, target) {
		return target.kind === "question" ? this.#heldQuestion(sql, target.questionId).question.options : [];
	}
	#ownOpenQuestion(sql, { id: own }, id) {
		const { question, session } = this.#heldQuestion(sql, id);
		if (session !== own) throw new Refused("not-allowed", "wrong-key", "Another session asked this question.");
		switch (question.state) {
			case "open": return question;
			case "answered": throw new Refused("conflict", "picked-up", "The reply to this question was already picked up. Finish that instead.");
			case "withdrawn": throw new Refused("conflict", "question-closed", "This question is already withdrawn.");
			case "dismissed": throw new Refused("conflict", "question-closed", "The person dismissed this question.");
		}
	}
	#openTarget(sql, target, body) {
		const { question } = this.#heldQuestion(sql, target.questionId);
		if (question.answerIn === "chat") throw new Refused("not-allowed", "chat-only", "Answer this question in the agent's chat.");
		if (question.state !== "open") throw new Refused("conflict", "question-closed", "This question is no longer open.");
		if (question.revision !== target.revision) throw new Refused("conflict", "question-changed", "The question changed. Read it again before you reply.");
		if (repliesIn(sql, "WHERE question = ? AND state = 'waiting'", question.id).length > 0) throw new Refused("conflict", "already-replied", "A reply to this question already waits. Edit that one.");
		checkBody(question, body);
		return target;
	}
	#closed(question, state) {
		return {
			...question,
			state,
			closedAt: this.#time()
		};
	}
	#outdateReply(sql, questionId, because) {
		for (const { reply } of repliesIn(sql, "WHERE question = ? AND state = 'waiting'", questionId)) this.#outdate(sql, reply, because);
	}
	#outdate(sql, reply, because) {
		saveReply(sql, {
			...reply,
			state: "outdated",
			outdatedAt: this.#time(),
			outdatedBecause: because
		}, null);
	}
	#changeIfAny(find, change) {
		if (this.#read(find) === null) return null;
		return this.#write((sql) => {
			const found = find(sql);
			return found === null ? null : change(sql, found);
		});
	}
	#read(query) {
		return orRefused(() => this.#database.read(query));
	}
	#write(change) {
		return orRefused(() => this.#database.write("inbox", change));
	}
	#time() {
		return new Date(this.#now()).toISOString();
	}
	#limit() {
		return (/* @__PURE__ */ new Date(this.#now() - KEPT_FOR)).toISOString();
	}
};
function waitingComments(sql, ...place) {
	return (place.length === 0 ? repliesIn(sql, "WHERE state = 'waiting' AND plan IS NOT NULL") : repliesIn(sql, "WHERE project = ? AND plan = ? AND state = 'waiting' ORDER BY rowid", ...place)).flatMap(({ reply }) => reply.target.kind === "paragraph" ? [{
		reply,
		target: reply.target
	}] : []);
}
function commentTarget(target, body, placeOf) {
	checkComment(body);
	const place = placeOf(target);
	if (place === "paragraph-changed") throw new Refused("conflict", place, "This paragraph changed. Read it again before you comment.");
	if (place === "version-gone") throw new Refused("conflict", place, "This version of the plan is gone. Open the plan again.");
	return {
		...target,
		...place
	};
}
function checkAnswerable({ answerIn, allowText, options }) {
	if (answerIn === "dashboard" && !allowText && options.length === 0) throw new Refused("invalid", "wrong-call", "options: give some, or allow text. Otherwise nobody can answer.");
}
function checkComment({ option }) {
	if (option !== null) throw new Refused("invalid", "invalid-body", "A comment has no options to choose from.");
}
function checkBody({ options, allowText }, { option, note }) {
	if (option !== null && !options.some(({ id }) => id === option)) throw new Refused("invalid", "invalid-body", "Choose one of the question's own options.");
	if (note !== null && !allowText) throw new Refused("invalid", "invalid-body", "This question takes one of its options and no note.");
}
function withLabel(reply, options) {
	const labeled = { ...reply };
	const chosen = options.find(({ id }) => id === reply.body.option);
	if (chosen === void 0) delete labeled.optionLabel;
	else labeled.optionLabel = chosen.label;
	return labeled;
}
function isSameTarget(saved, sent) {
	if (saved.kind === "question") return sent.kind === "question" && sent.questionId === saved.questionId && sent.revision === saved.revision;
	return sent.kind === "paragraph" && sent.projectId === saved.projectId && sent.plan === saved.plan && JSON.stringify(sent.paragraph) === JSON.stringify(saved.paragraph);
}
function orRefused(work) {
	try {
		return work();
	} catch (error) {
		throw storageRefusal(error) ?? error;
	}
}
function hashOf$1(key) {
	return createHash("sha256").update(key).digest("hex");
}

// server/inbox/checkout.ts
const resolvedSchema = object({ project: object({
	id: string(),
	path: string()
}).nullable() });
const GIT = { timeout: 1e4 };
function findCheckout(home, folder) {
	const { project } = resolvedSchema.parse(openRegistry(home).resolve(folder));
	if (project === null) throw new Refused("not-allowed", "not-registered", "This folder belongs to no registered project, or to more than one. Ask in chat, or register it with `upshot dashboard register`.");
	const top = runGitText(folder, ["rev-parse", "--show-toplevel"], [], GIT).replace(/\r?\n$/, "");
	return {
		projectId: project.id,
		project: project.path,
		top: canonicalPath(top)
	};
}
function planReader({ projectId, project, top }, plan) {
	const versionOf = (text, index) => paragraphsIn(readPlan({
		name: plan,
		text
	}, index).blocks);
	const versionIn = (folder) => {
		const files = readFiles(folder, plan);
		return files === null ? null : versionOf(files.text, files.index);
	};
	const read = () => {
		const version = versionIn(top);
		if (version === null) throw new Refused("not-found", "no-plan", "This checkout has no plan with that name in docs/plans/.");
		return version;
	};
	read();
	return (sources) => {
		const has = read();
		const loaded = loadedPlansSchema.nullable().parse(loadProjectPlans(project).loaded);
		const saved = loaded?.plans.find(({ name }) => name === plan);
		const inDefault = loaded === null || saved === void 0 ? null : versionOf(saved.text, loaded.indexText);
		const own = worktreeId(top);
		const others = new Set(sources.flatMap((source) => source.kind === "worktree" && source.id !== own ? [source.id] : []));
		const { folders, complete } = others.size === 0 ? {
			folders: /* @__PURE__ */ new Map(),
			complete: false
		} : worktreesOf(project);
		const inWorktrees = new Map([[own, has], ...[...others].flatMap((id) => {
			const folder = folders.get(id);
			return folder === void 0 ? [] : [[id, versionIn(folder)]];
		})]);
		return {
			projectId,
			plan,
			has,
			fateOf: ({ source, paragraph }) => {
				const isGone = source.kind === "worktree" && complete && !folders.has(source.id);
				const version = source.kind === "default" || isGone ? inDefault : inWorktrees.get(source.id) ?? null;
				if (version === null) return "unknown";
				return version(paragraph) ? "there" : isGone ? "version-gone" : "paragraph-changed";
			}
		};
	};
}
function readFiles(folder, plan) {
	try {
		if (!safePlanSource(folder)) return null;
		return {
			text: fs.readFileSync(join(folder, "docs", "plans", plan), "utf8"),
			index: fs.readFileSync(join(folder, "docs", "plans.md"), "utf8")
		};
	} catch {
		return null;
	}
}
const listedSchema = array$1(object({
	path: string(),
	prunable: boolean$1()
}));
function worktreesOf(project) {
	const folders = /* @__PURE__ */ new Map();
	try {
		const listed = listedSchema.parse(parseWorktreePorcelainZ(runGitText(project, [
			"worktree",
			"list",
			"--porcelain",
			"-z"
		], [], GIT)));
		let complete = true;
		for (const { path } of listed.filter(({ prunable }) => !prunable)) try {
			const folder = canonicalPath(path);
			folders.set(worktreeId(folder), folder);
		} catch {
			complete = false;
		}
		return {
			folders,
			complete
		};
	} catch {
		return {
			folders,
			complete: false
		};
	}
}
function worktreeId(folder) {
	return createHash("sha256").update(folder).digest("hex");
}

// server/inbox/seed.ts
function seedInbox(database, { questions, replies, readPlans }) {
	database.write("inbox", (sql) => {
		const session = randomUUID();
		sql.prepare("INSERT INTO inbox_sessions (id, key_hash, provider, started_at) VALUES (?, 'demo', 'other', ?)").run(session, (/* @__PURE__ */ new Date(0)).toISOString());
		for (const question of questions) addQuestion(sql, question, session);
		for (const reply of replies) addReply(sql, reply, reply.pickedUpAt === null ? null : session);
		for (const read of readPlans) addReadPlan(sql, read);
	});
}

// server/inbox/index.ts
const STATUSES = {
	invalid: 400,
	"not-allowed": 403,
	"not-found": 404,
	conflict: 409,
	unsaved: 503
};
const MINUTE$9 = 6e4;
const openInbox = ({ data, log, stop, now }) => {
	const inbox = new Inbox(data.database, now);
	const plans = new LivePlans(data, now);
	keepCurrent(inbox, plans, {
		data,
		log,
		stop
	});
	const sender = ({ device }) => device === null ? { kind: "pc" } : {
		kind: "device",
		name: device
	};
	return { routes: [
		post("send", sendRequestSchema, (body, session) => inbox.send(body, sender(session), (target) => plans.placeOf(target))),
		post("edit", editRequestSchema, (body, session) => inbox.edit(body, sender(session))),
		post("close", closeRequestSchema, ({ id }) => {
			inbox.close(id);
		}),
		post("dismiss", dismissRequestSchema, ({ questionId }) => {
			inbox.dismiss(questionId);
		}),
		post("read", readRequestSchema, (body) => {
			if (!plans.isProposed(body)) throw new Refused("conflict", "plan-changed", "The plan changed, or it is no longer proposed. Open it again.");
			inbox.markRead(body);
		})
	] };
};
function post(name, body, act) {
	return route({
		method: "POST",
		path: `/api/inbox/${name}`,
		audience: "pc-and-phone",
		body,
		handle: (input) => {
			try {
				return act(input.body, input.session) ?? {};
			} catch (error) {
				throw error instanceof Refused ? new Problem(STATUSES[error.kind], error.code, error.message) : error;
			}
		}
	});
}
function keepCurrent(inbox, plans, { data, log, stop }) {
	const attempt = (work) => {
		try {
			work();
		} catch (error) {
			log("inbox-failed", { code: codeOf(error) });
		}
	};
	const publish = () => {
		attempt(() => {
			data.sections.set({
				name: "inbox",
				data: inbox.section()
			});
		});
	};
	const settle = () => {
		attempt(() => {
			inbox.forgetProjects((id) => data.isRegistered(id));
		});
		attempt(() => {
			inbox.settleComments((target) => plans.fateOf(target));
		});
		attempt(() => {
			inbox.prune((read) => plans.isCurrent(read));
		});
	};
	const closers = [data.database.watch("inbox", publish), data.sections.watch(({ name }) => {
		if (name === "overview" || name.startsWith("project:")) settle();
	})];
	const settleAndPublish = () => {
		settle();
		publish();
	};
	settleAndPublish();
	const timer = setInterval(settleAndPublish, MINUTE$9).unref();
	stop.add("writes", () => {
		clearInterval(timer);
		for (const close of closers) close();
	});
}

// server/quota/programs.ts
const PASSED_ON = [
	"PATH",
	"SystemRoot",
	"SystemDrive",
	"windir",
	"ComSpec",
	"PATHEXT",
	"TEMP",
	"TMP",
	"TMPDIR",
	"APPDATA",
	"LOCALAPPDATA",
	"ProgramData",
	"ProgramFiles",
	"ProgramFiles(x86)",
	"USERNAME",
	"USER",
	"LOGNAME",
	"LANG",
	"LC_ALL",
	"TZ",
	"XDG_CONFIG_HOME",
	"XDG_DATA_HOME",
	"XDG_STATE_HOME",
	"XDG_CACHE_HOME",
	"XDG_RUNTIME_DIR",
	"DBUS_SESSION_BUS_ADDRESS",
	"HTTP_PROXY",
	"HTTPS_PROXY",
	"ALL_PROXY",
	"NO_PROXY",
	"http_proxy",
	"https_proxy",
	"all_proxy",
	"no_proxy",
	"SSL_CERT_FILE",
	"SSL_CERT_DIR",
	"NODE_EXTRA_CA_CERTS",
	"CODEX_HOME",
	"CLAUDE_CONFIG_DIR"
];
const HOOKS_OFF = {
	UPSHOT_CLAUDE_ACTIVITY_HOOK: "0",
	UPSHOT_CODEX_ACTIVITY_HOOK: "0",
	UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK: "0"
};
const isWindows$1 = process.platform === "win32";
function environment({ env, home }) {
	const keyOf = (name) => isWindows$1 ? name.toUpperCase() : name;
	const given = new Map(Object.entries(env).map(([name, value]) => [keyOf(name), value]));
	const passed = [...new Map(PASSED_ON.toReversed().map((name) => [keyOf(name), name]))].flatMap(([key, name]) => {
		const value = given.get(key);
		return value === void 0 ? [] : [[name, value]];
	});
	return {
		...Object.fromEntries(passed),
		...HOOKS_OFF,
		[isWindows$1 ? "USERPROFILE" : "HOME"]: home
	};
}
async function askProgram(context, { program, args, oldest, conversation }) {
	const env = environment(context);
	const found = findProgram(program, env["PATH"]);
	if ("problem" in found) return found;
	const { command, file } = found;
	const run = (more) => runProgram({
		command: [...command, ...more],
		env,
		folder: context.folder,
		signal: context.signal
	});
	if (oldest !== void 0) {
		const version = await versionOf(file, () => run(["--version"]));
		if (context.signal.aborted) return { problem: "too-slow" };
		if (version === null) return { problem: "unknown-version" };
		if (isOlder(version, oldest)) return {
			problem: "old-version",
			needs: oldest,
			stop: true
		};
	}
	const result = conversation === void 0 ? await run(args) : await runProgram({
		command: [...command, ...args],
		env,
		folder: context.folder,
		signal: context.signal,
		conversation
	});
	return result.ended === "not-started" ? { problem: "failed" } : result;
}
const versions = /* @__PURE__ */ new Map();
async function versionOf(file, ask) {
	const { ino, size, mtimeMs } = statSync(file);
	const key = [
		file,
		ino,
		size,
		mtimeMs
	].join("|");
	const known = versions.get(key);
	if (known !== void 0) return known;
	const { ended, code, output } = await ask();
	const [version] = ended === "exited" && code === 0 ? /\d+\.\d+\.\d+/.exec(output) ?? [] : [];
	if (version !== void 0) versions.set(key, version);
	return version ?? null;
}
function isOlder(version, oldest) {
	return version.localeCompare(oldest, "en", { numeric: true }) < 0;
}
function parseJson$1(text) {
	try {
		return JSON.parse(text);
	} catch {
		return;
	}
}

// server/quota/reading.ts
const MINUTE$8 = 6e4;
const HOUR$2 = 60 * MINUTE$8;
const SESSION = 5 * HOUR$2;
const WEEK = 168 * HOUR$2;
function canReset(resetAt, { observedAt, length }) {
	return resetAt > observedAt && resetAt - observedAt <= length + 5 * MINUTE$8;
}
const momentSchema = int().min(0).max(Date.UTC(9999, 0));
const readingSchema = object({
	observedAt: momentSchema,
	pools: array$1(object({
		id: string(),
		name: string(),
		subscription: string(),
		canSpendCredits: boolean$1().nullable(),
		windows: array$1(object({
			window: string(),
			remaining: number$1().min(0).max(100),
			resetAt: momentSchema.nullable()
		})).min(1)
	})).min(1),
	shareWindows: array$1(strictObject({
		pool: string(),
		window: string(),
		generation: uuid$1()
	})).optional()
});
const identitySchema$2 = object({
	name: string(),
	subscription: string()
});
function poolOf$1(id, { windows, canSpendCredits }) {
	return {
		id,
		...identitySchema$2.parse(describePoolIdentity(id)),
		canSpendCredits,
		windows
	};
}

// server/quota/store.ts
const MINUTE$7 = 6e4;
const CLAIM = 3e4;
const PAUSES = [
	1,
	2,
	4,
	8,
	15
].map((minutes) => minutes * MINUTE$7);
const MOST_UNPROVEN = 3;
const CREDITS_COUNT_FOR = {
	codex: 0,
	claude: 30 * (1440 * MINUTE$7),
	antigravity: 60 * MINUTE$7
};
const time = momentSchema.nullable().catch(null);
const rowSchema$1 = object({
	provider: readerProviderSchema,
	state: quotaReaderSchema.shape.state,
	scope: string(),
	credits: int().nullable(),
	credits_at: time,
	problem: readerProblemSchema.nullable(),
	needs: string().nullable(),
	failures: int(),
	tried_at: time,
	run_until: time,
	reading: string().transform(parseJson$1).pipe(readingSchema).nullable().catch(null)
});
function storedReading(reading, last) {
	const prior = new Map(last?.shareWindows?.map((row) => [JSON.stringify([row.pool, row.window]), row.generation]));
	return {
		...reading,
		shareWindows: reading.pools.flatMap((pool) => pool.windows.map(({ window }) => ({
			pool: pool.id,
			window,
			generation: prior.get(JSON.stringify([pool.id, window])) ?? randomUUID()
		})))
	};
}
var ReaderStore = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	list() {
		const rows = this.#database === null ? [] : this.#database.read((sql) => sql.prepare("SELECT * FROM quota_readers").all()).flatMap((row) => rowSchema$1.safeParse(row).data ?? []);
		return READER_PROVIDERS.map((provider) => {
			const row = rows.find((one) => one.provider === provider);
			if (row === void 0) return {
				provider,
				state: "off",
				scope: null,
				credits: null,
				problem: null,
				needs: null,
				failures: 0,
				triedAt: null,
				reading: null,
				claimedUntil: null
			};
			const { credits, credits_at: at, tried_at: triedAt, run_until: claimedUntil, ...rest } = row;
			return {
				...rest,
				triedAt,
				claimedUntil,
				credits: credits === null || at === null ? null : {
					canSpend: credits === 1,
					at,
					until: at + CREDITS_COUNT_FOR[provider]
				}
			};
		});
	}
	get(provider) {
		const record = this.list().find((one) => one.provider === provider);
		if (record === void 0) throw new Error(`There is no reader for ${provider}.`);
		return record;
	}
	enable(provider, { scope, canSpendCredits }, now) {
		this.#write((sql) => {
			sql.prepare(`INSERT INTO quota_readers (provider, state, scope) VALUES (?1, 'on', ?2) ON CONFLICT (provider) DO UPDATE SET
        state = 'on', reading = CASE WHEN scope <> ?2 THEN NULL WHEN state = 'on' THEN reading
          WHEN json_valid(reading) THEN json_remove(reading, '$.shareWindows') ELSE reading END,
        credits = CASE WHEN scope = ?2 THEN credits END, scope = ?2,
        problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = NULL, run = NULL, run_until = NULL`).run(provider, scope);
			if (canSpendCredits !== void 0) sql.prepare("UPDATE quota_readers SET credits = ?, credits_at = ? WHERE provider = ?").run(canSpendCredits ? 1 : 0, now, provider);
		});
	}
	disable(provider) {
		this.#write((sql) => {
			sql.prepare(`UPDATE quota_readers SET state = 'off', reading = NULL, credits = CASE provider WHEN 'claude' THEN credits END, problem = NULL, needs = NULL, failures = 0, unproven = 0,
        tried_at = NULL, run = NULL, run_until = NULL WHERE provider = ?`).run(provider);
		});
	}
	claim(provider, now) {
		const run = randomUUID();
		const { changes } = this.#write((sql) => sql.prepare(`UPDATE quota_readers SET run = ?1, run_until = ?2
      WHERE provider = ?3 AND state = 'on' AND (run IS NULL OR run_until <= ?4 OR run_until > ?2)`).run(run, now + CLAIM, provider, now));
		return Number(changes) === 1 ? run : null;
	}
	release(provider, run) {
		this.#write((sql) => {
			sql.prepare("UPDATE quota_readers SET run = NULL, run_until = NULL WHERE provider = ? AND run = ?").run(provider, run);
		});
	}
	finish(provider, run, outcome, now) {
		this.#write((sql) => {
			const mine = "WHERE provider = ? AND run = ?";
			if (outcome.credits !== void 0) {
				const credits = outcome.credits === null ? [null, null] : [outcome.credits ? 1 : 0, now];
				sql.prepare(`UPDATE quota_readers SET credits = ?, credits_at = ? ${mine}`).run(...credits, provider, run);
			}
			if ("reading" in outcome) {
				const previous = rowSchema$1.safeParse(sql.prepare(`SELECT * FROM quota_readers ${mine}`).get(provider, run));
				if (!previous.success || previous.data.state !== "on") return;
				const reading = storedReading(outcome.reading, previous.data.reading);
				sql.prepare(`UPDATE quota_readers SET reading = ?, problem = NULL, needs = NULL, failures = 0, unproven = 0, tried_at = ?, run = NULL, run_until = NULL ${mine}`).run(JSON.stringify(reading), now, provider, run);
				return;
			}
			const { problem, needs = null, stop = false, unproven = false } = outcome;
			sql.prepare(`UPDATE quota_readers SET problem = ?, needs = ?, failures = failures + 1, unproven = CASE WHEN ? THEN unproven + 1 ELSE 0 END,
        state = CASE WHEN ? THEN 'stopped' ELSE state END, tried_at = ?, run = NULL, run_until = NULL ${mine}`).run(problem, needs, unproven ? 1 : 0, stop ? 1 : 0, now, provider, run);
			sql.prepare("UPDATE quota_readers SET state = 'stopped', problem = 'unproven' WHERE provider = ? AND unproven >= ?").run(provider, MOST_UNPROVEN);
		});
	}
	#write(change) {
		if (this.#database === null) throw new Error("The quota readers have no database.");
		return this.#database.write("quota", change);
	}
};
function isClaimed({ claimedUntil }, now) {
	return claimedUntil !== null && claimedUntil > now && claimedUntil <= now + CLAIM;
}
function isDue(record, now, interval) {
	const { state, failures, triedAt } = record;
	if (state !== "on" || isClaimed(record, now)) return false;
	const pause = failures === 0 ? 0 : PAUSES[Math.min(failures, PAUSES.length) - 1] ?? 0;
	return triedAt === null || triedAt > now || now - triedAt >= Math.max(interval, pause);
}
function creditsOf({ state, credits }, now) {
	return state === "on" && credits !== null && credits.at <= now && now < credits.until ? credits.canSpend : null;
}

// server/quota/stored.ts
const poolSchema = object({
	id: string(),
	name: string().optional(),
	subscription: string().optional(),
	windows: array$1(string())
});
const observationSchema = object({
	poolId: string(),
	window: string(),
	source: string(),
	observedAt: number$1(),
	resetAt: number$1().optional(),
	remaining: number$1(),
	unit: string()
});
const capacitySchema = object({
	maxAgeMs: number$1(),
	pools: array$1(poolSchema),
	observations: array$1(observationSchema)
});
const MAX_AGE = 36e5;
const identitySchema$1 = object({
	provider: readerProviderSchema,
	scope: string()
});
function readStored(home, now) {
	const capacity = readCapacity(home, now);
	const identities = capacity.pools.flatMap(({ id }) => identitySchema$1.safeParse(describePoolIdentity(id)).data ?? []);
	const scopesOf = (provider) => [...new Set(identities.filter((one) => one.provider === provider).map(({ scope }) => scope))].sort();
	return {
		capacity,
		scopes: {
			codex: scopesOf("codex"),
			claude: scopesOf("claude"),
			antigravity: scopesOf("antigravity")
		}
	};
}
function readCapacity(home, now) {
	const none = {
		maxAgeMs: MAX_AGE,
		pools: [],
		observations: []
	};
	try {
		return capacitySchema.nullable().parse(readPersistedCapacity(join(home, ".upshot-dashboard"), now)) ?? none;
	} catch {
		return none;
	}
}

// server/quota/evidence.ts
const costSchema = discriminatedUnion("kind", [object({ kind: literal("included") }), object({
	kind: literal("metered"),
	includedExhausted: literal(true)
})]).nullable();
function storedCounts(storedAt, collectedAt, now) {
	return storedAt !== null && (storedAt > collectedAt || collectedAt > now);
}
function evidenceOf(records, stored, now) {
	const pools = new Map(stored.pools.map((pool) => [pool.id, pool]));
	let observations = stored.observations;
	for (const { observedAt, pools: collected } of records.flatMap(({ reading }) => reading ?? [])) for (const { id, name, subscription, windows } of collected) {
		const newer = observations.filter((one) => one.poolId === id && storedCounts(one.observedAt, observedAt, now));
		const read = observedAt > now ? [] : windows.filter(({ window }) => !newer.some((one) => one.window === window)).map(({ window, remaining, resetAt }) => ({
			poolId: id,
			window,
			source: "telemetry",
			observedAt,
			remaining,
			unit: "%",
			...resetAt === null ? {} : { resetAt }
		}));
		observations = [
			...observations.filter(({ poolId }) => poolId !== id),
			...newer,
			...read
		];
		pools.set(id, {
			id,
			name,
			subscription,
			windows: [...new Set([...windows, ...newer].map(({ window }) => window))]
		});
	}
	const all = [...pools.values()].sort((a, b) => a.id < b.id ? -1 : 1);
	return {
		now,
		maxAgeMs: MAX_AGE,
		pools: all,
		observations,
		costs: Object.fromEntries(all.map((pool) => [pool.id, costOf$1(pool, {
			records,
			observations,
			now
		})]))
	};
}
const ownerSchema = object({
	provider: string(),
	scope: string().optional()
});
function costOf$1(pool, { records, observations, now }) {
	const { provider, scope } = isClaudeFamily(pool.id) ? {
		provider: "claude",
		scope: pool.id.split(":")[1]
	} : ownerSchema.parse(describePoolIdentity(pool.id));
	const record = records.find((one) => one.provider === provider && one.scope === scope);
	if (provider === "antigravity") {
		const isOff = record !== void 0 && creditsOf(record, now) === false;
		return object({ cost: costSchema }).parse(antigravityRoutingEvidence({
			version: 1,
			account: scope,
			observedAt: now,
			groups: {},
			creditOveragesOff: isOff
		}, now)).cost;
	}
	if (provider === "other") return null;
	const reading = record?.state === "on" ? record.reading : null;
	const reported = reading !== null && reading.observedAt <= now && now - reading.observedAt < 36e5 ? reading.pools.find(({ id }) => id === pool.id)?.canSpendCredits : null;
	const spendable = provider === "claude" && record !== void 0 ? creditsOf(record, now) : reported;
	return costSchema.parse(allowanceCost({
		pool,
		observations,
		spendable: spendable ?? void 0,
		now,
		maxAgeMs: MAX_AGE
	}));
}
function isClaudeFamily(id) {
	return /^claude-subscription:[^:]+:[^:]+$/.test(id);
}
function routeOf({ provider, model }, { pools, costs }, scope) {
	const poolIds = scope === null ? [] : poolsFor({
		provider,
		model
	}, scope, pools.map(({ id }) => id));
	const all = poolIds.map((id) => costs[id] ?? null);
	return {
		provider,
		model,
		poolIds,
		cost: all.length === 0 || all.includes(null) ? null : all.find((one) => one?.kind === "metered") ?? { kind: "included" }
	};
}
function poolsFor({ provider, model }, scope, known) {
	switch (provider) {
		case "codex": return [`codex-chatgpt:${scope}:codex`];
		case "claude": {
			const main = `claude-subscription:${scope}`;
			const words = model.toLowerCase().split(/[^a-z0-9]+/);
			return [main, ...known.filter((id) => id.startsWith(`${main}:`) && words.includes(id.slice(main.length + 1)))];
		}
		case "antigravity": {
			const group = string().nullable().parse(antigravityGroupFor(model));
			return group === null ? [] : [`antigravity:${scope}:${group}`];
		}
	}
}

// server/quota/antigravity.ts
const OLDEST$1 = "1.5.22";
const SETTINGS = [
	".gemini",
	"antigravity-cli",
	"settings.json"
];
const bucketSchema$1 = strictObject({
	id: string().optional(),
	name: string().optional(),
	description: string().optional(),
	window: _enum(["weekly", "5h"]),
	remaining_fraction: number$1().min(0).max(1),
	reset_time: datetime({ offset: true }).transform((time) => Date.parse(time)).optional(),
	disabled: boolean$1().optional()
});
const groupSchema$1 = object({
	name: _enum(["Gemini Models", "Claude and GPT models"]),
	buckets: array$1(bucketSchema$1)
});
const replySchema = object({
	status: literal("SUCCESS"),
	command: object({
		name: literal("usage"),
		data: object({ groups: array$1(groupSchema$1).min(1) })
	})
});
async function readAntigravity(context) {
	const result = await askProgram(context, {
		program: "agy",
		args: ["usage", "--json"],
		oldest: OLDEST$1
	});
	if (result.problem !== void 0) return result;
	const credits = canSpendCredits(context.home);
	if (result.ended === "cut-off") return {
		problem: "too-slow",
		credits
	};
	if (result.code !== 0) return {
		problem: "failed",
		credits
	};
	const { data } = replySchema.safeParse(parseJson$1(result.output));
	const unknownReply = {
		problem: "unknown-reply",
		credits
	};
	if (data === void 0) return unknownReply;
	const observedAt = context.now();
	const pools = [];
	const seenGroups = /* @__PURE__ */ new Set();
	for (const { name, buckets } of data.command.data.groups) {
		if (seenGroups.has(name)) return unknownReply;
		seenGroups.add(name);
		const group = name === "Gemini Models" ? "gemini" : "claude_gpt";
		const seenWindows = /* @__PURE__ */ new Set();
		const windows = [];
		for (const bucket of buckets) {
			const { disabled, reset_time: resetAt } = bucket;
			const window = bucket.window === "weekly" ? "weekly" : "five_hour";
			if (seenWindows.has(window)) return unknownReply;
			seenWindows.add(window);
			if (disabled === true) continue;
			if (resetAt === void 0 || !canReset(resetAt, {
				observedAt,
				length: window === "weekly" ? 6048e5 : 18e6
			})) return unknownReply;
			windows.push({
				window,
				remaining: bucket.remaining_fraction * 100,
				resetAt
			});
		}
		if (windows.length === 0) return unknownReply;
		pools.push(poolOf$1(`antigravity:${context.scope}:${group}`, {
			canSpendCredits: credits,
			windows
		}));
	}
	return {
		reading: {
			observedAt,
			pools
		},
		credits
	};
}
function canSpendCredits(home) {
	let text;
	try {
		text = fs.readFileSync(join(home, ...SETTINGS), "utf8");
	} catch {
		return null;
	}
	const { data } = object({ useG1Credits: boolean$1().default(false) }).safeParse(parseJson$1(text));
	return data?.useG1Credits ?? null;
}

// server/quota/claude-usage.ts
const FIRST_LINE = "You are currently using your subscription to power your Claude Code usage";
const SAVED_EARLIER = /last-known usage/i;
const LIMIT = /^Current (session|week \(([^()]+)\)): (\d{1,3}(?:\.\d+)?)% used((?: · [^·]+)*)$/;
const DAY_OF_WEEK = /^day [1-7] of 7$/;
const RESET = /^resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?, )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([\w+/-]+)\)$/;
const FAMILY = /^([A-Za-z]{2,20})(?: only)?$/;
const MONTHS = [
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
const MINUTE$6 = 6e4;
const LENGTHS = {
	five_hour: SESSION,
	seven_day: WEEK
};
function readUsage(text, now) {
	const [first, limits = ""] = text.replaceAll("\r\n", "\n").trim().split(/\n{2,}/);
	if (first !== FIRST_LINE || SAVED_EARLIER.test(text)) return null;
	const read = limits.split("\n").map((line) => readLimit(line, now));
	const known = read.filter((limit) => limit !== null);
	return new Set(known.map(({ window, model }) => `${window} ${model ?? ""}`)).size === read.length && known.some(({ model }) => model === null) ? known : null;
}
function readLimit(line, now) {
	const [, kind, scope, percent, rest = ""] = LIMIT.exec(line) ?? [];
	if (kind === void 0) return null;
	const window = kind === "session" ? "five_hour" : "seven_day";
	const [, family] = scope === void 0 || scope === "all models" ? [] : FAMILY.exec(scope) ?? [];
	const model = family?.toLowerCase() ?? null;
	if (model === null && scope !== void 0 && scope !== "all models") return null;
	const used = Number(percent);
	const [reset, ...others] = rest.split(" · ").slice(1).filter((detail) => !(window === "seven_day" && DAY_OF_WEEK.test(detail)));
	if (used > 100 || others.length > 0) return null;
	if (reset === void 0) return used === 0 ? {
		window,
		model,
		used,
		resetAt: null
	} : null;
	const resetAt = readReset(reset, now, LENGTHS[window]);
	return resetAt === null ? null : {
		window,
		model,
		used,
		resetAt
	};
}
function readReset(text, now, length) {
	const [, month, day, year, hours, minutes = "0", half, zone = ""] = RESET.exec(text) ?? [];
	if (hours === void 0 || Number(hours) < 1 || Number(hours) > 12 || Number(minutes) > 59) return null;
	const hour = Number(hours) % 12 + (half === "pm" ? 12 : 0);
	const today = wallClock(now, zone);
	if (today === null) return null;
	const monthIndex = month === void 0 ? today.month : MONTHS.indexOf(month);
	const candidates = month === void 0 ? [0, 1].map((later) => ({
		year: today.year,
		day: today.day + later
	})) : (year === void 0 ? [today.year, today.year + 1] : [Number(year)]).map((one) => ({
		year: one,
		day: Number(day)
	}));
	for (const candidate of candidates) {
		const at = momentOf(Date.UTC(candidate.year, monthIndex, candidate.day, hour, Number(minutes)), zone);
		if (month !== void 0 && (monthIndex < 0 || wallClock(at, zone)?.day !== Number(day))) return null;
		if (month === void 0 && at <= now && now - at < 2 * MINUTE$6) return null;
		if (at > now) return canReset(at, {
			observedAt: now,
			length
		}) ? at : null;
	}
	return null;
}
function wallClock(at, zone) {
	let parts;
	try {
		const format = new Intl.DateTimeFormat("en-US", {
			timeZone: zone,
			hourCycle: "h23",
			year: "numeric",
			month: "numeric",
			day: "numeric",
			hour: "numeric",
			minute: "numeric",
			second: "numeric"
		});
		parts = new Map(format.formatToParts(at).map(({ type, value }) => [type, Number(value)]));
	} catch {
		return null;
	}
	const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = [
		"year",
		"month",
		"day",
		"hour",
		"minute",
		"second"
	].map((name) => parts.get(name));
	return {
		year,
		month: month - 1,
		day,
		asUtc: Date.UTC(year, month - 1, day, hour, minute, second)
	};
}
function momentOf(shown, zone) {
	let at = shown;
	for (let step = 0; step < 2; step += 1) at += shown - (wallClock(at, zone)?.asUtc ?? shown);
	return at;
}

// server/quota/claude.ts
const OLDEST = "2.1.169";
const ARGUMENTS = [
	"-p",
	"/usage",
	"--output-format",
	"json",
	"--safe-mode",
	"--no-session-persistence",
	"--settings",
	"{\"disableAllHooks\":true}"
];
const SIGNED_OUT = /\/login|not logged in/i;
const envelopeSchema = looseObject$1({ type: literal("result") });
const DESCRIPTIONS = /* @__PURE__ */ new Set([
	"service_tier",
	"inference_geo",
	"speed"
]);
const usedNothingSchema = object({
	total_cost_usd: number$1(),
	num_turns: number$1(),
	usage: looseObject$1({
		input_tokens: number$1(),
		output_tokens: number$1()
	})
});
async function readClaude(context) {
	const result = await askProgram(context, {
		program: "claude",
		args: ARGUMENTS,
		oldest: OLDEST
	});
	if (result.problem !== void 0) return result;
	const { data: envelope } = envelopeSchema.safeParse(parseJson$1(result.output));
	if (envelope === void 0) return {
		problem: result.ended === "cut-off" ? "too-slow" : "failed",
		unproven: true
	};
	const text = string().safeParse(envelope["result"]).data ?? "";
	const cost = costOf(envelope);
	if (cost !== null) return cost;
	if (envelope["is_error"] !== false) return { problem: SIGNED_OUT.test(text) ? "signed-out" : "failed" };
	const observedAt = context.now();
	const limits = readUsage(text, observedAt);
	return limits === null ? { problem: "unknown-reply" } : { reading: {
		observedAt,
		pools: poolsOf(limits, context.scope)
	} };
}
function costOf(envelope) {
	const { total_cost_usd: cost, num_turns: turns, usage, modelUsage } = envelope;
	const signs = signsOf([
		cost,
		turns,
		usage,
		typeof modelUsage === "object" && modelUsage !== null ? Object.keys(modelUsage).length : modelUsage
	]);
	if (signs.includes("spent")) return {
		problem: "spent",
		stop: true
	};
	return signs.length === 0 && usedNothingSchema.safeParse(envelope).success ? null : {
		problem: "unproven",
		stop: true
	};
}
function signsOf(value, name = "") {
	if (value === void 0 || value === null || value === 0 || value === "" || value === false) return [];
	if (typeof value === "number") return ["spent"];
	if (typeof value === "string" && DESCRIPTIONS.has(name)) return [];
	if (typeof value !== "object") return ["unproven"];
	return Object.entries(value).flatMap(([field, inner]) => signsOf(inner, field));
}
function poolsOf(limits, scope) {
	const main = `claude-subscription:${scope}`;
	const windowsOf = (model) => limits.filter((limit) => limit.model === model).map(({ window, used, resetAt }) => ({
		window,
		remaining: 100 - used,
		resetAt
	}));
	const families = limits.flatMap(({ model }) => model ?? []);
	return [poolOf$1(main, {
		windows: windowsOf(null),
		canSpendCredits: null
	}), ...families.map((family) => ({
		id: `${main}:${family}`,
		name: `Claude · ${family.charAt(0).toUpperCase()}${family.slice(1)}`,
		subscription: "Claude",
		canSpendCredits: null,
		windows: windowsOf(family)
	}))];
}

// server/quota/codex.ts
const ACCOUNT = 2;
const LIMITS$1 = 3;
const lineOf = (message) => `${JSON.stringify(message)}\n`;
const OPENING = lineOf({
	id: 1,
	method: "initialize",
	params: { clientInfo: {
		name: "upshot_dashboard",
		version: "1"
	} }
});
const ASK_ACCOUNT = lineOf({
	method: "initialized",
	params: {}
}) + lineOf({
	id: ACCOUNT,
	method: "account/read",
	params: { refreshToken: false }
});
const ASK_LIMITS = lineOf({
	id: LIMITS$1,
	method: "account/rateLimits/read"
});
const answerSchema$1 = object({
	id: int(),
	method: _undefined().optional(),
	result: unknown().optional(),
	error: unknown().optional()
});
const accountSchema = object({ account: looseObject$1({ type: string() }).nullable() });
const MINUTE$5 = 6e4;
const windowSchema = object({
	usedPercent: number$1().min(0).max(100),
	windowDurationMins: int().positive().max(527040),
	resetsAt: int().positive().nullish()
});
const creditsSchema = object({
	hasCredits: boolean$1(),
	unlimited: boolean$1()
}).transform(({ hasCredits, unlimited }) => hasCredits || unlimited);
const bucketSchema = object({
	limitId: scopeSchema.nullish(),
	primary: windowSchema.nullish(),
	secondary: windowSchema.nullish(),
	credits: creditsSchema.nullish().catch(null)
}).transform(({ credits, ...bucket }) => ({
	...bucket,
	creditsSpendable: credits ?? null
}));
const limitsSchema$1 = object({
	rateLimits: bucketSchema,
	rateLimitsByLimitId: record$1(string(), bucketSchema).nullish()
}).refine(({ rateLimitsByLimitId }) => Object.entries(rateLimitsByLimitId ?? {}).every(([id, { limitId }]) => id === limitId));
const evidenceSchema = object({
	pools: array$1(object({
		id: string(),
		windows: array$1(string())
	})),
	observations: array$1(object({
		poolId: string(),
		window: string(),
		remaining: number$1(),
		resetAt: number$1().optional()
	}))
});
async function readCodex(context) {
	let refusal = null;
	let limits = null;
	return concludeFrom(await askProgram(context, {
		program: "codex",
		args: ["app-server"],
		conversation: {
			opening: OPENING,
			hear: (line, input) => {
				const { data: message } = answerSchema$1.safeParse(parseJson$1(line));
				if (message === void 0 || refusal !== null || limits !== null) return;
				if (message.error !== void 0) refusal = { problem: "failed" };
				else if (message.id === 1) input.send(ASK_ACCOUNT);
				else if (message.id === ACCOUNT) refusal = refusalOf$1(message.result);
				else if (message.id === LIMITS$1) limits = {
					given: message.result,
					observedAt: context.now()
				};
				if (refusal !== null || limits !== null) input.end();
				else if (message.id === ACCOUNT) input.send(ASK_LIMITS);
			}
		}
	}), {
		refusal,
		limits
	}, context.scope);
}
function concludeFrom(result, { refusal, limits }, scope) {
	if (limits !== null) return limitsOf(limits, scope);
	if (refusal !== null) return refusal;
	return result.problem !== void 0 ? result : { problem: result.ended === "cut-off" ? "too-slow" : "failed" };
}
function refusalOf$1(given) {
	const { data } = accountSchema.safeParse(given);
	if (data === void 0) return { problem: "unknown-reply" };
	if (data.account === null) return { problem: "signed-out" };
	return data.account.type === "chatgpt" ? null : { problem: "no-subscription" };
}
function limitsOf({ given, observedAt }, scope) {
	const { data: limits } = limitsSchema$1.safeParse(given);
	if (limits === void 0) return { problem: "unknown-reply" };
	const buckets = [limits.rateLimits, ...Object.values(limits.rateLimitsByLimitId ?? {})];
	if (!buckets.flatMap(({ primary, secondary }) => [primary ?? [], secondary ?? []].flat()).every(({ resetsAt, windowDurationMins }) => !resetsAt || canReset(resetsAt * 1e3, {
		observedAt,
		length: windowDurationMins * MINUTE$5
	}))) return { problem: "unknown-reply" };
	const { pools, observations } = evidenceSchema.parse(codexRoutingEvidence({
		version: 1,
		subscription: scope,
		observedAt,
		result: limits
	}, observedAt));
	if (observations.length !== pools.flatMap((pool) => pool.windows).length) return { problem: "unknown-reply" };
	const read = pools.filter(({ windows }) => windows.length > 0).map(({ id }) => poolOf$1(id, {
		canSpendCredits: buckets.findLast(({ limitId }) => id === `codex-chatgpt:${scope}:${limitId ?? ""}`)?.creditsSpendable ?? null,
		windows: observations.filter(({ poolId }) => poolId === id).map(({ window, remaining, resetAt }) => ({
			window,
			remaining,
			resetAt: resetAt ?? null
		}))
	}));
	return read.length === 0 ? { problem: "unknown-reply" } : { reading: {
		observedAt,
		pools: read
	} };
}

// server/quota/readers.ts
const READERS = {
	codex: readCodex,
	claude: readClaude,
	antigravity: readAntigravity
};

// server/quota/quota.ts
const SECOND = 1e3;
const MINUTE$4 = 60 * SECOND;
const LOOK$1 = 5 * SECOND;
const DEADLINE = 20 * SECOND;
const LOOK_AGAIN = 200;
var Quota = class {
	#options;
	#store;
	#running = /* @__PURE__ */ new Set();
	#closed = false;
	constructor(options) {
		this.#options = {
			readers: READERS,
			...options
		};
		this.#store = new ReaderStore(options.database);
	}
	settings() {
		const { scopes } = this.#stored();
		return { readers: this.#store.list().map(({ provider, state, problem, needs, triedAt, reading, scope, credits }) => ({
			provider,
			state,
			problem,
			needs,
			triedAt: timeOf$2(triedAt),
			readAt: timeOf$2(reading?.observedAt ?? null),
			scope,
			scopes: scopes[provider],
			credits: credits === null ? null : {
				canSpend: credits.canSpend,
				at: new Date(credits.at).toISOString(),
				until: new Date(credits.until).toISOString()
			}
		})) };
	}
	enable({ provider, scope, canSpendCredits }) {
		if (canSpendCredits !== void 0 && provider !== "claude") throw new Error("Only for Claude must the person say whether credits can be spent.");
		const choices = this.#stored().scopes[provider];
		const current = this.#store.get(provider).scope;
		const known = current !== null && choices.includes(current) ? current : choices.length > 1 ? null : choices[0] ?? current ?? "default";
		const chosen = scope ?? known;
		if (chosen === null) return { choices };
		this.#store.enable(provider, {
			scope: chosen,
			canSpendCredits
		}, this.#options.now());
		return { scope: chosen };
	}
	disable(provider) {
		this.#store.disable(provider);
	}
	async readNow(provider, maxAge) {
		const { now } = this.#options;
		const asked = now();
		const hasReading = () => {
			const at = this.#store.get(provider).reading?.observedAt ?? -1e400;
			return at <= now() && (at >= asked || now() - at <= maxAge);
		};
		while (!hasReading()) {
			const record = this.#store.get(provider);
			const isFree = !isClaimed(record, now());
			if (isFree && (this.#closed || !isDue(record, now(), 0))) return false;
			if (!isFree || !await this.#run(provider)) await setTimeout$1(LOOK_AGAIN);
			const { problem, triedAt } = this.#store.get(provider);
			if (problem !== null && triedAt !== null && triedAt >= asked) return false;
		}
		return true;
	}
	collect(isBusy) {
		const failed = (error) => {
			this.#options.log("quota-failed", { code: codeOf(error) });
		};
		const look = () => {
			try {
				const now = this.#options.now();
				const interval = isBusy() ? MINUTE$4 : 5 * MINUTE$4;
				for (const record of this.#store.list()) if (isDue(record, now, interval)) this.#run(record.provider).catch(failed);
			} catch (error) {
				failed(error);
			}
		};
		const timer = setInterval(look, LOOK$1).unref();
		const unwatch = this.#options.database?.watch("quota", look);
		look();
		return { close: async () => {
			clearInterval(timer);
			unwatch?.();
			this.#closed = true;
			const runs = [...this.#running];
			for (const { provider, run, cut } of runs) {
				this.#store.release(provider, run);
				cut.abort();
			}
			await Promise.all(runs.map(({ ended }) => ended));
		} };
	}
	evidence() {
		const now = this.#options.now();
		return evidenceOf(this.#store.list(), this.#stored().capacity, now);
	}
	route(route, evidence) {
		const { state, scope, reading } = this.#store.get(route.provider);
		const stored = this.#stored().scopes[route.provider];
		const isMeant = scope !== null && (state === "on" || reading !== null || stored.includes(scope));
		return routeOf(route, evidence, isMeant ? scope : stored.length === 1 ? stored[0] ?? null : null);
	}
	#stored() {
		return readStored(this.#options.home, this.#options.now());
	}
	async #run(provider) {
		const { now } = this.#options;
		const { scope } = this.#store.get(provider);
		const run = scope === null ? null : this.#store.claim(provider, now());
		if (run === null || scope === null) return false;
		const cut = new AbortController();
		const { promise: ended, resolve } = Promise.withResolvers();
		const entry = {
			provider,
			run,
			cut,
			ended
		};
		this.#running.add(entry);
		const deadline = setTimeout(() => {
			cut.abort();
		}, DEADLINE);
		try {
			const outcome = await this.#read(provider, scope, cut.signal);
			if (!this.#closed) this.#store.finish(provider, run, outcome, now());
			return true;
		} finally {
			clearTimeout(deadline);
			this.#running.delete(entry);
			resolve(void 0);
		}
	}
	async #read(provider, scope, signal) {
		const { home, env, now, log, readers } = this.#options;
		try {
			const folder = openPrivateFolder(home, { create: true }).emptyFolder();
			return await readers[provider]({
				home,
				folder,
				scope,
				env,
				now,
				signal
			});
		} catch (error) {
			log("quota-failed", { code: codeOf(error) });
			return { problem: "failed" };
		}
	}
};
function timeOf$2(at) {
	return at === null ? null : new Date(at).toISOString();
}

// server/quota/routes.ts
const openQuota = ({ data, log, stop, now }) => {
	const { database, home, isDemo, sections } = data;
	const quota = new Quota({
		database,
		home,
		env: process.env,
		now,
		log
	});
	const isWorking = () => {
		const overview = sections.get("overview");
		return overview?.name === "overview" && overview.data.activeCount.verified > 0;
	};
	if (!isDemo) stop.add("writes", quota.collect(() => sections.isFollowed || isWorking()).close);
	const refuseInDemo = () => {
		if (isDemo) throw new Problem(409, "demo", "A demo shows invented quota and reads no provider.");
	};
	return { routes: [
		route({
			method: "GET",
			path: "/api/quota/readers",
			body: noBody,
			handle: () => quota.settings()
		}),
		route({
			method: "POST",
			path: "/api/quota/enable",
			body: enableReaderSchema,
			handle: ({ body }) => {
				refuseInDemo();
				const chosen = quota.enable(body);
				if ("choices" in chosen) throw new Problem(409, "scope-needed", `Readings of several subscriptions are stored. Choose one of them: ${chosen.choices.join(", ")}.`);
				return quota.settings();
			}
		}),
		route({
			method: "POST",
			path: "/api/quota/disable",
			body: disableReaderSchema,
			handle: ({ body }) => {
				refuseInDemo();
				quota.disable(body.provider);
				return quota.settings();
			}
		})
	] };
};

// server/quota/section.ts
function addReadings({ coverage, pools }, records, now) {
	const readers = records.map(({ provider, state, problem, needs, triedAt, reading }) => ({
		provider,
		state,
		problem,
		needs,
		triedAt: timeOf$1(triedAt),
		readAt: timeOf$1(reading?.observedAt ?? null)
	}));
	const merged = new Map(pools.map((pool) => [pool.id, pool]));
	for (const { provider, reading } of records) for (const pool of reading?.pools ?? []) {
		const { id, name, subscription } = pool;
		const windows = windowsOf(pool, reading?.observedAt ?? 0, merged.get(id)?.windows ?? [], now);
		merged.set(id, {
			id,
			provider,
			name,
			subscription,
			windows
		});
	}
	const all = [...merged.values()].sort((a, b) => a.id < b.id ? -1 : 1);
	return {
		coverage: records.some(({ reading }) => reading !== null) ? coverageOf(all) : coverage,
		pools: all,
		readers
	};
}
function windowsOf({ windows }, observedAt, stored, now) {
	const newer = stored.filter((one) => storedCounts(one.observedAt === null ? null : Date.parse(one.observedAt), observedAt, now));
	const current = windows.map(({ window, remaining, resetAt }) => {
		const saved = newer.find((one) => one.window === window);
		if (saved !== void 0) return saved;
		const hasReset = resetAt !== null && resetAt <= now;
		const reserved = stored.find((one) => one.window === window)?.reserved ?? null;
		const left = hasReset ? null : remaining;
		return {
			window,
			remaining: left,
			reserved,
			available: left === null ? null : Math.max(0, left - (reserved ?? 0)),
			unit: left === null ? null : "%",
			observedAt: timeOf$1(observedAt),
			resetAt: timeOf$1(resetAt),
			stale: hasReset || observedAt > now || now - observedAt >= 36e5
		};
	});
	return [...current, ...newer.filter((one) => !current.includes(one))];
}
function coverageOf(pools) {
	const windows = pools.flatMap((pool) => pool.windows);
	const current = windows.filter((window) => !window.stale && window.remaining !== null);
	if (current.length === 0) return "unavailable";
	return current.length === windows.length ? "available" : "partial";
}
function timeOf$1(at) {
	return at === null ? null : new Date(at).toISOString();
}

// server/events/stream.ts
const MOST_BEHIND = 1048576;
var EventStream = class {
	#response;
	#first;
	#waiting = [];
	#behind = 0;
	#isFull = false;
	constructor(response, first) {
		this.#response = response;
		this.#first = [...first];
		this.#write();
	}
	send(text) {
		this.#waiting.push(text);
		this.#behind += Buffer.byteLength(text);
		this.#write();
		return this.#behind <= MOST_BEHIND;
	}
	async close() {
		if (this.#response.destroyed || this.#response.closed) return;
		const closed = once(this.#response, "close");
		if (this.#isFull) this.#response.destroy();
		else this.#response.end();
		await closed;
	}
	#write() {
		while (!this.#isFull && this.#response.writable) {
			const text = this.#first.shift()?.() ?? this.#next();
			if (text === void 0) return;
			if (this.#response.write(text)) continue;
			this.#isFull = true;
			this.#response.once("drain", () => {
				this.#isFull = false;
				this.#write();
			});
		}
	}
	#next() {
		const text = this.#waiting.shift();
		if (text !== void 0) this.#behind -= Buffer.byteLength(text);
		return text;
	}
};

// server/events/index.ts
const HEARTBEAT_MS = 15e3;
const MOST_STREAMS = 20;
function openEvents({ data, log, stop, run, build, workspaceKeys }) {
	const streams = /* @__PURE__ */ new Set();
	let heartbeat = null;
	const texts = /* @__PURE__ */ new WeakMap();
	const textOf = (section) => {
		const text = texts.get(section) ?? toText({
			event: "section",
			section
		});
		texts.set(section, text);
		return text;
	};
	const send = (open, text) => {
		if (open.stream.send(text)) return;
		log("stream-behind");
		open.close();
	};
	const beat = () => {
		for (const open of streams) if (open.session.isOpen()) send(open, HEARTBEAT);
		else open.close();
	};
	function workspaceOf(session) {
		try {
			return session.deviceId === void 0 || !session.isOpen() ? [] : workspaceKeys?.(session.deviceId) ?? [];
		} catch {
			return [];
		}
	}
	const start = (response, session) => {
		const first = data.sections.list(session.audience).map((section) => () => textOf(section));
		const hello = toText({
			event: "hello",
			runId: run,
			build,
			now: new Date(data.now()).toISOString(),
			isDemo: data.isDemo
		});
		const stream = new EventStream(response, [
			() => hello,
			...first,
			() => READY
		]);
		const closers = [data.sections.subscribe((section) => {
			if (maySee(session.audience, section.name)) send(open, textOf(section));
		})];
		const open = {
			stream,
			session,
			workspace: JSON.stringify(workspaceOf(session)),
			close: () => {
				streams.delete(open);
				for (const close of closers.splice(0)) close();
				if (streams.size === 0 && heartbeat !== null) {
					clearInterval(heartbeat);
					heartbeat = null;
				}
				return stream.close();
			}
		};
		streams.add(open);
		heartbeat ??= setInterval(beat, HEARTBEAT_MS).unref();
		response.once("close", () => {
			open.close();
		});
		closers.push(session.onEnd(() => {
			open.close();
		}), stop.add("streams", open.close));
	};
	return {
		disconnect: () => {
			for (const open of streams) open.close();
		},
		refreshWorkspace: () => {
			if (!workspaceKeys) return;
			const byViewer = /* @__PURE__ */ new Map();
			for (const open of streams) {
				if (open.session.deviceId === void 0 || !open.session.isOpen()) continue;
				const visible = byViewer.get(open.session.deviceId) ?? workspaceOf(open.session);
				byViewer.set(open.session.deviceId, visible);
				const signature = JSON.stringify(visible);
				if (open.workspace === signature) continue;
				open.workspace = signature;
				send(open, toText({
					event: "workspace",
					visible
				}));
			}
		},
		routes: [route({
			method: "GET",
			path: "/api/events",
			audience: "pc-and-phone",
			body: noBody,
			handle: ({ reply, session }) => {
				if (streams.size >= MOST_STREAMS) throw new Problem(429, "too-many-streams", "The dashboard is open in too many places. Close one of them, then try again.");
				reply.hijack();
				reply.raw.writeHead(200, {
					...headersOf(reply.getHeaders()),
					"content-type": "text/event-stream; charset=utf-8"
				});
				start(reply.raw, session);
			}
		})]
	};
}
function toText(event) {
	return `data: ${JSON.stringify(event)}\n\n`;
}
const READY = toText({ event: "ready" });
const HEARTBEAT = toText({ event: "heartbeat" });
function headersOf(headers) {
	return Object.fromEntries(Object.entries(headers).flatMap(([name, value]) => value === void 0 ? [] : [[name, value]]));
}

// server/activity/index.ts
var import_fastify = /* @__PURE__ */ __toESM(require_fastify(), 1);
const MINUTE$3 = 6e4;
const SILENCE = 15 * MINUTE$3;
const LONGER_THAN_USUAL = 3;
const FEWEST_GAPS = 3;
const CURRENT = 60 * MINUTE$3;
const MOST_REPORTS = 20;
function isQuiet(reports, now) {
	const last = reports.at(-1);
	const gaps = reports.slice(1).map((at, index) => at - (reports[index] ?? at)).sort((a, b) => a - b);
	if (last === void 0 || gaps.length < FEWEST_GAPS) return false;
	const silence = now - last;
	return silence > SILENCE && silence > LONGER_THAN_USUAL * median(gaps) && silence <= CURRENT;
}
function median(sorted) {
	const middle = sorted.slice(Math.ceil(sorted.length / 2) - 1, Math.floor(sorted.length / 2) + 1);
	return middle.reduce((sum, value) => sum + value, 0) / middle.length;
}
const rowSchema = object({
	attempt: string(),
	at: int()
});
var ActivityLog = class {
	#database;
	constructor(database) {
		this.#database = database;
	}
	record(project, reports) {
		const known = this.#read(project);
		const added = reports.filter((report) => known.get(attemptOf(report))?.includes(report.at) !== true);
		const running = new Set(reports.map(attemptOf));
		const ended = [...known.keys()].filter((attempt) => !running.has(attempt));
		if (added.length === 0 && ended.length === 0) return;
		this.#database.write("activity", (sql) => {
			const remove = sql.prepare("DELETE FROM reports WHERE project = ? AND attempt = ?");
			for (const attempt of ended) remove.run(project, attempt);
			const insert = sql.prepare("INSERT OR IGNORE INTO reports (project, attempt, at) VALUES (?, ?, ?)");
			const trim = sql.prepare(`DELETE FROM reports WHERE project = ?1 AND attempt = ?2 AND at NOT IN
        (SELECT at FROM reports WHERE project = ?1 AND attempt = ?2 ORDER BY at DESC LIMIT ${String(MOST_REPORTS)})`);
			for (const report of added) {
				insert.run(project, attemptOf(report), report.at);
				trim.run(project, attemptOf(report));
			}
		});
	}
	quietTasks(project, now) {
		return new Map([...this.#read(project)].flatMap(([attempt, times]) => {
			const [task = ""] = attempt.split(" ");
			const last = times.at(-1);
			return last !== void 0 && isQuiet(times, now) ? [[task, last]] : [];
		}));
	}
	keepOnly(projects) {
		const gone = this.#database.read((sql) => array$1(object({ project: string() })).parse(sql.prepare("SELECT DISTINCT project FROM reports").all())).filter(({ project }) => !projects.includes(project));
		if (gone.length === 0) return;
		this.#database.write("activity", (sql) => {
			for (const { project } of gone) sql.prepare("DELETE FROM reports WHERE project = ?").run(project);
		});
	}
	#read(project) {
		const rows = this.#database.read((sql) => array$1(rowSchema).parse(sql.prepare("SELECT attempt, at FROM reports WHERE project = ? ORDER BY attempt, at").all(project)));
		const times = /* @__PURE__ */ new Map();
		for (const { attempt, at } of rows) times.set(attempt, [...times.get(attempt) ?? [], at]);
		return times;
	}
};
function attemptOf({ taskId, attemptId }) {
	return `${taskId} ${attemptId}`;
}

// server/sections/index.ts
var SectionStore = class {
	#now;
	#held = /* @__PURE__ */ new Map();
	#revisions = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	#areas = /* @__PURE__ */ new Set();
	constructor(now = Date.now) {
		this.#now = now;
	}
	set(content) {
		const at = this.#time();
		const before = this.#held.get(content.name);
		const section = sectionSchema.parse({
			...content,
			revision: this.#nextRevision(content.name),
			changedAt: at,
			stale: null
		});
		const data = JSON.stringify(section.data);
		if (before?.data !== data) this.#publish({
			section,
			data,
			confirmedAt: at
		});
		else if (before.section.stale !== null) this.#publish({
			section: {
				...section,
				changedAt: before.section.changedAt
			},
			data,
			confirmedAt: at
		});
		else before.confirmedAt = at;
	}
	updateStale(content) {
		const before = this.#held.get(content.name);
		if (!before?.section.stale) {
			this.set(content);
			return;
		}
		const section = sectionSchema.parse({
			...content,
			revision: this.#nextRevision(content.name),
			changedAt: this.#time(),
			stale: before.section.stale
		});
		const data = JSON.stringify(section.data);
		if (data !== before.data) this.#publish({
			section,
			data,
			confirmedAt: before.confirmedAt
		});
	}
	markStale(name, reason) {
		const held = this.#held.get(name);
		if (held === void 0 || held.section.stale?.reason === reason) return;
		this.#publish({
			...held,
			section: {
				...held.section,
				revision: this.#nextRevision(name),
				stale: {
					since: held.confirmedAt,
					reason
				}
			}
		});
	}
	remove(name) {
		this.#held.delete(name);
	}
	get(name) {
		return this.#held.get(name)?.section;
	}
	list(audience) {
		return [...this.#held.values()].flatMap(({ section }) => maySee(audience, section.name) ? [section] : []);
	}
	get isFollowed() {
		return this.#listeners.size > 0;
	}
	subscribe(changed) {
		this.#listeners.add(changed);
		return () => {
			this.#listeners.delete(changed);
		};
	}
	watch(changed) {
		this.#areas.add(changed);
		return () => {
			this.#areas.delete(changed);
		};
	}
	#publish(held) {
		const { section } = held;
		this.#held.set(section.name, held);
		this.#revisions.set(section.name, section.revision);
		for (const changed of [...this.#listeners, ...this.#areas]) changed(section);
	}
	#nextRevision(name) {
		return (this.#revisions.get(name) ?? 0) + 1;
	}
	#time() {
		return new Date(this.#now()).toISOString();
	}
};

// server/t3-sync/reader.ts
const t3Id = string().refine(isT3Id);
const runtime = object({
	version: literal(1),
	origin: string(),
	port: int().min(1).max(65535),
	pid: int().positive(),
	startedAt: string().min(1)
});
function metadata(home, name) {
	const path = localWindowsPath(join(home, "userdata", name), true);
	if (lstatSync(path).size > 16384) throw new Error("Invalid metadata.");
	return readFileSync(path, "utf8").trim();
}
function localTarget(home) {
	const state = runtime.parse(JSON.parse(metadata(home, "server-runtime.json")));
	if (state.origin !== "http://127.0.0.1:" + String(state.port)) throw new Error("Not local.");
	process.kill(state.pid, 0);
	return {
		...state,
		environmentId: t3Id.parse(metadata(home, "environment-id"))
	};
}
function desktopCli(profile, execute = runProgram, env = process.env) {
	return async (command, signal) => {
		if (process.platform !== "win32") throw new Error("Unsupported installation.");
		const home = localWindowsPath(env["T3CODE_HOME"] ?? join(profile, ".t3"));
		const before = localTarget(home);
		const result = await execute(t3Launch(home, command, signal, env));
		if (result.ended !== "exited" || result.code !== 0 || JSON.stringify(localTarget(home)) !== JSON.stringify(before)) throw new Error("Read failed.");
		return {
			environmentId: before.environmentId,
			output: result.output
		};
	};
}
const row = object({
	threadId: t3Id,
	projectId: t3Id,
	environmentId: t3Id.optional(),
	status: tokenSchema,
	latestRunId: t3Id.nullable(),
	activeRunId: t3Id.nullish(),
	delegatedFrom: object({
		environmentId: t3Id.optional(),
		threadId: t3Id
	}).nullish(),
	parentThreadId: t3Id.nullish(),
	relationshipToParent: tokenSchema.nullish(),
	pendingBackgroundTasks: array$1(object({ kind: tokenSchema })).optional(),
	blockedOnThreadWait: boolean$1().optional()
});
const detail = object({
	environmentId: t3Id.optional(),
	thread: row.extend({
		activeRunId: t3Id.nullable(),
		worktreePath: string().nullable()
	})
});
const inactive = /* @__PURE__ */ new Set([
	"idle",
	"completed",
	"failed",
	"cancelled",
	"rolled_back",
	"interrupted"
]);
const pending = /* @__PURE__ */ new Set([
	"preparing",
	"queued",
	"starting"
]);
const active = /* @__PURE__ */ new Set([
	...pending,
	"running",
	"waiting"
]);
function foreignDelegation(item, local) {
	const from = item.delegatedFrom?.environmentId;
	return from !== void 0 && from !== local;
}
async function read(cli, command, signal) {
	const deadline = AbortSignal.any([signal, AbortSignal.timeout(4e3)]);
	deadline.throwIfAborted();
	const { output, environmentId } = await cli(command, deadline);
	deadline.throwIfAborted();
	if (Buffer.byteLength(output) > 1048576 || output.includes("�")) throw new Error("Incomplete output.");
	return {
		data: JSON.parse(output),
		local: t3Id.parse(environmentId)
	};
}
async function listThreads(cli, target, signal) {
	const { data, local } = await read(cli, { list: target.root }, signal);
	const rows = array$1(row).max(4096).parse(data);
	const keys = /* @__PURE__ */ new Set();
	const parents = /* @__PURE__ */ new Set();
	const eligible = rows.filter((item) => {
		if (item.environmentId !== void 0 && item.environmentId !== local) throw new Error("Different environment.");
		if (inactive.has(item.status) && item.activeRunId) throw new Error("Contradictory run.");
		if (item.projectId !== rows[0]?.projectId || keys.has(item.threadId)) throw new Error("Ambiguous list.");
		keys.add(item.threadId);
		return !foreignDelegation(item, local) || item.environmentId === local && active.has(item.status);
	});
	for (const item of eligible) {
		if (inactive.has(item.status) || foreignDelegation(item, local)) continue;
		if (item.relationshipToParent === "subagent" && item.parentThreadId) parents.add(item.parentThreadId);
		if (item.delegatedFrom) parents.add(item.delegatedFrom.threadId);
	}
	return eligible.map((item) => ({
		item,
		local,
		key: t3SessionKey(item.threadId),
		inactive: inactive.has(item.status),
		candidate: active.has(item.status),
		parent: parents.has(item.threadId)
	}));
}
var RejectedCheckout = class extends Error {};
function waitingOnWorkers(item) {
	return item.blockedOnThreadWait === true || item.pendingBackgroundTasks?.some((task) => task.kind === "subagent") === true;
}
function monitorOnlyWait(item) {
	const tasks = item.pendingBackgroundTasks;
	return item.status === "waiting" && !item.activeRunId && item.blockedOnThreadWait !== true && tasks !== void 0 && tasks.length > 0 && tasks.every((task) => task.kind === "monitor");
}
async function showThread(cli, target, { item, local, parent }, signal, now) {
	const result = await read(cli, { show: item.threadId }, signal);
	const { thread, environmentId = local } = detail.parse(result.data);
	const crossEnvironmentParent = foreignDelegation(item, local);
	if ((thread.environmentId ?? local) !== local || foreignDelegation(thread, local) !== crossEnvironmentParent || crossEnvironmentParent && (thread.environmentId !== local || thread.delegatedFrom?.threadId !== item.delegatedFrom?.threadId || thread.delegatedFrom?.environmentId !== item.delegatedFrom?.environmentId)) throw new Error("Different environment.");
	if (local !== result.local || environmentId !== local || thread.projectId !== item.projectId || thread.threadId !== item.threadId) throw new Error("Unrelated thread.");
	if (inactive.has(thread.status) && thread.activeRunId === null) return null;
	if (!parent && item.latestRunId !== null && item.latestRunId === thread.latestRunId && monitorOnlyWait(item) && monitorOnlyWait(thread)) return null;
	if (!active.has(thread.status) || !thread.activeRunId || thread.latestRunId !== thread.activeRunId || item.activeRunId && item.activeRunId !== thread.activeRunId || thread.latestRunId !== item.latestRunId) throw new Error("Unconfirmed run.");
	if (thread.status === "waiting" && (parent || !thread.pendingBackgroundTasks || waitingOnWorkers(item) || waitingOnWorkers(thread))) return null;
	const path = thread.worktreePath ?? target.root;
	let top;
	try {
		if (!isLocalPath(path)) throw new Error("Not local.");
		top = process.platform === "win32" ? canonicalPath(localWindowsPath(path)) : canonicalPath(path);
	} catch {
		throw new RejectedCheckout("Checkout unavailable.");
	}
	const checkout = createHash("sha256").update(top).digest("hex");
	return {
		sessionKey: t3SessionKey(thread.threadId),
		attemptId: t3AttemptId(thread.threadId, thread.activeRunId),
		checkout,
		observedAt: now(),
		state: pending.has(thread.status) ? "pending" : "started",
		executionEnvironment: local,
		...crossEnvironmentParent && { crossEnvironmentParent: true }
	};
}

// server/t3-sync/index.ts
const FILE = "t3-sync";
const PERIOD = 3e4;
const MAX_ROOTS = 4;
function consent(home, change) {
	const folder = openPrivateFolder(home, { create: change !== void 0 });
	if (change !== void 0) folder?.write(FILE, change ? "enabled" : "disabled");
	return folder?.read(FILE) === "enabled";
}
const syncStatus = object({
	enabled: boolean$1(),
	lastSuccess: number$1().nullable(),
	failed: boolean$1()
});
function select(items, age, offset, limit) {
	function rotate(group) {
		const start = offset % Math.max(1, group.length);
		return [...group.slice(start), ...group.slice(0, start)];
	}
	const known = rotate(items.filter((item) => age(item) !== void 0)).sort((a, b) => (age(a) ?? 0) - (age(b) ?? 0));
	const newItems = rotate(items.filter((item) => age(item) === void 0));
	const first = known.splice(0, 1);
	const discovery = newItems.splice(0, 1);
	return [
		...first,
		...discovery,
		...known,
		...newItems
	].slice(0, limit);
}
var T3Sync = class {
	#options;
	#cli;
	#samples = /* @__PURE__ */ new Map();
	#offsets = /* @__PURE__ */ new Map();
	#health = /* @__PURE__ */ new Map();
	#deferredRoots = /* @__PURE__ */ new Set();
	#roots = /* @__PURE__ */ new Map();
	#ready = false;
	#offset = 0;
	#enabled = false;
	#lastSuccess = null;
	#failed = false;
	#timer;
	#expiry;
	#running;
	#closed = false;
	constructor(options) {
		this.#options = options;
		this.#cli = options.cli ?? desktopCli(options.home);
	}
	follow(targets) {
		const seen = /* @__PURE__ */ new Set();
		const duplicate = /* @__PURE__ */ new Set();
		for (const { common } of targets.values()) {
			if (seen.has(common)) duplicate.add(common);
			seen.add(common);
		}
		const roots = /* @__PURE__ */ new Map();
		for (const [id, target] of targets) if (!duplicate.has(target.common)) roots.set(id, { ...target });
		for (const [id, before] of this.#roots) {
			const target = roots.get(id);
			if (target?.common !== before.common || target.root !== before.root) {
				this.#set(id, []);
				this.#offsets.delete(id);
				this.#health.delete(id);
				this.#deferredRoots.delete(id);
			} else roots.set(id, before);
		}
		this.#roots = roots;
		const first = !this.#ready;
		this.#ready = true;
		const wasEnabled = this.#enabled;
		this.status();
		if (first && wasEnabled) this.#start();
	}
	status() {
		let enabled = false;
		try {
			enabled = !this.#closed && consent(this.#options.home);
		} catch {}
		if (enabled !== this.#enabled) {
			this.#enabled = enabled;
			if (enabled) {
				this.#timer = setInterval(() => {
					this.#start();
				}, PERIOD).unref();
				this.#start();
			} else {
				clearInterval(this.#timer);
				this.#running?.abort();
				this.#failed = false;
				this.#lastSuccess = null;
				for (const id of this.#samples.keys()) this.#set(id, []);
				this.#offsets.clear();
				this.#health.clear();
				this.#deferredRoots.clear();
			}
		}
		return {
			enabled,
			lastSuccess: this.#lastSuccess,
			failed: this.#failed
		};
	}
	activity(id, now) {
		if (!this.status().enabled) return {
			sampleHealth: "disabled",
			samples: [],
			deferred: false
		};
		const last = this.#health.get(id);
		const deferred = this.#deferredRoots.has(id) || last?.deferred === true;
		if (!last || last.at > now || now - last.at >= PERIOD * 2) return {
			sampleHealth: "unread",
			samples: [],
			deferred
		};
		return {
			sampleHealth: last.ok ? "ok" : "failed",
			samples: (this.#samples.get(id) ?? []).filter((sample) => sample.observedAt <= now && now - sample.observedAt < PERIOD * 2),
			deferred
		};
	}
	close() {
		this.#closed = true;
		this.#samples.clear();
		this.status();
		clearTimeout(this.#expiry);
	}
	#set(id, samples) {
		if (this.#closed) return;
		const before = this.#samples.get(id) ?? [];
		if (JSON.stringify(before) === JSON.stringify(samples)) return;
		if (samples.length === 0) this.#samples.delete(id);
		else this.#samples.set(id, samples);
		this.#options.changed(id, samples);
		this.#scheduleExpiry();
	}
	#scheduleExpiry() {
		clearTimeout(this.#expiry);
		const times = [...this.#samples.values()].flat().map((sample) => sample.observedAt);
		if (!times.length) return;
		this.#expiry = setTimeout(() => {
			const now = this.#options.now();
			for (const [id, samples] of this.#samples) this.#set(id, samples.filter((s) => s.observedAt <= now && now - s.observedAt < PERIOD * 2));
			this.#scheduleExpiry();
		}, Math.max(1, Math.min(...times) + PERIOD * 2 - this.#options.now())).unref();
	}
	#start() {
		if (!this.#enabled || !this.#ready || this.#running) return;
		const run = new AbortController();
		this.#running = run;
		const signal = AbortSignal.any([run.signal, AbortSignal.timeout(24e3)]);
		this.#poll(signal, run.signal).catch(() => false).then((success) => {
			this.#running = void 0;
			if (run.signal.aborted) {
				this.#start();
				return;
			}
			this.#failed = !success || signal.aborted;
			if (!this.#failed) this.#lastSuccess = this.#options.now();
		});
	}
	#cancelled(signal) {
		return signal.aborted || !this.status().enabled;
	}
	async #poll(signal, stopped) {
		let success = true;
		const selected = new Map(select([...this.#roots], ([id]) => this.#samples.get(id)?.[0]?.observedAt, this.#offset++, MAX_ROOTS));
		for (const id of this.#roots.keys()) if (!selected.has(id)) this.#deferredRoots.add(id);
		for (const [id, target] of selected) {
			if (this.#cancelled(signal)) {
				if (!this.#cancelled(stopped)) {
					for (const [skipped, root] of selected) if (this.#roots.get(skipped) === root) this.#deferredRoots.add(skipped);
				}
				return false;
			}
			selected.delete(id);
			if (this.#roots.get(id) !== target) continue;
			let complete = true;
			try {
				const rows = await listThreads(this.#cli, target, signal);
				if (this.#roots.get(id) !== target) continue;
				const before = new Map(this.#samples.get(id)?.map((sample) => [sample.sessionKey, sample]));
				for (const { inactive, key, item } of rows) {
					const prior = before.get(key);
					if (inactive || prior && item.latestRunId && prior.attemptId !== t3AttemptId(item.threadId, item.latestRunId)) before.delete(key);
				}
				const offset = this.#offsets.get(id) ?? 0;
				const eligible = rows.filter((row) => row.candidate);
				const candidates = select(eligible, (row) => before.get(row.key)?.observedAt, offset, 4);
				this.#offsets.set(id, offset + 1);
				let attempted = 0;
				for (const candidate of candidates) {
					if (this.#cancelled(signal)) break;
					if (this.#roots.get(id) !== target) break;
					attempted++;
					try {
						const sample = await showThread(this.#cli, target, candidate, signal, this.#options.now);
						if (sample) before.set(sample.sessionKey, sample);
						else before.delete(candidate.key);
					} catch (error) {
						if (error instanceof RejectedCheckout) before.delete(candidate.key);
						if (this.#roots.get(id) === target) complete = false;
					}
				}
				if (this.#cancelled(stopped)) return false;
				if (this.#roots.get(id) !== target) continue;
				const now = this.#options.now();
				complete &&= !signal.aborted;
				this.#deferredRoots.delete(id);
				this.#health.set(id, {
					at: now,
					ok: complete,
					deferred: attempted < eligible.length
				});
				this.#set(id, [...before.values()].filter((s) => now - s.observedAt < PERIOD * 2).sort((a, b) => a.observedAt - b.observedAt));
			} catch {
				if (this.#roots.get(id) === target && !this.#cancelled(stopped)) {
					complete = false;
					this.#deferredRoots.delete(id);
					this.#health.set(id, {
						at: this.#options.now(),
						ok: false,
						deferred: false
					});
				}
			}
			success &&= complete;
		}
		return success;
	}
};

// server/snapshots/client.ts
var NoAnswer = class extends Error {
	reason;
	constructor(reason) {
		super(`The snapshot worker gave no answer: ${reason}.`);
		this.name = "NoAnswer";
		this.reason = reason;
	}
};
var SnapshotClient = class {
	#file;
	#home;
	#worker = null;
	#waiting = null;
	#number = 0;
	#closed = false;
	constructor(file, home) {
		this.#file = file;
		this.#home = home;
	}
	async scan(now) {
		return scanSchema.parse(await this.#ask({
			ask: "scan",
			now
		}));
	}
	async project(request) {
		return builtProjectSchema.parse(await this.#ask({
			ask: "project",
			...request
		}));
	}
	async close() {
		const worker = this.#worker;
		this.#closed = true;
		this.#give({ reason: "crash" });
		this.#worker = null;
		await worker?.terminate();
	}
	async #ask(request) {
		if (this.#closed) throw new NoAnswer("crash");
		if (this.#waiting !== null) throw new Error("Ask one question at a time.");
		const worker = this.#worker ??= this.#start();
		const number = this.#number += 1;
		const { promise, resolve } = Promise.withResolvers();
		this.#waiting = {
			number,
			settle: resolve
		};
		const deadline = setTimeout(() => {
			this.#replace(worker, "timeout");
		}, SNAPSHOT_DEADLINE_MS);
		worker.postMessage({
			number,
			request
		});
		const result = await promise;
		clearTimeout(deadline);
		if ("reason" in result) throw new NoAnswer(result.reason);
		return result.answer;
	}
	#start() {
		const worker = new Worker(this.#file, {
			workerData: { home: this.#home },
			execArgv: []
		});
		worker.unref();
		worker.on("message", (value) => {
			const message = messageSchema.parse(value);
			if (message.type === "ready" || message.number !== this.#waiting?.number) return;
			this.#give(message.type === "answer" ? { answer: message.answer } : { reason: "error" });
		});
		worker.on("error", () => {
			this.#replace(worker, "crash");
		});
		worker.on("exit", () => {
			this.#replace(worker, "crash");
		});
		return worker;
	}
	#replace(worker, reason) {
		if (worker !== this.#worker) return;
		this.#worker = null;
		worker.terminate();
		this.#give({ reason });
	}
	#give(result) {
		this.#waiting?.settle(result);
		this.#waiting = null;
	}
};

// server/snapshots/combined.ts
const MINUTE$2 = 6e4;
const HOUR$1 = 60 * MINUTE$2;
function owner({ source, row }) {
	return JSON.stringify([
		source.id,
		row.runKey,
		row.assignmentKey
	]);
}
function group(source, row) {
	return JSON.stringify([
		source,
		row.runKey,
		row.sliceRef
	]);
}
function assignmentGroup({ source, row }) {
	return row.kind !== "suppression" && row.reference.kind === "slice" ? group(source.id, {
		runKey: row.runKey,
		sliceRef: row.reference.key
	}) : void 0;
}
function matches({ source, row }, sample) {
	if (row.t3Key !== sample.t3Key) return false;
	if (row.execution.source === "reporter") return source.id === sample.source;
	if (row.execution.source === "environment") return sample.execution.source === "environment" && sample.execution.key === row.execution.key;
	return true;
}
function deadline(source, observedAt, lifetime) {
	return Math.min(source.deadline, observedAt + lifetime - (source.clockTolerance ?? 0));
}
var CombinedActivity = class {
	#published = /* @__PURE__ */ new Map();
	#terminals = /* @__PURE__ */ new Map();
	#resets = /* @__PURE__ */ new Map();
	#wall;
	#tick = 0;
	forgetRevoked(allowed) {
		for (const [key, reset] of this.#resets) if (!allowed.has(reset.source)) this.#resets.delete(key);
		for (const [key, terminal] of this.#terminals) if (!allowed.has(terminal.source.id)) this.#terminals.delete(key);
		for (const [key, evidence] of this.#published) if (!allowed.has(evidence.source.id)) this.#published.delete(key);
	}
	collect(sources, now, tick, allowed = new Set(sources.map((source) => source.id))) {
		const at = this.#wall = this.#wall === void 0 ? now : Math.max(now, this.#wall + Math.max(0, tick - this.#tick));
		this.#tick = tick;
		if (allowed) this.forgetRevoked(allowed);
		const fresh = sources.filter((source) => source.deadline > at);
		const correlationIncomplete = fresh.some((source) => source.report.correlationIncomplete);
		const rows = fresh.flatMap((source) => source.report.assignments.map((row) => ({
			source,
			row
		})));
		const transitions = fresh.flatMap((source) => source.report.transitions.map((row) => ({
			source,
			row
		})));
		const observations = Map.groupBy(rows, assignmentGroup);
		for (const { source, row } of transitions) {
			const reset = row.state === "reset" ? row.at : row.lastResetAt;
			if (reset === void 0) continue;
			const key = group(source.id, row);
			const previous = this.#resets.get(key);
			if (reset < (previous?.at ?? -1)) continue;
			const until = Math.max(reset + 2 * HOUR$1, previous?.until ?? 0, ...(observations.get(key) ?? []).flatMap(({ row }) => row.kind !== "suppression" && row.firstObservedAt <= reset ? [row.observedAt + 2 * HOUR$1] : []));
			if (until > at) this.#resets.set(key, {
				source: source.id,
				at: reset,
				until
			});
		}
		for (const row of rows) {
			const key = assignmentGroup(row);
			const reset = key === void 0 ? void 0 : this.#resets.get(key);
			if (reset && row.row.kind !== "suppression" && row.row.firstObservedAt <= reset.at) reset.until = Math.max(reset.until, row.row.observedAt + 2 * HOUR$1);
		}
		for (const [key, reset] of this.#resets) if (reset.until <= at) this.#resets.delete(key);
		for (const [key, terminal] of this.#terminals) if (terminal.until <= at) this.#terminals.delete(key);
		for (const [key, evidence] of this.#published) if (evidence.row.observedAt + 2 * HOUR$1 <= at) this.#published.delete(key);
		for (const evidence of rows) if (evidence.row.kind !== "suppression") this.#published.set(owner(evidence), evidence);
		for (const evidence of rows) {
			const { row } = evidence;
			const key = owner(evidence);
			const previous = this.#published.get(key);
			const until = row.observedAt + HOUR$1 - (evidence.source.clockTolerance ?? 0);
			if (row.kind === "suppression" && until > at && !this.#terminals.has(key) && (!previous || previous.row.t3Key === row.t3Key && previous.row.observedAt <= row.observedAt)) this.#terminals.set(key, {
				...evidence,
				until
			});
		}
		const assignments = rows.flatMap((evidence) => {
			const { row, source } = evidence;
			if (row.kind === "suppression" || deadline(source, row.observedAt, 2 * HOUR$1) <= at || this.#terminals.has(owner(evidence))) return [];
			const key = assignmentGroup(evidence);
			const reset = key === void 0 ? void 0 : this.#resets.get(key)?.at;
			return [{
				source,
				row,
				retired: reset !== void 0 && row.firstObservedAt <= reset
			}];
		});
		const samples = fresh.flatMap((source) => source.report.samples.flatMap((row) => {
			const expiresAt = deadline(source, row.observedAt, MINUTE$2);
			return expiresAt <= at ? [] : [{
				...row,
				expiresAt,
				machine: source.name,
				source: source.id
			}];
		}));
		const byAttempt = Map.groupBy(samples, (row) => row.t3Key);
		const candidates = Map.groupBy(assignments, ({ row }) => row.t3Key);
		const endings = Map.groupBy(this.#terminals.values(), ({ row }) => row.t3Key);
		const published = Map.groupBy(this.#published.values(), ({ row }) => row.t3Key);
		const environment = Map.groupBy(fresh.flatMap((source) => source.report.environments.flatMap((row) => {
			const expiresAt = deadline(source, row.observedAt, MINUTE$2);
			return expiresAt > at ? [{
				key: row.key,
				source,
				expiresAt
			}] : [];
		})), (row) => row.key);
		const claimed = /* @__PURE__ */ new Set();
		const work = [];
		for (const evidence of assignments) {
			const { source, row, retired } = evidence;
			const matching = (row.t3Key === void 0 ? [] : byAttempt.get(row.t3Key) ?? []).filter((sample) => matches(evidence, sample));
			const [sample] = matching;
			const bound = row.execution.source === "environment" ? environment.get(row.execution.key) ?? [] : [];
			const match = sample && matching.length === 1 && bound.length <= 1 && candidates.get(sample.t3Key)?.filter((candidate) => matches(candidate, sample)).length === 1 && !endings.get(sample.t3Key)?.some((ending) => matches(ending, sample)) ? sample : void 0;
			if (match) claimed.add(match);
			if (retired) continue;
			const runGroup = assignmentGroup(evidence);
			const expiry = deadline(source, row.observedAt, HOUR$1);
			const owners = new Set((row.t3Key === void 0 ? [] : candidates.get(row.t3Key) ?? []).filter((candidate) => !candidate.retired).map(owner));
			const ambiguous = bound.length > 1 || !match && (matching.length > 0 || owners.size > 1);
			const verified = !ambiguous && bound.length === 1 ? bound[0] : void 0;
			const machine = ambiguous ? null : row.execution.source === "reporter" ? source.name : match?.machine ?? verified?.source.name ?? null;
			if (row.kind === "current" && expiry > at) work.push({
				key: row.assignmentKey,
				source: source.id,
				reporter: source.name,
				group: runGroup,
				reference: row.reference,
				role: row.role,
				state: row.state,
				machine,
				machineExpiresAt: row.execution.source === "reporter" ? void 0 : match?.expiresAt ?? verified?.expiresAt,
				observedAt: row.observedAt,
				startedAt: row.startedAt,
				expiresAt: expiry
			});
			else if (match) work.push({
				key: row.assignmentKey,
				source: source.id,
				reporter: source.name,
				group: runGroup,
				reference: row.reference,
				role: row.role,
				state: match.state,
				machine: match.machine,
				observedAt: row.observedAt,
				startedAt: void 0,
				expiresAt: Math.min(match.expiresAt, deadline(source, row.observedAt, 2 * HOUR$1))
			});
		}
		for (const sample of samples) {
			if (sample.boundOnly || claimed.has(sample) || correlationIncomplete) continue;
			const terminal = endings.get(sample.t3Key)?.filter((evidence) => matches(evidence, sample));
			const [ended] = terminal ?? [];
			if (!published.get(sample.t3Key)?.some((evidence) => owner(evidence) !== (ended && owner(ended)) && matches(evidence, sample)) && ended && terminal?.length === 1 && byAttempt.get(sample.t3Key)?.length === 1 && this.#published.has(owner(ended))) continue;
			work.push({
				key: sample.t3Key,
				source: sample.source,
				reporter: sample.machine,
				group: void 0,
				reference: { kind: "project" },
				role: "session",
				state: sample.state,
				sampled: true,
				machine: sample.machine,
				observedAt: sample.observedAt,
				startedAt: void 0,
				expiresAt: sample.expiresAt
			});
		}
		return {
			work,
			waits: transitions.flatMap(({ source, row }) => {
				const { state, sliceRef } = row;
				const expiresAt = deadline(source, row.at, HOUR$1);
				return expiresAt <= at || state !== "ci" && state !== "approval" && state !== "dependency" ? [] : [{
					id: group(source.id, row),
					machine: source.name,
					sliceRef,
					state,
					at: row.at,
					expiresAt
				}];
			})
		};
	}
};

// server/snapshots/sharing.ts
const LOCAL_ID = "local-observations";
const MINUTE$1 = 6e4;
function sharedProject(project, machines, combined, now, read) {
	return projectActivity(project, machines.receiver.activity(project.id), combined, now, {
		destination: machines.sender.destination(),
		read
	});
}
function receivedProject(project, receiver, combined, now) {
	return projectActivity(project, receiver.activity(project.id, false), combined, now);
}
function projectActivity(project, activity, combined, now, desktop) {
	const destination = desktop?.destination;
	const { localName, sources, reports, key } = activity;
	if (!sources.length && destination === void 0) {
		combined.collect([], now, performance.now());
		return project;
	}
	const tick = performance.now();
	const remote = new Map(reports.map((report) => [report.grant, report]));
	const input = reports.map((report) => ({
		id: report.grant,
		name: report.name,
		report: report.snapshot,
		deadline: Math.ceil(now + MINUTE$1 - reportAge(report, now, tick)),
		clockTolerance: REPORT_CLOCK_TOLERANCE
	}));
	const allowed = /* @__PURE__ */ new Set([LOCAL_ID, ...sources.map((row) => row.grant)]);
	combined.forgetRevoked(allowed);
	const local = key === void 0 ? void 0 : desktop?.read(LOCAL_ID, key);
	if (local) input.push({
		id: LOCAL_ID,
		name: localName,
		report: local.report,
		deadline: 1e400
	});
	const { work, waits } = combined.collect(input, now, tick, null);
	if (desktop && local?.report.readHealth !== "ok") waits.push(...localWaits(project, now, localName).filter((wait) => !waits.some((current) => current.machine === localName && current.sliceRef === wait.sliceRef)));
	const sharing = {
		localOnly: destination !== void 0,
		receiver: destination ?? null,
		waits,
		localWaitsProjected: true,
		sources: sources.map(({ grant, name, status, lastContact, authenticatedAt, lastRead }) => {
			const current = remote.get(grant);
			const expiresAt = current ? Math.ceil(now + MINUTE$1 - reportAge(current, now, tick)) : void 0;
			if (desktop) return {
				name,
				lastContact,
				expiresAt,
				status: current ? health(current.snapshot) : status
			};
			const off = [
				"sender revoked",
				"grant revoked",
				"grant required",
				"pairing required",
				"pending",
				"consent required"
			].includes(status);
			return {
				name: status === "sender revoked" ? "Expected sender" : name,
				lastContact: authenticatedAt ?? null,
				lastRead,
				expiresAt,
				status: current ? health(current.snapshot) : off ? "sharing off" : "no report"
			};
		})
	};
	if (!desktop) sharing.activityCoverage = receiverActivityCoverage(sharing.sources);
	if (local && health(local.report) !== "current") sharing.sources.unshift({
		name: localName,
		status: health(local.report),
		lastContact: null
	});
	const existing = project.tasks ?? [];
	const ids = local?.ids ?? /* @__PURE__ */ new Map();
	const owned = new Set(ids.values());
	const localById = new Map(existing.map((row) => [row.id, row]));
	const localMatches = Map.groupBy(work.filter((row) => row.source === LOCAL_ID), (row) => ids.get(row.key));
	const slices = project.state === "available" ? project.slices : [];
	const active = work.flatMap((row) => {
		const sliceRef = row.reference.kind === "slice" ? row.reference.key : null;
		const slice = slices.find((slice) => slice.ref === sliceRef);
		if (slice && (slice.state === "merged" || isClosed(slice))) return [];
		const existingId = row.source === LOCAL_ID ? ids.get(row.key) : void 0;
		return [taskOf(row, existingId !== void 0 && localMatches.get(existingId)?.length === 1 ? localById.get(existingId) : void 0, slice?.title)];
	});
	const tasks = [...existing.flatMap((row) => {
		if (owned.has(row.id) && row.active) return [];
		if (!local || !row.active) return [row];
		const reported = row.reportedAt === null ? null : Date.parse(row.reportedAt);
		const expiresAt = reported === null ? 0 : reported + (row.source === "t3" ? MINUTE$1 : 60 * MINUTE$1);
		return expiresAt > now ? [{
			...row,
			expiresAt
		}] : [];
	}), ...active];
	if (project.state === "unavailable") return {
		...project,
		sharing,
		tasks
	};
	const coverage = !desktop ? sharing.activityCoverage === "complete" ? "complete" : "incomplete" : local && sharing.sources.every((row) => row.status === "current") && (project.activeCount.coverage === "complete" || project.sources.assignments === "available" && !project.sources.assignmentsReadFailed) ? "complete" : project.activeCount.coverage === "complete" && !sources.length ? "complete" : "incomplete";
	const seen = Math.max(0, ...sharing.sources.map((source) => source.lastRead ?? 0));
	const freshness = input.length > 0 ? coverage === "complete" ? "available" : "partial" : seen > 0 ? "stale" : "unavailable";
	return {
		...project,
		sharing,
		tasks,
		activeCount: {
			coverage,
			verified: tasks.filter(isRunning).length
		},
		sources: desktop ? project.sources : {
			...project.sources,
			assignments: freshness,
			assignmentsObservedAt: seen ? new Date(seen).toISOString() : null
		}
	};
}
function localWaits(project, now, machine) {
	if (project.state !== "available") return [];
	return [...Map.groupBy(project.reports ?? [], (row) => row.sliceRef)].flatMap(([sliceRef, history]) => {
		const latest = history.at(-1);
		if (!latest) return [];
		const { state, at } = latest;
		const expiresAt = at + 60 * MINUTE$1;
		return expiresAt <= now || state !== "ci" && state !== "approval" && state !== "dependency" ? [] : [{
			id: `local-wait:${sliceRef}`,
			sliceRef,
			machine,
			state,
			at,
			expiresAt
		}];
	});
}
function health(report) {
	if (report.sampleHealth === "failed") return "T3 read failed";
	if (report.sampleHealth === "unread") return "T3 read pending";
	if (report.readHealth === "partial") return "incomplete report";
	return "current";
}
const ROLE = {
	implementation: "Implementation",
	review: "Review",
	planning: "Planning",
	session: "Session"
};
function taskOf(row, local, sliceTitle) {
	const reference = row.reference.kind === "project" ? null : row.reference.key;
	const role = ROLE[row.role];
	return {
		...local ?? {
			id: row.source + ":" + row.key,
			title: sliceTitle ?? reference ?? (row.sampled ? "T3 session" : role),
			role,
			source: row.sampled ? "t3" : null,
			sliceRef: row.reference.kind === "slice" ? row.reference.key : null,
			note: null,
			noteAt: null,
			quietSince: null,
			endedAt: null,
			prOpenedAt: null,
			ciGreenAt: null,
			harness: null,
			model: null,
			subscription: null,
			rationale: null,
			learning: null,
			poolIds: []
		},
		role,
		state: row.state,
		active: true,
		evidence: "current",
		machine: row.machine,
		reporter: row.reporter,
		machineGroup: row.group,
		machineExpiresAt: row.machineExpiresAt === void 0 ? void 0 : Math.floor(row.machineExpiresAt),
		...row.reference.kind === "plan" && { planKey: row.reference.key + ".md" },
		expiresAt: Number.isFinite(row.expiresAt) ? Math.max(0, Math.floor(row.expiresAt)) : void 0,
		reportedAt: new Date(row.observedAt).toISOString(),
		startedAt: local?.startedAt ?? (row.startedAt === void 0 ? null : new Date(row.startedAt).toISOString())
	};
}

// server/snapshots/watcher.ts
const IGNORED = /^app$|\.(?:lock|tmp)$/;
function watchFolders(changed) {
	const watchers = /* @__PURE__ */ new Map();
	const leave = (folder) => {
		watchers.get(folder)?.close();
		watchers.delete(folder);
	};
	return {
		follow(folders) {
			for (const folder of watchers.keys()) if (!folders.includes(folder)) leave(folder);
			for (const folder of new Set(folders)) {
				if (watchers.has(folder) || !existsSync(folder)) continue;
				try {
					const watcher = watch(folder, { persistent: false }, (_event, name) => {
						if (!existsSync(folder)) leave(folder);
						if (name === null || !IGNORED.test(name)) changed();
					});
					watcher.on("error", () => {
						leave(folder);
					});
					watchers.set(folder, watcher);
				} catch {}
			}
		},
		close() {
			for (const folder of watchers.keys()) leave(folder);
		}
	};
}

// server/snapshots/index.ts
const CHECK_MS = 5e3;
const REBUILD_MS = 6e4;
const BURST_MS = 100;
function sameRun(a, b) {
	return a.sessionKey === b.sessionKey && a.attemptId === b.attemptId && a.checkout === b.checkout && a.executionEnvironment === b.executionEnvironment && a.crossEnvironmentParent === b.crossEnvironmentParent;
}
var Snapshots = class {
	sync;
	#scan;
	#machines;
	#options;
	#client;
	#watcher;
	#check;
	#projects = /* @__PURE__ */ new Map();
	#history = /* @__PURE__ */ new Map();
	#burst = null;
	#running = Promise.resolve();
	#next = null;
	#quota = null;
	#rebuildWanted = true;
	#rebuiltAt = 0;
	#closed = false;
	#sampleExpiry;
	constructor(options) {
		this.#options = options;
		this.sync = new T3Sync({
			home: options.home,
			now: options.now,
			cli: options.cli,
			changed: (id, samples) => {
				if (!samples.length && this.#history.has(id) && !this.sync.status().enabled) this.#history.delete(id);
				const held = this.#projects.get(id);
				if (!held || this.#closed) return;
				held.samples = samples;
				held.accepted = held.accepted.filter((old) => samples.some((sample) => sameRun(old, sample)));
				for (const sample of held.proofs.keys()) if (!samples.includes(sample)) held.proofs.delete(sample);
				held.fingerprint = "";
				if (held.stored) {
					this.#publishProject(id, held);
					if (this.#scan) this.#publishOverview(this.#scan);
				}
				this.#scheduleSampleExpiry();
				this.#look();
			}
		});
		this.#client = new SnapshotClient(options.workerFile, options.home);
		this.#watcher = (options.watchFolders ?? watchFolders)(() => {
			this.#burst ??= setTimeout(() => {
				this.#burst = null;
				this.#look();
			}, BURST_MS).unref();
		});
		this.#check = setInterval(() => {
			this.#publishActivity();
			this.#look();
		}, CHECK_MS).unref();
	}
	followMachines(machines) {
		this.#machines = machines;
		this.#publishActivity();
	}
	localActivity(projectId, grantId, correlationKey) {
		const held = this.#projects.get(projectId);
		const now = this.#options.now();
		const activity = this.#sampledActivity(projectId, held, now);
		const project = held?.live && this.#currentProject(held.live, held, activity.samples);
		const nativeTurns = new Map(project?.tasks?.flatMap((task) => task.source?.endsWith("-hook") && isRunning(task) && task.reportedAt !== null ? [[task.id, Date.parse(task.reportedAt)]] : []) ?? []);
		return readLocalActivity({
			projectId,
			grantId,
			correlationKey,
			now,
			store: storeFolder(this.#options.home),
			checkouts: activity.samples.map((sample) => sample.checkout),
			discoveryComplete: held?.discoveryComplete === true && !activity.uncovered,
			samples: activity.samples,
			sampleHealth: activity.sampleHealth,
			nativeTurns
		});
	}
	sampleHistory(targets) {
		const eligible = new Map(targets.map((target) => [target.project, target.scope]));
		for (const [project, memory] of this.#history) if (eligible.get(project) !== memory.scope) this.#history.delete(project);
		const now = this.#options.now();
		for (const { project, scope, ready } of targets) {
			const held = this.#projects.get(project);
			if (!held?.target) {
				this.#history.delete(project);
				continue;
			}
			const activity = this.#sampledActivity(project, held, now);
			if (activity.sampleHealth === "disabled") {
				this.#history.delete(project);
				continue;
			}
			const current = this.#history.get(project);
			if (!current && !ready) continue;
			const memory = current ?? {
				scope,
				samples: new HistorySamples()
			};
			this.#history.set(project, memory);
			memory.samples.observe(activity.samples, now, activity.uncovered || activity.sampleHealth !== "ok");
		}
	}
	localHistory(project, scope, key, signal) {
		const now = this.#options.now();
		const held = this.#projects.get(project)?.stored;
		const memory = this.#history.get(project);
		const enabled = this.sync.status().enabled;
		return readLocalHistory({
			store: storeFolder(this.#options.home),
			project,
			key,
			now,
			signal,
			...held?.state === "available" && { titles: held },
			...enabled && { samples: memory?.scope === scope ? memory.samples.read(now) : {
				samples: [],
				missing: 1,
				omittedGroups: 0,
				omittedEvents: 0
			} }
		});
	}
	#sampledActivity(id, held, now) {
		const raw = this.sync.activity(id, now);
		const samples = (held?.accepted ?? []).filter((old) => old.observedAt <= now && now - old.observedAt < 6e4 && raw.samples.some((sample) => sameRun(old, sample)));
		return {
			samples,
			uncovered: raw.deferred || raw.samples.some((sample) => !samples.some((old) => sameRun(old, sample))),
			sampleHealth: raw.sampleHealth
		};
	}
	#scheduleSampleExpiry() {
		clearTimeout(this.#sampleExpiry);
		if (this.#closed) return;
		const next = Math.min(...[...this.#projects.values()].flatMap((held) => held.accepted.map((sample) => sample.observedAt + SAMPLE_FRESH_MS)));
		if (!Number.isFinite(next)) return;
		this.#sampleExpiry = setTimeout(() => {
			const now = this.#options.now();
			for (const [id, held] of this.#projects) {
				const current = held.accepted.filter((sample) => now - sample.observedAt < SAMPLE_FRESH_MS);
				if (current.length === held.accepted.length) continue;
				held.accepted = current;
				this.#publishProject(id, held);
			}
			if (this.#scan) this.#publishOverview(this.#scan);
			this.#scheduleSampleExpiry();
		}, Math.max(1, next - this.#options.now())).unref();
	}
	#publishActivity() {
		if (!this.#machines || this.#closed) return;
		for (const [id, held] of this.#projects) this.#publishProject(id, held, true);
		if (this.#scan) this.#publishOverview(this.#scan);
	}
	#publishProject(id, held, activityOnly = false) {
		if (!held.live) return;
		const { sections, now } = this.#options;
		const name = `project:${id}`;
		const before = sections.get(name);
		const { uncovered, samples, sampleHealth } = this.#sampledActivity(id, held, now());
		let data = this.#currentProject(held.live, held, samples);
		if (data.state === "available" && (uncovered || sampleHealth === "failed" || sampleHealth === "unread")) data = {
			...data,
			activeCount: {
				...data.activeCount,
				coverage: "incomplete"
			}
		};
		if (this.#machines) try {
			held.combined ??= new CombinedActivity();
			data = sharedProject(data, this.#machines, held.combined, now(), (grant, key) => this.localActivity(id, grant, key));
		} catch {
			held.combined?.collect([], now(), performance.now(), null);
			data = held.stored ?? data;
			const old = before && "sharing" in before.data && before.data.sharing;
			if (old) {
				const sharing = {
					...old,
					receiver: null,
					waits: localWaits(data, now(), "This PC"),
					localWaitsProjected: true,
					sources: old.sources.map((row) => ({
						...row,
						status: "unavailable"
					}))
				};
				data = data.state === "available" ? {
					...data,
					sharing,
					activeCount: {
						...data.activeCount,
						coverage: "incomplete"
					}
				} : {
					...data,
					sharing
				};
			}
		}
		if (activityOnly && !data.sharing && (before === void 0 || !("sharing" in before.data))) return;
		if (activityOnly && before?.stale) sections.updateStale({
			name,
			data
		});
		else sections.set({
			name,
			data
		});
	}
	#currentProject(live, held, samples) {
		const stored = held.stored;
		if (live.state !== "available" || stored?.state !== "available" || live === stored) return live;
		const removed = held.projected?.filter((sample) => !samples.includes(sample)) ?? [];
		if (!removed.length) return live;
		if (!samples.length) return stored;
		const tasks = live.tasks.filter((task) => !removed.some((sample) => task.id === "t3-" + sample.sessionKey.slice(0, 16) && task.reportedAt === new Date(sample.observedAt).toISOString()));
		const represented = new Set(tasks.map((task) => task.id));
		for (const task of stored.tasks) {
			if (represented.has(task.id) || held.suppressions?.get(task.id)?.some((sample) => samples.includes(sample))) continue;
			tasks.push(task);
		}
		return {
			...live,
			tasks,
			activeCount: {
				coverage: "incomplete",
				verified: tasks.filter((task) => task.active && task.evidence === "current").length
			}
		};
	}
	refresh() {
		this.#rebuildWanted = true;
		this.#publishActivity();
		return this.#look();
	}
	plan(projectId, plan, source) {
		const section = this.#section(projectId);
		if (section?.state !== "available") return null;
		const version = section.planVersions.find((one) => one.plan === plan && isSameSource(one.source, source));
		const content = version === void 0 ? void 0 : this.#projects.get(projectId)?.contents.get(versionKey(version));
		return version === void 0 || content === void 0 ? null : {
			...content,
			projectId,
			source: version.source
		};
	}
	publishQuota() {
		const { sections, addReadings } = this.#options;
		if (this.#quota === null || this.#isClosed()) return;
		const { coverage, pools } = this.#quota;
		const all = new Map([...this.#projects.values()].flatMap((held) => held.pools).map((pool) => [pool.id, pool]));
		for (const pool of pools) all.set(pool.id, pool);
		const stored = {
			coverage,
			pools: [...all.values()].sort((a, b) => a.id < b.id ? -1 : 1)
		};
		attempt(() => {
			sections.set({
				name: "quota",
				data: addReadings(stored)
			});
		});
	}
	async close() {
		this.#closed = true;
		clearTimeout(this.#sampleExpiry);
		this.sync.close();
		clearInterval(this.#check);
		if (this.#burst !== null) clearTimeout(this.#burst);
		this.#watcher.close();
		await this.#client.close();
		await this.#running;
	}
	#look() {
		this.#next ??= this.#running.then(() => {
			this.#next = null;
			this.#running = this.#run();
			return this.#running;
		});
		return this.#next;
	}
	async #run() {
		if (this.#isClosed()) return;
		const { sections, activity, now } = this.#options;
		const at = now();
		const rebuild = this.#rebuildWanted || Math.abs(at - this.#rebuiltAt) >= REBUILD_MS;
		let scan;
		try {
			scan = await this.#client.scan(at);
		} catch (error) {
			if (!this.#isClosed()) for (const name of this.#names()) sections.markStale(name, reasonOf$1(error));
			return;
		}
		if (rebuild) {
			this.#rebuildWanted = false;
			this.#rebuiltAt = at;
		}
		this.#watcher.follow(scan.watch);
		this.#scan = scan;
		this.#forgetOthers(scan);
		attempt(() => {
			activity.keepOnly(scan.projects.map(({ id }) => id));
		});
		this.#publishOverview(scan);
		this.#quota = scan.quota;
		this.publishQuota();
		for (const { id, name, fingerprint } of scan.projects) {
			const held = this.#projects.get(id) ?? {
				fingerprint: "",
				samples: [],
				accepted: [],
				proofs: /* @__PURE__ */ new Map(),
				contents: /* @__PURE__ */ new Map(),
				pools: []
			};
			if (!rebuild && held.fingerprint === fingerprint) continue;
			this.#projects.set(id, held);
			held.fingerprint = fingerprint;
			await this.#build({
				id,
				name,
				held,
				at: held.samples.length ? now() : at,
				fresh: rebuild
			});
			if (this.#isClosed()) return;
			this.#publishOverview(scan);
			this.publishQuota();
		}
		this.sync.follow(new Map(scan.projects.flatMap(({ id, root }) => {
			const target = this.#projects.get(id)?.target;
			return root && target ? [[id, {
				...target,
				root
			}]] : [];
		})));
	}
	async #build({ id, name, held, at, fresh }) {
		const { sections } = this.#options;
		const { samples } = held;
		try {
			const sampleProofs = samples.flatMap((sample, index) => {
				const proof = held.proofs.get(sample);
				return proof === void 0 ? [] : [{
					index,
					proof
				}];
			});
			const built = await this.#client.project({
				now: at,
				id,
				fresh,
				known: [...held.contents.keys()],
				samples,
				sampleProofs
			});
			if (this.#isClosed() || held.samples !== samples) return;
			held.target = built.target;
			held.discoveryComplete = built.discoveryComplete === true;
			held.accepted = (built.sampleIndexes ?? []).flatMap((index) => {
				const sample = samples[index];
				return sample ? [sample] : [];
			});
			held.projected = held.accepted;
			held.suppressions = new Map((built.liveSuppressions ?? []).map(({ taskId, sampleIndexes }) => [taskId, sampleIndexes.flatMap((index) => {
				const sample = samples[index];
				return sample ? [sample] : [];
			})]));
			for (const { index, proof } of built.sampleProofs ?? []) {
				const sample = samples[index];
				if (sample) held.proofs.set(sample, proof);
			}
			const section = built.section.state === "available" ? this.#withQuietTasks(built.section, built.reports, at) : built.section;
			for (const content of built.contents) held.contents.set(versionKey(content), content);
			const versions = new Set(section.state === "available" ? section.planVersions.map(versionKey) : []);
			for (const key of held.contents.keys()) if (!versions.has(key)) held.contents.delete(key);
			held.pools = built.pools;
			held.stored = section;
			const tasks = built.liveTasks;
			const storedById = new Map(section.state === "available" ? section.tasks.map((task) => [task.id, task]) : []);
			held.live = section.state === "available" && tasks ? {
				...section,
				tasks: tasks.map((task) => {
					const stored = storedById.get(task.id);
					return stored?.state === task.state && stored.reportedAt === task.reportedAt ? stored : task;
				}),
				activeCount: {
					coverage: "incomplete",
					verified: tasks.filter((task) => task.active && task.evidence === "current").length
				}
			} : section;
			this.#scheduleSampleExpiry();
			this.#publishProject(id, held);
		} catch (error) {
			if (this.#isClosed() || held.samples !== samples) return;
			held.discoveryComplete = false;
			if (samples.length) held.fingerprint = "";
			if (this.#section(id)?.state === "available") sections.markStale(`project:${id}`, reasonOf$1(error));
			else {
				held.live = {
					id,
					name,
					state: "unavailable",
					reason: "no-answer"
				};
				this.#publishProject(id, held);
			}
		}
	}
	#withQuietTasks(section, reports, at) {
		const { activity } = this.#options;
		let quiet = /* @__PURE__ */ new Map();
		attempt(() => {
			activity.record(section.id, reports);
			quiet = activity.quietTasks(section.id, at);
		});
		return {
			...section,
			tasks: section.tasks.map((task) => {
				const since = task.active && task.evidence === "current" ? quiet.get(task.id) : void 0;
				return since === void 0 ? task : {
					...task,
					quietSince: new Date(since).toISOString()
				};
			})
		};
	}
	#forgetOthers(scan) {
		const registered = new Set(scan.projects.map(({ id }) => id));
		for (const id of this.#projects.keys()) {
			if (registered.has(id)) continue;
			this.#projects.delete(id);
			this.#options.sections.remove(`project:${id}`);
		}
	}
	#publishOverview(scan) {
		const projects = scan.projects.flatMap(({ id }) => this.#section(id) ?? []);
		if (projects.length === scan.projects.length) this.#options.sections.set({
			name: "overview",
			data: overviewOf(projects)
		});
	}
	#section(id) {
		const section = this.#options.sections.get(`project:${id}`);
		return section !== void 0 && "state" in section.data ? section.data : void 0;
	}
	#isClosed() {
		return this.#closed;
	}
	#names() {
		return [
			...[...this.#projects.keys()].map((id) => `project:${id}`),
			"overview",
			"quota"
		];
	}
};
function reasonOf$1(error) {
	return error instanceof NoAnswer ? error.reason : "error";
}
function attempt(work) {
	try {
		work();
	} catch {}
}

// server/data/demo.ts
function openDemoCore({ home, build, version, runId = randomUUID(), scenario = "combined", receiverDemo }) {
	const reader = {
		content: readPlan,
		set: readPlanSet
	};
	const demo = receiverDemo === void 0 ? buildDemo(scenario, reader) : buildReceiverDemo(receiverDemo, reader);
	let now = demo.now - STALE_FOR;
	const sections = new SectionStore(() => now);
	for (const content of demo.sections) sections.set(content);
	now = demo.now;
	for (const content of demo.sections) if (!demo.stale.includes(content.name)) sections.set(content);
	for (const name of demo.stale) sections.markStale(name, "timeout");
	sections.set({
		name: "server",
		data: {
			runId,
			version,
			build,
			ready: true,
			startedAt: new Date(now).toISOString()
		}
	});
	const database = openDatabase(openPrivateFolder(home, { create: true }).path);
	for (const { name, data } of demo.sections) if (name === "inbox") seedInbox(database, data);
	return {
		home,
		isDemo: true,
		...receiverDemo === void 0 ? {} : { receiverDemo },
		sections,
		database,
		plan: (projectId, plan, source) => demo.documents.find((one) => one.projectId === projectId && one.plan === plan && isSameSource(one.source, source)) ?? null,
		isRegistered: (projectId) => demo.sections.some(({ name }) => name === `project:${projectId}`),
		now: () => demo.now,
		refresh: () => Promise.resolve(),
		close: () => {
			database.close();
			return Promise.resolve();
		}
	};
}
const STALE_FOR = 72e4;

// server/data/index.ts
function openDataCore({ home, build, version, runId = randomUUID(), workerFile = WORKER$1, now = () => Date.now(), cli, watchFolders }) {
	const database = openDatabase(openPrivateFolder(home, { create: true }).path);
	const sections = new SectionStore(now);
	const server = {
		runId,
		version,
		build,
		startedAt: new Date(now()).toISOString()
	};
	sections.set({
		name: "server",
		data: {
			...server,
			ready: false
		}
	});
	const readers = new ReaderStore(database);
	const snapshots = new Snapshots({
		home,
		workerFile,
		cli,
		sections,
		activity: new ActivityLog(database),
		now,
		watchFolders,
		addReadings: (quota) => addReadings(quota, readers.list(), now())
	});
	database.watch("quota", () => {
		snapshots.publishQuota();
	});
	let closing = null;
	snapshots.refresh().then(() => {
		if (closing !== null) return;
		const held = sections.get("server");
		sections.set({
			name: "server",
			data: {
				...held?.name === "server" ? held.data : server,
				ready: true
			}
		});
	});
	return {
		home,
		isDemo: false,
		sync: snapshots.sync,
		activityReport: (project, grant, key) => snapshots.localActivity(project, grant, key).report,
		history: {
			sampleHistory: (targets) => {
				snapshots.sampleHistory(targets);
			},
			localHistory: (project, scope, key, signal) => snapshots.localHistory(project, scope, key, signal)
		},
		followMachines: (machines) => {
			snapshots.followMachines(machines);
		},
		sections,
		database,
		plan: (projectId, plan, source) => snapshots.plan(projectId, plan, source),
		now,
		isRegistered: (projectId) => isRegistered(home, projectId),
		refresh: () => snapshots.refresh(),
		close: () => {
			if (closing === null) {
				closing = snapshots.close();
				database.close();
			}
			return closing;
		}
	};
}
const WORKER$1 = join(import.meta.dirname, "worker.mjs");

// server/pages/index.ts
const CONTENT_TYPES = /* @__PURE__ */ new Map([
	[".css", "text/css; charset=utf-8"],
	[".html", "text/html; charset=utf-8"],
	[".js", "text/javascript; charset=utf-8"],
	[".png", "image/png"],
	[".webmanifest", "application/manifest+json"]
]);
const CLIENT = "client/";
const INDEX = `${CLIENT}index.html`;
const WORKER = `${CLIENT}sw.js`;
function addPages(server, folder, info, listener) {
	const worker = listener === "phone" || listener === "receiver";
	const names = Object.keys(info.files).filter((name) => name.startsWith(CLIENT) && (name !== WORKER || worker));
	const facts = {
		build: info.build,
		listener,
		files: names.filter((name) => name !== WORKER).map(addressOf).join(" ")
	};
	const senders = new Map(names.map((name) => {
		const content = readChecked(join(folder, name), info.files[name]);
		return [name, sender(name, name === INDEX || name === WORKER ? fillIn(content, facts) : content)];
	}));
	for (const [name, send] of senders) server.get(addressOf(name), { config: { access: "page" } }, async (request, reply) => send(request, reply));
	const index = senders.get(INDEX);
	if (index === void 0) throw new Error("The build has no page.");
	return index;
}
function addressOf(name) {
	return name === INDEX ? "/" : `/${name.slice(7)}`;
}
function readChecked(file, hash) {
	const content = fs.readFileSync(file);
	if (hashOf(content) !== hash) throw new Error("A built file does not match its hash.");
	return content;
}
function hashOf(content) {
	return createHash("sha256").update(content).digest("hex");
}
function fillIn(content, facts) {
	return Buffer.from(Object.entries(facts).reduce((text, [name, fact]) => text.replaceAll(`{{${name}}}`, fact), content.toString("utf8")));
}
function sender(file, content) {
	const hash = hashOf(content);
	const compressed = gzipSync(content);
	const type = CONTENT_TYPES.get(extname(file)) ?? "application/octet-stream";
	return (request, reply) => {
		reply.headers({
			"cache-control": "no-cache",
			etag: `"${hash}"`,
			vary: "accept-encoding"
		}).type(type);
		if (request.headers["if-none-match"] === `"${hash}"`) return reply.code(304).send();
		return /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/.test(String(request.headers["accept-encoding"])) ? reply.header("content-encoding", "gzip").send(compressed) : reply.send(content);
	};
}

// server/plan-text/index.ts
const openPlanText = ({ data }) => ({ routes: [route({
	method: "GET",
	path: "/api/plan-text",
	audience: "pc-and-phone",
	body: noBody,
	handle: ({ request }) => {
		const query = planTextQuerySchema.safeParse(request.query);
		if (!query.success) throw new Problem(400, "invalid-request", "The request is not in the form this server accepts.");
		const { project, plan, worktree } = query.data;
		const document = data.isRegistered(project) ? data.plan(project, plan, worktree === void 0 ? { kind: "default" } : {
			kind: "worktree",
			id: worktree,
			branch: null
		}) : null;
		if (document === null) throw new Problem(404, "plan-gone", "This version of the plan is gone. Its branch may have merged, or its folder was removed.");
		return planDocumentSchema.parse(document);
	}
})] });

// server/sessions/index.ts
const TICKET_LIFE = 3e4;
const SESSION_LIFE = 2592e6;
const MOST_SESSIONS = 100;
const MINUTE = 6e4;
const WRITES_A_MINUTE = 120;
var PcSessions = class {
	#now;
	#tickets = /* @__PURE__ */ new Map();
	#sessions = /* @__PURE__ */ new Map();
	constructor(now = Date.now) {
		this.#now = now;
	}
	createTicket() {
		for (const [ticket, endsAt] of this.#tickets) if (endsAt <= this.#now()) this.#tickets.delete(ticket);
		const ticket = randomText();
		this.#tickets.set(hash(ticket), this.#now() + TICKET_LIFE);
		return ticket;
	}
	trade(ticket) {
		const key = hash(ticket);
		const endsAt = this.#tickets.get(key);
		this.#tickets.delete(key);
		if (endsAt === void 0 || endsAt <= this.#now()) return null;
		const token = randomText();
		this.#sessions.set(hash(token), {
			endsAt: this.#now() + SESSION_LIFE,
			signedOut: false,
			minute: 0,
			writes: 0,
			listeners: /* @__PURE__ */ new Set()
		});
		for (const [oldest, entry] of this.#sessions) {
			if (this.#sessions.size <= MOST_SESSIONS) break;
			this.#sessions.delete(oldest);
			tellEnded(entry);
		}
		return token;
	}
	find(token) {
		const key = hash(token);
		const entry = this.#sessions.get(key);
		if (entry === void 0) return SESSION_ENDED;
		if (entry.endsAt <= this.#now()) {
			this.#sessions.delete(key);
			return SESSION_ENDED;
		}
		if (entry.signedOut) return SIGNED_OUT$1;
		return {
			audience: "pc",
			device: null,
			mayWrite: () => {
				const minute = Math.floor(this.#now() / MINUTE);
				if (entry.minute !== minute) Object.assign(entry, {
					minute,
					writes: 0
				});
				entry.writes += 1;
				return entry.writes <= WRITES_A_MINUTE;
			},
			signOut: () => {
				signOut(entry);
			},
			isOpen: () => this.#sessions.get(key) === entry && !entry.signedOut && entry.endsAt > this.#now(),
			onEnd: (ended) => {
				entry.listeners.add(ended);
				return () => {
					entry.listeners.delete(ended);
				};
			}
		};
	}
	endAll() {
		this.#tickets.clear();
		const open = [...this.#sessions.values()].filter((entry) => !entry.signedOut && entry.endsAt > this.#now());
		for (const entry of open) signOut(entry);
		return open.length;
	}
};
function signOut(entry) {
	entry.signedOut = true;
	tellEnded(entry);
}
function tellEnded({ listeners }) {
	const ended = [...listeners];
	listeners.clear();
	for (const tell of ended) tell();
}
function hash(secret) {
	return createHash("sha256").update(secret).digest("base64url");
}

// server/settings/changes.ts
const LOOK = 2e3;
var FileChanges = class {
	#files;
	#changed;
	#timer;
	#before;
	constructor({ files, isNeeded, changed }) {
		this.#files = files;
		this.#changed = changed;
		this.#before = this.#fingerprint();
		this.#timer = setInterval(() => {
			if (isNeeded()) this.look();
		}, LOOK).unref();
	}
	look() {
		const now = this.#fingerprint();
		if (now === this.#before) return;
		this.#before = now;
		this.#changed();
	}
	close() {
		clearInterval(this.#timer);
	}
	#fingerprint() {
		return this.#files().map((file) => {
			try {
				const { mtimeMs, size, ino } = lstatSync(file);
				return [
					file,
					mtimeMs,
					size,
					ino
				].join(" ");
			} catch {
				return file;
			}
		}).join("\n");
	}
};
function watchedFiles(home, store, projects) {
	return [
		join(store, "ui-prefs.json"),
		join(store, "capacity"),
		join(home, ".upshot-routing", "preferences.json"),
		join(home, ".upshot-learning", "outcomes.sqlite"),
		...projects.map((path) => join(path, ".upshot-routing.json"))
	];
}

// server/settings/learning.ts
const countSchema = number$1();
var LearningSettings = class {
	#home;
	constructor(home) {
		this.#home = home;
	}
	setEnabled(enabled) {
		openLearningStore(this.#home).setEnabled(enabled);
	}
	forget(project) {
		return countSchema.parse(openLearningStore(this.#home).forgetProject(project));
	}
	reset() {
		return countSchema.parse(openLearningStore(this.#home).reset());
	}
	fill(outcomes) {
		const store = openLearningStore(this.#home);
		store.setEnabled(true);
		for (const outcome of outcomes) store.record(outcome);
	}
};

// server/settings/refusals.ts
var ChangedElsewhere = class extends Error {};
var SettingRefused = class extends Error {};
var UnsafePath = class extends Error {};
const READ_ONLY = /* @__PURE__ */ new Set([
	"EACCES",
	"EPERM",
	"EROFS"
]);
const INTERNAL = /[A-Za-z]:[\\/]|\\\\[^\\]+\\|(?:^|[\s'"`(])\/[^\s'"`)]+\/|\bE[A-Z]{3,}\b/;
const LONGEST = 240;
function refusalOf(error) {
	if (!(error instanceof Error)) return error;
	const code = "code" in error && typeof error.code === "string" ? error.code : "";
	if (error instanceof ChangedElsewhere || code === "REVISION_CONFLICT") return new Problem(409, "changed-elsewhere", "This was changed somewhere else since you opened it. Nothing was saved.");
	if (isUnsafe(error)) return new Problem(403, "unsafe-path", UNSAFE);
	if (READ_ONLY.has(code) || /readonly database/i.test(error.message)) return new Problem(409, "read-only", "This PC does not let Upshot write to that file. Nothing was saved.");
	if (code !== "" || "syscall" in error || error instanceof Problem || error instanceof ZodError) return error;
	return new Problem(400, "not-accepted", plain(error.message) ?? "The server did not accept this. Nothing was saved.");
}
function reasonOf(error) {
	if (!(error instanceof Error)) return UNREADABLE;
	if (isUnsafe(error)) return UNSAFE;
	if (error instanceof ZodError) return UNREADABLE;
	return plain(error.message) ?? UNREADABLE;
}
const UNSAFE = "A link, or a file that others can change, stands where this setting belongs. Upshot leaves it alone.";
const UNREADABLE = "The file could not be read.";
function isUnsafe(error) {
	return error instanceof UnsafePath || error instanceof Error && /unsafe|symlink|hardlink|private learning directory|regular private local/i.test(error.message);
}
function plain(message) {
	const [line = ""] = message.trim().split(/\r?\n/, 1);
	return line === "" || INTERNAL.test(line) ? null : line.slice(0, LONGEST);
}

// server/settings/readings.ts
const recordsSchema = array$1(object({
	provider: string(),
	scope: string(),
	observedAt: number$1(),
	stale: boolean$1(),
	pools: array$1(object({
		id: string(),
		name: string().optional()
	})),
	observations: array$1(object({
		poolId: string(),
		window: string(),
		remaining: number$1(),
		resetAt: number$1().nullish()
	}))
}));
const identitySchema = object({ provider: providerSchema });
const clearedSchema = object({ cleared: number$1() });
const timeOf = (time) => new Date(time).toISOString();
var ReadingSettings = class {
	#store;
	constructor(store) {
		this.#store = store;
	}
	read(now) {
		try {
			return readingsSchema.parse({
				problem: null,
				readings: recordsSchema.parse(listCapacity(this.#store, now)).map(({ provider: source, scope, observedAt, stale, pools, observations }) => ({
					source,
					scope,
					observedAt: timeOf(observedAt),
					isStale: stale,
					pools: pools.map(({ id, name }) => ({
						id,
						name: name ?? null,
						provider: identitySchema.parse(describePoolIdentity(id)).provider,
						windows: observations.filter(({ poolId }) => poolId === id).map(({ window, remaining, resetAt }) => ({
							window,
							remaining,
							resetAt: resetAt === void 0 || resetAt === null ? null : timeOf(resetAt)
						}))
					}))
				}))
			});
		} catch (error) {
			return {
				readings: [],
				problem: reasonOf(error)
			};
		}
	}
	save({ allowance, windows }, now) {
		const poolId = poolOf(allowance);
		saveCapacity(this.#store, "manual", {
			version: 1,
			observedAt: now,
			source: "user",
			scope: fileScope(poolId),
			pools: [{
				poolId,
				windows: windows.map(({ window, remaining, resetAt }) => ({
					window,
					remaining,
					...resetAt === null ? {} : { resetsAt: Date.parse(resetAt) }
				}))
			}]
		}, now);
	}
	remove(removal, now) {
		const which = "all" in removal ? { all: true } : {
			provider: removal.source,
			scope: removal.scope
		};
		return clearedSchema.parse(clearCapacity(this.#store, which, now)).cleared;
	}
};
function poolOf(allowance) {
	switch (allowance.provider) {
		case "codex": return `codex-chatgpt:${allowance.scope}:${allowance.limit}`;
		case "claude": return `claude-subscription:${allowance.scope}`;
		case "antigravity": return `antigravity:${allowance.scope}:${allowance.group}`;
	}
}
function fileScope(poolId) {
	let hash = 14695981039346656037n;
	for (const character of string().parse(normalizePoolId(poolId))) hash = (hash ^ BigInt(character.charCodeAt(0))) * 1099511628211n & 18446744073709551615n;
	return `p-${hash.toString(16).padStart(16, "0")}`;
}

// server/settings/demo.ts
const HOUR = 36e5;
function demoPlaces(home, sections) {
	const overview = sections.get("overview");
	if (overview?.name !== "overview") return [];
	const folder = join(realpathSync.native(home), "projects");
	return overview.data.projects.map(({ id, name }, number) => ({
		id,
		name,
		path: join(folder, String(number + 1))
	}));
}
function seedDemo(home, store, places, now) {
	const own = join(home, ".upshot-routing", "preferences.json");
	if (existsSync(own)) return;
	write(own, {
		version: 1,
		strategy: "balanced",
		prefer: [{ modelProvider: "openai" }, { modelProvider: "google" }],
		limits: { allowMetered: false },
		override: {
			strategy: "conserve",
			expiresAt: new Date(now + 5 * HOUR).toISOString()
		}
	});
	const [first] = places;
	if (first !== void 0) write(join(first.path, ".upshot-routing.json"), {
		version: 1,
		strategy: "quality",
		allow: [{ host: "claude-code" }, { host: "codex" }]
	});
	new LearningSettings(home).fill(OUTCOMES.flatMap(outcomesOf));
	new ReadingSettings(store).save({
		allowance: {
			provider: "antigravity",
			scope: "default",
			group: "claude_gpt"
		},
		windows: [{
			window: "weekly",
			remaining: 64,
			resetAt: new Date(now + 60 * HOUR).toISOString()
		}]
	}, now);
}
function write(file, value) {
	mkdirSync(dirname(file), {
		recursive: true,
		mode: 448
	});
	writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, {
		mode: 384,
		flag: "wx"
	});
}
const worker = {
	projectId: "atlas",
	role: "worker",
	taskClass: "implementation",
	difficulty: "routine"
};
const hard = {
	projectId: "lantern",
	role: "worker",
	taskClass: "implementation",
	difficulty: "difficult"
};
const planner = {
	projectId: "lantern",
	role: "planner",
	taskClass: "planning",
	difficulty: "difficult"
};
const OUTCOMES = [
	{
		...worker,
		modelRevision: "openai:gpt-6-sol",
		accepted: 19,
		others: 1
	},
	{
		...worker,
		modelRevision: "google:gemini-4-flash",
		accepted: 7,
		others: 9,
		broken: 2
	},
	{
		...hard,
		modelRevision: "anthropic:claude-opus-5-5",
		accepted: 11,
		others: 3
	},
	{
		...hard,
		modelRevision: "openai:gpt-6-sol",
		accepted: 8,
		others: 4
	},
	{
		...planner,
		modelRevision: "anthropic:claude-opus-5-5",
		accepted: 4,
		others: 0
	}
];
function outcomesOf({ accepted, others, broken = 0, ...work }) {
	return Array.from({ length: accepted + others + broken }, (_, number) => ({
		...work,
		taskId: `${work.taskClass}-${work.difficulty}-${work.modelRevision.replace(/[^a-z0-9]/g, "-")}-${String(number)}`,
		result: number < accepted ? "accepted" : number < accepted + others ? "rejected" : "infrastructure-failure",
		attempts: 1,
		rework: 0
	}));
}

// server/settings/general.ts
const VIEW = "view";
const OLD_VIEWS = [
	"list",
	"board",
	"graph",
	"timeline"
];
const storedSchema = object({
	prefs: object({
		refreshIntervalSec: number$1(),
		timeZoneMode: generalSchema.shape.timeZone,
		defaultOpenOnly: boolean$1(),
		defaultView: _enum(OLD_VIEWS)
	}),
	revision: string().nullable()
});
var GeneralSettings = class {
	#database;
	#store;
	constructor(database, store) {
		this.#database = database;
		this.#store = store;
	}
	read() {
		const view = this.#database.read(readView);
		try {
			const stored = this.#readFile();
			return {
				general: generalOf(stored, view),
				revision: revisionOf$1(stored.revision, view),
				problem: null
			};
		} catch (error) {
			return {
				general: {
					...DEFAULT_GENERAL,
					...view === null ? {} : { view }
				},
				revision: null,
				problem: reasonOf(error)
			};
		}
	}
	save(general, revision) {
		this.#database.write("settings", (sql) => {
			const view = readView(sql);
			const stored = this.#readForChange();
			if (revisionOf$1(stored.revision, view) !== revision) throw new ChangedElsewhere();
			const defaultView = (general.view !== generalOf(stored, view).view ? OLD_VIEWS.find((one) => one === general.view) : void 0) ?? stored.prefs.defaultView;
			writeUiPrefs(this.#store, {
				...stored.prefs,
				timeZoneMode: general.timeZone,
				defaultOpenOnly: general.openOnly,
				defaultView
			}, stored.revision);
			if (defaultView === general.view) sql.prepare("DELETE FROM preferences WHERE name = ?").run(VIEW);
			else sql.prepare("INSERT INTO preferences (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2").run(VIEW, general.view);
		});
		return this.read();
	}
	#readFile() {
		return storedSchema.parse(readUiPrefs(this.#store));
	}
	#readForChange() {
		try {
			return this.#readFile();
		} catch (error) {
			if (isUnsafe(error)) throw error;
			throw new SettingRefused(`The file ui-prefs.json holds something that this version does not know, so nothing was saved. ${reasonOf(error)}`);
		}
	}
};
function readView(sql) {
	const row = sql.prepare("SELECT value FROM preferences WHERE name = ?").get(VIEW);
	return object({ value: generalSchema.shape.view }).safeParse(row).data?.value ?? null;
}
function generalOf({ prefs, revision }, view) {
	const own = revision === null ? DEFAULT_GENERAL.view : prefs.defaultView;
	return {
		timeZone: prefs.timeZoneMode,
		openOnly: prefs.defaultOpenOnly,
		view: view ?? own
	};
}
function revisionOf$1(file, view) {
	return file === null && view === null ? null : createHash("sha256").update(JSON.stringify([file, view])).digest("hex");
}

// server/settings/insights.ts
const list = (item) => array$1(item).optional().transform((items) => items ?? []);
const rules = {
	strategy: string().nullable().default(null),
	pin: filterSchema.nullable().default(null),
	allow: list(filterSchema),
	prefer: list(filterSchema)
};
const limitsSchema = object({
	allowMetered: boolean$1().nullable().default(null),
	maxCost: costSchema$1.nullable().default(null)
});
const NO_LIMITS = {
	allowMetered: null,
	maxCost: null
};
const layerSchema = object({
	...rules,
	limits: limitsSchema.default(NO_LIMITS),
	override: object({
		...rules,
		expiresAt: number$1().transform((time) => new Date(time).toISOString())
	}).nullable().default(null)
}).nullable();
const problemSchema = string().nullable().transform((text) => text === null ? null : plain(text) ?? "The file could not be read.");
const groupSchema = object({
	role: string(),
	taskClass: string(),
	difficulty: string(),
	host: string().nullish(),
	reason: learningGroupSchema.shape.reason,
	preferredModelRevision: string().nullable(),
	candidates: array$1(object({
		modelRevision: string(),
		samples: number$1(),
		firstPassAccepted: number$1(),
		cancellations: number$1(),
		infrastructureFailures: number$1(),
		interval: object({
			lower: number$1(),
			upper: number$1()
		}).nullable()
	}))
});
const answerSchema = object({
	learning: object({
		enabled: boolean$1(),
		chosen: boolean$1(),
		totalOutcomes: number$1(),
		minSamples: number$1(),
		projectIds: array$1(object({
			projectId: string(),
			count: number$1()
		})),
		groups: array$1(groupSchema),
		error: problemSchema
	}),
	routing: object({
		personal: layerSchema,
		personalError: problemSchema,
		projects: array$1(object({
			id: string(),
			name: string(),
			project: layerSchema,
			projectError: problemSchema,
			effective: object({
				limits: limitsSchema,
				notes: array$1(looseObject$1({ code: string() }))
			})
		}))
	}),
	profiles: array$1(object({
		host: string(),
		modelProvider: string(),
		family: string(),
		key: string(),
		quality: number$1(),
		default: boolean$1()
	}))
});
const PROVIDERS = /* @__PURE__ */ new Map([
	["anthropic", "claude"],
	["openai", "codex"],
	["google", "antigravity"]
]);
async function readInsights(home, places, now) {
	const { learning, routing, profiles } = answerSchema.parse(await buildDashboardInsights([...places], home, now, { openLearningStore }));
	const { projectIds, groups, totalOutcomes, error, ...state } = learning;
	return insightsSchema.parse({
		learning: {
			...state,
			total: totalOutcomes,
			problem: error,
			projects: projectIds.map(({ projectId, count }) => ({
				id: projectId,
				count
			})),
			groups: groups.map(({ candidates, preferredModelRevision, host, ...group }) => ({
				...group,
				host: host ?? null,
				preferred: preferredModelRevision,
				candidates: candidates.map(({ modelRevision, samples, firstPassAccepted, cancellations, infrastructureFailures, interval }) => ({
					model: modelRevision,
					samples,
					accepted: firstPassAccepted,
					cancelled: cancellations,
					broken: infrastructureFailures,
					interval
				}))
			}))
		},
		policy: {
			personal: {
				layer: routing.personal,
				problem: routing.personalError
			},
			projects: routing.projects.map(({ id, name, project, projectError, effective: { limits, notes } }) => ({
				id,
				name,
				layer: project,
				problem: projectError,
				limits,
				hasTwoCurrencies: notes.some(({ code }) => code === "max-cost-currency-mismatch")
			}))
		},
		profiles: profiles.map(({ modelProvider, key, default: isDefault, host, family, quality }) => ({
			host,
			family,
			quality,
			isDefault,
			role: key,
			provider: PROVIDERS.get(modelProvider) ?? "other"
		}))
	});
}

// server/settings/routing.ts
const ONLY_THE_OWNER = 63;
const isWindows = process.platform === "win32";
const objectSchema = record$1(string(), unknown());
var RoutingSettings = class {
	#folder;
	#file;
	constructor(home) {
		this.#folder = join(canonicalPath(home), ".upshot-routing");
		this.#file = join(this.#folder, "preferences.json");
	}
	read() {
		let text;
		try {
			text = this.#readText();
		} catch (error) {
			return {
				values: valuesOf({}),
				exists: true,
				revision: null,
				problem: reasonOf(error)
			};
		}
		const revision = revisionOf(text);
		if (text === null) return {
			values: valuesOf({}),
			exists: false,
			revision,
			problem: null
		};
		let raw;
		try {
			raw = parseJson(text);
			parseRoutingPreferences(raw, "personal");
			return {
				values: valuesOf(raw),
				exists: true,
				revision,
				problem: null
			};
		} catch (error) {
			return {
				values: valuesOf(raw),
				exists: true,
				revision,
				problem: raw === void 0 ? "The file is not valid JSON. Saving replaces it." : reasonOf(error)
			};
		}
	}
	check(values) {
		parseRoutingPreferences(merged(this.#readRaw(), values), "personal");
	}
	save(values, revision) {
		this.#checkRevision(revision);
		const preferences = merged(this.#readRaw(), values);
		parseRoutingPreferences(preferences, "personal");
		this.#write(`${JSON.stringify(preferences, null, 2)}\n`);
		return this.read();
	}
	clear(revision) {
		this.#checkRevision(revision);
		removeFile(this.#file);
		return this.read();
	}
	#checkRevision(revision) {
		if (revisionOf(this.#readText()) !== revision) throw new ChangedElsewhere();
	}
	#readText() {
		const folder = fs.lstatSync(this.#folder, { throwIfNoEntry: false });
		if (folder === void 0) return null;
		if (!folder.isDirectory()) throw new UnsafePath();
		const file = fs.lstatSync(this.#file, { throwIfNoEntry: false });
		if (file === void 0) return null;
		if (!file.isFile() || file.nlink !== 1) throw new UnsafePath();
		return fs.readFileSync(this.#file, "utf8");
	}
	#readRaw() {
		try {
			return objectSchema.parse(parseJson(this.#readText() ?? "{}"));
		} catch (error) {
			if (error instanceof SyntaxError || error instanceof ZodError) return {};
			throw error;
		}
	}
	#write(text) {
		fs.mkdirSync(this.#folder, {
			recursive: true,
			mode: 448
		});
		if (!isWindows && (fs.lstatSync(this.#folder).mode & ONLY_THE_OWNER) !== 0) fs.chmodSync(this.#folder, 448);
		const pending = `${this.#file}.${randomUUID()}.tmp`;
		try {
			fs.writeFileSync(pending, text, {
				mode: 384,
				flag: "wx"
			});
			replace(pending, this.#file);
		} finally {
			removeFile(pending);
		}
	}
};
function merged(raw, { strategy, pin, allow, prefer, allowMetered, maxCost, override }) {
	return changed(raw, {
		version: 1,
		strategy,
		pin,
		allow,
		prefer,
		limits: filled(changed(inner(raw["limits"]), {
			allowMetered,
			maxCost
		})),
		override: override === null ? null : changed(inner(raw["override"]), override)
	});
}
function changed(raw, changes) {
	return Object.fromEntries(Object.entries({
		...raw,
		...changes
	}).filter(([name]) => changes[name] !== null));
}
function filled(raw) {
	return Object.keys(raw).length === 0 ? null : raw;
}
function inner(value) {
	return objectSchema.safeParse(value).data ?? {};
}
function valuesOf(value) {
	const raw = inner(value);
	const limits = inner(raw["limits"]);
	const { shape } = routingValuesSchema;
	const rulesOf = (from) => ({
		strategy: shape.strategy.safeParse(from["strategy"]).data ?? null,
		pin: jsonOf(from["pin"]),
		allow: jsonOf(from["allow"]),
		prefer: jsonOf(from["prefer"])
	});
	const override = objectSchema.safeParse(raw["override"]).data;
	return {
		...rulesOf(raw),
		allowMetered: shape.allowMetered.safeParse(limits["allowMetered"]).data ?? null,
		maxCost: shape.maxCost.safeParse(limits["maxCost"]).data ?? null,
		override: override === void 0 ? null : {
			...rulesOf(override),
			expiresAt: string().safeParse(override["expiresAt"]).data ?? null
		}
	};
}
function jsonOf(value) {
	return json().safeParse(value).data ?? null;
}
function parseJson(text) {
	return JSON.parse(text.replace(/^\uFEFF/, ""));
}
function revisionOf(text) {
	return text === null ? null : createHash("sha256").update(text).digest("hex");
}

// server/settings/index.ts
const openSettings = ({ data, now, stop, log }) => {
	const { home, isDemo, sections } = data;
	const store = storeFolder(home);
	const general = new GeneralSettings(data.database, store);
	const routing = new RoutingSettings(home);
	const learning = new LearningSettings(home);
	const readings = new ReadingSettings(store);
	const places = () => isDemo ? demoPlaces(home, sections) : readRegistrations(home).flatMap(({ id, name, path }) => path === null ? [] : [{
		id,
		name,
		path
	}]);
	if (isDemo) seedDemo(home, store, places(), now());
	const insights = async () => {
		const read = places();
		paths = read.map(({ path }) => path);
		return readInsights(home, read, now());
	};
	let changes = 0;
	let paths = [];
	const publish = () => {
		const server = sections.get("server");
		if (server?.name === "server") sections.set({
			name: "server",
			data: {
				...server.data,
				settings: {
					general: general.read().general,
					changes
				}
			}
		});
	};
	publish();
	const files = new FileChanges({
		files: () => watchedFiles(home, store, paths),
		isNeeded: () => sections.isFollowed,
		changed: () => {
			changes += 1;
			publish();
		}
	});
	stop.add("streams", () => {
		files.close();
	});
	const change = (event, run) => {
		try {
			const answer = run();
			log(event);
			return answer;
		} catch (error) {
			throw refusalOf(error);
		} finally {
			files.look();
		}
	};
	const refreshQuota = () => {
		data.refresh();
	};
	return { routes: [
		route({
			method: "GET",
			path: "/api/insights",
			body: noBody,
			handle: insights
		}),
		route({
			method: "GET",
			path: "/api/settings/general",
			body: noBody,
			handle: () => general.read()
		}),
		route({
			method: "PUT",
			path: "/api/settings/general",
			body: generalChangeSchema,
			handle: ({ body }) => {
				const answer = change("general-saved", () => general.save(body.general, body.revision));
				publish();
				return answer;
			}
		}),
		route({
			method: "GET",
			path: "/api/settings/routing",
			body: noBody,
			handle: () => routing.read()
		}),
		route({
			method: "POST",
			path: "/api/settings/routing/check",
			body: routingCheckSchema,
			handle: ({ body }) => change("routing-checked", () => {
				routing.check(body.values);
				return {};
			})
		}),
		route({
			method: "PUT",
			path: "/api/settings/routing",
			body: routingChangeSchema,
			handle: ({ body }) => change("routing-saved", () => routing.save(body.values, body.revision))
		}),
		route({
			method: "POST",
			path: "/api/settings/routing/clear",
			body: routingClearSchema,
			handle: ({ body }) => change("routing-cleared", () => routing.clear(body.revision))
		}),
		route({
			method: "PUT",
			path: "/api/settings/learning",
			body: learningChangeSchema,
			handle: async ({ body }) => {
				change(body.enabled ? "learning-on" : "learning-off", () => {
					learning.setEnabled(body.enabled);
				});
				return (await insights()).learning;
			}
		}),
		route({
			method: "POST",
			path: "/api/settings/learning/forget",
			body: learningForgetSchema,
			handle: ({ body }) => change("learning-forgotten", () => ({ deleted: learning.forget(body.project) }))
		}),
		route({
			method: "POST",
			path: "/api/settings/learning/reset",
			body: learningResetSchema,
			handle: () => change("learning-reset", () => ({ deleted: learning.reset() }))
		}),
		route({
			method: "GET",
			path: "/api/settings/readings",
			body: noBody,
			handle: () => readings.read(now())
		}),
		route({
			method: "POST",
			path: "/api/settings/readings",
			body: readingChangeSchema,
			handle: ({ body }) => change("reading-saved", () => {
				readings.save(body, now());
				refreshQuota();
				return readings.read(now());
			})
		}),
		route({
			method: "POST",
			path: "/api/settings/readings/remove",
			body: readingRemovalSchema,
			handle: ({ body }) => change("reading-removed", () => {
				readings.remove(body, now());
				refreshQuota();
				return readings.read(now());
			})
		})
	] };
};

// server/startup/index.ts
const openStartup = ({ process: { home, built, launched, login, stop: stopServer }, stop, log }) => {
	const open = () => {
		const folder = openPrivateFolder(home, { create: true });
		return {
			folder,
			entry: login ?? loginEntry(folder, home)
		};
	};
	const look = () => {
		const { folder, entry } = open();
		return readStartup(folder, entry, launched);
	};
	stop.add("database", async () => {
		const folder = openPrivateFolder(home, { create: false });
		if (folder === null || readState(folder).current === null) return;
		const entry = login ?? loginEntry(folder, home);
		if (entry.unavailable === null) await removeInstalled(folder, async () => await entry.look() === "off");
	});
	const change = async (login) => {
		const { folder, entry } = open();
		if (entry.unavailable !== null) throw new Problem(409, "startup-unavailable", "Starting at login cannot be turned on here.");
		if (login === "off") {
			await entry.remove();
			log("login-off");
			return;
		}
		if (await turnOn(folder, entry, built, {
			replace: false,
			retry: false
		}) === "failed") throw new Problem(409, "build-failed", "This version kept crashing before, so it does not start at login.");
		log("login-on");
	};
	return { routes: [
		route({
			method: "GET",
			path: "/api/startup",
			body: noBody,
			handle: look
		}),
		route({
			method: "PUT",
			path: "/api/startup",
			body: startupChangeSchema,
			handle: async ({ body }) => {
				try {
					await change(body.login);
				} catch (error) {
					if (error instanceof LoginRefused) throw new Problem(409, "startup-refused", error.message);
					throw error;
				}
				return look();
			}
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/hand-over",
			access: "command",
			body: emptyBody,
			handle: () => {
				stopServer(EXIT_CODES.handedOver);
				return {};
			}
		})
	] };
};

// server/stop/index.ts
const ORDER = [
	"streams",
	"requests",
	"writes",
	"database"
];
const LIMITS = {
	streams: 1e3,
	requests: 2e3,
	writes: 1e3
};
const WHOLE_STOP = 4500;
var CleanStop = class {
	#waiting = /* @__PURE__ */ new Map();
	#closing = /* @__PURE__ */ new Set();
	#step = -1;
	get stopping() {
		return this.#step >= 0;
	}
	add(stage, close) {
		const closer = () => close();
		if (ORDER.indexOf(stage) <= this.#step) this.#close(closer);
		else this.#waiting.set(closer, stage);
		return () => {
			this.#waiting.delete(closer);
		};
	}
	async run(server) {
		const whole = timer(WHOLE_STOP);
		this.#begin("streams");
		await this.#finish(timer(LIMITS.streams));
		this.#begin("requests");
		this.#close(() => server.close());
		await this.#finish(timer(LIMITS.requests));
		server.server.closeAllConnections();
		this.#begin("writes");
		await this.#finish(timer(LIMITS.writes));
		this.#begin("database");
		await this.#finish(whole);
	}
	#begin(step) {
		this.#step = ORDER.indexOf(step);
		for (const [close, stage] of this.#waiting) {
			if (stage !== step) continue;
			this.#waiting.delete(close);
			this.#close(close);
		}
	}
	#close(close) {
		const closing = settled(close).then(() => {
			this.#closing.delete(closing);
		});
		this.#closing.add(closing);
	}
	async #finish({ over, cancel }) {
		while (this.#closing.size > 0) if (await Promise.race([Promise.all(this.#closing).then(() => false), over])) this.#closing.clear();
		cancel();
	}
};
async function settled(close) {
	try {
		await close();
	} catch {}
}
function timer(limit) {
	const { promise, resolve } = Promise.withResolvers();
	const timeout = setTimeout(() => {
		resolve(true);
	}, limit);
	return {
		over: promise,
		cancel: () => {
			clearTimeout(timeout);
		}
	};
}

// server/listener/demo.ts
const LOSS_DELAY = 3e3;
function addReceiverDemo(server, scenario, context) {
	const events = openEvents(context);
	let offline = false;
	let loss;
	context.stop.add("streams", () => {
		clearTimeout(loss);
	});
	server.get("/demo", { config: { access: "page" } }, async (_request, reply) => reply.redirect(`/#${TICKET_NAME}=${context.sessions.createTicket()}`));
	server.addHook("preHandler", (request, _reply, done) => {
		if (offline && (request.routeOptions.url === "/api/receiver/workspace" || request.routeOptions.url === "/api/receiver/history/v1" || request.routeOptions.url === "/api/events")) done(new Problem(503, "receiver-unreachable", "The demo receiver is unreachable."));
		else done();
	});
	function checkedHistory(session) {
		if (session.deviceId === void 0 || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
		return receiverDemoHistory(scenario, context.data.now());
	}
	addRoutes(server, [
		...events.routes,
		route({
			method: "GET",
			path: WORKSPACE_PATH,
			body: noBody,
			handle: ({ session }) => {
				if (session.deviceId === void 0 || !session.isOpen()) throw new Problem(401, "sign-in-needed", "Open the receiver demo again.");
				if (scenario === "lost") loss ??= setTimeout(() => {
					offline = true;
					events.disconnect();
				}, LOSS_DELAY).unref();
				return receiverDemoWorkspace(scenario, context.data.now());
			}
		}),
		route({
			method: "GET",
			path: HISTORY_PATH,
			body: noBody,
			handle: ({ session, request }) => {
				const copy = checkedHistory(session);
				const sources = request.headers.accept === "application/vnd.upshot.timeline-index+json" ? receiverDemoHistorySources(scenario, copy) : void 0;
				return {
					now: context.data.now(),
					scopes: copy ? [copy.scope] : [],
					sources
				};
			}
		}),
		route({
			method: "POST",
			path: HISTORY_PATH,
			body: historySelection,
			handle: ({ session, body }) => {
				const copy = checkedHistory(session);
				return copy?.scope.scope === body.scope && copy.scope.revision === body.revision ? copy : null;
			}
		})
	]);
}

// server/listener/index.ts
const BODY_LIMIT = 65536;
const REQUEST_DEADLINE = 3e4;
const AREAS = [
	openQuota,
	openInbox,
	openPlanText,
	openSettings,
	openStartup
];
function createServer(changes) {
	const parts = {
		folder: import.meta.dirname,
		identity: new Identity(),
		sessions: new PcSessions(),
		run: randomUUID(),
		control: randomText(),
		listener: "pc",
		log: noLog,
		stop: new CleanStop(),
		now: Date.now,
		process: {
			home: changes.data.home,
			built: changes.folder ?? import.meta.dirname,
			launched: false,
			stop: () => void 0
		},
		...changes
	};
	const phone = changes.listener === "phone" ? changes.phone : void 0;
	if (changes.listener === "phone" && (!phone || !phone.owner && !phone.receiver || !phone.origin.startsWith("https://") || !(phone.paired instanceof Pairing))) throw new Error("Incomplete device listener.");
	const info = readBuildInfo(parts.folder);
	let known = null;
	const address = () => {
		if (phone) return phone.origin;
		const [listening] = server.addresses();
		return known ??= typeof listening === "object" ? `http://${HOST}:${String(listening.port)}` : null;
	};
	const server = (0, import_fastify.default)({
		logger: false,
		bodyLimit: BODY_LIMIT,
		requestTimeout: REQUEST_DEADLINE,
		exposeHeadRoutes: false,
		return503OnClosing: false,
		frameworkErrors: (error, request, reply) => {
			refuseUnreadable(error, request, reply, {
				address,
				log: parts.log
			});
		}
	});
	const admin = changes.listener === "receiver-admin";
	const receiverDemo = !phone && !admin && parts.data.isDemo ? parts.data.receiverDemo : void 0;
	const page = addPages(server, parts.folder, info, receiverDemo !== void 0 ? "receiver-demo" : admin ? "receiver-admin" : phone?.receiver ? "receiver" : parts.listener === "phone" ? "phone" : "pc");
	const sendPage = admin ? (_request, reply) => reply.code(404).send() : page;
	const demoSessions = { find: (token) => {
		const session = parts.sessions.find(token);
		return typeof session === "string" ? session : {
			...session,
			audience: "phone",
			device: "Demo viewer",
			deviceId: "demo-viewer"
		};
	} };
	addChecks(server, {
		address,
		...phone ? { phone } : {},
		sessions: receiverDemo !== void 0 ? demoSessions : admin ? changes.adminSessions : phone?.paired ?? parts.sessions,
		control: parts.control,
		stopping: () => parts.stop.stopping,
		sendPage,
		log: parts.log
	});
	if (phone) {
		const shared = phone.routes.filter(({ audience, path, access }) => audience === "pc-and-phone" && path !== "/api/proof" && access === "session");
		const senders = phone.routes.filter(({ audience, access }) => audience === "machine-sender" && access === "machine-proof");
		addRoutes(server, [
			...shared,
			...senders,
			proof(parts, address),
			routeWithoutSession({
				method: "POST",
				path: "/api/pair",
				access: "open",
				audience: "pc-and-phone",
				body: pairRequest,
				handle: ({ body }) => ({
					token: phone.paired.pair(body.code, body.name),
					publicKey: parts.identity.publicKey
				})
			})
		]);
	} else if (changes.listener === "receiver-admin") addRoutes(server, [proof(parts, address), ...changes.routes]);
	else if (receiverDemo !== void 0) {
		addReceiverDemo(server, receiverDemo, {
			...parts,
			build: info.build
		});
		addRoutes(server, signIn(parts, address, info).routes);
	} else addRoutes(server, routesOf(parts, address, info));
	return server;
}
function routesOf(parts, address, info) {
	const areas = AREAS.map((open) => open(parts));
	const routes = [
		signIn(parts, address, info),
		openEvents({
			...parts,
			build: info.build
		}),
		...areas
	].flatMap((area) => area.routes);
	const devices = openDevices({
		...parts,
		listen: (options) => createServer({
			...parts,
			folder: parts.process.built,
			listener: "phone",
			phone: {
				...options,
				routes
			}
		})
	});
	routes.push(...devices.routes);
	const machines = openMachines(parts, devices.address);
	routes.push(...machines.senderRoutes);
	return [...routes.filter((route) => route.audience !== "machine-sender"), ...machines.localRoutes];
}
function proof({ identity, run }, address) {
	return routeWithoutSession({
		method: "POST",
		path: "/api/proof",
		access: "open",
		audience: "pc-and-phone",
		body: proofRequestSchema,
		handle: ({ body }) => ({
			run,
			signature: identity.prove(address() ?? "", run, body.challenge)
		})
	});
}
function signIn(parts, address, { build, version, ready }) {
	const { identity, sessions, log, process: { launched } } = parts;
	return { routes: [
		proof(parts, address),
		routeWithoutSession({
			method: "POST",
			path: "/api/sign-in",
			access: "open",
			body: signInRequestSchema,
			handle: ({ body }) => {
				const token = sessions.trade(body.ticket);
				if (token === null) throw new Problem(401, "ticket-refused", "This sign-in link was already used, or it is too old.");
				log("signed-in");
				return {
					token,
					publicKey: identity.publicKey
				};
			}
		}),
		route({
			method: "GET",
			path: "/api/session",
			body: noBody,
			handle: () => ({
				build,
				version,
				ready
			})
		}),
		route({
			method: "POST",
			path: "/api/sign-out",
			audience: "pc-and-phone",
			body: emptyBody,
			handle: ({ session }) => {
				session.signOut();
				return {};
			}
		}),
		routeWithoutSession({
			method: "GET",
			path: "/api/command/status",
			access: "command",
			body: noBody,
			handle: () => ({
				build,
				version,
				ready,
				launched
			})
		}),
		...parts.data.sync ? [routeWithoutSession({
			method: "POST",
			path: "/api/command/t3-sync",
			access: "command",
			body: emptyBody,
			handle: () => parts.data.sync?.status()
		})] : [],
		routeWithoutSession({
			method: "POST",
			path: "/api/command/ticket",
			access: "command",
			body: emptyBody,
			handle: () => ({ ticket: sessions.createTicket() })
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/sign-out",
			access: "command",
			body: emptyBody,
			handle: () => ({ ended: sessions.endAll() })
		}),
		routeWithoutSession({
			method: "POST",
			path: "/api/command/stop",
			access: "command",
			body: emptyBody,
			handle: () => {
				parts.process.stop(EXIT_CODES.stopped);
				return {};
			}
		})
	] };
}
async function startServer(options = {}) {
	const { home = homedir(), folder: built = import.meta.dirname, now = Date.now, stop = new CleanStop(), launched = false } = options;
	const folder = openPrivateFolder(home, { create: true });
	const log = openLog(folder);
	const release = takeLock(folder);
	if (release === null) {
		log("already-running");
		return null;
	}
	let data;
	try {
		if (receiverConfigured(folder)) throw new Error("This home is configured for the private receiver.");
		if (resetOutstanding(folder)) throw new Error("Finish the offline machine sharing reset before restarting.");
		const saved = readRecord(folder)?.port ?? null;
		const [run, control] = [randomUUID(), randomText()];
		const { build, version } = readBuildInfo(built);
		const isDemo = isDemoHome(home);
		if (isDemo) clearDemoHome(home);
		const about = {
			home,
			build,
			version,
			runId: run
		};
		const receiverDemo = isDemo ? readReceiverDemo(home) : void 0;
		data = isDemo ? openDemoCore({
			...about,
			...receiverDemo === void 0 ? {} : { receiverDemo }
		}) : openDataCore({
			...about,
			workerFile: options.workerFile ?? join(built, "worker.mjs"),
			now
		});
		stop.add("database", data.close);
		const stopped = Promise.withResolvers();
		let stopping;
		const server = createServer({
			...options.network ? { network: options.network } : {},
			folder: built,
			data,
			identity: openIdentity(folder),
			sessions: new PcSessions(now),
			run,
			control,
			log,
			stop,
			now: data.now,
			process: {
				home,
				built,
				launched,
				login: options.login,
				stop: (code) => {
					stopOnce(code);
				}
			}
		});
		const port = await listenOnFreePort((candidate) => server.listen({
			host: HOST,
			port: candidate
		}), saved, options.pickPort);
		const finish = async (code) => {
			try {
				await stop.run(server);
				writeRecord(folder, {
					port,
					run: null
				});
				log(code === EXIT_CODES.handedOver ? "handed-over" : "stopped");
			} finally {
				release();
				if (isDemo && code !== EXIT_CODES.handedOver) await removeDemoHome(home);
				stopped.resolve(code);
			}
		};
		const stopOnce = (code = EXIT_CODES.stopped) => stopping ??= finish(code);
		writeRecord(folder, {
			port,
			run: {
				id: run,
				pid: process.pid,
				control
			}
		});
		log(saved !== null && saved !== port ? "started-on-another-port" : "started");
		return {
			server,
			address: `http://${HOST}:${String(port)}`,
			stop: () => stopOnce(),
			stopped: stopped.promise,
			log
		};
	} catch (error) {
		log("start-failed", { code: codeOf(error) });
		await data?.close();
		release();
		throw error;
	}
}

export { createDemoHome as $, listenOnFreePort as A, END_REASONS as B, noLog as C, openDatabase as D, DatabaseRefused as E, installBuild as F, hasCopy as G, hasFailed as H, judge as I, RECEIVER_FILE as J, nameOf as K, removeInstalled as L, openIdentity as M, randomText as N, HOST as O, readIdentity as P, writeRecord as Q, messagesOf as R, codeOf as S, Problem as T, readState as U, changeState as V, buildOf as W, readRecord as X, hasServerRecord as Y, receiverConfigured as Z, storageRefusal as _, CombinedActivity as a, route as b, SectionStore as c, ReaderStore as d, isDemoHome as et, findCheckout as f, Refused as g, checkAnswerable as h, receivedProject as i, Identity as j, isAnswered as k, openEvents as l, Inbox as m, startServer as n, RECEIVER_DEMOS as nt, consent as o, planReader as p, readBuild as q, CleanStop as r, receiverDemoOf as rt, syncStatus as s, createServer as t, removeDemoHome as tt, Quota as u, emptyBody as v, openLog as w, routeWithoutSession as x, noBody as y, tryEach as z };