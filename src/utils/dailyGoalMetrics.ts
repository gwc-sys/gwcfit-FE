export type DailyGoalMetric = "steps" | "distance" | "workout";

export type DailyGoalTargets = {
  steps: number;
  distanceKm: number;
  workoutMinutes: number;
  caloriesKcal: number;
};

export type WeeklyGoalTargets = {
  activeDays: number;
  steps: number;
  distanceKm: number;
  caloriesKcal: number;
};

export type DailyGoalPreference = {
  metric: DailyGoalMetric;
  targets: DailyGoalTargets;
};

export type FitnessActivityType = "walking" | "running" | "cycling" | "gym_workout" | "other";
export type FitnessIntensity = "light" | "moderate" | "vigorous";

/**
 * Matches backend/app/services/member_activity.py:
 * - Default stride length 0.75 m/step when member height is unavailable
 * - Personalized stride length = clamp(height_cm * 0.415 / 100, 0.55, 0.95) m when height is known
 * - ACSM level-walking active energy: 0.5 kcal/kg/km (default weight 70 kg)
 * - Activity-specific net METs (gross MET minus 1.0 resting MET) for running, cycling, gym workouts
 */
export const STEP_LENGTH_KM = 0.00075;
export const DEFAULT_STRIDE_METERS = 0.75;
export const DEFAULT_WEIGHT_KG = 70;
export const KCAL_PER_KG_PER_KM = 0.5;

export const ACTIVITY_NET_METS: Record<FitnessActivityType, Record<FitnessIntensity, number>> = {
  walking: { light: 1.8, moderate: 2.5, vigorous: 3.5 },
  running: { light: 7.3, moderate: 8.8, vigorous: 10.5 },
  cycling: { light: 3.0, moderate: 5.8, vigorous: 9.0 },
  gym_workout: { light: 2.5, moderate: 4.5, vigorous: 7.0 },
  other: { light: 2.0, moderate: 3.5, vigorous: 5.5 },
};

export const DEFAULT_DAILY_GOAL_TARGETS: DailyGoalTargets = {
  steps: 10000,
  distanceKm: 6.5,
  workoutMinutes: 30,
  caloriesKcal: 300,
};

export const DEFAULT_WEEKLY_GOAL_TARGETS: WeeklyGoalTargets = {
  activeDays: 5,
  steps: 70000,
  distanceKm: 35,
  caloriesKcal: 2100,
};

export const DEFAULT_DAILY_GOAL_PREFERENCE: DailyGoalPreference = {
  metric: "steps",
  targets: { ...DEFAULT_DAILY_GOAL_TARGETS },
};

export const DAILY_GOAL_METRIC_OPTIONS: ReadonlyArray<{
  key: DailyGoalMetric;
  label: string;
  shortLabel: string;
  unit: string;
}> = [
  { key: "steps", label: "Steps", shortLabel: "STEPS", unit: "steps" },
  { key: "distance", label: "Distance", shortLabel: "DISTANCE", unit: "km" },
  { key: "workout", label: "Workout", shortLabel: "WORKOUT", unit: "min" },
];

export const DAILY_GOAL_PRESETS: Record<DailyGoalMetric, readonly number[]> = {
  steps: [5000, 8000, 10000, 12000],
  distance: [3, 5, 6.5, 10],
  workout: [20, 30, 45, 60],
};

export const DAILY_CALORIE_BURN_PRESETS: readonly number[] = [250, 350, 500, 700];

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function resolveEffectiveWeightKg(weightKg?: number | null): number {
  if (
    typeof weightKg === "number" &&
    Number.isFinite(weightKg) &&
    weightKg >= 25 &&
    weightKg <= 300
  ) {
    return weightKg;
  }
  return DEFAULT_WEIGHT_KG;
}

export function resolveStrideLengthMeters(
  heightCm?: number | null,
  gender?: string | null,
): number {
  if (
    typeof heightCm !== "number" ||
    !Number.isFinite(heightCm) ||
    heightCm < 100 ||
    heightCm > 250
  ) {
    return DEFAULT_STRIDE_METERS;
  }
  const normalizedGender = String(gender ?? "").trim().toLowerCase();
  const factor =
    normalizedGender === "female" || normalizedGender === "f" || normalizedGender === "woman"
      ? 0.413
      : 0.415;
  return Math.round(clampNumber((heightCm * factor) / 100, 0.55, 0.95) * 10000) / 10000;
}

export function estimateDistanceKmFromSteps(
  steps: number,
  heightCm?: number | null,
  gender?: string | null,
): number {
  const safeSteps = Math.max(0, Number.isFinite(steps) ? Math.round(steps) : 0);
  const strideM = resolveStrideLengthMeters(heightCm, gender);
  return Math.round(((safeSteps * strideM) / 1000) * 10000) / 10000;
}

export function estimateCaloriesFromSteps(
  steps: number,
  weightKg?: number | null,
  heightCm?: number | null,
  gender?: string | null,
): number {
  const safeSteps = Math.max(0, Number.isFinite(steps) ? Math.round(steps) : 0);
  if (safeSteps <= 0) return 0;
  const effectiveWeight = resolveEffectiveWeightKg(weightKg);
  const distKm = estimateDistanceKmFromSteps(safeSteps, heightCm, gender);
  return Math.round(distKm * effectiveWeight * KCAL_PER_KG_PER_KM);
}

export function estimateSessionActiveCalories(params: {
  activityType: FitnessActivityType;
  intensity?: FitnessIntensity;
  durationMinutes: number;
  weightKg?: number | null;
  distanceKm?: number | null;
}): number {
  const duration = Math.max(0, Number.isFinite(params.durationMinutes) ? params.durationMinutes : 0);
  if (duration <= 0) return 0;
  const weight = resolveEffectiveWeightKg(params.weightKg);
  if (params.activityType === "running" && params.distanceKm && params.distanceKm > 0) {
    return Math.max(1, Math.round(params.distanceKm * weight * 0.95));
  }
  if (params.activityType === "walking" && params.distanceKm && params.distanceKm > 0) {
    return Math.max(1, Math.round(params.distanceKm * weight * KCAL_PER_KG_PER_KM));
  }
  const intensity = params.intensity ?? "moderate";
  const netMet = ACTIVITY_NET_METS[params.activityType]?.[intensity] ?? 3.5;
  return Math.max(1, Math.round(((netMet * 3.5 * weight) / 200) * duration));
}

export function estimateRestingCaloriesDay(params: {
  weightKg?: number | null;
  heightCm?: number | null;
  gender?: string | null;
  ageYears?: number | null;
}): number {
  const weight = resolveEffectiveWeightKg(params.weightKg);
  if (
    typeof params.heightCm === "number" &&
    Number.isFinite(params.heightCm) &&
    params.heightCm >= 100 &&
    params.heightCm <= 250
  ) {
    const age = clampNumber(params.ageYears ?? 30, 13, 95);
    const normalizedGender = String(params.gender ?? "").trim().toLowerCase();
    const offset =
      normalizedGender === "female" || normalizedGender === "f" || normalizedGender === "woman"
        ? -161
        : 5;
    return Math.max(900, Math.round(10 * weight + 6.25 * params.heightCm - 5 * age + offset));
  }
  return Math.max(900, Math.round(weight * 22));
}

export function estimateStepsForCalories(
  targetKcal: number,
  weightKg?: number | null,
  heightCm?: number | null,
  gender?: string | null,
): number {
  const safeKcal = Math.max(0, Number.isFinite(targetKcal) ? targetKcal : 0);
  if (safeKcal <= 0) return 0;
  const effectiveWeight = resolveEffectiveWeightKg(weightKg);
  const strideKm = resolveStrideLengthMeters(heightCm, gender) / 1000;
  const kcalPerStep = strideKm * effectiveWeight * KCAL_PER_KG_PER_KM;
  return kcalPerStep > 0 ? Math.round(safeKcal / kcalPerStep) : 0;
}

export function sanitizeDailyGoalMetric(value: unknown): DailyGoalMetric {
  if (value === "steps" || value === "distance" || value === "workout") {
    return value;
  }
  return "steps";
}

export function sanitizeDailyCaloriesTarget(rawValue: number): number {
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return DEFAULT_DAILY_GOAL_TARGETS.caloriesKcal;
  }
  return Math.round(clampNumber(rawValue, 50, 5000));
}

export function sanitizeDailyGoalTarget(
  metric: DailyGoalMetric,
  rawValue: number,
): number {
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    if (metric === "steps") return DEFAULT_DAILY_GOAL_TARGETS.steps;
    if (metric === "distance") return DEFAULT_DAILY_GOAL_TARGETS.distanceKm;
    return DEFAULT_DAILY_GOAL_TARGETS.workoutMinutes;
  }
  if (metric === "steps") {
    return Math.round(clampNumber(rawValue, 1000, 100000));
  }
  if (metric === "distance") {
    return Math.round(clampNumber(rawValue, 0.5, 50) * 10) / 10;
  }
  return Math.round(clampNumber(rawValue, 10, 240));
}

export function sanitizeDailyGoalTargets(
  partial?: Partial<DailyGoalTargets> | null,
): DailyGoalTargets {
  return {
    steps: sanitizeDailyGoalTarget(
      "steps",
      partial?.steps ?? DEFAULT_DAILY_GOAL_TARGETS.steps,
    ),
    distanceKm: sanitizeDailyGoalTarget(
      "distance",
      partial?.distanceKm ?? DEFAULT_DAILY_GOAL_TARGETS.distanceKm,
    ),
    workoutMinutes: sanitizeDailyGoalTarget(
      "workout",
      partial?.workoutMinutes ?? DEFAULT_DAILY_GOAL_TARGETS.workoutMinutes,
    ),
    caloriesKcal: sanitizeDailyCaloriesTarget(
      partial?.caloriesKcal ?? DEFAULT_DAILY_GOAL_TARGETS.caloriesKcal,
    ),
  };
}

export function getDailyGoalStorageKey(userId?: string | null): string {
  const safeId = String(userId ?? "member").replace(/[^a-zA-Z0-9._-]/g, "_");
  return `daily-goal-pref-${safeId}`;
}

export function parseDailyGoalPreference(
  raw: string | null | undefined,
): DailyGoalPreference {
  if (!raw) {
    return {
      metric: DEFAULT_DAILY_GOAL_PREFERENCE.metric,
      targets: { ...DEFAULT_DAILY_GOAL_TARGETS },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") {
      return {
        metric: DEFAULT_DAILY_GOAL_PREFERENCE.metric,
        targets: { ...DEFAULT_DAILY_GOAL_TARGETS },
      };
    }
    return {
      metric: sanitizeDailyGoalMetric(parsed.metric),
      targets: sanitizeDailyGoalTargets(
        parsed.targets as Partial<DailyGoalTargets> | undefined,
      ),
    };
  } catch {
    return {
      metric: DEFAULT_DAILY_GOAL_PREFERENCE.metric,
      targets: { ...DEFAULT_DAILY_GOAL_TARGETS },
    };
  }
}

export type DailyGoalActivityInput = {
  sensorSteps?: number | null;
  sensorMeasuredDistanceKm?: number | null;
  sensorDistanceSource?: string | null;
  sensorIsMeasured?: boolean;
  weightKg?: number | null;
  heightCm?: number | null;
  gender?: string | null;
  dailyActivity?: {
    steps?: number | null;
    distance_km?: number | null;
    distance_is_measured?: boolean | null;
    distance_source?: string | null;
    steps_is_measured?: boolean | null;
    active_minutes?: number | null;
    resting_calories_estimated?: number | null;
    calories_completed?: number | null;
    calories_target?: number | null;
    calorie_estimate_weight_kg?: number | null;
    stride_length_m?: number | null;
  } | null;
  todayCalories?: number | null;
  monthlyCalories?: number | null;
  completedWorkouts?: number | null;
  todayWorkout?: {
    today_workout?: {
      duration_minutes?: number | null;
      duration?: number | null;
    } | null;
    completion_status?: string | null;
  } | null;
  workoutDone?: boolean;
};

export type DailyGoalRingState = {
  metric: DailyGoalMetric;
  label: string;
  shortLabel: string;
  accentColor: string;
  trackColor: string;
  currentValue: number;
  targetValue: number;
  formattedCurrent: string;
  formattedTarget: string;
  unit: string;
  percent: number;
  ringFillPercent: number;
  remainingText: string;
  isComplete: boolean;
};

export type DailyGoalSummaryComputation = {
  stepsCount: number;
  stepsGoal: number;
  stepsPercent: number;
  stepsBarPercent: number;
  stepsIsMeasured: boolean;
  distanceKm: number;
  distanceKmDisplay: string;
  distanceGoalKm: number;
  distancePercent: number;
  distanceBarPercent: number;
  distanceIsMeasured: boolean;
  distanceSource: string;
  strideLengthMeters: number;
  flightsClimbed: number;
  workoutMinutes: number;
  workoutGoalMinutes: number;
  workoutPercent: number;
  activeCalories: number;
  restingCaloriesEstimated: number;
  caloriesGoal: number;
  caloriesPercent: number;
  caloriesBarPercent: number;
  estimatedKcalForStepsGoal: number;
  effectiveWeightKg: number;
  activeRing: DailyGoalRingState;
};

function formatInt(value: number, customFormatter?: (n: number) => string): string {
  const safe = Math.max(0, Math.round(value));
  if (customFormatter) return customFormatter(safe);
  return new Intl.NumberFormat("en-US").format(safe);
}

function formatKm(value: number): string {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  return safe.toFixed(2);
}

function formatGoalKm(value: number): string {
  const safe = Math.max(0.5, Number.isFinite(value) ? value : DEFAULT_DAILY_GOAL_TARGETS.distanceKm);
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

/**
 * Computes the single selectable Daily Active Goal ring state alongside the
 * fixed Steps & Distance Today Goal metrics, clearly distinguishing measured vs estimated values.
 */
export function computeDailyGoalSummary(
  input: DailyGoalActivityInput,
  selectedMetric: DailyGoalMetric = "steps",
  rawTargets?: Partial<DailyGoalTargets> | null,
  formatNumber?: (n: number) => string,
): DailyGoalSummaryComputation {
  const metric = sanitizeDailyGoalMetric(selectedMetric);
  const targets = sanitizeDailyGoalTargets(rawTargets);

  const effectiveWeightKg = resolveEffectiveWeightKg(
    input.weightKg ?? input.dailyActivity?.calorie_estimate_weight_kg,
  );
  const strideLengthMeters =
    typeof input.dailyActivity?.stride_length_m === "number" &&
    input.dailyActivity.stride_length_m >= 0.55 &&
    input.dailyActivity.stride_length_m <= 0.95
      ? input.dailyActivity.stride_length_m
      : resolveStrideLengthMeters(input.heightCm, input.gender);

  const sensorCount =
    typeof input.sensorSteps === "number" && Number.isFinite(input.sensorSteps) && input.sensorSteps >= 0
      ? Math.round(input.sensorSteps)
      : null;
  const backendSteps =
    typeof input.dailyActivity?.steps === "number" &&
    Number.isFinite(input.dailyActivity.steps) &&
    input.dailyActivity.steps >= 0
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

  const stepsIsMeasured = Boolean(
    stepsCount > 0 &&
      (input.sensorIsMeasured ||
        input.dailyActivity?.steps_is_measured ||
        (sensorCount !== null && sensorCount > 0)),
  );

  const sensorMeasuredDist =
    typeof input.sensorMeasuredDistanceKm === "number" &&
    Number.isFinite(input.sensorMeasuredDistanceKm) &&
    input.sensorMeasuredDistanceKm > 0
      ? input.sensorMeasuredDistanceKm
      : null;
  const backendDistance = input.dailyActivity?.distance_km;
  const liveDeltaDistKm = (liveDeltaSteps * strideLengthMeters) / 1000;

  let distanceKm = 0;
  let distanceIsMeasured = false;
  let distanceSource = "estimated_stride";

  if (sensorMeasuredDist !== null) {
    distanceKm = Math.max(sensorMeasuredDist, typeof backendDistance === "number" ? backendDistance : 0);
    distanceIsMeasured = true;
    distanceSource = input.sensorDistanceSource || "gps";
  } else if (typeof backendDistance === "number" && Number.isFinite(backendDistance) && backendDistance > 0) {
    distanceKm = backendDistance + liveDeltaDistKm;
    distanceIsMeasured = Boolean(input.dailyActivity?.distance_is_measured && liveDeltaSteps === 0);
    distanceSource = distanceIsMeasured
      ? input.dailyActivity?.distance_source || "health_connect"
      : "estimated_stride";
  } else {
    distanceKm = (stepsCount * strideLengthMeters) / 1000;
    distanceIsMeasured = false;
    distanceSource = "estimated_stride";
  }

  const distanceKmDisplay = formatKm(distanceKm);
  const flightsClimbed = Math.max(0, Math.round(stepsCount / 1070));

  const todayWorkoutDuration = Number(
    input.todayWorkout?.today_workout?.duration_minutes ??
      input.todayWorkout?.today_workout?.duration ??
      0,
  );
  const completedCount = Math.max(0, Math.round(input.completedWorkouts ?? 0));
  const isWorkoutCompleted =
    Boolean(input.workoutDone) ||
    String(input.todayWorkout?.completion_status ?? "").toLowerCase() === "completed";

  const syncedActiveMinutes =
    typeof input.dailyActivity?.active_minutes === "number" && input.dailyActivity.active_minutes > 0
      ? Math.round(input.dailyActivity.active_minutes)
      : 0;

  const workoutMinutes =
    Number.isFinite(todayWorkoutDuration) && todayWorkoutDuration > 0
      ? Math.max(Math.round(todayWorkoutDuration), syncedActiveMinutes)
      : isWorkoutCompleted
        ? Math.max(targets.workoutMinutes, syncedActiveMinutes)
        : syncedActiveMinutes > 0
          ? syncedActiveMinutes
          : completedCount > 0
            ? Math.min(targets.workoutMinutes, completedCount * 15)
            : 0;

  const backendTodayCalories =
    typeof input.todayCalories === "number" && input.todayCalories > 0
      ? Math.round(input.todayCalories)
      : typeof input.dailyActivity?.calories_completed === "number" &&
          input.dailyActivity.calories_completed > 0
        ? Math.round(input.dailyActivity.calories_completed)
        : 0;

  const sensorTotalCalories = Math.round(((stepsCount * strideLengthMeters) / 1000) * effectiveWeightKg * KCAL_PER_KG_PER_KM);
  const liveDeltaCalories =
    liveDeltaSteps > 0
      ? Math.round(((liveDeltaSteps * strideLengthMeters) / 1000) * effectiveWeightKg * KCAL_PER_KG_PER_KM)
      : 0;

  const activeCalories =
    backendTodayCalories > 0
      ? backendTodayCalories + liveDeltaCalories
      : sensorTotalCalories > 0
        ? sensorTotalCalories
        : typeof input.monthlyCalories === "number" && input.monthlyCalories > 0
          ? Math.round(input.monthlyCalories)
          : completedCount > 0
            ? completedCount * 180
            : 0;

  const restingCaloriesEstimated =
    typeof input.dailyActivity?.resting_calories_estimated === "number" &&
    input.dailyActivity.resting_calories_estimated > 0
      ? Math.round(input.dailyActivity.resting_calories_estimated)
      : estimateRestingCaloriesDay({
          weightKg: effectiveWeightKg,
          heightCm: input.heightCm,
          gender: input.gender,
        });

  const caloriesGoal = targets.caloriesKcal;
  const caloriesPercent = Math.round((activeCalories * 100) / caloriesGoal);
  const caloriesBarPercent = activeCalories > 0 ? clampNumber(caloriesPercent, 4, 100) : 0;
  const estimatedKcalForStepsGoal = Math.round(
    ((targets.steps * strideLengthMeters) / 1000) * effectiveWeightKg * KCAL_PER_KG_PER_KM,
  );

  const stepsPercent = Math.round((stepsCount * 100) / targets.steps);
  const stepsBarPercent = stepsCount > 0 ? clampNumber(stepsPercent, 4, 100) : 0;

  const distancePercent = Math.round((distanceKm * 100) / targets.distanceKm);
  const distanceBarPercent = distanceKm > 0 ? clampNumber(distancePercent, 4, 100) : 0;

  const workoutPercent = Math.round((workoutMinutes * 100) / targets.workoutMinutes);

  let activeRing: DailyGoalRingState;

  if (metric === "distance") {
    const remainingKm = Math.max(0, targets.distanceKm - distanceKm);
    const isComplete = distancePercent >= 100;
    activeRing = {
      metric: "distance",
      label: "Distance",
      shortLabel: "DISTANCE",
      accentColor: "#007AFF",
      trackColor: "rgba(0, 122, 255, 0.16)",
      currentValue: distanceKm,
      targetValue: targets.distanceKm,
      formattedCurrent: distanceKmDisplay,
      formattedTarget: formatGoalKm(targets.distanceKm),
      unit: "km",
      percent: distancePercent,
      ringFillPercent: distanceKm > 0 ? clampNumber(distancePercent, 3, 100) : 0,
      remainingText: isComplete
        ? "Daily distance goal reached!"
        : `${remainingKm.toFixed(2)} km to daily goal`,
      isComplete,
    };
  } else if (metric === "workout") {
    const remainingMins = Math.max(0, targets.workoutMinutes - workoutMinutes);
    const isComplete = workoutPercent >= 100;
    activeRing = {
      metric: "workout",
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
      ringFillPercent: workoutMinutes > 0 ? clampNumber(workoutPercent, 3, 100) : 0,
      remainingText: isComplete
        ? "Daily workout goal reached!"
        : `${remainingMins} min left for today's goal`,
      isComplete,
    };
  } else {
    const remainingSteps = Math.max(0, targets.steps - stepsCount);
    const isComplete = stepsPercent >= 100;
    activeRing = {
      metric: "steps",
      label: "Steps",
      shortLabel: "STEPS",
      accentColor: "#E91E63",
      trackColor: "rgba(233, 30, 99, 0.16)",
      currentValue: stepsCount,
      targetValue: targets.steps,
      formattedCurrent: formatInt(stepsCount, formatNumber),
      formattedTarget: formatInt(targets.steps, formatNumber),
      unit: "steps",
      percent: stepsPercent,
      ringFillPercent: stepsCount > 0 ? clampNumber(stepsPercent, 3, 100) : 0,
      remainingText: isComplete
        ? "Daily steps goal reached!"
        : `${formatInt(remainingSteps, formatNumber)} steps to daily goal`,
      isComplete,
    };
  }

  return {
    stepsCount,
    stepsGoal: targets.steps,
    stepsPercent,
    stepsBarPercent,
    stepsIsMeasured,
    distanceKm,
    distanceKmDisplay,
    distanceGoalKm: targets.distanceKm,
    distancePercent,
    distanceBarPercent,
    distanceIsMeasured,
    distanceSource,
    strideLengthMeters,
    flightsClimbed,
    workoutMinutes,
    workoutGoalMinutes: targets.workoutMinutes,
    workoutPercent,
    activeCalories,
    restingCaloriesEstimated,
    caloriesGoal,
    caloriesPercent,
    caloriesBarPercent,
    estimatedKcalForStepsGoal,
    effectiveWeightKg,
    activeRing,
  };
}
