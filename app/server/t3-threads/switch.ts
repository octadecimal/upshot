import { openPrivateFolder } from "../private-folder/index.ts";

const FILE = "t3-actions";

/** Whether this person turned T3 actions on. Off when the file is missing or cannot be read safely. */
export function actionsAreOn(home: string): boolean {
  try {
    return openPrivateFolder(home, { create: false })?.read(FILE) === "enabled";
  } catch {
    return false;
  }
}

export function turnActions(home: string, isOn: boolean): void {
  openPrivateFolder(home, { create: true }).write(FILE, isOn ? "enabled" : "disabled");
}
