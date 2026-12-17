import type * as React from "react";
import { OwnerSettingsComprehensiveHub } from "./OwnerSettingsComprehensiveHub";
import { TrainerAccountHub } from "./TrainerAccountHub";
import type { useOwnerSettingsHubPresentation } from "../../../../screens/saas/SettingsScreen";

export function ProfileScreenView({
  model,
}: {
  model: ReturnType<typeof useOwnerSettingsHubPresentation>;
}): React.JSX.Element | null {
  if (model?.props?.isTrainer) {
    return <TrainerAccountHub model={model} />;
  }
  return <OwnerSettingsComprehensiveHub model={model} />;
}

export function InfoRowView(): null {
  return null;
}
