import { z } from "zod";

/** Repository-relative paths using /, * inside a segment and ** as a whole segment. */
export const pathPatternSchema = z.string().min(1).max(4096).refine((pattern) =>
  pattern.replace(/\/$/, "").split("/").every((segment) =>
    segment.length > 0 && segment.length <= 255 && segment !== "." && segment !== ".." &&
    !/[\\:?\[\]{}!\p{Cc}]/u.test(segment) &&
    (!segment.includes("**") || segment === "**")),
"Expected a repository-relative path pattern using /, * or **.");

/**
 * Walk the product of two glob matchers. A wildcard can consume any token,
 * stay in place while consuming one, or skip itself without consuming one.
 */
function intersects(
  left: readonly string[], right: readonly string[], wildcard: string,
  compatible: (a: string, b: string) => boolean, rightWildcard: string | null = wildcard,
): boolean {
  const pending: [number, number][] = [[0, 0]];
  const seen = new Set<number>();
  for (const [i, j] of pending) {
    if (i === left.length && j === right.length) return true;
    const key = i * (right.length + 1) + j;
    if (seen.has(key)) continue;
    seen.add(key);
    const a = left[i];
    const b = right[j];
    if (a === wildcard) pending.push([i + 1, j]);
    if (b === rightWildcard) pending.push([i, j + 1]);
    if (a !== undefined && b !== undefined && (a === wildcard || b === rightWildcard || compatible(a, b))) {
      const next: [number, number] = [i + Number(a !== wildcard), j + Number(b !== rightWildcard)];
      if (next[0] !== i || next[1] !== j) pending.push(next);
    }
  }
  return false;
}

function patternSegments(pattern: string): string[] {
  const segments = pattern.toLowerCase().replace(/\/$/, "").split("/");
  if (pattern.endsWith("/") || !pattern.includes("*")) segments.push("**");
  return segments;
}

/** Matches a validated pattern against a literal repository-relative Git path. */
export function matchesPathPattern(pattern: string, path: string): boolean {
  return intersects(patternSegments(pattern), path.toLowerCase().split("/"), "**", (left, right) =>
    left === right || (left.includes("*") && intersects(Array.from(left), Array.from(right), "*", (x, y) => x === y, null)),
  null);
}

/** Whether two validated patterns can describe a common file, regardless of files on disk. */
export function patternsOverlap(a: string, b: string): boolean {
  return intersects(patternSegments(a), patternSegments(b), "**", (left, right) =>
    left === right || ((left.includes("*") || right.includes("*")) &&
      intersects(Array.from(left), Array.from(right), "*", (x, y) => x === y)));
}
