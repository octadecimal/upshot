import { Link } from "react-router";

import { buttonClass } from "../ui/index.ts";
import { linkTo, useParameters } from "./links.ts";

export function OpenOnPC({ owner }: { owner?: string }) {
  const { project, of } = useParameters();
  return <Link className={buttonClass("quiet") + " self-start"} to={linkTo("/open-on-pc", { project: owner ?? project ?? of })}>Open on this PC</Link>;
}
