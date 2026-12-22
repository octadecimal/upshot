import { z } from "zod";

import { hashSchema } from "./values.ts";

export const ALERT_PATH = "/api/alerts";
const hour = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const quietHours = z.strictObject({
  start: hour, end: hour,
  zone: z.string().min(1).max(64).refine(zone => {
    try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; }
    catch { return false; }
  }),
}).refine(value => value.start !== value.end);
export type QuietHours = z.infer<typeof quietHours>;

// Match the complete browser-issued resource, including its service-specific path.
const endpoint = /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm|wp)\/send\/|updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/|web\.push\.apple\.com\/Q)[A-Za-z0-9_:=.-]{1,1800}$/;
const publicKey = z.string().regex(/^B[A-Za-z0-9_-]{86}$/);
export const subscription = z.strictObject({
  endpoint: z.string().max(2048).regex(endpoint).refine(value => !/\/\.{1,2}$/.test(value)),
  expirationTime: z.number().positive().nullable(),
  keys: z.strictObject({ auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/), p256dh: publicKey }),
});
export type Subscription = z.infer<typeof subscription>;
export const alertChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("enable"), subscription }),
  z.strictObject({ action: z.literal("quiet"), quiet: quietHours.nullable() }),
  z.strictObject({ action: z.literal("disable") }),
]);
export const alertRequest = z.union([alertChange, z.strictObject({ action: z.literal("resolve"), ref: z.uuid() })]);
export const alertSettings = z.strictObject({
  publicKey, status: z.enum(["off", "enabled", "expired"]), quiet: quietHours.nullable(),
});
export type AlertSettings = z.infer<typeof alertSettings>;
export const alertTarget = z.strictObject({
  id: z.uuid(), project: hashSchema, revision: z.int(), state: z.enum(["open", "stale", "resolved"]),
}).nullable();
