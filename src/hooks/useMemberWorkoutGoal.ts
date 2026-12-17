import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import { useAuthStore } from "../store/useAuthStore";
import {
  DEFAULT_WORKOUT_GOAL_PREFERENCE,
  DEFAULT_WORKOUT_GOAL_TARGETS,
  getWorkoutGoalStorageKey,
  parseWorkoutGoalPreference,
  sanitizeWorkoutGoalMetric,
  sanitizeWorkoutGoalTarget,
  type WorkoutGoalMetric,
  type WorkoutGoalPreference,
} from "../utils/workoutGoalMetrics";

async function readStoredPref(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStoredPref(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Ignore storage errors
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Manages the member's selected Workout Goal single-ring metric
 * (Total Duration [default] | Complete Workout | Consistency | Active Energy)
 * and custom workout goal targets, persisted locally per signed-in user.
 * Mirrors `useMemberDailyGoal` from the Summary screen.
 */
export function useMemberWorkoutGoal() {
  const userId = useAuthStore((s) => s.user?.id);
  const [preference, setPreference] = useState<WorkoutGoalPreference>(() => ({
    metric: DEFAULT_WORKOUT_GOAL_PREFERENCE.metric,
    targets: { ...DEFAULT_WORKOUT_GOAL_TARGETS },
  }));
  const [loaded, setLoaded] = useState(false);

  const storageKey = getWorkoutGoalStorageKey(userId);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    void (async () => {
      const raw = await readStoredPref(storageKey);
      if (!active) return;
      setPreference(parseWorkoutGoalPreference(raw));
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [storageKey]);

  const setWorkoutGoalMetric = useCallback(
    (nextMetric: WorkoutGoalMetric) => {
      const safeMetric = sanitizeWorkoutGoalMetric(nextMetric);
      setPreference((prev) => {
        const next: WorkoutGoalPreference = {
          metric: safeMetric,
          targets: { ...prev.targets },
        };
        void writeStoredPref(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  const setWorkoutGoalTarget = useCallback(
    (metric: WorkoutGoalMetric, rawTarget: number) => {
      const safeMetric = sanitizeWorkoutGoalMetric(metric);
      const safeValue = sanitizeWorkoutGoalTarget(safeMetric, rawTarget);
      setPreference((prev) => {
        const nextTargets = {
          ...prev.targets,
          ...(safeMetric === "duration"
            ? { durationMinutes: safeValue }
            : safeMetric === "completed"
              ? { completedWorkouts: safeValue }
              : safeMetric === "consistency"
                ? { consistencyPercent: safeValue }
                : { caloriesKcal: safeValue }),
        };
        const next: WorkoutGoalPreference = {
          metric: prev.metric,
          targets: nextTargets,
        };
        void writeStoredPref(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  return {
    workoutGoalMetric: preference.metric,
    workoutGoalTargets: preference.targets,
    workoutGoalLoaded: loaded,
    setWorkoutGoalMetric,
    setWorkoutGoalTarget,
  };
}
