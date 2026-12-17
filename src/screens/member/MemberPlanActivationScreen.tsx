import type * as React from "react";
import { useState } from "react";

import { useLogout } from "../../hooks/useAuthActions";
import { usePlanAccessGuard } from "../../hooks/usePlanAccessGuard";
import { useAuthStore } from "../../store/useAuthStore";
import { MemberMembershipScreen } from "./MemberMembershipScreen";
import { MemberPlanActivationScreenView } from "./MemberPlanActivationScreen.presentation";

export function useMemberPlanActivationScreenPresentation() {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const guard = usePlanAccessGuard();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isPendingApproval = guard.reason === "member_pending_approval";

  const handleCheckActivation = async () => {
    setStatusMessage(null);
    const unlocked = await guard.checkActivationStatus();
    if (!unlocked) {
      setStatusMessage(
        isPendingApproval
          ? "Your account is still awaiting payment verification and approval from your gym owner or reception. All disabled features will unlock automatically once approved."
          : "Your membership is still expired. Once your gym confirms renewal, all disabled options will unlock automatically.",
      );
    }
  };

  const handleSignOut = () => {
    logout.mutate();
  };

  return {
    kind: "view1" as const,
    props: {
      user,
      isPendingApproval,
      title: guard.title || (isPendingApproval ? "Account Pending Activation" : "Membership Plan Expired"),
      description:
        guard.description ||
        (isPendingApproval
          ? "All other features are locked until your payment is verified and approved by the gym owner or reception."
          : "All other features are disabled until your gym membership is reactivated or renewed."),
      expiryDateIso: guard.expiryDateIso,
      disabledModules: guard.disabledModules,
      isCheckingStatus: guard.isCheckingStatus,
      statusMessage,
      onCheckActivation: handleCheckActivation,
      onSignOut: handleSignOut,
      isSigningOut: logout.isPending,
      MembershipContent: MemberMembershipScreen,
    },
  };
}

export function MemberPlanActivationScreen(
  ...args: Parameters<typeof useMemberPlanActivationScreenPresentation>
): React.JSX.Element {
  return <MemberPlanActivationScreenView model={useMemberPlanActivationScreenPresentation(...args)} />;
}
