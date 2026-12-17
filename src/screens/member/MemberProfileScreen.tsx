import type * as React from "react";
import { MemberProfileScreenView } from "./MemberProfileScreen.presentation";
import { createStyles } from "./MemberProfileScreen.styles";
import { useNavigation } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";

import { FormTextField } from "../../components/FormTextField";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { EmptyState, ErrorState, LoadingSkeleton, ScrollListCard, StatusBadge } from "../../components/member";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import {
  useMemberGoals,
  useMemberMembership,
  useMemberNotifications,
  useMemberProfile,
  useMemberProgress,
  useMemberRewards,
  useMemberTrainer,
  useMemberWorkouts,
  useMemberWorkoutSchedule,
  useTrainerFeedback,
  useUpdateMemberProfile
} from "../../hooks/useMember";
import { useLogout } from "../../hooks/useAuthActions";
import { getApiErrorMessage } from "../../services/api/client";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, spacing, typography } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";
import type { JsonObject } from "../../types/saas";
import { formatDate, initials, memberStatusTone } from "../../utils/formatters";

import { parseExplicitWorkoutGender } from "../../utils/genderWorkoutMedia";

type ProfileForm = {
  phone: string;
  gender: "Male" | "Female" | "";
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  height: string;
  weight: string;
  fitnessGoal: string;
  profilePhoto: string;
};

const blankForm: ProfileForm = {
  phone: "",
  gender: "",
  address: "",
  emergencyName: "",
  emergencyPhone: "",
  height: "",
  weight: "",
  fitnessGoal: "",
  profilePhoto: ""
};

function emergencyValue(contact: JsonObject, key: string) {
  const value = contact[key];
  return typeof value === "string" ? value : "";
}

function numericOrNull(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function useMemberProfileScreenPresentation() {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const profileQuery = useMemberProfile();
  const membershipQuery = useMemberMembership();
  const progressQuery = useMemberProgress();
  const goalsQuery = useMemberGoals();
  const rewardsQuery = useMemberRewards();
  const trainerQuery = useMemberTrainer();
  const trainerFeedbackQuery = useTrainerFeedback();
  const workoutsQuery = useMemberWorkouts();
  const workoutScheduleQuery = useMemberWorkoutSchedule();
  const notificationsQuery = useMemberNotifications(true);
  const user = useAuthStore((state) => state.user);
  const updateProfile = useUpdateMemberProfile();
  const logout = useLogout();
  const profile = profileQuery.data;
  const [form, setForm] = useState<ProfileForm>(blankForm);

  useEffect(() => {
    if (!profile) {
      return;
    }

    setForm({
      phone: profile.phone ?? "",
      gender: parseExplicitWorkoutGender(profile.gender) ?? "",
      address: profile.address ?? "",
      emergencyName: emergencyValue(profile.emergency_contact, "name"),
      emergencyPhone: emergencyValue(profile.emergency_contact, "phone"),
      height: profile.height ? String(profile.height) : "",
      weight: profile.weight ? String(profile.weight) : "",
      fitnessGoal: profile.fitness_goal ?? "",
      profilePhoto: profile.profile_photo ?? ""
    });
  }, [profile]);

  const selectGender = (nextGender: "Male" | "Female") => {
    setForm((current) => ({ ...current, gender: nextGender }));
    return new Promise<boolean>((resolve) =>
      updateProfile.mutate(
        { gender: nextGender },
        { onSuccess: () => resolve(true), onError: () => resolve(false) },
      ),
    );
  };

  const submit = () => {
    return new Promise<boolean>((resolve) => updateProfile.mutate({
      phone: form.phone,
      gender: form.gender || null,
      address: form.address,
      height: numericOrNull(form.height),
      weight: numericOrNull(form.weight),
      fitness_goal: form.fitnessGoal,
      profile_photo: form.profilePhoto,
      emergency_contact: {
        name: form.emergencyName.trim(),
        phone: form.emergencyPhone.trim()
      }
    }, { onSuccess: () => resolve(true), onError: () => resolve(false) }));
  };

  const refreshProfile = () => Promise.all([profileQuery.refetch(), membershipQuery.refetch(), progressQuery.refetch(), goalsQuery.refetch(), rewardsQuery.refetch(), trainerQuery.refetch(), trainerFeedbackQuery.refetch(), workoutsQuery.refetch(), workoutScheduleQuery.refetch()]);
  return { kind: "view1" as const, props: { styles, profileQuery, membershipQuery, membership: membershipQuery.data, progressLogs: progressQuery.data ?? [], goals: goalsQuery.data ?? [], rewards: rewardsQuery.data ?? [], trainer: trainerQuery.data ?? null, trainerFeedback: trainerFeedbackQuery.data ?? null, workouts: workoutsQuery.data ?? [], workoutSchedule: workoutScheduleQuery.data ?? null, unreadNotifications: notificationsQuery.data ?? [], user, refreshProfile, colors, profile, form, setForm, selectGender, updateProfile, submit, navigation, logout } };
}

export function MemberProfileScreen(...args: Parameters<typeof useMemberProfileScreenPresentation>): React.JSX.Element {
  return <MemberProfileScreenView model={useMemberProfileScreenPresentation(...args)} />;
}


