import { useGeneral } from "../data/index.ts";
import type { Path } from "./links.ts";

/** The view that the person wants a project to open in. */
export function useFirstView(): Path {
  const { view } = useGeneral();
  return `/${view}`;
}
