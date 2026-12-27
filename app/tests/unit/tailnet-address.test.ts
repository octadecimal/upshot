import assert from "node:assert/strict";
import { test } from "node:test";

import { isTailnetAddress } from "../../shared/sign-in.ts";

test("a tailnet address has exactly two lowercase DNS labels and the dashboard port", () => {
  const own = "http://127.0.0.1:28310";
  assert.equal(isTailnetAddress("https://my-pc.tailnet-9.ts.net:28310", own), true);
  for (const value of [
    "https://pc.net.ts.net:28311", "https://pc.net.ts.net:028310", "https://pc.net.ts.net",
    "http://pc.net.ts.net:28310", "https://pc.ts.net:28310", "https://pc.sub.net.ts.net:28310",
    "https://pc.net.ts.net.evil.example:28310", "https://PC.net.ts.net:28310", "https://pc.net.ts.NET:28310",
    "https://user@pc.net.ts.net:28310", "https://pc.net.ts.net.:28310", "https://pc.n_et.ts.net:28310",
    "https://-pc.net.ts.net:28310", "https://pc.net-.ts.net:28310", `https://${"a".repeat(64)}.net.ts.net:28310`,
    "https://pc.net.ts.net:28310/", "https://pc.net.ts.net:28310?x", "https://pc.net.ts.net:28310#x",
    "https://pc.net.ts.net:28310\n",
  ]) assert.equal(isTailnetAddress(value, own), false, value);
});
