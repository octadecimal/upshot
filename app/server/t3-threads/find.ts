import type { ListedThread } from "./reader.ts";
import type { StartRecord } from "./records.ts";

/** The listed threads that a start may have made: they have its title, and T3 created them at its press or after it. */
export function threadsSince({ title, pressed_at: pressedAt }: Pick<StartRecord, "title" | "pressed_at">, listed: readonly ListedThread[]): ListedThread[] {
  return listed.filter(({ thread }) => thread.title === title.trim() && Date.parse(thread.startedAt) >= Date.parse(pressedAt));
}

/**
 * Whether another start of the project may have made the thread too: one with the same title that has no thread, was pressed
 * before the thread was created, and started or may have. The person then says whose it is.
 */
export function isRival(other: StartRecord, record: StartRecord, thread: ListedThread | undefined): boolean {
  return thread !== undefined && other.press !== record.press && (other.state === "unclear" || other.state === "starting")
    && threadsSince(other, [thread]).length > 0;
}
