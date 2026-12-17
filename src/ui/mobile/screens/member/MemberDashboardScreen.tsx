import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import type * as React from "react";
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import {
  computeDailyGoalSummary,
  DAILY_CALORIE_BURN_PRESETS,
  DAILY_GOAL_METRIC_OPTIONS,
  DAILY_GOAL_PRESETS,
  DEFAULT_DAILY_GOAL_TARGETS,
  estimateCaloriesFromSteps,
  estimateStepsForCalories,
  sanitizeDailyCaloriesTarget,
  sanitizeDailyGoalTarget,
  type DailyGoalActivityInput,
  type DailyGoalMetric,
  type DailyGoalSummaryComputation,
  type DailyGoalTargets,
} from "../../../../utils/dailyGoalMetrics";
import {
  computeMembershipExpirySummary,
  type MembershipExpiryInput,
  type MembershipExpirySummary,
} from "../../../../utils/membershipExpiry";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import { PermissionsOnboardingModal } from "../../components/PermissionsOnboardingModal";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";

import type { useMemberDashboardScreenPresentation } from "../../../../screens/member/MemberDashboardScreen";

export {
  PanelView,
  StatTileView,
  QuickActionTileView,
  StatusPillView,
  ScheduleRowView,
  ProgressCircleView,
  DashboardStateView,
} from "../../../web/pages/member/MemberDashboardScreen";

const FALLBACK_METRIC_OPTIONS: ReadonlyArray<{
  key: DailyGoalMetric;
  label: string;
  shortLabel: string;
  unit: string;
}> = [
  { key: "steps", label: "Steps", shortLabel: "STEPS", unit: "steps" },
  { key: "distance", label: "Distance", shortLabel: "DISTANCE", unit: "km" },
  { key: "workout", label: "Workout", shortLabel: "WORKOUT", unit: "min" },
];

const FALLBACK_PRESETS: Record<DailyGoalMetric, readonly number[]> = {
  steps: [5000, 8000, 10000, 12000],
  distance: [3, 5, 6.5, 10],
  workout: [20, 30, 45, 60],
};

const FALLBACK_CALORIE_PRESETS: readonly number[] = [250, 350, 500, 700];

const FALLBACK_TARGETS: DailyGoalTargets = {
  steps: 10000,
  distanceKm: 6.5,
  workoutMinutes: 30,
  caloriesKcal: 300,
};

function resolveMembershipExpiry(input: MembershipExpiryInput): MembershipExpirySummary {
  if (typeof computeMembershipExpirySummary === "function") {
    return computeMembershipExpirySummary(input);
  }
  const rawPlan =
    input.membership?.membership_plan_name ??
    input.dashboard?.membership_plan_name ??
    input.profile?.membership_plan_name ??
    null;
  const planName =
    typeof rawPlan === "string" && rawPlan.trim().length > 0 ? rawPlan.trim() : "No Active Plan";
  const expiryIso =
    input.membership?.expiry_date ?? input.dashboard?.membership_expiry_date ?? null;
  const rawStatus = String(
    input.membership?.status ??
      input.dashboard?.membership_status ??
      input.profile?.membership_status ??
      "",
  ).toLowerCase();
  const days =
    typeof input.membership?.days_remaining === "number"
      ? Math.max(0, Math.round(input.membership.days_remaining))
      : typeof input.dashboard?.days_remaining === "number"
        ? Math.max(0, Math.round(input.dashboard.days_remaining))
        : 0;

  if (!expiryIso) {
    return {
      planName,
      hasPlan: planName !== "No Active Plan",
      expiryDateIso: null,
      formattedExpiryDate: "Not set",
      daysRemaining: 0,
      status: "unassigned",
      badgeLabel: planName !== "No Active Plan" ? "Active" : "No Plan",
      expiryLineText: planName !== "No Active Plan" ? "Expiry date not set" : "No active membership expiry date",
      countdownText: "Choose or renew a membership plan to track expiry",
      reminderText: null,
      isReminderWindow: false,
      showRenewCta: planName === "No Active Plan",
      ctaLabel: planName !== "No Active Plan" ? "View Plan" : "Explore Plans",
      accentColor: "#007AFF",
      softBgColor: "rgba(0, 122, 255, 0.14)",
      borderColor: "rgba(0, 122, 255, 0.32)",
    };
  }
  if (rawStatus === "expired" || days <= 0) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso: expiryIso,
      formattedExpiryDate: expiryIso,
      daysRemaining: 0,
      status: "expired",
      badgeLabel: "Expired",
      expiryLineText: `Expired on ${expiryIso}`,
      countdownText: "Renew now to continue uninterrupted gym access",
      reminderText: null,
      isReminderWindow: false,
      showRenewCta: true,
      ctaLabel: "Renew Now",
      accentColor: "#FF3B30",
      softBgColor: "rgba(255, 59, 48, 0.14)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    };
  }
  if (days === 1) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso: expiryIso,
      formattedExpiryDate: expiryIso,
      daysRemaining: 1,
      status: "expires_today",
      badgeLabel: "Expires Today",
      expiryLineText: `Expires on ${expiryIso}`,
      countdownText: "Last day of your plan — renew today",
      reminderText: "Daily expiry reminders active",
      isReminderWindow: true,
      showRenewCta: true,
      ctaLabel: "Renew Now",
      accentColor: "#FF3B30",
      softBgColor: "rgba(255, 59, 48, 0.14)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    };
  }
  if (days <= 7) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso: expiryIso,
      formattedExpiryDate: expiryIso,
      daysRemaining: days,
      status: "expiring_soon",
      badgeLabel: `${days} days left`,
      expiryLineText: `Expires on ${expiryIso}`,
      countdownText: `${days} days remaining — renew soon`,
      reminderText: "Daily expiry reminders active",
      isReminderWindow: true,
      showRenewCta: true,
      ctaLabel: "Renew",
      accentColor: "#E91E63",
      softBgColor: "rgba(233, 30, 99, 0.14)",
      borderColor: "rgba(233, 30, 99, 0.35)",
    };
  }
  return {
    planName,
    hasPlan: true,
    expiryDateIso: expiryIso,
    formattedExpiryDate: expiryIso,
    daysRemaining: days,
    status: "active",
    badgeLabel: "Active",
    expiryLineText: `Expires on ${expiryIso}`,
    countdownText: `${days} days remaining`,
    reminderText: null,
    isReminderWindow: false,
    showRenewCta: false,
    ctaLabel: "View Plan",
    accentColor: "#34C759",
    softBgColor: "rgba(52, 199, 89, 0.14)",
    borderColor: "rgba(52, 199, 89, 0.35)",
  };
}

function resolveDailyGoalSummary(
  input: DailyGoalActivityInput,
  metric: DailyGoalMetric,
  targets: DailyGoalTargets,
  formatNumber?: (n: number) => string,
): DailyGoalSummaryComputation {
  if (typeof computeDailyGoalSummary === "function") {
    return computeDailyGoalSummary(input, metric, targets, formatNumber);
  }
  const fmt = (n: number) =>
    formatNumber ? formatNumber(Math.round(n)) : new Intl.NumberFormat("en-US").format(Math.round(n));
  const sensorCount =
    typeof input.sensorSteps === "number" && input.sensorSteps >= 0 ? Math.round(input.sensorSteps) : null;
  const backendSteps =
    typeof input.dailyActivity?.steps === "number" && input.dailyActivity.steps >= 0
      ? Math.round(input.dailyActivity.steps)
      : null;
  const stepsCount =
    sensorCount !== null && backendSteps !== null
      ? Math.max(sensorCount, backendSteps)
      : sensorCount ?? backendSteps ?? 0;
  const liveDeltaSteps =
    sensorCount !== null && backendSteps !== null && sensorCount > backendSteps
      ? sensorCount - backendSteps
      : 0;
  const backendDist = input.dailyActivity?.distance_km;
  const distanceKm =
    typeof backendDist === "number" && backendDist > 0
      ? backendDist + liveDeltaSteps * 0.00075
      : stepsCount * 0.00075;
  const distanceKmDisplay = distanceKm.toFixed(2);
  const flightsClimbed = Math.max(0, Math.round(stepsCount / 1070));
  const dur = Number(input.todayWorkout?.today_workout?.duration_minutes ?? 0);
  const completedCount = Math.max(0, Math.round(input.completedWorkouts ?? 0));
  const workoutMinutes =
    dur > 0
      ? Math.round(dur)
      : input.workoutDone
        ? targets.workoutMinutes
        : completedCount > 0
          ? Math.min(targets.workoutMinutes, completedCount * 15)
          : 0;
  const effectiveWeightKg =
    typeof input.weightKg === "number" && input.weightKg >= 25 && input.weightKg <= 300
      ? input.weightKg
      : 70;
  const backendTodayCal =
    typeof input.todayCalories === "number" && input.todayCalories > 0
      ? Math.round(input.todayCalories)
      : typeof input.dailyActivity?.calories_completed === "number" &&
          input.dailyActivity.calories_completed > 0
        ? Math.round(input.dailyActivity.calories_completed)
        : 0;
  const sensorEstCal = Math.round(stepsCount * 0.00075 * effectiveWeightKg * 0.5);
  const liveDeltaCal = liveDeltaSteps > 0 ? Math.round(liveDeltaSteps * 0.00075 * effectiveWeightKg * 0.5) : 0;
  const activeCalories =
    backendTodayCal > 0
      ? backendTodayCal + liveDeltaCal
      : sensorEstCal > 0
        ? sensorEstCal
        : typeof input.monthlyCalories === "number" && input.monthlyCalories > 0
          ? Math.round(input.monthlyCalories)
          : completedCount * 180;
  const caloriesGoal = targets.caloriesKcal > 0 ? targets.caloriesKcal : 300;
  const caloriesPercent = Math.round((activeCalories * 100) / caloriesGoal);
  const stepsPercent = Math.round((stepsCount * 100) / targets.steps);
  const distancePercent = Math.round((distanceKm * 100) / targets.distanceKm);
  const workoutPercent = Math.round((workoutMinutes * 100) / targets.workoutMinutes);
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  const fmtGoalKm = Number.isInteger(targets.distanceKm)
    ? String(targets.distanceKm)
    : targets.distanceKm.toFixed(1);

  const activeRing =
    metric === "distance"
      ? {
          metric: "distance" as const,
          label: "Distance",
          shortLabel: "DISTANCE",
          accentColor: "#007AFF",
          trackColor: "rgba(0, 122, 255, 0.16)",
          currentValue: distanceKm,
          targetValue: targets.distanceKm,
          formattedCurrent: distanceKmDisplay,
          formattedTarget: fmtGoalKm,
          unit: "km",
          percent: distancePercent,
          ringFillPercent: distanceKm > 0 ? clamp(distancePercent, 3, 100) : 0,
          remainingText:
            distancePercent >= 100
              ? "Daily distance goal reached!"
              : `${Math.max(0, targets.distanceKm - distanceKm).toFixed(2)} km to daily goal`,
          isComplete: distancePercent >= 100,
        }
      : metric === "workout"
        ? {
            metric: "workout" as const,
            label: "Workout",
            shortLabel: "WORKOUT",
            accentColor: "#34C759",
            trackColor: "rgba(52, 199, 89, 0.16)",
            currentValue: workoutMinutes,
            targetValue: targets.workoutMinutes,
            formattedCurrent: String(workoutMinutes),
            formattedTarget: String(targets.workoutMinutes),
            unit: "min",
            percent: workoutPercent,
            ringFillPercent: workoutMinutes > 0 ? clamp(workoutPercent, 3, 100) : 0,
            remainingText:
              workoutPercent >= 100
                ? "Daily workout goal reached!"
                : `${Math.max(0, targets.workoutMinutes - workoutMinutes)} min left for today's goal`,
            isComplete: workoutPercent >= 100,
          }
        : {
            metric: "steps" as const,
            label: "Steps",
            shortLabel: "STEPS",
            accentColor: "#E91E63",
            trackColor: "rgba(233, 30, 99, 0.16)",
            currentValue: stepsCount,
            targetValue: targets.steps,
            formattedCurrent: fmt(stepsCount),
            formattedTarget: fmt(targets.steps),
            unit: "steps",
            percent: stepsPercent,
            ringFillPercent: stepsCount > 0 ? clamp(stepsPercent, 3, 100) : 0,
            remainingText:
              stepsPercent >= 100
                ? "Daily steps goal reached!"
                : `${fmt(Math.max(0, targets.steps - stepsCount))} steps to daily goal`,
            isComplete: stepsPercent >= 100,
          };

  return {
    stepsCount,
    stepsGoal: targets.steps,
    stepsPercent,
    stepsBarPercent: stepsCount > 0 ? clamp(stepsPercent, 4, 100) : 0,
    stepsIsMeasured: Boolean(stepsCount > 0),
    distanceKm,
    distanceKmDisplay,
    distanceGoalKm: targets.distanceKm,
    distancePercent,
    distanceBarPercent: distanceKm > 0 ? clamp(distancePercent, 4, 100) : 0,
    distanceIsMeasured: Boolean(input.dailyActivity?.distance_is_measured),
    distanceSource: input.dailyActivity?.distance_source ?? "estimated_stride",
    strideLengthMeters: 0.75,
    flightsClimbed,
    workoutMinutes,
    workoutGoalMinutes: targets.workoutMinutes,
    workoutPercent,
    activeCalories,
    restingCaloriesEstimated: Math.round(effectiveWeightKg * 22),
    caloriesGoal,
    caloriesPercent,
    caloriesBarPercent: activeCalories > 0 ? clamp(caloriesPercent, 4, 100) : 0,
    estimatedKcalForStepsGoal: Math.round(targets.steps * 0.00075 * effectiveWeightKg * 0.5),
    effectiveWeightKg,
    activeRing,
  };
}

function getInitials(name?: string | null, fallback = "MB"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function formatHeaderDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  })
    .format(date)
    .toUpperCase();
}

function formatCompactTime(value?: string | null, fallback = "08:00 AM"): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function formatPresetLabel(metric: DailyGoalMetric, val: number): string {
  if (metric === "steps") return `${Math.round(val / 1000)}k`;
  if (metric === "distance") return `${val} km`;
  return `${val}m`;
}

export function MemberDashboardScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberDashboardScreenPresentation>;
}): React.ReactNode {
  const { width = 390, height = 844 } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberDashboardStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;
  const PermissionsModal =
    typeof PermissionsOnboardingModal === "function" ? PermissionsOnboardingModal : null;

  const [localMetric, setLocalMetric] = useState<DailyGoalMetric>("steps");
  const [localTargets, setLocalTargets] = useState<DailyGoalTargets>(() => ({
    ...(DEFAULT_DAILY_GOAL_TARGETS ?? FALLBACK_TARGETS),
  }));
  const [goalEditorOpen, setGoalEditorOpen] = useState(false);
  const [historyPeriod, setHistoryPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [customTargetInput, setCustomTargetInput] = useState("");
  const [customCaloriesInput, setCustomCaloriesInput] = useState("");

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const {
    dailyActivity,
    todayCalories,
    isRefreshing,
    refreshAll,
    memberName,
    navigateTo,
    unreadNotifications,
    completedWorkouts,
    formatNumber,
    monthlyCalories,
    workouts,
    trainer,
    meals,
    todayWorkout,
    todayMeal,
    upcomingClass,
    workoutDone,
    sensorSteps,
    sensorStatus,
    sensorMeasuredDistanceKm,
    sensorDistanceSource,
    sensorIsMeasured,
    memberWeightKg,
    memberHeightCm,
    memberGender,
    profile,
    dashboard,
    membership,
    activityHistory,
    weeklySummary,
    monthlySummary,
    streaks,
    dailyGoalMetric: propDailyGoalMetric,
    dailyGoalTargets: propDailyGoalTargets,
    setDailyGoalMetric: propSetDailyGoalMetric,
    setDailyGoalTarget: propSetDailyGoalTarget,
    setDailyCaloriesGoal: propSetDailyCaloriesGoal,
    permissionStatuses,
    healthPlatformLabel,
    revokedPermissions,
    showPermissionsPrompt,
    isRequestingPermissions,
    motionPermissionGranted,
    needsMotionSetup,
    requestMotionPermission,
    requestHealthPermission,
    requestLocationPermission,
    requestNotificationPermission,
    requestCameraPermission,
    requestAllPermissions,
    dismissPermissionsPrompt,
    openPermissionsPrompt,
    openDeviceSettings,
    openHealthPlatformSettings,
  } = model.props as any;

  const activeMetric: DailyGoalMetric = propDailyGoalMetric ?? localMetric;
  const activeTargets: DailyGoalTargets = {
    ...(DEFAULT_DAILY_GOAL_TARGETS ?? FALLBACK_TARGETS),
    ...(propDailyGoalTargets ?? localTargets),
  };

  const handleSelectMetric = (nextMetric: DailyGoalMetric) => {
    setLocalMetric(nextMetric);
    setCustomTargetInput("");
    propSetDailyGoalMetric?.(nextMetric);
  };

  const handleSelectTarget = (metric: DailyGoalMetric, nextTarget: number) => {
    const safeVal =
      typeof sanitizeDailyGoalTarget === "function"
        ? sanitizeDailyGoalTarget(metric, nextTarget)
        : nextTarget;
    setLocalTargets((prev) => ({
      ...prev,
      ...(metric === "steps"
        ? { steps: safeVal }
        : metric === "distance"
          ? { distanceKm: safeVal }
          : { workoutMinutes: safeVal }),
    }));
    setCustomTargetInput("");
    propSetDailyGoalTarget?.(metric, safeVal);
  };

  const handleSelectCaloriesGoal = (nextKcal: number) => {
    const safeKcal =
      typeof sanitizeDailyCaloriesTarget === "function"
        ? sanitizeDailyCaloriesTarget(nextKcal)
        : Math.max(50, Math.min(5000, Math.round(nextKcal)));
    setLocalTargets((prev) => ({ ...prev, caloriesKcal: safeKcal }));
    setCustomCaloriesInput("");
    propSetDailyCaloriesGoal?.(safeKcal);
  };

  const handleApplyCustomTarget = () => {
    const parsed = Number(customTargetInput.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) {
      handleSelectTarget(activeMetric, parsed);
    }
  };

  const handleApplyCustomCalories = () => {
    const parsed = Number(customCaloriesInput.replace(/[^0-9]/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) {
      handleSelectCaloriesGoal(parsed);
    }
  };

  const summary = resolveDailyGoalSummary(
    {
      sensorSteps,
      sensorMeasuredDistanceKm,
      sensorDistanceSource,
      sensorIsMeasured,
      weightKg: memberWeightKg ?? profile?.weight ?? null,
      heightCm: memberHeightCm ?? profile?.height ?? null,
      gender: memberGender ?? profile?.gender ?? null,
      dailyActivity,
      todayCalories,
      monthlyCalories,
      completedWorkouts,
      todayWorkout,
      workoutDone,
    },
    activeMetric,
    activeTargets,
    formatNumber,
  );

  const { activeRing } = summary;
  const metricOptions = DAILY_GOAL_METRIC_OPTIONS ?? FALLBACK_METRIC_OPTIONS;
  const activePresets = (DAILY_GOAL_PRESETS ?? FALLBACK_PRESETS)[activeMetric];
  const caloriePresets = DAILY_CALORIE_BURN_PRESETS ?? FALLBACK_CALORIE_PRESETS;
  const activeStepIncrement = activeMetric === "steps" ? 500 : activeMetric === "distance" ? 0.5 : 5;
  const isLiveSensorActive = Boolean(motionPermissionGranted) || sensorStatus === "tracking";
  const isMotionDenied = permissionStatuses?.motion === "denied" || sensorStatus === "denied";
  const stepsForCalorieGoal =
    typeof estimateStepsForCalories === "function"
      ? estimateStepsForCalories(summary.caloriesGoal, summary.effectiveWeightKg)
      : Math.round(summary.caloriesGoal / (0.00075 * summary.effectiveWeightKg * 0.5));
  const estKcalForSteps =
    typeof estimateCaloriesFromSteps === "function"
      ? estimateCaloriesFromSteps(summary.stepsGoal, summary.effectiveWeightKg)
      : summary.estimatedKcalForStepsGoal;

  // Single spacious SVG ring geometry (fluidly scaled for 320px - 440px+ viewports)
  const svgSize = vp.isUltraCompact ? 124 : vp.isCompact ? 138 : vp.isLargePhone ? 158 : 152;
  const center = svgSize / 2;
  const strokeWidth = vp.isUltraCompact ? 13 : 15;
  const ringRadius = Math.round(svgSize * 0.415);
  const ringCircumference = 2 * Math.PI * ringRadius;
  const scaledFill = activeRing.ringFillPercent;
  const ringDashOffset =
    scaledFill <= 0
      ? ringCircumference
      : ringCircumference - (Math.min(100, Math.max(0, scaledFill)) / 100) * ringCircumference;

  // Today's Schedule items
  const primaryWorkout = todayWorkout ?? workouts?.[0] ?? null;
  const primaryMeal = todayMeal ?? meals?.[0] ?? null;
  const resolvedTrainerName =
    trainer?.trainer_name ??
    primaryWorkout?.trainer_name ??
    workouts?.[0]?.trainer_name ??
    null;
  const shortCoachName = resolvedTrainerName
    ? resolvedTrainerName.startsWith("Trainer ")
      ? `Coach ${resolvedTrainerName.replace(/^Trainer\s+/i, "")}`
      : resolvedTrainerName.startsWith("Coach ")
        ? resolvedTrainerName
        : `Coach ${resolvedTrainerName.split(" ")[0]}`
    : null;

  const userInitials = getInitials(memberName, "MB");
  const trainerInitials = resolvedTrainerName
    ? getInitials(resolvedTrainerName, "TR")
    : "TR";
  const unreadCount = Array.isArray(unreadNotifications) ? unreadNotifications.length : 0;

  const formattedStepsGoal = formatNumber
    ? formatNumber(summary.stepsGoal)
    : summary.stepsGoal.toLocaleString("en-US");
  const formattedDistanceGoal = Number.isInteger(summary.distanceGoalKm)
    ? String(summary.distanceGoalKm)
    : summary.distanceGoalKm.toFixed(1);
  const membershipExpiry = resolveMembershipExpiry({ dashboard, membership, profile });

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
            refreshing={Boolean(isRefreshing)}
            onRefresh={refreshAll}
            tintColor={palette.accent}
          />
        }
      >
        {/* Top Bar: PulseFit Logo + DAILY ACTIVITY + Floating Glass Controls */}
        <View style={styles.topHeaderRow}>
          <View style={styles.topHeaderBrand}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "tinted", shape: "circle", interactive: true }
                : {})}
              style={styles.glassIconShell}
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
            <Text style={styles.topKicker} numberOfLines={1}>
              DAILY ACTIVITY
            </Text>
          </View>
          <View style={styles.topHeaderActions}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "regular", shape: "circle", interactive: true }
                : {})}
              style={styles.glassIconShell}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                onPress={() => navigateTo?.("MemberNotifications")}
                style={styles.bellButton}
              >
                <Ionicons name="notifications-outline" size={20} color={palette.textPrimary} />
                {unreadCount > 0 ? <View style={styles.bellBadgeDot} /> : null}
              </Pressable>
            </GlassSurface>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Member Profile"
              onPress={() => navigateTo?.("MemberProfileHome")}
              style={styles.avatarCircle}
            >
              <Text style={styles.avatarInitials}>{userInitials}</Text>
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.headerDivider,
            { marginHorizontal: -vp.horizontalPadding },
          ]}
        />

        {/* Date Row */}
        <View style={styles.heroRow}>
          <Text style={styles.dateLabel} numberOfLines={1}>
            {formatHeaderDate(new Date())}
          </Text>
        </View>

        {/* External OS Permission Revocation Notice */}
        {Array.isArray(revokedPermissions) && revokedPermissions.length > 0 ? (
          <View style={styles.sensorPromptCard}>
            <View style={styles.sensorPromptLeft}>
              <View style={styles.sensorPromptIcon}>
                <Ionicons name="alert-circle-outline" size={16} color="#FF3B30" />
              </View>
              <View style={styles.sensorPromptCopy}>
                <Text style={styles.sensorPromptTitle}>Permission Revoked in Settings</Text>
                <Text style={styles.sensorPromptDesc} numberOfLines={2}>
                  {`${revokedPermissions.join(", ")} access was turned off externally. Tracking is paused until re-enabled.`}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Restore Revoked Permissions"
              onPress={() => openDeviceSettings?.()}
              style={styles.sensorPromptBtn}
            >
              <Text style={styles.sensorPromptBtnText}>Settings</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Motion Sensor Permission Notice (shown only when user has not granted sensor yet) */}
        {needsMotionSetup ? (
          <View style={styles.sensorPromptCard}>
            <View style={styles.sensorPromptLeft}>
              <View style={styles.sensorPromptIcon}>
                <Ionicons name="footsteps-outline" size={16} color="#E91E63" />
              </View>
              <View style={styles.sensorPromptCopy}>
                <Text style={styles.sensorPromptTitle}>
                  {isMotionDenied ? "Motion Sensor Blocked" : "Allow Motion Sensor"}
                </Text>
                <Text style={styles.sensorPromptDesc} numberOfLines={2}>
                  {isMotionDenied
                    ? "Enable Motion & Fitness in Settings to count real steps & distance."
                    : "Allow sensor access to count real steps, distance, and kcal burned."}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isMotionDenied ? "Open Motion Sensor Settings" : "Enable Motion Sensor"
              }
              onPress={() => {
                if (isMotionDenied && openDeviceSettings) {
                  openDeviceSettings();
                } else if (openPermissionsPrompt) {
                  openPermissionsPrompt();
                } else {
                  void requestMotionPermission?.();
                }
              }}
              style={styles.sensorPromptBtn}
            >
              <Text style={styles.sensorPromptBtnText}>
                {isMotionDenied ? "Settings" : "Allow"}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Single Selectable Daily Active Goal Ring Card */}
        <View style={[styles.ringsCard, { padding: vp.cardPadding }]}>
          <View style={styles.goalCardHeader}>
            <View style={styles.goalCardHeaderLeft}>
              <Text style={styles.goalCardKicker}>DAILY ACTIVE GOAL</Text>
              {isLiveSensorActive ? (
                <View style={styles.liveSensorBadge}>
                  <View style={styles.liveSensorDot} />
                  <Text style={styles.liveSensorText}>Live Sensor</Text>
                </View>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit daily goal"
              onPress={() => setGoalEditorOpen((prev) => !prev)}
              style={styles.editGoalPill}
            >
              <Ionicons
                name={goalEditorOpen ? "checkmark" : "options-outline"}
                size={13}
                color={activeRing.accentColor}
              />
              <Text style={[styles.editGoalPillText, { color: activeRing.accentColor }]}>
                {goalEditorOpen ? "Done" : "Set Goal"}
              </Text>
            </Pressable>
          </View>

          {/* 3-way Metric Picker: Member chooses 1 active Daily Goal at a time */}
          <GlassSurface
            {...(GlassSurface !== View
              ? { variant: "regular", shape: "rounded", cornerRadius: 14, interactive: true }
              : {})}
            style={styles.goalSelectorShell}
          >
            <View accessibilityRole="tablist" style={styles.goalSelectorRow}>
              {metricOptions.map((option) => {
                const selected = activeMetric === option.key;
                const dotColor =
                  option.key === "steps"
                    ? "#E91E63"
                    : option.key === "distance"
                      ? "#007AFF"
                      : "#34C759";
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="tab"
                    accessibilityLabel={`Daily goal ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectMetric(option.key)}
                    style={[
                      styles.goalSelectorTab,
                      selected && styles.goalSelectorTabActive,
                    ]}
                  >
                    <View style={[styles.goalSelectorDot, { backgroundColor: dotColor }]} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.goalSelectorLabel,
                        selected && styles.goalSelectorLabelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassSurface>

          {/* Inline Goal Editor: Active Ring Target (Presets + Stepper + Custom Input) + Daily kcal Burn Goal */}
          {goalEditorOpen ? (
            <View style={styles.goalEditorBox}>
              <Text style={styles.goalEditorTitle}>
                {`Today's ${activeRing.label} Target`}
              </Text>
              <View style={styles.goalPresetsRow}>
                {activePresets.map((presetVal) => {
                  const isCurrent = Math.abs(activeRing.targetValue - presetVal) < 0.01;
                  return (
                    <Pressable
                      key={String(presetVal)}
                      accessibilityRole="button"
                      accessibilityLabel={`Set ${activeRing.label} goal to ${formatPresetLabel(activeMetric, presetVal)}`}
                      accessibilityState={{ selected: isCurrent }}
                      onPress={() => handleSelectTarget(activeMetric, presetVal)}
                      style={[
                        styles.goalPresetChip,
                        isCurrent && {
                          backgroundColor: activeRing.accentColor,
                          borderColor: activeRing.accentColor,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.goalPresetChipText,
                          isCurrent && { color: "#FFFFFF" },
                        ]}
                      >
                        {formatPresetLabel(activeMetric, presetVal)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Stepper + Exact Custom Input for Active Ring Target */}
              <View style={styles.customGoalRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${activeRing.label} goal`}
                  onPress={() =>
                    handleSelectTarget(
                      activeMetric,
                      activeRing.targetValue - activeStepIncrement,
                    )
                  }
                  style={styles.stepperBtn}
                >
                  <Ionicons name="remove" size={16} color={palette.textPrimary} />
                </Pressable>
                <TextInput
                  accessibilityLabel={`Custom ${activeRing.label} goal input`}
                  value={customTargetInput}
                  onChangeText={setCustomTargetInput}
                  placeholder={`Custom ${activeRing.unit} (${activeRing.formattedTarget})`}
                  placeholderTextColor={palette.textTertiary}
                  keyboardType={activeMetric === "distance" ? "decimal-pad" : "numeric"}
                  returnKeyType="done"
                  onSubmitEditing={handleApplyCustomTarget}
                  style={styles.customGoalInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${activeRing.label} goal`}
                  onPress={() =>
                    handleSelectTarget(
                      activeMetric,
                      activeRing.targetValue + activeStepIncrement,
                    )
                  }
                  style={styles.stepperBtn}
                >
                  <Ionicons name="add" size={16} color={palette.textPrimary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Apply custom ${activeRing.label} goal`}
                  onPress={handleApplyCustomTarget}
                  style={[styles.applyGoalBtn, { backgroundColor: activeRing.accentColor }]}
                >
                  <Text style={styles.applyGoalBtnText}>Apply</Text>
                </Pressable>
              </View>

              {activeMetric === "steps" ? (
                <Text style={styles.goalEditorHint}>
                  {`${formattedStepsGoal} steps ≈ ${estKcalForSteps} kcal active burn`}
                </Text>
              ) : null}

              <View style={styles.goalEditorDivider} />

              {/* Daily Calorie Burn Goal (kcal/day) */}
              <View style={styles.calorieEditorHeader}>
                <View style={styles.calorieEditorTitleRow}>
                  <Ionicons name="flame-outline" size={14} color="#E91E63" />
                  <Text style={styles.goalEditorTitle}>Daily Burn Goal (kcal/day)</Text>
                </View>
                <Text style={styles.calorieEditorProgress}>
                  {`${summary.activeCalories} / ${summary.caloriesGoal} kcal (${summary.caloriesPercent}%)`}
                </Text>
              </View>

              <View style={styles.goalPresetsRow}>
                {caloriePresets.map((kcalPreset) => {
                  const isCurrentKcal = summary.caloriesGoal === kcalPreset;
                  return (
                    <Pressable
                      key={`kcal-${kcalPreset}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Set daily calorie burn to ${kcalPreset} kcal`}
                      accessibilityState={{ selected: isCurrentKcal }}
                      onPress={() => handleSelectCaloriesGoal(kcalPreset)}
                      style={[
                        styles.goalPresetChip,
                        isCurrentKcal && {
                          backgroundColor: "#E91E63",
                          borderColor: "#E91E63",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.goalPresetChipText,
                          isCurrentKcal && { color: "#FFFFFF" },
                        ]}
                      >
                        {`${kcalPreset}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.customGoalRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease daily calorie burn goal"
                  onPress={() => handleSelectCaloriesGoal(summary.caloriesGoal - 50)}
                  style={styles.stepperBtn}
                >
                  <Ionicons name="remove" size={16} color={palette.textPrimary} />
                </Pressable>
                <TextInput
                  accessibilityLabel="Custom daily calorie burn input"
                  value={customCaloriesInput}
                  onChangeText={setCustomCaloriesInput}
                  placeholder={`Daily kcal (${summary.caloriesGoal})`}
                  placeholderTextColor={palette.textTertiary}
                  keyboardType="numeric"
                  returnKeyType="done"
                  onSubmitEditing={handleApplyCustomCalories}
                  style={styles.customGoalInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase daily calorie burn goal"
                  onPress={() => handleSelectCaloriesGoal(summary.caloriesGoal + 50)}
                  style={styles.stepperBtn}
                >
                  <Ionicons name="add" size={16} color={palette.textPrimary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save custom calorie burn goal"
                  onPress={handleApplyCustomCalories}
                  style={[styles.applyGoalBtn, { backgroundColor: "#E91E63" }]}
                >
                  <Text style={styles.applyGoalBtnText}>Save</Text>
                </Pressable>
              </View>

              <Text style={styles.goalEditorHint}>
                {`≈ ${formatNumber ? formatNumber(stepsForCalorieGoal) : stepsForCalorieGoal.toLocaleString("en-US")} steps or active workouts · Active burn excludes ~${formatNumber ? formatNumber(summary.restingCaloriesEstimated) : summary.restingCaloriesEstimated.toLocaleString("en-US")} kcal resting BMR`}
              </Text>
            </View>
          ) : null}

          {/* Single Spacious Activity Ring + Selected Metric Summary */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Goals and Activity"
            onPress={() => navigateTo?.("MemberGoals")}
            style={[styles.ringsMainRow, { gap: vp.isUltraCompact ? 12 : 16 }]}
          >
            <View
              style={[
                styles.ringsSvgContainer,
                { width: svgSize, height: svgSize },
              ]}
            >
              <Svg width={svgSize} height={svgSize}>
                <Circle
                  cx={center}
                  cy={center}
                  r={ringRadius}
                  stroke={activeRing.trackColor}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
                <Circle
                  cx={center}
                  cy={center}
                  r={ringRadius}
                  stroke={activeRing.accentColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={ringDashOffset}
                  rotation="-90"
                  origin={`${center}, ${center}`}
                  fill="none"
                />
              </Svg>
              <View style={styles.ringsCenterOverlay}>
                <Text style={styles.ringsCenterPercent}>{`${activeRing.percent}%`}</Text>
                <Text style={[styles.ringsCenterSub, { color: activeRing.accentColor }]}>
                  {activeRing.shortLabel}
                </Text>
              </View>
            </View>

            <View style={styles.singleGoalInfoCol}>
              <View style={styles.singleGoalBadgeRow}>
                <View style={[styles.ringDot, { backgroundColor: activeRing.accentColor }]} />
                <Text style={styles.singleGoalTitle}>{`${activeRing.label} Goal`}</Text>
              </View>

              <Text style={styles.singleGoalValueLine} numberOfLines={2}>
                <Text style={styles.singleGoalCurrent}>{activeRing.formattedCurrent}</Text>
                <Text style={styles.singleGoalTarget}>
                  {` / ${activeRing.formattedTarget} ${activeRing.unit}`}
                </Text>
              </Text>

              <Text style={styles.singleGoalRemaining} numberOfLines={2}>
                {activeRing.remainingText}
              </Text>

              <View style={styles.singleGoalMetaRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit daily calorie burn goal"
                  onPress={() => setGoalEditorOpen(true)}
                  style={styles.singleGoalMetaChip}
                >
                  <Ionicons name="flame-outline" size={12} color="#E91E63" />
                  <Text style={styles.singleGoalMetaText}>
                    {`${summary.activeCalories} / ${summary.caloriesGoal} kcal`}
                  </Text>
                </Pressable>
                {activeMetric !== "workout" ? (
                  <View style={styles.singleGoalMetaChip}>
                    <Ionicons name="barbell-outline" size={12} color="#34C759" />
                    <Text style={styles.singleGoalMetaText}>
                      {`${summary.workoutMinutes} min`}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        </View>

        {/* Fixed Directly Beneath the Ring: Steps & Distance Today's Goal Cards */}
        <View style={styles.metricsDuoRow}>
          {/* Fixed Steps Today Goal Card */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Goals and Activity from Steps"
            onPress={() => {
              if (activeMetric !== "steps") {
                handleSelectMetric("steps");
              } else {
                navigateTo?.("MemberGoals");
              }
            }}
            style={[
              styles.metricDuoCard,
              activeMetric === "steps" && styles.metricDuoCardActivePink,
            ]}
          >
            <View style={styles.metricDuoHeader}>
              <View style={styles.metricDuoTitleWrap}>
                <Ionicons name="footsteps-outline" size={14} color="#E91E63" />
                <Text style={[styles.metricDuoTitle, { color: "#E91E63" }]}>Steps</Text>
              </View>
              <Text style={styles.metricDuoRightMeta} numberOfLines={1}>
                {`Goal: ${formattedStepsGoal}`}
              </Text>
            </View>
            <Text style={styles.metricDuoBigValue} numberOfLines={1} adjustsFontSizeToFit>
              {formatNumber
                ? formatNumber(summary.stepsCount)
                : summary.stepsCount.toLocaleString("en-US")}
            </Text>
            <Text style={styles.metricDuoSubtext} numberOfLines={1}>
              {`${summary.stepsPercent}% of today's goal${summary.stepsIsMeasured ? " · Measured" : ""}`}
            </Text>
            <View style={styles.metricBarTrack}>
              <View
                style={[
                  styles.metricBarFill,
                  {
                    width: `${summary.stepsBarPercent}%`,
                    backgroundColor: "#E91E63",
                  },
                ]}
              />
            </View>
          </Pressable>

          {/* Fixed Distance Today Goal Card */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Goals and Activity from Distance"
            onPress={() => {
              if (activeMetric !== "distance") {
                handleSelectMetric("distance");
              } else {
                navigateTo?.("MemberGoals");
              }
            }}
            style={[
              styles.metricDuoCard,
              activeMetric === "distance" && styles.metricDuoCardActiveBlue,
            ]}
          >
            <View style={styles.metricDuoHeader}>
              <View style={styles.metricDuoTitleWrap}>
                <Ionicons name="navigate-outline" size={14} color="#007AFF" />
                <Text style={[styles.metricDuoTitle, { color: "#007AFF" }]}>
                  Distance
                </Text>
              </View>
              <Text style={styles.metricDuoRightMeta} numberOfLines={1}>
                {`Goal: ${formattedDistanceGoal} km`}
              </Text>
            </View>
            <Text style={styles.metricDuoBigValue} numberOfLines={1} adjustsFontSizeToFit>
              {summary.distanceKmDisplay}
              <Text style={styles.metricDuoUnit}> km</Text>
            </Text>
            <Text style={styles.metricDuoSubtext} numberOfLines={1}>
              {`${summary.distancePercent}% of today's goal · ${summary.distanceIsMeasured ? "Measured" : "Est. stride"}`}
            </Text>
            <View style={styles.metricBarTrack}>
              <View
                style={[
                  styles.metricBarFill,
                  {
                    width: `${summary.distanceBarPercent}%`,
                    backgroundColor: "#007AFF",
                  },
                ]}
              />
            </View>
          </Pressable>
        </View>

        {/* 4 Quick Action Square Tiles */}
        <View style={styles.quickActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start Workout"
            onPress={() => navigateTo?.("MemberWorkout")}
            style={styles.quickActionTile}
          >
            <View
              style={[
                styles.quickActionIconCircle,
                { backgroundColor: "rgba(233, 30, 99, 0.16)" },
              ]}
            >
              <Ionicons name="play" size={18} color="#E91E63" />
            </View>
            <Text style={styles.quickActionLabel}>{"Start\nWorkout"}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Meal Plan"
            onPress={() => navigateTo?.("MemberMealPlan")}
            style={styles.quickActionTile}
          >
            <View
              style={[
                styles.quickActionIconCircle,
                { backgroundColor: "rgba(52, 199, 89, 0.15)" },
              ]}
            >
              <Ionicons name="nutrition-outline" size={19} color="#34C759" />
            </View>
            <Text style={styles.quickActionLabel}>Meal Plan</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log Weight"
            onPress={() => navigateTo?.("MemberProgress")}
            style={styles.quickActionTile}
          >
            <View
              style={[
                styles.quickActionIconCircle,
                { backgroundColor: "rgba(0, 122, 255, 0.16)" },
              ]}
            >
              <Ionicons name="scale-outline" size={18} color="#007AFF" />
            </View>
            <Text style={styles.quickActionLabel}>Log Weight</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Book Class"
            onPress={() => navigateTo?.("MemberWorkout", { tab: "classes" })}
            style={styles.quickActionTile}
          >
            <View
              style={[
                styles.quickActionIconCircle,
                { backgroundColor: "rgba(0, 122, 255, 0.16)" },
              ]}
            >
              <Ionicons name="calendar-outline" size={18} color="#007AFF" />
            </View>
            <Text style={styles.quickActionLabel}>Book Class</Text>
          </Pressable>
        </View>

        {/* TODAY'S SCHEDULE Card */}
        <View style={styles.scheduleCard}>
          <View style={styles.scheduleHeaderRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Today's Schedule"
              onPress={() => navigateTo?.("MemberWorkout", { tab: "classes" })}
              style={styles.scheduleHeaderLeft}
            >
              <Ionicons name="time-outline" size={15} color="#E91E63" />
              <Text style={styles.scheduleHeaderTitle}>{"TODAY'S SCHEDULE"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View All Schedule"
              onPress={() => navigateTo?.("MemberWorkout", { tab: "classes" })}
            >
              <Text style={styles.viewAllLink}>View All</Text>
            </Pressable>
          </View>

          <View style={styles.scheduleList}>
            {primaryWorkout || primaryMeal || upcomingClass ? (
              <>
                {primaryWorkout ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      navigateTo?.("MemberWorkout", {
                        tab: "plans",
                        workoutPlanUuid: primaryWorkout.workout_plan_uuid,
                      })
                    }
                    style={styles.scheduleItemCard}
                  >
                    <View
                      style={[
                        styles.scheduleItemIconWrap,
                        { backgroundColor: "rgba(52, 199, 89, 0.14)" },
                      ]}
                    >
                      <Ionicons name="barbell-outline" size={18} color="#34C759" />
                    </View>
                    <View style={styles.scheduleItemInfo}>
                      <Text style={styles.scheduleItemTitle} numberOfLines={1}>
                        {primaryWorkout.workout_plan_name}
                      </Text>
                      <Text style={styles.scheduleItemSub} numberOfLines={1}>
                        {`${formatCompactTime(primaryWorkout.starts_at, primaryWorkout.is_default_plan ? "Default Plan" : "Scheduled")} • ${summary.activeCalories > 0 ? `${summary.activeCalories} kcal` : "Workout"} • ${primaryWorkout.is_default_plan ? `${primaryWorkout.weekly_frequency ?? 1}x/wk Repeat` : (shortCoachName ?? "Assigned Plan")}`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.scheduleStatusPill,
                        workoutDone ||
                        primaryWorkout?.completion_status?.toLowerCase() === "completed"
                          ? styles.scheduleStatusCompleted
                          : styles.scheduleStatusUpcoming,
                      ]}
                    >
                      <Text
                        style={[
                          styles.scheduleStatusText,
                          workoutDone ||
                          primaryWorkout?.completion_status?.toLowerCase() === "completed"
                            ? styles.scheduleStatusTextCompleted
                            : styles.scheduleStatusTextUpcoming,
                        ]}
                      >
                        {workoutDone ||
                        primaryWorkout?.completion_status?.toLowerCase() === "completed"
                          ? "Completed"
                          : "Upcoming"}
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {primaryMeal ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigateTo?.("MemberMealPlan")}
                    style={styles.scheduleItemCard}
                  >
                    <View
                      style={[
                        styles.scheduleItemIconWrap,
                        { backgroundColor: "rgba(233, 30, 99, 0.14)" },
                      ]}
                    >
                      <Ionicons name="restaurant-outline" size={18} color="#E91E63" />
                    </View>
                    <View style={styles.scheduleItemInfo}>
                      <Text style={styles.scheduleItemTitle} numberOfLines={1}>
                        {primaryMeal.meal_plan_name}
                      </Text>
                      <Text style={styles.scheduleItemSub} numberOfLines={1}>
                        {`${formatCompactTime(primaryMeal.starts_at, "Today")} • ${primaryMeal.calories_per_day ? `${primaryMeal.calories_per_day} kcal` : "Custom"} • Nutrition`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.scheduleStatusPill,
                        primaryMeal?.completion_status?.toLowerCase() === "completed"
                          ? styles.scheduleStatusCompleted
                          : styles.scheduleStatusUpcoming,
                      ]}
                    >
                      <Text
                        style={[
                          styles.scheduleStatusText,
                          primaryMeal?.completion_status?.toLowerCase() === "completed"
                            ? styles.scheduleStatusTextCompleted
                            : styles.scheduleStatusTextUpcoming,
                        ]}
                      >
                        {primaryMeal?.completion_status?.toLowerCase() === "completed"
                          ? "Completed"
                          : "Upcoming"}
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                {upcomingClass ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigateTo?.("MemberWorkout", { tab: "classes" })}
                    style={styles.scheduleItemCard}
                  >
                    <View
                      style={[
                        styles.scheduleItemIconWrap,
                        { backgroundColor: "rgba(0, 122, 255, 0.14)" },
                      ]}
                    >
                      <Ionicons name="calendar-outline" size={18} color="#007AFF" />
                    </View>
                    <View style={styles.scheduleItemInfo}>
                      <Text style={styles.scheduleItemTitle} numberOfLines={1}>
                        {upcomingClass.class_name}
                      </Text>
                      <Text style={styles.scheduleItemSub} numberOfLines={1}>
                        {`${upcomingClass.time ?? "Scheduled"} • ${upcomingClass.class_type} • ${upcomingClass.trainer_name ?? shortCoachName ?? "Instructor"}`}
                      </Text>
                    </View>
                    <View style={[styles.scheduleStatusPill, styles.scheduleStatusUpcoming]}>
                      <Text
                        style={[
                          styles.scheduleStatusText,
                          styles.scheduleStatusTextUpcoming,
                        ]}
                      >
                        Upcoming
                      </Text>
                    </View>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Today's Schedule"
                onPress={() => navigateTo?.("MemberWorkout", { tab: "classes" })}
                style={styles.scheduleEmptyBox}
              >
                <Ionicons name="calendar-outline" size={22} color={palette.textSecondary} />
                <Text style={styles.scheduleEmptyText}>
                  No activities scheduled for today. Start a workout anytime!
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Membership Plan Expiry Card — Positioned directly below Today's Schedule */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Membership Plan Details"
          onPress={() => navigateTo?.("MemberMembership")}
          style={[
            styles.membershipExpiryCard,
            membershipExpiry.isReminderWindow || membershipExpiry.status === "expired"
              ? { borderColor: membershipExpiry.borderColor }
              : null,
          ]}
        >
          <View style={styles.scheduleHeaderRow}>
            <View style={styles.scheduleHeaderLeft}>
              <Ionicons
                name={
                  membershipExpiry.status === "expired" || membershipExpiry.isReminderWindow
                    ? "alert-circle-outline"
                    : "card-outline"
                }
                size={15}
                color={membershipExpiry.accentColor}
              />
              <Text style={styles.scheduleHeaderTitle}>MEMBERSHIP PLAN</Text>
            </View>
            <View
              style={[
                styles.scheduleStatusPill,
                {
                  backgroundColor: membershipExpiry.softBgColor,
                  borderColor: membershipExpiry.borderColor,
                },
              ]}
            >
              <Text
                style={[
                  styles.scheduleStatusText,
                  { color: membershipExpiry.accentColor },
                ]}
              >
                {membershipExpiry.badgeLabel}
              </Text>
            </View>
          </View>

          <View style={styles.membershipExpiryBody}>
            <View
              style={[
                styles.scheduleItemIconWrap,
                { backgroundColor: membershipExpiry.softBgColor },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={18}
                color={membershipExpiry.accentColor}
              />
            </View>
            <View style={styles.membershipExpiryInfo}>
              <Text style={styles.membershipExpiryPlanName} numberOfLines={1}>
                {membershipExpiry.planName}
              </Text>
              <Text style={styles.membershipExpiryDateLine} numberOfLines={1}>
                {membershipExpiry.expiryLineText}
              </Text>
              <Text style={styles.membershipExpirySubLine} numberOfLines={2}>
                {membershipExpiry.countdownText}
              </Text>
            </View>
            {membershipExpiry.showRenewCta ? (
              <View
                style={[
                  styles.membershipRenewPill,
                  { backgroundColor: membershipExpiry.accentColor },
                ]}
              >
                <Text style={styles.membershipRenewPillText}>
                  {membershipExpiry.ctaLabel}
                </Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
            )}
          </View>

          {membershipExpiry.reminderText ? (
            <View
              style={[
                styles.membershipReminderStrip,
                {
                  backgroundColor: membershipExpiry.softBgColor,
                  borderColor: membershipExpiry.borderColor,
                },
              ]}
            >
              <Ionicons
                name="notifications-outline"
                size={13}
                color={membershipExpiry.accentColor}
              />
              <Text
                style={[
                  styles.membershipReminderText,
                  { color: membershipExpiry.accentColor },
                ]}
                numberOfLines={1}
              >
                {membershipExpiry.reminderText}
              </Text>
            </View>
          ) : null}
        </Pressable>

        {/* Bottom Assigned Trainer Card — Information only; tapping opens Trainer page */}
        {resolvedTrainerName ? (() => {
          const trainerSpec = Array.isArray(trainer?.specialization)
            ? trainer.specialization.filter(Boolean).slice(0, 2).join(" • ")
            : trainer?.specialization || trainer?.role || "Coach";
          const trainerMetaParts = [
            trainer?.email || null,
            trainer?.next_available_slot ? `Next: ${trainer.next_available_slot}` : null,
            typeof trainer?.average_rating === "number" && trainer.average_rating > 0
              ? `★ ${trainer.average_rating.toFixed(1)}`
              : null,
          ].filter(Boolean);
          const trainerSubline =
            trainerMetaParts.length > 0 ? trainerMetaParts.join(" • ") : "Personal Trainer";

          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Trainer Profile"
              onPress={() => navigateTo?.("MemberTrainer")}
              style={styles.trainerCard}
            >
              <View style={styles.trainerLeft}>
                <View style={styles.trainerAvatarRing}>
                  <LinearGradient
                    colors={["#007AFF", "#E91E63"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.trainerAvatarInner}
                  >
                    <Text style={styles.trainerAvatarText}>{trainerInitials}</Text>
                  </LinearGradient>
                </View>
                <View style={styles.trainerTextWrap}>
                  <View style={styles.trainerNameRow}>
                    <Text style={styles.trainerName} numberOfLines={1}>
                      {resolvedTrainerName.startsWith("Trainer")
                        ? resolvedTrainerName
                        : `Trainer ${resolvedTrainerName}`}
                    </Text>
                    <View style={styles.headCoachBadge}>
                      <Text style={styles.headCoachBadgeText} numberOfLines={1}>
                        {trainerSpec || "Coach"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.trainerSlotText} numberOfLines={1}>
                    {trainerSubline}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
            </Pressable>
          );
        })() : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Find Trainer"
            onPress={() => navigateTo?.("MemberTrainer")}
            style={styles.trainerCard}
          >
            <View style={styles.trainerLeft}>
              <View style={styles.trainerAvatarRing}>
                <View style={[styles.trainerAvatarInner, { backgroundColor: palette.surfaceInset }]}>
                  <Ionicons name="person-outline" size={20} color={palette.textPrimary} />
                </View>
              </View>
              <View style={styles.trainerTextWrap}>
                <Text style={styles.trainerName}>No Trainer Assigned</Text>
                <Text style={styles.trainerSlotText}>
                  Connect with a trainer for personal guidance
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
          </Pressable>
        )}
        {/* Activity History (Daily / Weekly / Monthly) & Personal Records / Streaks */}
        {(weeklySummary || monthlySummary || streaks || (Array.isArray(activityHistory) && activityHistory.length > 0)) ? (
          <View style={styles.scheduleCard}>
            <View style={styles.scheduleHeaderRow}>
              <View style={styles.scheduleHeaderLeft}>
                <Ionicons name="stats-chart-outline" size={16} color="#E91E63" />
                <Text style={styles.scheduleHeaderTitle}>ACTIVITY HISTORY &amp; STREAKS</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Health Settings"
                onPress={() => navigateTo?.("MemberSettings")}
              >
                <Text style={styles.viewAllLink}>Settings</Text>
              </Pressable>
            </View>

            <View style={styles.historyTabsRow}>
              {(["daily", "weekly", "monthly"] as const).map((period) => {
                const active = historyPeriod === period;
                return (
                  <Pressable
                    key={period}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`History ${period}`}
                    onPress={() => setHistoryPeriod(period)}
                    style={[styles.historyTabBtn, active && styles.historyTabBtnActive]}
                  >
                    <Text style={[styles.historyTabText, active && styles.historyTabTextActive]}>
                      {period === "daily" ? "Daily" : period === "weekly" ? "Weekly" : "Monthly"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.historyStatsGrid}>
              <View style={styles.historyStatCell}>
                <Text style={styles.historyStatLabel}>Steps</Text>
                <Text style={styles.historyStatValue}>
                  {formatNumber
                    ? formatNumber(
                        historyPeriod === "daily"
                          ? summary.stepsCount
                          : historyPeriod === "weekly"
                            ? (weeklySummary?.total_steps ?? summary.stepsCount)
                            : (monthlySummary?.total_steps ?? summary.stepsCount),
                      )
                    : String(
                        historyPeriod === "daily"
                          ? summary.stepsCount
                          : historyPeriod === "weekly"
                            ? (weeklySummary?.total_steps ?? summary.stepsCount)
                            : (monthlySummary?.total_steps ?? summary.stepsCount),
                      )}
                </Text>
              </View>
              <View style={styles.historyStatCell}>
                <Text style={styles.historyStatLabel}>Distance</Text>
                <Text style={styles.historyStatValue}>
                  {`${(
                    historyPeriod === "daily"
                      ? summary.distanceKm
                      : historyPeriod === "weekly"
                        ? (weeklySummary?.total_distance_km ?? summary.distanceKm)
                        : (monthlySummary?.total_distance_km ?? summary.distanceKm)
                  ).toFixed(2)} km`}
                </Text>
              </View>
              <View style={styles.historyStatCell}>
                <Text style={styles.historyStatLabel}>Active kcal</Text>
                <Text style={styles.historyStatValue}>
                  {`${
                    historyPeriod === "daily"
                      ? summary.activeCalories
                      : historyPeriod === "weekly"
                        ? (weeklySummary?.total_active_calories ?? summary.activeCalories)
                        : (monthlySummary?.total_active_calories ?? summary.activeCalories)
                  }`}
                </Text>
              </View>
              <View style={styles.historyStatCell}>
                <Text style={styles.historyStatLabel}>Streak</Text>
                <Text style={styles.historyStatValue}>
                  {`${streaks?.current_streak_days ?? 0}d`}
                </Text>
              </View>
            </View>

            {streaks && (streaks.best_steps_day > 0 || streaks.longest_streak_days > 0) ? (
              <Text style={styles.goalEditorHint}>
                {`Best day: ${formatNumber ? formatNumber(streaks.best_steps_day) : streaks.best_steps_day} steps · ${streaks.best_distance_km.toFixed(2)} km · Longest streak: ${streaks.longest_streak_days}d`}
              </Text>
            ) : null}
          </View>
        ) : null}

      </ScrollView>

      {PermissionsModal ? (
        <PermissionsModal
          visible={Boolean(showPermissionsPrompt)}
          statuses={permissionStatuses}
          healthPlatformLabel={healthPlatformLabel}
          isRequesting={Boolean(isRequestingPermissions)}
          onRequestMotion={() => {
            void requestMotionPermission?.();
          }}
          onRequestHealth={() => {
            void requestHealthPermission?.();
          }}
          onRequestLocation={() => {
            void requestLocationPermission?.();
          }}
          onRequestNotifications={() => {
            void requestNotificationPermission?.();
          }}
          onRequestCamera={() => {
            void requestCameraPermission?.();
          }}
          onAllowAll={() => {
            void requestAllPermissions?.();
          }}
          onDismiss={() => {
            void dismissPermissionsPrompt?.();
          }}
          onOpenSettings={openDeviceSettings}
          onOpenHealthSettings={openHealthPlatformSettings}
        />
      ) : null}
    </SafeAreaView>
  );
}

const cachedDashboardStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberDashboardStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedDashboardStyles[key]) {
    cachedDashboardStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedDashboardStyles[key]!;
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
      paddingRight: 8,
    },
    topHeaderActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    glassIconShell: {
      borderRadius: 999,
    },
    bellButton: {
      minWidth: 44,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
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
    dateLabel: {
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
    reanimateShell: {
      borderRadius: 999,
    },
    reanimateButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      minHeight: 44,
      paddingVertical: 6,
      paddingHorizontal: 14,
    },
    reanimateText: {
      color: p.accent,
      fontSize: 13,
      fontWeight: "600",
    },
    sensorPromptCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: p.accentBorder,
      padding: 12,
    },
    sensorPromptLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    sensorPromptIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: "rgba(233, 30, 99, 0.14)",
      alignItems: "center",
      justifyContent: "center",
    },
    sensorPromptCopy: {
      flex: 1,
      gap: 2,
    },
    sensorPromptTitle: {
      color: p.textPrimary,
      fontSize: 13.5,
      fontWeight: "700",
    },
    sensorPromptDesc: {
      color: p.textSecondary,
      fontSize: 11.5,
      lineHeight: 15,
    },
    sensorPromptBtn: {
      minHeight: 36,
      minWidth: 68,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: "#E91E63",
      alignItems: "center",
      justifyContent: "center",
    },
    sensorPromptBtnText: {
      color: "#FFFFFF",
      fontSize: 12.5,
      fontWeight: "700",
    },
    ringsCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 18,
      gap: 14,
    },
    goalCardHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    goalCardHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
    },
    liveSensorBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: "rgba(52, 199, 89, 0.14)",
    },
    liveSensorDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: "#34C759",
    },
    liveSensorText: {
      color: "#34C759",
      fontSize: 10.5,
      fontWeight: "700",
    },
    goalCardKicker: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "700",
      letterSpacing: 0.7,
    },
    editGoalPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      minHeight: 34,
      borderRadius: 999,
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    editGoalPillText: {
      fontSize: 12,
      fontWeight: "700",
    },
    goalSelectorShell: {
      borderRadius: 14,
    },
    goalSelectorRow: {
      flexDirection: "row",
      padding: 3,
      gap: 4,
    },
    goalSelectorTab: {
      flex: 1,
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderRadius: 11,
      paddingHorizontal: 6,
    },
    goalSelectorTabActive: {
      backgroundColor: p.isDark ? "rgba(255,255,255,0.14)" : p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    goalSelectorDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    goalSelectorLabel: {
      color: p.textSecondary,
      fontSize: 13,
      fontWeight: "600",
    },
    goalSelectorLabelActive: {
      color: p.textPrimary,
      fontWeight: "700",
    },
    goalEditorBox: {
      backgroundColor: p.surfaceInset,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      padding: 12,
      gap: 9,
    },
    goalEditorTitle: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    goalEditorHint: {
      color: p.textTertiary,
      fontSize: 11.5,
      fontWeight: "500",
    },
    goalEditorDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
      marginVertical: 2,
    },
    calorieEditorHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
    },
    calorieEditorTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    calorieEditorProgress: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    goalPresetsRow: {
      flexDirection: "row",
      gap: 8,
    },
    goalPresetChip: {
      flex: 1,
      minHeight: 40,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      backgroundColor: p.surface,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
    },
    goalPresetChipText: {
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    customGoalRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    stepperBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      alignItems: "center",
      justifyContent: "center",
    },
    customGoalInput: {
      flex: 1,
      minHeight: 38,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      backgroundColor: p.surface,
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "600",
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    applyGoalBtn: {
      minHeight: 38,
      paddingHorizontal: 12,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    applyGoalBtnText: {
      color: "#FFFFFF",
      fontSize: 12.5,
      fontWeight: "700",
    },
    ringsMainRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
    },
    ringsSvgContainer: {
      width: 152,
      height: 152,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    ringsCenterOverlay: {
      position: "absolute",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 14,
    },
    ringsCenterPercent: {
      color: p.textPrimary,
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: -0.6,
      fontVariant: ["tabular-nums"],
    },
    ringsCenterSub: {
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.7,
      marginTop: 2,
    },
    singleGoalInfoCol: {
      flex: 1,
      gap: 6,
    },
    singleGoalBadgeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    ringDot: {
      width: 9,
      height: 9,
      borderRadius: 4.5,
    },
    singleGoalTitle: {
      color: p.textSecondary,
      fontSize: 13.5,
      fontWeight: "600",
    },
    singleGoalValueLine: {
      marginTop: 2,
    },
    singleGoalCurrent: {
      color: p.textPrimary,
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: -0.5,
      fontVariant: ["tabular-nums"],
    },
    singleGoalTarget: {
      color: p.textTertiary,
      fontSize: 13,
      fontWeight: "600",
    },
    singleGoalRemaining: {
      color: p.textSecondary,
      fontSize: 12.5,
      fontWeight: "500",
      lineHeight: 17,
    },
    singleGoalMetaRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 2,
    },
    singleGoalMetaChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.surfaceInset,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    singleGoalMetaText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    ringsCardDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: p.hairline,
    },
    ringsFooterRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    ringsFooterLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flex: 1,
      minWidth: 0,
    },
    ringsFooterText: {
      fontSize: 12.5,
      fontWeight: "600",
      flexShrink: 1,
    },
    celebrateBtn: {
      minHeight: 36,
      paddingHorizontal: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    celebrateLink: {
      color: p.accent,
      fontSize: 13,
      fontWeight: "700",
    },
    syncStatusStrip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingTop: 2,
    },
    syncStatusText: {
      color: p.textTertiary,
      fontSize: 11.5,
      fontWeight: "500",
      flex: 1,
    },
    syncNowLink: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: p.surfaceInset,
    },
    syncNowLinkText: {
      color: "#007AFF",
      fontSize: 11.5,
      fontWeight: "700",
    },
    historyTabsRow: {
      flexDirection: "row",
      gap: 6,
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      padding: 3,
    },
    historyTabBtn: {
      flex: 1,
      minHeight: 36,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
    },
    historyTabBtnActive: {
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    historyTabText: {
      color: p.textSecondary,
      fontSize: 12.5,
      fontWeight: "600",
    },
    historyTabTextActive: {
      color: p.textPrimary,
      fontWeight: "700",
    },
    historyStatsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    historyStatCell: {
      flex: 1,
      minWidth: 72,
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 8,
      alignItems: "center",
      gap: 3,
    },
    historyStatLabel: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "600",
    },
    historyStatValue: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    metricsDuoRow: {
      flexDirection: "row",
      gap: 12,
    },
    metricDuoCard: {
      flex: 1,
      backgroundColor: p.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: p.border,
      padding: 15,
      gap: 6,
    },
    metricDuoCardActivePink: {
      borderColor: p.accentBorder,
    },
    metricDuoCardActiveBlue: {
      borderColor: p.linkBorder,
    },
    metricDuoHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 4,
    },
    metricDuoTitleWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    metricDuoTitle: {
      fontSize: 13,
      fontWeight: "700",
    },
    metricDuoRightMeta: {
      color: p.textTertiary,
      fontSize: 11,
      fontWeight: "600",
      flexShrink: 1,
    },
    metricDuoBigValue: {
      color: p.textPrimary,
      fontSize: 25,
      fontWeight: "700",
      letterSpacing: -0.5,
      fontVariant: ["tabular-nums"],
      marginTop: 2,
    },
    metricDuoUnit: {
      color: p.textSecondary,
      fontSize: 14,
      fontWeight: "600",
    },
    metricDuoSubtext: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    metricBarTrack: {
      height: 6,
      backgroundColor: p.track,
      borderRadius: 3,
      overflow: "hidden",
      marginTop: 6,
    },
    metricBarFill: {
      height: "100%",
      borderRadius: 3,
    },
    quickActionsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 10,
    },
    quickActionTile: {
      flex: 1,
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingVertical: 14,
      paddingHorizontal: 6,
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
      minHeight: 102,
    },
    quickActionIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    quickActionLabel: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "600",
      textAlign: "center",
      lineHeight: 15,
    },
    scheduleCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: 14,
    },
    scheduleHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    scheduleHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    scheduleHeaderTitle: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.7,
    },
    viewAllLink: {
      color: p.accent,
      fontSize: 13,
      fontWeight: "600",
    },
    scheduleList: {
      gap: 10,
    },
    scheduleItemCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: p.surfaceInset,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      padding: 13,
      gap: 12,
    },
    scheduleItemIconWrap: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
    },
    scheduleItemInfo: {
      flex: 1,
      gap: 3,
    },
    scheduleItemTitle: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "600",
    },
    scheduleItemSub: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    scheduleStatusPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
    },
    scheduleStatusCompleted: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
    },
    scheduleStatusUpcoming: {
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
    },
    scheduleStatusText: {
      fontSize: 11,
      fontWeight: "700",
    },
    scheduleStatusTextCompleted: {
      color: p.success,
    },
    scheduleStatusTextUpcoming: {
      color: p.accent,
    },
    membershipExpiryCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: p.border,
      padding: 16,
      gap: 12,
    },
    membershipExpiryBody: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: p.surfaceInset,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      padding: 13,
      gap: 12,
    },
    membershipExpiryInfo: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    membershipExpiryPlanName: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "700",
    },
    membershipExpiryDateLine: {
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
    membershipExpirySubLine: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    membershipRenewPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      alignItems: "center",
      justifyContent: "center",
    },
    membershipRenewPillText: {
      color: p.white,
      fontSize: 11.5,
      fontWeight: "700",
    },
    membershipReminderStrip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    membershipReminderText: {
      fontSize: 11.5,
      fontWeight: "600",
      flex: 1,
    },
    trainerCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 15,
      gap: 10,
    },
    trainerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flex: 1,
    },
    trainerAvatarRing: {
      width: 48,
      height: 48,
      borderRadius: 24,
      padding: 2,
      backgroundColor: p.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    trainerAvatarInner: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: p.link,
      alignItems: "center",
      justifyContent: "center",
    },
    trainerAvatarText: {
      color: p.white,
      fontSize: 15,
      fontWeight: "700",
    },
    trainerTextWrap: {
      flex: 1,
      gap: 3,
    },
    trainerNameRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      flexWrap: "wrap",
    },
    trainerName: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "700",
    },
    headCoachBadge: {
      backgroundColor: p.surfaceInset,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 6,
    },
    headCoachBadgeText: {
      color: p.textSecondary,
      fontSize: 10.5,
      fontWeight: "600",
    },
    trainerSlotText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    trainerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    messageTrainerBtn: {
      backgroundColor: p.accent,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
    },
    messageTrainerBtnText: {
      color: p.white,
      fontSize: 13,
      fontWeight: "600",
    },
    trainerCalendarBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      alignItems: "center",
      justifyContent: "center",
    },
    scheduleEmptyBox: {
      paddingVertical: 24,
      paddingHorizontal: 16,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    scheduleEmptyText: {
      color: p.textSecondary,
      fontSize: 13.5,
      fontWeight: "500",
      textAlign: "center",
    },
  });
