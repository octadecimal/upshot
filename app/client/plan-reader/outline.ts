import { type Block, type Paragraph, paragraphKey, plainText, type PlanContent } from "../../shared/plan.ts";

type Heading = Extract<Block, { type: "heading" }>;
type Item = Extract<Block, { type: "item" }>;
type PlanSlice = PlanContent["slices"][number];

/** A plan's blocks come as one flat list. A page needs real lists and quotes, so this nests them again. */
export type Part =
  | { type: "block"; block: Block }
  | { type: "quote"; parts: Part[] }
  /** `start` is the first number of an ordered list. */
  | { type: "list"; start: number | null; items: { block: Item; parts: Part[] }[] };

export function nest(blocks: readonly Block[]): Part[] {
  let at = 0;
  // Each step in is one list or one quote deeper, and the server lets no plan go deeper than 20 of each.
  const read = (depth: number, quote: number): Part[] => {
    const parts: Part[] = [];
    for (let block = blocks[at]; block !== undefined && block.depth >= depth && block.quote >= quote; block = blocks[at]) {
      // The next item of the list that this is inside.
      if (block.type === "item" && block.depth === depth && block.quote === quote) break;
      if (block.quote > quote) parts.push({ type: "quote", parts: read(depth, quote + 1) });
      else if (block.type === "item") parts.push(readList(block));
      else {
        at += 1;
        parts.push({ type: "block", block });
      }
    }
    return parts;
  };
  const readList = (first: Item): Part => {
    const items: { block: Item; parts: Part[] }[] = [];
    const isNext = (block: Block | undefined) => block?.type === "item" && block.depth === first.depth && block.quote === first.quote && (block === first || !block.first);
    for (let block = blocks[at]; block?.type === "item" && isNext(block); block = blocks[at]) {
      at += 1;
      items.push({ block, parts: read(block.depth, block.quote) });
    }
    return { type: "list", start: first.number, items };
  };
  return read(0, 0);
}

/**
 * A short name for a paragraph, for the address, the page and a draft's name. It says nothing about the plan's
 * words, because a browser keeps all three. It only has to differ inside one plan.
 */
export function paragraphId(paragraph: Paragraph): string {
  let [high, low] = [0x9e3779b9, 0x85ebca6b];
  for (const character of paragraphKey(paragraph)) {
    const code = character.codePointAt(0) ?? 0;
    high = Math.imul(high ^ code, 0x5bd1e995);
    low = Math.imul(low ^ code, 0x01000193) ^ (high >>> 15);
  }
  return (high >>> 0).toString(36) + (low >>> 0).toString(36).padStart(7, "0");
}

export interface Entry {
  id: string;
  title: string;
  anchor: string;
  slice: PlanSlice | null;
  /** Whether it belongs to the section above it. */
  isInside: boolean;
}

export interface SliceHeader {
  slice: PlanSlice;
  /** The words of its status field, such as `Merged in #12`. */
  status: string;
}

/** A plan as the reader shows it. */
export interface Outline {
  document: PlanContent;
  /** The plan's own title, on which a comment is about the whole plan. */
  title: Heading | null;
  /** The blocks below the title, without the fields that the header of the plan or of a slice shows. */
  shown: Block[];
  /** The title and those blocks, by the ID of their paragraph. */
  ids: Map<string, Block>;
  entries: Entry[];
  slices: Map<Block, SliceHeader>;
  /** The level at which each heading is shown. A plan may skip one, and the page may not. */
  levels: Map<Block, number>;
}

const FIELDS = ["Status", "Merge", "Depends on"] as const;

export function outlineOf(document: PlanContent): Outline {
  const { blocks } = document;
  const title = blocks.find((block) => block.type === "heading");
  const outline: Outline = { document, title: title?.level === 1 ? title : null, shown: [], ids: new Map(), entries: [], slices: new Map(), levels: new Map() };
  const hidden = new Set<Block>();
  let last = 0;
  for (const [index, block] of blocks.entries()) {
    // The plan's own state, when the line says nothing more than the mark at the top does.
    if (outline.entries.length === 0 && block.type === "paragraph" && document.state !== null && wordsOf(block).toLowerCase() === `status: ${document.state}`) hidden.add(block);
    if (block.type !== "heading") continue;
    const slice = document.slices.find(({ ref }) => ref === block.slice) ?? null;
    last = Math.min(block === outline.title ? 1 : Math.max(2, block.level), last + 1);
    outline.levels.set(block, last);
    if (slice !== null) {
      const fields = fieldsAfter(blocks, index);
      for (const field of fields.values()) hidden.add(field.block);
      outline.slices.set(block, { slice, status: capital(fields.get("Status")?.value ?? slice.state) });
    }
    if (block !== outline.title && block.level <= 3) {
      outline.entries.push({
        id: paragraphId(block.paragraph), anchor: block.anchor, slice, isInside: block.level > 2,
        title: slice === null ? plainText(block.text) : `${slice.id}. ${slice.title}`,
      });
    }
  }
  outline.shown = blocks.filter((block) => block !== outline.title && !hidden.has(block));
  outline.ids = new Map([...outline.title === null ? [] : [outline.title], ...outline.shown].map((block) => [paragraphId(block.paragraph), block]));
  return outline;
}

/** The fields of a slice that its header shows instead. */
function fieldsAfter(blocks: readonly Block[], heading: number): Map<string, { block: Block; value: string }> {
  const found = new Map<string, { block: Block; value: string }>();
  for (let at = heading + 1; ; at += 1) {
    const block = blocks[at];
    if (block === undefined || block.depth === 0 || block.quote > 0 || (block.type === "item" && block.first && at > heading + 1 && block.depth === 1)) return found;
    if (block.type !== "item" || block.depth !== 1 || (blocks[at + 1]?.depth ?? 0) > 1) continue;
    const [label, ...value] = block.text;
    const name = FIELDS.find((one) => label?.type === "strong" && plainText(label.children) === `${one}:`);
    if (name === undefined || found.has(name)) continue;
    found.set(name, { block, value: plainText(value) });
  }
}

export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Finds the heading that a paragraph was under, or the nearest one above it that is still there. */
export function headingFinder({ document, title }: Outline): (paragraph: Paragraph) => Heading | null {
  const places = new Map<string, Heading[]>();
  for (const block of document.blocks) {
    if (block.type !== "heading" || block === title) continue;
    const key = JSON.stringify([...block.paragraph.headings, plainText(block.text)]);
    places.set(key, [...places.get(key) ?? [], block]);
  }
  return ({ headings, heading }) => {
    for (let length = headings.length; length > 0; length -= 1) {
      const same = places.get(JSON.stringify(headings.slice(0, length)));
      // A repeated heading is meant by its number, which says nothing about the headings above it.
      const found = length === headings.length ? same?.[heading] ?? same?.at(-1) : same?.[0];
      if (found !== undefined) return found;
    }
    return title;
  };
}

/** Where a heading is on the page. A plan chooses its anchors, so they get a name of their own. */
export function headingElement(anchor: string): string {
  return `plan-${anchor}`;
}

/** The part of an address that names a heading. It is encoded, so that a plan cannot write another kind of address with it. */
export function anchorLink(anchor: string): string {
  return `#${encodeURIComponent(anchor)}`;
}

const WORDS_A_MINUTE = 220;

/** How long the plan takes to read. */
export function minutesToRead({ blocks }: PlanContent): number {
  const words = blocks.reduce((sum, block) => sum + wordsOf(block).split(/\s+/).filter((word) => word !== "").length, 0);
  return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}

/** The words of a block without its form, as a comment quotes them. */
export function wordsOf(block: Block): string {
  switch (block.type) {
    case "heading":
    case "paragraph":
    case "item": return plainText(block.text);
    case "code":
    case "html": return block.text;
    case "table": return [block.header, ...block.rows].map((row) => row.map(plainText).join(" | ")).join("\n");
    case "rule": return "";
  }
}
