import type * as React from "react";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useCallback, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery } from "@tanstack/react-query";

import { authApi } from "../../services/api/auth";
import { gymsApi, trainersApi } from "../../services/api/operations";
import { notificationsApi } from "../../services/api/notifications";
import { membershipCheckoutApi } from "../../services/api/membershipCheckout";
import { platformPlansApi } from "../../services/api/platformPlans";
import { queryClient } from "../../services/queryClient";
import { useChangePassword, useLogout } from "../../hooks/useAuthActions";
import { useMyGym, useUpdateMyGym } from "../../hooks/useOperations";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import type { ChangePasswordPayload, GymProfileChangeRequestPayload } from "../../types/saas";
import { changePasswordSchema } from "../../validation/auth";
import { GymOwnerSettingsScreenView, OwnerSettingsHubView } from "./SettingsScreen.presentation";
import { createSimpleSettingsStyles, createClubSettingsStyles } from "./SettingsScreen.styles";

export function useGymOwnerSettingsScreenPresentation() {
  return { kind: "view1" as const, props: { OwnerSettingsHub } };
}

export function GymOwnerSettingsScreen(...args: Parameters<typeof useGymOwnerSettingsScreenPresentation>): React.JSX.Element {
  return <GymOwnerSettingsScreenView model={useGymOwnerSettingsScreenPresentation(...args)} />;
}

export function useOwnerSettingsHubPresentation() {
  const navigation = useNavigation<any>();
  let route: any = null;
  try {
    route = useRoute<any>();
  } catch {
    route = null;
  }
  const { colors, isDark, setColorScheme, themeMode, setThemeMode } = useAppTheme();
  const styles = useMemo(() => createSimpleSettingsStyles(colors), [colors]);
  const clubStyles = useMemo(() => createClubSettingsStyles(colors), [colors]);
  const logout = useLogout();
  const changePassword = useChangePassword();
  const user = useAuthStore((state) => state.user);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const isTrainer = user?.role === "trainer";
  const isReceptionist = user?.role === "receptionist";
  const canConfigureGym = hasPermission("configure_gym");
  const canManagePayments = hasPermission("manage_payments");

  const gymQuery = useMyGym(Boolean(user?.gym_id));
  const profileChangeRequestsQuery = useQuery({
    queryKey: ["gyms", "profile-change-requests", user?.gym_id],
    queryFn: ({ signal }) => gymsApi.listProfileChangeRequests(signal),
    enabled: Boolean(user?.gym_id) && (canConfigureGym || isReceptionist),
    retry: false,
  });
  const subscriptionQuery = useQuery({
    queryKey: ["owner", "subscription"],
    queryFn: gymsApi.getSubscription,
    enabled: Boolean(user?.gym_id) && canConfigureGym,
    retry: false,
  });
  const securityEventsQuery = useQuery({
    queryKey: ["owner", "security-events", user?.id],
    queryFn: authApi.getSecurityEvents,
    enabled: Boolean(user?.id),
    retry: false,
  });
  const ticketsQuery = useQuery({
    queryKey: ["owner", "support-tickets"],
    queryFn: gymsApi.getSupportTickets,
    enabled: Boolean(user?.gym_id) && canConfigureGym,
    retry: false,
  });
  const notificationPrefsQuery = useQuery({
    queryKey: ["owner", "notification-preferences", user?.id],
    queryFn: notificationsApi.getPreferences,
    enabled: Boolean(user?.id),
    retry: false,
  });
  const checkoutSettingsQuery = useQuery({
    queryKey: ["owner", "checkout-settings"],
    queryFn: membershipCheckoutApi.settings,
    enabled: Boolean(user?.gym_id) && canManagePayments,
    retry: false,
  });
  const publicPlansQuery = useQuery({
    queryKey: ["platform-plans", "public"],
    queryFn: platformPlansApi.listPublic,
    enabled: canConfigureGym,
    retry: false,
  });
  const trainerProfileQuery = useQuery({
    queryKey: ["trainer", "me", user?.id],
    queryFn: trainersApi.me,
    enabled: isTrainer && Boolean(user?.gym_id),
    retry: false,
  });
  const trainerFeedbackQuery = useQuery({
    queryKey: ["trainer", "me", "feedback", user?.id],
    queryFn: trainersApi.myFeedback,
    enabled: isTrainer && Boolean(user?.gym_id),
    retry: false,
  });

  const updateGymMutation = useUpdateMyGym();
  const submitGymProfileRequestMutation = useMutation({
    mutationFn: (payload: GymProfileChangeRequestPayload) =>
      gymsApi.submitProfileChangeRequest(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gyms", "profile-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const approveGymProfileRequestMutation = useMutation({
    mutationFn: ({ requestId, reviewNote }: { requestId: string; reviewNote?: string | null }) =>
      gymsApi.approveProfileChangeRequest(requestId, reviewNote),
    onSuccess: (res) => {
      queryClient.setQueryData(["gyms", "me"], res.gym);
      if (res.gym?.name && user && user.gym_id === res.gym.id && user.gym_name !== res.gym.name) {
        useAuthStore.setState({ user: { ...user, gym_name: res.gym.name } });
      }
      void queryClient.invalidateQueries({ queryKey: ["gyms", "me"] });
      void queryClient.invalidateQueries({ queryKey: ["gyms", "profile-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const rejectGymProfileRequestMutation = useMutation({
    mutationFn: ({ requestId, reviewNote }: { requestId: string; reviewNote?: string | null }) =>
      gymsApi.rejectProfileChangeRequest(requestId, reviewNote),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gyms", "profile-change-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const cancelGymProfileRequestMutation = useMutation({
    mutationFn: (requestId: string) => gymsApi.cancelProfileChangeRequest(requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gyms", "profile-change-requests"] });
    },
  });
  const updateTrainerProfileMutation = useMutation({
    mutationFn: trainersApi.updateMe,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trainer", "me"] });
    },
  });
  const updateProfileMutation = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: (updatedUser) => {
      useAuthStore.setState({ user: updatedUser });
      void queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
  const confirmContactMutation = useMutation({
    mutationFn: authApi.confirmPendingContact,
    onSuccess: (updatedUser) => {
      useAuthStore.setState({ user: updatedUser });
      void queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
  const verifyStepUpMutation = useMutation({
    mutationFn: authApi.verifyStepUp,
  });
  const revokeSessionsMutation = useMutation({
    mutationFn: authApi.revokeOtherSessions,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["owner", "security-events"] });
    },
  });
  const updateNotificationPrefMutation = useMutation({
    mutationFn: notificationsApi.updatePreference,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["owner", "notification-preferences"] });
    },
  });
  const saveCheckoutSettingsMutation = useMutation({
    mutationFn: membershipCheckoutApi.saveSettings,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["owner", "checkout-settings"] });
    },
  });
  const uploadQrMutation = useMutation({
    mutationFn: membershipCheckoutApi.uploadQr,
  });
  const createTicketMutation = useMutation({
    mutationFn: gymsApi.createSupportTicket,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["owner", "support-tickets"] });
    },
  });
  const requestDeletionMutation = useMutation({
    mutationFn: gymsApi.requestDeletion,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gyms", "me"] });
    },
  });

  const { control, handleSubmit, reset, setError, formState: { errors } } = useForm<ChangePasswordPayload>({
    defaultValues: { old_password: "", new_password: "" },
  });
  const resetPasswordForm = useCallback(() => {
    reset({ old_password: "", new_password: "" });
  }, [reset]);
  const submitPasswordChange = handleSubmit((values) => {
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        if (field === "old_password" || field === "new_password") setError(field, { message: issue.message });
      }
      return;
    }
    changePassword.mutate(parsed.data, { onSuccess: () => reset({ old_password: "", new_password: "" }) });
  });

  return {
    kind: "view1" as const,
    props: {
      styles,
      clubStyles,
      navigation,
      route,
      isDark,
      setColorScheme,
      themeMode,
      setThemeMode,
      colors,
      control,
      errors,
      changePassword,
      submitPasswordChange,
      resetPasswordForm,
      logout,
      user,
      isTrainer,
      isReceptionist,
      canConfigureGym,
      canManagePayments,
      gymQuery,
      updateGymMutation,
      profileChangeRequestsQuery,
      submitGymProfileRequestMutation,
      approveGymProfileRequestMutation,
      rejectGymProfileRequestMutation,
      cancelGymProfileRequestMutation,
      trainerProfileQuery,
      trainerFeedbackQuery,
      updateTrainerProfileMutation,
      subscriptionQuery,
      securityEventsQuery,
      ticketsQuery,
      notificationPrefsQuery,
      checkoutSettingsQuery,
      publicPlansQuery,
      updateProfileMutation,
      confirmContactMutation,
      verifyStepUpMutation,
      revokeSessionsMutation,
      updateNotificationPrefMutation,
      saveCheckoutSettingsMutation,
      uploadQrMutation,
      createTicketMutation,
      requestDeletionMutation,
    },
  };
}

function OwnerSettingsHub(...args: Parameters<typeof useOwnerSettingsHubPresentation>): React.JSX.Element {
  return <OwnerSettingsHubView model={useOwnerSettingsHubPresentation(...args)} />;
}
