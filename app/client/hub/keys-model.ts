/** What a key does on the Hub. `Enter` is not here: it does what a click on the focused title or link does already. */
export type HubKey = "next" | "previous" | "close" | "filters" | "box";

const MEANINGS: Readonly<Record<string, HubKey>> = { j: "next", k: "previous", escape: "close", "/": "filters", n: "box" };

/** The parts of a key press that decide what it does. */
export interface KeyPress {
  key: string;
  repeat: boolean;
  isComposing: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
}

/**
 * The meaning of a press, or `null` when the Hub leaves it alone: with a modifier held, while a character is composed, when
 * something else has taken it, or for a held key other than the two that move.
 */
export function keyMeans({ key, repeat, isComposing, ctrlKey, altKey, metaKey, shiftKey, defaultPrevented }: KeyPress): HubKey | null {
  if (isComposing || ctrlKey || altKey || metaKey || shiftKey || defaultPrevented) return null;
  const means = MEANINGS[key.toLowerCase()] ?? null;
  return repeat && means !== "next" && means !== "previous" ? null : means;
}
