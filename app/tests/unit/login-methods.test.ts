import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

// TEMPORARY: compares the login methods on the Windows CI machine. Removed before review.
const isCi = process.platform === "win32" && process.env["GITHUB_ACTIONS"] === "true" && process.env["RUNNER_ENVIRONMENT"] === "github-hosted";
test("login methods compared", { skip: !isCi }, () => {
  execFileSync("python", [join(import.meta.dirname, "login_probe.py")], { stdio: "inherit", env: { ...process.env, PYTHONUTF8: "1" } });
});
