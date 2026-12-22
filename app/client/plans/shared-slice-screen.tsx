import { SliceChecks } from "../checks/index.tsx";
import { useReceiverPlans } from "../data/index.ts";
import { OpenOnPC, Screen, useParameters } from "../frame/index.ts";
import { EmptyState, Loading } from "../ui/index.ts";
import { EvidenceDetails } from "./evidence.tsx";
import { SliceLinks } from "./place.tsx";
import { receiverPresentation } from "./presentation.ts";
import { SharedSliceDetail } from "./shared-slice.tsx";
import { SliceCard } from "./slice-card.tsx";

export function SharedSliceScreen() {
  const { project, of, plan, slice } = useParameters();
  const owner = useReceiverPlans().find(row => row.project.id === (project ?? of));
  const source = owner === undefined ? null : receiverPresentation(owner);
  const selected = source?.project.slices.find(row => row.ref === slice && (plan === null || row.plan === plan));
  return <Screen place={owner?.project.name ?? null} title="Slice">
    {owner?.detailNotice && <p className="mb-2 text-sub" role="status">{owner.detailNotice}</p>}
    {owner?.detailLoading && selected === undefined ? <Loading>Loading the shared slice</Loading> : source === null || selected === undefined
      ? <>
        <EmptyState action={<OpenOnPC />} icon="list" title="Slice summary unavailable">No permitted slice summary matches this selection.</EmptyState>
        {owner && slice ? <SliceChecks project={owner.project.id} slice={slice} /> : null}
      </>
      : <div className="max-w-160 rounded-xl border border-edge bg-surface p-3.5">
        {source.hasPlanDetails
          ? <SliceLinks shown={selected.ref} standalone>
            <SliceCard isShown slice={selected} standalone view={{ ...source, plan: selected.plan, showsMerged: true, query: "", status: null }} />
          </SliceLinks>
          : <SharedSliceDetail owner={source.project} slice={selected} standalone>
            <EvidenceDetails project={source.project} slice={selected.ref} />
          </SharedSliceDetail>}
      </div>}
  </Screen>;
}
