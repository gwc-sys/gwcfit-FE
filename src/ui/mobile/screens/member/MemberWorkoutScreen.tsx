import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import type * as React from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import {
  buildAssignedWorkoutMeta,
  filterAssignedWorkouts,
  formatCompactTrainerName,
  type AssignedExerciseItem,
  type AssignedPlanFilter,
  type AssignedWorkoutCardMeta,
} from "../../../../utils/assignedWorkoutPlans";
import {
  computeDayWorkoutGoalData,
  computeWorkoutGoalSummary,
  DEFAULT_WORKOUT_GOAL_TARGETS,
  formatWorkoutDuration,
  WORKOUT_GOAL_METRIC_OPTIONS,
  type DayWorkoutGoalData,
  type WorkoutGoalMetric,
  type WorkoutGoalSummaryComputation,
  type WorkoutGoalTargets,
} from "../../../../utils/workoutGoalMetrics";
import {
  buildScrollableCalendarDays,
  buildSubscriptionCalendarWeeks,
  formatCalendarMonthYear,
  formatCalendarShortDate,
  getCalendarSourceLabel,
  normalizeWeeklySlot,
  resolveSelectedCalendarDay,
  resolveWorkoutForCalendarDay,
  slotKeyOf,
  type CalendarWeekGroup,
  type ResolvedCalendarDay,
} from "../../../../utils/calendarWorkoutSchedule";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { GenderWorkoutIllustration } from "../../../../components/GenderWorkoutIllustration";
import { WorkoutLivePill } from "../../../../components/WorkoutLivePill";
import { WorkoutWarmupCard } from "../../../../components/WorkoutWarmupCard";
import { Pressable } from "../../components/NativePressable";
import {
  buildLiveTrackSnapshot,
  getLiveTrackModeLabel,
  getNextLiveTrackMode,
  LIVE_TRACK_MODE_ORDER,
  type LiveTrackIslandIconName,
  type LiveTrackPillMode,
  type WarmupLiveTelemetry,
  type WorkoutLiveTrackSnapshot,
} from "../../../../utils/workoutLiveTrack";
import {
  normalizeWorkoutGender,
  resolveGenderExerciseMedia,
} from "../../../../utils/genderWorkoutMedia";
import {
  resolveWarmupForDaySlot,
  resolveWarmupForWorkout,
} from "../../../../utils/workoutWarmup";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";

import type { useMemberWorkoutScreenPresentation } from "../../../../screens/member/MemberWorkoutScreen";
import type {
  DefaultWorkoutProgramKey,
  MemberClass,
  MemberWorkout,
  MemberWorkoutScheduleOverview,
  UpcomingWorkoutDaySlot,
} from "../../../../types/member";

export {
  ButtonView,
  MetricView,
  WorkoutCardView,
  StateView,
} from "../../../web/pages/member/MemberWorkoutScreen";

type WorkoutTabSegment = "plans" | "classes";

type WorkoutLiveTrackViewModel = {
  isLiveTracking: boolean;
  activeMode?: LiveTrackPillMode;
  snapshot?: WorkoutLiveTrackSnapshot | null;
  liveSeconds: number;
  transport: "native_live_activity" | "local_notification" | "in_app_only";
  lockScreenStatusText: string;
  lockScreenReason: string | null;
  toggleLiveTrack?: () => void;
  stopLiveTrack: () => void;
  cycleLiveMode?: () => void;
  cycleLiveMetric?: () => void;
};

const FALLBACK_WORKOUT_TARGETS: WorkoutGoalTargets = {
  durationMinutes: 45,
  completedWorkouts: 1,
  consistencyPercent: 100,
  caloriesKcal: 250,
};

const FALLBACK_WORKOUT_OPTIONS: ReadonlyArray<{
  key: WorkoutGoalMetric;
  label: string;
  tabLabel: string;
  shortLabel: string;
  unit: string;
  accentColor: string;
  trackColor: string;
}> = [
  { key: "duration", label: "Total Duration", tabLabel: "Duration", shortLabel: "DURATION", unit: "min", accentColor: "#007AFF", trackColor: "rgba(0, 122, 255, 0.16)" },
  { key: "completed", label: "Complete Workout", tabLabel: "Workout", shortLabel: "WORKOUT", unit: "workouts", accentColor: "#E91E63", trackColor: "rgba(233, 30, 99, 0.16)" },
  { key: "consistency", label: "Monthly Consistency", tabLabel: "Consistency", shortLabel: "MONTHLY", unit: "%", accentColor: "#34C759", trackColor: "rgba(52, 199, 89, 0.16)" },
  { key: "calories", label: "Active Energy", tabLabel: "Energy", shortLabel: "ENERGY", unit: "kcal", accentColor: "#FF3B30", trackColor: "rgba(255, 59, 48, 0.16)" },
];

function resolveWorkoutGoalSummary(
  input: {
    completed: number;
    consistency: number;
    calories: number;
    duration: number;
    monthlyCompletedDays?: number | null;
    monthlyTargetDays?: number | null;
    monthLabel?: string | null;
  },
  metric: WorkoutGoalMetric,
  rawTargets: WorkoutGoalTargets,
  customDurationFormatter?: (minutes: number) => string,
): WorkoutGoalSummaryComputation {
  if (typeof computeWorkoutGoalSummary === "function") {
    return computeWorkoutGoalSummary(input, metric, rawTargets, customDurationFormatter);
  }
  const safeCompleted = Math.max(0, Math.round(input.completed || 0));
  const safeConsistency = Math.max(0, Math.min(100, Math.round(input.consistency || 0)));
  const safeCalories = Math.max(0, Math.round(input.calories || 0));
  const safeDuration = Math.max(0, Math.round(input.duration || 0));

  const targets = { ...FALLBACK_WORKOUT_TARGETS, ...rawTargets };
  const completedPercent =
    targets.completedWorkouts > 0 ? Math.round((safeCompleted * 100) / targets.completedWorkouts) : 0;
  const consistencyPercent =
    targets.consistencyPercent > 0 ? Math.round((safeConsistency * 100) / targets.consistencyPercent) : 0;
  const caloriesPercent =
    targets.caloriesKcal > 0 ? Math.round((safeCalories * 100) / targets.caloriesKcal) : 0;
  const durationPercent =
    targets.durationMinutes > 0 ? Math.round((safeDuration * 100) / targets.durationMinutes) : 0;
  const durationDisplay = customDurationFormatter
    ? customDurationFormatter(safeDuration)
    : formatDurationMinutes(safeDuration);
  const durGoalHrs = Math.floor(targets.durationMinutes / 60);
  const durGoalMins = targets.durationMinutes % 60;
  const durationGoalDisplay =
    durGoalHrs > 0 ? (durGoalMins === 0 ? `${durGoalHrs}h` : `${durGoalHrs}h ${durGoalMins}m`) : `${durGoalMins}m`;
  const caloriesDisplay = safeCalories.toLocaleString("en-US");
  const caloriesGoalDisplay = targets.caloriesKcal.toLocaleString("en-US");
  const monthLabel = input.monthLabel ?? null;
  const monthShort = monthLabel ? monthLabel.split(/\s+/)[0] ?? "" : "";
  const monthlyCompletedDays = input.monthlyCompletedDays ?? null;
  const monthlyTargetDays = input.monthlyTargetDays ?? null;

  const activeRing =
    metric === "completed"
      ? {
          metric: "completed" as const,
          label: "Complete Workout",
          shortLabel: "WORKOUT",
          accentColor: "#E91E63",
          trackColor: "rgba(233, 30, 99, 0.16)",
          currentValue: safeCompleted,
          targetValue: targets.completedWorkouts,
          formattedCurrent: safeCompleted.toLocaleString("en-US"),
          formattedTarget: targets.completedWorkouts.toLocaleString("en-US"),
          centerValueText: `${safeCompleted} / ${targets.completedWorkouts}`,
          targetSuffix:
            targets.completedWorkouts > 0
              ? ` / ${targets.completedWorkouts} ${targets.completedWorkouts === 1 ? "workout" : "workouts"}`
              : " • No workout today",
          unit: targets.completedWorkouts === 1 ? "workout" : "workouts",
          percent: completedPercent,
          ringFillPercent:
            targets.completedWorkouts > 0 && safeCompleted > 0 ? clampPercent(completedPercent, 3, 100) : 0,
          remainingText:
            targets.completedWorkouts === 0
              ? "No workout assigned today"
              : completedPercent >= 100
                ? "Today's workout completed!"
                : `${Math.max(0, targets.completedWorkouts - safeCompleted)} left today`,
          isComplete: targets.completedWorkouts > 0 && completedPercent >= 100,
        }
      : metric === "consistency"
        ? {
            metric: "consistency" as const,
            label: "Monthly Consistency",
            shortLabel: monthShort ? `${monthShort.toUpperCase()} MONTH` : "MONTHLY",
            accentColor: "#34C759",
            trackColor: "rgba(52, 199, 89, 0.16)",
            currentValue: safeConsistency,
            targetValue: targets.consistencyPercent,
            formattedCurrent: `${safeConsistency}%`,
            formattedTarget:
              monthlyCompletedDays !== null && monthlyTargetDays !== null
                ? `${monthlyCompletedDays}/${monthlyTargetDays} days`
                : `${targets.consistencyPercent}%`,
            centerValueText:
              monthlyCompletedDays !== null && monthlyTargetDays !== null
                ? `${monthlyCompletedDays}/${monthlyTargetDays} days`
                : `${safeConsistency}%`,
            targetSuffix:
              monthlyCompletedDays !== null && monthlyTargetDays !== null
                ? ` • ${monthlyCompletedDays}/${monthlyTargetDays} days${monthShort ? ` (${monthShort})` : ""}`
                : ` / ${targets.consistencyPercent}%`,
            unit: "%",
            percent: consistencyPercent,
            ringFillPercent: safeConsistency > 0 ? clampPercent(consistencyPercent, 3, 100) : 0,
            remainingText:
              consistencyPercent >= 100
                ? `100% consistent in ${monthShort || "this month"}!`
                : monthlyCompletedDays !== null && monthlyTargetDays !== null
                  ? `${monthlyCompletedDays} of ${monthlyTargetDays} days completed in ${monthShort || "this month"}`
                  : `${Math.max(0, targets.consistencyPercent - safeConsistency)}% more this month`,
            isComplete: consistencyPercent >= 100,
          }
        : metric === "calories"
          ? {
              metric: "calories" as const,
              label: "Active Energy",
              shortLabel: "ENERGY",
              accentColor: "#FF3B30",
              trackColor: "rgba(255, 59, 48, 0.16)",
              currentValue: safeCalories,
              targetValue: targets.caloriesKcal,
              formattedCurrent: caloriesDisplay,
              formattedTarget: caloriesGoalDisplay,
              centerValueText: `${caloriesDisplay} kcal`,
              targetSuffix:
                targets.caloriesKcal > 0 ? ` / ${caloriesGoalDisplay} kcal` : " kcal • Rest day",
              unit: "kcal",
              percent: caloriesPercent,
              ringFillPercent:
                targets.caloriesKcal > 0 && safeCalories > 0 ? clampPercent(caloriesPercent, 3, 100) : 0,
              remainingText:
                targets.caloriesKcal === 0
                  ? "No workout scheduled today"
                  : caloriesPercent >= 100
                    ? "Today's energy goal reached!"
                    : `${Math.max(0, targets.caloriesKcal - safeCalories).toLocaleString("en-US")} kcal left today`,
              isComplete: targets.caloriesKcal > 0 && caloriesPercent >= 100,
            }
          : {
              metric: "duration" as const,
              label: "Total Duration",
              shortLabel: "DURATION",
              accentColor: "#007AFF",
              trackColor: "rgba(0, 122, 255, 0.16)",
              currentValue: safeDuration,
              targetValue: targets.durationMinutes,
              formattedCurrent: durationDisplay,
              formattedTarget: durationGoalDisplay,
              centerValueText: durationDisplay,
              targetSuffix:
                targets.durationMinutes > 0 ? ` / ${durationGoalDisplay}` : " • Rest day",
              unit: "min",
              percent: durationPercent,
              ringFillPercent:
                targets.durationMinutes > 0 && safeDuration > 0 ? clampPercent(durationPercent, 3, 100) : 0,
              remainingText:
                targets.durationMinutes === 0
                  ? "No workout scheduled today"
                  : durationPercent >= 100
                    ? "Today's duration reached!"
                    : `${formatDurationMinutes(Math.max(0, targets.durationMinutes - safeDuration))} left today`,
              isComplete: targets.durationMinutes > 0 && durationPercent >= 100,
            };

  return {
    completed: safeCompleted,
    completedGoal: targets.completedWorkouts,
    completedPercent,
    completedBarPercent:
      targets.completedWorkouts > 0 && safeCompleted > 0 ? clampPercent(completedPercent, 4, 100) : 0,
    consistency: safeConsistency,
    consistencyGoal: targets.consistencyPercent,
    consistencyPercent,
    consistencyBarPercent: safeConsistency > 0 ? clampPercent(consistencyPercent, 4, 100) : 0,
    monthlyCompletedDays,
    monthlyTargetDays,
    monthLabel,
    monthShort,
    calories: safeCalories,
    caloriesGoal: targets.caloriesKcal,
    caloriesDisplay,
    caloriesGoalDisplay,
    caloriesPercent,
    caloriesBarPercent:
      targets.caloriesKcal > 0 && safeCalories > 0 ? clampPercent(caloriesPercent, 4, 100) : 0,
    duration: safeDuration,
    durationGoal: targets.durationMinutes,
    durationDisplay,
    durationGoalDisplay,
    durationPercent,
    durationBarPercent:
      targets.durationMinutes > 0 && safeDuration > 0 ? clampPercent(durationPercent, 4, 100) : 0,
    activeRing,
  };
}

function fallbackTitleCase(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  return raw
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => (/^[A-Z0-9]{2,5}$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

function resolveAssignedWorkoutMeta(
  workout: MemberWorkout,
  fallbackTrainerName?: string | null,
): AssignedWorkoutCardMeta {
  if (typeof buildAssignedWorkoutMeta === "function") {
    return buildAssignedWorkoutMeta(workout, fallbackTrainerName);
  }
  const planName = workout.workout_plan_name?.trim() || "Assigned Workout";
  const lowerStatus = (workout.completion_status ?? "").toLowerCase();
  const isCompleted = lowerStatus.includes("complete");
  const status = isCompleted ? "completed" : lowerStatus.includes("progress") ? "in_progress" : "assigned";
  const statusLabel = isCompleted ? "Completed" : status === "in_progress" ? "In Progress" : "Assigned";
  const exercises = extractExercisesFallback(workout);
  const totalExercises = exercises.length;
  const totalSets = exercises.reduce((sum, item) => sum + item.sets, 0);
  const rawGoal = workout.goal?.trim() || workout.category?.trim() || "";
  const goalMatches =
    rawGoal.length > 0 &&
    (rawGoal.toLowerCase() === planName.toLowerCase() ||
      planName.toLowerCase().includes(rawGoal.toLowerCase()));
  const focusTag = rawGoal && !goalMatches ? fallbackTitleCase(rawGoal) : null;
  const isDefaultPlan = Boolean(workout.is_default_plan || workout.workout_source === "default");
  const isScheduledToday = workout.is_assigned_today === true;
  const levelLabel = fallbackTitleCase(workout.level);
  const rawTrainer = isDefaultPlan
    ? (workout.trainer_name ?? "").trim()
    : (workout.trainer_name ?? fallbackTrainerName ?? "").trim();
  const trainerLabel = isDefaultPlan && !rawTrainer
    ? "PulseFit Default Plan"
    : !rawTrainer
      ? "Assigned by Coach"
      : /^(trainer|coach)\b/i.test(rawTrainer)
        ? `Assigned by ${rawTrainer}`
        : `Assigned by Coach ${rawTrainer}`;
  const rawDays = Array.isArray(workout.scheduled_days)
    ? workout.scheduled_days.map((d) => String(d ?? "").trim().slice(0, 3)).filter(Boolean)
    : [];
  const scheduledDaysLabel =
    rawDays.length === 0 ? null : rawDays.length === 2 ? `${rawDays[0]} & ${rawDays[1]}` : rawDays.join(" · ");
  const weeklyFrequency =
    typeof workout.weekly_frequency === "number" && workout.weekly_frequency > 0
      ? Math.round(workout.weekly_frequency)
      : rawDays.length || 1;
  const weeklyFrequencyLabel = isDefaultPlan || rawDays.length > 0 ? `${weeklyFrequency}x / wk` : null;
  const completedThisWeek = Math.max(0, Math.round(Number(workout.completed_this_week) || 0));
  const explicitDuration = getWorkoutDurationMins(workout);
  const durationMins = explicitDuration ?? (totalExercises > 0 ? Math.max(15, totalExercises * 8) : null);
  return {
    planName,
    status,
    statusLabel,
    isCompleted,
    focusTag,
    levelLabel,
    trainerLabel,
    durationMins,
    durationIsEstimated: explicitDuration === null && durationMins !== null,
    exercises,
    totalExercises,
    totalSets,
    consistencyPercent: Math.max(0, Math.min(100, Math.round(Number(workout.weekly_consistency) || 0))),
    completedSessions: Math.max(0, Math.round(Number(workout.completed_workouts) || 0)),
    trainerNotes: workout.trainer_notes?.trim() || null,
    isDefaultPlan,
    isScheduledToday,
    scheduledDaysLabel,
    weeklyFrequency,
    weeklyFrequencyLabel,
    completedThisWeek,
    repeatSummary: workout.repeat_summary?.trim() || null,
  };
}

function resolveFilteredWorkouts(
  workouts: MemberWorkout[],
  filter: AssignedPlanFilter,
): MemberWorkout[] {
  if (typeof filterAssignedWorkouts === "function") {
    return filterAssignedWorkouts(workouts, filter);
  }
  if (filter === "all") return workouts;
  return workouts.filter((w) => {
    const done = (w.completion_status ?? "").toLowerCase().includes("complete");
    return filter === "completed" ? done : !done;
  });
}

function safeFormatShortDate(iso?: string | null): string {
  if (typeof formatCalendarShortDate === "function") return formatCalendarShortDate(iso);
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  return m >= 0 && m <= 11 && Number.isFinite(d) ? `${months[m]} ${d}` : iso;
}

function safeFormatMonthYear(iso?: string | null): string {
  if (typeof formatCalendarMonthYear === "function") return formatCalendarMonthYear(iso);
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(parts[1]) - 1;
  return m >= 0 && m <= 11 ? `${months[m]} ${parts[0]}` : iso;
}

function safeNormalizeWeeklySlot(
  slot: any,
  hasTrainerWorkouts = false,
): ResolvedCalendarDay {
  if (typeof normalizeWeeklySlot === "function") {
    return normalizeWeeklySlot(slot, hasTrainerWorkouts);
  }
  const isExpired = slot?.source === "expired" || slot?.is_subscription_valid === false;
  const source = isExpired
    ? "expired"
    : slot?.is_rest_day || slot?.source === "rest"
      ? "rest"
      : slot?.source === "trainer"
        ? "trainer"
        : slot?.source === "default"
          ? "default"
          : hasTrainerWorkouts
            ? "trainer"
            : "default";
  return {
    key: slot?.workout_date || slot?.day || "",
    workoutDate: slot?.workout_date ?? null,
    dateLabel: slot?.date_label ?? safeFormatShortDate(slot?.workout_date),
    day: slot?.day ?? "",
    shortDay: slot?.short_day ?? "",
    relativeLabel: slot?.is_today ? "Today" : null,
    source,
    assignmentScope: slot?.assignment_scope ?? (source === "trainer" ? "recurring" : source),
    isToday: Boolean(slot?.is_today),
    isRestDay: Boolean(slot?.is_rest_day || source === "rest"),
    isSubscriptionValid: !isExpired,
    workoutPlanUuid: slot?.workout_plan_uuid ?? null,
    workoutKey: slot?.workout_key ?? null,
    workoutTitle: slot?.workout_title ?? "Workout",
    focus: slot?.focus ?? "",
    trainerName: slot?.trainer_name ?? null,
    durationMinutes: slot?.duration_minutes ?? 0,
    exerciseCount: 0,
    completed: Boolean(slot?.completed_this_week),
  };
}

function safeResolveSelectedCalendarDay(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
  selectedKey: string | null,
): ResolvedCalendarDay | null {
  if (typeof resolveSelectedCalendarDay === "function") {
    return resolveSelectedCalendarDay(schedule, selectedKey);
  }
  if (!schedule) return null;
  const weekSlots = Array.isArray(schedule.weekly_schedule)
    ? schedule.weekly_schedule.map((s) => safeNormalizeWeeklySlot(s, Boolean(schedule.has_trainer_workouts)))
    : [];
  if (selectedKey) {
    const found = weekSlots.find((s) => s.key === selectedKey || s.day === selectedKey);
    if (found) return found;
  }
  return weekSlots.find((s) => s.isToday) ?? weekSlots[0] ?? null;
}

function safeBuildCalendarWeeks(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
): CalendarWeekGroup[] {
  if (typeof buildSubscriptionCalendarWeeks === "function") {
    return buildSubscriptionCalendarWeeks(schedule);
  }
  return [];
}

function safeBuildScrollableCalendarDays(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
): ResolvedCalendarDay[] {
  if (typeof buildScrollableCalendarDays === "function") {
    return buildScrollableCalendarDays(schedule);
  }
  if (!schedule || !Array.isArray(schedule.weekly_schedule)) return [];
  return schedule.weekly_schedule.map((s) =>
    safeNormalizeWeeklySlot(s, Boolean(schedule.has_trainer_workouts)),
  );
}

function safeResolveWorkoutForCalendarDay(
  workouts: MemberWorkout[],
  selectedDay: ResolvedCalendarDay | null,
): MemberWorkout | null {
  if (typeof resolveWorkoutForCalendarDay === "function") {
    return resolveWorkoutForCalendarDay(workouts, selectedDay);
  }
  if (!selectedDay || selectedDay.isRestDay || !selectedDay.isSubscriptionValid) return null;
  if (selectedDay.workoutPlanUuid) {
    const byId = workouts.find((w) => w.workout_plan_uuid === selectedDay.workoutPlanUuid);
    if (byId) return byId;
  }
  return null;
}

function safeGetCalendarSourceLabel(day: ResolvedCalendarDay): string {
  if (typeof getCalendarSourceLabel === "function") return getCalendarSourceLabel(day);
  if (!day.isSubscriptionValid || day.source === "expired") return "Sub Ended";
  if (day.isRestDay || day.source === "rest") return "Rest Day";
  if (day.source === "trainer") {
    if (day.assignmentScope === "date") return "Trainer · Date";
    if (day.assignmentScope === "week") return "Trainer · Week";
    return "Trainer Assigned";
  }
  return "Default Workout";
}

function resolveCompactTrainerName(rawTrainer?: string | null, isDefaultPlan = false): string {
  if (typeof formatCompactTrainerName === "function") {
    return formatCompactTrainerName(rawTrainer, isDefaultPlan);
  }
  const cleaned = rawTrainer?.trim();
  if (!cleaned) return isDefaultPlan ? "Default Plan" : "Coach";
  return /^(trainer|coach)\b/i.test(cleaned) ? cleaned : `Coach ${cleaned}`;
}

function extractExercisesFallback(workout: MemberWorkout): AssignedExerciseItem[] {
  const candidates: Record<string, unknown>[] = [];
  const pushValid = (arr: unknown[]) => {
    for (const raw of arr) {
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const rec = raw as Record<string, unknown>;
        const nm = String(rec.name ?? rec.title ?? rec.exercise_name ?? rec.exercise ?? "").trim();
        if (nm) candidates.push(rec);
      }
    }
  };
  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  if (todayObj && Array.isArray(todayObj.exercises)) pushValid(todayObj.exercises);
  const workoutRecord = workout as unknown as Record<string, unknown>;
  if (!candidates.length && Array.isArray(workoutRecord.exercises)) pushValid(workoutRecord.exercises);
  if (!candidates.length && Array.isArray(workout.sessions) && workout.sessions.length) {
    for (const sess of workout.sessions) {
      if (sess && typeof sess === "object" && Array.isArray((sess as Record<string, unknown>).exercises)) {
        pushValid((sess as Record<string, unknown>).exercises as unknown[]);
      }
    }
    if (!candidates.length) pushValid(workout.sessions);
  }
  if (!candidates.length && Array.isArray(workout.weekly_plan) && workout.weekly_plan.length) {
    for (const day of workout.weekly_plan) {
      if (day && typeof day === "object" && Array.isArray((day as Record<string, unknown>).exercises)) {
        pushValid((day as Record<string, unknown>).exercises as unknown[]);
      }
    }
    if (!candidates.length) pushValid(workout.weekly_plan);
  }
  if (!candidates.length && todayObj && typeof todayObj === "object") {
    pushValid([todayObj]);
  }
  return candidates.map((item) => {
    const name = String(item.name ?? item.title ?? item.exercise_name ?? item.exercise ?? "").trim();
    const sets = Math.max(1, Number(item.sets ?? item.target_sets ?? 3) || 3);
    const rawReps = String(item.reps ?? item.target_reps ?? item.rep_range ?? "12").trim();
    const repsNumeric = rawReps.replace(/\s*reps?$/i, "").trim();
    const repsText = /\b(rep|sec|s|min|m)\b/i.test(rawReps) ? rawReps : `${rawReps} reps`;
    const rawRest = String(item.rest ?? item.rest_time ?? item.rest_seconds ?? "").trim();
    const restText = rawRest ? (/^\d+$/.test(rawRest) ? `${rawRest}s rest` : /rest/i.test(rawRest) ? rawRest : `${rawRest} rest`) : null;
    const rawEq = String(item.equipment ?? "").trim();
    const equipment = rawEq && rawEq.toLowerCase() !== "gym equipment" ? rawEq : null;
    const muscleGroup = String(item.group ?? item.category ?? item.focus ?? "").trim() || null;
    const slug = String(item.slug ?? item.exerciseId ?? item.exercise_id ?? "").trim() || null;
    const gender = String(item.gender ?? "").trim() || null;
    return {
      name,
      slug,
      gender,
      sets,
      repsText,
      setsRepsCompact: `${sets} × ${repsNumeric}`,
      setsRepsLong: `${sets} sets × ${repsText}`,
      restText,
      equipment,
      muscleGroup,
      completed: Boolean(item.completed),
    };
  });
}

function getInitials(name?: string | null, fallback = "GR"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function clampPercent(value: number, min = 0, max = 100): number {
  return Math.min(Math.max(value, min), max);
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Number.isFinite(totalSeconds) ? Math.floor(totalSeconds) : 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatDurationMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
}

function getWorkoutDurationMins(workout: MemberWorkout): number | null {
  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  const rawDuration = Number(
    todayObj?.duration_minutes ?? todayObj?.duration ?? (workout as any)?.duration_minutes ?? 0,
  );
  if (rawDuration > 0) return Math.round(rawDuration);
  return null;
}

function getClassCategoryBadgeStyle(classType: string, index: number) {
  const lower = classType.toLowerCase();
  if (lower.includes("yoga") || lower.includes("flex") || lower.includes("pilates") || index === 1) {
    return {
      bg: "rgba(52, 199, 89, 0.14)",
      border: "rgba(52, 199, 89, 0.35)",
      text: "#34C759",
    };
  }
  if (lower.includes("spin") || lower.includes("cycl") || lower.includes("aqua") || index >= 2) {
    return {
      bg: "rgba(0, 122, 255, 0.15)",
      border: "rgba(0, 122, 255, 0.35)",
      text: "#007AFF",
    };
  }
  return {
    bg: "rgba(233, 30, 99, 0.15)",
    border: "rgba(233, 30, 99, 0.35)",
    text: "#E91E63",
  };
}

export function MemberWorkoutScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberWorkoutScreenPresentation> | any;
}): React.ReactNode {
  const { width = 390, height = 844, fontScale = 1 } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberWorkoutStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;
  const rawRouteParams =
    model && typeof model === "object" && "props" in model
      ? (model.props?.routeParams ?? model.props?.route?.params ?? null)
      : null;
  const initialSegment: WorkoutTabSegment =
    rawRouteParams?.tab === "classes" || rawRouteParams?.tab === "schedule"
      ? "classes"
      : "plans";

  const externalLiveTrack: WorkoutLiveTrackViewModel | undefined =
    model && typeof model === "object" && "props" in model
      ? (model.props?.liveTrack as WorkoutLiveTrackViewModel | undefined)
      : undefined;

  const [activeSegment, setActiveSegment] = useState<WorkoutTabSegment>(initialSegment);
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(
    rawRouteParams?.workoutPlanUuid ?? null,
  );
  const [planFilter, setPlanFilter] = useState<AssignedPlanFilter>("all");
  const [selectedCalendarKey, setSelectedCalendarKey] = useState<string | null>(null);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [splitPickerExpanded, setSplitPickerExpanded] = useState(false);
  const [calendarScrollRef] = useState<{
    current: { scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void } | null;
  }>(() => ({ current: null }));
  const [calendarScrollX] = useState<{ current: number }>(() => ({ current: 0 }));
  const [didAutoScrollToday] = useState<{ current: boolean }>(() => ({ current: false }));
  const [showAllExercisesMap, setShowAllExercisesMap] = useState<Record<string, boolean>>({});
  const [completedWarmupByPlan, setCompletedWarmupByPlan] = useState<Record<string, number>>({});
  const [localIsLiveTracking, setLocalIsLiveTracking] = useState(false);
  const [localLiveMode, setLocalLiveMode] = useState<LiveTrackPillMode>("warmup");
  const [localWarmupLive, setLocalWarmupLive] = useState<WarmupLiveTelemetry | null>(null);
  const [localWarmupStopSignal, setLocalWarmupStopSignal] = useState(0);
  const [localStartedAtMs, setLocalStartedAtMs] = useState<number | null>(null);
  const [localLiveSeconds, setLocalLiveSeconds] = useState(0);
  const [localGoalMetric, setLocalGoalMetric] = useState<WorkoutGoalMetric>("duration");

  useEffect(() => {
    if (!rawRouteParams) return;
    if (rawRouteParams.tab === "classes" || rawRouteParams.tab === "schedule") {
      setActiveSegment("classes");
    } else if (rawRouteParams.tab === "plans") {
      setActiveSegment("plans");
    }
    if (rawRouteParams.workoutPlanUuid) {
      setExpandedWorkoutId(rawRouteParams.workoutPlanUuid);
    }
  }, [rawRouteParams?.tab, rawRouteParams?.workoutPlanUuid]);

  useEffect(() => {
    if (externalLiveTrack || !localIsLiveTracking || localStartedAtMs === null) return;
    const syncElapsed = () => {
      const diff = Math.floor((Date.now() - localStartedAtMs) / 1000);
      setLocalLiveSeconds(diff > 0 ? diff : 0);
    };
    syncElapsed();
    const interval = setInterval(syncElapsed, 1000);
    return () => clearInterval(interval);
  }, [externalLiveTrack, localIsLiveTracking, localStartedAtMs]);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const props = model.props as any;
  const query = props.query;
  const memberGenderRaw: string | null = props.memberGender ?? props.profile?.gender ?? null;
  const effectiveMemberGender: "Male" | "Female" =
    typeof normalizeWorkoutGender === "function"
      ? normalizeWorkoutGender(memberGenderRaw)
      : String(memberGenderRaw ?? "").trim().toLowerCase().startsWith("f")
        ? "Female"
        : "Male";
  const workoutScheduleQuery = props.workoutScheduleQuery;
  const workoutSchedule: MemberWorkoutScheduleOverview | null =
    props.workoutSchedule ?? workoutScheduleQuery?.data ?? null;
  const scheduleWeekOffset: number =
    typeof props.scheduleWeekOffset === "number"
      ? props.scheduleWeekOffset
      : (workoutSchedule?.week_offset ?? 0);
  const setScheduleWeekOffset = props.setScheduleWeekOffset;
  const selectDefaultProgram = props.selectDefaultProgram;
  const maxWeekOffset: number = workoutSchedule?.max_week_offset ?? 0;
  const hasCalendarMode = Boolean(workoutSchedule);
  const scrollableCalendarDays: ResolvedCalendarDay[] = hasCalendarMode
    ? safeBuildScrollableCalendarDays(workoutSchedule)
    : [];
  const calendarWeeks: CalendarWeekGroup[] = hasCalendarMode
    ? safeBuildCalendarWeeks(workoutSchedule)
    : [];
  const selectedCalendarDay: ResolvedCalendarDay | null = hasCalendarMode
    ? safeResolveSelectedCalendarDay(workoutSchedule, selectedCalendarKey)
    : null;
  const CALENDAR_ITEM_STEP = 58; // 50px pill + 8px gap
  const todayDayIndex = scrollableCalendarDays.findIndex((d) => d.isToday);
  const scrollCalendarToIndex = (index: number, animated = true) => {
    const safeIdx = Math.max(0, index);
    const targetX = Math.max(0, (safeIdx - 1) * CALENDAR_ITEM_STEP);
    calendarScrollX.current = targetX;
    calendarScrollRef.current?.scrollTo?.({ x: targetX, animated });
  };
  const nudgeCalendarHorizontal = (direction: -1 | 1) => {
    const maxOffsetPx = Math.max(0, (scrollableCalendarDays.length - 5) * CALENDAR_ITEM_STEP);
    const nextX = Math.max(0, Math.min(maxOffsetPx, calendarScrollX.current + direction * CALENDAR_ITEM_STEP * 5));
    const atStartEdge = direction < 0 && calendarScrollX.current <= 4;
    const atEndEdge = direction > 0 && (maxOffsetPx <= 4 || calendarScrollX.current >= maxOffsetPx - 4);
    if (atStartEdge && setScheduleWeekOffset && scheduleWeekOffset > 0) {
      setSelectedCalendarKey(null);
      setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1));
      return;
    }
    if (atEndEdge && setScheduleWeekOffset && scheduleWeekOffset < maxWeekOffset) {
      setSelectedCalendarKey(null);
      setScheduleWeekOffset(Math.min(maxWeekOffset, scheduleWeekOffset + 1));
      return;
    }
    calendarScrollX.current = nextX;
    calendarScrollRef.current?.scrollTo?.({ x: nextX, animated: true });
    if (setScheduleWeekOffset && scrollableCalendarDays.length <= 7) {
      if (direction > 0 && scheduleWeekOffset < maxWeekOffset) {
        setScheduleWeekOffset(Math.min(maxWeekOffset, scheduleWeekOffset + 1));
      } else if (direction < 0 && scheduleWeekOffset > 0) {
        setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1));
      }
    }
  };
  const isSubscriptionExpired = workoutSchedule?.subscription_status === "expired";
  const subscriptionBadgeText = isSubscriptionExpired
    ? "Sub Expired"
    : workoutSchedule?.subscription_end_date
      ? `Valid until ${safeFormatShortDate(workoutSchedule.subscription_end_date)}${
          typeof workoutSchedule.subscription_days_remaining === "number" &&
          workoutSchedule.subscription_days_remaining > 0
            ? ` • ${workoutSchedule.subscription_days_remaining}d`
            : ""
        }`
      : null;
  const calendarMonthHeading = workoutSchedule
    ? safeFormatMonthYear(
        selectedCalendarDay?.workoutDate ?? workoutSchedule.week_start,
      ) ||
      `${safeFormatShortDate(workoutSchedule.week_start)} – ${safeFormatShortDate(workoutSchedule.week_end)}`
    : "Schedule";
  const classesQuery = props.classesQuery;
  const workouts: MemberWorkout[] = props.workouts ?? query?.data ?? [];
  const isDefaultWorkoutMode =
    workoutSchedule?.source === "default" ||
    (workouts.length > 0 && workouts.every((w) => Boolean(w.is_default_plan || w.workout_source === "default")));
  const isHybridWorkoutMode = workoutSchedule?.source === "hybrid";
  const classes: MemberClass[] = props.classes ?? classesQuery?.data ?? [];
  const bookClass = props.bookClass;
  const cancelClass = props.cancelClass;
  const navigation = props.navigation;
  const unreadNotifications = props.unreadNotifications ?? [];
  const user = props.user;
  const profile = props.profile;
  const trainer = props.trainer;

  const todayWarmupDoneMins = workouts.reduce((sum, w) => {
    if (w.is_assigned_today === false) return sum;
    const mins = completedWarmupByPlan[w.workout_plan_uuid] ?? 0;
    return sum + (mins > 0 ? mins : 0);
  }, 0);

  const providedDayGoal: DayWorkoutGoalData | null =
    props.dayGoalData && typeof props.dayGoalData === "object"
      ? (props.dayGoalData as DayWorkoutGoalData)
      : null;
  const derivedDayGoal: DayWorkoutGoalData | null =
    providedDayGoal ??
    (typeof computeDayWorkoutGoalData === "function"
      ? computeDayWorkoutGoalData(workouts, {
          weightKg: profile?.weight,
          completedWarmupMinutes: todayWarmupDoneMins,
        })
      : null);

  const completed: number = providedDayGoal
    ? providedDayGoal.completed
    : typeof props.completed === "number"
      ? props.completed
      : (derivedDayGoal?.completed ?? 0);
  const consistency: number = providedDayGoal
    ? providedDayGoal.consistency
    : typeof props.consistency === "number"
      ? props.consistency
      : (derivedDayGoal?.consistency ?? 0);
  const calories: number = providedDayGoal
    ? providedDayGoal.calories
    : typeof props.calories === "number"
      ? props.calories
      : (derivedDayGoal?.calories ?? 0);
  const rawDuration: number = providedDayGoal
    ? providedDayGoal.duration
    : typeof props.duration === "number"
      ? props.duration
      : (derivedDayGoal?.duration ?? 0);
  const duration: number =
    completed === 0 && todayWarmupDoneMins > 0 && providedDayGoal
      ? Math.min(
          Math.max(providedDayGoal.durationTarget, todayWarmupDoneMins),
          rawDuration + todayWarmupDoneMins,
        )
      : rawDuration;

  const monthlyCompletedDays: number | null =
    providedDayGoal?.monthlyCompletedDays ??
    (typeof props.monthlyCompletedDays === "number"
      ? props.monthlyCompletedDays
      : (derivedDayGoal?.monthlyCompletedDays ?? null));
  const monthlyTargetDays: number | null =
    providedDayGoal?.monthlyTargetDays ??
    (typeof props.monthlyTargetDays === "number"
      ? props.monthlyTargetDays
      : (derivedDayGoal?.monthlyTargetDays ?? null));
  const monthLabel: string | null =
    providedDayGoal?.monthLabel ??
    (typeof props.monthLabel === "string"
      ? props.monthLabel
      : (derivedDayGoal?.monthLabel ?? null));

  const activeGoalMetric: WorkoutGoalMetric = props.workoutGoalMetric ?? localGoalMetric;
  const activeGoalTargets: WorkoutGoalTargets = {
    ...(DEFAULT_WORKOUT_GOAL_TARGETS ?? FALLBACK_WORKOUT_TARGETS),
    ...(derivedDayGoal?.targets ?? {}),
    ...(props.workoutGoalTargets ?? {}),
  };

  const handleSelectGoalMetric = (nextMetric: WorkoutGoalMetric) => {
    setLocalGoalMetric(nextMetric);
    props.setWorkoutGoalMetric?.(nextMetric);
  };

  const goalSummary = resolveWorkoutGoalSummary(
    {
      completed,
      consistency,
      calories,
      duration,
      monthlyCompletedDays,
      monthlyTargetDays,
      monthLabel,
    },
    activeGoalMetric,
    activeGoalTargets,
    props.durationText ??
      (typeof formatWorkoutDuration === "function"
        ? (mins: number) => formatWorkoutDuration(mins)
        : formatDurationMinutes),
  );
  const { activeRing } = goalSummary;
  const metricOptions = WORKOUT_GOAL_METRIC_OPTIONS ?? FALLBACK_WORKOUT_OPTIONS;
  const useWrappedTabs = width < 370 || fontScale > 1.15;

  // Single spacious SVG ring geometry matching Summary's Daily Active Goal ring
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

  const isRefreshing = Boolean(
    query?.isRefetching || workoutScheduleQuery?.isRefetching || classesQuery?.isRefetching,
  );
  const onRefresh = () => {
    query?.refetch?.();
    workoutScheduleQuery?.refetch?.();
    classesQuery?.refetch?.();
  };

  const memberDisplayName = profile?.full_name ?? user?.full_name ?? "Member";
  const userInitials = getInitials(memberDisplayName, "GR");
  const unreadCount = Array.isArray(unreadNotifications)
    ? unreadNotifications.length
    : 0;

  const selectedDayWorkout = hasCalendarMode
    ? safeResolveWorkoutForCalendarDay(workouts, selectedCalendarDay)
    : null;
  const visibleWorkouts = hasCalendarMode
    ? selectedDayWorkout
      ? [selectedDayWorkout]
      : []
    : resolveFilteredWorkouts(workouts, planFilter);
  const completedPlansCount = workouts.filter((w) =>
    (w.completion_status ?? "").toLowerCase().includes("complete"),
  ).length;
  const primaryWorkout = visibleWorkouts[0] ?? workouts[0] ?? null;
  const activeExpandedId = hasCalendarMode
    ? expandedWorkoutId === "__collapsed__"
      ? null
      : (selectedDayWorkout?.workout_plan_uuid ?? null)
    : expandedWorkoutId === "__collapsed__"
      ? null
      : (expandedWorkoutId ?? primaryWorkout?.workout_plan_uuid ?? null);

  const liveTrack = externalLiveTrack;
  const externalWarmupLiveHandler = props.onWarmupLiveChange as
    | ((telemetry: WarmupLiveTelemetry) => void)
    | undefined;
  const effectiveWarmupStopSignal: number =
    typeof props.warmupStopSignal === "number"
      ? props.warmupStopSignal
      : localWarmupStopSignal;

  const handleWarmupLiveChange = (telemetry: WarmupLiveTelemetry) => {
    if (externalWarmupLiveHandler) {
      externalWarmupLiveHandler(telemetry);
      return;
    }
    setLocalWarmupLive(telemetry);
    if (telemetry.active) {
      if (!localIsLiveTracking) {
        setLocalLiveMode("warmup");
        setLocalStartedAtMs(telemetry.startedAtEpochMs ?? Date.now());
        setLocalLiveSeconds(0);
      }
      setLocalIsLiveTracking(true);
    } else {
      setLocalIsLiveTracking(false);
      setLocalStartedAtMs(null);
      setLocalLiveSeconds(0);
    }
  };

  const isLiveTracking = liveTrack ? liveTrack.isLiveTracking : localIsLiveTracking;
  const liveSeconds = liveTrack ? liveTrack.liveSeconds : localLiveSeconds;
  const activePillMode: LiveTrackPillMode = liveTrack?.activeMode ?? localLiveMode;

  const liveModeOrder: readonly LiveTrackPillMode[] =
    Array.isArray(LIVE_TRACK_MODE_ORDER)
      ? LIVE_TRACK_MODE_ORDER
      : (["warmup", "workout", "goal"] as const);

  const handleStopLiveTrack = () => {
    if (liveTrack) {
      liveTrack.stopLiveTrack();
      return;
    }
    setLocalStartedAtMs(null);
    setLocalLiveSeconds(0);
    setLocalIsLiveTracking(false);
    setLocalWarmupLive(null);
    setLocalWarmupStopSignal((n) => n + 1);
  };

  const handleCycleLivePillMode = () => {
    if (liveTrack) {
      if (typeof liveTrack.cycleLiveMode === "function") {
        liveTrack.cycleLiveMode();
      } else {
        liveTrack.cycleLiveMetric?.();
      }
      return;
    }
    const nextMode: LiveTrackPillMode =
      typeof getNextLiveTrackMode === "function"
        ? getNextLiveTrackMode(localLiveMode)
        : liveModeOrder[(liveModeOrder.indexOf(localLiveMode) + 1) % liveModeOrder.length];
    setLocalLiveMode(nextMode);
  };

  const lockScreenCaption = liveTrack
    ? liveTrack.transport === "native_live_activity"
      ? liveTrack.lockScreenStatusText || "Lock Screen Live Active"
      : liveTrack.transport === "local_notification"
        ? liveTrack.lockScreenStatusText || "Lock Screen Live Notification Active"
        : liveTrack.lockScreenReason === "PERMISSION_DENIED"
          ? "Allow notifications to show on lock screen"
          : "In-App Island Only • Use dev build for lock screen"
    : null;
  const lockScreenIsLive = Boolean(liveTrack && liveTrack.transport !== "in_app_only");

  const fallbackLiveSnapshot: WorkoutLiveTrackSnapshot | null =
    isLiveTracking && !liveTrack?.snapshot && typeof buildLiveTrackSnapshot === "function"
      ? buildLiveTrackSnapshot({
          summary: goalSummary,
          activeMetric: activeGoalMetric,
          activeMode: activePillMode,
          warmup: localWarmupLive,
          workoutName: primaryWorkout?.workout_plan_name ?? "Live Workout",
          startedAtEpochMs: Date.now() - liveSeconds * 1000,
          nowEpochMs: Date.now(),
        })
      : null;
  const activeSnapshot = liveTrack?.snapshot ?? fallbackLiveSnapshot;

  const pillModeLabel =
    activeSnapshot?.modeLabel ??
    (typeof getLiveTrackModeLabel === "function"
      ? getLiveTrackModeLabel(activePillMode)
      : activePillMode === "warmup"
        ? "Warm-Up"
        : activePillMode === "workout"
          ? "Workout"
          : "Workout Goal");

  const pillAccentColor =
    activeSnapshot?.pillAccentColor ??
    (activePillMode === "warmup"
      ? "#FF3B30"
      : activePillMode === "workout"
        ? "#E91E63"
        : activeRing.accentColor);
  const pillTrackColor =
    activeSnapshot?.pillTrackColor ??
    (activePillMode === "warmup"
      ? "rgba(255, 59, 48, 0.14)"
      : activePillMode === "workout"
        ? "rgba(233, 30, 99, 0.14)"
        : activeRing.trackColor);
  const pillIcon: LiveTrackIslandIconName =
    activeSnapshot?.pillIcon ??
    (activePillMode === "warmup"
      ? "flame-outline"
      : activePillMode === "workout"
        ? "barbell-outline"
        : activeGoalMetric === "duration"
          ? "time-outline"
          : activeGoalMetric === "completed"
            ? "barbell-outline"
            : activeGoalMetric === "consistency"
              ? "trending-up-outline"
              : "flame-outline");
  const pillText =
    activeSnapshot?.pillText ??
    (activePillMode === "warmup"
      ? `Warm-Up • ${localWarmupLive?.drillName ?? "Active"} • ${formatTimer(localWarmupLive?.secondsLeft ?? liveSeconds)}`
      : activePillMode === "workout"
        ? `Workout • ${primaryWorkout?.workout_plan_name ?? "Session"} • ${formatTimer(liveSeconds)}`
        : `Goal • ${goalSummary.durationDisplay}/${goalSummary.durationGoalDisplay} (${goalSummary.durationPercent}%) • ${formatTimer(liveSeconds)}`);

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
            onRefresh={onRefresh}
            tintColor={palette.accent}
          />
        }
      >
        {/* Auto-Triggered Live Track Dynamic Pill (appears ONLY when Warm-Up or Workout is active; tap to cycle Warm-Up -> Workout -> Workout Goal) */}
        {isLiveTracking ? (
          typeof WorkoutLivePill === "function" ? (
            <WorkoutLivePill
              visible={isLiveTracking}
              activeMode={activePillMode}
              pillText={pillText}
              pillIcon={pillIcon}
              accentColor={pillAccentColor}
              trackColor={pillTrackColor}
              lockScreenCaption={lockScreenCaption}
              lockScreenIsLive={lockScreenIsLive}
              dark={isDark}
              onCycleMode={handleCycleLivePillMode}
              onStop={handleStopLiveTrack}
            />
          ) : (
            <View style={styles.islandRow}>
              <GlassSurface
                {...(GlassSurface !== View
                  ? { variant: "tinted", shape: "capsule", interactive: true }
                  : {})}
                style={[
                  styles.dynamicIslandLive,
                  {
                    borderColor: pillAccentColor,
                    backgroundColor: pillTrackColor,
                  },
                ]}
              >
                <View style={styles.liveIslandShell}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Live track ${pillModeLabel}. Tap to switch option`}
                    hitSlop={{ top: 4, bottom: 4, left: 6, right: 4 }}
                    onPress={handleCycleLivePillMode}
                    style={styles.liveChipInner}
                  >
                    <Ionicons name={pillIcon} size={15} color={pillAccentColor} />
                    <Text
                      style={[styles.islandLiveText, { color: pillAccentColor }]}
                      numberOfLines={1}
                    >
                      {pillText}
                    </Text>
                    <View style={styles.islandDotsRow}>
                      {liveModeOrder.map((modeKey) => {
                        const isCurrent = modeKey === activePillMode;
                        return (
                          <View
                            key={modeKey}
                            style={[
                              styles.islandStepDot,
                              isCurrent && {
                                width: 10,
                                backgroundColor: pillAccentColor,
                                opacity: 1,
                              },
                            ]}
                          />
                        );
                      })}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Stop Live Track"
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
                    onPress={handleStopLiveTrack}
                    style={styles.islandCloseBtn}
                  >
                    <Ionicons name="close" size={14} color={palette.textSecondary} />
                  </Pressable>
                </View>
              </GlassSurface>
              {lockScreenCaption ? (
                <View style={styles.islandStatusRow}>
                  <Ionicons
                    name={lockScreenIsLive ? "lock-closed-outline" : "phone-portrait-outline"}
                    size={11}
                    color={lockScreenIsLive ? "#34C759" : palette.textTertiary}
                  />
                  <Text
                    style={[
                      styles.islandStatusText,
                      lockScreenIsLive && { color: palette.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {lockScreenCaption}
                  </Text>
                </View>
              ) : null}
            </View>
          )
        ) : null}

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
            <Text style={styles.topKicker} numberOfLines={1}>
              TRAINING PLANS & CLASSES
            </Text>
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

        <View
          style={[
            styles.headerDivider,
            { marginHorizontal: -vp.horizontalPadding },
          ]}
        />

        {/* Hero Row: TRAINING & PROGRAMS (manual Live Track button removed — Dynamic Pill appears automatically on Warm-Up or Workout start) */}
        <View style={styles.heroRow}>
          <Text style={[styles.heroKicker, { flex: 1, paddingRight: 8, marginBottom: 0 }]} numberOfLines={1}>
            TRAINING & PROGRAMS
          </Text>
        </View>

        {/* Single Selectable Workout Goal Ring Card (100% driven by Today's Workout & Monthly Consistency) */}
        <View style={[styles.ringsCard, { padding: vp.cardPadding }]}>
          <View style={styles.goalCardHeader}>
            <Text style={styles.goalCardKicker}>WORKOUT GOAL</Text>
            <View style={styles.goalPeriodPill}>
              <Ionicons
                name={activeGoalMetric === "consistency" ? "calendar-outline" : "today-outline"}
                size={12}
                color={activeRing.accentColor}
              />
              <Text style={[styles.goalPeriodPillText, { color: activeRing.accentColor }]}>
                {activeGoalMetric === "consistency"
                  ? (goalSummary.monthLabel ?? "This Month")
                  : derivedDayGoal?.hasWorkoutToday === false
                    ? "Rest Day"
                    : "Today's Workout"}
              </Text>
            </View>
          </View>

          {/* 4-Way Metric Picker: Default is Total Duration */}
          <GlassSurface
            {...(GlassSurface !== View
              ? { variant: "regular", shape: "rounded", cornerRadius: 14, interactive: true }
              : {})}
            style={styles.goalSelectorShell}
          >
            <View
              accessibilityRole="tablist"
              style={[
                styles.goalSelectorRow,
                useWrappedTabs && styles.goalSelectorRowWrapped,
              ]}
            >
              {metricOptions.map((option) => {
                const selected = activeGoalMetric === option.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="tab"
                    accessibilityLabel={`Workout goal ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectGoalMetric(option.key)}
                    style={[
                      styles.goalSelectorTab,
                      useWrappedTabs && styles.goalSelectorTabWrapped,
                      selected && styles.goalSelectorTabActive,
                    ]}
                  >
                    <View
                      style={[
                        styles.goalSelectorDot,
                        { backgroundColor: option.accentColor },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.82}
                      style={[
                        styles.goalSelectorLabel,
                        selected && styles.goalSelectorLabelActive,
                      ]}
                    >
                      {option.tabLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassSurface>

          {/* Single Spacious Activity Ring + Selected Metric Breakdown */}
          <View style={[styles.ringsMainRow, { gap: vp.isUltraCompact ? 12 : 16 }]}>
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
                <Text
                  style={styles.ringsCenterPercent}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {`${activeRing.percent}%`}
                </Text>
                <Text
                  style={styles.ringsCenterValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {activeRing.centerValueText}
                </Text>
                <Text
                  style={[styles.ringsCenterSub, { color: activeRing.accentColor }]}
                  numberOfLines={1}
                >
                  {activeRing.shortLabel}
                </Text>
              </View>
            </View>

            <View style={styles.singleGoalInfoCol}>
              <View style={styles.singleGoalBadgeRow}>
                <View style={[styles.ringDot, { backgroundColor: activeRing.accentColor }]} />
                <Text style={styles.singleGoalTitle} numberOfLines={1}>
                  {activeRing.label}
                </Text>
              </View>

              <Text style={styles.singleGoalValueLine} numberOfLines={2}>
                <Text style={styles.singleGoalCurrent}>{activeRing.formattedCurrent}</Text>
                <Text style={styles.singleGoalTarget}>{activeRing.targetSuffix}</Text>
              </Text>

              <Text
                style={[
                  styles.singleGoalRemaining,
                  activeRing.isComplete && { color: "#34C759", fontWeight: "600" },
                ]}
                numberOfLines={2}
              >
                {activeRing.remainingText}
              </Text>

              <View style={styles.singleGoalMetaRow}>
                {activeGoalMetric !== "duration" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch ring to Total Duration"
                    onPress={() => handleSelectGoalMetric("duration")}
                    style={styles.singleGoalMetaChip}
                  >
                    <Ionicons name="time-outline" size={12} color="#007AFF" />
                    <Text style={styles.singleGoalMetaText}>
                      {goalSummary.durationDisplay}
                    </Text>
                  </Pressable>
                ) : null}
                {activeGoalMetric !== "completed" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch ring to Complete Workout"
                    onPress={() => handleSelectGoalMetric("completed")}
                    style={styles.singleGoalMetaChip}
                  >
                    <Ionicons name="barbell-outline" size={12} color="#E91E63" />
                    <Text style={styles.singleGoalMetaText}>
                      {`${goalSummary.completed}/${goalSummary.completedGoal} done`}
                    </Text>
                  </Pressable>
                ) : null}
                {activeGoalMetric !== "consistency" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch ring to Consistency"
                    onPress={() => handleSelectGoalMetric("consistency")}
                    style={styles.singleGoalMetaChip}
                  >
                    <Ionicons name="trending-up-outline" size={12} color="#34C759" />
                    <Text style={styles.singleGoalMetaText}>
                      {`${goalSummary.consistency}%`}
                    </Text>
                  </Pressable>
                ) : null}
                {activeGoalMetric !== "calories" ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch ring to Active Energy"
                    onPress={() => handleSelectGoalMetric("calories")}
                    style={styles.singleGoalMetaChip}
                  >
                    <Ionicons name="flame-outline" size={12} color="#FF3B30" />
                    <Text style={styles.singleGoalMetaText}>
                      {`${goalSummary.caloriesDisplay} kcal`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        {/* Segmented Switcher: Assigned Plans | Gym Classes (Floating Liquid Glass) */}
        <GlassSurface
          {...(GlassSurface !== View
            ? { variant: "regular", shape: "rounded", cornerRadius: 16, interactive: true }
            : {})}
          style={styles.segmentedShell}
        >
        <View style={styles.segmentedTrack}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: activeSegment === "plans" }}
            onPress={() => setActiveSegment("plans")}
            style={[
              styles.segmentedOption,
              activeSegment === "plans" && styles.segmentedOptionActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedOptionText,
                activeSegment === "plans" && styles.segmentedOptionTextActive,
              ]}
            >
              Assigned Plans
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: activeSegment === "classes" }}
            onPress={() => setActiveSegment("classes")}
            style={[
              styles.segmentedOption,
              activeSegment === "classes" && styles.segmentedOptionActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedOptionText,
                activeSegment === "classes" && styles.segmentedOptionTextActive,
              ]}
            >
              Gym Classes
            </Text>
          </Pressable>
        </View>
        </GlassSurface>

        {/* TAB 1: ASSIGNED / DEFAULT WORKOUT PLANS */}
        {activeSegment === "plans" ? (
          query?.isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator color="#E91E63" size="small" />
              <Text style={styles.stateSub}>Loading workout plans...</Text>
            </View>
          ) : workouts.length === 0 && !workoutSchedule ? (
            <View style={styles.stateBox}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="barbell-outline" size={26} color={palette.accent} />
              </View>
              <Text style={styles.stateTitle}>No Assigned Plans Yet</Text>
              <Text style={styles.stateSub}>
                Workout plans assigned by your trainer will appear here.
              </Text>
            </View>
          ) : (
            <View style={styles.cardsColumn}>
              {/* Compact Interactive Swipeable Calendar Card (Swipe left/right to browse valid dates) */}
              {workoutSchedule ? (
                <View style={styles.calendarCard}>
                  {/* Top Row: Month + Subscription Validity + Sleek Compact Calendar/Split Toggles */}
                  <View style={styles.calendarTopRow}>
                    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                      <View style={styles.calendarTitleLine}>
                        <Ionicons name="calendar-outline" size={14} color="#E91E63" />
                        <Text style={styles.calendarMonthTitle} numberOfLines={1}>
                          {calendarMonthHeading}
                        </Text>
                        {subscriptionBadgeText ? (
                          <View
                            style={[
                              styles.calendarSubPill,
                              isSubscriptionExpired && styles.subExpiredPill,
                            ]}
                          >
                            <Text
                              style={[
                                styles.calendarSubPillText,
                                isSubscriptionExpired && styles.subExpiredPillText,
                              ]}
                              numberOfLines={1}
                            >
                              {subscriptionBadgeText}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.calendarToolsRow}>
                      {calendarWeeks.length > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            calendarExpanded ? "Hide full calendar" : "Open full calendar"
                          }
                          onPress={() => {
                            setCalendarExpanded((v) => !v);
                            setSplitPickerExpanded(false);
                          }}
                          style={styles.pillHitTarget}
                        >
                          <View
                            style={[
                              styles.calendarToolPill,
                              calendarExpanded && styles.calendarToolPillActive,
                            ]}
                          >
                            <Ionicons
                              name="grid-outline"
                              size={12}
                              color={calendarExpanded ? "#FFFFFF" : "#007AFF"}
                            />
                            <Text
                              style={[
                                styles.calendarToolBtnText,
                                calendarExpanded && styles.calendarToolBtnTextActive,
                              ]}
                            >
                              Calendar
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}
                      {Array.isArray(workoutSchedule.available_programs) &&
                      workoutSchedule.available_programs.length > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            splitPickerExpanded ? "Hide weekly split options" : "Change weekly split"
                          }
                          onPress={() => {
                            setSplitPickerExpanded((v) => !v);
                            setCalendarExpanded(false);
                          }}
                          style={styles.pillHitTarget}
                        >
                          <View
                            style={[
                              styles.calendarToolPill,
                              splitPickerExpanded && styles.calendarToolPillActive,
                            ]}
                          >
                            <Ionicons
                              name="repeat-outline"
                              size={12}
                              color={splitPickerExpanded ? "#FFFFFF" : "#007AFF"}
                            />
                            <Text
                              style={[
                                styles.calendarToolBtnText,
                                splitPickerExpanded && styles.calendarToolBtnTextActive,
                              ]}
                            >
                              Split
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  {/* Slim Legend + Swipe Hint & Compact Chevron Arrows */}
                  <View style={styles.calendarMetaBar}>
                    <View style={styles.calendarLegendInline}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: "#34C759" }]} />
                        <Text style={styles.legendText}>Trainer</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: "#007AFF" }]} />
                        <Text style={styles.legendText}>Default</Text>
                      </View>
                      {workoutSchedule.total_sessions_per_week > 0 ? (
                        <Text style={styles.calendarWeekCountText}>
                          {`• ${workoutSchedule.completed_sessions_this_week}/${workoutSchedule.total_sessions_per_week} done`}
                        </Text>
                      ) : null}
                    </View>

                    {scrollableCalendarDays.length > 5 || maxWeekOffset > 0 || scheduleWeekOffset > 0 ? (
                      <View style={styles.calendarArrowsRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Previous week schedule"
                          onPress={() => nudgeCalendarHorizontal(-1)}
                          style={styles.chevronHitTarget}
                        >
                          <View style={styles.chevronCircle}>
                            <Ionicons name="chevron-back" size={13} color={palette.textPrimary} />
                          </View>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Next week schedule"
                          onPress={() => nudgeCalendarHorizontal(1)}
                          style={styles.chevronHitTarget}
                        >
                          <View style={styles.chevronCircle}>
                            <Ionicons name="chevron-forward" size={13} color={palette.textPrimary} />
                          </View>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  {/* Horizontal Swipeable Date Strip (Swipe Left / Right across all valid dates!) */}
                  <ScrollView
                    ref={(node) => {
                      calendarScrollRef.current = node;
                      if (node && !didAutoScrollToday.current && todayDayIndex > 1) {
                        didAutoScrollToday.current = true;
                        scrollCalendarToIndex(todayDayIndex, false);
                      }
                    }}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    nestedScrollEnabled
                    decelerationRate="fast"
                    scrollEventThrottle={16}
                    onScroll={(event) => {
                      calendarScrollX.current = event.nativeEvent?.contentOffset?.x ?? 0;
                    }}
                    contentContainerStyle={styles.calendarStripScrollContent}
                  >
                    {scrollableCalendarDays.map((slot, idx) => {
                      const isSelected = selectedCalendarDay?.key === slot.key;
                      const isExpiredSlot = !slot.isSubscriptionValid || slot.source === "expired";
                      const isTrainerSlot = slot.source === "trainer";
                      const dateParts = slot.dateLabel ? slot.dateLabel.split(" ") : [];
                      const monthAbbr = dateParts[0] ?? "";
                      const dayNum = dateParts[1] ?? null;
                      const prevMonthAbbr =
                        idx > 0 && scrollableCalendarDays[idx - 1]?.dateLabel
                          ? scrollableCalendarDays[idx - 1].dateLabel.split(" ")[0]
                          : monthAbbr;
                      const showMonthTag = Boolean(monthAbbr && idx > 0 && monthAbbr !== prevMonthAbbr);
                      return (
                        <Pressable
                          key={slot.key}
                          accessibilityRole="button"
                          accessibilityLabel={`${slot.day}${slot.dateLabel ? ` ${slot.dateLabel}` : ""}: ${slot.workoutTitle}`}
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => {
                            setSelectedCalendarKey(slot.key);
                            setExpandedWorkoutId(slot.workoutPlanUuid ?? null);
                          }}
                          style={[
                            styles.swipeDayCell,
                            slot.isToday && !isSelected && styles.weekDayCellTodayRing,
                            isSelected && styles.weekDayCellToday,
                            slot.completed && !isSelected && styles.weekDayCellDone,
                            isTrainerSlot && !isSelected && styles.weekDayCellTrainer,
                            (slot.isRestDay || isExpiredSlot) && !isSelected && styles.weekDayCellRest,
                          ]}
                        >
                          <Text
                            style={[
                              styles.weekDayShort,
                              isSelected && styles.weekDayShortToday,
                              showMonthTag && !isSelected && { color: "#007AFF" },
                            ]}
                            numberOfLines={1}
                          >
                            {showMonthTag ? monthAbbr.toUpperCase() : slot.shortDay}
                          </Text>
                          {dayNum ? (
                            <Text
                              style={[
                                styles.weekDayNum,
                                isSelected && styles.weekDayShortToday,
                              ]}
                              numberOfLines={1}
                            >
                              {dayNum}
                            </Text>
                          ) : null}
                          {isExpiredSlot ? (
                            <Ionicons name="lock-closed-outline" size={11} color="#FF3B30" />
                          ) : slot.completed ? (
                            <Ionicons name="checkmark-circle" size={13} color="#34C759" />
                          ) : slot.isRestDay ? (
                            <Ionicons name="moon-outline" size={11} color={palette.textTertiary} />
                          ) : (
                            <View
                              style={[
                                styles.weekDayDot,
                                {
                                  backgroundColor: isSelected
                                    ? "#E91E63"
                                    : isTrainerSlot
                                      ? "#34C759"
                                      : "#007AFF",
                                },
                              ]}
                            />
                          )}
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Expandable Full Subscription Calendar Grid (only when "Calendar" tapped) */}
                  {calendarExpanded && calendarWeeks.length > 0 ? (
                    <View style={styles.fullCalendarBox}>
                      <View style={styles.fullCalendarHeader}>
                        <Text style={styles.fullCalendarKicker}>
                          {`VALID SUBSCRIPTION CALENDAR (${workoutSchedule.upcoming_days_total ?? 0} DAYS)`}
                        </Text>
                        <Text style={styles.fullCalendarHint}>Tap any date</Text>
                      </View>
                      {calendarWeeks.map((group) => (
                        <View key={group.weekIndex} style={styles.calendarWeekBlock}>
                          <Text style={styles.calendarWeekBlockLabel}>{group.weekLabel}</Text>
                          <View style={styles.calendarGridWrap}>
                            {group.days.map((day) => {
                              const isSelected = selectedCalendarDay?.key === day.key;
                              const isTrainerDay = day.source === "trainer";
                              const dayNum = day.dateLabel.split(" ")[1] ?? day.dateLabel;
                              return (
                                <Pressable
                                  key={day.key}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Calendar ${day.dateLabel} ${day.day}: ${day.workoutTitle}`}
                                  accessibilityState={{ selected: isSelected }}
                                  onPress={() => {
                                    setSelectedCalendarKey(day.key);
                                    setExpandedWorkoutId(day.workoutPlanUuid ?? null);
                                    setCalendarExpanded(false);
                                    if (setScheduleWeekOffset && group.weekIndex !== scheduleWeekOffset) {
                                      setScheduleWeekOffset(group.weekIndex);
                                    }
                                  }}
                                  style={[
                                    styles.calendarGridCell,
                                    isTrainerDay && !isSelected && styles.calendarGridCellTrainer,
                                    isSelected && styles.calendarGridCellSelected,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.calendarGridDayShort,
                                      isSelected && { color: "#E91E63" },
                                    ]}
                                  >
                                    {day.shortDay}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.calendarGridDateNum,
                                      isSelected && { color: "#E91E63" },
                                    ]}
                                  >
                                    {dayNum}
                                  </Text>
                                  <View
                                    style={[
                                      styles.calendarGridDot,
                                      {
                                        backgroundColor: day.isRestDay
                                          ? palette.textTertiary
                                          : isTrainerDay
                                            ? "#34C759"
                                            : "#007AFF",
                                      },
                                    ]}
                                  />
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {/* Collapsible Weekly Split Picker (only when "Split" tapped) */}
                  {splitPickerExpanded &&
                  Array.isArray(workoutSchedule.available_programs) &&
                  workoutSchedule.available_programs.length > 0 ? (
                    <View style={styles.programPickerWrap}>
                      <Text style={styles.programPickerLabel}>
                        {`DEFAULT WEEKLY SPLIT • ${workoutSchedule.active_program_name ?? ""}`}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.programChipsRow}
                      >
                        {workoutSchedule.available_programs.map((prog) => {
                          const isSelected = prog.is_selected;
                          return (
                            <Pressable
                              key={prog.program_key}
                              accessibilityRole="button"
                              accessibilityLabel={`Select ${prog.name}`}
                              accessibilityState={{ selected: isSelected }}
                              disabled={Boolean(selectDefaultProgram?.isPending)}
                              onPress={() => {
                                if (!isSelected) {
                                  selectDefaultProgram?.mutate?.(
                                    prog.program_key as DefaultWorkoutProgramKey,
                                  );
                                }
                              }}
                              style={[
                                styles.programChip,
                                isSelected && styles.programChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.programChipFreq,
                                  isSelected && styles.programChipFreqActive,
                                ]}
                              >
                                {prog.repeat_frequency_label}
                              </Text>
                              <Text
                                style={[
                                  styles.programChipName,
                                  isSelected && styles.programChipNameActive,
                                ]}
                                numberOfLines={1}
                              >
                                {prog.name.replace(/\s*\([^)]*\)\s*$/, "")}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* Section Header: Single Selected Day Header (Zero overlap, clean wrap + compact Back to Today) */}
              {hasCalendarMode && selectedCalendarDay ? (
                <View style={styles.selectedDayHeaderRow}>
                  <View style={styles.selectedDayHeaderLeft}>
                    <Text style={styles.plansSectionKicker} numberOfLines={1}>
                      {selectedCalendarDay.isToday
                        ? "TODAY'S WORKOUT"
                        : `${selectedCalendarDay.shortDay.toUpperCase()}${
                            selectedCalendarDay.dateLabel
                              ? `, ${selectedCalendarDay.dateLabel.toUpperCase()}`
                              : ""
                          } WORKOUT`}
                    </Text>
                    <View
                      style={[
                        styles.daySourceBadge,
                        selectedCalendarDay.source === "trainer"
                          ? styles.upcomingSourceTrainer
                          : selectedCalendarDay.source === "expired"
                            ? styles.subExpiredPill
                            : selectedCalendarDay.isRestDay
                              ? styles.upcomingSourceRest
                              : styles.upcomingSourceDefault,
                      ]}
                    >
                      <Text
                        style={[
                          styles.upcomingSourceText,
                          {
                            color:
                              selectedCalendarDay.source === "trainer"
                                ? "#34C759"
                                : selectedCalendarDay.source === "expired"
                                  ? "#FF3B30"
                                  : selectedCalendarDay.isRestDay
                                    ? palette.textSecondary
                                    : "#007AFF",
                          },
                        ]}
                      >
                        {safeGetCalendarSourceLabel(selectedCalendarDay)}
                      </Text>
                    </View>
                  </View>

                  {!selectedCalendarDay.isToday ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Back to Today"
                      onPress={() => {
                        setSelectedCalendarKey(null);
                        setExpandedWorkoutId(null);
                        if (todayDayIndex >= 0) {
                          scrollCalendarToIndex(todayDayIndex, true);
                        }
                        if (setScheduleWeekOffset && scheduleWeekOffset !== 0) {
                          setScheduleWeekOffset(0);
                        }
                      }}
                      style={styles.pillHitTarget}
                    >
                      <View style={styles.backToTodayPill}>
                        <Text style={styles.backToTodayText}>Back to Today</Text>
                      </View>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={styles.plansSectionHeader}>
                  <Text style={styles.plansSectionKicker}>
                    {`${
                      isDefaultWorkoutMode
                        ? "DEFAULT WORKOUTS"
                        : isHybridWorkoutMode
                          ? "WEEKLY WORKOUTS"
                          : "ASSIGNED PLANS"
                    } (${workouts.length})`}
                  </Text>
                  {workouts.length > 1 ? (
                    <View style={styles.planFilterRow} accessibilityRole="tablist">
                      {(
                        [
                          { key: "all", label: "All" },
                          { key: "active", label: "Active" },
                          { key: "completed", label: "Done" },
                        ] as const
                      ).map((chip) => {
                        const selected = planFilter === chip.key;
                        return (
                          <Pressable
                            key={chip.key}
                            accessibilityRole="tab"
                            accessibilityLabel={`Filter plans ${chip.label}`}
                            accessibilityState={{ selected }}
                            onPress={() => setPlanFilter(chip.key)}
                            style={[
                              styles.planFilterChip,
                              selected && styles.planFilterChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.planFilterChipText,
                                selected && styles.planFilterChipTextActive,
                              ]}
                            >
                              {chip.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.plansCountBadge}>
                      {completedPlansCount === 1 ? "Completed" : "Active Plan"}
                    </Text>
                  )}
                </View>
              )}

              {hasCalendarMode && selectedCalendarDay && !selectedCalendarDay.isSubscriptionValid ? (
                <View style={styles.stateBox}>
                  <Ionicons name="lock-closed-outline" size={26} color="#FF3B30" />
                  <Text style={styles.stateTitle}>Subscription Ended</Text>
                  <Text style={styles.stateSub}>
                    {workoutSchedule?.subscription_end_date
                      ? `Your plan is valid through ${safeFormatShortDate(workoutSchedule.subscription_end_date)}. Renew to unlock workouts on this date.`
                      : "Renew your membership plan to unlock upcoming workouts."}
                  </Text>
                </View>
              ) : hasCalendarMode && selectedCalendarDay && selectedCalendarDay.isRestDay ? (
                <View style={styles.stateBox}>
                  <Ionicons name="moon-outline" size={26} color="#007AFF" />
                  <Text style={styles.stateTitle}>Rest & Recovery Day</Text>
                  <Text style={styles.stateSub}>
                    {`${selectedCalendarDay.day}${
                      selectedCalendarDay.dateLabel ? ` (${selectedCalendarDay.dateLabel})` : ""
                    } is a scheduled rest day. Focus on stretching, hydration, and recovery.`}
                  </Text>
                </View>
              ) : hasCalendarMode && selectedCalendarDay && visibleWorkouts.length === 0 ? (
                <View style={styles.expandedPlanCard}>
                  <View style={styles.tagPillsRow}>
                    <View
                      style={[
                        styles.daySourceBadge,
                        selectedCalendarDay.source === "trainer"
                          ? styles.upcomingSourceTrainer
                          : styles.upcomingSourceDefault,
                      ]}
                    >
                      <Text
                        style={[
                          styles.upcomingSourceText,
                          {
                            color:
                              selectedCalendarDay.source === "trainer" ? "#34C759" : "#007AFF",
                          },
                        ]}
                      >
                        {safeGetCalendarSourceLabel(selectedCalendarDay)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.expandedPlanTitle}>{selectedCalendarDay.workoutTitle}</Text>
                  <Text style={styles.expandedPlanSubtitle}>
                    {`${selectedCalendarDay.durationMinutes} min • ${selectedCalendarDay.focus}${
                      selectedCalendarDay.trainerName
                        ? ` • ${selectedCalendarDay.trainerName}`
                        : ""
                    }`}
                  </Text>
                  {typeof WorkoutWarmupCard === "function" &&
                  typeof resolveWarmupForDaySlot === "function" ? (
                    <WorkoutWarmupCard
                      warmup={resolveWarmupForDaySlot(selectedCalendarDay, memberGenderRaw)}
                      memberGender={memberGenderRaw}
                      dark={isDark}
                      dayContextLabel={selectedCalendarDay.shortDay}
                      workoutName={selectedCalendarDay.workoutTitle}
                      externalStopSignal={effectiveWarmupStopSignal}
                      onLiveStateChange={handleWarmupLiveChange}
                      workoutCompleted={Boolean(selectedCalendarDay.completed)}
                      onStartMainWorkout={
                        selectedCalendarDay.workoutPlanUuid
                          ? () =>
                              navigation?.navigate?.("MemberWorkoutSession", {
                                workoutPlanUuid: selectedCalendarDay.workoutPlanUuid,
                              })
                          : undefined
                      }
                    />
                  ) : null}
                  {selectedCalendarDay.workoutPlanUuid ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${selectedCalendarDay.workoutTitle}`}
                      onPress={() =>
                        navigation?.navigate?.("MemberWorkoutDetail", {
                          workoutPlanUuid: selectedCalendarDay.workoutPlanUuid,
                        })
                      }
                      style={styles.repeatWorkoutBtn}
                    >
                      <Ionicons name="play" size={15} color="#FFFFFF" />
                      <Text style={styles.repeatWorkoutBtnText}>View Workout Plan</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : visibleWorkouts.length === 0 ? (
                <View style={styles.stateBox}>
                  <Ionicons name="filter-outline" size={24} color={palette.textSecondary} />
                  <Text style={styles.stateTitle}>
                    {planFilter === "completed"
                      ? "No Completed Plans Yet"
                      : "No Active Plans Remaining"}
                  </Text>
                  <Text style={styles.stateSub}>
                    {planFilter === "completed"
                      ? "Finish a workout session to mark a plan completed."
                      : "You've completed every assigned workout plan."}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Show all assigned plans"
                    onPress={() => setPlanFilter("all")}
                    style={styles.resetFilterBtn}
                  >
                    <Text style={styles.resetFilterBtnText}>Show All Plans</Text>
                  </Pressable>
                </View>
              ) : (
                visibleWorkouts.map((workout) => {
                  const isExpanded = workout.workout_plan_uuid === activeExpandedId;
                  const meta = resolveAssignedWorkoutMeta(
                    workout,
                    trainer?.trainer_name ?? null,
                  );
                  const compactTrainer = resolveCompactTrainerName(
                    meta.isDefaultPlan
                      ? (workout.trainer_name ?? null)
                      : (workout.trainer_name ?? trainer?.trainer_name ?? null),
                    meta.isDefaultPlan,
                  );
                  const showAllExercises = Boolean(
                    showAllExercisesMap[workout.workout_plan_uuid],
                  );
                  const previewLimit = 4;
                  const visibleExercises = showAllExercises
                    ? meta.exercises
                    : meta.exercises.slice(0, previewLimit);
                  const hiddenExerciseCount = Math.max(
                    0,
                    meta.exercises.length - previewLimit,
                  );
                  const statusColor =
                    meta.status === "completed"
                      ? "#34C759"
                      : meta.status === "in_progress"
                        ? "#007AFF"
                        : "#E91E63";
                  const statusIcon: keyof typeof Ionicons.glyphMap =
                    meta.status === "completed"
                      ? "checkmark-circle"
                      : meta.status === "in_progress"
                        ? "time"
                        : "barbell-outline";

                  const essentialStatsParts = [
                    meta.durationMins
                      ? `${meta.durationIsEstimated ? "~" : ""}${meta.durationMins} min`
                      : null,
                    meta.totalExercises > 0
                      ? `${meta.totalExercises} ${meta.totalExercises === 1 ? "exercise" : "exercises"}`
                      : null,
                    meta.totalSets > 0 ? `${meta.totalSets} sets` : null,
                  ].filter(Boolean) as string[];

                  if (isExpanded) {
                    return (
                      <View
                        key={workout.workout_plan_uuid}
                        style={styles.expandedPlanCard}
                      >
                        {/* Clean Minimal Header — Workout Name + Essential Stats Only */}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Collapse ${meta.planName}`}
                          accessibilityState={{ expanded: true }}
                          onPress={() => setExpandedWorkoutId("__collapsed__")}
                          style={({ pressed }) => [
                            styles.expandedTopRow,
                            pressed && styles.pressedSoft,
                          ]}
                        >
                          <View style={styles.expandedTopLeft}>
                            {meta.status !== "assigned" ? (
                              <View style={styles.tagPillsRow}>
                                <View
                                  style={[
                                    styles.statusPill,
                                    meta.status === "completed"
                                      ? styles.statusPillCompleted
                                      : styles.statusPillProgress,
                                  ]}
                                >
                                  <Ionicons
                                    name={statusIcon}
                                    size={12}
                                    color={statusColor}
                                  />
                                  <Text
                                    style={[
                                      styles.statusPillText,
                                      { color: statusColor },
                                    ]}
                                  >
                                    {meta.statusLabel}
                                  </Text>
                                </View>
                              </View>
                            ) : null}

                            <Text
                              style={styles.expandedPlanTitle}
                              numberOfLines={2}
                            >
                              {meta.planName}
                            </Text>

                            {essentialStatsParts.length > 0 || (!meta.isDefaultPlan && compactTrainer) ? (
                              <View style={styles.essentialMetaRow}>
                                {!meta.isDefaultPlan && compactTrainer ? (
                                  <Text
                                    style={styles.essentialMetaTrainer}
                                    numberOfLines={1}
                                  >
                                    {compactTrainer}
                                  </Text>
                                ) : null}
                                {essentialStatsParts.map((part, idx) => (
                                  <View key={part} style={styles.essentialMetaSegment}>
                                    {idx > 0 || (!meta.isDefaultPlan && compactTrainer) ? (
                                      <Text style={styles.essentialMetaDot}>•</Text>
                                    ) : null}
                                    <Text style={styles.essentialMetaText}>{part}</Text>
                                  </View>
                                ))}
                              </View>
                            ) : null}
                          </View>

                          <View style={styles.collapseIconBtn}>
                            <Ionicons
                              name="chevron-up"
                              size={18}
                              color={palette.textSecondary}
                            />
                          </View>
                        </Pressable>

                        {/* Weekly Consistency Progress Bar */}
                        {meta.consistencyPercent > 0 || meta.completedSessions > 0 ? (
                          <View style={styles.consistencyBlock}>
                            <View style={styles.consistencyHeaderRow}>
                              <Text style={styles.consistencyLabel}>
                                Weekly consistency
                              </Text>
                              <Text style={styles.consistencyValue}>
                                {`${meta.consistencyPercent}%${
                                  meta.completedSessions > 0
                                    ? ` • ${meta.completedSessions} ${meta.completedSessions === 1 ? "session" : "sessions"}`
                                    : ""
                                }`}
                              </Text>
                            </View>
                            <View style={styles.consistencyTrack}>
                              <View
                                style={[
                                  styles.consistencyFill,
                                  {
                                    width: `${meta.consistencyPercent > 0 ? clampPercent(meta.consistencyPercent, 4, 100) : 0}%`,
                                    backgroundColor: meta.isCompleted
                                      ? "#34C759"
                                      : "#E91E63",
                                  },
                                ]}
                              />
                            </View>
                          </View>
                        ) : null}

                        {/* Day-Specific Pre-Workout Warm-Up Routine (Specificity + 3-Step Formula + Google SVGs) */}
                        {typeof WorkoutWarmupCard === "function" &&
                        typeof resolveWarmupForWorkout === "function" ? (
                          <WorkoutWarmupCard
                            warmup={resolveWarmupForWorkout(workout, memberGenderRaw)}
                            memberGender={memberGenderRaw}
                            dark={isDark}
                            workoutName={workout.workout_plan_name}
                            externalStopSignal={effectiveWarmupStopSignal}
                            onLiveStateChange={handleWarmupLiveChange}
                            workoutCompleted={meta.isCompleted}
                            onStartMainWorkout={() =>
                              navigation?.navigate?.("MemberWorkoutSession", {
                                workoutPlanUuid: workout.workout_plan_uuid,
                              })
                            }
                            onWarmupComplete={(mins) =>
                              setCompletedWarmupByPlan((prev) => ({
                                ...prev,
                                [workout.workout_plan_uuid]: mins,
                              }))
                            }
                            dayContextLabel={
                              selectedCalendarDay
                                ? selectedCalendarDay.isToday
                                  ? "Today"
                                  : selectedCalendarDay.shortDay
                                : "Today"
                            }
                          />
                        ) : null}

                        {/* Grouped Inset Exercise List (Interactive) */}
                        <View style={styles.exerciseChecklistBox}>
                          <View style={styles.exerciseListHeader}>
                            <Text style={styles.exerciseListKicker}>
                              EXERCISES
                            </Text>
                            {meta.totalExercises > 0 ? (
                              <Text style={styles.exerciseListHint}>
                                Tap any for guide
                              </Text>
                            ) : null}
                          </View>

                          {visibleExercises.length > 0 ? (
                            <View style={styles.exerciseItemsWrap}>
                              {visibleExercises.map((ex, exIndex) => {
                                const exDone = meta.isCompleted || ex.completed;
                                const subMeta = [ex.equipment, ex.restText]
                                  .filter(Boolean)
                                  .join(" • ");
                                const resolvedMedia =
                                  typeof resolveGenderExerciseMedia === "function"
                                    ? resolveGenderExerciseMedia({
                                        memberGender: memberGenderRaw,
                                        sessionGender: ex.gender,
                                        slug: ex.slug,
                                        name: ex.name,
                                        group: ex.muscleGroup ?? meta.focusTag ?? workout.goal,
                                        category: workout.category,
                                      })
                                    : null;
                                const exThumbImage = resolvedMedia?.image ?? null;
                                const exThumbGender = resolvedMedia?.gender ?? effectiveMemberGender;
                                const exThumbCategory =
                                  resolvedMedia?.category ?? ex.muscleGroup ?? meta.focusTag ?? workout.category;
                                return (
                                  <Pressable
                                    key={`${workout.workout_plan_uuid}-ex-${exIndex}`}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Open ${ex.name} exercise guide`}
                                    onPress={() =>
                                      navigation?.navigate?.("MemberExerciseDetail", {
                                        workoutPlanUuid: workout.workout_plan_uuid,
                                        exerciseIndex: exIndex,
                                      })
                                    }
                                    style={({ pressed }) => [
                                      styles.exerciseRow,
                                      exIndex > 0 && styles.exerciseRowBorder,
                                      pressed && styles.pressedSoft,
                                    ]}
                                  >
                                    <View style={styles.exerciseLeft}>
                                      <View style={styles.exerciseMediaWrap}>
                                        {exThumbImage ? (
                                          <Image
                                            source={exThumbImage}
                                            style={styles.exerciseThumbImage}
                                            resizeMode="cover"
                                            accessibilityLabel={`${exThumbGender} ${ex.name} demonstration`}
                                          />
                                        ) : typeof GenderWorkoutIllustration === "function" ? (
                                          <GenderWorkoutIllustration
                                            gender={exThumbGender}
                                            category={exThumbCategory}
                                            exerciseName={ex.name}
                                            size={44}
                                            dark={isDark}
                                          />
                                        ) : (
                                          <View style={styles.exerciseIndexBadge}>
                                            <Text style={styles.exerciseIndexText}>
                                              {exIndex + 1}
                                            </Text>
                                          </View>
                                        )}
                                        {exDone ? (
                                          <View style={styles.exerciseThumbDoneDot}>
                                            <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                                          </View>
                                        ) : null}
                                      </View>
                                      <View style={styles.exerciseCopyCol}>
                                        <Text
                                          style={styles.exerciseName}
                                          numberOfLines={1}
                                        >
                                          {ex.name}
                                        </Text>
                                        {subMeta ? (
                                          <Text
                                            style={styles.exerciseSubMeta}
                                            numberOfLines={1}
                                          >
                                            {subMeta}
                                          </Text>
                                        ) : null}
                                      </View>
                                    </View>

                                    <View style={styles.exerciseRight}>
                                      <View style={styles.exerciseSetsBadge}>
                                        <Text style={styles.exerciseSetsReps}>
                                          {ex.setsRepsCompact}
                                        </Text>
                                      </View>
                                      <Ionicons
                                        name="chevron-forward"
                                        size={14}
                                        color={palette.textTertiary}
                                      />
                                    </View>
                                  </Pressable>
                                );
                              })}
                            </View>
                          ) : (
                            <View style={styles.exerciseEmptyRow}>
                              <Ionicons
                                name="information-circle-outline"
                                size={16}
                                color={palette.textTertiary}
                              />
                              <Text style={styles.exerciseEmptyText}>
                                Open Summary to review your assigned workout details.
                              </Text>
                            </View>
                          )}

                          {hiddenExerciseCount > 0 ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                showAllExercises
                                  ? "Show fewer exercises"
                                  : `Show all ${meta.exercises.length} exercises`
                              }
                              onPress={() =>
                                setShowAllExercisesMap((prev) => ({
                                  ...prev,
                                  [workout.workout_plan_uuid]: !showAllExercises,
                                }))
                              }
                              style={({ pressed }) => [
                                styles.showMoreExercisesBtn,
                                pressed && styles.pressedSoft,
                              ]}
                            >
                              <Text style={styles.showMoreExercisesText}>
                                {showAllExercises
                                  ? "Show fewer exercises"
                                  : `Show all ${meta.exercises.length} exercises (+${hiddenExerciseCount} more)`}
                              </Text>
                              <Ionicons
                                name={showAllExercises ? "chevron-up" : "chevron-down"}
                                size={14}
                                color="#007AFF"
                              />
                            </Pressable>
                          ) : null}
                        </View>

                        {/* Bottom Action Buttons (48pt Touch Targets) */}
                        <View style={styles.expandedActionsRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              meta.isCompleted ? "Repeat Workout" : "Start Workout"
                            }
                            onPress={() =>
                              navigation?.navigate?.("MemberWorkoutSession", {
                                workoutPlanUuid: workout.workout_plan_uuid,
                              })
                            }
                            style={({ pressed }) => [
                              styles.repeatWorkoutBtn,
                              pressed && styles.pressedPrimary,
                            ]}
                          >
                            <Ionicons
                              name={meta.isCompleted ? "repeat-outline" : "play"}
                              size={17}
                              color="#FFFFFF"
                            />
                            <Text style={styles.repeatWorkoutBtnText}>
                              {meta.isCompleted ? "Repeat Workout" : "Start Workout"}
                            </Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Workout Summary"
                            onPress={() =>
                              navigation?.navigate?.("MemberWorkoutDetail", {
                                workoutPlanUuid: workout.workout_plan_uuid,
                              })
                            }
                            style={({ pressed }) => [
                              styles.summaryBtn,
                              pressed && styles.pressedSoft,
                            ]}
                          >
                            <Ionicons
                              name="document-text-outline"
                              size={16}
                              color={palette.textPrimary}
                            />
                            <Text style={styles.summaryBtnText}>Summary</Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  }

                  // Compact Workout Card (Clean Workout Name + Essential Info)
                  const compactMetaParts = [
                    meta.durationMins ? `${meta.durationMins} min` : null,
                    meta.totalExercises > 0
                      ? `${meta.totalExercises} ${meta.totalExercises === 1 ? "exercise" : "exercises"}`
                      : null,
                  ].filter(Boolean);

                  return (
                    <Pressable
                      key={workout.workout_plan_uuid}
                      accessibilityRole="button"
                      accessibilityLabel={`Expand ${meta.planName}`}
                      accessibilityState={{ expanded: false }}
                      onPress={() => setExpandedWorkoutId(workout.workout_plan_uuid)}
                      style={({ pressed }) => [
                        styles.compactPlanCard,
                        pressed && styles.pressedSoft,
                      ]}
                    >
                      <View style={styles.compactPlanLeft}>
                        {meta.status !== "assigned" ? (
                          <View style={styles.tagPillsRowCompact}>
                            <View
                              style={[
                                styles.statusPill,
                                meta.status === "completed"
                                  ? styles.statusPillCompleted
                                  : styles.statusPillProgress,
                              ]}
                            >
                              <Ionicons
                                name={statusIcon}
                                size={11}
                                color={statusColor}
                              />
                              <Text
                                style={[
                                  styles.statusPillText,
                                  { color: statusColor },
                                ]}
                              >
                                {meta.statusLabel}
                              </Text>
                            </View>
                          </View>
                        ) : null}

                        <Text style={styles.compactPlanTitle} numberOfLines={1}>
                          {meta.planName}
                        </Text>
                        {compactMetaParts.length > 0 ? (
                          <Text style={styles.compactPlanSubtitle} numberOfLines={1}>
                            {compactMetaParts.join(" • ")}
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.compactRightGroup}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Start ${meta.planName}`}
                          onPress={(event: any) => {
                            event?.stopPropagation?.();
                            navigation?.navigate?.("MemberWorkoutSession", {
                              workoutPlanUuid: workout.workout_plan_uuid,
                            });
                          }}
                          style={({ pressed }) => [
                            styles.compactStartBtn,
                            pressed && styles.pressedPrimary,
                          ]}
                        >
                          <Ionicons
                            name={meta.isCompleted ? "repeat-outline" : "play"}
                            size={13}
                            color="#FFFFFF"
                          />
                          <Text style={styles.compactStartBtnText}>
                            {meta.isCompleted ? "Repeat" : "Start"}
                          </Text>
                        </Pressable>
                        <Ionicons
                          name="chevron-down"
                          size={17}
                          color={palette.textTertiary}
                        />
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          )
        ) : /* TAB 2: GYM CLASSES */
        classesQuery?.isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color="#E91E63" size="small" />
            <Text style={styles.stateSub}>Loading gym classes...</Text>
          </View>
        ) : classes.length === 0 ? (
          <View style={styles.stateBox}>
            <Ionicons name="calendar-outline" size={28} color={palette.textSecondary} />
            <Text style={styles.stateTitle}>No Gym Classes Scheduled</Text>
            <Text style={styles.stateSub}>
              Upcoming group classes from your gym will appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.cardsColumn}>
            {classes.map((cls, index) => {
              const badgeColors = getClassCategoryBadgeStyle(
                cls.class_type || cls.class_name,
                index,
              );
              const seatsLeft = Math.max(0, cls.available_seats ?? 0);
              const isBooked =
                cls.booking_status === "booked" ||
                cls.booking_status === "waiting_list";
              const isPrimaryBtn = index === 0 && !isBooked;
              const coachName = cls.trainer_name
                ? cls.trainer_name.startsWith("Coach")
                  ? cls.trainer_name
                  : `Coach ${cls.trainer_name.split(" ")[0]}`
                : null;
              const classDuration = (cls as any)?.duration_minutes
                ? `${(cls as any).duration_minutes}m`
                : null;
              const studioRoom = (cls as any)?.room || (cls as any)?.location || null;
              const subtitleParts = [
                coachName,
                cls.time
                  ? `${cls.time}${classDuration ? ` (${classDuration})` : ""}`
                  : classDuration,
                studioRoom,
              ].filter(Boolean);

              return (
                <View key={cls.class_uuid} style={styles.classCard}>
                  <View style={styles.classCardTopRow}>
                    <View
                      style={[
                        styles.classCategoryPill,
                        {
                          backgroundColor: badgeColors.bg,
                          borderColor: badgeColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.classCategoryPillText,
                          { color: badgeColors.text },
                        ]}
                      >
                        {cls.class_type || "Group Class"}
                      </Text>
                    </View>

                    {seatsLeft <= 1 ? (
                      <View style={styles.spotsBadgeRow}>
                        <Ionicons
                          name="alert-circle-outline"
                          size={14}
                          color="#E91E63"
                        />
                        <Text
                          style={[styles.spotsBadgeText, { color: "#E91E63" }]}
                        >
                          {seatsLeft === 0 ? "Full" : "1 spot left!"}
                        </Text>
                      </View>
                    ) : seatsLeft <= 4 ? (
                      <View style={styles.spotsBadgeRow}>
                        <Ionicons
                          name="flame-outline"
                          size={14}
                          color="#E91E63"
                        />
                        <Text
                          style={[styles.spotsBadgeText, { color: "#E91E63" }]}
                        >
                          {`${seatsLeft} spots left`}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.spotsNeutralText}>
                        {`${seatsLeft} spots left`}
                      </Text>
                    )}
                  </View>

                  <View style={styles.classInfoBlock}>
                    <Text style={styles.classTitle}>{cls.class_name}</Text>
                    <Text style={styles.classSubtitle}>
                      {subtitleParts.length > 0
                        ? subtitleParts.join(" • ")
                        : (cls.class_type || "Group Class")}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isBooked
                        ? `Cancel ${cls.class_name}`
                        : `Book Spot for ${cls.class_name}`
                    }
                    disabled={
                      Boolean(bookClass?.isPending || cancelClass?.isPending)
                    }
                    onPress={() => {
                      if (isBooked) {
                        cancelClass?.mutate?.(cls.class_uuid);
                      } else {
                        bookClass?.mutate?.(cls.class_uuid);
                      }
                    }}
                    style={[
                      styles.bookSpotBtn,
                      isPrimaryBtn
                        ? styles.bookSpotBtnPrimary
                        : styles.bookSpotBtnSecondary,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bookSpotBtnText,
                        !isPrimaryBtn && { color: palette.textPrimary },
                      ]}
                    >
                      {isBooked ? "Booked • Cancel Spot" : "Book Spot"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const cachedWorkoutStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberWorkoutStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedWorkoutStyles[key]) {
    cachedWorkoutStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedWorkoutStyles[key]!;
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
  islandRow: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
    gap: 4,
  },
  islandStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 8,
  },
  islandStatusText: {
    color: p.textTertiary,
    fontSize: 10.5,
    fontWeight: "500",
    letterSpacing: -0.1,
    flexShrink: 1,
  },
  dynamicIslandLive: {
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: "100%",
  },
  liveIslandShell: {
    flexDirection: "row",
    alignItems: "center",
    maxWidth: "100%",
  },
  liveChipInner: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 38,
    paddingLeft: 13,
    paddingRight: 8,
    paddingVertical: 6,
    gap: 7,
    flexShrink: 1,
  },
  islandLiveText: {
    color: p.accent,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  islandDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginLeft: 2,
  },
  islandStepDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: p.textTertiary,
    opacity: 0.45,
  },
  islandCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: p.surfaceInset,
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
  liveTrackButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: p.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    borderRadius: 999,
  },
  liveTrackButtonActive: {
    backgroundColor: p.accent,
  },
  liveTrackButtonText: {
    color: p.white,
    fontSize: 13.5,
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
  goalCardKicker: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  goalPeriodPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  goalPeriodPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  goalSelectorShell: {
    borderRadius: 14,
  },
  goalSelectorRow: {
    flexDirection: "row",
    padding: 3,
    gap: 3,
  },
  goalSelectorRowWrapped: {
    flexWrap: "wrap",
    gap: 4,
  },
  goalSelectorTab: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 11,
    paddingHorizontal: 5,
  },
  goalSelectorTabWrapped: {
    flexBasis: "48%",
    flexGrow: 1,
  },
  goalSelectorTabActive: {
    backgroundColor: p.isDark ? "rgba(255,255,255,0.14)" : p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  goalSelectorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  goalSelectorLabel: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  goalSelectorLabelActive: {
    color: p.textPrimary,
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
    paddingHorizontal: 16,
    gap: 1,
  },
  ringsCenterPercent: {
    color: p.textPrimary,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  ringsCenterValue: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  ringsCenterSub: {
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: 1,
  },
  singleGoalInfoCol: {
    flex: 1,
    minWidth: 0,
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
    flexShrink: 1,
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
  segmentedShell: {
    borderRadius: 16,
  },
  segmentedTrack: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  segmentedOption: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentedOptionActive: {
    backgroundColor: p.isDark ? "rgba(255,255,255,0.14)" : p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  segmentedOptionText: {
    color: p.textSecondary,
    fontSize: 13.5,
    fontWeight: "600",
  },
  segmentedOptionTextActive: {
    color: p.textPrimary,
    fontWeight: "700",
  },
  cardsColumn: {
    gap: 12,
  },
  plansSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  plansSectionKicker: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  plansCountBadge: {
    color: p.textTertiary,
    fontSize: 12,
    fontWeight: "600",
  },
  planFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  planFilterChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    alignItems: "center",
    justifyContent: "center",
  },
  planFilterChipActive: {
    backgroundColor: p.accentSoft,
    borderColor: p.accentBorder,
  },
  planFilterChipText: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  planFilterChipTextActive: {
    color: p.accent,
    fontWeight: "700",
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: p.accentSoft,
    borderWidth: 1,
    borderColor: p.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  resetFilterBtn: {
    marginTop: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: p.accentSoft,
    borderWidth: 1,
    borderColor: p.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  resetFilterBtnText: {
    color: p.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  pressedSoft: {
    opacity: 0.74,
  },
  pressedPrimary: {
    opacity: 0.86,
  },
  expandedPlanCard: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 18,
    gap: 14,
    ...(p.isDark
      ? {}
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.05,
          shadowRadius: 10,
          elevation: 2,
        }),
  },
  expandedTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  expandedTopLeft: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  tagPillsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  tagPillsRowCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    marginBottom: 2,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillCompleted: {
    backgroundColor: p.successSoft,
    borderColor: p.successBorder,
  },
  statusPillProgress: {
    backgroundColor: p.linkSoft,
    borderColor: p.linkBorder,
  },
  statusPillPending: {
    backgroundColor: p.accentSoft,
    borderColor: p.accentBorder,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  focusTagPill: {
    backgroundColor: p.linkSoft,
    borderColor: p.linkBorder,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  focusTagPillText: {
    color: p.link,
    fontSize: 11,
    fontWeight: "700",
  },
  levelTagPill: {
    backgroundColor: p.surfaceInset,
    borderColor: p.hairline,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  levelTagPillText: {
    color: p.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  expandedPlanTitle: {
    color: p.textPrimary,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "800",
    letterSpacing: -0.35,
  },
  essentialMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  essentialMetaSegment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  essentialMetaTrainer: {
    color: p.link,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  essentialMetaDot: {
    color: p.textTertiary,
    fontSize: 12,
    fontWeight: "600",
  },
  essentialMetaText: {
    color: p.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  trainerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  expandedPlanSubtitle: {
    color: p.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    flexShrink: 1,
  },
  collapseIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  planMetaStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  planMetaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.hairline,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  planMetaChipText: {
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  consistencyBlock: {
    gap: 6,
  },
  consistencyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  consistencyLabel: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  consistencyValue: {
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  consistencyTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: p.surfaceInset,
    overflow: "hidden",
  },
  consistencyFill: {
    height: "100%",
    borderRadius: 999,
  },
  coachNoteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: p.linkSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.linkBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  coachNoteText: {
    flex: 1,
    color: p.textPrimary,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: "500",
  },
  exerciseChecklistBox: {
    backgroundColor: p.surfaceInset,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.hairline,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 6,
  },
  exerciseListHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  exerciseListKicker: {
    color: p.textTertiary,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  exerciseListHint: {
    color: p.textTertiary,
    fontSize: 11,
    fontWeight: "500",
  },
  exerciseItemsWrap: {
    gap: 0,
  },
  exerciseRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  exerciseRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.hairline,
  },
  exerciseLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  exerciseIndexBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: p.accentSoft,
    borderWidth: 1,
    borderColor: p.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  exerciseIndexBadgeDone: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: p.successSoft,
    borderWidth: 1,
    borderColor: p.successBorder,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  exerciseIndexText: {
    color: p.accent,
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  exerciseCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  exerciseName: {
    color: p.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  exerciseSubMeta: {
    color: p.textTertiary,
    fontSize: 11.5,
    fontWeight: "500",
  },
  exerciseRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  exerciseSetsBadge: {
    backgroundColor: p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  exerciseSetsReps: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  exerciseEmptyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 2,
  },
  exerciseEmptyText: {
    flex: 1,
    color: p.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  showMoreExercisesBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.hairline,
    marginTop: 2,
    paddingTop: 6,
  },
  showMoreExercisesText: {
    color: "#007AFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  expandedActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  repeatWorkoutBtn: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: p.accent,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  repeatWorkoutBtnText: {
    color: p.white,
    fontSize: 14.5,
    fontWeight: "700",
  },
  summaryBtn: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: p.surfaceInset,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  summaryBtnText: {
    color: p.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  compactPlanCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    gap: 12,
    ...(p.isDark
      ? {}
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 1,
        }),
  },
  compactPlanLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    gap: 4,
  },
  compactPlanTitle: {
    color: p.textPrimary,
    fontSize: 16.5,
    fontWeight: "700",
    letterSpacing: -0.25,
  },
  compactPlanSubtitle: {
    color: p.textSecondary,
    fontSize: 12.5,
    fontWeight: "500",
  },
  compactRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  compactStartBtn: {
    minHeight: 44,
    minWidth: 74,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: p.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  compactStartBtnText: {
    color: p.white,
    fontSize: 13.5,
    fontWeight: "700",
  },
  classCard: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 18,
    gap: 12,
  },
  classCardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  classCategoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  classCategoryPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  spotsBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  spotsBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  spotsNeutralText: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  classInfoBlock: {
    gap: 3,
  },
  classTitle: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  classSubtitle: {
    color: p.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  bookSpotBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  bookSpotBtnPrimary: {
    backgroundColor: p.accent,
  },
  bookSpotBtnSecondary: {
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  bookSpotBtnText: {
    color: p.white,
    fontSize: 14,
    fontWeight: "600",
  },
  stateBox: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 28,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  stateTitle: {
    color: p.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  stateSub: {
    color: p.textSecondary,
    fontSize: 13.5,
    textAlign: "center",
  },
  defaultRotationCard: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    gap: 10,
  },
  defaultRotationHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  defaultBadgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0, 122, 255, 0.14)",
  },
  defaultBadgeText: {
    color: "#007AFF",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  cycleStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  cycleStatusPillDone: {
    backgroundColor: "rgba(52, 199, 89, 0.16)",
  },
  cycleStatusText: {
    color: "#E91E63",
    fontSize: 11,
    fontWeight: "700",
  },
  cycleStatusTextDone: {
    color: "#34C759",
  },
  defaultProgramTitle: {
    color: p.textPrimary,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  defaultProgramSub: {
    color: p.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  cycleProgressWrap: {
    gap: 6,
  },
  cycleProgressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: p.surfaceInset,
    overflow: "hidden",
  },
  cycleProgressFill: {
    height: "100%",
    borderRadius: 999,
  },
  cycleRepeatCaption: {
    color: p.textTertiary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  weekDaysRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 5,
    marginTop: 2,
  },
  weekDayCell: {
    flex: 1,
    minHeight: 62,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  weekDayCellToday: {
    borderColor: "#E91E63",
    borderWidth: 1.5,
    backgroundColor: "rgba(233, 30, 99, 0.12)",
  },
  weekDayCellDone: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.12)",
  },
  weekDayCellRest: {
    opacity: 0.7,
  },
  weekDayShort: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "700",
  },
  weekDayShortToday: {
    color: "#E91E63",
    fontWeight: "800",
  },
  weekDayDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  weekDayFocus: {
    color: p.textSecondary,
    fontSize: 9.5,
    fontWeight: "600",
  },
  weekDayFocusToday: {
    color: p.textPrimary,
    fontWeight: "700",
  },
  programPickerWrap: {
    gap: 6,
    marginTop: 4,
  },
  programPickerLabel: {
    color: p.textTertiary,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  programChipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 4,
  },
  programChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    gap: 2,
    minWidth: 112,
  },
  programChipActive: {
    backgroundColor: "rgba(233, 30, 99, 0.14)",
    borderColor: "#E91E63",
    borderWidth: 1,
  },
  programChipFreq: {
    color: "#007AFF",
    fontSize: 10.5,
    fontWeight: "800",
  },
  programChipFreqActive: {
    color: "#E91E63",
  },
  programChipName: {
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  programChipNameActive: {
    color: p.textPrimary,
    fontWeight: "700",
  },
  todaySchedulePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(0, 122, 255, 0.16)",
  },
  todaySchedulePillText: {
    color: "#007AFF",
    fontSize: 11,
    fontWeight: "700",
  },
  trainerBadgePill: {
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  trainerBadgeText: {
    color: "#34C759",
  },
  subExpiredPill: {
    backgroundColor: "rgba(255, 59, 48, 0.14)",
  },
  subExpiredPillText: {
    color: "#FF3B30",
  },
  weekNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  weekNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  weekNavBtnDisabled: {
    opacity: 0.4,
  },
  weekNavBtnText: {
    color: p.textPrimary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  weekNavTitle: {
    flex: 1,
    textAlign: "center",
    color: p.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  weekDayCellTrainer: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.10)",
  },
  expiredNoticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(255, 59, 48, 0.12)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 59, 48, 0.35)",
  },
  expiredNoticeText: {
    flex: 1,
    color: "#FF3B30",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  upcomingSection: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.border,
  },
  upcomingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  upcomingKicker: {
    color: "#E91E63",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  upcomingSubtitle: {
    color: p.textSecondary,
    fontSize: 11.5,
  },
  upcomingFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  upcomingFilterChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  upcomingFilterChipActive: {
    backgroundColor: "rgba(233, 30, 99, 0.14)",
    borderColor: "#E91E63",
  },
  upcomingFilterChipText: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "700",
  },
  upcomingFilterChipTextActive: {
    color: "#E91E63",
  },
  upcomingList: {
    gap: 6,
  },
  upcomingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  upcomingRowToday: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.10)",
  },
  upcomingRowTrainer: {
    borderColor: "rgba(52, 199, 89, 0.40)",
    backgroundColor: "rgba(52, 199, 89, 0.08)",
  },
  upcomingDateCol: {
    width: 58,
    alignItems: "flex-start",
    gap: 1,
  },
  upcomingDateTag: {
    color: p.textPrimary,
    fontSize: 11.5,
    fontWeight: "800",
  },
  upcomingDateSub: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  upcomingTitle: {
    color: p.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  upcomingMeta: {
    color: p.textSecondary,
    fontSize: 11,
  },
  upcomingSourceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  upcomingSourceTrainer: {
    backgroundColor: "rgba(52, 199, 89, 0.16)",
  },
  upcomingSourceDefault: {
    backgroundColor: "rgba(0, 122, 255, 0.16)",
  },
  upcomingSourceRest: {
    backgroundColor: p.surface,
  },
  upcomingSourceText: {
    fontSize: 10,
    fontWeight: "800",
  },
  upcomingToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: p.surfaceInset,
  },
  upcomingToggleText: {
    color: "#007AFF",
    fontSize: 12,
    fontWeight: "700",
  },
  calendarCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 14,
    gap: 10,
  },
  calendarTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  calendarTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  calendarMonthTitle: {
    color: p.textPrimary,
    fontSize: 15.5,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  calendarSubPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  calendarSubPillText: {
    color: "#34C759",
    fontSize: 10,
    fontWeight: "700",
  },
  calendarWeekSub: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "500",
  },
  calendarToolsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  calendarToolBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(0, 122, 255, 0.12)",
  },
  calendarToolBtnActive: {
    backgroundColor: "#E91E63",
  },
  calendarToolBtnText: {
    color: "#007AFF",
    fontSize: 11,
    fontWeight: "700",
  },
  calendarToolBtnTextActive: {
    color: "#FFFFFF",
  },
  calendarLegendInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  legendText: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  weekDayCellTodayRing: {
    borderColor: "rgba(233, 30, 99, 0.55)",
    borderWidth: 1,
  },
  weekDayNum: {
    color: p.textPrimary,
    fontSize: 13.5,
    fontWeight: "800",
  },
  fullCalendarBox: {
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.border,
  },
  fullCalendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fullCalendarKicker: {
    color: "#E91E63",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  fullCalendarHint: {
    color: p.textTertiary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  calendarWeekBlock: {
    gap: 6,
  },
  calendarWeekBlockLabel: {
    color: p.textSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  calendarGridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  calendarGridCell: {
    width: 44,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: "center",
    gap: 3,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  calendarGridCellTrainer: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.10)",
  },
  calendarGridCellSelected: {
    borderColor: "#E91E63",
    borderWidth: 1.5,
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  calendarGridDayShort: {
    color: p.textSecondary,
    fontSize: 9.5,
    fontWeight: "700",
  },
  calendarGridDateNum: {
    color: p.textPrimary,
    fontSize: 13,
    fontWeight: "800",
  },
  calendarGridDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
  daySourceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  genderGuidePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  genderGuidePillMale: {
    backgroundColor: "rgba(0, 122, 255, 0.12)",
    borderColor: "rgba(0, 122, 255, 0.30)",
  },
  genderGuidePillFemale: {
    backgroundColor: "rgba(233, 30, 99, 0.12)",
    borderColor: "rgba(233, 30, 99, 0.30)",
  },
  genderGuidePillText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  exerciseMediaWrap: {
    position: "relative",
    width: 44,
    height: 44,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  exerciseThumbImage: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  exerciseThumbDoneDot: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#34C759",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: p.surface,
  },
  backToTodayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  pillHitTarget: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  calendarToolPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(0, 122, 255, 0.12)",
  },
  calendarToolPillActive: {
    backgroundColor: "#E91E63",
  },
  calendarMetaBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  calendarWeekCountText: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  calendarArrowsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  chevronHitTarget: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  calendarStripScrollContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingRight: 10,
  },
  swipeDayCell: {
    width: 50,
    minHeight: 62,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  selectedDayHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  selectedDayHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  backToTodayPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  backToTodayText: {
    color: "#E91E63",
    fontSize: 11.5,
    fontWeight: "700",
  },
  });
