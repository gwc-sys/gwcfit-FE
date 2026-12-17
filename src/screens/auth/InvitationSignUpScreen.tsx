import type * as React from "react";
import { InvitationSignUpScreenView } from "./InvitationSignUpScreen.presentation";
import { createStyles } from "./InvitationSignUpScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AppHeader } from "../../components/AppHeader";
import { FormTextField } from "../../components/FormTextField";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import type { RootStackParamList } from "../../navigation/types";
import { authApi } from "../../services/api/auth";
import { existingMemberOnboardingApi } from "../../services/api/existingMemberOnboarding";
import { getApiErrorMessage } from "../../services/api/client";
import { invitationApi } from "../../services/api/invitations";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, spacing, typography } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";

type Props = NativeStackScreenProps<RootStackParamList, "SignUp">;

const roleLabels: Record<string, string> = {
  gym_owner: "Gym owner",
  trainer: "Trainer",
  receptionist: "Receptionist",
  member: "Member"
};

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function computePlanEndDateIso(startIso: string, durationDays: number): string {
  const parts = startIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return startIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + Math.max(1, durationDays) - 1);
  return toLocalIsoDate(d);
}

export function useInvitationSignUpScreenPresentation({ navigation }: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const setSession = useAuthStore((state) => state.setSession);
  const [token, setToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [gymName, setGymName] = useState("");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Read-only auto-calculated membership validity preview (final start date is set by Gym Owner / Reception on approval)
  const estimatedStartDate = useMemo(() => toLocalIsoDate(new Date()), []);
  const [hasReceipt, setHasReceipt] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [memberNotes, setMemberNotes] = useState("");
  const [receiptScanNotice, setReceiptScanNotice] = useState<string | null>(null);

  const scanReceiptMutation = useMutation({
    mutationFn: (text: string) =>
      existingMemberOnboardingApi.scanReceipt({ invitation_token: token.trim(), ocr_text: text }),
    onSuccess: () => {
      setHasReceipt(true);
      setReceiptScanNotice("Receipt proof attached. Your gym owner or reception will confirm your start date and activate your membership.");
    },
  });

  const validation = useMutation({
    mutationFn: invitationApi.validate,
    onSuccess: (invite) => {
      setFormError(null);
      if (invite.email) setEmail(invite.email);
      if (invite.phone) setPhone(invite.phone);
      if (invite.invited_name) setFullName(invite.invited_name);
      if (invite.role === "member" && invite.plans && invite.plans.length > 0) {
        setSelectedPlanId(invite.plans[0].id);
      }
    }
  });

  const invite = validation.data;
  const selectedPlan = useMemo(
    () => (invite?.plans ?? []).find((p) => p.id === selectedPlanId) ?? invite?.plans?.[0] ?? null,
    [invite?.plans, selectedPlanId],
  );
  const estimatedEndDate = useMemo(
    () => computePlanEndDateIso(estimatedStartDate, selectedPlan?.duration_days ?? 30),
    [estimatedStartDate, selectedPlan?.duration_days],
  );

  const registration = useMutation({
    mutationFn: async () => {
      const currentInvite = validation.data;
      if (!currentInvite) throw new Error("Verify your invitation first.");
      if (currentInvite.role === "member" && currentInvite.plans && currentInvite.plans.length > 0 && !selectedPlanId) {
        throw new Error("Please select a membership plan to continue.");
      }
      if (fullName.trim().length < 2) throw new Error("Enter your full name (at least 2 characters).");
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Enter a valid email address.");
      if (phone.trim().replace(/\D/g, "").length < 8) throw new Error("Enter a valid mobile number (at least 8 digits).");
      if (password.length < 8) throw new Error("Password must be at least 8 characters.");
      if (currentInvite.invitation_type === "existing_member") {
        const res = await existingMemberOnboardingApi.submitClaim({
          invitation_token: token,
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          membership_plan_id: selectedPlan?.id || selectedPlanId || undefined,
          original_join_date: estimatedStartDate,
          claimed_expiry_date: estimatedEndDate,
          amount_paid_cents: selectedPlan?.price_cents ?? 0,
          currency: selectedPlan?.currency ?? "INR",
          has_receipt: hasReceipt,
          receipt_url: receiptUrl || undefined,
          member_notes: memberNotes.trim() || undefined,
        });
        return res.auth;
      }
      if (currentInvite.role === "gym_owner") {
        if (gymName.trim().length < 2) throw new Error("Enter your gym name.");
        return authApi.registerOwner({
          gym_name: gymName,
          full_name: fullName,
          email,
          phone: phone.trim(),
          password,
          invitation_token: token
        });
      }
      return authApi.registerExistingGymUser({
        full_name: fullName,
        email,
        phone: phone.trim(),
        password,
        invitation_token: token,
        membership_plan_id: currentInvite.role === "member" ? (selectedPlan?.id || selectedPlanId || undefined) : undefined
      });
    },
    onSuccess: setSession,
    onError: (error) => setFormError(getApiErrorMessage(error))
  });

  const updateToken = (value: string) => {
    setToken(value);
    validation.reset();
    registration.reset();
    setFormError(null);
    setSelectedPlanId("");
  };

  return {
    kind: "view1" as const,
    props: {
      styles,
      navigation,
      colors,
      token,
      updateToken,
      invite,
      validation,
      roleLabels,
      gymName,
      setGymName,
      fullName,
      setFullName,
      email,
      setEmail,
      phone,
      setPhone,
      selectedPlanId,
      setSelectedPlanId,
      selectedPlan,
      estimatedStartDate,
      estimatedEndDate,
      password,
      setPassword,
      passwordVisible,
      setPasswordVisible,
      formError,
      registration,
      hasReceipt,
      setHasReceipt,
      receiptUrl,
      setReceiptUrl,
      memberNotes,
      setMemberNotes,
      receiptScanNotice,
      setReceiptScanNotice,
      scanReceiptMutation,
    },
  };
}

export function InvitationSignUpScreen(...args: Parameters<typeof useInvitationSignUpScreenPresentation>): React.JSX.Element {
  return <InvitationSignUpScreenView model={useInvitationSignUpScreenPresentation(...args)} />;
}
