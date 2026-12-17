import type * as React from "react";
import { MemberWorkoutDetailScreenView, ActionView, InfoView, PanelView, SummaryView, ExercisePanelView, TipsView, TipView, ProgressChartView } from "./MemberWorkoutDetailScreen.presentation";
import { s, createStyles } from "./MemberWorkoutDetailScreen.styles";
import { showAlert } from "../../utils/appAlert";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { useAppTheme } from "../../theme/AppThemeProvider";

import { Screen } from "../../components/Screen";
import type { GenderExerciseAsset } from "../../data/genderExerciseLibrary";
import { useMemberProfile, useMemberWorkouts } from "../../hooks/useMember";
import { useMemberWorkoutGoal } from "../../hooks/useMemberWorkoutGoal";
import { useWorkoutLiveTrack } from "../../hooks/useWorkoutLiveTrack";
import { useWorkoutLiveStore } from "../../store/useWorkoutLiveStore";
import { computeDayWorkoutGoalData } from "../../utils/workoutGoalMetrics";
import { getApiErrorMessage } from "../../services/api/client";
import type { MemberWorkout } from "../../types/member";
import { resolveGenderExerciseMedia } from "../../utils/genderWorkoutMedia";

type Tab = "plan" | "details" | "notes" | "history";
type Icon = keyof typeof Ionicons.glyphMap;
export type ExerciseData = { name: string; group: string; sets: number; reps: string; rest: string; equipment: string; gender?: string; exerciseId?: string; image?: GenderExerciseAsset["image"] };

const fallbackHero = require("../../../assets/images/workout-plan-library.png");
const muscleImages: Record<string, any> = {
  chest: require("../../../assets/images/repdb/muscles/pectoralis-major.webp"),
  back: require("../../../assets/images/repdb/muscles/latissimus-dorsi.webp"),
  shoulders: require("../../../assets/images/repdb/muscles/lateral-deltoid.webp"),
  arms: require("../../../assets/images/repdb/muscles/triceps-brachii.webp"),
  triceps: require("../../../assets/images/repdb/muscles/triceps-brachii.webp"),
  biceps: require("../../../assets/images/repdb/muscles/biceps-brachii.webp"),
  legs: require("../../../assets/images/repdb/muscles/quadriceps.webp"),
  glutes: require("../../../assets/images/repdb/muscles/gluteus-maximus.webp"),
  core: require("../../../assets/images/repdb/muscles/rectus-abdominis.webp"),
};

function value(source: unknown, keys: string[], fallback = "") {
  if (!source || typeof source !== "object") return fallback;
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    const item = record[key];
    if ((typeof item === "string" || typeof item === "number") && String(item).trim()) return String(item).trim();
  }
  return fallback;
}

function numberValue(source: unknown, keys: string[], fallback: number) {
  const parsed = Number(value(source, keys));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveExerciseImage(
  sessionGender: string,
  exerciseId: string,
  name: string,
  group: string,
  memberGender?: string | null,
) {
  const resolved = resolveGenderExerciseMedia({
    memberGender,
    sessionGender,
    exerciseId,
    name,
    group,
  });
  return resolved;
}

export function exercisesOf(workout: MemberWorkout, memberGender?: string | null): ExerciseData[] {
  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  let rawList: unknown[] = [];
  if (Array.isArray(todayObj?.exercises) && todayObj.exercises.length) {
    rawList = todayObj.exercises;
  } else if (Array.isArray(workout.sessions) && workout.sessions.length) {
    const nested = workout.sessions.flatMap((sess) =>
      sess && typeof sess === "object" && Array.isArray((sess as Record<string, unknown>).exercises)
        ? ((sess as Record<string, unknown>).exercises as unknown[])
        : [],
    );
    rawList = nested.length ? nested : workout.sessions;
  } else if (Array.isArray(workout.weekly_plan) && workout.weekly_plan.length) {
    const nested = workout.weekly_plan.flatMap((day) =>
      day && typeof day === "object" && Array.isArray((day as Record<string, unknown>).exercises)
        ? ((day as Record<string, unknown>).exercises as unknown[])
        : [],
    );
    rawList = nested.length ? nested : workout.weekly_plan;
  }
  return rawList.map((session, index) => {
    const name = value(session, ["name", "title", "exercise_name"], `Exercise ${index + 1}`);
    const sessionGender = value(session, ["gender"]);
    const exerciseId = value(session, ["exerciseId", "exercise_id", "slug"]);
    const group = value(session, ["group", "category", "focus"], workout.goal);
    const resolvedMedia = resolveExerciseImage(sessionGender, exerciseId, name, group, memberGender);
    return {
      name,
      gender: resolvedMedia.gender,
      exerciseId,
      group,
      equipment: value(session, ["equipment"], "Gym equipment"),
      sets: numberValue(session, ["sets"], workout.level.toLowerCase().includes("begin") ? 3 : 4),
      reps: value(session, ["reps", "rep_range"], "10–12"),
      rest: value(session, ["rest", "rest_time", "rest_seconds"], index % 2 ? "90s" : "60s"),
      image: resolvedMedia.image ?? undefined,
    };
  });
}

function planStatus(workout: MemberWorkout) {
  return workout.completion_status.toLowerCase().includes("complete") ? "Completed" : workout.completion_status.toLowerCase().includes("pending") ? "Pending" : "Not Started";
}

export function useMemberWorkoutDetailScreenPresentation() {
  const { colors } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const query = useMemberWorkouts();
  const profileQuery = useMemberProfile();
  const memberGender = profileQuery.data?.gender ?? null;
  const { width } = useWindowDimensions();
  const stacked = width < 1080;
  const [tab, setTab] = useState<Tab>("plan");
  const workout = query.data?.find((item) => item.workout_plan_uuid === route.params?.workoutPlanUuid) ?? query.data?.[0];
  const exercises = useMemo(() => workout ? exercisesOf(workout, memberGender) : [], [workout, memberGender]);
  const workouts = query.data ?? [];
  const dayGoalData = useMemo(
    () => computeDayWorkoutGoalData(workouts, { weightKg: profileQuery.data?.weight }),
    [workouts, profileQuery.data?.weight],
  );
  const { workoutGoalMetric, setWorkoutGoalMetric } = useMemberWorkoutGoal();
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
    targets: dayGoalData.targets,
    completed: dayGoalData.completed,
    consistency: dayGoalData.consistency,
    calories: dayGoalData.calories,
    duration: dayGoalData.duration,
    monthlyCompletedDays: dayGoalData.monthlyCompletedDays,
    monthlyTargetDays: dayGoalData.monthlyTargetDays,
    monthLabel: dayGoalData.monthLabel,
    workoutName: workout?.workout_plan_name ?? "Live Workout",
    warmupLive,
    workoutSessionLive,
    activeMode: activePillMode,
    onSelectMode: setPillMode,
    onStopAll: stopAllLiveTracking,
    onOpenWorkoutScreen: () => navigation?.navigate?.("MemberWorkout"),
  });

  if (query.isLoading) return { kind: "view1" as const, props: { s } };
  if (query.error || !workout) return { kind: "view2" as const, props: { s, query, Action, navigation } };

  const totalSets = exercises.reduce((sum, item) => sum + item.sets, 0);
  const totalRepsLow = exercises.reduce((sum, item) => sum + item.sets * (Number(item.reps.match(/\d+/)?.[0]) || 10), 0);
  const duration = Math.max(30, exercises.length * 8);
  const focus = exercises[0]?.group || workout.goal;
  const equipment = [...new Set(exercises.map((item) => item.equipment))].slice(0, 2).join(", ") || "Gym equipment";
  const heroImage = exercises[0]?.image ?? fallbackHero;
  const muscleKey = Object.keys(muscleImages).find((key) => focus.toLowerCase().includes(key)) ?? "arms";

  return { kind: "view3" as const, props: { s, query, navigation, workout, memberGender, Action, planStatus, stacked, heroImage, exercises, Info, duration, focus, equipment, setTab, tab, ExercisePanel, Panel, muscleImages, muscleKey, Summary, totalSets, totalRepsLow, Tips, ProgressChart, liveTrack, onWarmupLiveChange: syncWarmupLive, warmupStopSignal } };
}

export function MemberWorkoutDetailScreen(...args: Parameters<typeof useMemberWorkoutDetailScreenPresentation>): React.JSX.Element {
  return <MemberWorkoutDetailScreenView model={useMemberWorkoutDetailScreenPresentation(...args)} />;
}

export function useActionPresentation({ icon, label, onPress }: { icon: Icon; label: string; onPress: () => void }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { onPress, s: themed, icon, label } }; }

function Action(...args: Parameters<typeof useActionPresentation>): React.JSX.Element {
  return <ActionView model={useActionPresentation(...args)} />;
}
export function useInfoPresentation({ icon, label, value: detail, tone }: { icon: Icon; label: string; value: string; tone: string }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { s: themed, tone, icon, label, detail } }; }

function Info(...args: Parameters<typeof useInfoPresentation>): React.JSX.Element {
  return <InfoView model={useInfoPresentation(...args)} />;
}
export function usePanelPresentation({ title, children, style }: { title: string; children: React.ReactNode; style?: any }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { s: themed, style, title, children } }; }

function Panel(...args: Parameters<typeof usePanelPresentation>): React.JSX.Element {
  return <PanelView model={usePanelPresentation(...args)} />;
}
export function useSummaryPresentation({ icon, label, value: detail, tone }: { icon: Icon; label: string; value: string; tone: string }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { s: themed, tone, icon, label, detail } }; }

function Summary(...args: Parameters<typeof useSummaryPresentation>): React.JSX.Element {
  return <SummaryView model={useSummaryPresentation(...args)} />;
}

export function useExercisePanelPresentation({ exercises, detailed, onOpen }: { exercises: ExerciseData[]; detailed: boolean; onOpen: (index: number) => void }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { Panel, detailed, s: themed, exercises, onOpen, fallbackHero } }; }

function ExercisePanel(...args: Parameters<typeof useExercisePanelPresentation>): React.JSX.Element {
  return <ExercisePanelView model={useExercisePanelPresentation(...args)} />;
}

export function useTipsPresentation() { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { Panel, s: themed, Tip } }; }

function Tips(...args: Parameters<typeof useTipsPresentation>): React.JSX.Element {
  return <TipsView model={useTipsPresentation(...args)} />;
}
export function useTipPresentation({ icon, text, tone }: { icon: Icon; text: string; tone: string }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); return { kind: "view1" as const, props: { s: themed, tone, icon, text } }; }

function Tip(...args: Parameters<typeof useTipPresentation>): React.JSX.Element {
  return <TipView model={useTipPresentation(...args)} />;
}

export function useProgressChartPresentation({ consistency }: { consistency: number }) { const { colors } = useAppTheme(); const themed = useMemo(() => createStyles(colors), [colors]); const points = [18, 44, 39, 68, 47, 72, 64, 84, 67, Math.max(25, consistency)].map((point, index) => `${28 + index * 48},${130 - point}`).join(" "); return { kind: "view1" as const, props: { s: themed, points, consistency } }; }

function ProgressChart(...args: Parameters<typeof useProgressChartPresentation>): React.JSX.Element {
  return <ProgressChartView model={useProgressChartPresentation(...args)} />;
}


