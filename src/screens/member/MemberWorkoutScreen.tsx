import type * as React from "react";
import { MemberWorkoutScreenView, ButtonView, MetricView, WorkoutCardView, StateView } from "./MemberWorkoutScreen.presentation";
import { ui, makeStyles } from "./MemberWorkoutScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Screen } from "../../components/Screen";
import { resolveGenderExerciseMedia } from "../../utils/genderWorkoutMedia";
import {
  useBookClass,
  useCancelClass,
  useCompleteWorkout,
  useMemberActivity,
  useMemberClasses,
  useMemberNotifications,
  useMemberProfile,
  useMemberProgress,
  useMemberTrainer,
  useMemberWorkouts,
  useMemberWorkoutSchedule,
  useSelectDefaultWorkoutProgram
} from "../../hooks/useMember";
import { useMemberWorkoutGoal } from "../../hooks/useMemberWorkoutGoal";
import { useWorkoutLiveTrack } from "../../hooks/useWorkoutLiveTrack";
import { useWorkoutLiveStore } from "../../store/useWorkoutLiveStore";
import { computeDayWorkoutGoalData } from "../../utils/workoutGoalMetrics";
import { useAuthStore } from "../../store/useAuthStore";
import { getApiErrorMessage } from "../../services/api/client";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { shadows, typography } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";
import type { MemberWorkout } from "../../types/member";
import { formatDate } from "../../utils/formatters";

type Filter = "all" | "completed" | "pending" | "not-started";
type Icon = keyof typeof Ionicons.glyphMap;
const fallbackWorkoutImage = require("../../../assets/images/workout-plan-library.png");

function textOf(value: unknown, keys: string[], fallback = "") {
  if (!value || typeof value !== "object") return fallback;
  const record = value as Record<string, unknown>;
  for (const key of keys) if (typeof record[key] === "string" && String(record[key]).trim()) return String(record[key]).trim();
  return fallback;
}

function sessionOf(workout: MemberWorkout) {
  return workout.today_workout ?? workout.sessions?.[0] ?? workout.weekly_plan?.[0] ?? null;
}

function statusOf(workout: MemberWorkout): Exclude<Filter, "all"> {
  const status = workout.completion_status.toLowerCase();
  if (status.includes("complete")) return "completed";
  if (status.includes("pending") || status.includes("progress")) return "pending";
  return "not-started";
}

function imageOf(workout: MemberWorkout, memberGender?: string | null) {
  const session = sessionOf(workout);
  const firstNested =
    session && typeof session === "object" && Array.isArray((session as Record<string, unknown>).exercises)
      ? ((session as Record<string, unknown>).exercises as unknown[])[0]
      : null;
  const target = firstNested && typeof firstNested === "object" ? firstNested : session;
  const sessionGender = textOf(target, ["gender"]) || textOf(session, ["gender"]);
  const id = textOf(target, ["exerciseId", "exercise_id", "slug"]);
  const name = textOf(target, ["name", "title", "exercise_name"]);
  const group = textOf(target, ["group", "category", "focus"]) || workout.category || workout.goal;
  const resolved = resolveGenderExerciseMedia({
    memberGender,
    sessionGender,
    exerciseId: id,
    name,
    group,
  });
  return resolved.image ?? fallbackWorkoutImage;
}

function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function useMemberWorkoutScreenPresentation() {
  const [scheduleWeekOffset, setScheduleWeekOffset] = useState(0);
  const query = useMemberWorkouts();
  const workoutScheduleQuery = useMemberWorkoutSchedule(scheduleWeekOffset);
  const selectDefaultProgram = useSelectDefaultWorkoutProgram();
  const classesQuery = useMemberClasses();
  const bookClass = useBookClass();
  const cancelClass = useCancelClass();
  const completeWorkout = useCompleteWorkout();
  const activityQuery = useMemberActivity();
  const progressQuery = useMemberProgress();
  const profileQuery = useMemberProfile();
  const notificationsQuery = useMemberNotifications(true);
  const trainerQuery = useMemberTrainer();
  const user = useAuthStore((state) => state.user);
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const styles = useMemo(() => makeStyles(colors, compact), [colors, compact]);
  const [filter, setFilter] = useState<Filter>("all");
  const [recent, setRecent] = useState(true);
  const {
    workoutGoalMetric,
    setWorkoutGoalMetric,
  } = useMemberWorkoutGoal();
  const workouts = query.data ?? [];
  const workoutSchedule = workoutScheduleQuery.data ?? null;
  const classes = classesQuery.data ?? [];
  const progressLogs = progressQuery.data ?? [];
  const unreadNotifications = notificationsQuery.data ?? [];
  const trainer = trainerQuery.data ?? null;

  const dayGoalData = useMemo(
    () => computeDayWorkoutGoalData(workouts, { weightKg: profileQuery.data?.weight }),
    [workouts, profileQuery.data?.weight],
  );
  const completed = dayGoalData.completed;
  const consistency = dayGoalData.consistency;
  const calories = dayGoalData.calories;
  const duration = dayGoalData.duration;
  const workoutGoalTargets = dayGoalData.targets;

  const warmupLive = useWorkoutLiveStore((state) => state.warmup);
  const workoutSessionLive = useWorkoutLiveStore((state) => state.workout);
  const activePillMode = useWorkoutLiveStore((state) => state.activeMode);
  const setPillMode = useWorkoutLiveStore((state) => state.setPillMode);
  const syncWarmupLive = useWorkoutLiveStore((state) => state.syncWarmupLive);
  const stopAllLiveTracking = useWorkoutLiveStore((state) => state.stopAllLiveTracking);
  const warmupStopSignal = useWorkoutLiveStore((state) => state.stopSignal);

  const liveTrack = useWorkoutLiveTrack({
    activeMetric: workoutGoalMetric,
    onSelectMetric: setWorkoutGoalMetric,
    targets: workoutGoalTargets,
    completed,
    consistency,
    calories,
    duration,
    monthlyCompletedDays: dayGoalData.monthlyCompletedDays,
    monthlyTargetDays: dayGoalData.monthlyTargetDays,
    monthLabel: dayGoalData.monthLabel,
    workoutName: workouts.find((item) => item.is_assigned_today !== false)?.workout_plan_name ?? workouts[0]?.workout_plan_name ?? "Live Workout",
    warmupLive,
    workoutSessionLive,
    activeMode: activePillMode,
    onSelectMode: setPillMode,
    onStopAll: stopAllLiveTracking,
    onOpenWorkoutScreen: () => navigation?.navigate?.("MemberWorkout"),
  });
  const visible = useMemo(() => {
    const items = filter === "all" ? workouts : workouts.filter((item) => statusOf(item) === filter);
    return [...items].sort((a, b) => {
      const first = new Date(a.starts_at ?? 0).getTime() || 0;
      const second = new Date(b.starts_at ?? 0).getTime() || 0;
      return recent ? second - first : first - second;
    });
  }, [filter, recent, workouts]);

  return {
    kind: "view1" as const,
    props: {
      styles,
      query,
      workoutScheduleQuery,
      workoutSchedule,
      scheduleWeekOffset,
      setScheduleWeekOffset,
      selectDefaultProgram,
      classesQuery,
      classes,
      bookClass,
      cancelClass,
      completeWorkout,
      activity: activityQuery.data,
      progressLogs,
      profile: profileQuery.data,
      memberGender: profileQuery.data?.gender ?? null,
      unreadNotifications,
      trainer,
      user,
      authUid: user?.id ?? null,
      routeParams: route?.params,
      colors,
      Metric,
      completed,
      consistency,
      calories,
      durationText,
      duration,
      setFilter,
      filter,
      navigation,
      ui,
      setRecent,
      recent,
      State,
      visible,
      WorkoutCard,
      compact,
      workouts,
      Button,
      workoutGoalMetric,
      workoutGoalTargets,
      dayGoalData,
      setWorkoutGoalMetric,
      liveTrack,
      onWarmupLiveChange: syncWarmupLive,
      warmupStopSignal,
    }
  };
}

export function MemberWorkoutScreen(...args: Parameters<typeof useMemberWorkoutScreenPresentation>): React.JSX.Element {
  return <MemberWorkoutScreenView model={useMemberWorkoutScreenPresentation(...args)} />;
}

export function useButtonPresentation({ icon, label, onPress, secondary }: { icon: Icon; label: string; onPress: () => void; secondary?: boolean }) {
  const { colors } = useAppTheme();
  return { kind: "view1" as const, props: { onPress, ui, secondary, colors, icon, label } };
}

function Button(...args: Parameters<typeof useButtonPresentation>): React.JSX.Element {
  return <ButtonView model={useButtonPresentation(...args)} />;
}

export function useMetricPresentation({ icon, label, value, sub, tone }: { icon: Icon; label: string; value: string; sub: string; tone: string }) {
  const { colors } = useAppTheme();
  return { kind: "view1" as const, props: { ui, colors, tone, icon, label, value, sub } };
}

function Metric(...args: Parameters<typeof useMetricPresentation>): React.JSX.Element {
  return <MetricView model={useMetricPresentation(...args)} />;
}

export function useWorkoutCardPresentation({ workout, compact, onOpen }: { workout: MemberWorkout; compact: boolean; onOpen: () => void }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors, compact), [colors, compact]);
  const status = statusOf(workout);
  const tone = status === "completed" ? colors.success : status === "pending" ? colors.warning : colors.primary;
  const label = status === "completed" ? "Completed" : status === "pending" ? "Pending" : "Not Started";
  const session = sessionOf(workout);
  const exercise = textOf(session, ["title", "name", "exercise_name"], "Today workout");
  const category = textOf(session, ["group", "category", "focus"], workout.goal);
  return { kind: "view1" as const, props: { styles, onOpen, imageOf, workout, tone, status, category, exercise, label, colors } };
}

function WorkoutCard(...args: Parameters<typeof useWorkoutCardPresentation>): React.JSX.Element {
  return <WorkoutCardView model={useWorkoutCardPresentation(...args)} />;
}

export function useStatePresentation({ icon, title, message, loading }: { icon: Icon; title?: string; message: string; loading?: boolean }) {
  const { colors } = useAppTheme();
  return { kind: "view1" as const, props: { ui, colors, loading, icon, title, message } };
}

function State(...args: Parameters<typeof useStatePresentation>): React.JSX.Element {
  return <StateView model={useStatePresentation(...args)} />;
}




