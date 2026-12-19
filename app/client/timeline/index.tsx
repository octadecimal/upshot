import { useProject } from "../data/index.ts";
import { Screen, useIsPhone, useParameters } from "../frame/index.ts";
import { RunningTabs } from "../running/index.tsx";
import { EmptyState } from "../ui/index.ts";

/** When each slice was planned, built, reviewed and merged. */
export function TimelineScreen() {
  const isPhone = useIsPhone();
  return (
    <Screen title={isPhone ? "Running" : "Timeline"} top={isPhone ? <RunningTabs current="/timeline" /> : null}>
      <EmptyState icon="clock" title="The Timeline is not here yet">You will see here when each slice was planned, built, reviewed and merged.</EmptyState>
    </Screen>
  );
}

/** One slice with its phases, tasks and checkpoints. */
export function SliceScreen() {
  const { project: id, slice } = useParameters();
  const project = useProject(id)?.data;
  const found = project?.state === "available" ? project.slices.find(({ ref }) => ref === slice) : undefined;
  return (
    <Screen place={project?.name ?? null} title={found === undefined ? "Slice" : `Slice ${found.id}`}>
      <EmptyState icon="clock" title="Slices are not here yet">You will see the phases and tasks of {found?.title ?? "a slice"} here.</EmptyState>
    </Screen>
  );
}
