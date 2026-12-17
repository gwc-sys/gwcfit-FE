import type * as React from "react";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { useLogout } from "../../hooks/useAuthActions";
import { usePlanAccessGuard } from "../../hooks/usePlanAccessGuard";
import { getApiErrorMessage } from "../../services/api/client";
import { gymsApi } from "../../services/api/operations";
import { platformPlansApi } from "../../services/api/platformPlans";
import { queryClient } from "../../services/queryClient";
import { useAuthStore } from "../../store/useAuthStore";
import { OwnerPlanActivationScreenView } from "./OwnerPlanActivationScreen.presentation";

export function useOwnerPlanActivationScreenPresentation() {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const guard = usePlanAccessGuard();

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "error" | "info" } | null>(null);

  const gymQuery = useQuery({
    queryKey: ["gyms", "me"],
    queryFn: gymsApi.getMyGym,
    enabled: Boolean(user?.gym_id),
    retry: false,
  });

  const subscriptionQuery = useQuery({
    queryKey: ["owner", "subscription"],
    queryFn: gymsApi.getSubscription,
    enabled: Boolean(user?.gym_id),
    retry: false,
  });

  const publicPlansQuery = useQuery({
    queryKey: ["platform-plans", "public"],
    queryFn: platformPlansApi.listPublic,
    retry: false,
  });

  const plans = publicPlansQuery.data ?? [];
  useEffect(() => {
    if (!selectedPlanId && plans.length > 0) {
      const preferred =
        plans.find((p) => p.name.toLowerCase() === (subscriptionQuery.data?.plan_name ?? "").toLowerCase()) ??
        plans[0];
      setSelectedPlanId(preferred.id);
    }
  }, [plans, selectedPlanId, subscriptionQuery.data?.plan_name]);

  const renewalMutation = useMutation({
    mutationFn: gymsApi.requestSubscriptionRenewal,
    onSuccess: (response) => {
      setNotice({ text: response.message, tone: "success" });
      setPaymentReference("");
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["owner", "subscription"] });
    },
    onError: (err) => {
      setNotice({
        text: getApiErrorMessage(err) || "Could not submit renewal request. Please try again.",
        tone: "error",
      });
    },
  });

  const handleSubmitRenewal = () => {
    if (!selectedPlanId) {
      setNotice({ text: "Select a platform plan to request renewal.", tone: "error" });
      return;
    }
    setNotice(null);
    renewalMutation.mutate({
      platform_plan_id: selectedPlanId,
      payment_reference: paymentReference.trim(),
      note: note.trim(),
    });
  };

  const handleCheckActivation = async () => {
    setNotice(null);
    const unlocked = await guard.checkActivationStatus();
    if (!unlocked) {
      setNotice({
        text: "Your gym platform plan is still awaiting activation. All disabled options will unlock automatically once activated.",
        tone: "info",
      });
    }
  };

  const handleSignOut = () => {
    logout.mutate();
  };

  return {
    kind: "view1" as const,
    props: {
      user,
      gym: gymQuery.data ?? null,
      subscription: subscriptionQuery.data ?? null,
      plans,
      isLoading: subscriptionQuery.isLoading || publicPlansQuery.isLoading,
      isRefreshing: subscriptionQuery.isRefetching || publicPlansQuery.isRefetching,
      onRefresh: () => {
        void gymQuery.refetch();
        void subscriptionQuery.refetch();
        void publicPlansQuery.refetch();
        void guard.checkActivationStatus();
      },
      title: guard.title || "Gym Platform Plan Expired",
      description:
        guard.description ||
        "Only this Plan Activation window is active until your gym platform plan is renewed and reactivated.",
      restrictionReason: guard.reason,
      expiryDateIso: guard.expiryDateIso,
      disabledModules: guard.disabledModules,
      selectedPlanId,
      setSelectedPlanId,
      paymentReference,
      setPaymentReference,
      note,
      setNote,
      notice,
      isSubmitting: renewalMutation.isPending,
      onSubmitRenewal: handleSubmitRenewal,
      isCheckingStatus: guard.isCheckingStatus,
      onCheckActivation: handleCheckActivation,
      isSigningOut: logout.isPending,
      onSignOut: handleSignOut,
    },
  };
}

export function OwnerPlanActivationScreen(
  ...args: Parameters<typeof useOwnerPlanActivationScreenPresentation>
): React.JSX.Element {
  return <OwnerPlanActivationScreenView model={useOwnerPlanActivationScreenPresentation(...args)} />;
}
