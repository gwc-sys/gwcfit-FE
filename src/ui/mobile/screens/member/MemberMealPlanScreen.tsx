import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import type * as React from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { FoodIcon } from "../../../../components/FoodIcon";
import { FoodNutritionMealPicker } from "../../../../components/FoodNutritionMealPicker";
import { DumbbellSvg, FlameSvg } from "../../../../components/icons/PulseSvgIcons";
import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import {
  coreFoodIconName,
  mealSlotIcon,
  resolveMealAlternatives,
  type MealAlternativeOption,
} from "../../../../utils/mealFoodVisuals";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";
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

const MACRO_COLORS = {
  protein: "#E91E63",
  carbs: "#34C759",
  fat: "#007AFF",
} as const;

function getInitials(name?: string | null, fallback = "GR"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function clamp(val: number, min = 0, max = 100): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(Math.max(val, min), max);
}

function safePercent(value: number, target: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return 0;
  return clamp((value / target) * 100, 0, 100);
}

type MealFoodDetail = {
  key: string;
  foodId: string;
  parentFoodId: string;
  isSplitTake: boolean;
  splitPartIndex: number;
  splitTotalParts: number;
  name: string;
  mealType: string;
  scheduledTime: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  alternatives: MealAlternativeOption[];
};

const ALARM_TONE_CHIPS: Array<{ key: Exclude<NutritionAlarmTone, "custom">; label: string }> = [
  { key: "pulse_alarm", label: "Pulse Alarm" },
  { key: "morning_bell", label: "Morning Bell" },
  { key: "gentle_chime", label: "Gentle Chime" },
  { key: "hydration_drop", label: "Water Drop" },
];

function computeDefaultTakeTimes(baseTime: string, parts: number): string[] {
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

function SwipeLeftActionRow({
  children,
  foregroundBg,
  onSwap,
  onDelete,
  swapLabel = "Swap",
  deleteLabel = "Delete",
  swapAccessibilityLabel,
  deleteAccessibilityLabel,
  borderRadius = 16,
}: {
  children: React.ReactNode;
  foregroundBg: string;
  onSwap?: () => void;
  onDelete?: () => void;
  swapLabel?: string;
  deleteLabel?: string;
  swapAccessibilityLabel?: string;
  deleteAccessibilityLabel?: string;
  borderRadius?: number;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const openRef = useRef(false);
  const actionsRef = useRef({ onSwap, onDelete });
  actionsRef.current = { onSwap, onDelete };

  const actionCount = (onSwap ? 1 : 0) + (onDelete ? 1 : 0);
  const openWidth = actionCount * 74;
  const openWidthRef = useRef(openWidth);
  openWidthRef.current = openWidth;

  const animateTo = (toValue: number) => {
    openRef.current = toValue < 0;
    Animated.timing(translateX, {
      toValue,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  const panResponderRef = useRef(
    actionCount > 0 && typeof PanResponder?.create === "function"
      ? PanResponder.create({
          onMoveShouldSetPanResponder: (_evt, g) =>
            Math.abs(g.dx) > 10 &&
            Math.abs(g.dx) > Math.abs(g.dy) * 1.35 &&
            (g.dx < 0 || openRef.current),
          onPanResponderMove: (_evt, g) => {
            const width = openWidthRef.current;
            const base = openRef.current ? -width : 0;
            const next = Math.max(-width - 72, Math.min(0, base + g.dx));
            translateX.setValue(next);
          },
          onPanResponderRelease: (_evt, g) => {
            const width = openWidthRef.current;
            const base = openRef.current ? -width : 0;
            const finalX = base + g.dx;
            if (finalX < -width - 42 && actionsRef.current.onDelete) {
              animateTo(0);
              actionsRef.current.onDelete();
              return;
            }
            if (finalX < -width * 0.42 || g.vx < -0.45) {
              animateTo(-width);
            } else {
              animateTo(0);
            }
          },
          onPanResponderTerminate: () => {
            animateTo(openRef.current ? -openWidthRef.current : 0);
          },
        })
      : null,
  );

  if (actionCount === 0) {
    return <View style={{ borderRadius }}>{children}</View>;
  }

  return (
    <View style={[swipeRowStyles.container, { borderRadius }]}>
      <View style={swipeRowStyles.actionsTray}>
        {onSwap ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={swapAccessibilityLabel ?? swapLabel}
            onPress={() => {
              animateTo(0);
              onSwap();
            }}
            style={swipeRowStyles.swapActionBtn}
          >
            <Ionicons name="swap-horizontal-outline" size={18} color="#FFFFFF" />
            <Text style={swipeRowStyles.actionLabel}>{swapLabel}</Text>
          </Pressable>
        ) : null}
        {onDelete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={deleteAccessibilityLabel ?? deleteLabel}
            onPress={() => {
              animateTo(0);
              onDelete();
            }}
            style={swipeRowStyles.deleteActionBtn}
          >
            <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
            <Text style={swipeRowStyles.actionLabel}>{deleteLabel}</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.View
        style={[
          swipeRowStyles.foreground,
          { backgroundColor: foregroundBg, borderRadius, transform: [{ translateX }] },
        ]}
        {...(panResponderRef.current ? panResponderRef.current.panHandlers : {})}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const swipeRowStyles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
  },
  actionsTray: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "stretch",
  },
  swapActionBtn: {
    width: 74,
    backgroundColor: "#007AFF",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  deleteActionBtn: {
    width: 74,
    backgroundColor: "#FF3B30",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  actionLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  foreground: {
    width: "100%",
  },
});

function extractMealFoods(mealPlan?: MemberMealPlan | null): MealFoodDetail[] {
  if (!mealPlan) return [];
  const items = Array.isArray(mealPlan.meals) ? mealPlan.meals : [];
  const result: MealFoodDetail[] = [];

  items.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const name = String(
      rec.food_name ?? rec.name ?? rec.meal_name ?? rec.title ?? rec.food ?? "",
    ).trim();
    if (!name) return;
    const foodId = String(rec.food_id ?? "").trim();
    const parentFoodId = String(rec.parent_food_id ?? foodId ?? name).trim();
    const isSplitTake = Boolean(rec.is_split_take);
    const splitPartIndex = Math.max(1, Number(rec.split_part_index ?? 1) || 1);
    const splitTotalParts = Math.max(1, Number(rec.split_total_parts ?? 1) || 1);
    const mealType = String(rec.meal_type ?? rec.type ?? "").trim();
    const scheduledTime = String(rec.scheduled_time ?? "").trim();
    const quantity = String(rec.quantity ?? rec.serving_size ?? rec.portion ?? "").trim();
    const calories = Math.max(0, Math.round(Number(rec.calories ?? rec.kcal ?? 0) || 0));
    const proteinG = Math.max(0, Math.round(Number(rec.protein_g ?? rec.protein ?? 0) || 0));
    const carbsG = Math.max(0, Math.round(Number(rec.carbs_g ?? rec.carbs ?? 0) || 0));
    const fatG = Math.max(0, Math.round(Number(rec.fat_g ?? rec.fat ?? 0) || 0));
    const alternatives =
      typeof resolveMealAlternatives === "function"
        ? resolveMealAlternatives(rec, name, mealType, calories, proteinG, carbsG, fatG)
        : [];
    result.push({
      key: `${mealPlan.meal_plan_uuid}-${idx}-${foodId || name}`,
      foodId,
      parentFoodId,
      isSplitTake,
      splitPartIndex,
      splitTotalParts,
      name,
      mealType,
      scheduledTime,
      quantity,
      calories,
      proteinG,
      carbsG,
      fatG,
      alternatives,
    });
  });
  return result;
}

function extractFallbackMacros(
  mealPlan?: MemberMealPlan | null,
  localCalorieOffset = 0,
) {
  const targetCalories = Math.max(
    0,
    Math.round(
      mealPlan?.total_target_kcal && mealPlan.total_target_kcal > 0
        ? mealPlan.total_target_kcal
        : mealPlan?.calories_per_day && mealPlan.calories_per_day > 0
          ? mealPlan.calories_per_day
          : 0,
    ),
  );
  const items = Array.isArray(mealPlan?.meals) ? mealPlan!.meals : [];
  let sumCal = 0;
  let sumProtein = 0;
  let sumCarbs = 0;
  let sumFat = 0;

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    sumCal += Number(rec.calories ?? rec.kcal ?? 0) || 0;
    sumProtein += Number(rec.protein_g ?? rec.protein ?? 0) || 0;
    sumCarbs += Number(rec.carbs_g ?? rec.carbs ?? 0) || 0;
    sumFat += Number(rec.fat_g ?? rec.fat ?? 0) || 0;
  }

  const isCompleted = mealPlan?.completion_status?.toLowerCase().includes("complete");
  const baseLoggedCal =
    typeof mealPlan?.food_logged_kcal === "number" && mealPlan.food_logged_kcal > 0
      ? mealPlan.food_logged_kcal
      : isCompleted
        ? Math.round(sumCal || targetCalories)
        : 0;

  const loggedCalories = Math.max(0, baseLoggedCal + localCalorieOffset);

  const proteinTarget =
    typeof mealPlan?.target_protein_g === "number" && mealPlan.target_protein_g > 0
      ? mealPlan.target_protein_g
      : targetCalories > 0
        ? Math.round((targetCalories * 0.30) / 4)
        : 0;
  const carbsTarget =
    typeof mealPlan?.target_carbs_g === "number" && mealPlan.target_carbs_g > 0
      ? mealPlan.target_carbs_g
      : targetCalories > 0
        ? Math.round((targetCalories * 0.40) / 4)
        : 0;
  const fatTarget =
    typeof mealPlan?.target_fat_g === "number" && mealPlan.target_fat_g > 0
      ? mealPlan.target_fat_g
      : targetCalories > 0
        ? Math.round((targetCalories * 0.30) / 9)
        : 0;

  const offsetProtein = Math.round((localCalorieOffset * 0.30) / 4);
  const offsetCarbs = Math.round((localCalorieOffset * 0.40) / 4);
  const offsetFat = Math.round((localCalorieOffset * 0.30) / 9);

  const proteinG = Math.max(0, (isCompleted ? Math.round(sumProtein) : 0) + offsetProtein);
  const carbsG = Math.max(0, (isCompleted ? Math.round(sumCarbs) : 0) + offsetCarbs);
  const fatG = Math.max(0, (isCompleted ? Math.round(sumFat) : 0) + offsetFat);

  return {
    loggedCalories,
    targetCalories,
    baseTargetCalories: mealPlan?.base_target_kcal ?? targetCalories,
    activeBurnCalories: mealPlan?.active_burn_kcal ?? 0,
    proteinG,
    proteinTarget,
    carbsG,
    carbsTarget,
    fatG,
    fatTarget,
  };
}

function badgeMetaForPlan(
  nutritionDay: MemberNutritionDaySummary | null,
  activePlan: MemberMealPlan | null,
): { label: string; tone: "success" | "info" | "accent" } | null {
  const source = nutritionDay?.meal_source ?? activePlan?.meal_source;
  if (!activePlan && !nutritionDay) return null;
  if (source === "none") {
    return { label: "No Active Plan", tone: "accent" };
  }
  if (source === "trainer" || (activePlan && activePlan.trainer_name && !activePlan.is_default_plan)) {
    return { label: "Assigned by Trainer", tone: "success" };
  }
  if (source === "default" || activePlan?.is_default_plan || nutritionDay?.is_default_plan) {
    return { label: "PulseFit Default", tone: "info" };
  }
  return { label: "Personal Plan", tone: "accent" };
}

export function MemberMealPlanScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberMealPlanScreenPresentation> | any;
}): React.ReactNode {
  const { width = 390, height = 844 } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberMealPlanStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;
  const MealPickerComponent =
    typeof FoodNutritionMealPicker === "function" ? FoodNutritionMealPicker : null;
  const FoodIconComp = typeof FoodIcon === "function" ? FoodIcon : null;
  const FlameIconSvg = typeof FlameSvg === "function" ? FlameSvg : null;
  const DumbbellIconSvg = typeof DumbbellSvg === "function" ? DumbbellSvg : null;

  const [localCalorieOffset, setLocalCalorieOffset] = useState(0);
  const [hydrationMl, setHydrationMl] = useState(0);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [swappedIndexByFood, setSwappedIndexByFood] = useState<Record<string, number>>({});
  const [removedFoodKeys, setRemovedFoodKeys] = useState<Record<string, boolean>>({});
  const [dismissedPlanIds, setDismissedPlanIds] = useState<Record<string, boolean>>({});
  const [completedPlanIds, setCompletedPlanIds] = useState<Record<string, boolean>>({});
  const [localCompletedFoodMap, setLocalCompletedFoodMap] = useState<Record<string, boolean>>({});
  const [completedMealsOpen, setCompletedMealsOpen] = useState(false);
  const [expandedFoodPlans, setExpandedFoodPlans] = useState<Record<string, boolean>>({});
  const [schedulePanelOpen, setSchedulePanelOpen] = useState(false);
  const [splittingFoodKey, setSplittingFoodKey] = useState<string | null>(null);
  const [splitPartsDraft, setSplitPartsDraft] = useState<number>(2);
  const [splitTimesDraft, setSplitTimesDraft] = useState<string[]>(["13:00", "16:30"]);
  const [wakeTimeDraft, setWakeTimeDraft] = useState<string>("07:00");
  const [sleepTimeDraft, setSleepTimeDraft] = useState<string>("22:30");
  const [mealTimeEdits, setMealTimeEdits] = useState<Record<string, string>>({});
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [selectedCatalogWorkoutKey, setSelectedCatalogWorkoutKey] = useState<string | null>(null);

  const isModelValid = model != null && typeof model === "object" && "kind" in model;
  const props = (isModelValid ? model.props : {}) as any;
  const query = props.query;
  const nutritionQuery = props.nutritionQuery;
  const nutritionDay: MemberNutritionDaySummary | null = props.nutritionDay ?? null;
  const defaultMealCatalog: DefaultMealCatalog | null = props.defaultMealCatalog ?? null;
  const generateWorkoutMeal = props.generateWorkoutMeal;
  const deleteMeal = props.deleteMeal;
  const deleteCompletedMeal = props.deleteCompletedMeal;
  const restoreDefaultMeal = props.restoreDefaultMeal;
  const removeDefaultFood: ((foodKey: string) => void) | undefined = props.removeDefaultFood;
  const restoreDefaultFoods: (() => void) | undefined = props.restoreDefaultFoods;
  const toggleFoodCompleted: ((foodKey: string, completed: boolean) => void) | undefined =
    props.toggleFoodCompleted;
  const deleteCompletedFood: ((foodKey: string) => void) | undefined =
    props.deleteCompletedFood;
  const splitFood: ((foodId: string, parts: number, times?: string[]) => void) | undefined =
    props.splitFood;
  const unsplitFood: ((parentFoodId: string) => void) | undefined = props.unsplitFood;
  const reminderSettings: NutritionReminderSettings | null =
    props.reminderSettings ?? nutritionDay?.reminder_settings ?? null;
  const updateReminderSettings = props.updateReminderSettings;
  const uploadReminderSound = props.uploadReminderSound;
  const deleteReminderSound = props.deleteReminderSound;
  const reminderEngine = props.reminderEngine;
  const dailySchedule: DailyScheduleSlot[] = nutritionDay?.daily_schedule ?? [];
  const selectedDate: string | undefined = props.selectedDate;
  const setSelectedDate: ((dateIso: string | undefined) => void) | undefined = props.setSelectedDate;
  const adjustWaterProp: ((deltaMl: number) => void) | undefined = props.adjustWater;
  const adjustCaloriesProp: ((deltaKcal: number) => void) | undefined = props.adjustCalories;
  const activeWorkoutLive = props.activeWorkoutLive;
  const completeMeal = props.completeMeal;
  const createMeal = props.createMeal;
  const setWaterMl = props.setWaterMl;
  const navigation = props.navigation;
  const profile = props.profile;
  const user = props.user;
  const unreadNotifications = props.unreadNotifications ?? [];
  const mealPlanTitle: string = props.mealPlanTitle ?? "";
  const setMealPlanTitle: ((v: string) => void) | undefined = props.setMealPlanTitle;
  const mealPlanCalories: string = props.mealPlanCalories ?? "";
  const setMealPlanCalories: ((v: string) => void) | undefined = props.setMealPlanCalories;
  const mealPlanFoods: string = props.mealPlanFoods ?? "";
  const setMealPlanFoods: ((v: string) => void) | undefined = props.setMealPlanFoods;
  const mealPlanValidation: string | null = props.mealPlanValidation ?? null;
  const submitMealPlan: (() => void) | undefined = props.submitMealPlan;
  const isComposerOpen: boolean = Boolean(props.isComposerOpen);
  const setComposerOpen: ((open: boolean | ((prev: boolean) => boolean)) => void) | undefined =
    props.setComposerOpen;

  const rawMeals: MemberMealPlan[] =
    (nutritionDay?.plans && nutritionDay.plans.length > 0 ? nutritionDay.plans : query?.data) ?? [];
  const meals: MemberMealPlan[] = rawMeals.filter(
    (plan) => !dismissedPlanIds[plan.meal_plan_uuid],
  );
  const activePlan =
    meals.find((m) => m.meal_plan_uuid === selectedPlanId) ?? meals[0] ?? null;
  const isDefaultDismissed =
    Boolean(nutritionDay?.default_plan_dismissed) ||
    (rawMeals.length > 0 && meals.length === 0);

  const serverWaterMl =
    typeof nutritionDay?.water_logged_ml === "number"
      ? nutritionDay.water_logged_ml
      : typeof (activePlan as any)?.water_intake_ml === "number"
        ? (activePlan as any).water_intake_ml
        : 0;

  useEffect(() => {
    if (!isModelValid) return;
    setHydrationMl(Math.max(0, serverWaterMl));
    setWaterMl?.(String(Math.max(0, serverWaterMl)));
  }, [isModelValid, nutritionDay?.date, activePlan?.meal_plan_uuid, serverWaterMl]);

  useEffect(() => {
    if (!isModelValid) return;
    setLocalCalorieOffset(0);
    setSelectedPlanId(null);
    setSwappedIndexByFood({});
    setRemovedFoodKeys({});
    setDismissedPlanIds({});
    setCompletedPlanIds({});
    setLocalCompletedFoodMap({});
    setCompletedMealsOpen(false);
    setExpandedFoodPlans({});
    setSplittingFoodKey(null);
  }, [isModelValid, nutritionDay?.date, selectedDate]);

  useEffect(() => {
    if (!isModelValid) return;
    if (reminderSettings?.wake_time) setWakeTimeDraft(reminderSettings.wake_time);
    if (reminderSettings?.sleep_time) setSleepTimeDraft(reminderSettings.sleep_time);
  }, [isModelValid, reminderSettings?.wake_time, reminderSettings?.sleep_time]);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const fallbackMacros = extractFallbackMacros(activePlan, localCalorieOffset);
  const macros = nutritionDay
    ? {
        loggedCalories: Math.max(0, nutritionDay.food_logged_kcal + localCalorieOffset),
        targetCalories: nutritionDay.total_target_kcal,
        baseTargetCalories: nutritionDay.base_target_kcal,
        activeBurnCalories: nutritionDay.active_burn_kcal,
        effectiveBurnCalories: nutritionDay.effective_burn_kcal,
        proteinG: Math.max(0, nutritionDay.logged_protein_g),
        proteinTarget: nutritionDay.target_protein_g,
        carbsG: Math.max(0, nutritionDay.logged_carbs_g),
        carbsTarget: nutritionDay.target_carbs_g,
        fatG: Math.max(0, nutritionDay.logged_fat_g),
        fatTarget: nutritionDay.target_fat_g,
        macroTargetLocked: nutritionDay.macro_target_locked,
      }
    : {
        ...fallbackMacros,
        effectiveBurnCalories: fallbackMacros.activeBurnCalories,
        macroTargetLocked: Boolean(activePlan?.macro_target_locked),
      };

  const waterTargetMl =
    nutritionDay?.water_target_ml && nutritionDay.water_target_ml >= 500
      ? nutritionDay.water_target_ml
      : activePlan?.water_target_ml && activePlan.water_target_ml >= 500
        ? activePlan.water_target_ml
        : 3000;
  const waterLiters = (hydrationMl / 1000).toFixed(2);
  const waterTargetLiters = (waterTargetMl / 1000).toFixed(1);
  const glassesCount = Math.round(hydrationMl / 250);
  const glassesTarget = Math.max(1, Math.round(waterTargetMl / 250));
  const hydrationPercent = Math.round(safePercent(hydrationMl, waterTargetMl));

  const handleWaterDelta = (deltaMl: number) => {
    setHydrationMl((prev) => {
      const next = Math.max(0, Math.min(10000, prev + deltaMl));
      setWaterMl?.(String(next));
      return next;
    });
    adjustWaterProp?.(deltaMl);
  };

  const handleCalorieDelta = (deltaKcal: number) => {
    if (adjustCaloriesProp) {
      adjustCaloriesProp(deltaKcal);
    } else {
      setLocalCalorieOffset((prev) => Math.max(-fallbackMacros.loggedCalories, prev + deltaKcal));
    }
  };

  const cycleFoodAlternative = (foodKey: string, altCount: number) => {
    if (altCount <= 0) return;
    setSwappedIndexByFood((prev) => {
      const current = prev[foodKey] ?? 0;
      return { ...prev, [foodKey]: (current + 1) % (altCount + 1) };
    });
  };

  const handleDeletePlan = (plan: MemberMealPlan) => {
    setDismissedPlanIds((prev) => ({ ...prev, [plan.meal_plan_uuid]: true }));
    deleteMeal?.mutate?.({
      mealPlanUuid: plan.meal_plan_uuid,
      ...(activeTargetDate ? { targetDate: activeTargetDate } : {}),
    });
  };

  const handleRestoreDefaultPlan = () => {
    setDismissedPlanIds({});
    setRemovedFoodKeys({});
    restoreDefaultMeal?.mutate?.(activeTargetDate);
  };

  const handleDeleteFood = (food: MealFoodDetail, isDefaultMeal: boolean) => {
    setRemovedFoodKeys((prev) => ({ ...prev, [food.key]: true }));
    if (isDefaultMeal && removeDefaultFood) {
      removeDefaultFood(food.foodId || food.name);
    }
  };

  const handleRestoreRemovedFoods = (isDefaultMeal: boolean) => {
    setRemovedFoodKeys({});
    if (isDefaultMeal && restoreDefaultFoods) {
      restoreDefaultFoods();
    }
  };

  const serverCompletedFoodSet = new Set(
    (nutritionDay?.completed_food_ids ?? []).map((x) => String(x).trim().toLowerCase()),
  );

  const isFoodDone = (food: MealFoodDetail): boolean => {
    if (food.key in localCompletedFoodMap) return Boolean(localCompletedFoodMap[food.key]);
    const idLower = food.foodId.trim().toLowerCase();
    const nameLower = food.name.trim().toLowerCase();
    if (food.isSplitTake) {
      return Boolean(idLower) && serverCompletedFoodSet.has(idLower);
    }
    return (Boolean(idLower) && serverCompletedFoodSet.has(idLower)) || serverCompletedFoodSet.has(nameLower);
  };

  const openFoodSplitter = (food: MealFoodDetail) => {
    if (splittingFoodKey === food.key) {
      setSplittingFoodKey(null);
      return;
    }
    setSplittingFoodKey(food.key);
    setSplitPartsDraft(2);
    setSplitTimesDraft(computeDefaultTakeTimes(food.scheduledTime || "12:00", 2));
  };

  const handleSelectSplitParts = (baseTime: string, parts: number) => {
    setSplitPartsDraft(parts);
    setSplitTimesDraft(computeDefaultTakeTimes(baseTime || "12:00", parts));
  };

  const handleApplyFoodSplit = (food: MealFoodDetail) => {
    splitFood?.(food.foodId || food.name, splitPartsDraft, splitTimesDraft);
    setSplittingFoodKey(null);
  };

  const effectiveReminderSettings: NutritionReminderSettings = reminderSettings ?? {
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

  const saveReminderPatch = (patch: Partial<NutritionReminderSettings>) => {
    updateReminderSettings?.mutate?.(patch);
  };

  const handleSaveScheduleTimes = () => {
    const mergedOverrides = {
      ...(effectiveReminderSettings.meal_time_overrides || {}),
      ...mealTimeEdits,
    };
    saveReminderPatch({
      wake_time: wakeTimeDraft.trim() || "07:00",
      sleep_time: sleepTimeDraft.trim() || "22:30",
      meal_time_overrides: mergedOverrides,
    });
    setMealTimeEdits({});
  };

  const handleToggleFoodDone = (food: MealFoodDetail, nextDone: boolean) => {
    setLocalCompletedFoodMap((prev) => ({ ...prev, [food.key]: nextDone }));
    toggleFoodCompleted?.(food.foodId || food.name, nextDone);
  };

  const handleCompletePlan = (meal: MemberMealPlan) => {
    setCompletedPlanIds((prev) => ({ ...prev, [meal.meal_plan_uuid]: true }));
    completeMeal?.mutate?.({
      mealPlanUuid: meal.meal_plan_uuid,
      waterMl: hydrationMl,
      ...(activeTargetDate ? { targetDate: activeTargetDate } : {}),
    });
  };

  const handleDeleteCompletedFood = (food: MealFoodDetail) => {
    setLocalCompletedFoodMap((prev) => ({ ...prev, [food.key]: false }));
    setRemovedFoodKeys((prev) => ({ ...prev, [food.key]: true }));
    deleteCompletedFood?.(food.foodId || food.name);
  };

  const handleDeleteCompletedPlan = (plan: MemberMealPlan) => {
    setCompletedPlanIds((prev) => ({ ...prev, [plan.meal_plan_uuid]: false }));
    setDismissedPlanIds((prev) => ({ ...prev, [plan.meal_plan_uuid]: true }));
    deleteCompletedMeal?.mutate?.({
      mealPlanUuid: plan.meal_plan_uuid,
      ...(activeTargetDate ? { targetDate: activeTargetDate } : {}),
    });
  };

  const isPlanDone = (meal: MemberMealPlan): boolean =>
    Boolean(meal.completion_status?.toLowerCase().includes("complete")) ||
    Boolean(completedPlanIds[meal.meal_plan_uuid]);

  const assignedPlans = meals.filter((m) => !isPlanDone(m));
  const completedPlans = meals.filter((m) => isPlanDone(m));
  const activeAssignedPlan =
    assignedPlans.find((m) => m.meal_plan_uuid === selectedPlanId) ?? assignedPlans[0] ?? null;

  const getWorkoutBasisLabel = (meal: MemberMealPlan, isDefaultMeal: boolean, isTrainerMeal: boolean): string | null => {
    const workoutLabel =
      (meal.matched_workout_title || nutritionDay?.matched_workout_title || "").trim();
    if (isDefaultMeal) {
      if (nutritionDay?.is_rest_day) return "Based on: Rest & Recovery";
      return workoutLabel ? `Based on: ${workoutLabel}` : "Based on: Daily Workout";
    }
    if (isTrainerMeal) {
      const byTrainer = meal.trainer_name?.trim() ? `Assigned by ${meal.trainer_name.trim()}` : "Trainer Assigned";
      return workoutLabel ? `${byTrainer} · ${workoutLabel}` : byTrainer;
    }
    return workoutLabel ? `For: ${workoutLabel}` : null;
  };

  const completedIndividualMeals: Array<{
    food: MealFoodDetail;
    plan: MemberMealPlan;
    workoutBasis: string | null;
    displayName: string;
    displayQty: string;
    displayKcal: number;
    displayP: number;
    displayC: number;
    displayF: number;
  }> = [];

  assignedPlans.forEach((plan) => {
    const isDefaultMeal = Boolean(plan.is_default_plan || plan.meal_source === "default");
    const isTrainerMeal =
      !isDefaultMeal && (plan.meal_source === "trainer" || Boolean(plan.trainer_name));
    const workoutBasis = getWorkoutBasisLabel(plan, isDefaultMeal, isTrainerMeal);
    extractMealFoods(plan)
      .filter((f) => !removedFoodKeys[f.key] && isFoodDone(f))
      .forEach((food) => {
        const swapIdx = swappedIndexByFood[food.key] ?? 0;
        const activeAlt =
          swapIdx > 0 && food.alternatives[swapIdx - 1]
            ? food.alternatives[swapIdx - 1]
            : null;
        completedIndividualMeals.push({
          food,
          plan,
          workoutBasis,
          displayName: activeAlt ? activeAlt.foodName : food.name,
          displayQty: activeAlt ? activeAlt.quantity : food.quantity,
          displayKcal: activeAlt ? activeAlt.calories : food.calories,
          displayP: activeAlt ? activeAlt.proteinG : food.proteinG,
          displayC: activeAlt ? activeAlt.carbsG : food.carbsG,
          displayF: activeAlt ? activeAlt.fatG : food.fatG,
        });
      });
  });

  const totalCompletedSectionCount = completedPlans.length + completedIndividualMeals.length;

  const weeklySchedule: MemberNutritionDaySlot[] = nutritionDay?.weekly_schedule ?? [];
  const heroBadge = badgeMetaForPlan(nutritionDay, activePlan);
  const matchedWorkoutTitle =
    nutritionDay?.matched_workout_title ?? activePlan?.matched_workout_title ?? null;
  const isRestDay = Boolean(nutritionDay?.is_rest_day);
  const activeTargetDate = nutritionDay?.date ?? selectedDate;

  const displayName = profile?.member_name ?? user?.full_name ?? "Member";
  const userInitials = getInitials(displayName, "GR");
  const unreadCount = Array.isArray(unreadNotifications) ? unreadNotifications.length : 0;

  const isLoading = Boolean((query?.isLoading || nutritionQuery?.isLoading) && meals.length === 0);
  const isRefetching = Boolean(query?.isRefetching || nutritionQuery?.isRefetching);

  const handleRefresh = () => {
    void query?.refetch?.();
    void nutritionQuery?.refetch?.();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.contentContainer,
          {
            paddingHorizontal: vp.horizontalPadding,
            paddingBottom: vp.safeBottomPadding + 116,
            gap: vp.gridGap + 2,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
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
            <Text style={styles.topKicker} numberOfLines={1}>
              MACRONUTRIENTS & HYDRATION
            </Text>
          </View>
          <View style={styles.topHeaderActions}>
            {setComposerOpen ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create personal meal plan"
                onPress={() => setComposerOpen((open) => !open)}
                style={styles.addPlanHeaderBtn}
              >
                <Ionicons name={isComposerOpen ? "close" : "add"} size={15} color={palette.accent} />
                <Text style={styles.addPlanHeaderBtnText}>{isComposerOpen ? "Close" : "Custom"}</Text>
              </Pressable>
            ) : null}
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

        {/* Hero Row */}
        <View style={styles.heroRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.heroKicker} numberOfLines={1}>
              {nutritionDay
                ? `MACROS & WATER • ${nutritionDay.day_name.toUpperCase()}, ${nutritionDay.date_label.toUpperCase()}`
                : "MACROS & WATER"}
            </Text>
            <Text
              style={[styles.heroTitle, { fontSize: vp.heroTitleSize }]}
              numberOfLines={1}
            >
              Nutrition
            </Text>
          </View>
          {heroBadge ? (
            <View
              style={[
                styles.heroBadge,
                heroBadge.tone === "success"
                  ? styles.heroBadgeSuccess
                  : heroBadge.tone === "info"
                    ? styles.heroBadgeInfo
                    : styles.heroBadgeAccent,
              ]}
            >
              <Text
                style={[
                  styles.heroBadgeText,
                  heroBadge.tone === "success"
                    ? styles.heroBadgeTextSuccess
                    : heroBadge.tone === "info"
                      ? styles.heroBadgeTextInfo
                      : styles.heroBadgeTextAccent,
                ]}
              >
                {heroBadge.label}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Compact 1-Line Workout Match Pill */}
        {activeWorkoutLive?.active || matchedWorkoutTitle ? (
          <View style={styles.workoutPillRow}>
            {DumbbellIconSvg ? (
              <DumbbellIconSvg size={15} color={activeWorkoutLive?.active ? "#34C759" : palette.accent} />
            ) : (
              <Ionicons
                name={isRestDay ? "moon-outline" : "barbell-outline"}
                size={15}
                color={activeWorkoutLive?.active ? "#34C759" : palette.accent}
              />
            )}
            <Text style={styles.workoutPillText} numberOfLines={1}>
              {activeWorkoutLive?.active && (!nutritionDay || nutritionDay.is_today)
                ? `Active: ${activeWorkoutLive.workoutName}`
                : isRestDay
                  ? "Rest & Recovery Day"
                  : `Matched to ${matchedWorkoutTitle}`}
            </Text>
            {macros.effectiveBurnCalories > 0 ? (
              <View style={styles.workoutBonusChip}>
                <Text style={styles.workoutBonusText}>{`+${macros.effectiveBurnCalories} kcal`}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Compact Date-Wise 7-Day Strip */}
        {weeklySchedule.length > 0 && setSelectedDate ? (
          <View style={styles.weekStripCard}>
            <View style={styles.weekStripHeader}>
              <View style={styles.inlineIconRow}>
                <Ionicons name="calendar-outline" size={13} color={palette.textSecondary} />
                <Text style={styles.cardSectionKicker}>DATE-WISE PLAN</Text>
              </View>
              {nutritionDay && !nutritionDay.is_today ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Jump to today"
                  onPress={() => setSelectedDate(undefined)}
                  style={styles.todayChip}
                >
                  <Text style={styles.todayChipText}>Today</Text>
                </Pressable>
              ) : null}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.weekStripRow}
            >
              {weeklySchedule.map((slot) => {
                const isSelected = slot.is_selected;
                const dayNum = slot.date.slice(8, 10);
                return (
                  <Pressable
                    key={slot.date}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${slot.day} ${slot.date_label}`}
                    onPress={() => setSelectedDate(slot.is_today ? undefined : slot.date)}
                    style={[
                      styles.dayPill,
                      isSelected && styles.dayPillSelected,
                    ]}
                  >
                    <Text style={[styles.dayPillShort, isSelected && styles.dayPillTextSelected]}>
                      {slot.short_day}
                    </Text>
                    <Text style={[styles.dayPillDate, isSelected && styles.dayPillTextSelected]}>
                      {dayNum}
                    </Text>
                    <View
                      style={[
                        styles.dayPillDot,
                        slot.completed
                          ? { backgroundColor: palette.success }
                          : slot.meal_source === "trainer"
                            ? { backgroundColor: palette.accent }
                            : slot.is_rest_day
                              ? { backgroundColor: palette.textSecondary }
                              : { backgroundColor: palette.link },
                      ]}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Personal Meal Plan Composer (when open) */}
        {isComposerOpen && setMealPlanTitle && setMealPlanCalories && submitMealPlan ? (
          <View style={styles.composerCard}>
            <Text style={styles.composerTitle}>Create Personal Meal Plan</Text>
            <TextInput
              value={mealPlanTitle}
              onChangeText={setMealPlanTitle}
              placeholder="Plan name"
              placeholderTextColor={palette.textSecondary}
              style={styles.composerInput}
            />
            <TextInput
              value={mealPlanCalories}
              onChangeText={setMealPlanCalories}
              placeholder="Daily calories (e.g. 2200)"
              placeholderTextColor={palette.textSecondary}
              keyboardType="numeric"
              style={styles.composerInput}
            />
            {MealPickerComponent && setMealPlanFoods ? (
              <MealPickerComponent
                simpleFoods
                targetCalories={Number(mealPlanCalories) || 2000}
                value={mealPlanFoods}
                onChange={setMealPlanFoods}
              />
            ) : null}
            <NoticeBanner
              message={
                mealPlanValidation ??
                (createMeal?.error
                  ? getApiErrorMessage(createMeal.error)
                  : createMeal?.data
                    ? "Meal plan created."
                    : null)
              }
              tone={mealPlanValidation || createMeal?.error ? "error" : "success"}
            />
            <PrimaryButton
              title="Save meal plan"
              icon="add-circle-outline"
              loading={Boolean(createMeal?.isPending)}
              onPress={submitMealPlan}
            />
          </View>
        ) : null}

        {/* Card 1: DAILY CALORIE TARGET */}
        <View style={[styles.calorieCard, { padding: vp.cardPadding }]}>
          <View style={styles.calorieTopRow}>
            <View style={styles.calorieLeftCol}>
              <View style={styles.inlineIconRow}>
                {FlameIconSvg ? (
                  <FlameIconSvg size={13} color={MACRO_COLORS.protein} />
                ) : (
                  <Ionicons name="flame" size={13} color={MACRO_COLORS.protein} />
                )}
                <Text style={styles.cardSectionKicker}>DAILY CALORIE TARGET</Text>
              </View>
              <Text style={styles.calorieBigLine}>
                <Text style={styles.calorieBigValue}>
                  {macros.loggedCalories.toLocaleString("en-US")}
                </Text>
                <Text style={styles.calorieTargetUnit}>
                  {` / ${macros.targetCalories.toLocaleString("en-US")} kcal`}
                </Text>
              </Text>
            </View>

            <View style={styles.calorieBtnRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Subtract 100 kilocalories"
                onPress={() => handleCalorieDelta(-100)}
                style={styles.calMinusBtn}
              >
                <Text style={styles.calMinusBtnText}>-100</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add 100 kilocalories"
                onPress={() => handleCalorieDelta(100)}
                style={styles.addCalorieBtn}
              >
                <Text style={styles.addCalorieBtnText}>+100 kcal</Text>
              </Pressable>
            </View>
          </View>

          {/* 3 Macro Sub-Cards */}
          <View style={styles.macrosRow}>
            <View style={[styles.macroBox, styles.macroBoxProtein]}>
              <Text style={[styles.macroTitle, { color: MACRO_COLORS.protein }]}>PROTEIN</Text>
              <Text style={styles.macroValueLine}>
                <Text style={styles.macroValueStrong}>{`${macros.proteinG}g`}</Text>
                <Text style={styles.macroValueUnit}>{` / ${macros.proteinTarget}g`}</Text>
              </Text>
              <View style={styles.macroBarTrack}>
                <View
                  style={[
                    styles.macroBarFill,
                    {
                      width: `${safePercent(macros.proteinG, macros.proteinTarget)}%`,
                      backgroundColor: MACRO_COLORS.protein,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.macroBox, styles.macroBoxCarbs]}>
              <Text style={[styles.macroTitle, { color: MACRO_COLORS.carbs }]}>CARBS</Text>
              <Text style={styles.macroValueLine}>
                <Text style={styles.macroValueStrong}>{`${macros.carbsG}g`}</Text>
                <Text style={styles.macroValueUnit}>{` / ${macros.carbsTarget}g`}</Text>
              </Text>
              <View style={styles.macroBarTrack}>
                <View
                  style={[
                    styles.macroBarFill,
                    {
                      width: `${safePercent(macros.carbsG, macros.carbsTarget)}%`,
                      backgroundColor: MACRO_COLORS.carbs,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.macroBox, styles.macroBoxFats]}>
              <Text style={[styles.macroTitle, { color: MACRO_COLORS.fat }]}>FATS</Text>
              <Text style={styles.macroValueLine}>
                <Text style={styles.macroValueStrong}>{`${macros.fatG}g`}</Text>
                <Text style={styles.macroValueUnit}>{` / ${macros.fatTarget}g`}</Text>
              </Text>
              <View style={styles.macroBarTrack}>
                <View
                  style={[
                    styles.macroBarFill,
                    {
                      width: `${safePercent(macros.fatG, macros.fatTarget)}%`,
                      backgroundColor: MACRO_COLORS.fat,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Card 2: HYDRATION TARGET */}
        <View style={styles.hydrationCard}>
          <View style={styles.hydrationHeaderRow}>
            <View style={styles.hydrationLeftRow}>
              <View style={styles.waterIconCircle}>
                <Ionicons name="water" size={18} color="#007AFF" />
              </View>
              <View style={styles.hydrationTextCol}>
                <Text style={styles.cardSectionKicker}>HYDRATION TARGET</Text>
                <Text style={styles.hydrationValueLine}>
                  <Text style={styles.hydrationValueStrong}>
                    {`${waterLiters} / ${waterTargetLiters} L `}
                  </Text>
                  <Text style={styles.hydrationGlassesText}>
                    {`(${glassesCount}/${glassesTarget} Glasses)`}
                  </Text>
                </Text>
              </View>
            </View>

            <View style={styles.hydrationPercentPill}>
              <Text style={styles.hydrationPercentText}>{`${hydrationPercent}%`}</Text>
            </View>
          </View>

          <View style={styles.hydrationBarTrack}>
            <LinearGradient
              colors={["#007AFF", "#007AFF"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[
                styles.hydrationBarFill,
                { width: `${hydrationPercent}%` },
              ]}
            />
          </View>

          <View style={styles.hydrationButtonsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Subtract 250 ml Glass"
              onPress={() => handleWaterDelta(-250)}
              style={styles.waterMinusBtn}
            >
              <Text style={styles.waterMinusBtnText}>-250 ml</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add 250 ml Glass"
              onPress={() => handleWaterDelta(250)}
              style={styles.waterAddBtn}
            >
              <Text style={styles.waterAddBtnText}>+250 ml (Glass)</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add 500 ml Bottle"
              onPress={() => handleWaterDelta(500)}
              style={styles.waterAddBtn}
            >
              <Text style={styles.waterAddBtnText}>+500 ml (Bottle)</Text>
            </Pressable>
          </View>
        </View>

        {/* Active In-App Notification Toast (Notification-Only Mode) */}
        {reminderEngine?.activeNotice ? (
          <View style={styles.reminderToastCard}>
            <View style={styles.reminderToastIcon}>
              <Ionicons
                name={reminderEngine.activeNotice.kind === "water" ? "water" : "notifications"}
                size={18}
                color={palette.link}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.reminderToastTitle} numberOfLines={1}>
                {`${reminderEngine.activeNotice.title} (${reminderEngine.activeNotice.time})`}
              </Text>
              <Text style={styles.reminderToastSub} numberOfLines={1}>
                {reminderEngine.activeNotice.subtitle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Complete reminded intake"
              onPress={() => reminderEngine.completeActiveAlarm?.()}
              style={styles.doneFoodPillBtn}
            >
              <Text style={styles.doneFoodPillText}>
                {reminderEngine.activeNotice.kind === "water"
                  ? `+${reminderEngine.activeNotice.water_ml || 250}ml`
                  : "Done"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss reminder notification"
              onPress={() => reminderEngine.dismissActiveNotice?.()}
              style={styles.toastCloseBtn}
            >
              <Ionicons name="close" size={16} color={palette.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {/* Collapsible DAILY SCHEDULE & REMINDERS Card (Alarm vs Notification + Sound Upload + Full Timeline) */}
        {updateReminderSettings || dailySchedule.length > 0 || reminderSettings ? (
          <View style={styles.scheduleCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                schedulePanelOpen
                  ? "Hide daily schedule and reminders"
                  : "Show daily schedule and reminders"
              }
              onPress={() => setSchedulePanelOpen((prev) => !prev)}
              style={styles.scheduleToggleHeader}
            >
              <View style={styles.scheduleHeaderLeft}>
                <View style={styles.scheduleIconCircle}>
                  <Ionicons name="alarm-outline" size={17} color={palette.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.scheduleHeaderTitle}>Daily Schedule &amp; Reminders</Text>
                  <Text style={styles.scheduleHeaderSub} numberOfLines={1}>
                    {effectiveReminderSettings.enabled
                      ? `Meals: ${effectiveReminderSettings.meal_reminder_mode === "alarm" ? "Alarm" : "Notification"} · Water: ${effectiveReminderSettings.water_reminder_mode === "alarm" ? "Alarm" : "Notification"}`
                      : "Reminders paused"}
                  </Text>
                </View>
              </View>
              <View style={styles.scheduleTogglePill}>
                <Text style={styles.scheduleTogglePillText}>
                  {schedulePanelOpen ? "Hide" : "Set Times"}
                </Text>
                <Ionicons
                  name={schedulePanelOpen ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={palette.accent}
                />
              </View>
            </Pressable>

            {schedulePanelOpen ? (
              <View style={styles.scheduleBody}>
                {/* Master Enable + Meal & Water Mode Selectors (Alarm vs Notification Only) */}
                <View style={styles.reminderModeRow}>
                  <Text style={styles.reminderFieldLabel}>Daily Reminders</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Toggle daily reminders"
                    onPress={() => saveReminderPatch({ enabled: !effectiveReminderSettings.enabled })}
                    style={[
                      styles.modePill,
                      effectiveReminderSettings.enabled && styles.modePillSuccess,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        effectiveReminderSettings.enabled && styles.modePillTextSuccess,
                      ]}
                    >
                      {effectiveReminderSettings.enabled ? "Active" : "Paused"}
                    </Text>
                  </Pressable>
                </View>

                {/* Meal Reminder Mode: Alarm vs Notification Only */}
                <View style={styles.reminderModeRow}>
                  <View style={styles.inlineIconRow}>
                    <Ionicons name="restaurant-outline" size={14} color={palette.accent} />
                    <Text style={styles.reminderFieldLabel}>Meal Alert</Text>
                  </View>
                  <View style={styles.modeSegmentedRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Set meal reminders to Alarm"
                      onPress={() =>
                        saveReminderPatch({
                          meal_reminders_enabled: true,
                          meal_reminder_mode: "alarm",
                        })
                      }
                      style={[
                        styles.modePill,
                        effectiveReminderSettings.meal_reminder_mode === "alarm" &&
                          styles.modePillAccent,
                      ]}
                    >
                      <Ionicons
                        name="alarm-outline"
                        size={12}
                        color={
                          effectiveReminderSettings.meal_reminder_mode === "alarm"
                            ? palette.white
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.modePillText,
                          effectiveReminderSettings.meal_reminder_mode === "alarm" &&
                            styles.modePillTextActive,
                        ]}
                      >
                        Alarm
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Set meal reminders to Notification only"
                      onPress={() =>
                        saveReminderPatch({
                          meal_reminders_enabled: true,
                          meal_reminder_mode: "notification",
                        })
                      }
                      style={[
                        styles.modePill,
                        effectiveReminderSettings.meal_reminder_mode === "notification" &&
                          styles.modePillLink,
                      ]}
                    >
                      <Ionicons
                        name="notifications-outline"
                        size={12}
                        color={
                          effectiveReminderSettings.meal_reminder_mode === "notification"
                            ? palette.white
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.modePillText,
                          effectiveReminderSettings.meal_reminder_mode === "notification" &&
                            styles.modePillTextActive,
                        ]}
                      >
                        Notification
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Water Reminder Mode: Alarm vs Notification Only */}
                <View style={styles.reminderModeRow}>
                  <View style={styles.inlineIconRow}>
                    <Ionicons name="water-outline" size={14} color={palette.link} />
                    <Text style={styles.reminderFieldLabel}>Water Alert</Text>
                  </View>
                  <View style={styles.modeSegmentedRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Set water reminders to Alarm"
                      onPress={() =>
                        saveReminderPatch({
                          water_reminders_enabled: true,
                          water_reminder_mode: "alarm",
                        })
                      }
                      style={[
                        styles.modePill,
                        effectiveReminderSettings.water_reminder_mode === "alarm" &&
                          styles.modePillAccent,
                      ]}
                    >
                      <Ionicons
                        name="alarm-outline"
                        size={12}
                        color={
                          effectiveReminderSettings.water_reminder_mode === "alarm"
                            ? palette.white
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.modePillText,
                          effectiveReminderSettings.water_reminder_mode === "alarm" &&
                            styles.modePillTextActive,
                        ]}
                      >
                        Alarm
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Set water reminders to Notification only"
                      onPress={() =>
                        saveReminderPatch({
                          water_reminders_enabled: true,
                          water_reminder_mode: "notification",
                        })
                      }
                      style={[
                        styles.modePill,
                        effectiveReminderSettings.water_reminder_mode === "notification" &&
                          styles.modePillLink,
                      ]}
                    >
                      <Ionicons
                        name="notifications-outline"
                        size={12}
                        color={
                          effectiveReminderSettings.water_reminder_mode === "notification"
                            ? palette.white
                            : palette.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.modePillText,
                          effectiveReminderSettings.water_reminder_mode === "notification" &&
                            styles.modePillTextActive,
                        ]}
                      >
                        Notification
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {/* Alarm Sound Selection + Upload Custom Sound */}
                <View style={styles.soundBlock}>
                  <View style={styles.reminderModeRow}>
                    <Text style={styles.reminderFieldLabel}>Alarm Sound</Text>
                    <View style={styles.modeSegmentedRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Upload custom alarm sound"
                        disabled={Boolean(uploadReminderSound?.isPending)}
                        onPress={() => void reminderEngine?.pickAndUploadSound?.()}
                        style={styles.uploadSoundBtn}
                      >
                        <Ionicons name="cloud-upload-outline" size={13} color={palette.link} />
                        <Text style={styles.uploadSoundBtnText}>
                          {uploadReminderSound?.isPending ? "Uploading..." : "Upload Sound"}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Test alarm sound"
                        onPress={() => void reminderEngine?.previewAlarmSound?.()}
                        style={styles.modePill}
                      >
                        <Ionicons name="volume-high-outline" size={13} color={palette.textPrimary} />
                        <Text style={styles.modePillText}>Test</Text>
                      </Pressable>
                    </View>
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.toneChipsRow}
                  >
                    {ALARM_TONE_CHIPS.map((tone) => {
                      const active = effectiveReminderSettings.alarm_tone === tone.key;
                      return (
                        <Pressable
                          key={tone.key}
                          accessibilityRole="button"
                          accessibilityLabel={`Select ${tone.label} tone`}
                          onPress={() => {
                            saveReminderPatch({ alarm_tone: tone.key });
                            void reminderEngine?.previewAlarmSound?.(tone.key);
                          }}
                          style={[styles.toneChip, active && styles.toneChipActive]}
                        >
                          <Text style={[styles.toneChipText, active && styles.toneChipTextActive]}>
                            {tone.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {effectiveReminderSettings.custom_sound_id ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Select custom uploaded alarm sound"
                        onPress={() => {
                          saveReminderPatch({ alarm_tone: "custom" });
                          void reminderEngine?.previewAlarmSound?.("custom");
                        }}
                        style={[
                          styles.toneChip,
                          effectiveReminderSettings.alarm_tone === "custom" && styles.toneChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.toneChipText,
                            effectiveReminderSettings.alarm_tone === "custom" &&
                              styles.toneChipTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {`Custom: ${effectiveReminderSettings.custom_sound_name || "Audio"}`}
                        </Text>
                      </Pressable>
                    ) : null}
                  </ScrollView>

                  {effectiveReminderSettings.custom_sound_id ? (
                    <View style={styles.customSoundRow}>
                      <Ionicons name="musical-notes-outline" size={13} color={palette.success} />
                      <Text style={styles.customSoundName} numberOfLines={1}>
                        {effectiveReminderSettings.custom_sound_name || "Custom sound active"}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove custom alarm sound"
                        onPress={() => deleteReminderSound?.mutate?.()}
                        style={styles.deleteCompletedBtn}
                      >
                        <Text style={styles.deleteCompletedBtnText}>Remove</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {reminderEngine?.soundUploadError ? (
                    <Text style={styles.soundErrorText}>{reminderEngine.soundUploadError}</Text>
                  ) : null}

                  {/* Quick Test Alarm / Notification buttons */}
                  <View style={styles.testButtonsRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Test meal reminder"
                      onPress={() => reminderEngine?.triggerTestReminder?.("meal")}
                      style={styles.testTriggerBtn}
                    >
                      <Ionicons name="restaurant-outline" size={12} color={palette.accent} />
                      <Text style={styles.testTriggerBtnText}>Test Meal Alert</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Test water reminder"
                      onPress={() => reminderEngine?.triggerTestReminder?.("water")}
                      style={styles.testTriggerBtn}
                    >
                      <Ionicons name="water-outline" size={12} color={palette.link} />
                      <Text style={styles.testTriggerBtnText}>Test Water Alert</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Wake / Sleep Window & Water Pace */}
                <View style={styles.wakeSleepRow}>
                  <View style={styles.timeInputCol}>
                    <Text style={styles.timeInputLabel}>Wake Time</Text>
                    <TextInput
                      value={wakeTimeDraft}
                      onChangeText={setWakeTimeDraft}
                      placeholder="07:00"
                      placeholderTextColor={palette.textSecondary}
                      style={styles.timeFieldInput}
                    />
                  </View>
                  <View style={styles.timeInputCol}>
                    <Text style={styles.timeInputLabel}>Sleep Time</Text>
                    <TextInput
                      value={sleepTimeDraft}
                      onChangeText={setSleepTimeDraft}
                      placeholder="22:30"
                      placeholderTextColor={palette.textSecondary}
                      style={styles.timeFieldInput}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save daily reminder schedule"
                    disabled={Boolean(updateReminderSettings?.isPending)}
                    onPress={handleSaveScheduleTimes}
                    style={styles.saveScheduleBtn}
                  >
                    <Text style={styles.saveScheduleBtnText}>
                      {updateReminderSettings?.isPending ? "Saving..." : "Save"}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.waterIntervalRow}>
                  <Text style={styles.timeInputLabel}>Water Pace:</Text>
                  {[60, 90, 120, 180].map((mins) => {
                    const active = effectiveReminderSettings.water_interval_minutes === mins;
                    return (
                      <Pressable
                        key={mins}
                        accessibilityRole="button"
                        accessibilityLabel={`Water reminder every ${mins} minutes`}
                        onPress={() => saveReminderPatch({ water_interval_minutes: mins })}
                        style={[styles.intervalChip, active && styles.intervalChipActive]}
                      >
                        <Text
                          style={[
                            styles.intervalChipText,
                            active && styles.intervalChipTextActive,
                          ]}
                        >
                          {mins === 60 ? "1h" : mins === 90 ? "1.5h" : mins === 120 ? "2h" : "3h"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Full Chronological Daily Meal & Water Completion Timeline */}
                {dailySchedule.length > 0 ? (
                  <View style={styles.timelineWrap}>
                    <Text style={styles.timelineTitle}>
                      {`Today's Full Completion Schedule (${dailySchedule.filter((s) => s.status === "completed").length}/${dailySchedule.length} done)`}
                    </Text>
                    {dailySchedule.map((slot) => {
                      const isDoneSlot = slot.status === "completed";
                      const isMissed = slot.status === "missed";
                      const isDue = slot.status === "due";
                      const editableKey = slot.food_id || "";
                      const timeVal =
                        slot.kind === "meal" && editableKey in mealTimeEdits
                          ? mealTimeEdits[editableKey]
                          : slot.time;
                      return (
                        <View key={slot.slot_id} style={styles.timelineRow}>
                          {slot.kind === "meal" && editableKey ? (
                            <TextInput
                              value={timeVal}
                              onChangeText={(txt) =>
                                setMealTimeEdits((prev) => ({ ...prev, [editableKey]: txt }))
                              }
                              accessibilityLabel={`Time for ${slot.title}`}
                              style={styles.timelineTimeInput}
                            />
                          ) : (
                            <View style={styles.timelineTimeBadge}>
                              <Text style={styles.timelineTimeText}>{slot.time}</Text>
                            </View>
                          )}
                          <Ionicons
                            name={slot.kind === "water" ? "water-outline" : "restaurant-outline"}
                            size={14}
                            color={slot.kind === "water" ? palette.link : palette.accent}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.timelineSlotTitle} numberOfLines={1}>
                              {slot.title}
                            </Text>
                            <Text style={styles.timelineSlotSub} numberOfLines={1}>
                              {`${slot.subtitle} · ${slot.reminder_mode === "alarm" ? "Alarm" : "Notify"}`}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statusBadgeMini,
                              isDoneSlot
                                ? styles.statusDoneBg
                                : isMissed
                                  ? styles.statusMissedBg
                                  : isDue
                                    ? styles.statusDueBg
                                    : styles.statusUpcomingBg,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusBadgeMiniText,
                                isDoneSlot
                                  ? { color: palette.success }
                                  : isMissed
                                    ? { color: palette.error }
                                    : isDue
                                      ? { color: palette.accent }
                                      : { color: palette.textSecondary },
                              ]}
                            >
                              {isDoneSlot ? "Done" : isMissed ? "Missed" : isDue ? "Due" : "Next"}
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
        ) : null}

        {/* ASSIGNED MEALS Section — Workout-Matched / Assigned Meals with Icons, Swap & Done */}
        <View style={styles.sectionHeaderBar}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="nutrition" size={15} color={palette.accent} />
            <Text style={styles.sectionHeaderLabel}>ASSIGNED MEALS</Text>
          </View>
          {assignedPlans.length > 0 ? (
            <Text style={styles.sectionCountText}>
              {`${assignedPlans.length} active`}
            </Text>
          ) : null}
        </View>

        {isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color="#E91E63" size="small" />
            <Text style={styles.stateSub}>Loading meal plans...</Text>
          </View>
        ) : (nutritionQuery?.isError || query?.isError) && meals.length === 0 ? (
          <View style={styles.stateBox}>
            <Ionicons name="alert-circle-outline" size={28} color="#FF3B30" />
            <Text style={styles.stateTitle}>Unable to Load Nutrition Plan</Text>
            <Text style={styles.stateSub}>
              {getApiErrorMessage(nutritionQuery?.error ?? query?.error)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading nutrition plans"
              onPress={handleRefresh}
              style={styles.viewMealBtn}
            >
              <Text style={styles.viewMealBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : meals.length === 0 ? (
          <View style={styles.stateBox}>
            <Ionicons name="restaurant-outline" size={28} color={palette.textSecondary} />
            <Text style={styles.stateTitle}>
              {isDefaultDismissed ? "Default Meal Plan Removed" : "No Assigned Meal Plans"}
            </Text>
            <Text style={styles.stateSub}>
              {isDefaultDismissed
                ? "You removed today's PulseFit default plan. Restore it anytime or create a custom plan."
                : "Meal plans assigned by your trainer or matched to your workout will appear here."}
            </Text>
            {isDefaultDismissed ? (
              <View style={styles.emptyActionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Restore default meal plan"
                  disabled={Boolean(restoreDefaultMeal?.isPending)}
                  onPress={handleRestoreDefaultPlan}
                  style={styles.restorePlanBtn}
                >
                  <Ionicons name="refresh-outline" size={15} color={palette.white} />
                  <Text style={styles.restorePlanBtnText}>
                    {restoreDefaultMeal?.isPending ? "Restoring..." : "Restore Default Plan"}
                  </Text>
                </Pressable>
                {setComposerOpen ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create custom meal plan"
                    onPress={() => setComposerOpen(true)}
                    style={styles.viewMealBtn}
                  >
                    <Text style={styles.viewMealBtnText}>Create Custom</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : assignedPlans.length === 0 ? (
          <View style={styles.allDoneBannerCard}>
            <Ionicons name="checkmark-circle" size={20} color={palette.success} />
            <Text style={styles.allDoneBannerText}>
              All assigned meals completed for today! See details below.
            </Text>
          </View>
        ) : (
          <View style={styles.mealPlansColumn}>
            {assignedPlans.map((meal, index) => {
              const isExpanded =
                activeAssignedPlan?.meal_plan_uuid === meal.meal_plan_uuid ||
                (!selectedPlanId && index === 0);
              const allFoods = extractMealFoods(meal);
              const visibleFoods = allFoods.filter((f) => !removedFoodKeys[f.key]);
              const pendingFoods = visibleFoods.filter((f) => !isFoodDone(f));
              const isDefaultMeal = Boolean(meal.is_default_plan || meal.meal_source === "default");
              const isTrainerMeal =
                !isDefaultMeal &&
                (meal.meal_source === "trainer" || Boolean(meal.trainer_name));
              const canDeletePlan = isDefaultMeal || !isTrainerMeal;
              const serverRemovedCount = isDefaultMeal
                ? (nutritionDay?.removed_default_foods?.length ?? 0)
                : 0;
              const removedCount =
                allFoods.length - visibleFoods.length + serverRemovedCount;
              const sourceLabel = isDefaultMeal
                ? "PulseFit Default"
                : isTrainerMeal
                  ? meal.trainer_name?.trim()
                    ? `Assigned by ${meal.trainer_name.trim()}`
                    : "Assigned by Trainer"
                  : "Personal Plan";
              const workoutBasisLabel = getWorkoutBasisLabel(meal, isDefaultMeal, isTrainerMeal);
              const isFoodListOpen = Boolean(expandedFoodPlans[meal.meal_plan_uuid]);

              if (isExpanded) {
                return (
                  <View key={meal.meal_plan_uuid} style={styles.activeMealCard}>
                    {/* Plan Header — Shows Source + Workout Type + Complete & Delete */}
                    <SwipeLeftActionRow
                      foregroundBg={palette.surface}
                      borderRadius={14}
                      onDelete={canDeletePlan ? () => handleDeletePlan(meal) : undefined}
                      deleteLabel="Delete"
                      deleteAccessibilityLabel={`Swipe delete ${meal.meal_plan_name}`}
                    >
                      <View style={styles.activeMealTopRow}>
                        <View style={styles.activeMealLeft}>
                          <View style={styles.planBadgesRow}>
                            <View
                              style={[
                                styles.sourceBadge,
                                isDefaultMeal ? styles.sourceBadgeInfo : styles.sourceBadgeSuccess,
                              ]}
                            >
                              <Ionicons
                                name={isDefaultMeal ? "nutrition-outline" : "checkmark-circle"}
                                size={11}
                                color={isDefaultMeal ? palette.link : palette.success}
                              />
                              <Text
                                style={[
                                  styles.sourceBadgeText,
                                  isDefaultMeal ? styles.sourceBadgeTextInfo : styles.sourceBadgeTextSuccess,
                                ]}
                              >
                                {sourceLabel}
                              </Text>
                            </View>
                            {workoutBasisLabel ? (
                              <View style={styles.workoutBasisBadge}>
                                {DumbbellIconSvg ? (
                                  <DumbbellIconSvg size={11} color={palette.accent} />
                                ) : (
                                  <Ionicons name="barbell-outline" size={11} color={palette.accent} />
                                )}
                                <Text style={styles.workoutBasisBadgeText} numberOfLines={1}>
                                  {workoutBasisLabel}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          <Text style={styles.mealCardTitle} numberOfLines={2}>
                            {meal.meal_plan_name}
                          </Text>

                          {/* 1-Line Compact Icon Stats */}
                          <View style={styles.planMetaPills}>
                            <View style={styles.planMetaChip}>
                              <Ionicons name="flame" size={12} color={MACRO_COLORS.protein} />
                              <Text style={styles.planMetaText}>
                                {`${(meal.calories_per_day || 0).toLocaleString("en-US")} kcal`}
                              </Text>
                            </View>
                            <View style={styles.planMetaChip}>
                              <Ionicons name="restaurant-outline" size={12} color={palette.textSecondary} />
                              <Text style={styles.planMetaText}>
                                {`${visibleFoods.length - pendingFoods.length}/${visibleFoods.length} intakes done`}
                              </Text>
                            </View>
                            {meal.water_target_ml ? (
                              <View style={styles.planMetaChip}>
                                <Ionicons name="water-outline" size={12} color={MACRO_COLORS.fat} />
                                <Text style={styles.planMetaText}>
                                  {`${(meal.water_target_ml / 1000).toFixed(1)} L`}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.planActionCol}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Mark ${meal.meal_plan_name} complete`}
                            disabled={Boolean(completeMeal?.isPending)}
                            onPress={() => handleCompletePlan(meal)}
                            style={[
                              styles.markCompleteBtn,
                              pendingFoods.length > 0 && styles.markCompleteBtnSubtle,
                            ]}
                          >
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={15}
                              color={pendingFoods.length === 0 ? palette.success : palette.accent}
                            />
                            <Text
                              style={[
                                styles.markCompleteBtnText,
                                pendingFoods.length === 0 && styles.markCompleteBtnTextDone,
                              ]}
                            >
                              {pendingFoods.length === 0
                                ? "Finish Day"
                                : `Finish All (${pendingFoods.length})`}
                            </Text>
                          </Pressable>

                          {canDeletePlan ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Delete ${meal.meal_plan_name}`}
                              disabled={Boolean(deleteMeal?.isPending)}
                              onPress={() => handleDeletePlan(meal)}
                              style={styles.deletePlanPillBtn}
                            >
                              <Ionicons name="trash-outline" size={13} color={palette.error} />
                              <Text style={styles.deletePlanPillText}>Delete</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    </SwipeLeftActionRow>

                    {/* Intake Progress Bar + Concise 1-Line Action Cue */}
                    {visibleFoods.length > 0 ? (
                      <View style={styles.intakeProgressWrap}>
                        <View style={styles.intakeProgressTrack}>
                          <View
                            style={[
                              styles.intakeProgressFill,
                              {
                                width: `${safePercent(visibleFoods.length - pendingFoods.length, visibleFoods.length)}%`,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ) : null}

                    {/* Show / Hide Food List Toggle (Hidden by default on open) */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFoodListOpen
                          ? `Hide food list for ${meal.meal_plan_name}`
                          : `Show food list for ${meal.meal_plan_name}`
                      }
                      onPress={() =>
                        setExpandedFoodPlans((prev) => ({
                          ...prev,
                          [meal.meal_plan_uuid]: !prev[meal.meal_plan_uuid],
                        }))
                      }
                      style={[
                        styles.foodListToggleBtn,
                        isFoodListOpen && styles.foodListToggleBtnOpen,
                      ]}
                    >
                      <View style={styles.foodListToggleLeft}>
                        <Ionicons name="restaurant-outline" size={14} color={palette.link} />
                        <Text style={styles.foodListToggleText}>
                          {isFoodListOpen
                            ? `Hide food list (${pendingFoods.length})`
                            : `Show food list (${pendingFoods.length})`}
                        </Text>
                      </View>
                      <Ionicons
                        name={isFoodListOpen ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={palette.link}
                      />
                    </Pressable>

                    {isFoodListOpen ? (
                      <>
                    {pendingFoods.length > 0 ? (
                      <View style={styles.swapHintBar}>
                        <Ionicons name="swap-horizontal-outline" size={14} color={palette.link} />
                        <Text style={styles.swapHintText}>
                          Mark Done when eaten · Tap Split to divide into takes · Tap Swap for same kcal.
                        </Text>
                      </View>
                    ) : null}

                    {/* Clean 3-Band Visual Pending Food Cards */}
                    {pendingFoods.length > 0 ? (
                      <View style={styles.foodList}>
                        {pendingFoods.map((food) => {
                          const swapIdx = swappedIndexByFood[food.key] ?? 0;
                          const activeAlt =
                            swapIdx > 0 && food.alternatives[swapIdx - 1]
                              ? food.alternatives[swapIdx - 1]
                              : null;
                          const displayNameFood = activeAlt ? activeAlt.foodName : food.name;
                          const displayQty = activeAlt ? activeAlt.quantity : food.quantity;
                          const displayKcal = activeAlt ? activeAlt.calories : food.calories;
                          const displayP = activeAlt ? activeAlt.proteinG : food.proteinG;
                          const displayC = activeAlt ? activeAlt.carbsG : food.carbsG;
                          const displayF = activeAlt ? activeAlt.fatG : food.fatG;
                          const slotIconName =
                            typeof mealSlotIcon === "function"
                              ? mealSlotIcon(food.mealType)
                              : "restaurant-outline";
                          const iconKey =
                            typeof coreFoodIconName === "function"
                              ? coreFoodIconName(displayNameFood)
                              : displayNameFood;
                          const nextAltPreview = !activeAlt ? food.alternatives[0] : null;
                          const isSplitDrawerOpen = splittingFoodKey === food.key;

                          return (
                            <View key={food.key} style={{ gap: 6 }}>
                              <SwipeLeftActionRow
                                foregroundBg={palette.surface}
                                borderRadius={16}
                                onSwap={
                                  food.alternatives.length > 0
                                    ? () => cycleFoodAlternative(food.key, food.alternatives.length)
                                    : undefined
                                }
                                onDelete={() => handleDeleteFood(food, isDefaultMeal)}
                                swapAccessibilityLabel={`Swipe swap ${displayNameFood}`}
                                deleteAccessibilityLabel={`Delete food ${displayNameFood}`}
                              >
                                <View style={styles.foodRowCard}>
                                  {/* Band 1: Icon + Slot + Full Title + Kcal Pill */}
                                  <View style={styles.foodCardHeaderRow}>
                                    <View style={styles.foodIconBox}>
                                      {FoodIconComp ? (
                                        <FoodIconComp name={iconKey} size={32} />
                                      ) : (
                                        <Ionicons name={slotIconName} size={20} color={palette.accent} />
                                      )}
                                    </View>
                                    <View style={styles.foodCenterCol}>
                                      <View style={styles.foodSlotRow}>
                                        <Ionicons name={slotIconName} size={11} color={palette.textSecondary} />
                                        <Text style={styles.foodSlotText} numberOfLines={1}>
                                          {[food.mealType || "Meal", food.scheduledTime].filter(Boolean).join(" · ")}
                                        </Text>
                                        {food.isSplitTake ? (
                                          <View style={styles.splitTakeTag}>
                                            <Text style={styles.splitTakeTagText}>
                                              {`Take ${food.splitPartIndex}/${food.splitTotalParts}`}
                                            </Text>
                                          </View>
                                        ) : null}
                                        {activeAlt ? (
                                          <View style={styles.altActiveTag}>
                                            <Text style={styles.altActiveTagText}>Same kcal</Text>
                                          </View>
                                        ) : null}
                                      </View>
                                      <Text style={styles.foodTitleText} numberOfLines={2}>
                                        {displayNameFood}
                                      </Text>
                                      {displayQty ? (
                                        <Text style={styles.foodQtyLabel} numberOfLines={1}>
                                          {displayQty}
                                        </Text>
                                      ) : null}
                                    </View>
                                    <View style={styles.foodKcalPillMobile}>
                                      <Text style={styles.foodKcalValue}>{`${displayKcal} kcal`}</Text>
                                    </View>
                                  </View>

                                  {/* Band 2: Horizontal Macro Chips + Full Alternative Line */}
                                  <View style={styles.foodCardMetaBlock}>
                                    <View style={styles.foodMacroInline}>
                                      <View style={[styles.foodMacroChipMobile, { backgroundColor: palette.accentSoft }]}>
                                        <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.protein }]}>
                                          {`P ${displayP}g`}
                                        </Text>
                                      </View>
                                      <View style={[styles.foodMacroChipMobile, { backgroundColor: palette.successSoft }]}>
                                        <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.carbs }]}>
                                          {`C ${displayC}g`}
                                        </Text>
                                      </View>
                                      <View style={[styles.foodMacroChipMobile, { backgroundColor: palette.linkSoft }]}>
                                        <Text style={[styles.foodMacroBit, { color: MACRO_COLORS.fat }]}>
                                          {`F ${displayF}g`}
                                        </Text>
                                      </View>
                                    </View>

                                    {nextAltPreview ? (
                                      <Text style={styles.altPreviewText} numberOfLines={2}>
                                        {`Alt: ${nextAltPreview.foodName} (${nextAltPreview.calories} kcal)`}
                                      </Text>
                                    ) : activeAlt ? (
                                      <Text style={styles.altPreviewText} numberOfLines={2}>
                                        {`Original: ${food.name}`}
                                      </Text>
                                    ) : null}
                                  </View>

                                  {/* Band 3: Full-Width Action Bar */}
                                  <View style={styles.foodCardActionsBar}>
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Mark ${displayNameFood} done`}
                                      onPress={() => handleToggleFoodDone(food, true)}
                                      style={styles.doneFoodPillBtn}
                                    >
                                      <Ionicons name="checkmark" size={12} color={palette.success} />
                                      <Text style={styles.doneFoodPillText}>Done</Text>
                                    </Pressable>
                                    {food.isSplitTake && unsplitFood ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Merge split takes of ${food.name}`}
                                        onPress={() => unsplitFood(food.parentFoodId)}
                                        style={styles.splitMiniBtn}
                                      >
                                        <Ionicons name="git-merge-outline" size={11} color={palette.textSecondary} />
                                        <Text style={styles.splitMiniBtnText}>Merge</Text>
                                      </Pressable>
                                    ) : splitFood ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Split ${displayNameFood} into multiple takes`}
                                        onPress={() => openFoodSplitter(food)}
                                        style={styles.splitMiniBtn}
                                      >
                                        <Ionicons name="git-branch-outline" size={11} color={palette.accent} />
                                        <Text style={styles.splitMiniBtnText}>Split</Text>
                                      </Pressable>
                                    ) : null}
                                    {food.alternatives.length > 0 ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Swap ${displayNameFood} for same calorie alternative`}
                                        onPress={() => cycleFoodAlternative(food.key, food.alternatives.length)}
                                        style={styles.swapPillBtn}
                                      >
                                        <Ionicons name="swap-horizontal-outline" size={12} color={palette.link} />
                                        <Text style={styles.swapPillText}>Swap</Text>
                                      </Pressable>
                                    ) : null}
                                  </View>
                                </View>
                              </SwipeLeftActionRow>

                              {/* Inline Multi-Take Food Splitter Drawer */}
                              {isSplitDrawerOpen ? (
                                <View style={styles.splitDrawerCard}>
                                  <View style={styles.reminderModeRow}>
                                    <Text style={styles.splitDrawerTitle}>
                                      {`Divide into takes (${Math.round(displayKcal / splitPartsDraft)} kcal each)`}
                                    </Text>
                                    <View style={styles.modeSegmentedRow}>
                                      {[2, 3, 4].map((pCount) => (
                                        <Pressable
                                          key={pCount}
                                          accessibilityRole="button"
                                          accessibilityLabel={`Split into ${pCount} takes`}
                                          onPress={() =>
                                            handleSelectSplitParts(food.scheduledTime || "12:00", pCount)
                                          }
                                          style={[
                                            styles.intervalChip,
                                            splitPartsDraft === pCount && styles.intervalChipActive,
                                          ]}
                                        >
                                          <Text
                                            style={[
                                              styles.intervalChipText,
                                              splitPartsDraft === pCount && styles.intervalChipTextActive,
                                            ]}
                                          >
                                            {`${pCount}×`}
                                          </Text>
                                        </Pressable>
                                      ))}
                                    </View>
                                  </View>

                                  <View style={styles.splitTimesRow}>
                                    {splitTimesDraft.map((tStr, tIdx) => (
                                      <View key={`take-time-${tIdx}`} style={styles.splitTimeCell}>
                                        <Text style={styles.timeInputLabel}>{`Take ${tIdx + 1}`}</Text>
                                        <TextInput
                                          value={tStr}
                                          onChangeText={(nextTxt) =>
                                            setSplitTimesDraft((prev) =>
                                              prev.map((v, i) => (i === tIdx ? nextTxt : v)),
                                            )
                                          }
                                          placeholder="13:00"
                                          placeholderTextColor={palette.textSecondary}
                                          style={styles.timeFieldInput}
                                        />
                                      </View>
                                    ))}
                                  </View>

                                  <View style={styles.splitActionsRow}>
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel="Cancel split"
                                      onPress={() => setSplittingFoodKey(null)}
                                      style={styles.viewMealBtn}
                                    >
                                      <Text style={styles.viewMealBtnText}>Cancel</Text>
                                    </Pressable>
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Confirm split ${food.name}`}
                                      onPress={() => handleApplyFoodSplit(food)}
                                      style={styles.confirmSplitBtn}
                                    >
                                      <Ionicons name="git-branch-outline" size={13} color={palette.white} />
                                      <Text style={styles.confirmSplitBtnText}>
                                        {`Divide into ${splitPartsDraft} Takes`}
                                      </Text>
                                    </Pressable>
                                  </View>
                                </View>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : visibleFoods.length > 0 ? (
                      <View style={styles.allFoodsDoneInline}>
                        <Ionicons name="checkmark-circle" size={16} color={palette.success} />
                        <Text style={styles.allFoodsDoneInlineText}>
                          All foods eaten! Tap Complete above to finish this meal plan.
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.allFoodsRemovedBox}>
                        <Text style={styles.allFoodsRemovedText}>
                          All foods were removed from this list.
                        </Text>
                      </View>
                    )}

                    {/* Undo / Restore Removed Foods Bar */}
                    {removedCount > 0 ? (
                      <View style={styles.restoreFoodsBar}>
                        <Text style={styles.restoreFoodsText}>
                          {`${removedCount} ${removedCount === 1 ? "food" : "foods"} removed`}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Restore removed foods"
                          onPress={() => handleRestoreRemovedFoods(isDefaultMeal)}
                          style={styles.restoreFoodsBtn}
                        >
                          <Ionicons name="refresh-outline" size={13} color={palette.link} />
                          <Text style={styles.restoreFoodsBtnText}>Restore</Text>
                        </Pressable>
                      </View>
                    ) : null}
                      </>
                    ) : null}
                  </View>
                );
              }

              // Secondary / Compact Assigned Meal Plan Card
              return (
                <SwipeLeftActionRow
                  key={meal.meal_plan_uuid}
                  foregroundBg={palette.surface}
                  borderRadius={18}
                  onDelete={canDeletePlan ? () => handleDeletePlan(meal) : undefined}
                  deleteAccessibilityLabel={`Delete ${meal.meal_plan_name}`}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSelectedPlanId(meal.meal_plan_uuid)}
                    style={styles.compactMealCard}
                  >
                    <View style={styles.compactIconCircle}>
                      <Ionicons name="restaurant-outline" size={18} color={palette.link} />
                    </View>
                    <View style={styles.compactMealLeft}>
                      <Text style={styles.compactMealTitle} numberOfLines={1}>
                        {meal.meal_plan_name}
                      </Text>
                      <Text style={styles.compactMealSubtitle} numberOfLines={1}>
                        {`${workoutBasisLabel ? `${workoutBasisLabel} • ` : `${sourceLabel} • `}${(meal.calories_per_day || 0).toLocaleString("en-US")} kcal`}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`View ${meal.meal_plan_name}`}
                      onPress={() => setSelectedPlanId(meal.meal_plan_uuid)}
                      style={styles.viewMealBtn}
                    >
                      <Text style={styles.viewMealBtnText}>View</Text>
                    </Pressable>
                  </Pressable>
                </SwipeLeftActionRow>
              );
            })}
          </View>
        )}

        {/* COMPLETED MEALS Section — Click to Show Done Meals, Tap Hide to Collapse, Swipe/Tap to Delete */}
        {totalCompletedSectionCount > 0 ? (
          <View style={styles.completedCollapseCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={completedMealsOpen ? "Hide completed meals" : "Show completed meals"}
              onPress={() => setCompletedMealsOpen((prev) => !prev)}
              style={styles.completedToggleHeader}
            >
              <View style={styles.sectionTitleRow}>
                <Ionicons name="checkmark-circle" size={17} color={palette.success} />
                <Text style={styles.completedToggleTitle}>COMPLETED MEALS</Text>
                <View style={styles.completedCountPill}>
                  <Text style={styles.completedCountText}>{`${totalCompletedSectionCount}`}</Text>
                </View>
              </View>
              <View style={styles.completedShowHidePill}>
                <Text style={styles.completedShowHideText}>
                  {completedMealsOpen ? "Hide" : "Show"}
                </Text>
                <Ionicons
                  name={completedMealsOpen ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={palette.success}
                />
              </View>
            </Pressable>

            {completedMealsOpen ? (
              <View style={styles.completedSectionWrap}>
                {/* Individual Completed Meals from Active Plans */}
                {completedIndividualMeals.map((entry) => {
                  const slotIconName =
                    typeof mealSlotIcon === "function"
                      ? mealSlotIcon(entry.food.mealType)
                      : "restaurant-outline";
                  const iconKey =
                    typeof coreFoodIconName === "function"
                      ? coreFoodIconName(entry.displayName)
                      : entry.displayName;
                  return (
                    <SwipeLeftActionRow
                      key={`done-${entry.food.key}`}
                      foregroundBg={palette.surface}
                      borderRadius={16}
                      onDelete={() => handleDeleteCompletedFood(entry.food)}
                      deleteLabel="Delete"
                      deleteAccessibilityLabel={`Swipe delete completed meal ${entry.displayName}`}
                    >
                      <View style={styles.completedMealItemCard}>
                        <View style={styles.foodIconBox}>
                          {FoodIconComp ? (
                            <FoodIconComp name={iconKey} size={34} />
                          ) : (
                            <Ionicons name={slotIconName} size={18} color={palette.success} />
                          )}
                        </View>
                        <View style={styles.foodCenterCol}>
                          <View style={styles.foodSlotRow}>
                            <Ionicons name="checkmark-circle" size={12} color={palette.success} />
                            <Text style={styles.foodSlotText}>
                              {[entry.food.mealType || "Meal", entry.food.scheduledTime].filter(Boolean).join(" · ")}
                            </Text>
                          </View>
                          <Text style={styles.foodTitleText} numberOfLines={2}>
                            {`${entry.displayName}${entry.displayQty ? ` ${entry.displayQty}` : ""}`}
                          </Text>
                          <Text style={styles.completedMealMeta} numberOfLines={1}>
                            {`${entry.displayKcal} kcal · P ${entry.displayP}g · C ${entry.displayC}g · F ${entry.displayF}g${entry.workoutBasis ? ` · ${entry.workoutBasis}` : ""}`}
                          </Text>
                        </View>
                        <View style={styles.completedItemActionsCol}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Undo ${entry.displayName} done`}
                            onPress={() => handleToggleFoodDone(entry.food, false)}
                            style={styles.undoMealBtn}
                          >
                            <Ionicons name="arrow-undo-outline" size={12} color={palette.textSecondary} />
                            <Text style={styles.undoMealBtnText}>Undo</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete completed meal ${entry.displayName}`}
                            onPress={() => handleDeleteCompletedFood(entry.food)}
                            style={styles.deleteCompletedBtn}
                          >
                            <Ionicons name="trash-outline" size={12} color={palette.error} />
                            <Text style={styles.deleteCompletedBtnText}>Delete</Text>
                          </Pressable>
                        </View>
                      </View>
                    </SwipeLeftActionRow>
                  );
                })}

                {/* Fully Completed Meal Plans */}
                {completedPlans.map((plan) => {
                  const isDefaultMeal = Boolean(plan.is_default_plan || plan.meal_source === "default");
                  const isTrainerMeal =
                    !isDefaultMeal && (plan.meal_source === "trainer" || Boolean(plan.trainer_name));
                  const workoutBasisLabel = getWorkoutBasisLabel(plan, isDefaultMeal, isTrainerMeal);
                  const planFoods = extractMealFoods(plan).filter((f) => !removedFoodKeys[f.key]);
                  return (
                    <SwipeLeftActionRow
                      key={`completed-plan-${plan.meal_plan_uuid}`}
                      foregroundBg={palette.surface}
                      borderRadius={18}
                      onDelete={() => handleDeleteCompletedPlan(plan)}
                      deleteLabel="Delete"
                      deleteAccessibilityLabel={`Swipe delete completed plan ${plan.meal_plan_name}`}
                    >
                      <View style={styles.completedPlanCard}>
                        <View style={styles.completedPlanHeader}>
                          <View style={styles.completedPlanLeft}>
                            <View style={styles.planBadgesRow}>
                              <View style={styles.completedDoneBadge}>
                                <Ionicons name="checkmark-circle" size={11} color={palette.success} />
                                <Text style={styles.completedDoneBadgeText}>Completed</Text>
                              </View>
                              {workoutBasisLabel ? (
                                <View style={styles.workoutBasisBadge}>
                                  {DumbbellIconSvg ? (
                                    <DumbbellIconSvg size={11} color={palette.accent} />
                                  ) : (
                                    <Ionicons name="barbell-outline" size={11} color={palette.accent} />
                                  )}
                                  <Text style={styles.workoutBasisBadgeText} numberOfLines={1}>
                                    {workoutBasisLabel}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={styles.completedPlanTitle} numberOfLines={2}>
                              {plan.meal_plan_name}
                            </Text>
                            <Text style={styles.completedMealMeta}>
                              {`${(plan.calories_per_day || 0).toLocaleString("en-US")} kcal · ${planFoods.length} foods completed`}
                            </Text>
                          </View>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete completed plan ${plan.meal_plan_name}`}
                            disabled={Boolean(deleteCompletedMeal?.isPending)}
                            onPress={() => handleDeleteCompletedPlan(plan)}
                            style={styles.deletePlanPillBtn}
                          >
                            <Ionicons name="trash-outline" size={13} color={palette.error} />
                            <Text style={styles.deletePlanPillText}>Delete</Text>
                          </Pressable>
                        </View>

                        {planFoods.length > 0 ? (
                          <View style={styles.completedFoodMiniList}>
                            {planFoods.map((food) => {
                              const iconKey =
                                typeof coreFoodIconName === "function"
                                  ? coreFoodIconName(food.name)
                                  : food.name;
                              return (
                                <View key={`done-row-${food.key}`} style={styles.completedFoodMiniRow}>
                                  <View style={styles.completedMiniIcon}>
                                    {FoodIconComp ? (
                                      <FoodIconComp name={iconKey} size={24} />
                                    ) : (
                                      <Ionicons name="checkmark-circle" size={15} color={palette.success} />
                                    )}
                                  </View>
                                  <Text style={styles.completedMiniName} numberOfLines={1}>
                                    {`${food.mealType ? `${food.mealType}: ` : ""}${food.name}`}
                                  </Text>
                                  <Text style={styles.completedMiniKcal}>{`${food.calories} kcal`}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}
                      </View>
                    </SwipeLeftActionRow>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Compact Collapsible Workout Plan Switcher (Closed by Default — Zero Clutter!) */}
        {defaultMealCatalog && defaultMealCatalog.workout_meal_plans.length > 0 ? (
          <View style={styles.catalogCollapseCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch workout meal plan"
              onPress={() => setCatalogOpen((prev) => !prev)}
              style={styles.catalogToggleRow}
            >
              <View style={styles.inlineIconRow}>
                <Ionicons name="restaurant-outline" size={16} color={palette.accent} />
                <Text style={styles.catalogToggleTitle}>
                  {`Other Workout Meal Plans (${defaultMealCatalog.workout_meal_plans.length})`}
                </Text>
              </View>
              <Ionicons
                name={catalogOpen ? "chevron-up" : "chevron-down"}
                size={16}
                color={palette.textSecondary}
              />
            </Pressable>

            {catalogOpen ? (() => {
              const catalogPlans: DefaultWorkoutMealTemplate[] = defaultMealCatalog.workout_meal_plans;
              const resolvedKey =
                selectedCatalogWorkoutKey ??
                nutritionDay?.matched_workout_key ??
                catalogPlans[0].workout_key;
              const activeTemplate =
                catalogPlans.find((item) => item.workout_key === resolvedKey) ?? catalogPlans[0];
              return (
                <View style={styles.catalogBody}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.catalogChipRow}
                  >
                    {catalogPlans.map((tpl) => {
                      const isSelected = tpl.workout_key === activeTemplate.workout_key;
                      const shortLabel = tpl.workout_key
                        .replace("_", " ")
                        .replace(/\b\w/g, (ch) => ch.toUpperCase());
                      return (
                        <Pressable
                          key={tpl.workout_key}
                          accessibilityRole="button"
                          accessibilityLabel={`Preview ${tpl.title}`}
                          onPress={() => setSelectedCatalogWorkoutKey(tpl.workout_key)}
                          style={[
                            styles.catalogChip,
                            isSelected && styles.catalogChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.catalogChipText,
                              isSelected && styles.catalogChipTextActive,
                            ]}
                          >
                            {shortLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.catalogPreviewBox}>
                    <View style={styles.catalogPreviewTop}>
                      <Text style={styles.catalogPlanTitle} numberOfLines={1}>
                        {activeTemplate.title}
                      </Text>
                      <Text style={styles.catalogPlanMeta}>
                        {`${activeTemplate.calories_per_day} kcal • ${activeTemplate.meal_count} foods`}
                      </Text>
                    </View>
                    {generateWorkoutMeal ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Generate ${activeTemplate.title}`}
                        disabled={Boolean(generateWorkoutMeal.isPending)}
                        onPress={() => {
                          generateWorkoutMeal.mutate({
                            workout_key: activeTemplate.workout_key,
                            ...(activeTargetDate ? { target_date: activeTargetDate } : {}),
                          });
                          setCatalogOpen(false);
                        }}
                        style={styles.generatePlanBtn}
                      >
                        <Ionicons name="add-circle-outline" size={15} color={palette.white} />
                        <Text style={styles.generatePlanBtnText}>
                          {generateWorkoutMeal.isPending ? "Adding..." : "Use This Plan"}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })() : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Active Alarm-Mode Overlay Modal (Loops Custom/Built-in Alarm Sound + Snooze / Done / Dismiss) */}
      <Modal
        visible={Boolean(reminderEngine?.activeAlarm)}
        transparent
        animationType="fade"
        onRequestClose={() => reminderEngine?.dismissActiveAlarm?.()}
      >
        <View style={styles.alarmBackdrop}>
          <View style={styles.alarmModalCard}>
            <View style={styles.alarmIconPulse}>
              <Ionicons
                name={reminderEngine?.activeAlarm?.kind === "water" ? "water" : "alarm"}
                size={34}
                color={palette.white}
              />
            </View>
            <Text style={styles.alarmKicker}>
              {reminderEngine?.activeAlarm?.kind === "water"
                ? "HYDRATION ALARM"
                : "MEAL INTAKE ALARM"}
            </Text>
            <Text style={styles.alarmTimeBig}>
              {reminderEngine?.activeAlarm?.time ?? ""}
            </Text>
            <Text style={styles.alarmTitleText}>
              {reminderEngine?.activeAlarm?.title ?? "Scheduled Intake"}
            </Text>
            <Text style={styles.alarmSubText}>
              {reminderEngine?.activeAlarm?.subtitle ?? "Complete your daily plan to stay on track."}
            </Text>

            <View style={styles.alarmBtnStack}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Complete alarm intake"
                onPress={() => reminderEngine?.completeActiveAlarm?.()}
                style={styles.alarmCompleteBtn}
              >
                <Ionicons name="checkmark-circle" size={18} color={palette.white} />
                <Text style={styles.alarmCompleteBtnText}>
                  {reminderEngine?.activeAlarm?.kind === "water"
                    ? `Log +${reminderEngine.activeAlarm.water_ml || 250} ml Water`
                    : "Mark Meal Done"}
                </Text>
              </Pressable>

              <View style={styles.alarmSecondaryRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Snooze alarm"
                  onPress={() => reminderEngine?.snoozeActiveAlarm?.()}
                  style={styles.alarmSnoozeBtn}
                >
                  <Ionicons name="time-outline" size={15} color={palette.link} />
                  <Text style={styles.alarmSnoozeBtnText}>
                    {`Snooze ${effectiveReminderSettings.snooze_minutes}m`}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss alarm"
                  onPress={() => reminderEngine?.dismissActiveAlarm?.()}
                  style={styles.alarmDismissBtn}
                >
                  <Text style={styles.alarmDismissBtnText}>Dismiss</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const cachedMealStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberMealPlanStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedMealStyles[key]) {
    cachedMealStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedMealStyles[key]!;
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
      paddingBottom: 120,
      gap: 14,
    },
    inlineIconRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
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
      gap: 8,
    },
    addPlanHeaderBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
    },
    addPlanHeaderBtnText: {
      color: p.accent,
      fontSize: 12,
      fontWeight: "700",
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
      fontSize: 11.5,
      fontWeight: "600",
      letterSpacing: 0.5,
      marginBottom: 2,
    },
    heroTitle: {
      color: p.textPrimary,
      fontSize: 34,
      fontWeight: "700",
      letterSpacing: -0.7,
    },
    heroBadge: {
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
    },
    heroBadgeSuccess: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
    },
    heroBadgeInfo: {
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
    },
    heroBadgeAccent: {
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
    },
    heroBadgeText: {
      fontSize: 11.5,
      fontWeight: "700",
    },
    heroBadgeTextSuccess: {
      color: p.success,
    },
    heroBadgeTextInfo: {
      color: p.link,
    },
    heroBadgeTextAccent: {
      color: p.accent,
    },
    planSourceBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: p.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: p.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    planSourceBannerSuccess: {
      borderColor: p.successBorder,
      backgroundColor: p.successSoft,
    },
    planSourceBannerInfo: {
      borderColor: p.linkBorder,
      backgroundColor: p.linkSoft,
    },
    planSourceBannerAccent: {
      borderColor: p.accentBorder,
      backgroundColor: p.accentSoft,
    },
    planSourceIconWrap: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    planSourceTitle: {
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "700",
    },
    planSourceSubtitle: {
      color: p.textSecondary,
      fontSize: 12,
      lineHeight: 16,
      marginTop: 2,
    },
    workoutPillRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: p.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    workoutPillText: {
      flex: 1,
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
    workoutBonusChip: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2.5,
    },
    workoutBonusText: {
      color: p.success,
      fontSize: 11,
      fontWeight: "700",
    },
    weekStripCard: {
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 12,
      gap: 8,
    },
    weekStripHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    todayChip: {
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    todayChipText: {
      color: p.link,
      fontSize: 11,
      fontWeight: "700",
    },
    weekStripRow: {
      flexDirection: "row",
      gap: 8,
    },
    dayPill: {
      width: 46,
      paddingVertical: 7,
      borderRadius: 13,
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      alignItems: "center",
      gap: 2,
    },
    dayPillSelected: {
      backgroundColor: p.accent,
      borderColor: p.accent,
    },
    dayPillShort: {
      color: p.textSecondary,
      fontSize: 10,
      fontWeight: "700",
    },
    dayPillDate: {
      color: p.textPrimary,
      fontSize: 13.5,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    dayPillTextSelected: {
      color: p.white,
    },
    dayPillDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      marginTop: 1,
    },
    composerCard: {
      backgroundColor: p.surface,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: 10,
    },
    composerTitle: {
      color: p.textPrimary,
      fontSize: 16,
      fontWeight: "700",
    },
    composerInput: {
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: p.textPrimary,
      fontSize: 14,
    },
    calorieCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 18,
      gap: 14,
    },
    calorieTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    calorieLeftCol: {
      gap: 3,
      flex: 1,
    },
    cardSectionKicker: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.6,
    },
    calorieBigLine: {
      marginTop: 2,
    },
    calorieBigValue: {
      color: p.textPrimary,
      fontSize: 26,
      fontWeight: "700",
      letterSpacing: -0.5,
      fontVariant: ["tabular-nums"],
    },
    calorieTargetUnit: {
      color: p.textSecondary,
      fontSize: 14,
      fontWeight: "600",
    },
    calorieBtnRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    calMinusBtn: {
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    calMinusBtnText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "700",
    },
    addCalorieBtn: {
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    addCalorieBtnText: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "600",
    },
    macrosRow: {
      flexDirection: "row",
      gap: 8,
    },
    macroBox: {
      flex: 1,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 10,
      alignItems: "center",
      gap: 4,
    },
    macroBoxProtein: {
      backgroundColor: p.surfaceInset,
      borderColor: p.accentBorder,
    },
    macroBoxCarbs: {
      backgroundColor: p.surfaceInset,
      borderColor: p.successBorder,
    },
    macroBoxFats: {
      backgroundColor: p.surfaceInset,
      borderColor: p.linkBorder,
    },
    macroTitle: {
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.5,
    },
    macroValueLine: {
      textAlign: "center",
    },
    macroValueStrong: {
      color: p.textPrimary,
      fontSize: 13.5,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    macroValueUnit: {
      color: p.textSecondary,
      fontSize: 10,
      fontWeight: "600",
    },
    macroBarTrack: {
      width: "100%",
      height: 4,
      backgroundColor: p.track,
      borderRadius: 2,
      overflow: "hidden",
      marginTop: 2,
    },
    macroBarFill: {
      height: "100%",
      borderRadius: 2,
    },
    hydrationCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: 12,
    },
    hydrationHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    hydrationLeftRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    waterIconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: p.linkSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    hydrationTextCol: {
      gap: 2,
      flex: 1,
    },
    hydrationValueLine: {
      marginTop: 1,
    },
    hydrationValueStrong: {
      color: p.textPrimary,
      fontSize: 15.5,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    hydrationGlassesText: {
      color: p.link,
      fontSize: 12,
      fontWeight: "600",
    },
    hydrationPercentPill: {
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    hydrationPercentText: {
      color: p.link,
      fontSize: 11.5,
      fontWeight: "700",
    },
    hydrationBarTrack: {
      height: 7,
      backgroundColor: p.track,
      borderRadius: 4,
      overflow: "hidden",
    },
    hydrationBarFill: {
      height: "100%",
      borderRadius: 4,
    },
    hydrationButtonsRow: {
      flexDirection: "row",
      gap: 8,
    },
    waterMinusBtn: {
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 10,
      paddingVertical: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    waterMinusBtnText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    waterAddBtn: {
      flex: 1,
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingVertical: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    waterAddBtnText: {
      color: p.link,
      fontSize: 12,
      fontWeight: "600",
    },
    sectionTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 2,
    },
    reminderToastCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: p.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: p.linkBorder,
      padding: 12,
    },
    reminderToastIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: p.linkSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    reminderToastTitle: {
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "700",
    },
    reminderToastSub: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "500",
    },
    toastCloseBtn: {
      padding: 4,
    },
    scheduleCard: {
      backgroundColor: p.surface,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 14,
      gap: 12,
    },
    scheduleToggleHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    scheduleHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    scheduleIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: p.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    scheduleHeaderTitle: {
      color: p.textPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
    scheduleHeaderSub: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "500",
      marginTop: 1,
    },
    scheduleTogglePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    scheduleTogglePillText: {
      color: p.accent,
      fontSize: 11.5,
      fontWeight: "700",
    },
    scheduleBody: {
      gap: 11,
      paddingTop: 4,
    },
    reminderModeRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    reminderFieldLabel: {
      color: p.textPrimary,
      fontSize: 12.5,
      fontWeight: "700",
    },
    modeSegmentedRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    modePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    modePillAccent: {
      backgroundColor: p.accent,
      borderColor: p.accent,
    },
    modePillLink: {
      backgroundColor: p.link,
      borderColor: p.link,
    },
    modePillSuccess: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
    },
    modePillText: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "700",
    },
    modePillTextActive: {
      color: p.white,
    },
    modePillTextSuccess: {
      color: p.success,
    },
    soundBlock: {
      backgroundColor: p.surfaceInset,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 11,
      gap: 9,
    },
    uploadSoundBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    uploadSoundBtnText: {
      color: p.link,
      fontSize: 11.5,
      fontWeight: "700",
    },
    toneChipsRow: {
      flexDirection: "row",
      gap: 6,
    },
    toneChip: {
      backgroundColor: p.surface,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    toneChipActive: {
      backgroundColor: p.accent,
      borderColor: p.accent,
    },
    toneChipText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "600",
    },
    toneChipTextActive: {
      color: p.white,
    },
    customSoundRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    customSoundName: {
      flex: 1,
      color: p.success,
      fontSize: 11.5,
      fontWeight: "600",
    },
    soundErrorText: {
      color: p.error,
      fontSize: 11,
      fontWeight: "600",
    },
    testButtonsRow: {
      flexDirection: "row",
      gap: 8,
    },
    testTriggerBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      backgroundColor: p.surface,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      paddingVertical: 7,
    },
    testTriggerBtnText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "700",
    },
    wakeSleepRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
    },
    timeInputCol: {
      flex: 1,
      gap: 4,
    },
    timeInputLabel: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "700",
    },
    timeFieldInput: {
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "700",
      textAlign: "center",
    },
    saveScheduleBtn: {
      backgroundColor: p.accent,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 9,
      alignItems: "center",
      justifyContent: "center",
    },
    saveScheduleBtnText: {
      color: p.white,
      fontSize: 12,
      fontWeight: "700",
    },
    waterIntervalRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
    },
    intervalChip: {
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    intervalChipActive: {
      backgroundColor: p.link,
      borderColor: p.link,
    },
    intervalChipText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "700",
    },
    intervalChipTextActive: {
      color: p.white,
    },
    timelineWrap: {
      gap: 7,
      paddingTop: 4,
    },
    timelineTitle: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    timelineRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      paddingHorizontal: 9,
      paddingVertical: 7,
    },
    timelineTimeInput: {
      width: 56,
      backgroundColor: p.surface,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      paddingHorizontal: 6,
      paddingVertical: 4,
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "700",
      textAlign: "center",
    },
    timelineTimeBadge: {
      width: 56,
      backgroundColor: p.surface,
      borderRadius: 8,
      paddingVertical: 4,
      alignItems: "center",
    },
    timelineTimeText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "700",
    },
    timelineSlotTitle: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "700",
    },
    timelineSlotSub: {
      color: p.textSecondary,
      fontSize: 10.5,
      fontWeight: "500",
    },
    statusBadgeMini: {
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    statusDoneBg: {
      backgroundColor: p.successSoft,
    },
    statusMissedBg: {
      backgroundColor: p.errorSoft,
    },
    statusDueBg: {
      backgroundColor: p.accentSoft,
    },
    statusUpcomingBg: {
      backgroundColor: p.surface,
    },
    statusBadgeMiniText: {
      fontSize: 10,
      fontWeight: "700",
    },
    intakeProgressWrap: {
      width: "100%",
    },
    intakeProgressTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: p.track,
      overflow: "hidden",
    },
    intakeProgressFill: {
      height: "100%",
      borderRadius: 3,
      backgroundColor: p.success,
    },
    markCompleteBtnSubtle: {
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
    },
    splitTakeTag: {
      backgroundColor: p.accentSoft,
      borderRadius: 6,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    splitTakeTagText: {
      color: p.accent,
      fontSize: 9.5,
      fontWeight: "700",
    },
    splitMiniBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.surface,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    splitMiniBtnText: {
      color: p.textPrimary,
      fontSize: 11,
      fontWeight: "700",
    },
    splitDrawerCard: {
      backgroundColor: p.surfaceInset,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: p.accentBorder,
      padding: 11,
      gap: 9,
    },
    splitDrawerTitle: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "700",
      flex: 1,
    },
    splitTimesRow: {
      flexDirection: "row",
      gap: 6,
    },
    splitTimeCell: {
      flex: 1,
      gap: 3,
    },
    splitActionsRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
    },
    confirmSplitBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: p.accent,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    confirmSplitBtnText: {
      color: p.white,
      fontSize: 12,
      fontWeight: "700",
    },
    alarmBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.72)",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    alarmModalCard: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: p.surface,
      borderRadius: 24,
      borderWidth: 1.5,
      borderColor: p.accent,
      padding: 22,
      alignItems: "center",
      gap: 8,
    },
    alarmIconPulse: {
      width: 66,
      height: 66,
      borderRadius: 33,
      backgroundColor: p.accent,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },
    alarmKicker: {
      color: p.accent,
      fontSize: 11.5,
      fontWeight: "700",
      letterSpacing: 1,
    },
    alarmTimeBig: {
      color: p.textPrimary,
      fontSize: 32,
      fontWeight: "800",
    },
    alarmTitleText: {
      color: p.textPrimary,
      fontSize: 16,
      fontWeight: "700",
      textAlign: "center",
    },
    alarmSubText: {
      color: p.textSecondary,
      fontSize: 13,
      textAlign: "center",
    },
    alarmBtnStack: {
      width: "100%",
      gap: 10,
      marginTop: 10,
    },
    alarmCompleteBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: p.success,
      borderRadius: 14,
      paddingVertical: 13,
    },
    alarmCompleteBtnText: {
      color: p.white,
      fontSize: 14,
      fontWeight: "700",
    },
    alarmSecondaryRow: {
      flexDirection: "row",
      gap: 8,
    },
    alarmSnoozeBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: 1,
      borderRadius: 12,
      paddingVertical: 11,
    },
    alarmSnoozeBtnText: {
      color: p.link,
      fontSize: 13,
      fontWeight: "700",
    },
    alarmDismissBtn: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: 1,
      borderRadius: 12,
      paddingVertical: 11,
    },
    alarmDismissBtnText: {
      color: p.textPrimary,
      fontSize: 13,
      fontWeight: "700",
    },
    sectionHeaderBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 2,
    },
    sectionCountText: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "600",
    },
    planBadgesRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
    },
    workoutBasisBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
      maxWidth: "100%",
    },
    workoutBasisBadgeText: {
      color: p.accent,
      fontSize: 10.5,
      fontWeight: "700",
      flexShrink: 1,
    },
    allDoneBannerCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: 1,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    allDoneBannerText: {
      flex: 1,
      color: p.success,
      fontSize: 13,
      fontWeight: "700",
    },
    foodActionBtnsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginTop: 4,
    },
    doneFoodPillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    doneFoodPillText: {
      color: p.success,
      fontSize: 10.5,
      fontWeight: "700",
    },
    allFoodsDoneInline: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    allFoodsDoneInlineText: {
      flex: 1,
      color: p.success,
      fontSize: 12,
      fontWeight: "600",
    },
    completedCollapseCard: {
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: p.successBorder,
      padding: 13,
      gap: 10,
      marginTop: 4,
    },
    completedToggleHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    completedToggleTitle: {
      color: p.textPrimary,
      fontSize: 12.5,
      fontWeight: "700",
      letterSpacing: 0.5,
    },
    completedShowHidePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    completedShowHideText: {
      color: p.success,
      fontSize: 11.5,
      fontWeight: "700",
    },
    completedItemActionsCol: {
      alignItems: "flex-end",
      gap: 5,
    },
    deleteCompletedBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      backgroundColor: p.errorSoft,
      borderColor: p.errorBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    deleteCompletedBtnText: {
      color: p.error,
      fontSize: 10.5,
      fontWeight: "700",
    },
    completedSectionWrap: {
      gap: 10,
    },
    completedCountPill: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 2,
    },
    completedCountText: {
      color: p.success,
      fontSize: 11.5,
      fontWeight: "700",
    },
    completedMealItemCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: p.surface,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.successBorder,
      padding: 11,
    },
    completedMealMeta: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "500",
    },
    undoMealBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    undoMealBtnText: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "700",
    },
    completedPlanCard: {
      backgroundColor: p.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: p.successBorder,
      padding: 14,
      gap: 10,
    },
    completedPlanHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 10,
    },
    completedPlanLeft: {
      flex: 1,
      gap: 5,
    },
    completedDoneBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    completedDoneBadgeText: {
      color: p.success,
      fontSize: 10.5,
      fontWeight: "700",
    },
    completedPlanTitle: {
      color: p.textPrimary,
      fontSize: 15.5,
      fontWeight: "700",
    },
    completedFoodMiniList: {
      gap: 6,
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      padding: 9,
    },
    completedFoodMiniRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    completedMiniIcon: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: p.surface,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    completedMiniName: {
      flex: 1,
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "600",
    },
    completedMiniKcal: {
      color: p.success,
      fontSize: 11.5,
      fontWeight: "700",
    },
    planActionCol: {
      alignItems: "flex-end",
      gap: 6,
    },
    deletePlanPillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.errorSoft,
      borderColor: p.errorBorder,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    deletePlanPillText: {
      color: p.error,
      fontSize: 11.5,
      fontWeight: "700",
    },
    allFoodsRemovedBox: {
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      padding: 12,
      alignItems: "center",
    },
    allFoodsRemovedText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    restoreFoodsBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    restoreFoodsText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    restoreFoodsBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    restoreFoodsBtnText: {
      color: p.link,
      fontSize: 11.5,
      fontWeight: "700",
    },
    emptyActionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 6,
    },
    restorePlanBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: p.accent,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    restorePlanBtnText: {
      color: p.white,
      fontSize: 12.5,
      fontWeight: "700",
    },
    sectionHeaderLabel: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.7,
    },
    mealPlansColumn: {
      gap: 12,
    },
    activeMealCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: 12,
    },
    activeMealTopRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 10,
    },
    activeMealLeft: {
      flex: 1,
      alignItems: "flex-start",
      gap: 6,
    },
    sourceBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    sourceBadgeInfo: {
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
    },
    sourceBadgeSuccess: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
    },
    sourceBadgeText: {
      fontSize: 10.5,
      fontWeight: "700",
    },
    sourceBadgeTextInfo: {
      color: p.link,
    },
    sourceBadgeTextSuccess: {
      color: p.success,
    },
    mealCardTitle: {
      color: p.textPrimary,
      fontSize: 17,
      fontWeight: "700",
      letterSpacing: -0.3,
    },
    planMetaPills: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    planMetaChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.surfaceInset,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    planMetaText: {
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "600",
    },
    markCompleteBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: p.accentSoft,
      borderColor: p.accentBorder,
      borderWidth: 1,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    markCompleteBtnDone: {
      backgroundColor: p.successSoft,
      borderColor: p.successBorder,
    },
    markCompleteBtnText: {
      color: p.accent,
      fontSize: 12,
      fontWeight: "700",
    },
    markCompleteBtnTextDone: {
      color: p.success,
    },
    swapHintBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 12,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    swapHintText: {
      flex: 1,
      color: p.textPrimary,
      fontSize: 11.5,
      fontWeight: "500",
      lineHeight: 16,
    },
    foodListToggleBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    foodListToggleBtnOpen: {
      borderColor: p.linkBorder,
    },
    foodListToggleLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    foodListToggleText: {
      color: p.link,
      fontSize: 12.5,
      fontWeight: "700",
    },
    foodList: {
      gap: 10,
    },
    foodRowCard: {
      flexDirection: "column",
      gap: 9,
      backgroundColor: p.surfaceInset,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      padding: 12,
    },
    foodCardHeaderRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
    },
    foodIconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      flexShrink: 0,
    },
    foodCenterCol: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    foodSlotRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 5,
    },
    foodSlotText: {
      color: p.textSecondary,
      fontSize: 10.5,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    altActiveTag: {
      backgroundColor: p.linkSoft,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 1.5,
    },
    altActiveTagText: {
      color: p.link,
      fontSize: 9.5,
      fontWeight: "700",
    },
    foodTitleText: {
      color: p.textPrimary,
      fontSize: 14,
      fontWeight: "700",
      lineHeight: 19,
    },
    foodQtyLabel: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "500",
    },
    foodKcalPillMobile: {
      flexShrink: 0,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    foodCardMetaBlock: {
      gap: 6,
    },
    foodMacroInline: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
    },
    foodMacroChipMobile: {
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    foodMacroBit: {
      fontSize: 11,
      fontWeight: "700",
    },
    foodMacroDot: {
      color: p.textSecondary,
      fontSize: 11,
    },
    altPreviewText: {
      color: p.textSecondary,
      fontSize: 11.5,
      lineHeight: 16,
      fontWeight: "500",
    },
    foodCardActionsBar: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.hairline,
      paddingTop: 9,
    },
    foodRightCol: {
      alignItems: "flex-end",
      justifyContent: "center",
      gap: 2,
      minWidth: 58,
    },
    foodKcalValue: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    foodKcalUnit: {
      color: p.textSecondary,
      fontSize: 10,
      fontWeight: "600",
      marginTop: -2,
    },
    swapPillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: p.linkSoft,
      borderColor: p.linkBorder,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    swapPillText: {
      color: p.link,
      fontSize: 11,
      fontWeight: "700",
    },
    compactMealCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 14,
      gap: 10,
    },
    compactIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: p.linkSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    compactMealLeft: {
      flex: 1,
      gap: 2,
    },
    compactMealTitle: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "700",
    },
    compactMealSubtitle: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    viewMealBtn: {
      backgroundColor: p.surfaceInset,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 13,
      paddingVertical: 7,
    },
    viewMealBtnText: {
      color: p.textPrimary,
      fontSize: 12.5,
      fontWeight: "600",
    },
    catalogCollapseCard: {
      backgroundColor: p.surface,
      borderRadius: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 14,
      gap: 12,
    },
    catalogToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    catalogToggleTitle: {
      color: p.textPrimary,
      fontSize: 13.5,
      fontWeight: "700",
    },
    catalogBody: {
      gap: 10,
    },
    catalogChipRow: {
      flexDirection: "row",
      gap: 7,
    },
    catalogChip: {
      backgroundColor: p.surfaceInset,
      borderColor: p.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      paddingHorizontal: 11,
      paddingVertical: 7,
    },
    catalogChipActive: {
      backgroundColor: p.accent,
      borderColor: p.accent,
    },
    catalogChipText: {
      color: p.textPrimary,
      fontSize: 12,
      fontWeight: "600",
    },
    catalogChipTextActive: {
      color: p.white,
    },
    catalogPreviewBox: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      backgroundColor: p.surfaceInset,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 12,
    },
    catalogPreviewTop: {
      flex: 1,
      gap: 2,
    },
    catalogPlanTitle: {
      color: p.textPrimary,
      fontSize: 13.5,
      fontWeight: "700",
    },
    catalogPlanMeta: {
      color: p.link,
      fontSize: 11.5,
      fontWeight: "600",
    },
    generatePlanBtn: {
      backgroundColor: p.accent,
      borderRadius: 12,
      paddingVertical: 8,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    generatePlanBtnText: {
      color: p.white,
      fontSize: 12,
      fontWeight: "700",
    },
    stateBox: {
      backgroundColor: p.surface,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 24,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    stateTitle: {
      color: p.textPrimary,
      fontSize: 15.5,
      fontWeight: "700",
      textAlign: "center",
    },
    stateSub: {
      color: p.textSecondary,
      fontSize: 13,
      textAlign: "center",
    },
  });
