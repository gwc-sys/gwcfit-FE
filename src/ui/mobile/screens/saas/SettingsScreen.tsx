import type * as React from "react";
import { PulseDashboardLayout } from "../../../../components/dashboard/PulseDashboardLayout";
import { OwnerSettingsComprehensiveHub } from "./OwnerSettingsComprehensiveHub";
import type {
  useGymOwnerSettingsScreenPresentation,
  useOwnerSettingsHubPresentation,
} from "../../../../screens/saas/SettingsScreen";

export function GymOwnerSettingsScreenView({
  model,
}: {
  model: ReturnType<typeof useGymOwnerSettingsScreenPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { OwnerSettingsHub } = model.props;
      return (
        <PulseDashboardLayout activeLabel="Settings" roleLabel="Gym Owner" hideDefaultHeader={true}>
          <OwnerSettingsHub />
        </PulseDashboardLayout>
      );
    }
  }
}

export function OwnerSettingsHubView({
  model,
}: {
  model: ReturnType<typeof useOwnerSettingsHubPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <OwnerSettingsComprehensiveHub model={model} />;
    }
  }
}
