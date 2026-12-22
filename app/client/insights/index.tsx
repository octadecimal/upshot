import { insightsSchema } from "../../shared/insights.ts";
import { useAnswer, useSettingsVersion } from "../data/index.ts";
import { Answered, OpenOnPC, Screen } from "../frame/index.ts";
import { PAGE } from "../page/index.ts";
import { EmptyState } from "../ui/index.ts";
import { LearningResults } from "./learning.tsx";
import { ModelProfiles } from "./models.tsx";
import { RoutingPolicy } from "./policy-card.tsx";

/** How well each model did its work, the rules that choose a model, and the models that Upshot suggests. */
export function InsightsScreen() {
  return <Screen title="Insights">{PAGE.isReceiver
    ? <EmptyState action={<OpenOnPC />} icon="insights" title="Insights are available on the source PC">
      Routing policy, learning and model history stay on the machine that recorded them.
    </EmptyState>
    : <LocalInsights />}</Screen>;
}

function LocalInsights() {
  const answer = useAnswer("/api/insights", insightsSchema, useSettingsVersion());
  return (
      <Answered answer={answer} title="The insights">
        {({ learning, policy, profiles }) => (
          <div className="grid items-start gap-3.5 min-[1041px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <LearningResults learning={learning} />
            <div className="flex flex-col gap-3.5">
              <RoutingPolicy policy={policy} />
              <ModelProfiles profiles={profiles} />
            </div>
          </div>
        )}
      </Answered>
  );
}
