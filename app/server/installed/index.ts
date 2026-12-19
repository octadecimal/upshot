export { type Build, buildOf, copyFolder, hasCopy, isIntact, nameOf, readBuild } from "./copies.ts";
export { changeState, type EndReason, END_REASONS, hasFailed, readState, type StartupState } from "./state.ts";
export { type Force, installBuild, judge, removeInstalled, type Verdict } from "./update.ts";
export { compareVersions } from "./versions.ts";
