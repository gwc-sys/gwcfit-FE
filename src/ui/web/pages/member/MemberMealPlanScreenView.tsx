import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useNavigation } from "@react-navigation/native";
import { Screen } from "../../components/Screen";
import { FormTextField } from "../../components/FormTextField";
import { FoodIcon } from "../../../../components/FoodIcon";
import { FoodNutritionMealPicker } from "../../../../components/FoodNutritionMealPicker";
import { DumbbellSvg, FlameSvg } from "../../../../components/icons/PulseSvgIcons";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import {
  coreFoodIconName,
  mealSlotIcon,
  resolveMealAlternatives,
  type MealAlternativeOption,
} from "../../../../utils/mealFoodVisuals";
import type { useMemberMealPlanScreenPresentation } from "../../../../screens/member/MemberFeatureScreens";
import type {
  DailyScheduleSlot,
  DefaultMealCatalog,
  DefaultWorkoutMealTemplate,
  MemberMealPlan,
  MemberNutritionDaySlot,
  MemberNutritionDaySummary,
  NutritionAlarmTone,
  NutritionReminderSettings,
} from "../../../../types/member";

const mealPlanImage = require("../../../../../assets/images/diet-plan-bowls.png");

const MACRO_COLORS = {
  protein: "#E91E63",
  carbs: "#34C759",
  fat: "#007AFF",
} as const;

type MealFoodItem = {
  key: string;
  foodId: string;
  parentFoodId: string;
  isSplitTake: boolean;
  splitPartIndex: number;
  splitTotalParts: number;
  name: string;
  quantity: string;
  mealType: string;
  scheduledTime: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  kcal: string;
  macrosText: string;
  alternatives: MealAlternativeOption[];
};

const WEB_ALARM_TONES: Array<{ key: Exclude<NutritionAlarmTone, "custom">; label: string }> = [
  { key: "pulse_alarm", label: "Pulse Alarm" },
  { key: "morning_bell", label: "Morning Bell" },
  { key: "gentle_chime", label: "Gentle Chime" },
  { key: "hydration_drop", label: "Water Drop" },
];

function computeWebSplitTimes(baseTime: string, parts: number): string[] {
  const [h, m] = String(baseTime || "09:00").split(":").map(Number);
  const baseMin = Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9 * 60;
  const step = parts === 2 ? 180 : parts === 3 ? 150 : 120;
  const limit = 22 * 60 + 30;
  const start = baseMin + step * (parts - 1) > limit ? Math.max(360, limit - step * (parts - 1)) : baseMin;
  return Array.from({ length: parts }, (_, idx) => {
    const mins = Math.min(23 * 60 + 59, start + step * idx);
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  });
}

type NutritionPlanItem = {
  id: string;
  title: string;
  calories: string;
  calorieColor: string;
  mealsCount: number;
  waterTargetLiters: string | null;
  trainer: string;
  trainerInitial: string;
  sourceLabel: string;
  workoutBasisLabel: string | null;
  isTrainerPlan: boolean;
  isDefaultPlan: boolean;
  status: "Active" | "Completed";
  statusColor: string;
  foods: MealFoodItem[];
};

function getCalorieColor(calories: number): string {
  if (calories >= 2500) return "#E91E63";
  if (calories >= 1800) return "#007AFF";
  return "#34C759";
}

function shiftIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return dt.toISOString().slice(0, 10);
}

function safePercent(value: number, target: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / target) * 100)));
}

export function MemberMealPlanScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberMealPlanScreenPresentation>;
}): React.ReactNode {
  const isModelValid = model != null && typeof model === "object" && "kind" in model;
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { isDark } = useAppTheme();
  const styles = useMemo(() => createWebStyles(isDark), [isDark]);
  const isDesktop = width >= 992;
  const isTablet = width >= 640;
  const isMobile = width < 640;

  const {
    query,
    nutritionQuery,
    nutritionDay,
    defaultMealCatalog,
    generateWorkoutMeal,
    deleteMeal,
    deleteCompletedMeal,
    restoreDefaultMeal,
    removeDefaultFood,
    restoreDefaultFoods,
    toggleFoodCompleted,
    deleteCompletedFood,
    splitFood,
    unsplitFood,
    reminderSettings,
    updateReminderSettings,
    uploadReminderSound,
    deleteReminderSound,
    reminderEngine,
    selectedDate,
    setSelectedDate,
    adjustWater,
    adjustCalories,
    activeWorkoutLive,
    mealPlanTitle,
    setMealPlanTitle,
    mealPlanCalories,
    setMealPlanCalories,
    mealPlanFoods,
    setMealPlanFoods,
    mealPlanValidation,
    submitMealPlan,
    createMeal,
    isComposerOpen,
    setComposerOpen,
    completeMeal,
  } = (isModelValid ? model.props : {}) as any;

  const daySummary: MemberNutritionDaySummary | null = nutritionDay ?? null;
  const catalog: DefaultMealCatalog | null = defaultMealCatalog ?? null;
  const [selectedCatalogKey, setSelectedCatalogKey] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [searchMeal, setSearchMeal] = useState("");
  const [completedPlanIds, setCompletedPlanIds] = useState<Record<string, boolean>>({});
  const [expandedPlanIds, setExpandedPlanIds] = useState<Record<string, boolean>>({});
  const [swappedIndexByFood, setSwappedIndexByFood] = useState<Record<string, number>>({});
  const [removedFoodKeys, setRemovedFoodKeys] = useState<Record<string, boolean>>({});
  const [dismissedPlanIds, setDismissedPlanIds] = useState<Record<string, boolean>>({});
  const [localCompletedFoodMap, setLocalCompletedFoodMap] = useState<Record<string, boolean>>({});
  const [completedMealsOpen, setCompletedMealsOpen] = useState(false);
  const [schedulePanelOpen, setSchedulePanelOpen] = useState(false);
  const [splittingFoodKey, setSplittingFoodKey] = useState<string | null>(null);
  const [splitPartsDraft, setSplitPartsDraft] = useState<number>(2);
  const [splitTimesDraft, setSplitTimesDraft] = useState<string[]>(["13:00", "16:30"]);
  const [wakeTimeDraft, setWakeTimeDraft] = useState<string>("07:00");
  const [sleepTimeDraft, setSleepTimeDraft] = useState<string>("22:30");
  const [mealTimeEdits, setMealTimeEdits] = useState<Record<string, string>>({});
  const [optimisticWaterMl, setOptimisticWaterMl] = useState<number>(0);

  const effectiveReminderSettings: NutritionReminderSettings =
    reminderSettings ??
    daySummary?.reminder_settings ?? {
      enabled: true,
      wake_time: "07:00",
      sleep_time: "22:30",
      meal_reminders_enabled: true,
      meal_reminder_mode: "alarm",
      water_reminders_enabled: true,
      water_reminder_mode: "notification",
      water_interval_minutes: 120,
      alarm_tone: "pulse_alarm",
      custom_sound_id: null,
      custom_sound_name: null,
      custom_sound_mime: null,
      custom_sound_url: null,
      snooze_minutes: 10,
      meal_time_overrides: {},
      water_custom_times: [],
    };
  const dailySchedule: DailyScheduleSlot[] = daySummary?.daily_schedule ?? [];

  const rawMeals: MemberMealPlan[] = useMemo(
    () => (daySummary?.plans && daySummary.plans.length > 0 ? daySummary.plans : query?.data) ?? [],
    [daySummary?.plans, query?.data],
  );
  const realMeals: MemberMealPlan[] = useMemo(
    () => rawMeals.filter((plan) => !dismissedPlanIds[plan.meal_plan_uuid]),
    [rawMeals, dismissedPlanIds],
  );
  const realMealIdsKey = useMemo(
    () => realMeals.map((m) => m.meal_plan_uuid).join("|"),
    [realMeals],
  );
  const isDefaultDismissed =
    Boolean(daySummary?.default_plan_dismissed) ||
    (rawMeals.length > 0 && realMeals.length === 0);

  const activeDateIso = daySummary?.date ?? selectedDate ?? new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!isModelValid) return;
    setOptimisticWaterMl(Math.max(0, daySummary?.water_logged_ml ?? 0));
  }, [isModelValid, daySummary?.date, daySummary?.water_logged_ml]);

  useEffect(() => {
    if (!isModelValid) return;
    setExpandedPlanIds({});
    setCompletedPlanIds({});
    setSwappedIndexByFood({});
    setRemovedFoodKeys({});
    setDismissedPlanIds({});
    setLocalCompletedFoodMap({});
    setCompletedMealsOpen(false);
    setSplittingFoodKey(null);
  }, [isModelValid, activeDateIso]);

  useEffect(() => {
    if (!isModelValid) return;
    if (effectiveReminderSettings.wake_time) setWakeTimeDraft(effectiveReminderSettings.wake_time);
    if (effectiveReminderSettings.sleep_time) setSleepTimeDraft(effectiveReminderSettings.sleep_time);
  }, [isModelValid, effectiveReminderSettings.wake_time, effectiveReminderSettings.sleep_time]);

  // Real daily calorie allowance & intake (Base + Earned Workout Burn vs Food Logged)
  const baseCaloriesTarget = daySummary?.base_target_kcal ?? realMeals[0]?.base_target_kcal ?? realMeals[0]?.calories_per_day ?? 2000;
  const activeBurnKcal = daySummary?.active_burn_kcal ?? realMeals[0]?.active_burn_kcal ?? 0;
  const effectiveBurnKcal = daySummary?.effective_burn_kcal ?? (daySummary?.macro_target_locked ? 0 : activeBurnKcal);
  const caloriesTarget = Math.max(1, daySummary?.total_target_kcal ?? baseCaloriesTarget + effectiveBurnKcal);
  const caloriesLogged = Math.max(0, daySummary?.food_logged_kcal ?? 0);
  const macroTargetLocked = Boolean(daySummary?.macro_target_locked);

  // Real macro intake vs targets (reads both *_g and short keys when fallback is needed; zero fake 140/180/55 values)
  const macros = useMemo(() => {
    if (daySummary) {
      return {
        proteinLogged: daySummary.logged_protein_g,
        carbsLogged: daySummary.logged_carbs_g,
        fatsLogged: daySummary.logged_fat_g,
        proteinTarget: daySummary.target_protein_g,
        carbsTarget: daySummary.target_carbs_g,
        fatsTarget: daySummary.target_fat_g,
      };
    }
    const primary = realMeals[0];
    let p = 0;
    let c = 0;
    let f = 0;
    if (primary && primary.completion_status?.toLowerCase() === "completed") {
      (primary.meals || []).forEach((food: any) => {
        p += Number(food.protein_g ?? food.protein ?? 0) || 0;
        c += Number(food.carbs_g ?? food.carbs ?? 0) || 0;
        f += Number(food.fat_g ?? food.fat ?? 0) || 0;
      });
    }
    return {
      proteinLogged: Math.round(p),
      carbsLogged: Math.round(c),
      fatsLogged: Math.round(f),
      proteinTarget: Math.round((caloriesTarget * 0.30) / 4),
      carbsTarget: Math.round((caloriesTarget * 0.40) / 4),
      fatsTarget: Math.round((caloriesTarget * 0.30) / 9),
    };
  }, [daySummary, realMeals, caloriesTarget]);

  const waterTargetMl = Math.max(500, daySummary?.water_target_ml ?? realMeals[0]?.water_target_ml ?? 3000);
  const hydrationTargetLiters = Number((waterTargetMl / 1000).toFixed(1));
  const hydrationLiters = optimisticWaterMl / 1000;
  const glassesTarget = Math.max(1, Math.round(waterTargetMl / 250));
  const glassesLogged = Math.round(optimisticWaterMl / 250);
  const hydrationPercent = safePercent(optimisticWaterMl, waterTargetMl);

  const handleWaterDelta = (amountMl: number) => {
    setOptimisticWaterMl((prev) => Math.max(0, Math.min(10000, prev + amountMl)));
    adjustWater(amountMl);
  };

  const toggleExpandPlan = (id: string) => {
    setExpandedPlanIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const cycleFoodAlternative = (foodKey: string, altCount: number) => {
    if (altCount <= 0) return;
    setSwappedIndexByFood((prev) => {
      const current = prev[foodKey] ?? 0;
      return { ...prev, [foodKey]: (current + 1) % (altCount + 1) };
    });
  };

  const handleDeletePlan = (planId: string) => {
    setDismissedPlanIds((prev) => ({ ...prev, [planId]: true }));
    deleteMeal?.mutate?.({
      mealPlanUuid: planId,
      targetDate: activeDateIso,
    });
  };

  const handleRestoreDefaultPlan = () => {
    setDismissedPlanIds({});
    setRemovedFoodKeys({});
    restoreDefaultMeal?.mutate?.(activeDateIso);
  };

  const handleRemoveFood = (food: MealFoodItem, isDefaultPlan: boolean) => {
    setRemovedFoodKeys((prev) => ({ ...prev, [food.key]: true }));
    if (isDefaultPlan && removeDefaultFood) {
      removeDefaultFood(food.foodId || food.name);
    }
  };

  const handleRestoreFoods = (isDefaultPlan: boolean) => {
    setRemovedFoodKeys({});
    if (isDefaultPlan && restoreDefaultFoods) {
      restoreDefaultFoods();
    }
  };

  const serverCompletedFoodSet = useMemo(
    () => new Set((daySummary?.completed_food_ids ?? []).map((x) => String(x).trim().toLowerCase())),
    [daySummary?.completed_food_ids],
  );

  const isFoodDone = (food: MealFoodItem): boolean => {
    if (food.key in localCompletedFoodMap) return Boolean(localCompletedFoodMap[food.key]);
    const idLower = food.foodId.trim().toLowerCase();
    const nameLower = food.name.trim().toLowerCase();
    if (food.isSplitTake) {
      return Boolean(idLower) && serverCompletedFoodSet.has(idLower);
    }
    return (Boolean(idLower) && serverCompletedFoodSet.has(idLower)) || serverCompletedFoodSet.has(nameLower);
  };

  const openFoodSplitter = (food: MealFoodItem) => {
    if (splittingFoodKey === food.key) {
      setSplittingFoodKey(null);
      return;
    }
    setSplittingFoodKey(food.key);
    setSplitPartsDraft(2);
    setSplitTimesDraft(computeWebSplitTimes(food.scheduledTime || "12:00", 2));
  };

  const handleSelectSplitParts = (baseTime: string, parts: number) => {
    setSplitPartsDraft(parts);
    setSplitTimesDraft(computeWebSplitTimes(baseTime || "12:00", parts));
  };

  const handleApplyFoodSplit = (food: MealFoodItem) => {
    splitFood?.(food.foodId || food.name, splitPartsDraft, splitTimesDraft);
    setSplittingFoodKey(null);
  };

  const saveReminderPatch = (patch: Partial<NutritionReminderSettings>) => {
    updateReminderSettings?.mutate?.(patch);
  };

  const handleSaveScheduleTimes = () => {
    saveReminderPatch({
      wake_time: wakeTimeDraft.trim() || "07:00",
      sleep_time: sleepTimeDraft.trim() || "22:30",
      meal_time_overrides: {
        ...(effectiveReminderSettings.meal_time_overrides || {}),
        ...mealTimeEdits,
      },
    });
    setMealTimeEdits({});
  };

  const handleToggleFoodDone = (food: MealFoodItem, nextDone: boolean) => {
    setLocalCompletedFoodMap((prev) => ({ ...prev, [food.key]: nextDone }));
    toggleFoodCompleted?.(food.foodId || food.name, nextDone);
  };

  const handleDeleteCompletedFood = (food: MealFoodItem) => {
    setLocalCompletedFoodMap((prev) => ({ ...prev, [food.key]: false }));
    setRemovedFoodKeys((prev) => ({ ...prev, [food.key]: true }));
    deleteCompletedFood?.(food.foodId || food.name);
  };

  const handleDeleteCompletedPlan = (planId: string) => {
    setCompletedPlanIds((prev) => ({ ...prev, [planId]: false }));
    setDismissedPlanIds((prev) => ({ ...prev, [planId]: true }));
    deleteCompletedMeal?.mutate?.({
      mealPlanUuid: planId,
      targetDate: activeDateIso,
    });
  };

  const handleMarkComplete = (planId: string, alreadyCompleted: boolean) => {
    if (alreadyCompleted || completeMeal.isPending) return;
    setCompletedPlanIds((prev) => ({
      ...prev,
      [planId]: true,
    }));
    completeMeal.mutate({
      mealPlanUuid: planId,
      waterMl: optimisticWaterMl,
      targetDate: activeDateIso,
    });
  };

  const formattedDatePill = useMemo(() => {
    if (daySummary) {
      return `${daySummary.day_name.slice(0, 3)}, ${daySummary.date_label}`;
    }
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date());
  }, [daySummary]);

  const displayPlans: NutritionPlanItem[] = useMemo(() => {
    return realMeals.map((meal: MemberMealPlan) => {
      const isDone =
        meal.completion_status?.toLowerCase() === "completed" ||
        Boolean(completedPlanIds[meal.meal_plan_uuid]);

      const foods: MealFoodItem[] = (meal.meals || []).map((item: any, fIdx: number) => {
        const name = String(item.food_name ?? item.name ?? item.title ?? `Food ${fIdx + 1}`).trim();
        const quantity = String(item.quantity ?? item.serving_size ?? item.portion ?? "").trim();
        const mealType = String(item.meal_type ?? item.type ?? "").trim();
        const scheduledTime = String(item.scheduled_time ?? "").trim();
        const rawKcal = item.calories ?? item.kcal ?? item.calories_per_serving;
        const kcalNum = Number(rawKcal);
        const calories = Number.isFinite(kcalNum) && kcalNum >= 0 ? Math.round(kcalNum) : 0;
        const kcalText =
          Number.isFinite(kcalNum) && kcalNum >= 0
            ? Number.isInteger(kcalNum)
              ? `${kcalNum} kcal`
              : `${kcalNum.toFixed(1)} kcal`
            : "—";
        const proteinG = Math.max(0, Math.round(Number(item.protein_g ?? item.protein ?? 0) || 0));
        const carbsG = Math.max(0, Math.round(Number(item.carbs_g ?? item.carbs ?? 0) || 0));
        const fatG = Math.max(0, Math.round(Number(item.fat_g ?? item.fat ?? 0) || 0));
        const macrosText =
          proteinG > 0 || carbsG > 0 || fatG > 0
            ? `P ${proteinG}g · C ${carbsG}g · F ${fatG}g`
            : "";
        const alternatives = resolveMealAlternatives(
          item as Record<string, unknown>,
          name,
          mealType,
          calories,
          proteinG,
          carbsG,
          fatG,
        );
        const foodId = String(item.food_id ?? "").trim();
        return {
          key: `${meal.meal_plan_uuid}-${fIdx}-${foodId || name}`,
          foodId,
          parentFoodId: String(item.parent_food_id ?? foodId ?? name).trim(),
          isSplitTake: Boolean(item.is_split_take),
          splitPartIndex: Math.max(1, Number(item.split_part_index ?? 1) || 1),
          splitTotalParts: Math.max(1, Number(item.split_total_parts ?? 1) || 1),
          name,
          quantity,
          mealType,
          scheduledTime,
          calories,
          proteinG,
          carbsG,
          fatG,
          kcal: kcalText,
          macrosText,
          alternatives,
        };
      });

      const isDefaultPlan = Boolean(meal.is_default_plan || meal.meal_source === "default");
      const rawTrainer = (meal.trainer_name || "").trim();
      const isTrainerPlan = !isDefaultPlan && (meal.meal_source === "trainer" || Boolean(rawTrainer));
      const sourceLabel: NutritionPlanItem["sourceLabel"] = isDefaultPlan
        ? "PulseFit Default"
        : isTrainerPlan
          ? rawTrainer
            ? `Assigned by ${rawTrainer}`
            : "Assigned by Trainer"
          : "Personal Plan";

      const cleanTrainer = isDefaultPlan
        ? "PulseFit Auto-Nutrition"
        : rawTrainer
          ? rawTrainer.toLowerCase().startsWith("trainer")
            ? rawTrainer
            : `Trainer ${rawTrainer}`
          : "Personal Plan";
      const trainerInitial = isDefaultPlan
        ? "PF"
        : (rawTrainer.replace(/^trainer\s+/i, "")[0] || "P").toUpperCase();

      const calNum = meal.calories_per_day || 0;
      const calorieColor = getCalorieColor(calNum);
      const waterTargetLiters =
        typeof meal.water_target_ml === "number" && meal.water_target_ml >= 500
          ? `${(meal.water_target_ml / 1000).toFixed(1)} L`
          : null;
      const matchedWorkout = (meal.matched_workout_title || daySummary?.matched_workout_title || "").trim();
      const workoutBasisLabel = isDefaultPlan
        ? daySummary?.is_rest_day
          ? "Based on: Rest & Recovery"
          : matchedWorkout
            ? `Based on: ${matchedWorkout}`
            : "Based on: Daily Workout"
        : isTrainerPlan
          ? matchedWorkout
            ? `Assigned by ${rawTrainer || "Trainer"} · ${matchedWorkout}`
            : `Assigned by ${rawTrainer || "Trainer"}`
          : matchedWorkout
            ? `For: ${matchedWorkout}`
            : null;

      return {
        id: meal.meal_plan_uuid,
        title: meal.meal_plan_name,
        calories: `${calNum.toLocaleString()} kcal`,
        calorieColor,
        mealsCount: meal.meals?.length || 0,
        waterTargetLiters,
        trainer: cleanTrainer,
        trainerInitial,
        sourceLabel,
        workoutBasisLabel,
        isTrainerPlan,
        isDefaultPlan,
        status: isDone ? "Completed" : "Active",
        statusColor: isDone ? "#007AFF" : "#34C759",
        foods,
      };
    });
  }, [realMeals, completedPlanIds, daySummary]);

  const filteredPlans = useMemo(() => {
    if (!searchMeal.trim()) return displayPlans;
    const q = searchMeal.toLowerCase();
    return displayPlans.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.trainer.toLowerCase().includes(q) ||
        p.sourceLabel.toLowerCase().includes(q) ||
        (p.workoutBasisLabel || "").toLowerCase().includes(q) ||
        p.foods.some((f) => f.name.toLowerCase().includes(q)),
    );
  }, [displayPlans, searchMeal]);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model as any;

  const assignedPlans = filteredPlans.filter((p) => p.status !== "Completed");
  const completedPlans = filteredPlans.filter((p) => p.status === "Completed");
  const completedIndividualMeals = assignedPlans.flatMap((plan) =>
    plan.foods
      .filter((f) => !removedFoodKeys[f.key] && isFoodDone(f))
      .map((food) => {
        const swapIdx = swappedIndexByFood[food.key] ?? 0;
        const activeAlt =
          swapIdx > 0 && food.alternatives[swapIdx - 1]
            ? food.alternatives[swapIdx - 1]
            : null;
        return {
          food,
          plan,
          displayFoodName: activeAlt ? activeAlt.foodName : food.name,
          displayQty: activeAlt ? activeAlt.quantity : food.quantity,
          displayKcal: activeAlt ? activeAlt.calories : food.calories,
          displayP: activeAlt ? activeAlt.proteinG : food.proteinG,
          displayC: activeAlt ? activeAlt.carbsG : food.carbsG,
          displayF: activeAlt ? activeAlt.fatG : food.fatG,
        };
      }),
  );
  const totalCompletedCount = completedPlans.length + completedIndividualMeals.length;

  const weeklySchedule: MemberNutritionDaySlot[] = daySummary?.weekly_schedule ?? [];

  // Calorie ring progress calculation
  const ringSize = 90;
  const strokeWidth = 8;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const calorieRatio = Math.min(1, Math.max(0, caloriesTarget > 0 ? caloriesLogged / caloriesTarget : 0));
  const calorieOffset = circumference * (1 - calorieRatio);
  const caloriePct = safePercent(caloriesLogged, caloriesTarget);

  const handleRefreshAll = () => {
    void query.refetch();
    void nutritionQuery.refetch();
  };

  return (
    <Screen
      scroll
      noPadding
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching || nutritionQuery.isRefetching}
          onRefresh={handleRefreshAll}
          tintColor="#007AFF"
        />
      }
    >
      <View style={styles.container}>
        {/* 1. TOP HEADER BAR */}
        <View style={styles.headerBar}>
          <View style={styles.headerLeft}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => {
                if (navigation.canGoBack()) navigation.goBack();
                else navigation.navigate("MemberHome");
              }}
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressedOpacity]}
            >
              <Ionicons name="chevron-back" size={18} color={isDark ? "#FFFFFF" : "#111827"} />
            </Pressable>

            <View style={styles.headerTitles}>
              <Text style={styles.headerTitle}>
                Nutrition{" "}
                <Text style={styles.headerTitleMuted}>
                  |{" "}
                  {daySummary?.meal_source === "trainer"
                    ? daySummary.assigned_trainer_name
                      ? `Assigned by Trainer (${daySummary.assigned_trainer_name})`
                      : "Assigned by Trainer"
                    : daySummary?.meal_source === "default" || daySummary?.is_default_plan
                      ? "PulseFit Default"
                      : daySummary?.meal_source === "none"
                        ? "No Active Plan"
                        : "Personal Plan"}
                </Text>
              </Text>
              <Text style={styles.headerSubtitle}>
                {activeWorkoutLive?.active && (!daySummary || daySummary.is_today)
                  ? `Active workout: ${activeWorkoutLive.workoutName} • Dynamic macros & hydration`
                  : daySummary
                    ? `${daySummary.is_rest_day ? "Rest & Recovery Day" : `Matched to ${daySummary.matched_workout_title}`}${
                        effectiveBurnKcal > 0 ? ` • +${effectiveBurnKcal} kcal workout allowance` : ""
                      }`
                    : "Dynamic macro targets & hydration"}
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={15} color={isDark ? "#A1A1AA" : "#6B7280"} />
              <TextInput
                value={searchMeal}
                onChangeText={setSearchMeal}
                placeholder="Search meals..."
                placeholderTextColor={isDark ? "#A1A1AA" : "#6B7280"}
                style={styles.searchInput}
              />
            </View>

            {/* Functional Date Switcher */}
            <View style={styles.dateSwitcher}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                onPress={() => setSelectedDate(shiftIsoDate(activeDateIso, -1))}
                style={({ pressed }) => [styles.dateNavBtn, pressed && styles.pressedOpacity]}
              >
                <Ionicons name="chevron-back" size={15} color={isDark ? "#FFFFFF" : "#111827"} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump to today"
                onPress={() => setSelectedDate(undefined)}
                style={styles.datePillCenter}
              >
                <Ionicons name="calendar-outline" size={14} color="#007AFF" />
                <Text style={styles.datePillText}>{formattedDatePill}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next day"
                onPress={() => setSelectedDate(shiftIsoDate(activeDateIso, 1))}
                style={({ pressed }) => [styles.dateNavBtn, pressed && styles.pressedOpacity]}
              >
                <Ionicons name="chevron-forward" size={15} color={isDark ? "#FFFFFF" : "#111827"} />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create meal plan"
              onPress={() => setComposerOpen((open: boolean) => !open)}
              style={({ pressed }) => [styles.createPlanBtn, pressed && styles.pressedOpacity]}
            >
              <Ionicons name="add-circle" size={16} color="#FFFFFF" />
              <Text style={styles.createPlanBtnText}>Create meal plan</Text>
            </Pressable>
          </View>
        </View>

        {/* DATE-WISE 7-DAY SCHEDULE STRIP */}
        {weeklySchedule.length > 0 ? (
          <View style={styles.weekBarCard}>
            <View style={styles.weekBarHeader}>
              <Text style={styles.weekBarTitle}>Date-Wise Workout & Nutrition Schedule</Text>
              {daySummary && !daySummary.is_today ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset to today"
                  onPress={() => setSelectedDate(undefined)}
                  style={styles.todayResetBtn}
                >
                  <Text style={styles.todayResetText}>Today</Text>
                </Pressable>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekBarRow}>
              {weeklySchedule.map((slot) => {
                const isSelected = slot.is_selected;
                return (
                  <Pressable
                    key={slot.date}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${slot.day} ${slot.date_label}`}
                    onPress={() => setSelectedDate(slot.is_today ? undefined : slot.date)}
                    style={[styles.weekSlotCard, isSelected && styles.weekSlotCardSelected]}
                  >
                    <View style={styles.weekSlotTop}>
                      <Text style={[styles.weekSlotDay, isSelected && styles.weekSlotTextSelected]}>
                        {slot.short_day} · {slot.date_label}
                      </Text>
                      {slot.completed ? (
                        <Ionicons name="checkmark-circle" size={14} color={isSelected ? "#FFFFFF" : "#34C759"} />
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.weekSlotWorkout, isSelected && styles.weekSlotTextSelected]}
                    >
                      {slot.workout_title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.weekSlotMeta, isSelected && styles.weekSlotMetaSelected]}
                    >
                      {slot.meal_source === "trainer"
                        ? "Assigned by Trainer"
                        : slot.meal_source === "none"
                          ? "No Plan"
                          : slot.meal_source === "personal"
                            ? "Personal Plan"
                            : "PulseFit Default"}{" "}
                      · {slot.calories_target} kcal
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* COMPOSER (WHEN OPEN) */}
        {isComposerOpen ? (
          <View style={styles.composerCard}>
            <View style={styles.composerHeader}>
              <View>
                <Text style={styles.composerTitle}>Create a personal meal plan</Text>
                <Text style={styles.composerSubtitle}>
                  Add a plan name, daily calorie target, and the foods you want to follow.
                </Text>
              </View>
              <Pressable onPress={() => setComposerOpen(false)} style={styles.closeComposerBtn}>
                <Ionicons name="close" size={18} color={isDark ? "#F2F2F7" : "#374151"} />
              </Pressable>
            </View>

            <View style={{ gap: 12, marginTop: 14 }}>
              <FormTextField
                label="Plan name"
                value={mealPlanTitle}
                onChangeText={setMealPlanTitle}
                leftIcon="restaurant-outline"
                required
              />
              <FormTextField
                label="Daily calories"
                value={mealPlanCalories}
                onChangeText={setMealPlanCalories}
                keyboardType="numeric"
                leftIcon="flame-outline"
                required
              />
              <FoodNutritionMealPicker
                simpleFoods
                targetCalories={Number(mealPlanCalories) || 2000}
                value={mealPlanFoods}
                onChange={setMealPlanFoods}
              />
              <NoticeBanner
                message={
                  mealPlanValidation ??
                  (createMeal.error
                    ? getApiErrorMessage(createMeal.error)
                    : createMeal.data
                      ? "Meal plan created."
                      : null)
                }
                tone={mealPlanValidation || createMeal.error ? "error" : "success"}
              />
              <View style={{ alignItems: "flex-end", marginTop: 8 }}>
                <PrimaryButton
                  title="Create meal plan"
                  icon="add-circle-outline"
                  loading={createMeal.isPending}
                  onPress={submitMealPlan}
                />
              </View>
            </View>
          </View>
        ) : null}

        {/* 2. TOP ROW: DAILY CALORIES TARGET + HYDRATION TARGET */}
        <View style={[styles.topRow, isMobile && styles.columnLayout]}>
          {/* Left Card: DAILY CALORIES TARGET */}
          <View style={[styles.card, styles.flexCard]}>
            <View style={styles.caloriesCardBody}>
              <View style={styles.calorieGaugeWrap}>
                <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
                  <Circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    stroke="rgba(233, 30, 99, 0.16)"
                    strokeWidth={strokeWidth}
                    fill="none"
                  />
                  <Circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    stroke="#E91E63"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={calorieOffset}
                    transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
                  />
                </Svg>
                <View style={styles.calorieGaugeCenter}>
                  <Ionicons name="flame" size={15} color="#E91E63" />
                  <Text style={styles.calorieGaugeValue}>{caloriesLogged.toLocaleString()}</Text>
                </View>
              </View>

              <View style={styles.calorieInfoCol}>
                <Text style={styles.eyebrowCoral}>DAILY CALORIES TARGET</Text>
                <Text style={styles.calorieBigText}>
                  {caloriesLogged.toLocaleString()}{" "}
                  <Text style={styles.calorieTargetText}>/ {caloriesTarget.toLocaleString()} kcal</Text>
                </Text>
                <Text style={styles.caloriePercentSub}>
                  {caloriePct}% logged
                  {effectiveBurnKcal > 0
                    ? ` • Base ${baseCaloriesTarget.toLocaleString()} + Workout ${effectiveBurnKcal.toLocaleString()} kcal`
                    : macroTargetLocked
                      ? " • Macro Target Locked"
                      : ""}
                </Text>

                {/* Macro Pills with distinct colors */}
                <View style={styles.macroPillsRow}>
                  <View
                    style={[
                      styles.macroPill,
                      { backgroundColor: "rgba(233, 30, 99, 0.12)", borderColor: "rgba(233, 30, 99, 0.32)" },
                    ]}
                  >
                    <Text style={[styles.macroPillText, { color: MACRO_COLORS.protein }]}>
                      Protein: {macros.proteinLogged}g / {macros.proteinTarget}g
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.macroPill,
                      { backgroundColor: "rgba(52, 199, 89, 0.12)", borderColor: "rgba(52, 199, 89, 0.32)" },
                    ]}
                  >
                    <Text style={[styles.macroPillText, { color: MACRO_COLORS.carbs }]}>
                      Carbs: {macros.carbsLogged}g / {macros.carbsTarget}g
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.macroPill,
                      { backgroundColor: "rgba(0, 122, 255, 0.12)", borderColor: "rgba(0, 122, 255, 0.32)" },
                    ]}
                  >
                    <Text style={[styles.macroPillText, { color: MACRO_COLORS.fat }]}>
                      Fats: {macros.fatsLogged}g / {macros.fatsTarget}g
                    </Text>
                  </View>
                </View>
              </View>

              {/* Persisted Quick Adjust Buttons */}
              <View style={styles.calorieAdjustCol}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add 100 kcal"
                  onPress={() => adjustCalories(100)}
                  style={({ pressed }) => [styles.adjustBtn, pressed && styles.pressedOpacity]}
                >
                  <Text style={[styles.adjustBtnText, { color: "#34C759" }]}>+100 kcal</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Subtract 100 kcal"
                  onPress={() => adjustCalories(-100)}
                  style={({ pressed }) => [styles.adjustBtn, { marginTop: 8 }, pressed && styles.pressedOpacity]}
                >
                  <Text style={[styles.adjustBtnText, { color: "#FF3B30" }]}>-100 kcal</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Right Card: HYDRATION TARGET */}
          <View style={[styles.card, styles.flexCard]}>
            <View style={styles.hydrationTopRow}>
              <View style={styles.hydrationHeaderLeft}>
                <View style={styles.hydrationSquircle}>
                  <Ionicons name="water" size={18} color="#007AFF" />
                </View>
                <View>
                  <Text style={styles.eyebrowCyan}>HYDRATION TARGET</Text>
                  <Text style={styles.hydrationBigValue}>
                    {hydrationLiters.toFixed(2)}{" "}
                    <Text style={styles.hydrationTargetValue}>/ {hydrationTargetLiters.toFixed(1)} L</Text>
                  </Text>
                </View>
              </View>
              <View style={styles.hydrationPercentBadge}>
                <Text style={styles.hydrationPercentText}>{hydrationPercent}% Reached</Text>
              </View>
            </View>

            <View style={styles.hydrationProgressSection}>
              <View style={styles.hydrationProgressLabels}>
                <Text style={styles.hydrationMutedText}>Logged {daySummary?.is_today === false ? daySummary.date_label : "Today"}</Text>
                <Text style={styles.hydrationGlassesText}>
                  {glassesLogged} / {glassesTarget} Glasses
                </Text>
              </View>
              <View style={styles.hydrationTrack}>
                <View style={[styles.hydrationFill, { width: `${hydrationPercent}%` }]} />
              </View>
            </View>

            <View style={styles.hydrationBottomRow}>
              <Text style={styles.hydrationMutedText}>Quick Log Intake:</Text>
              <View style={styles.hydrationQuickButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Subtract 250ml water"
                  onPress={() => handleWaterDelta(-250)}
                  style={({ pressed }) => [styles.waterMinusPillBtn, pressed && styles.pressedOpacity]}
                >
                  <Text style={styles.waterMinusPillText}>-250 ml</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add 250ml water"
                  onPress={() => handleWaterDelta(250)}
                  style={({ pressed }) => [styles.waterPillBtn, pressed && styles.pressedOpacity]}
                >
                  <Text style={styles.waterPillText}>+250 ml</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add 500ml water"
                  onPress={() => handleWaterDelta(500)}
                  style={({ pressed }) => [styles.waterPillBtn, pressed && styles.pressedOpacity]}
                >
                  <Text style={styles.waterPillText}>+500 ml</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Active In-Page Notification Banner (Notification-Only Mode) */}
        {reminderEngine?.activeNotice ? (
          <View style={[styles.card, { marginBottom: 16, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderColor: "rgba(0, 122, 255, 0.35)" }]}>
            <Ionicons
              name={reminderEngine.activeNotice.kind === "water" ? "water" : "notifications"}
              size={20}
              color="#007AFF"
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.foodItemName}>
                {`${reminderEngine.activeNotice.title} (${reminderEngine.activeNotice.time})`}
              </Text>
              <Text style={styles.foodItemMacros}>{reminderEngine.activeNotice.subtitle}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => reminderEngine.completeActiveAlarm?.()}
              style={styles.doneFoodBtnWeb}
            >
              <Text style={styles.doneFoodBtnWebText}>
                {reminderEngine.activeNotice.kind === "water"
                  ? `Log +${reminderEngine.activeNotice.water_ml || 250} ml`
                  : "Mark Done"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => reminderEngine.dismissActiveNotice?.()}
              style={styles.closeComposerBtn}
            >
              <Ionicons name="close" size={18} color={isDark ? "#F2F2F7" : "#374151"} />
            </Pressable>
          </View>
        ) : null}

        {/* 2B. COLLAPSIBLE DAILY SCHEDULE & ALARM/NOTIFICATION REMINDERS */}
        <View style={[styles.card, { marginBottom: 18, padding: 16, gap: 12 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={schedulePanelOpen ? "Hide daily schedule and reminders" : "Show daily schedule and reminders"}
            onPress={() => setSchedulePanelOpen((prev) => !prev)}
            style={styles.catalogToggleHeader}
          >
            <View style={styles.plansHeaderLeft}>
              <Ionicons name="alarm-outline" size={18} color="#E91E63" />
              <View>
                <Text style={styles.catalogToggleTitle}>Daily Meal &amp; Water Schedule &amp; Reminders</Text>
                <Text style={styles.foodItemMacros}>
                  {effectiveReminderSettings.enabled
                    ? `Meals: ${effectiveReminderSettings.meal_reminder_mode === "alarm" ? "Alarm" : "Notification"} · Water: ${effectiveReminderSettings.water_reminder_mode === "alarm" ? "Alarm" : "Notification"} · ${effectiveReminderSettings.wake_time}–${effectiveReminderSettings.sleep_time}`
                    : "Reminders paused"}
                </Text>
              </View>
            </View>
            <View style={styles.workoutBasisPillWeb}>
              <Text style={styles.workoutBasisPillWebText}>{schedulePanelOpen ? "Hide" : "Set Schedule"}</Text>
              <Ionicons name={schedulePanelOpen ? "chevron-up" : "chevron-down"} size={14} color="#E91E63" />
            </View>
          </Pressable>

          {schedulePanelOpen ? (
            <View style={{ gap: 14, paddingTop: 6 }}>
              {/* Controls Grid */}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => saveReminderPatch({ enabled: !effectiveReminderSettings.enabled })}
                  style={[
                    styles.catalogChipBtn,
                    effectiveReminderSettings.enabled && { backgroundColor: "#34C759", borderColor: "#34C759" },
                  ]}
                >
                  <Text style={[styles.catalogChipLabel, effectiveReminderSettings.enabled && { color: "#FFFFFF" }]}>
                    {effectiveReminderSettings.enabled ? "Reminders Active" : "Reminders Paused"}
                  </Text>
                </Pressable>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.foodItemMacros}>Meals:</Text>
                  {(["alarm", "notification"] as const).map((mode) => (
                    <Pressable
                      key={`meal-${mode}`}
                      accessibilityRole="button"
                      onPress={() => saveReminderPatch({ meal_reminders_enabled: true, meal_reminder_mode: mode })}
                      style={[
                        styles.catalogChipBtn,
                        effectiveReminderSettings.meal_reminder_mode === mode &&
                          (mode === "alarm" ? styles.catalogChipBtnActive : { backgroundColor: "#007AFF", borderColor: "#007AFF" }),
                      ]}
                    >
                      <Text
                        style={[
                          styles.catalogChipLabel,
                          effectiveReminderSettings.meal_reminder_mode === mode && { color: "#FFFFFF" },
                        ]}
                      >
                        {mode === "alarm" ? "Alarm" : "Notification Only"}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.foodItemMacros}>Water:</Text>
                  {(["alarm", "notification"] as const).map((mode) => (
                    <Pressable
                      key={`water-${mode}`}
                      accessibilityRole="button"
                      onPress={() => saveReminderPatch({ water_reminders_enabled: true, water_reminder_mode: mode })}
                      style={[
                        styles.catalogChipBtn,
                        effectiveReminderSettings.water_reminder_mode === mode &&
                          (mode === "alarm" ? styles.catalogChipBtnActive : { backgroundColor: "#007AFF", borderColor: "#007AFF" }),
                      ]}
                    >
                      <Text
                        style={[
                          styles.catalogChipLabel,
                          effectiveReminderSettings.water_reminder_mode === mode && { color: "#FFFFFF" },
                        ]}
                      >
                        {mode === "alarm" ? "Alarm" : "Notification Only"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Alarm Sound Selection + Browser Custom Audio Upload */}
              <View style={[styles.breakdownListBox, { marginTop: 0, gap: 10 }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <Text style={styles.foodItemName}>Alarm Sound &amp; Custom Upload (MP3 / WAV / M4A / OGG)</Text>
                  <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={Boolean(uploadReminderSound?.isPending)}
                      onPress={() => void reminderEngine?.pickAndUploadSound?.()}
                      style={styles.swapBtn}
                    >
                      <Ionicons name="cloud-upload-outline" size={13} color="#007AFF" />
                      <Text style={styles.swapBtnText}>
                        {uploadReminderSound?.isPending ? "Uploading..." : "Upload Sound"}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void reminderEngine?.previewAlarmSound?.()}
                      style={styles.waterMinusPillBtn}
                    >
                      <Text style={styles.waterMinusPillText}>Test Sound</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => reminderEngine?.triggerTestReminder?.("meal")}
                      style={styles.waterMinusPillBtn}
                    >
                      <Text style={styles.waterMinusPillText}>Test Meal Alert</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => reminderEngine?.triggerTestReminder?.("water")}
                      style={styles.waterMinusPillBtn}
                    >
                      <Text style={styles.waterMinusPillText}>Test Water Alert</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {WEB_ALARM_TONES.map((t) => {
                    const active = effectiveReminderSettings.alarm_tone === t.key;
                    return (
                      <Pressable
                        key={t.key}
                        accessibilityRole="button"
                        onPress={() => {
                          saveReminderPatch({ alarm_tone: t.key });
                          void reminderEngine?.previewAlarmSound?.(t.key);
                        }}
                        style={[styles.catalogChipBtn, active && styles.catalogChipBtnActive]}
                      >
                        <Text style={[styles.catalogChipLabel, active && { color: "#FFFFFF" }]}>{t.label}</Text>
                      </Pressable>
                    );
                  })}
                  {effectiveReminderSettings.custom_sound_id ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          saveReminderPatch({ alarm_tone: "custom" });
                          void reminderEngine?.previewAlarmSound?.("custom");
                        }}
                        style={[
                          styles.catalogChipBtn,
                          effectiveReminderSettings.alarm_tone === "custom" && styles.catalogChipBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.catalogChipLabel,
                            effectiveReminderSettings.alarm_tone === "custom" && { color: "#FFFFFF" },
                          ]}
                        >
                          {`Custom: ${effectiveReminderSettings.custom_sound_name || "Uploaded Audio"}`}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => deleteReminderSound?.mutate?.()}
                        style={styles.foodRemoveBtn}
                      >
                        <Ionicons name="trash-outline" size={12} color="#FF3B30" />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
                {reminderEngine?.soundUploadError ? (
                  <Text style={[styles.foodItemMacros, { color: "#FF3B30" }]}>{reminderEngine.soundUploadError}</Text>
                ) : null}
              </View>

              {/* Wake / Sleep Window & Water Interval */}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.foodItemMacros}>Wake:</Text>
                  <TextInput
                    value={wakeTimeDraft}
                    onChangeText={setWakeTimeDraft}
                    style={styles.webTimeInput}
                  />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.foodItemMacros}>Sleep:</Text>
                  <TextInput
                    value={sleepTimeDraft}
                    onChangeText={setSleepTimeDraft}
                    style={styles.webTimeInput}
                  />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.foodItemMacros}>Water every:</Text>
                  {[60, 90, 120, 180].map((mins) => (
                    <Pressable
                      key={`w-${mins}`}
                      accessibilityRole="button"
                      onPress={() => saveReminderPatch({ water_interval_minutes: mins })}
                      style={[
                        styles.catalogChipBtn,
                        effectiveReminderSettings.water_interval_minutes === mins && {
                          backgroundColor: "#007AFF",
                          borderColor: "#007AFF",
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catalogChipLabel,
                          effectiveReminderSettings.water_interval_minutes === mins && { color: "#FFFFFF" },
                        ]}
                      >
                        {mins === 60 ? "1h" : mins === 90 ? "1.5h" : mins === 120 ? "2h" : "3h"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={Boolean(updateReminderSettings?.isPending)}
                  onPress={handleSaveScheduleTimes}
                  style={styles.createPlanBtn}
                >
                  <Text style={styles.createPlanBtnText}>
                    {updateReminderSettings?.isPending ? "Saving..." : "Save Schedule"}
                  </Text>
                </Pressable>
              </View>

              {/* Full Chronological Daily Timeline */}
              {dailySchedule.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.foodSlotLabel}>
                    {`DAILY COMPLETION TIMELINE (${dailySchedule.filter((s) => s.status === "completed").length}/${dailySchedule.length} COMPLETED)`}
                  </Text>
                  {dailySchedule.map((slot) => {
                    const editableKey = slot.food_id || "";
                    const timeVal =
                      slot.kind === "meal" && editableKey in mealTimeEdits
                        ? mealTimeEdits[editableKey]
                        : slot.time;
                    return (
                      <View key={slot.slot_id} style={styles.foodItemRow}>
                        {slot.kind === "meal" && editableKey ? (
                          <TextInput
                            value={timeVal}
                            onChangeText={(txt) =>
                              setMealTimeEdits((prev) => ({ ...prev, [editableKey]: txt }))
                            }
                            style={styles.webTimeInput}
                          />
                        ) : (
                          <Text style={[styles.foodItemKcal, { minWidth: 54 }]}>{slot.time}</Text>
                        )}
                        <Ionicons
                          name={slot.kind === "water" ? "water-outline" : "restaurant-outline"}
                          size={15}
                          color={slot.kind === "water" ? "#007AFF" : "#E91E63"}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.foodItemName}>{slot.title}</Text>
                          <Text style={styles.foodItemMacros}>
                            {`${slot.subtitle} · ${slot.reminder_mode === "alarm" ? "Alarm" : "Notification"}`}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.completedPillWeb,
                            slot.status === "missed" && { backgroundColor: "rgba(255, 59, 48, 0.14)" },
                            slot.status === "due" && { backgroundColor: "rgba(233, 30, 99, 0.14)" },
                            slot.status === "upcoming" && { backgroundColor: isDark ? "#2C2C2E" : "#E5E7EB" },
                          ]}
                        >
                          <Text
                            style={[
                              styles.completedPillWebText,
                              slot.status === "missed" && { color: "#FF3B30" },
                              slot.status === "due" && { color: "#E91E63" },
                              slot.status === "upcoming" && { color: isDark ? "#D1D5DB" : "#4B5563" },
                            ]}
                          >
                            {slot.status === "completed"
                              ? "Done"
                              : slot.status === "missed"
                                ? "Missed"
                                : slot.status === "due"
                                  ? "Due Now"
                                  : "Upcoming"}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* 3. ASSIGNED MEALS SECTION */}
        <View style={styles.plansSectionHeader}>
          <View style={styles.plansHeaderLeft}>
            <Ionicons name="restaurant" size={17} color="#E91E63" />
            <Text style={styles.plansSectionTitle}>Assigned Meals</Text>
          </View>
          <Text style={styles.plansCountText}>
            {assignedPlans.length} Active for {formattedDatePill}
          </Text>
        </View>

        <View style={styles.plansGrid}>
          {(query.isLoading || nutritionQuery.isLoading) && realMeals.length === 0 ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color="#E91E63" />
              <Text style={styles.emptyTitle}>Loading nutrition plans...</Text>
            </View>
          ) : filteredPlans.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="restaurant-outline" size={40} color={isDark ? "#F2F2F7" : "#6B7280"} />
              <Text style={styles.emptyTitle}>
                {isDefaultDismissed
                  ? "PulseFit Default Meal Plan Removed"
                  : realMeals.length === 0
                    ? "No nutrition plans available yet"
                    : "No nutrition plans found"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {isDefaultDismissed
                  ? "You deleted today's default meal plan. Restore it anytime or create your own custom plan."
                  : realMeals.length === 0
                    ? "Create a personal meal plan above or contact your trainer to assign one."
                    : "Try changing your search query."}
              </Text>
              {isDefaultDismissed ? (
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10, flexWrap: "wrap", justifyContent: "center" }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Restore default meal plan"
                    disabled={Boolean(restoreDefaultMeal?.isPending)}
                    onPress={handleRestoreDefaultPlan}
                    style={({ pressed }) => [styles.createPlanBtn, pressed && styles.pressedOpacity]}
                  >
                    <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />
                    <Text style={styles.createPlanBtnText}>
                      {restoreDefaultMeal?.isPending ? "Restoring..." : "Restore Default Plan"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create custom meal plan"
                    onPress={() => setComposerOpen(true)}
                    style={({ pressed }) => [styles.deletePlanBtn, { borderColor: "#007AFF", backgroundColor: "rgba(0, 122, 255, 0.1)" }, pressed && styles.pressedOpacity]}
                  >
                    <Ionicons name="add-circle-outline" size={15} color="#007AFF" />
                    <Text style={[styles.deletePlanBtnText, { color: "#007AFF" }]}>Create Custom Plan</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : assignedPlans.length === 0 ? (
            <View style={styles.allDoneWebCard}>
              <Ionicons name="checkmark-circle" size={22} color="#34C759" />
              <Text style={styles.allDoneWebText}>
                All assigned meals completed for {formattedDatePill}! See Completed Meals below.
              </Text>
            </View>
          ) : (
            assignedPlans.map((plan) => {
              const isExpanded = Boolean(expandedPlanIds[plan.id]);
              const visibleFoods = plan.foods.filter((f) => !removedFoodKeys[f.key]);
              const pendingFoods = visibleFoods.filter((f) => !isFoodDone(f));
              const canDeletePlan = plan.isDefaultPlan || !plan.isTrainerPlan;
              const serverRemovedCount = plan.isDefaultPlan
                ? (daySummary?.removed_default_foods?.length ?? 0)
                : 0;
              const removedCount = plan.foods.length - visibleFoods.length + serverRemovedCount;

              return (
                <View
                  key={plan.id}
                  style={[
                    styles.planCard,
                    isDesktop ? styles.planCardDesktop : isTablet ? styles.planCardTablet : styles.planCardMobile,
                  ]}
                >
                  <View style={styles.planImageWrapper}>
                    <Image source={mealPlanImage} style={styles.planCoverImage} resizeMode="cover" />

                    <View style={[styles.planStatusBadge, { backgroundColor: "#34C759" }]}>
                      <Text style={styles.planStatusBadgeText}>Active</Text>
                    </View>

                    <View
                      style={[
                        styles.trainerPlanBadge,
                        plan.isDefaultPlan && { backgroundColor: "rgba(0, 122, 255, 0.85)" },
                      ]}
                    >
                      <Text style={styles.trainerPlanBadgeText}>{plan.sourceLabel}</Text>
                    </View>
                  </View>

                  <View style={styles.planCardBody}>
                    {plan.workoutBasisLabel ? (
                      <View style={styles.workoutBasisPillWeb}>
                        <DumbbellSvg size={12} color="#E91E63" />
                        <Text style={styles.workoutBasisPillWebText}>{plan.workoutBasisLabel}</Text>
                      </View>
                    ) : null}

                    <Text numberOfLines={2} style={styles.planTitleText}>
                      {plan.title}
                    </Text>

                    <View style={styles.planMetaRow}>
                      <View style={styles.metaItem}>
                        <FlameSvg size={14} color={plan.calorieColor} />
                        <Text style={[styles.metaTextCalories, { color: plan.calorieColor }]}>
                          {plan.calories}
                        </Text>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons name="restaurant-outline" size={14} color="#007AFF" />
                        <Text style={styles.metaTextMeals}>
                          {`${visibleFoods.length - pendingFoods.length}/${visibleFoods.length} intakes done`}
                        </Text>
                      </View>
                      {plan.waterTargetLiters ? (
                        <View style={styles.metaItem}>
                          <Ionicons name="water-outline" size={14} color="#007AFF" />
                          <Text style={styles.metaTextMeals}>{plan.waterTargetLiters}</Text>
                        </View>
                      ) : null}
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${isExpanded ? "Hide" : "Show"} food list (${pendingFoods.length})`}
                      onPress={() => toggleExpandPlan(plan.id)}
                      style={({ pressed }) => [
                        styles.breakdownToggleRow,
                        isExpanded && styles.breakdownToggleRowOpen,
                        pressed && styles.pressedOpacity,
                      ]}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                        <Ionicons
                          name="restaurant-outline"
                          size={14}
                          color={plan.calorieColor}
                        />
                        <Text style={[styles.breakdownToggleText, { color: plan.calorieColor }]}>
                          {isExpanded ? "Hide" : "Show"} food list ({pendingFoods.length})
                        </Text>
                      </View>
                      <Ionicons
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={plan.calorieColor}
                      />
                    </Pressable>

                    {isExpanded ? (
                      <View style={styles.breakdownListBox}>
                        {pendingFoods.length > 0 ? (
                          <View style={styles.swapHintBanner}>
                            <Ionicons name="swap-horizontal-outline" size={14} color="#007AFF" />
                            <Text style={styles.swapHintText}>
                              Click Done when eaten · Click Swap for a same-kcal alternative.
                            </Text>
                          </View>
                        ) : null}

                        {pendingFoods.map((food) => {
                          const swapIdx = swappedIndexByFood[food.key] ?? 0;
                          const activeAlt =
                            swapIdx > 0 && food.alternatives[swapIdx - 1]
                              ? food.alternatives[swapIdx - 1]
                              : null;
                          const displayFoodName = activeAlt ? activeAlt.foodName : food.name;
                          const displayQty = activeAlt ? activeAlt.quantity : food.quantity;
                          const displayKcal = activeAlt ? activeAlt.calories : food.calories;
                          const displayP = activeAlt ? activeAlt.proteinG : food.proteinG;
                          const displayC = activeAlt ? activeAlt.carbsG : food.carbsG;
                          const displayF = activeAlt ? activeAlt.fatG : food.fatG;
                          const slotIcon = mealSlotIcon(food.mealType);
                          const nextAlt = !activeAlt ? food.alternatives[0] : null;
                          const isSplitOpen = splittingFoodKey === food.key;

                          return (
                            <View key={food.key} style={{ gap: 6 }}>
                              <View style={styles.foodItemRow}>
                                {/* Band 1: Icon + Slot + Full Title + Kcal Pill */}
                                <View style={styles.foodCardHeader}>
                                  <View style={styles.foodIconThumb}>
                                    <FoodIcon name={coreFoodIconName(displayFoodName)} size={32} />
                                  </View>
                                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                                    <View style={styles.foodSlotHeader}>
                                      <Ionicons name={slotIcon} size={11} color={isDark ? "#9CA3AF" : "#6B7280"} />
                                      <Text style={styles.foodSlotLabel} numberOfLines={1}>
                                        {[food.mealType || "Meal", food.scheduledTime].filter(Boolean).join(" · ")}
                                      </Text>
                                      {food.isSplitTake ? (
                                        <View style={[styles.altBadge, { backgroundColor: "rgba(233, 30, 99, 0.14)" }]}>
                                          <Text style={[styles.altBadgeText, { color: "#E91E63" }]}>
                                            {`Take ${food.splitPartIndex}/${food.splitTotalParts}`}
                                          </Text>
                                        </View>
                                      ) : null}
                                      {activeAlt ? (
                                        <View style={styles.altBadge}>
                                          <Text style={styles.altBadgeText}>Same kcal</Text>
                                        </View>
                                      ) : null}
                                    </View>
                                    <Text style={styles.foodItemName} numberOfLines={2}>
                                      {displayFoodName}
                                    </Text>
                                    {displayQty ? (
                                      <Text style={styles.foodQtyText} numberOfLines={1}>
                                        {displayQty}
                                      </Text>
                                    ) : null}
                                  </View>
                                  <View style={styles.foodKcalPill}>
                                    <Text style={styles.foodItemKcal}>{`${displayKcal} kcal`}</Text>
                                  </View>
                                </View>

                                {/* Band 2: Clean Horizontal Macro Pills + Full Alternative Line */}
                                <View style={styles.foodCardMeta}>
                                  <View style={styles.foodMacroRow}>
                                    <View style={[styles.foodMacroChip, { backgroundColor: "rgba(233, 30, 99, 0.12)" }]}>
                                      <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.protein }]}>
                                        {`P ${displayP}g`}
                                      </Text>
                                    </View>
                                    <View style={[styles.foodMacroChip, { backgroundColor: "rgba(52, 199, 89, 0.12)" }]}>
                                      <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.carbs }]}>
                                        {`C ${displayC}g`}
                                      </Text>
                                    </View>
                                    <View style={[styles.foodMacroChip, { backgroundColor: "rgba(0, 122, 255, 0.12)" }]}>
                                      <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.fat }]}>
                                        {`F ${displayF}g`}
                                      </Text>
                                    </View>
                                  </View>
                                  {nextAlt ? (
                                    <Text style={styles.foodAltLine} numberOfLines={2}>
                                      {`Alt: ${nextAlt.foodName} (${nextAlt.calories} kcal)`}
                                    </Text>
                                  ) : activeAlt ? (
                                    <Text style={styles.foodAltLine} numberOfLines={2}>
                                      {`Original: ${food.name}`}
                                    </Text>
                                  ) : null}
                                </View>

                                {/* Band 3: Full-Width Action Bar */}
                                <View style={styles.foodCardActions}>
                                  <View style={styles.foodCardActionsLeft}>
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Mark ${displayFoodName} done`}
                                      onPress={() => handleToggleFoodDone(food, true)}
                                      style={({ pressed }) => [styles.doneFoodBtnWeb, pressed && styles.pressedOpacity]}
                                    >
                                      <Ionicons name="checkmark" size={13} color="#34C759" />
                                      <Text style={styles.doneFoodBtnWebText}>Done</Text>
                                    </Pressable>
                                    {food.isSplitTake ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Merge split takes of ${food.name}`}
                                        onPress={() => unsplitFood?.(food.parentFoodId)}
                                        style={({ pressed }) => [styles.foodActionNeutralBtn, pressed && styles.pressedOpacity]}
                                      >
                                        <Ionicons name="git-merge-outline" size={12} color={isDark ? "#E5E7EB" : "#374151"} />
                                        <Text style={styles.foodActionNeutralText}>Merge</Text>
                                      </Pressable>
                                    ) : (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Split ${displayFoodName} into multiple takes`}
                                        onPress={() => openFoodSplitter(food)}
                                        style={({ pressed }) => [styles.foodActionNeutralBtn, pressed && styles.pressedOpacity]}
                                      >
                                        <Ionicons name="git-branch-outline" size={12} color={isDark ? "#E5E7EB" : "#374151"} />
                                        <Text style={styles.foodActionNeutralText}>Split</Text>
                                      </Pressable>
                                    )}
                                    {food.alternatives.length > 0 ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Swap ${displayFoodName} for same calorie alternative`}
                                        onPress={() => cycleFoodAlternative(food.key, food.alternatives.length)}
                                        style={({ pressed }) => [styles.swapBtn, pressed && styles.pressedOpacity]}
                                      >
                                        <Ionicons name="swap-horizontal-outline" size={13} color="#007AFF" />
                                        <Text style={styles.swapBtnText}>Swap</Text>
                                      </Pressable>
                                    ) : null}
                                  </View>
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Delete food ${displayFoodName}`}
                                    onPress={() => handleRemoveFood(food, plan.isDefaultPlan)}
                                    style={({ pressed }) => [styles.foodRemoveBtn, pressed && styles.pressedOpacity]}
                                  >
                                    <Ionicons name="trash-outline" size={13} color="#FF3B30" />
                                  </Pressable>
                                </View>
                              </View>

                              {isSplitOpen ? (
                                <View style={styles.webSplitDrawer}>
                                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                                    <Text style={styles.foodItemName}>
                                      {`Divide into ${splitPartsDraft} takes (~${Math.round(displayKcal / splitPartsDraft)} kcal each)`}
                                    </Text>
                                    <View style={{ flexDirection: "row", gap: 6 }}>
                                      {[2, 3, 4].map((p) => (
                                        <Pressable
                                          key={p}
                                          accessibilityRole="button"
                                          onPress={() => handleSelectSplitParts(food.scheduledTime || "12:00", p)}
                                          style={[
                                            styles.catalogChipBtn,
                                            splitPartsDraft === p && styles.catalogChipBtnActive,
                                          ]}
                                        >
                                          <Text style={[styles.catalogChipLabel, splitPartsDraft === p && { color: "#FFFFFF" }]}>
                                            {`${p}× Takes`}
                                          </Text>
                                        </Pressable>
                                      ))}
                                    </View>
                                  </View>
                                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                                    {splitTimesDraft.map((tStr, tIdx) => (
                                      <View key={`web-take-${tIdx}`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                                        <Text style={styles.foodItemMacros}>{`Take ${tIdx + 1}:`}</Text>
                                        <TextInput
                                          value={tStr}
                                          onChangeText={(txt) =>
                                            setSplitTimesDraft((prev) => prev.map((v, i) => (i === tIdx ? txt : v)))
                                          }
                                          style={styles.webTimeInput}
                                        />
                                      </View>
                                    ))}
                                    <Pressable
                                      accessibilityRole="button"
                                      onPress={() => handleApplyFoodSplit(food)}
                                      style={styles.createPlanBtn}
                                    >
                                      <Text style={styles.createPlanBtnText}>Divide Food</Text>
                                    </Pressable>
                                    <Pressable
                                      accessibilityRole="button"
                                      onPress={() => setSplittingFoodKey(null)}
                                      style={styles.waterMinusPillBtn}
                                    >
                                      <Text style={styles.waterMinusPillText}>Cancel</Text>
                                    </Pressable>
                                  </View>
                                </View>
                              ) : null}
                            </View>
                          );
                        })}

                        {pendingFoods.length === 0 && visibleFoods.length > 0 ? (
                          <View style={styles.allDoneWebInline}>
                            <Ionicons name="checkmark-circle" size={15} color="#34C759" />
                            <Text style={[styles.foodItemMacros, { color: "#34C759", fontWeight: "600" }]}>
                              All foods eaten! Click Mark complete below to finish this plan.
                            </Text>
                          </View>
                        ) : null}

                        {removedCount > 0 ? (
                          <View style={styles.restoreFoodsRow}>
                            <Text style={styles.foodItemMacros}>
                              {`${removedCount} ${removedCount === 1 ? "food" : "foods"} removed`}
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Restore removed foods"
                              onPress={() => handleRestoreFoods(plan.isDefaultPlan)}
                              style={styles.swapBtn}
                            >
                              <Ionicons name="refresh-outline" size={12} color="#007AFF" />
                              <Text style={styles.swapBtnText}>Restore</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    <View style={styles.planCardActionsRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Mark complete"
                        disabled={completeMeal.isPending}
                        onPress={() => handleMarkComplete(plan.id, false)}
                        style={({ pressed }) => [
                          styles.actionCompleteBtn,
                          { flex: 1 },
                          styles.markCompleteBtnBg,
                          pressed && styles.pressedOpacity,
                        ]}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={styles.actionCompleteBtnText}>Mark complete</Text>
                      </Pressable>

                      {canDeletePlan ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${plan.title}`}
                          disabled={Boolean(deleteMeal?.isPending)}
                          onPress={() => handleDeletePlan(plan.id)}
                          style={({ pressed }) => [styles.deletePlanBtn, pressed && styles.pressedOpacity]}
                        >
                          <Ionicons name="trash-outline" size={15} color="#FF3B30" />
                          <Text style={styles.deletePlanBtnText}>Delete</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* 3B. COMPLETED MEALS SECTION (Click to Show / Hide, Delete Completed Meals) */}
        {totalCompletedCount > 0 ? (
          <View style={[styles.card, { marginTop: 20, padding: 16, gap: 14 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={completedMealsOpen ? "Hide completed meals" : "Show completed meals"}
              onPress={() => setCompletedMealsOpen((prev) => !prev)}
              style={styles.catalogToggleHeader}
            >
              <View style={styles.plansHeaderLeft}>
                <Ionicons name="checkmark-circle" size={18} color="#34C759" />
                <Text style={styles.plansSectionTitle}>
                  {`Completed Meals (${totalCompletedCount})`}
                </Text>
              </View>
              <View style={styles.completedPillWeb}>
                <Text style={styles.completedPillWebText}>
                  {completedMealsOpen ? "Hide" : "Show"}
                </Text>
                <Ionicons
                  name={completedMealsOpen ? "chevron-up" : "chevron-down"}
                  size={14}
                  color="#34C759"
                />
              </View>
            </Pressable>

            {completedMealsOpen ? (
              <>
                {completedIndividualMeals.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    {completedIndividualMeals.map((entry) => (
                      <View key={`web-done-${entry.food.key}`} style={styles.foodItemRow}>
                        <View style={styles.foodIconThumb}>
                          <FoodIcon name={coreFoodIconName(entry.displayFoodName)} size={34} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <View style={styles.foodSlotHeader}>
                            <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                            <Text style={styles.foodSlotLabel}>
                              {[entry.food.mealType || "Meal", entry.food.scheduledTime].filter(Boolean).join(" · ")}
                            </Text>
                            {entry.plan.workoutBasisLabel ? (
                              <Text style={[styles.foodItemMacros, { color: "#E91E63", fontWeight: "600" }]}>
                                {`· ${entry.plan.workoutBasisLabel}`}
                              </Text>
                            ) : null}
                          </View>
                          <Text style={styles.foodItemName} numberOfLines={2}>
                            {`${entry.displayFoodName}${entry.displayQty ? ` ${entry.displayQty}` : ""}`}
                          </Text>
                          <Text style={styles.foodItemMacros}>
                            {`${entry.displayKcal} kcal · P ${entry.displayP}g · C ${entry.displayC}g · F ${entry.displayF}g`}
                          </Text>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Undo ${entry.displayFoodName} done`}
                            onPress={() => handleToggleFoodDone(entry.food, false)}
                            style={({ pressed }) => [styles.waterMinusPillBtn, pressed && styles.pressedOpacity]}
                          >
                            <Text style={styles.waterMinusPillText}>Undo</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete completed meal ${entry.displayFoodName}`}
                            onPress={() => handleDeleteCompletedFood(entry.food)}
                            style={({ pressed }) => [styles.foodRemoveBtn, pressed && styles.pressedOpacity]}
                          >
                            <Ionicons name="trash-outline" size={13} color="#FF3B30" />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                {completedPlans.length > 0 ? (
                  <View style={{ gap: 10 }}>
                    {completedPlans.map((plan) => (
                      <View key={`web-completed-plan-${plan.id}`} style={styles.completedPlanWebBox}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <View style={{ flex: 1, minWidth: 200, gap: 4 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <View style={styles.completedPillWeb}>
                                <Ionicons name="checkmark-circle" size={12} color="#34C759" />
                                <Text style={styles.completedPillWebText}>Completed</Text>
                              </View>
                              {plan.workoutBasisLabel ? (
                                <View style={styles.workoutBasisPillWeb}>
                                  <DumbbellSvg size={11} color="#E91E63" />
                                  <Text style={styles.workoutBasisPillWebText}>{plan.workoutBasisLabel}</Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={styles.planTitleText}>{plan.title}</Text>
                          </View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                            <Text style={[styles.foodItemKcal, { color: "#34C759" }]}>{plan.calories}</Text>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Delete completed plan ${plan.title}`}
                              disabled={Boolean(deleteCompletedMeal?.isPending)}
                              onPress={() => handleDeleteCompletedPlan(plan.id)}
                              style={({ pressed }) => [styles.deletePlanBtn, { height: 32, paddingHorizontal: 10 }, pressed && styles.pressedOpacity]}
                            >
                              <Ionicons name="trash-outline" size={13} color="#FF3B30" />
                              <Text style={styles.deletePlanBtnText}>Delete</Text>
                            </Pressable>
                          </View>
                        </View>
                        <View style={{ gap: 6, marginTop: 8 }}>
                          {plan.foods.map((food) => (
                            <View key={`web-done-f-${food.key}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                              <FoodIcon name={coreFoodIconName(food.name)} size={24} />
                              <Text style={[styles.foodItemName, { flex: 1, fontSize: 12.5 }]} numberOfLines={1}>
                                {`${food.mealType ? `${food.mealType}: ` : ""}${food.name}`}
                              </Text>
                              <Text style={[styles.foodItemMacros, { color: "#34C759", fontWeight: "700" }]}>
                                {`${food.calories} kcal`}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        {/* 4. COLLAPSIBLE WORKOUT MEAL PLAN SWITCHER (CLOSED BY DEFAULT) */}
        {catalog && catalog.workout_meal_plans.length > 0 ? (
          (() => {
            const plansList: DefaultWorkoutMealTemplate[] = catalog.workout_meal_plans;
            const currentKey =
              selectedCatalogKey ?? daySummary?.matched_workout_key ?? plansList[0].workout_key;
            const activeTpl =
              plansList.find((t) => t.workout_key === currentKey) ?? plansList[0];
            return (
              <View style={[styles.card, { marginTop: 18, padding: 16, gap: 12 }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle other workout meal plans"
                  onPress={() => setCatalogOpen((prev) => !prev)}
                  style={styles.catalogToggleHeader}
                >
                  <View style={styles.plansHeaderLeft}>
                    <DumbbellSvg size={16} color="#E91E63" />
                    <Text style={styles.catalogToggleTitle}>
                      {`Other Workout Meal Plans (${plansList.length})`}
                    </Text>
                  </View>
                  <Ionicons
                    name={catalogOpen ? "chevron-up" : "chevron-down"}
                    size={17}
                    color={isDark ? "#D1D5DB" : "#4B5563"}
                  />
                </Pressable>

                {catalogOpen ? (
                  <>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ flexDirection: "row", gap: 8 }}
                    >
                      {plansList.map((tpl) => {
                        const isSelected = tpl.workout_key === activeTpl.workout_key;
                        const label = tpl.workout_key
                          .replace("_", " ")
                          .replace(/\b\w/g, (ch) => ch.toUpperCase());
                        return (
                          <Pressable
                            key={tpl.workout_key}
                            accessibilityRole="button"
                            onPress={() => setSelectedCatalogKey(tpl.workout_key)}
                            style={[
                              styles.catalogChipBtn,
                              isSelected && styles.catalogChipBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.catalogChipLabel,
                                isSelected && styles.weekSlotTextSelected,
                              ]}
                            >
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    <View style={styles.catalogCompactRow}>
                      <View style={{ flex: 1, minWidth: 200 }}>
                        <Text style={styles.planTitleText}>{activeTpl.title}</Text>
                        <Text style={styles.planSubtitleText}>
                          {`${activeTpl.calories_per_day} kcal • ${activeTpl.meal_count} foods • ${(activeTpl.water_target_ml / 1000).toFixed(1)} L`}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={generateWorkoutMeal.isPending}
                        onPress={() => {
                          generateWorkoutMeal.mutate({
                            workout_key: activeTpl.workout_key,
                            target_date: activeDateIso,
                          });
                          setCatalogOpen(false);
                        }}
                        style={({ pressed }) => [styles.createPlanBtn, pressed && styles.pressedOpacity]}
                      >
                        <Ionicons name="add-circle-outline" size={15} color="#FFFFFF" />
                        <Text style={styles.createPlanBtnText}>
                          {generateWorkoutMeal.isPending ? "Adding..." : "Use This Plan"}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : null}
              </View>
            );
          })()
        ) : null}
      </View>

      {/* Active Web Alarm-Mode Modal */}
      <Modal
        visible={Boolean(reminderEngine?.activeAlarm)}
        transparent
        animationType="fade"
        onRequestClose={() => reminderEngine?.dismissActiveAlarm?.()}
      >
        <View style={styles.webAlarmBackdrop}>
          <View style={styles.webAlarmModal}>
            <View style={styles.webAlarmBadgeIcon}>
              <Ionicons
                name={reminderEngine?.activeAlarm?.kind === "water" ? "water" : "alarm"}
                size={30}
                color="#FFFFFF"
              />
            </View>
            <Text style={styles.eyebrowCoral}>
              {reminderEngine?.activeAlarm?.kind === "water" ? "HYDRATION ALARM" : "MEAL INTAKE ALARM"}
            </Text>
            <Text style={styles.calorieBigText}>{reminderEngine?.activeAlarm?.time ?? ""}</Text>
            <Text style={[styles.planTitleText, { textAlign: "center" }]}>
              {reminderEngine?.activeAlarm?.title ?? "Scheduled Intake"}
            </Text>
            <Text style={[styles.planSubtitleText, { textAlign: "center" }]}>
              {reminderEngine?.activeAlarm?.subtitle ?? ""}
            </Text>
            <View style={{ width: "100%", gap: 10, marginTop: 14 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => reminderEngine?.completeActiveAlarm?.()}
                style={[styles.actionCompleteBtn, styles.completedBtnBg]}
              >
                <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
                <Text style={styles.actionCompleteBtnText}>
                  {reminderEngine?.activeAlarm?.kind === "water"
                    ? `Log +${reminderEngine.activeAlarm.water_ml || 250} ml Water`
                    : "Mark Meal Done"}
                </Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => reminderEngine?.snoozeActiveAlarm?.()}
                  style={[styles.deletePlanBtn, { flex: 1, borderColor: "#007AFF", backgroundColor: "rgba(0, 122, 255, 0.12)" }]}
                >
                  <Text style={[styles.deletePlanBtnText, { color: "#007AFF" }]}>
                    {`Snooze ${effectiveReminderSettings.snooze_minutes}m`}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => reminderEngine?.dismissActiveAlarm?.()}
                  style={[styles.deletePlanBtn, { flex: 1, borderColor: isDark ? "#3A3A3C" : "#D1D5DB", backgroundColor: isDark ? "#2C2C2E" : "#F3F4F6" }]}
                >
                  <Text style={[styles.deletePlanBtnText, { color: isDark ? "#FFFFFF" : "#111827" }]}>Dismiss</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function createWebStyles(isDark: boolean) {
  const bg = isDark ? "#000000" : "#F2F2F7";
  const surface = isDark ? "#1C1C1E" : "#FFFFFF";
  const surfaceInset = isDark ? "#121214" : "#F3F4F6";
  const border = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(17, 24, 39, 0.08)";
  const textPrimary = isDark ? "#FFFFFF" : "#111827";
  const textSecondary = isDark ? "#D1D5DB" : "#4B5563";
  const trackBg = isDark ? "#2C2C2E" : "#E5E7EB";

  return StyleSheet.create({
    screen: {
      backgroundColor: bg,
      flex: 1,
    },
    scrollContent: {
      minHeight: "100%",
      backgroundColor: bg,
      paddingBottom: 50,
    },
    container: {
      width: "100%",
      maxWidth: 1380,
      alignSelf: "center",
      paddingHorizontal: 24,
      paddingTop: 20,
    },
    headerBar: {
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 22,
      paddingVertical: 16,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 16,
      flexWrap: "wrap",
      gap: 16,
    },
    planSourceBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderRadius: 16,
      borderWidth: 1,
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 16,
    },
    planSourceBannerTrainer: {
      backgroundColor: isDark ? "rgba(52, 199, 89, 0.1)" : "rgba(52, 199, 89, 0.08)",
      borderColor: "rgba(52, 199, 89, 0.35)",
    },
    planSourceBannerDefault: {
      backgroundColor: isDark ? "rgba(0, 122, 255, 0.1)" : "rgba(0, 122, 255, 0.08)",
      borderColor: "rgba(0, 122, 255, 0.35)",
    },
    planSourceBannerNeutral: {
      backgroundColor: surface,
      borderColor: border,
    },
    planSourceIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    planSourceBannerTitle: {
      color: textPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
    planSourceBannerSubtitle: {
      color: textSecondary,
      fontSize: 12.5,
      marginTop: 2,
      lineHeight: 18,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      flex: 1,
      minWidth: 280,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitles: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: textPrimary,
      letterSpacing: -0.2,
    },
    headerTitleMuted: {
      fontSize: 14,
      fontWeight: "400",
      color: textSecondary,
    },
    headerSubtitle: {
      fontSize: 13,
      color: textSecondary,
      marginTop: 3,
    },
    headerRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap",
    },
    searchBox: {
      height: 38,
      borderRadius: 20,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      width: 170,
    },
    searchInput: {
      flex: 1,
      color: textPrimary,
      fontSize: 13,
      padding: 0,
    },
    dateSwitcher: {
      height: 38,
      borderRadius: 20,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 4,
      gap: 2,
    },
    dateNavBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    datePillCenter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 8,
    },
    datePillText: {
      fontSize: 13,
      fontWeight: "600",
      color: textPrimary,
    },
    createPlanBtn: {
      height: 38,
      borderRadius: 20,
      backgroundColor: "#E91E63",
      paddingHorizontal: 18,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    createPlanBtnText: {
      fontSize: 13,
      fontWeight: "700",
      color: "#FFFFFF",
    },
    weekBarCard: {
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      padding: 16,
      marginBottom: 18,
      gap: 12,
    },
    weekBarHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    weekBarTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    todayResetBtn: {
      backgroundColor: "rgba(0, 122, 255, 0.14)",
      borderColor: "rgba(0, 122, 255, 0.3)",
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    todayResetText: {
      color: "#007AFF",
      fontSize: 12,
      fontWeight: "700",
    },
    weekBarRow: {
      flexDirection: "row",
      gap: 10,
    },
    weekSlotCard: {
      minWidth: 168,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 3,
    },
    weekSlotCardSelected: {
      backgroundColor: "#E91E63",
      borderColor: "#E91E63",
    },
    weekSlotTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    weekSlotDay: {
      fontSize: 11.5,
      fontWeight: "700",
      color: textSecondary,
    },
    weekSlotWorkout: {
      fontSize: 13,
      fontWeight: "700",
      color: textPrimary,
    },
    weekSlotMeta: {
      fontSize: 11,
      color: textSecondary,
    },
    weekSlotTextSelected: {
      color: "#FFFFFF",
    },
    weekSlotMetaSelected: {
      color: "rgba(255, 255, 255, 0.88)",
    },
    composerCard: {
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      padding: 20,
      marginBottom: 20,
    },
    composerHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    composerTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: textPrimary,
    },
    composerSubtitle: {
      fontSize: 12,
      color: textSecondary,
      marginTop: 2,
    },
    closeComposerBtn: {
      padding: 4,
    },
    topRow: {
      flexDirection: "row",
      gap: 20,
      marginBottom: 20,
    },
    columnLayout: {
      flexDirection: "column",
    },
    card: {
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      padding: 22,
    },
    flexCard: {
      flex: 1,
    },
    caloriesCardBody: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
    },
    calorieGaugeWrap: {
      width: 90,
      height: 90,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    calorieGaugeCenter: {
      position: "absolute",
      alignItems: "center",
      justifyContent: "center",
      gap: 1,
    },
    calorieGaugeValue: {
      fontSize: 16,
      fontWeight: "800",
      color: textPrimary,
      fontVariant: ["tabular-nums"],
    },
    calorieInfoCol: {
      flex: 1,
    },
    eyebrowCoral: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
      color: "#E91E63",
    },
    calorieBigText: {
      fontSize: 22,
      fontWeight: "800",
      color: textPrimary,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    calorieTargetText: {
      fontSize: 13,
      fontWeight: "400",
      color: textSecondary,
    },
    caloriePercentSub: {
      fontSize: 12,
      color: textSecondary,
      marginTop: 2,
    },
    macroPillsRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 10,
      flexWrap: "wrap",
    },
    macroPill: {
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    macroPillText: {
      fontSize: 11,
      fontWeight: "600",
    },
    calorieAdjustCol: {
      alignItems: "center",
    },
    adjustBtn: {
      backgroundColor: surfaceInset,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      paddingVertical: 7,
      minWidth: 84,
      alignItems: "center",
    },
    adjustBtnText: {
      fontSize: 11.5,
      fontWeight: "700",
    },
    hydrationTopRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    hydrationHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    hydrationSquircle: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: "rgba(0, 122, 255, 0.15)",
      alignItems: "center",
      justifyContent: "center",
    },
    eyebrowCyan: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
      color: "#007AFF",
    },
    hydrationBigValue: {
      fontSize: 22,
      fontWeight: "800",
      color: textPrimary,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    hydrationTargetValue: {
      fontSize: 13,
      fontWeight: "400",
      color: textSecondary,
    },
    hydrationPercentBadge: {
      backgroundColor: "rgba(0, 122, 255, 0.15)",
      borderWidth: 1,
      borderColor: "rgba(0, 122, 255, 0.3)",
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    hydrationPercentText: {
      fontSize: 11,
      fontWeight: "600",
      color: "#007AFF",
    },
    hydrationProgressSection: {
      marginTop: 14,
    },
    hydrationProgressLabels: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    hydrationMutedText: {
      fontSize: 12,
      color: textSecondary,
    },
    hydrationGlassesText: {
      fontSize: 12,
      fontWeight: "600",
      color: textPrimary,
    },
    hydrationTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: trackBg,
      overflow: "hidden",
    },
    hydrationFill: {
      height: "100%",
      borderRadius: 4,
      backgroundColor: "#007AFF",
    },
    hydrationBottomRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 16,
      flexWrap: "wrap",
      gap: 8,
    },
    hydrationQuickButtons: {
      flexDirection: "row",
      gap: 8,
    },
    waterMinusPillBtn: {
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    waterMinusPillText: {
      fontSize: 11.5,
      fontWeight: "600",
      color: textSecondary,
    },
    waterPillBtn: {
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(0, 122, 255, 0.25)",
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    waterPillText: {
      fontSize: 11.5,
      fontWeight: "600",
      color: "#007AFF",
    },
    plansSectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
      marginBottom: 16,
    },
    plansHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    plansSectionTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: textPrimary,
    },
    plansCountText: {
      fontSize: 13,
      color: textSecondary,
    },
    plansGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 20,
    },
    planCard: {
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      overflow: "hidden",
    },
    planCardDesktop: {
      width: "31.7%",
    },
    planCardTablet: {
      width: "48%",
    },
    planCardMobile: {
      width: "100%",
    },
    planImageWrapper: {
      height: 160,
      width: "100%",
      position: "relative",
      overflow: "hidden",
    },
    planCoverImage: {
      width: "100%",
      height: "100%",
    },
    planStatusBadge: {
      position: "absolute",
      top: 10,
      left: 10,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    planStatusBadgeText: {
      fontSize: 11,
      fontWeight: "700",
      color: "#FFFFFF",
    },
    trainerPlanBadge: {
      position: "absolute",
      top: 10,
      right: 10,
      backgroundColor: "rgba(0, 0, 0, 0.65)",
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    trainerPlanBadgeText: {
      fontSize: 11,
      color: "#FFFFFF",
      fontWeight: "600",
    },
    planCardBody: {
      padding: 18,
    },
    planTitleText: {
      fontSize: 17,
      fontWeight: "700",
      color: textPrimary,
    },
    planSubtitleText: {
      fontSize: 12,
      color: textSecondary,
      marginTop: 4,
      lineHeight: 17,
    },
    planMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      marginTop: 10,
    },
    metaItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    metaTextCalories: {
      fontSize: 13,
      fontWeight: "700",
    },
    metaTextMeals: {
      fontSize: 13,
      color: textSecondary,
    },
    trainerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 12,
    },
    trainerAvatar: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: "#E91E63",
      alignItems: "center",
      justifyContent: "center",
    },
    trainerAvatarText: {
      color: "#FFFFFF",
      fontSize: 11,
      fontWeight: "700",
    },
    trainerNameText: {
      fontSize: 13,
      fontWeight: "600",
      color: textPrimary,
    },
    breakdownToggleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: border,
      backgroundColor: surfaceInset,
    },
    breakdownToggleRowOpen: {
      borderColor: "rgba(0, 122, 255, 0.35)",
    },
    breakdownToggleText: {
      fontSize: 13,
      fontWeight: "700",
    },
    breakdownListBox: {
      backgroundColor: surfaceInset,
      borderRadius: 12,
      padding: 12,
      marginTop: 10,
      gap: 10,
    },
    foodItemRow: {
      flexDirection: "column",
      gap: 10,
      backgroundColor: surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: border,
      padding: 12,
    },
    foodCardHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
    },
    foodIconThumb: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      flexShrink: 0,
    },
    foodSlotHeader: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 5,
    },
    foodSlotLabel: {
      fontSize: 10.5,
      fontWeight: "700",
      color: textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    altBadge: {
      backgroundColor: "rgba(0, 122, 255, 0.14)",
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    altBadgeText: {
      fontSize: 10,
      fontWeight: "700",
      color: "#007AFF",
    },
    foodItemName: {
      fontSize: 14,
      lineHeight: 19,
      color: textPrimary,
      fontWeight: "700",
    },
    foodQtyText: {
      fontSize: 12,
      color: textSecondary,
      fontWeight: "500",
    },
    foodKcalPill: {
      flexShrink: 0,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    foodCardMeta: {
      gap: 6,
    },
    foodMacroRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
    },
    foodMacroChip: {
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    foodMacroBit: {
      fontSize: 11.5,
      fontWeight: "700",
    },
    foodAltLine: {
      fontSize: 12,
      lineHeight: 16,
      color: textSecondary,
      fontWeight: "500",
    },
    foodItemMacros: {
      fontSize: 11.5,
      color: textSecondary,
    },
    foodCardActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: border,
      paddingTop: 10,
    },
    foodCardActionsLeft: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 7,
      flex: 1,
    },
    foodActionNeutralBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    foodActionNeutralText: {
      fontSize: 11.5,
      fontWeight: "700",
      color: textPrimary,
    },
    foodRightCol: {
      alignItems: "flex-end",
      justifyContent: "center",
      gap: 4,
      minWidth: 68,
    },
    foodItemKcal: {
      fontSize: 12,
      color: textPrimary,
      fontWeight: "700",
    },
    swapHintBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      backgroundColor: "rgba(0, 122, 255, 0.09)",
      borderWidth: 1,
      borderColor: "rgba(0, 122, 255, 0.22)",
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    swapHintText: {
      flex: 1,
      fontSize: 11.5,
      color: textPrimary,
      fontWeight: "500",
    },
    swapBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(0, 122, 255, 0.28)",
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    swapBtnText: {
      fontSize: 11.5,
      fontWeight: "700",
      color: "#007AFF",
    },
    catalogToggleHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    catalogToggleTitle: {
      fontSize: 14.5,
      fontWeight: "700",
      color: textPrimary,
    },
    catalogChipBtn: {
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    catalogChipBtnActive: {
      backgroundColor: "#E91E63",
      borderColor: "#E91E63",
    },
    catalogChipLabel: {
      fontSize: 12.5,
      fontWeight: "600",
      color: textPrimary,
    },
    catalogCompactRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
      backgroundColor: surfaceInset,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: border,
      padding: 12,
    },
    foodRemoveBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: "rgba(255, 59, 48, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(255, 59, 48, 0.28)",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    restoreFoodsRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 4,
    },
    planCardActionsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 14,
    },
    deletePlanBtn: {
      height: 40,
      borderRadius: 20,
      backgroundColor: "rgba(255, 59, 48, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(255, 59, 48, 0.3)",
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
    },
    deletePlanBtnText: {
      fontSize: 12.5,
      fontWeight: "700",
      color: "#FF3B30",
    },
    workoutBasisPillWeb: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      alignSelf: "flex-start",
      backgroundColor: "rgba(233, 30, 99, 0.10)",
      borderWidth: 1,
      borderColor: "rgba(233, 30, 99, 0.25)",
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3,
      marginBottom: 6,
    },
    workoutBasisPillWebText: {
      fontSize: 11,
      fontWeight: "700",
      color: "#E91E63",
    },
    doneFoodBtnWeb: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(52, 199, 89, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(52, 199, 89, 0.3)",
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    doneFoodBtnWebText: {
      fontSize: 11.5,
      fontWeight: "700",
      color: "#34C759",
    },
    allDoneWebCard: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: "rgba(52, 199, 89, 0.10)",
      borderWidth: 1,
      borderColor: "rgba(52, 199, 89, 0.3)",
      borderRadius: 16,
      padding: 16,
    },
    allDoneWebText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: "#34C759",
    },
    allDoneWebInline: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 4,
    },
    completedPlanWebBox: {
      backgroundColor: surfaceInset,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: "rgba(52, 199, 89, 0.3)",
      padding: 14,
    },
    completedPillWeb: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "rgba(52, 199, 89, 0.14)",
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    completedPillWebText: {
      fontSize: 11,
      fontWeight: "700",
      color: "#34C759",
    },
    webTimeInput: {
      width: 68,
      height: 32,
      borderRadius: 8,
      backgroundColor: surfaceInset,
      borderWidth: 1,
      borderColor: border,
      color: textPrimary,
      fontSize: 12.5,
      fontWeight: "700",
      textAlign: "center",
      paddingHorizontal: 6,
    },
    webSplitDrawer: {
      backgroundColor: surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "rgba(233, 30, 99, 0.35)",
      padding: 12,
      gap: 10,
    },
    webAlarmBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.72)",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    webAlarmModal: {
      width: "100%",
      maxWidth: 380,
      backgroundColor: surface,
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: "#E91E63",
      padding: 24,
      alignItems: "center",
      gap: 6,
    },
    webAlarmBadgeIcon: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: "#E91E63",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },
    actionCompleteBtn: {
      borderRadius: 20,
      height: 40,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    markCompleteBtnBg: {
      backgroundColor: "#E91E63",
    },
    completedBtnBg: {
      backgroundColor: "#34C759",
    },
    actionCompleteBtnText: {
      fontSize: 13,
      fontWeight: "700",
      color: "#FFFFFF",
    },
    pressedOpacity: {
      opacity: 0.72,
    },
    emptyContainer: {
      paddingVertical: 56,
      paddingHorizontal: 24,
      backgroundColor: surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      width: "100%",
      gap: 8,
    },
    emptyTitle: {
      color: textPrimary,
      fontSize: 16,
      fontWeight: "700",
      marginTop: 8,
    },
    emptySubtitle: {
      color: textSecondary,
      fontSize: 13,
      textAlign: "center",
      maxWidth: 380,
    },
  });
}
