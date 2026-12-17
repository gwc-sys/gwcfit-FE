import type * as React from "react";
import { OwnerSettingsWebHub } from "./OwnerSettingsWebHub";
import { TrainerAccountWebHub } from "./TrainerAccountWebHub";
import type { useOwnerSettingsHubPresentation } from "../../../../screens/saas/SettingsScreen";

export function ProfileScreenView({
  model,
}: {
  model: ReturnType<typeof useOwnerSettingsHubPresentation>;
}): React.JSX.Element | null {
  if (model?.props?.isTrainer) {
    return <TrainerAccountWebHub model={model} />;
  }
  return <OwnerSettingsWebHub model={model} />;
}

export function InfoRowView(): null {
  return null;
}
