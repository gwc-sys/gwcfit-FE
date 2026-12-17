import { create } from "zustand";

import { meals } from "../data/meals";
import { workoutPlans } from "../data/workouts";
import { requestAiWorkoutPlan } from "../services/aiPlanner";
import type { AppThemeMode } from "../theme/theme";
import { loadThemeModeAsync, loadThemeModeSync, saveThemeMode } from "../theme/themeStorage";
import type { GeneratorPreferences, Meal, UserProfile, WorkoutPlan } from "../types/fitness";

type FitnessSettings = {
  notifications: boolean;
  haptics: boolean;
  metricUnits: boolean;
  mealReminders: boolean;
};

type FitnessState = {
  profile: UserProfile;
  plans: WorkoutPlan[];
  selectedPlanId: string;
  meals: Meal[];
  isGenerating: boolean;
  darkMode: boolean;
  themeMode: AppThemeMode;
  activeThemeUserKey: string | null;
  settings: FitnessSettings;
  setSelectedPlan: (planId: string) => void;
  generatePlan: (preferences: GeneratorPreferences) => Promise<WorkoutPlan>;
  hydrateThemeForUser: (userKey: string | null) => void;
  applyExternalThemeMode: (mode: AppThemeMode) => void;
  setThemeMode: (mode: AppThemeMode) => void;
  setDarkMode: (enabled: boolean) => void;
  toggleDarkMode: () => void;
  toggleSetting: (key: keyof FitnessSettings) => void;
  updateWater: (cups: number) => void;
};

const initialGuestThemeMode: AppThemeMode = loadThemeModeSync(null) ?? "light";

export const useFitnessStore = create<FitnessState>((set, get) => ({
  profile: {
    name: "Aaron Ramsdale",
    email: "aaronramsdale@gmail.com",
    goal: "Build Muscle",
    level: "Intermediate",
    heightCm: 175,
    weightKg: 73.8,
    dailyCalories: 1372,
    waterCups: 7,
    stepsKm: 7.2,
    gender: "Male"
  },
  plans: workoutPlans,
  selectedPlanId: workoutPlans[0].id,
  meals,
  isGenerating: false,
  darkMode: initialGuestThemeMode === "dark",
  themeMode: initialGuestThemeMode,
  activeThemeUserKey: null,
  settings: {
    notifications: true,
    haptics: true,
    metricUnits: true,
    mealReminders: false
  },
  setSelectedPlan: (planId) => set({ selectedPlanId: planId }),
  generatePlan: async (preferences) => {
    set({ isGenerating: true });
    const plan = await requestAiWorkoutPlan(get().profile, preferences);
    set((state) => ({
      plans: [plan, ...state.plans],
      selectedPlanId: plan.id,
      isGenerating: false
    }));
    return plan;
  },
  hydrateThemeForUser: (userKey) => {
    const prevUserKey = get().activeThemeUserKey;
    const saved = loadThemeModeSync(userKey);
    if (saved) {
      set({ activeThemeUserKey: userKey, themeMode: saved, darkMode: saved === "dark" });
    } else if (userKey && prevUserKey === null) {
      // First login for a user with no saved preference yet: inherit any explicit guest selection on Login.
      const guestSaved = loadThemeModeSync(null);
      const nextMode: AppThemeMode = guestSaved ?? "light";
      set({ activeThemeUserKey: userKey, themeMode: nextMode, darkMode: nextMode === "dark" });
      if (guestSaved) {
        saveThemeMode(userKey, guestSaved);
      }
    } else {
      // Switching to another account or logging out: never leak previous user's theme.
      const fallback: AppThemeMode = userKey ? "light" : (loadThemeModeSync(null) ?? "light");
      set({ activeThemeUserKey: userKey, themeMode: fallback, darkMode: fallback === "dark" });
    }
    void loadThemeModeAsync(userKey).then((asyncMode) => {
      if (asyncMode && get().activeThemeUserKey === userKey) {
        set({ themeMode: asyncMode, darkMode: asyncMode === "dark" });
      }
    });
  },
  applyExternalThemeMode: (mode) => set({ themeMode: mode, darkMode: mode === "dark" }),
  setThemeMode: (mode) => {
    set({ themeMode: mode, darkMode: mode === "dark" });
    saveThemeMode(get().activeThemeUserKey, mode);
  },
  setDarkMode: (enabled) => {
    const mode: AppThemeMode = enabled ? "dark" : "light";
    set({ darkMode: enabled, themeMode: mode });
    saveThemeMode(get().activeThemeUserKey, mode);
  },
  toggleDarkMode: () =>
    set((state) => {
      const enabled = state.themeMode === "dark" ? false : true;
      const mode: AppThemeMode = enabled ? "dark" : "light";
      saveThemeMode(state.activeThemeUserKey, mode);
      return { darkMode: enabled, themeMode: mode };
    }),
  toggleSetting: (key) =>
    set((state) => ({
      settings: {
        ...state.settings,
        [key]: !state.settings[key]
      }
    })),
  updateWater: (cups) =>
    set((state) => ({ profile: { ...state.profile, waterCups: cups } }))
}));
