import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import type * as React from "react";
import {
  Image,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { positiveNumberError } from "../../components/member/formValidation";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";
import { getApiErrorMessage } from "../../../../services/api/client";
import { requestLogoutConfirmation } from "../../../../utils/logoutConfirmation";
import type { useMemberProfileScreenPresentation } from "../../../../screens/member/MemberProfileScreen";

function getInitials(name?: string | null, fallback = "GR"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function getBmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Normal";
  if (bmi < 30) return "Overweight";
  return "Obese";
}

export function MemberProfileScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberProfileScreenPresentation> | any;
}): React.ReactNode {
  const { width, height } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberProfileStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;
  const [autoRenew, setAutoRenew] = useState(true);
  const [editing, setEditing] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [validationError, setValidationError] = useState<string | undefined>();

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const props = model.props as any;
  const profileQuery = props.profileQuery;
  const membershipQuery = props.membershipQuery;
  const refreshProfile = props.refreshProfile;
  const profile = props.profile ?? profileQuery?.data;
  const membership = props.membership ?? membershipQuery?.data;
  const progressLogs = props.progressLogs ?? [];
  const goals = props.goals ?? [];
  const rewards = props.rewards ?? [];
  const trainer = props.trainer;
  const trainerFeedback = props.trainerFeedback;
  const workouts = Array.isArray(props.workouts) ? props.workouts : [];
  const workoutSchedule = props.workoutSchedule ?? null;
  const unreadNotifications = props.unreadNotifications ?? [];
  const user = props.user;
  const form = props.form;
  const setForm = props.setForm;
  const selectGender = props.selectGender;
  const updateProfile = props.updateProfile;
  const submit = props.submit;
  const navigation = props.navigation;

  const rawGender = String(form?.gender || profile?.gender || "").trim().toLowerCase();
  const activeGender: "Male" | "Female" | null =
    rawGender === "female" || rawGender === "f" || rawGender.startsWith("female")
      ? "Female"
      : rawGender === "male" || rawGender === "m" || rawGender.startsWith("male")
        ? "Male"
        : null;

  const isRefreshing = Boolean(
    profileQuery?.isRefetching || membershipQuery?.isRefetching,
  );

  const memberName =
    profile?.member_name ?? user?.full_name ?? "Member";
  const userInitials = getInitials(memberName, "MB");
  const email = profile?.email ?? user?.email ?? "Not provided";
  const gymName =
    profile?.gym_name ??
    membership?.gym_name ??
    user?.gym_name ??
    "PulseFit Workspace";
  const fitnessGoal =
    profile?.fitness_goal ||
    goals?.[0]?.goal_name ||
    "General Fitness";
  const isActive = (
    profile?.membership_status ??
    membership?.status ??
    "active"
  )
    .toLowerCase()
    .includes("active");

  // Measurements & Vitals (real data from latest progress log or profile)
  const latestLog = Array.isArray(progressLogs) ? progressLogs[0] : null;
  const weightVal: number | null =
    typeof latestLog?.weight === "number" && latestLog.weight > 0
      ? latestLog.weight
      : typeof profile?.weight === "number" && profile.weight > 0
        ? profile.weight
        : null;
  const activeWeightGoal = Array.isArray(goals)
    ? goals.find(
        (g: any) => typeof g?.target_weight === "number" && g.target_weight > 0,
      )?.target_weight
    : null;
  const targetWeightVal: number | null =
    typeof activeWeightGoal === "number"
      ? activeWeightGoal
      : typeof latestLog?.target_weight === "number" && latestLog.target_weight > 0
        ? latestLog.target_weight
        : null;

  const heightVal: number | null =
    typeof profile?.height === "number" && profile.height > 0
      ? Math.round(profile.height)
      : null;

  const calculatedBmi: number | null =
    typeof latestLog?.bmi === "number" && latestLog.bmi > 0
      ? latestLog.bmi
      : typeof profile?.bmi === "number" && profile.bmi > 0
        ? profile.bmi
        : weightVal && heightVal
          ? Number((weightVal / Math.pow(heightVal / 100, 2)).toFixed(1))
          : null;
  const bmiCategory = calculatedBmi ? getBmiCategory(calculatedBmi) : "Unrecorded";

  // Membership & Plan
  const rawPlanName =
    membership?.membership_plan_name ??
    profile?.membership_plan_name ??
    null;
  const planDuration = membership?.plan_duration_days;
  const planTitle = rawPlanName
    ? planDuration
      ? `${rawPlanName} (${planDuration} Days)`
      : rawPlanName
    : "No Active Plan";
  const priceRupees: number | null =
    typeof membership?.plan_price_cents === "number" &&
    membership.plan_price_cents > 0
      ? Math.round(membership.plan_price_cents / 100)
      : null;
  const daysRemaining: number | null =
    typeof membership?.days_remaining === "number"
      ? Math.max(0, membership.days_remaining)
      : null;

  // Activity Awards
  const badgesCount = Array.isArray(rewards) ? rewards.length : 0;

  // Trainer info for Preferences & Support
  const rawTrainerName =
    trainer?.trainer_name ?? profile?.trainer_name ?? null;
  const trainerDisplay = rawTrainerName
    ? rawTrainerName.startsWith("Trainer")
      ? rawTrainerName
      : `Trainer ${rawTrainerName}`
    : null;
  const trainerRating =
    typeof trainerFeedback?.rating === "number" && trainerFeedback.rating > 0
      ? trainerFeedback.rating.toFixed(1)
      : null;

  const unreadCount = Array.isArray(unreadNotifications)
    ? unreadNotifications.length
    : 0;

  // Active Workout Plan (Trainer-assigned or Default Weekly Rotation)
  const hasWorkoutSection = Boolean(
    workoutSchedule || workouts.length > 0 || profile?.active_workout_program_name,
  );
  const workoutSourceIsDefault =
    workoutSchedule?.source === "default" ||
    profile?.workout_source === "default" ||
    (workouts.length > 0 && workouts.every((w: any) => Boolean(w?.is_default_plan || w?.workout_source === "default")));
  const workoutSourceIsHybrid =
    workoutSchedule?.source === "hybrid" || profile?.workout_source === "hybrid";
  const workoutProgramTitle =
    workoutSchedule?.active_program_name ??
    profile?.active_workout_program_name ??
    workouts[0]?.program_name ??
    workouts[0]?.workout_plan_name ??
    null;
  const todayWorkoutTitle =
    workoutSchedule?.today_workout_title ??
    profile?.today_workout_title ??
    workouts.find((w: any) => w?.is_assigned_today)?.workout_plan_name ??
    workouts[0]?.workout_plan_name ??
    null;
  const workoutRepeatRule =
    workoutSchedule?.repeat_rule ??
    profile?.weekly_workout_repeat_rule ??
    workouts[0]?.repeat_summary ??
    null;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.contentContainer,
          {
            paddingHorizontal: vp.horizontalPadding,
            paddingBottom: vp.safeBottomPadding + 84,
            gap: vp.gridGap + 2,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void refreshProfile?.();
            }}
            tintColor={palette.accent}
          />
        }
      >
        {/* Top Header Row */}
        <View style={styles.topHeaderRow}>
          <View style={styles.topHeaderBrand}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "tinted", shape: "circle", interactive: true }
                : {})}
              style={{ borderRadius: 999 }}
            >
              <View
                style={[
                  styles.brandLogoBadge,
                  GlassSurface !== View && { backgroundColor: "transparent", borderWidth: 0 },
                ]}
              >
                <Image
                  source={require("../../../../../assets/images/pulsefit-logo.png")}
                  style={styles.brandLogoImage}
                  resizeMode="contain"
                  accessibilityLabel="PulseFit logo"
                />
              </View>
            </GlassSurface>
            <Text style={styles.topKicker} numberOfLines={1}>MEMBER OVERVIEW & SETTINGS</Text>
          </View>
          <View style={styles.topHeaderActions}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "regular", shape: "circle", interactive: true }
                : {})}
              style={{ borderRadius: 999 }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                onPress={() => navigation?.navigate?.("MemberNotifications")}
                style={styles.bellButton}
              >
                <Ionicons name="notifications-outline" size={20} color={palette.textPrimary} />
                {unreadCount > 0 ? <View style={styles.bellBadgeDot} /> : null}
              </Pressable>
            </GlassSurface>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Member Profile"
              onPress={() => navigation?.navigate?.("MemberProfileHome")}
              style={styles.avatarCircle}
            >
              <Text style={styles.avatarInitials}>{userInitials}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.headerDivider} />

        {/* Hero Row */}
        <View style={styles.heroRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroKicker} numberOfLines={1}>MEMBER HUB</Text>
            <Text style={[styles.heroTitle, { fontSize: vp.heroTitleSize }]} numberOfLines={1}>Profile</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? "Cancel editing profile" : "Edit profile"}
            onPress={() => {
              setSavedBanner(false);
              setValidationError(undefined);
              setEditing((prev) => !prev);
            }}
            style={styles.editButton}
          >
            <Text style={styles.editButtonText}>
              {editing ? "Done" : "Edit"}
            </Text>
          </Pressable>
        </View>

        {/* Member Identity Card */}
        <View style={[styles.identityCard, { padding: vp.cardPadding }]}>
          <View style={styles.identityAvatarSquare}>
            <Text style={styles.identityAvatarText}>{userInitials}</Text>
          </View>

          <View style={styles.identityInfoCol}>
            <View style={styles.identityNameRow}>
              <Text style={styles.identityName} numberOfLines={1}>
                {memberName}
              </Text>
              <View style={styles.activeStatusPill}>
                <Text style={styles.activeStatusPillText}>
                  {isActive ? "Active" : "Member"}
                </Text>
              </View>
            </View>
            <Text style={styles.identityEmail} numberOfLines={1}>
              {email}
            </Text>
            <Text style={styles.identityMeta} numberOfLines={1}>
              {`${gymName} • Goal: ${fitnessGoal}`}
            </Text>
          </View>
        </View>

        {/* Inline Edit Drawer when Edit is toggled */}
        {editing && form && setForm ? (
          <View style={styles.editFormCard}>
            <Text style={styles.editFormTitle}>Edit Personal Details</Text>
            <View style={styles.editFieldGroup}>
              <Text style={styles.editFieldLabel}>Gender (Workout Guides)</Text>
              <View style={styles.genderToggleRow}>
                {(["Male", "Female"] as const).map((option) => {
                  const selected = activeGender === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={`Set gender to ${option}`}
                      accessibilityState={{ selected }}
                      onPress={() =>
                        setForm((cur: any) => ({ ...cur, gender: option }))
                      }
                      style={[
                        styles.genderOptionBtn,
                        selected &&
                          (option === "Female"
                            ? styles.genderOptionBtnFemaleActive
                            : styles.genderOptionBtnMaleActive),
                      ]}
                    >
                      <Ionicons
                        name={option === "Female" ? "female-outline" : "male-outline"}
                        size={16}
                        color={
                          selected
                            ? "#FFFFFF"
                            : option === "Female"
                              ? "#E91E63"
                              : "#007AFF"
                        }
                      />
                      <Text
                        style={[
                          styles.genderOptionText,
                          selected && styles.genderOptionTextActive,
                        ]}
                      >
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.editFieldGroup}>
              <Text style={styles.editFieldLabel}>Phone</Text>
              <TextInput
                value={form.phone}
                onChangeText={(v) =>
                  setForm((cur: any) => ({ ...cur, phone: v }))
                }
                placeholder="Phone number"
                placeholderTextColor={palette.textTertiary}
                keyboardType="phone-pad"
                style={styles.editInput}
              />
            </View>
            <View style={styles.editRowDuo}>
              <View style={[styles.editFieldGroup, { flex: 1 }]}>
                <Text style={styles.editFieldLabel}>Weight (kg)</Text>
                <TextInput
                  value={form.weight}
                  onChangeText={(v) =>
                    setForm((cur: any) => ({ ...cur, weight: v }))
                  }
                  placeholder="62.0"
                  placeholderTextColor={palette.textTertiary}
                  keyboardType="decimal-pad"
                  style={styles.editInput}
                />
              </View>
              <View style={[styles.editFieldGroup, { flex: 1 }]}>
                <Text style={styles.editFieldLabel}>Height (cm)</Text>
                <TextInput
                  value={form.height}
                  onChangeText={(v) =>
                    setForm((cur: any) => ({ ...cur, height: v }))
                  }
                  placeholder="165"
                  placeholderTextColor={palette.textTertiary}
                  keyboardType="decimal-pad"
                  style={styles.editInput}
                />
              </View>
            </View>
            <View style={styles.editFieldGroup}>
              <Text style={styles.editFieldLabel}>Fitness Goal</Text>
              <TextInput
                value={form.fitnessGoal}
                onChangeText={(v) =>
                  setForm((cur: any) => ({ ...cur, fitnessGoal: v }))
                }
                placeholder="Stay Fit"
                placeholderTextColor={palette.textTertiary}
                style={styles.editInput}
              />
            </View>
            <NoticeBanner message={validationError ?? null} tone="error" />
            <NoticeBanner
              message={
                updateProfile?.error
                  ? getApiErrorMessage(updateProfile.error)
                  : null
              }
              tone="error"
            />
            <PrimaryButton
              title="Save Changes"
              loading={Boolean(updateProfile?.isPending)}
              onPress={async () => {
                const err =
                  positiveNumberError(form.height, "Height") ??
                  positiveNumberError(form.weight, "Weight");
                setValidationError(err);
                if (!err && !updateProfile?.isPending && (await submit?.())) {
                  Keyboard.dismiss();
                  setEditing(false);
                  setSavedBanner(true);
                }
              }}
            />
          </View>
        ) : null}

        {savedBanner ? (
          <NoticeBanner message="Profile updated." tone="success" />
        ) : null}

        {/* MEASUREMENTS & VITALS */}
        <Text style={styles.sectionHeaderLabel}>MEASUREMENTS & VITALS</Text>
        <View style={styles.listCard}>
          {/* Weight Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Weight details"
            onPress={() => navigation?.navigate?.("MemberProgress")}
            style={styles.vitalRow}
          >
            <View style={styles.vitalLeft}>
              <Ionicons name="scale-outline" size={18} color="#E91E63" />
              <Text style={styles.vitalLabel}>Weight</Text>
            </View>
            <View style={styles.vitalRight}>
              <Text style={styles.vitalValueStrong}>
                {weightVal !== null ? `${Number(weightVal).toFixed(1)} kg` : "--"}
              </Text>
              {targetWeightVal !== null ? (
                <Text style={styles.vitalTargetText}>
                  {`(Target: ${Number(targetWeightVal).toFixed(1)} kg)`}
                </Text>
              ) : null}
            </View>
          </Pressable>

          <View style={styles.rowDivider} />

          {/* BMI Index Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="BMI Index details"
            onPress={() => navigation?.navigate?.("MemberProgress")}
            style={styles.vitalRow}
          >
            <View style={styles.vitalLeft}>
              <Ionicons name="pulse-outline" size={18} color="#34C759" />
              <Text style={styles.vitalLabel}>BMI Index</Text>
            </View>
            <View style={styles.vitalRight}>
              <Text style={styles.vitalValueStrong}>
                {calculatedBmi !== null ? Number(calculatedBmi).toFixed(1) : "--"}
              </Text>
              <View style={styles.normalBmiBadge}>
                <Text style={styles.normalBmiBadgeText}>{bmiCategory}</Text>
              </View>
            </View>
          </Pressable>

          <View style={styles.rowDivider} />

          {/* Height Row */}
          <View style={styles.vitalRow}>
            <View style={styles.vitalLeft}>
              <Ionicons name="resize-outline" size={18} color="#007AFF" />
              <Text style={styles.vitalLabel}>Height</Text>
            </View>
            <View style={styles.vitalRight}>
              <Text style={styles.vitalValueStrong}>
                {heightVal !== null ? `${heightVal} cm` : "--"}
              </Text>
            </View>
          </View>

          <View style={styles.rowDivider} />

          {/* Gender Row — Personalizes Male / Female Workout Images & SVGs */}
          <View style={styles.vitalRow}>
            <View style={styles.vitalLeft}>
              <Ionicons
                name={activeGender === "Female" ? "female-outline" : "male-outline"}
                size={18}
                color={activeGender === "Female" ? "#E91E63" : "#007AFF"}
              />
              <View style={{ gap: 1 }}>
                <Text style={styles.vitalLabel}>Gender</Text>
                <Text style={styles.vitalTargetText}>Workout visuals</Text>
              </View>
            </View>
            <View style={styles.genderQuickRow}>
              {(["Male", "Female"] as const).map((option) => {
                const selected = activeGender === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${option} workout visuals`}
                    accessibilityState={{ selected }}
                    disabled={Boolean(updateProfile?.isPending)}
                    onPress={async () => {
                      if (typeof selectGender === "function") {
                        const ok = await selectGender(option);
                        if (ok) setSavedBanner(true);
                      } else if (typeof setForm === "function") {
                        setForm((cur: any) => ({ ...cur, gender: option }));
                      }
                    }}
                    style={styles.genderPillHit}
                  >
                    <View
                      style={[
                        styles.genderQuickPill,
                        selected &&
                          (option === "Female"
                            ? styles.genderQuickPillFemaleActive
                            : styles.genderQuickPillMaleActive),
                      ]}
                    >
                      <Ionicons
                        name={option === "Female" ? "female-outline" : "male-outline"}
                        size={13}
                        color={
                          selected
                            ? "#FFFFFF"
                            : option === "Female"
                              ? "#E91E63"
                              : "#007AFF"
                        }
                      />
                      <Text
                        style={[
                          styles.genderQuickPillText,
                          selected && styles.genderQuickPillTextActive,
                        ]}
                      >
                        {option}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* MEMBERSHIP & PLAN */}
        <Text style={styles.sectionHeaderLabel}>MEMBERSHIP & PLAN</Text>
        <View style={styles.membershipCard}>
          <View style={styles.membershipTopRow}>
            <View style={styles.membershipTextCol}>
              <Text style={styles.membershipPlanName}>{planTitle}</Text>
              <Text style={styles.membershipPlanSub}>
                {priceRupees !== null && daysRemaining !== null
                  ? `₹${priceRupees.toLocaleString("en-IN")} / mo • ${daysRemaining} Days Remaining`
                  : daysRemaining !== null
                    ? `${daysRemaining} Days Remaining`
                    : isActive
                      ? "Active Membership"
                      : "Upgrade to access all gym facilities"}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Upgrade Membership Plan"
              onPress={() => navigation?.navigate?.("MemberMembership")}
              style={styles.upgradeBtn}
            >
              <Text style={styles.upgradeBtnText}>Upgrade</Text>
            </Pressable>
          </View>

          <View style={styles.rowDivider} />

          <View style={styles.autoRenewRow}>
            <Text style={styles.autoRenewLabel}>Auto-Renew Subscription</Text>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: autoRenew }}
              accessibilityLabel="Auto-Renew Subscription"
              onPress={() => setAutoRenew((prev) => !prev)}
              style={[
                styles.toggleTrack,
                autoRenew ? styles.toggleTrackActive : styles.toggleTrackInactive,
              ]}
            >
              <View
                style={[
                  styles.toggleThumb,
                  autoRenew
                    ? styles.toggleThumbActive
                    : styles.toggleThumbInactive,
                ]}
              />
            </Pressable>
          </View>
        </View>

        {/* WORKOUT PLAN (DEFAULT WEEKLY OR TRAINER ASSIGNED) */}
        {hasWorkoutSection && workoutProgramTitle ? (
          <>
            <Text style={styles.sectionHeaderLabel}>
              {workoutSourceIsDefault
                ? "DEFAULT WORKOUT PLAN"
                : workoutSourceIsHybrid
                  ? "WEEKLY WORKOUT PLAN"
                  : "TRAINING PLAN"}
            </Text>
            <View style={styles.workoutProfileCard}>
              <View style={styles.workoutProfileTop}>
                <View style={styles.workoutProfileBadgeRow}>
                  <View
                    style={[
                      styles.workoutProfileBadge,
                      workoutSourceIsDefault
                        ? styles.workoutProfileBadgeDefault
                        : styles.workoutProfileBadgeTrainer,
                    ]}
                  >
                    <Ionicons
                      name={workoutSourceIsDefault ? "repeat-outline" : "barbell-outline"}
                      size={12}
                      color={workoutSourceIsDefault ? "#007AFF" : "#34C759"}
                    />
                    <Text
                      style={[
                        styles.workoutProfileBadgeText,
                        { color: workoutSourceIsDefault ? "#007AFF" : "#34C759" },
                      ]}
                    >
                      {workoutSourceIsDefault
                        ? "Default Plan"
                        : workoutSourceIsHybrid
                          ? "Assigned + Default"
                          : "Trainer Assigned"}
                    </Text>
                  </View>
                  {workoutSchedule ? (
                    <Text style={styles.workoutProfileCountText}>
                      {`${workoutSchedule.completed_sessions_this_week}/${workoutSchedule.total_sessions_per_week} this week`}
                    </Text>
                  ) : null}
                </View>

                <Text style={styles.workoutProfileTitle}>{workoutProgramTitle}</Text>
                {todayWorkoutTitle ? (
                  <Text style={styles.workoutProfileToday} numberOfLines={1}>
                    {`Today: ${todayWorkoutTitle}`}
                  </Text>
                ) : null}
                {Array.isArray(workoutSchedule?.upcoming_days) &&
                workoutSchedule.upcoming_days.some((d: any) => !d.is_today && !d.is_rest_day) ? (() => {
                  const nextSlot = workoutSchedule.upcoming_days.find(
                    (d: any) => !d.is_today && !d.is_rest_day,
                  );
                  if (!nextSlot) return null;
                  return (
                    <Text style={styles.workoutProfileRepeat} numberOfLines={1}>
                      {`Next (${nextSlot.relative_label ?? nextSlot.date_label}): ${nextSlot.workout_title} • ${
                        nextSlot.source === "trainer" ? "Trainer" : "Default"
                      }`}
                    </Text>
                  );
                })() : null}
                {workoutRepeatRule ? (
                  <Text style={styles.workoutProfileRepeat} numberOfLines={2}>
                    {workoutRepeatRule}
                  </Text>
                ) : null}
              </View>

              {Array.isArray(workoutSchedule?.weekly_schedule) &&
              workoutSchedule.weekly_schedule.length > 0 ? (
                <View style={styles.workoutMiniWeekRow}>
                  {workoutSchedule.weekly_schedule.map((slot: any) => (
                    <View
                      key={slot.day}
                      style={[
                        styles.workoutMiniDayPill,
                        slot.is_today && styles.workoutMiniDayPillToday,
                        slot.completed_this_week && styles.workoutMiniDayPillDone,
                      ]}
                    >
                      <Text
                        style={[
                          styles.workoutMiniDayText,
                          slot.is_today && styles.workoutMiniDayTextToday,
                          slot.completed_this_week && styles.workoutMiniDayTextDone,
                        ]}
                      >
                        {slot.short_day}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Workout Plan"
                onPress={() => navigation?.navigate?.("MemberWorkout", { tab: "plans" })}
                style={styles.workoutProfileCta}
              >
                <Ionicons name="barbell-outline" size={15} color="#FFFFFF" />
                <Text style={styles.workoutProfileCtaText}>
                  {workoutSourceIsDefault ? "View Default Workouts" : "Open Workout Plan"}
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}

        {/* ACTIVITY AWARDS */}
        <View style={styles.awardsHeaderRow}>
          <Text style={styles.sectionHeaderLabelInline}>ACTIVITY AWARDS</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View ${badgesCount} Badges`}
            onPress={() => navigation?.navigate?.("MemberRewards")}
          >
            <Text style={styles.viewBadgesLink}>
              {badgesCount > 0 ? `View ${badgesCount} Badges` : "View Rewards"}
            </Text>
          </Pressable>
        </View>

        {rewards.length > 0 ? (
          <View style={styles.awardsOuterCard}>
            {rewards.slice(0, 3).map((reward: any, idx: number) => {
              const colorsList = [
                ["#E91E63", "#E91E63"],
                ["#007AFF", "#007AFF"],
                ["#E91E63", "#E91E63"],
              ];
              const iconsList: any = ["star", "barbell", "flame"];
              const pair = colorsList[idx % colorsList.length];
              const icon = iconsList[idx % iconsList.length];
              return (
                <Pressable
                  key={reward.reward_uuid || `reward-${idx}`}
                  accessibilityRole="button"
                  onPress={() => navigation?.navigate?.("MemberRewards")}
                  style={styles.awardTile}
                >
                  <LinearGradient
                    colors={pair as [string, string]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.awardCircle}
                  >
                    <Ionicons name={icon} size={22} color={idx === 0 ? "#1C1C1E" : "#FFFFFF"} />
                  </LinearGradient>
                  <Text style={styles.awardTileTitle} numberOfLines={1}>
                    {reward.title || "Reward"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation?.navigate?.("MemberRewards")}
            style={styles.emptyAwardsCard}
          >
            <Ionicons name="trophy-outline" size={20} color={palette.textSecondary} />
            <Text style={styles.emptyAwardsText}>
              No badges unlocked yet. Complete workouts to earn activity awards!
            </Text>
          </Pressable>
        )}

        {/* SYSTEM & SETTINGS (Matches Reference Image 1 & 4) */}
        <Text style={styles.sectionHeaderLabel}>SYSTEM & SETTINGS</Text>
        <View style={styles.listCard}>
          {/* Settings Row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => navigation?.navigate?.("MemberSettings")}
            style={styles.systemRow}
          >
            <View style={styles.systemRowLeft}>
              <View style={[styles.systemIconCircle, { backgroundColor: palette.accentSoft }]}>
                <Ionicons name="settings-outline" size={18} color="#E91E63" />
              </View>
              <View style={styles.systemRowInfo}>
                <View style={styles.systemTitleRow}>
                  <Text style={styles.systemTitle}>Settings</Text>
                  <View style={styles.systemBadge}>
                    <Text style={styles.systemBadgeText}>PulseFit v3.4</Text>
                  </View>
                </View>
                <Text style={styles.systemSubtitle}>
                  Preferences, Appearance, Security
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color={palette.textTertiary} />
          </Pressable>

          <View style={styles.rowDivider} />

          {/* Rate Trainer */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={trainerDisplay ? `Rate ${trainerDisplay}` : "Trainer Feedback"}
            onPress={() => navigation?.navigate?.("MemberTrainer")}
            style={styles.systemRow}
          >
            <View style={styles.systemRowLeft}>
              <View style={[styles.systemIconCircle, { backgroundColor: palette.accentSoft }]}>
                <Ionicons name="chatbubble-outline" size={18} color="#E91E63" />
              </View>
              <View style={styles.systemRowInfo}>
                <Text style={styles.systemTitle}>
                  {trainerDisplay
                    ? `Rate ${trainerDisplay}${trainerRating ? ` (${trainerRating} ★)` : ""}`
                    : "Trainer Feedback (No trainer assigned)"}
                </Text>
                <Text style={styles.systemSubtitle}>
                  {trainerRating ? `${trainerRating} ★ Fair • Coach Feedback` : "2.0 ★ Fair • Coach Feedback"}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color={palette.textTertiary} />
          </Pressable>

          <View style={styles.rowDivider} />

          {/* Help & Support */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Support & Help FAQ"
            onPress={() => navigation?.navigate?.("MemberSupport")}
            style={styles.systemRow}
          >
            <View style={styles.systemRowLeft}>
              <View style={[styles.systemIconCircle, { backgroundColor: palette.surfaceInset }]}>
                <Ionicons name="help-circle-outline" size={19} color={palette.link} />
              </View>
              <View style={styles.systemRowInfo}>
                <Text style={styles.systemTitle}>Help & Support</Text>
                <Text style={styles.systemSubtitle}>
                  FAQs, Gym Desk & Assistance
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color={palette.textTertiary} />
          </Pressable>
        </View>

        {/* Log Out Button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Log Out of ${gymName}`}
          onPress={() => {
            requestLogoutConfirmation(() => props.logout?.mutate?.());
          }}
          style={styles.logoutButton}
        >
          <Ionicons name="log-out-outline" size={19} color={palette.error} />
          <Text style={styles.logoutButtonText}>{`Log Out of ${gymName}`}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const cachedProfileStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberProfileStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedProfileStyles[key]) {
    cachedProfileStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedProfileStyles[key]!;
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: p.background,
  },
  scroll: {
    flex: 1,
    backgroundColor: p.background,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 112,
    gap: 14,
  },
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  topHeaderBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  brandLogoBadge: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "rgba(233, 30, 99, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(233, 30, 99, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandLogoImage: {
    width: 28,
    height: 28,
  },
  topKicker: {
    color: p.accent,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
    flexShrink: 1,
  },
  topHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bellButton: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  settingsHeaderButton: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadgeDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: p.accent,
    borderWidth: 1.5,
    borderColor: p.background,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: p.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: p.border,
  },
  avatarInitials: {
    color: p.white,
    fontSize: 14,
    fontWeight: "700",
  },
  headerDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: p.hairline,
    marginHorizontal: -16,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  heroKicker: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  heroTitle: {
    color: p.textPrimary,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.7,
  },
  editButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  editButtonText: {
    color: p.accent,
    fontSize: 15,
    fontWeight: "600",
  },
  identityCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 18,
    gap: 14,
  },
  identityAvatarSquare: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: p.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  identityAvatarText: {
    color: p.white,
    fontSize: 20,
    fontWeight: "700",
  },
  identityInfoCol: {
    flex: 1,
    gap: 3,
  },
  identityNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  identityName: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  activeStatusPill: {
    backgroundColor: p.successSoft,
    borderColor: p.successBorder,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  activeStatusPillText: {
    color: p.success,
    fontSize: 10.5,
    fontWeight: "700",
  },
  identityEmail: {
    color: p.textSecondary,
    fontSize: 13.5,
    fontWeight: "500",
  },
  identityMeta: {
    color: p.textTertiary,
    fontSize: 12,
    fontWeight: "500",
  },
  editFormCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    gap: 12,
  },
  editFormTitle: {
    color: p.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  editRowDuo: {
    flexDirection: "row",
    gap: 10,
  },
  editFieldGroup: {
    gap: 5,
  },
  editFieldLabel: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  editInput: {
    backgroundColor: p.surfaceInset,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: p.textPrimary,
    fontSize: 15,
  },
  genderToggleRow: {
    flexDirection: "row",
    gap: 10,
  },
  genderOptionBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceInset,
    paddingHorizontal: 12,
  },
  genderOptionBtnMaleActive: {
    backgroundColor: "#007AFF",
    borderColor: "#007AFF",
  },
  genderOptionBtnFemaleActive: {
    backgroundColor: "#E91E63",
    borderColor: "#E91E63",
  },
  genderOptionText: {
    color: p.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  genderOptionTextActive: {
    color: "#FFFFFF",
  },
  genderQuickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  genderPillHit: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  genderQuickPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceInset,
  },
  genderQuickPillMaleActive: {
    backgroundColor: "#007AFF",
    borderColor: "#007AFF",
  },
  genderQuickPillFemaleActive: {
    backgroundColor: "#E91E63",
    borderColor: "#E91E63",
  },
  genderQuickPillText: {
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  genderQuickPillTextActive: {
    color: "#FFFFFF",
  },
  sectionHeaderLabel: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
    marginTop: 4,
  },
  sectionHeaderLabelInline: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  listCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    overflow: "hidden",
  },
  vitalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 10,
  },
  vitalLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  vitalLabel: {
    color: p.textSecondary,
    fontSize: 14.5,
    fontWeight: "600",
  },
  vitalRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  vitalValueStrong: {
    color: p.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  vitalTargetText: {
    color: p.textTertiary,
    fontSize: 12,
    fontWeight: "500",
  },
  normalBmiBadge: {
    backgroundColor: p.successSoft,
    borderColor: p.successBorder,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  normalBmiBadgeText: {
    color: p.success,
    fontSize: 11,
    fontWeight: "700",
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: p.hairline,
  },
  membershipCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 18,
    gap: 14,
  },
  membershipTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  membershipTextCol: {
    flex: 1,
    gap: 4,
  },
  membershipPlanName: {
    color: p.textPrimary,
    fontSize: 16.5,
    fontWeight: "700",
  },
  membershipPlanSub: {
    color: p.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  upgradeBtn: {
    backgroundColor: p.accent,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  upgradeBtnText: {
    color: p.white,
    fontSize: 13.5,
    fontWeight: "700",
  },
  autoRenewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  autoRenewLabel: {
    color: p.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 2,
    justifyContent: "center",
  },
  toggleTrackActive: {
    backgroundColor: p.success,
  },
  toggleTrackInactive: {
    backgroundColor: p.track,
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: p.white,
  },
  toggleThumbActive: {
    alignSelf: "flex-end",
  },
  toggleThumbInactive: {
    alignSelf: "flex-start",
  },
  awardsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  viewBadgesLink: {
    color: p.accent,
    fontSize: 13,
    fontWeight: "600",
  },
  awardsOuterCard: {
    flexDirection: "row",
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 12,
    gap: 8,
  },
  awardTile: {
    flex: 1,
    backgroundColor: p.surfaceInset,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.hairline,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  awardCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  awardTileTitle: {
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 10,
  },
  prefLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    flex: 1,
  },
  prefLabel: {
    color: p.textPrimary,
    fontSize: 14.5,
    fontWeight: "600",
  },
  emptyAwardsCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyAwardsText: {
    color: p.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    textAlign: "center",
  },
  systemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  systemRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  systemIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: p.surfaceInset,
    alignItems: "center",
    justifyContent: "center",
  },
  systemRowInfo: {
    flex: 1,
    gap: 2,
  },
  systemTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  systemTitle: {
    color: p.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  systemBadge: {
    backgroundColor: p.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  systemBadgeText: {
    color: p.accent,
    fontSize: 10,
    fontWeight: "700",
  },
  systemSubtitle: {
    color: p.textSecondary,
    fontSize: 12.5,
  },
  logoutButton: {
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.errorBorder,
    borderRadius: 16,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  logoutButtonText: {
    color: p.error,
    fontSize: 15,
    fontWeight: "600",
  },
  workoutProfileCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    gap: 12,
  },
  workoutProfileTop: {
    gap: 4,
  },
  workoutProfileBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 2,
  },
  workoutProfileBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  workoutProfileBadgeDefault: {
    backgroundColor: "rgba(0, 122, 255, 0.14)",
  },
  workoutProfileBadgeTrainer: {
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  workoutProfileBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  workoutProfileCountText: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  workoutProfileTitle: {
    color: p.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  workoutProfileToday: {
    color: "#E91E63",
    fontSize: 13,
    fontWeight: "600",
  },
  workoutProfileRepeat: {
    color: p.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  workoutMiniWeekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 5,
  },
  workoutMiniDayPill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  workoutMiniDayPillToday: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  workoutMiniDayPillDone: {
    borderColor: "#34C759",
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  workoutMiniDayText: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "700",
  },
  workoutMiniDayTextToday: {
    color: "#E91E63",
  },
  workoutMiniDayTextDone: {
    color: "#34C759",
  },
  workoutProfileCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#E91E63",
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  workoutProfileCtaText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  });
