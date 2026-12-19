/** Does every step, also after one that failed, and returns what went wrong. */
export async function tryEach(...steps: readonly (() => unknown)[]): Promise<Error[]> {
  const failures: Error[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      failures.push(error instanceof Error ? error : new Error(String(error)));
    }
  }
  return failures;
}

/** One message with everything that went wrong, a line for each. */
export function messagesOf(failures: readonly Error[]): string {
  return failures.map(({ message }) => message).join("\n");
}
