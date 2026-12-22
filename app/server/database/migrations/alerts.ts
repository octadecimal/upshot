import type { AreaMigrations } from "../index.ts";

export const alerts: AreaMigrations = { area: "alerts", steps: [
  `CREATE TABLE push_keys (id INTEGER PRIMARY KEY CHECK(id = 1), publicKey TEXT NOT NULL, privateKey TEXT NOT NULL) STRICT;
  CREATE TABLE push_devices (
    viewer TEXT PRIMARY KEY REFERENCES phones(id) ON DELETE CASCADE,
    generation TEXT NOT NULL, subscription TEXT, quiet TEXT, enabledAt INTEGER NOT NULL
  ) STRICT;
  CREATE UNIQUE INDEX push_endpoint ON push_devices(json_extract(subscription, '$.endpoint'));
  CREATE TABLE push_deliveries (
    viewer TEXT REFERENCES phones(id) ON DELETE CASCADE, action TEXT NOT NULL,
    ref TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, retry INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(viewer, action)
  ) STRICT;
  CREATE INDEX push_expiry ON push_deliveries(expires);`,
] };
