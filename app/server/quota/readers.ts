import type { ReaderProvider } from "../../shared/quota.ts";
import { readAntigravity } from "./antigravity.ts";
import { readClaude } from "./claude.ts";
import { readCodex } from "./codex.ts";
import type { ReaderContext } from "./programs.ts";
import type { Outcome } from "./reading.ts";

export type { ReaderContext } from "./programs.ts";
export type { Outcome, Reading } from "./reading.ts";

export type Readers = Readonly<Record<ReaderProvider, (context: ReaderContext) => Promise<Outcome>>>;
export const READERS: Readers = { codex: readCodex, claude: readClaude, antigravity: readAntigravity };
