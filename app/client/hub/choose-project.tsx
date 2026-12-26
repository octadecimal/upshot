import { Link } from "react-router";

import { useOverview } from "../data/index.ts";
import { linkTo, Screen } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { buttonClass, EmptyState } from "../ui/index.ts";

/** A Hub is one project's, so an address without one asks which. */
export function ChooseProject() {
  const projects = useOverview()?.data.projects ?? [];
  if (projects.length === 0) {
    return (
      <Screen title="Hub">
        <EmptyState icon="document" title="No projects yet">
          Register a project on {PAGE.isPhoneListener ? "your" : "this"} PC to see its Hub.
        </EmptyState>
      </Screen>
    );
  }
  return (
    <Screen title="Hub">
      <EmptyState
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {projects.map(({ id, name }) => (
              <Link key={id} className={buttonClass()} to={linkTo("/hub", { project: id })}>{name}</Link>
            ))}
          </div>
        }
        icon="list"
        title="Choose a project"
      >
        Choose a project to open its Hub.
      </EmptyState>
    </Screen>
  );
}
