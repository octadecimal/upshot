import "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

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
function planProblems(path, text, planNames, options) {
	return inspectPlan(path, text, planNames, options).problems;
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
const OPEN_STATES = [
	"proposed",
	"authorized",
	"in progress"
];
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
function readySlices(plans, all) {
	return rows(plans).filter((row) => row.slice.state === "authorized" && (all || row.ready));
}
function stateText(slice) {
	switch (slice.state) {
		case "authorized": return `authorized on ${slice.authorizedOn ?? ""}`;
		case "merged": return `merged in #${slice.prs.join(", #")}`;
		case "proposed":
		case "in progress":
		case "not kept":
		case "superseded": return slice.state;
	}
}
function textLine(row) {
	const { slice } = row;
	const waits = OPEN_STATES.includes(slice.state) ? row.dependsOn.filter((item) => !item.resolved).map((item) => item.text) : [];
	return [
		slice.ref,
		stateText(slice),
		...slice.merge === null ? [] : [`merge: ${slice.merge}`],
		...slice.gates === null ? [] : [`gates: ${slice.gates}`],
		...waits.length === 0 ? [] : [`waits on: ${waits.join(", ")}`]
	].join("  ");
}
function jsonRow(row, withReadiness) {
	const { slice } = row;
	return {
		plan: row.plan,
		id: slice.id,
		ref: slice.ref,
		heading: slice.heading,
		anchor: slice.anchor,
		path: `docs/plans/${row.plan}`,
		line: slice.line,
		state: slice.state,
		authorizedOn: slice.authorizedOn,
		prs: slice.prs,
		dependsOn: row.dependsOn,
		gates: slice.gates,
		fields: slice.fields,
		merge: slice.merge,
		...withReadiness ? {
			ready: row.ready,
			reasons: row.reasons
		} : {}
	};
}
const usage = (message) => ({
	code: 2,
	stdout: "",
	stderr: `${message}\n${USAGE}`
});
function runQuery(args, indexText, plans, options) {
	const flags = args.filter((arg) => arg.startsWith("--"));
	const [command, plan, ...extra] = args.filter((arg) => !arg.startsWith("--"));
	if (command !== "status" && command !== "ready") return usage(command === void 0 ? "Missing command." : `Unknown command: ${command}.`);
	const allowed = command === "ready" ? ["--json", "--all"] : ["--json"];
	const unknown = flags.find((flag) => !allowed.includes(flag));
	if (unknown !== void 0) return usage(`Unknown option for ${command}: ${unknown}.`);
	if (extra.length > 0 || command === "ready" && plan !== void 0) return usage("Too many arguments.");
	if (checkPlanDocs(indexText, plans, options).problems.length > 0) return {
		code: 1,
		stdout: "",
		stderr: "The plans do not pass the status check. Run upshot plans check first."
	};
	const infos = parsePlans(plans, options);
	const found = command === "status" ? statusSlices(infos, plan) : readySlices(infos, flags.includes("--all"));
	if (found === void 0) return usage(`Unknown ${plan?.includes("/") === true ? "slice" : "plan"}: ${plan ?? ""}.`);
	return {
		code: 0,
		stdout: flags.includes("--json") ? JSON.stringify(found.map((row) => jsonRow(row, command === "ready")), null, 2) : found.length === 0 ? "No slices are ready." : found.map(textLine).join("\n"),
		stderr: ""
	};
}

// server/plan-tools/cli.ts
const COMMANDS = [
	"check",
	"status",
	"ready"
];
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
function run$1(args, root = process.cwd(), options) {
	const [group, command, ...rest] = args;
	if (group !== "plans") return usage(group === void 0 ? "Missing command." : `Unknown command: ${group}.`);
	if (command === void 0 || !COMMANDS.includes(command)) return usage(command === void 0 ? "Missing plans command." : `Unknown plans command: ${command}.`);
	if (command === "check" && rest.length > 0) return usage("check takes no arguments.");
	const loaded = loadPlans(root);
	if (loaded.error !== void 0) return {
		code: 2,
		stdout: "",
		stderr: loaded.error
	};
	const checker = options ?? { fields: sliceFields(loaded.indexText).fields };
	if (command !== "check") return runQuery([command, ...rest], loaded.indexText, loaded.plans, checker);
	const result = checkPlanDocs(loaded.indexText, loaded.plans, checker);
	if (result.problems.length > 0) return {
		code: 1,
		stdout: "",
		stderr: `${result.problems.join("\n")}\n${String(result.problems.length)} plan problem(s).`
	};
	const count = (n, word) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;
	return {
		code: 0,
		stdout: `Plan check passed: ${count(result.plans, "plan")}, ${count(result.slices, "slice")}.`,
		stderr: ""
	};
}

// cli/entry.ts
async function run(args, changes) {
	return (await import("./cli.mjs")).run(args, changes);
}
const entry = process.argv[1];
if (entry !== void 0 && pathToFileURL(entry).href === import.meta.url) {
	const { stdout, stderr, code } = run$1(process.argv.slice(2));
	if (stdout !== "") console.log(stdout);
	if (stderr !== "") console.error(stderr);
	process.exitCode = code;
}

export { USAGE, checkPlanDocs, headingAnchor, indexProblems, loadPlans, namedRef, namedSlice, parsePlans, planProblems, readySlices, run, run$1 as runPlanCommand, runQuery, sliceFields, statusSlices, usage };