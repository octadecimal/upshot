/** How far down the window each paragraph is, by its ID. */
export type Places = ReadonlyMap<string, number>;

export function placesIn(article: HTMLElement | null): Places {
  return new Map([...article?.querySelectorAll<HTMLElement>("[data-paragraph]") ?? []].map((row) => [row.dataset["paragraph"] ?? "", row.getBoundingClientRect().top]));
}

/** Puts the paragraph that the person was reading back where it was, or the nearest one that is still there. */
export function keepPlace(article: HTMLElement, before: Places): void {
  // At the top, the title is what they see, and a new first paragraph belongs below it.
  if (scrollY === 0) return;
  const after = placesIn(article);
  // About where a person reads.
  const line = innerHeight / 3;
  const left = [...before].filter(([id]) => after.has(id)).sort(([, a], [, b]) => Math.abs(a - line) - Math.abs(b - line));
  const [id, top] = left[0] ?? ["", 0];
  const now = after.get(id);
  if (now !== undefined) scrollBy({ top: now - top, behavior: "instant" });
}
