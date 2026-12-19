/** Whether this is the Windows machine of CI, which is deleted after the run. Nowhere else may a test change the login settings. */
export function isThrownAway(): boolean {
  const { GITHUB_ACTIONS, RUNNER_ENVIRONMENT } = process.env;
  return process.platform === "win32" && GITHUB_ACTIONS === "true" && RUNNER_ENVIRONMENT === "github-hosted";
}
