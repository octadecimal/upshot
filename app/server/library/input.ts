import { z } from 'zod';

/** Observe raw records without changing their properties or the order of field checks. */
export const recordSchema = z.custom<Record<string, unknown>>(value =>
  value !== null && typeof value === 'object' && !Array.isArray(value));

export const arraySchema = z.custom<unknown[]>(Array.isArray);

export function errorCode(error: unknown): unknown {
  return error instanceof Error && 'code' in error ? error.code : undefined;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Format a raw diagnostic value the same way a command formats its arguments. */
export function formatValue(value: unknown): string {
  if (value === null || typeof value !== 'object') return String(value);
  const items = arraySchema.safeParse(value).data;
  if (items) return items.map(item => item == null ? '' : formatValue(item)).join(',');
  return Object.prototype.toString.call(value);
}
