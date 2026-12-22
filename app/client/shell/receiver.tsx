import { Link } from "react-router";

import { linkTo, Screen, useParameters } from "../frame/index.ts";
import { OpenCommand } from "../sign-in/index.tsx";
import { buttonClass } from "../ui/index.ts";

export function OpenOnPCScreen() {
  const { project } = useParameters();
  return <Screen title="Open on this PC"><section className="max-w-3xl rounded-xl border border-edge bg-surface p-3.5">
    <h2 className="font-semibold">Open the local dashboard</h2>
    <p className="text-sub">On the PC that holds the original data, run <OpenCommand />. Select the project and view after the dashboard opens.</p>
    <Link className={buttonClass("quiet") + " mt-2"} to={linkTo("/plans", { project })}>Full dashboard</Link>
  </section></Screen>;
}
