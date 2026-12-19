/** Orders two versions as Semantic Versioning does: negative when the first one is lower, and 0 when neither is. */
export function compareVersions(one: string, other: string): number {
  const [first, second] = [parse(one), parse(other)];
  const release = compareParts(first.release, second.release);
  if (release !== 0) return release;
  // A version without a preview part comes after every preview of it.
  if (first.preview.length === 0 || second.preview.length === 0) return second.preview.length - first.preview.length;
  return compareParts(first.preview, second.preview);
}

function parse(version: string): { release: string[]; preview: string[] } {
  const [text = ""] = version.split("+");
  const dash = text.indexOf("-");
  return dash < 0
    ? { release: text.split("."), preview: [] }
    : { release: text.slice(0, dash).split("."), preview: text.slice(dash + 1).split(".") };
}

function compareParts(first: readonly string[], second: readonly string[]): number {
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    const [one, other] = [first[index], second[index]];
    if (one === undefined || other === undefined) return one === undefined ? -1 : 1;
    if (one === other) continue;
    const [isNumber, isOtherNumber] = [/^\d+$/.test(one), /^\d+$/.test(other)];
    if (isNumber && isOtherNumber && Number(one) !== Number(other)) return Number(one) - Number(other);
    if (isNumber !== isOtherNumber) return isNumber ? -1 : 1;
    if (!isNumber) return one < other ? -1 : 1;
  }
  return 0;
}
