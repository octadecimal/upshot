/** A plan or thread of the project that the box can point to. */
export interface Known {
  kind: "plan" | "thread";
  /** The plan's file name, or the thread's hash. */
  key: string;
  title: string;
  time: string | null;
}

const MOST = 3;
/** Words that two titles share without being about the same thing. */
const COMMON = new Set([
  "the", "and", "for", "with", "that", "this", "these", "from", "into", "not", "but", "are", "was", "were", "can", "could", "should",
  "does", "did", "has", "have", "had", "its", "how", "why", "what", "when", "where", "which", "all", "any", "one", "out", "our", "you",
  "add", "new", "make", "use", "get", "let",
]);
const segmenter = new Intl.Segmenter("en", { granularity: "word" });

/** The words of a text that can tell what it is about. A word in another script can be two characters long. */
function wordsOf(text: string): Set<string> {
  const words = new Set<string>();
  for (const { segment, isWordLike } of segmenter.segment(text.toLowerCase())) {
    if (isWordLike === true && Array.from(segment).length >= (/^[\p{ASCII}]+$/u.test(segment) ? 3 : 2) && !COMMON.has(segment)) words.add(segment);
  }
  return words;
}

/** Up to three of what is known whose titles share words with the text: the most shared words first, then the newest. */
export function alreadyHere(text: string, known: readonly Known[]): Known[] {
  const typed = wordsOf(text);
  if (typed.size === 0) return [];
  return known.map((one) => ({ one, shared: [...wordsOf(one.title)].filter((word) => typed.has(word)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || Date.parse(b.one.time ?? "1970-01-01") - Date.parse(a.one.time ?? "1970-01-01"))
    .slice(0, MOST)
    .map(({ one }) => one);
}
