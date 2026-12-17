import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

import type { ActivityGoalSettings, ActivityGoalSettingsUpdate } from "../types/member";
import { useAuthStore } from "../store/useAuthStore";
import {
  DEFAULT_DAILY_GOAL_PREFERENCE,
  getDailyGoalStorageKey,
  parseDailyGoalPreference,
  sanitizeDailyCaloriesTarget,
  sanitizeDailyGoalMetric,
  sanitizeDailyGoalTarget,
  type DailyGoalMetric,
  type DailyGoalPreference,
} from "../utils/dailyGoalMetrics";

async function readStoredGoalPref(key: string): Promise<string | null> {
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

async function writeStoredGoalPref(key: string, value: string): Promise<void> {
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

export type UseMemberDailyGoalOptions = {
  backendCaloriesTarget?: number | null;
  backendActivityGoals?: ActivityGoalSettings | null;
  onSyncGoalsToBackend?: (update: ActivityGoalSettingsUpdate) => void;
};

/**
 * Manages the member's selected Daily Active Goal ring metric (Steps | Distance | Workout)
 * and custom daily goal targets (Steps, Distance, Workout, Daily kcal Burn),
 * persisted locally per user AND synchronized with backend /member/activity/goals across devices.
 */
export function useMemberDailyGoal(options: UseMemberDailyGoalOptions = {}) {
  const { backendCaloriesTarget, backendActivityGoals, onSyncGoalsToBackend } = options;
  const userId = useAuthStore((s) => s.user?.id);
  const [preference, setPreference] = useState<DailyGoalPreference>(() => ({
    metric: DEFAULT_DAILY_GOAL_PREFERENCE.metric,
    targets: { ...DEFAULT_DAILY_GOAL_PREFERENCE.targets },
  }));
  const [hasLocalStored, setHasLocalStored] = useState(false);
  const [hasCustomCalories, setHasCustomCalories] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const storageKey = getDailyGoalStorageKey(userId);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setHasLocalStored(false);
    setHasCustomCalories(false);
    void (async () => {
      const raw = await readStoredGoalPref(storageKey);
      if (!active) return;
      const parsed = parseDailyGoalPreference(raw);
      let storedHadCalories = false;
      if (raw) {
        try {
          const obj = JSON.parse(raw) as { targets?: { caloriesKcal?: unknown } } | null;
          storedHadCalories =
            typeof obj?.targets?.caloriesKcal === "number" && obj.targets.caloriesKcal > 0;
        } catch {
          storedHadCalories = false;
        }
      }
      setHasLocalStored(Boolean(raw));
      setHasCustomCalories(storedHadCalories);
      setPreference(parsed);
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, [storageKey]);

  // Synchronize with backend activity goals across devices when backend has newer/explicit saved targets
  useEffect(() => {
    if (!loaded || !backendActivityGoals) return;
    if (!hasLocalStored || backendActivityGoals.updated_at) {
      setPreference((prev) => {
        const nextTargets = {
          steps: sanitizeDailyGoalTarget("steps", backendActivityGoals.steps_goal),
          distanceKm: sanitizeDailyGoalTarget("distance", backendActivityGoals.distance_goal_km),
          workoutMinutes: sanitizeDailyGoalTarget("workout", backendActivityGoals.active_minutes_goal),
          caloriesKcal: sanitizeDailyCaloriesTarget(backendActivityGoals.calories_goal),
        };
        if (
          prev.targets.steps === nextTargets.steps &&
          prev.targets.distanceKm === nextTargets.distanceKm &&
          prev.targets.workoutMinutes === nextTargets.workoutMinutes &&
          prev.targets.caloriesKcal === nextTargets.caloriesKcal
        ) {
          return prev;
        }
        return { ...prev, targets: nextTargets };
      });
    }
  }, [
    loaded,
    hasLocalStored,
    backendActivityGoals?.steps_goal,
    backendActivityGoals?.distance_goal_km,
    backendActivityGoals?.active_minutes_goal,
    backendActivityGoals?.calories_goal,
    backendActivityGoals?.updated_at,
  ]);

  // Legacy fallback: adopt backend active calorie target if not yet customized locally
  useEffect(() => {
    if (!loaded || hasCustomCalories || backendActivityGoals?.updated_at) return;
    if (typeof backendCaloriesTarget === "number" && backendCaloriesTarget > 0) {
      const safeKcal = sanitizeDailyCaloriesTarget(backendCaloriesTarget);
      setPreference((prev) =>
        prev.targets.caloriesKcal === safeKcal
          ? prev
          : {
              ...prev,
              targets: { ...prev.targets, caloriesKcal: safeKcal },
            },
      );
    }
  }, [loaded, hasCustomCalories, backendCaloriesTarget, backendActivityGoals?.updated_at]);

  const setDailyGoalMetric = useCallback(
    (nextMetric: DailyGoalMetric) => {
      const safeMetric = sanitizeDailyGoalMetric(nextMetric);
      setPreference((prev) => {
        const next: DailyGoalPreference = {
          metric: safeMetric,
          targets: { ...prev.targets },
        };
        void writeStoredGoalPref(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  const setDailyGoalTarget = useCallback(
    (metric: DailyGoalMetric, rawTarget: number) => {
      const safeMetric = sanitizeDailyGoalMetric(metric);
      const safeValue = sanitizeDailyGoalTarget(safeMetric, rawTarget);
      setHasLocalStored(true);
      setPreference((prev) => {
        const nextTargets = {
          ...prev.targets,
          ...(safeMetric === "steps"
            ? { steps: safeValue }
            : safeMetric === "distance"
              ? { distanceKm: safeValue }
              : { workoutMinutes: safeValue }),
        };
        const next: DailyGoalPreference = {
          metric: prev.metric,
          targets: nextTargets,
        };
        void writeStoredGoalPref(storageKey, JSON.stringify(next));
        return next;
      });
      if (onSyncGoalsToBackend) {
        if (safeMetric === "steps") onSyncGoalsToBackend({ steps_goal: safeValue });
        else if (safeMetric === "distance") onSyncGoalsToBackend({ distance_goal_km: safeValue });
        else onSyncGoalsToBackend({ active_minutes_goal: safeValue });
      }
    },
    [storageKey, onSyncGoalsToBackend],
  );

  const setDailyCaloriesGoal = useCallback(
    (rawKcal: number) => {
      const safeKcal = sanitizeDailyCaloriesTarget(rawKcal);
      setHasLocalStored(true);
      setHasCustomCalories(true);
      setPreference((prev) => {
        const next: DailyGoalPreference = {
          metric: prev.metric,
          targets: {
            ...prev.targets,
            caloriesKcal: safeKcal,
          },
        };
        void writeStoredGoalPref(storageKey, JSON.stringify(next));
        return next;
      });
      onSyncGoalsToBackend?.({ calories_goal: safeKcal });
    },
    [storageKey, onSyncGoalsToBackend],
  );

  return {
    dailyGoalMetric: preference.metric,
    dailyGoalTargets: preference.targets,
    dailyGoalLoaded: loaded,
    setDailyGoalMetric,
    setDailyGoalTarget,
    setDailyCaloriesGoal,
  };
}
