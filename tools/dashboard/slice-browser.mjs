import { readFileSync as readTemplate } from "node:fs";
import { parseArgs } from "node:util";
import { loadPlans } from "../plans/cli.mjs";
import { statusSlices } from "../plans/plan-queries.mjs";
import { checkPlanDocs, parsePlans, sliceFields } from "../plans/plan-status.mjs";
import { parseAuthorizedOnUtc, prSetKey } from "./plan-history.mjs";

const template = new URL("./slice-browser.html", import.meta.url);
const assets = new URL("../../assets/work-dashboard/", import.meta.url);

export function earliestIso(values) {
  let bestMs = Infinity;
  let bestIso = null;
  for (const value of values) {
    if (typeof value !== "string" || !value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms < bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

export function latestIso(values) {
  let bestMs = -Infinity;
  let bestIso = null;
  for (const value of values) {
    if (typeof value !== "string" || !value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms > bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

export function computePlanCompletedAt(planState, planSlices, planHist = null) {
  if (!planHist || typeof planHist !== "object") return null;
  if (
    planState === "complete"
    && planHist.anchorState === "complete"
    && typeof planHist.completedAt === "string"
    && planHist.completedAt
  ) {
    return planHist.completedAt;
  }
  if (planState === "superseded") return null;
  const mergedSlices = planSlices.filter((slice) => slice.state === "merged");
  if (mergedSlices.length === 0) return null;
  const activeOrMerged = planSlices.filter((slice) => slice.state !== "not kept" && slice.state !== "superseded");
  if (activeOrMerged.length !== mergedSlices.length) return null;
  if (!mergedSlices.every((slice) => typeof slice.mergedAt === "string" && slice.mergedAt.length > 0)) {
    return null;
  }
  if (typeof planHist.anchorAllMergedAt !== "string" || !planHist.anchorAllMergedAt) {
    return null;
  }
  return latestIso([...mergedSlices.map((slice) => slice.mergedAt), planHist.anchorAllMergedAt]);
}

function describeSlice(lines, line) {
  const body = [];
  let afterFields = false;
  for (let index = line - 1; index < lines.length; index += 1) {
    const text = lines[index];
    if (/^#{1,3}\s/.test(text)) break;
    if (text.trim() === "") afterFields = true;
    if (afterFields) body.push(text);
  }
  const paragraphs = body.join("\n").trim().split(/\n\s*\n/);
  const outcome = paragraphs.find((paragraph) => paragraph.startsWith("**Outcome**"));
  return (outcome ?? paragraphs.find((paragraph) => !/^(Mockup:|Picked for a build)/.test(paragraph)) ?? "")
    .replace(/^\*\*Outcome\*\*\s*/, "")
    .replace(/\s+/g, " ");
}

/** Build one read-only project snapshot from the same parser and readiness query as the plans commands. */
export function buildSliceSnapshot({ indexText, plans }, { project, githubRepo, history } = {}) {
  if (githubRepo !== undefined && !/^[\w-]+\/[\w.-]+$/.test(githubRepo)) {
    throw new Error("Expected --github-repo OWNER/REPO.");
  }
  const github = githubRepo === undefined ? null : "https://github.com/" + githubRepo;
  const sections = new Map(plans.map(({ name, text }) => [name, text.split(/\r?\n/)]));
  const options = { fields: sliceFields(indexText).fields };
  const parsed = parsePlans(plans, options);
  const slices = statusSlices(parsed, undefined, { dependencyTargets: true }).map((row) => {
    const { id, ref, heading, anchor, state, authorizedOn, prs, gates, merge } = row.slice;
    const path = "docs/plans/" + row.plan;
    const planHist = history?.plans?.get(row.plan) ?? null;
    const sliceHist = planHist?.slices?.get(id) ?? null;
    const validPrs = prs.filter((number) => Number.isSafeInteger(number) && number > 0);
    const authorizedAt = state === "proposed"
      ? null
      : (sliceHist?.authorizedAt ?? parseAuthorizedOnUtc(authorizedOn) ?? null);
    const startedAt = state === "proposed"
      ? null
      : (sliceHist?.startedAt ?? null);
    // Use the highest positive integer PR number when a merged slice lists multiple PRs.
    const mergePr = state === "merged" && validPrs.length > 0
      ? validPrs.reduce((highest, n) => (n > highest ? n : highest), validPrs[0])
      : null;
    const mergedAt = state === "merged" && validPrs.length > 0
      ? (sliceHist?.mergedByPrSet?.get(prSetKey(validPrs)) ?? null)
      : null;
    return {
      id, ref, state, authorizedOn, gates, merge, path, anchor, plan: row.plan,
      title: heading.replace(/^(?:Slice \S+|\d+[a-z]?\.)(?:\s*[:—–-])?\s*/, "") || heading,
      summary: describeSlice(sections.get(row.plan), row.slice.line),
      planUrl: github === null ? null : github + "/blob/HEAD/docs/plans/" + encodeURIComponent(row.plan) + "#" + encodeURIComponent(anchor),
      prs: prs.map((number) => ({ number, url: github === null ? null : github + "/pull/" + number })),
      dependsOn: row.dependsOn,
      ready: row.ready,
      authorizedAt,
      startedAt,
      mergedAt,
      mergePr,
    };
  });
  const groups = parsed.map((planInfo) => {
    const { name, state } = planInfo;
    const title = sections.get(name).find((line) => line.startsWith("# "))?.slice(2).trim() || name;
    const planHist = history?.plans?.get(name) ?? null;
    const planSlices = slices.filter((slice) => slice.plan === name);
    const planState = state ?? null;
    const startedAt = earliestIso([
      planHist?.createdAt ?? null,
      ...planSlices.flatMap((slice) => [slice.authorizedAt, slice.startedAt]),
    ]);
    const completedAt = computePlanCompletedAt(planState, planSlices, planHist);
    return { name, title, state: planState, startedAt, completedAt };
  });
  return {
    project: project || "",
    plans: groups,
    slices,
    problems: checkPlanDocs(indexText, plans, options).problems,
    graph: layoutGraph(slices),
  };
}

/** In finish order, every slice appears after the dependencies reachable from it. */
function finishOrder(refs, adjacency) {
  const seen = new Set();
  const ordered = [];
  for (const start of refs) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack = [[start, adjacency.get(start).values()]];
    while (stack.length) {
      const [ref, next] = stack.at(-1);
      const step = next.next();
      if (step.done) {
        ordered.push(ref);
        stack.pop();
      } else if (!seen.has(step.value)) {
        seen.add(step.value);
        stack.push([step.value, adjacency.get(step.value).values()]);
      }
    }
  }
  return ordered;
}

function layoutGraph(slices) {
  const refs = slices.map(({ ref }) => ref);
  const forward = new Map(refs.map((ref) => [ref, new Set()]));
  const reverse = new Map(refs.map((ref) => [ref, new Set()]));
  const edges = [];
  for (const slice of slices) {
    for (const { target, resolved } of slice.dependsOn) {
      if (!forward.has(target) || reverse.get(slice.ref).has(target)) continue;
      forward.get(target).add(slice.ref);
      reverse.get(slice.ref).add(target);
      edges.push({ from: target, to: slice.ref, resolved });
    }
  }

  // Collapse cycles before assigning depth, then keep their member slices individually selectable.
  const owner = new Map();
  const components = [];
  for (const ref of finishOrder(refs, forward).reverse()) {
    if (owner.has(ref)) continue;
    const members = [ref];
    const index = components.length;
    components.push({ members, depth: 0 });
    owner.set(ref, index);
    for (const member of members) {
      for (const prior of reverse.get(member)) {
        if (owner.has(prior)) continue;
        owner.set(prior, index);
        members.push(prior);
      }
    }
  }

  const cycles = [];
  for (const [index, { members, depth }] of components.entries()) {
    if (members.length > 1 || forward.get(members[0]).has(members[0])) cycles.push(members);
    for (const ref of members) {
      for (const next of forward.get(ref)) {
        const target = owner.get(next);
        if (target !== index) components[target].depth = Math.max(components[target].depth, depth + 1);
      }
    }
  }

  const columns = [];
  const independent = [];
  for (const slice of slices) {
    const ref = slice.ref;
    if (reverse.get(ref).size === 0 && forward.get(ref).size === 0) {
      independent.push(ref);
    } else {
      const depth = components[owner.get(ref)].depth;
      columns[depth] ??= [];
      columns[depth].push(ref);
    }
  }
  return { columns, independent, edges, cycles };
}

/** Embed one snapshot for the existing companion. Escaping prevents data from ending the script element. */
export function renderSliceBrowser(snapshot) {
  const payload = JSON.stringify(snapshot).replace(/[<>&]/g, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
  return readTemplate(template, "utf8")
    .replace("<!-- SLICE_STYLE -->", () => readTemplate(new URL("slice-view.css", assets), "utf8"))
    .replace("<!-- SLICE_VIEW -->", () => readTemplate(new URL("slice-view.js", assets), "utf8"))
    .replace("<!-- SLICE_SNAPSHOT -->", () => payload);
}

export function runSliceBrowser(args, root = process.cwd()) {
  try {
    const { values } = parseArgs({ args, options: { project: { type: "string" }, "github-repo": { type: "string" } } });
    const loaded = loadPlans(root);
    if (loaded.error !== undefined) throw new Error(loaded.error);
    const snapshot = buildSliceSnapshot(loaded, { project: values.project, githubRepo: values["github-repo"] });
    return { code: 0, stdout: renderSliceBrowser(snapshot), stderr: "" };
  } catch (error) {
    return { code: 2, stdout: "", stderr: error.message + "\nUsage: upshot dashboard slices [--project NAME] [--github-repo OWNER/REPO]" };
  }
}
