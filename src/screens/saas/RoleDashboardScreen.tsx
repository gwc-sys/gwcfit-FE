import type * as React from "react";
import { RoleDashboardScreenView } from "./RoleDashboardScreen.presentation";
import { GymAdminDashboardScreen } from "./GymAdminDashboardScreen";
import { GymOwnerDashboardScreen } from "./GymOwnerDashboardScreen";
import { TrainerDashboardScreen } from "./TrainerDashboardScreen";
import { MemberDashboardScreen } from "../member/MemberDashboardScreen";
import { useAuthStore } from "../../store/useAuthStore";

export function useRoleDashboardScreenPresentation() {
  const user = useAuthStore((state) => state.user);

  if (user?.role === "member") {
    return { kind: "view2" as const, props: {  } };
  }

  if (user?.role === "trainer") {
    return { kind: "view3" as const, props: {  } };
  }

  if (user?.role === "gym_owner") {
    return { kind: "view5" as const, props: {  } };
  }

  return { kind: "view4" as const, props: {  } };
}

export function RoleDashboardScreen(...args: Parameters<typeof useRoleDashboardScreenPresentation>): React.JSX.Element {
  return <RoleDashboardScreenView model={useRoleDashboardScreenPresentation(...args)} />;
}
