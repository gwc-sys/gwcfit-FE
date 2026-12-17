import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { memberQueryKeys } from "./useMember";
import { getActiveRateLimitDelayMs } from "../services/api/client";
import { memberApi } from "../services/api/member";
import { gymsApi } from "../services/api/operations";
import { queryClient } from "../services/queryClient";
import { useAuthStore } from "../store/useAuthStore";
import { resolvePlanAccessState, type PlanAccessState } from "../utils/planAccess";

export type PlanAccessGuardResult = PlanAccessState & {
  isCheckingStatus: boolean;
  checkActivationStatus: () => Promise<boolean>;
};

/**
 * Monitors live plan expiry / reactivation state for logged-in Members and Gym Owners.
 * - While expired: polls every 15s and on app foreground so reactivation unlocks automatically.
 * - On unlock: refreshes `/auth/me`, clears restriction state, and invalidates cached queries.
 */
export function usePlanAccessGuard(): PlanAccessGuardResult {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const refreshCurrentUser = useAuthStore((state) => state.refreshCurrentUser);
  const setPlanRestriction = useAuthStore((state) => state.setPlanRestriction);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const isMember = isAuthenticated && user?.role === "member";
  const isOwner = isAuthenticated && user?.role === "gym_owner";
  const isServerRestricted = Boolean(user?.access_restricted);

  const memberMembershipQuery = useQuery({
    queryKey: memberQueryKeys.membership(),
    queryFn: memberApi.getMemberMembership,
    enabled: isMember,
    staleTime: 60_000,
    refetchOnMount: false,
    retry: false,
    refetchInterval: isServerRestricted ? 15_000 : 60_000,
    refetchIntervalInBackground: false,
    refetchOnReconnect: true,
  });

  const ownerSubscriptionQuery = useQuery({
    queryKey: ["owner", "subscription"],
    queryFn: gymsApi.getSubscription,
    enabled: isOwner && Boolean(user?.gym_id),
    staleTime: 60_000,
    refetchOnMount: false,
    retry: false,
    refetchInterval: isServerRestricted ? 15_000 : 60_000,
    refetchIntervalInBackground: false,
    refetchOnReconnect: true,
  });

  const accessState = useMemo(
    () =>
      resolvePlanAccessState({
        user,
        memberMembership: memberMembershipQuery.data ?? null,
        ownerSubscription: ownerSubscriptionQuery.data ?? null,
      }),
    [user, memberMembershipQuery.data, ownerSubscriptionQuery.data],
  );

  // Sync live membership / subscription status back into auth store automatically
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (isMember && memberMembershipQuery.data) {
      if (accessState.isRestricted && (!user.access_restricted || user.restriction_reason !== accessState.reason)) {
        setPlanRestriction(accessState.reason ?? "member_plan_expired", accessState.expiryDateIso);
      } else if (!accessState.isRestricted && user.access_restricted) {
        setPlanRestriction(null, accessState.expiryDateIso);
        void refreshCurrentUser();
      }
    }
  }, [
    isAuthenticated,
    isMember,
    user,
    memberMembershipQuery.data,
    accessState.isRestricted,
    accessState.expiryDateIso,
    setPlanRestriction,
    refreshCurrentUser,
  ]);

  const checkActivationStatus = useCallback(async (): Promise<boolean> => {
    if (!isAuthenticated || !user) return false;
    setIsCheckingStatus(true);
    try {
      const updatedUser = await refreshCurrentUser();
      if (user.role === "member") {
        await memberMembershipQuery.refetch();
      } else if (user.role === "gym_owner") {
        await ownerSubscriptionQuery.refetch();
      }
      const unlocked = Boolean(updatedUser && !updatedUser.access_restricted);
      if (unlocked) {
        void queryClient.invalidateQueries();
      }
      return unlocked;
    } finally {
      setIsCheckingStatus(false);
    }
  }, [isAuthenticated, user, refreshCurrentUser, memberMembershipQuery, ownerSubscriptionQuery]);

  // While locked, periodically re-check `/auth/me` & refresh when returning to foreground
  useEffect(() => {
    if (!isAuthenticated || !accessState.isRestricted) return;

    const timer = setInterval(() => {
      if (getActiveRateLimitDelayMs() > 0) return;
      void refreshCurrentUser();
    }, 15_000);

    const appSub = AppState.addEventListener("change", (next) => {
      if (next === "active" && getActiveRateLimitDelayMs() === 0) {
        void refreshCurrentUser();
        if (isMember) void memberMembershipQuery.refetch();
        if (isOwner) void ownerSubscriptionQuery.refetch();
      }
    });

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible" && getActiveRateLimitDelayMs() === 0) {
        void refreshCurrentUser();
      }
    };
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    return () => {
      clearInterval(timer);
      appSub.remove();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [
    isAuthenticated,
    accessState.isRestricted,
    isMember,
    isOwner,
    refreshCurrentUser,
    memberMembershipQuery,
    ownerSubscriptionQuery,
  ]);

  return {
    ...accessState,
    isCheckingStatus,
    checkActivationStatus,
  };
}
