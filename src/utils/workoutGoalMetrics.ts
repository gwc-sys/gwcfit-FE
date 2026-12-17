import type { MemberWorkout } from "../types/member";

export type WorkoutGoalMetric = "duration" | "completed" | "consistency" | "calories";

export type WorkoutGoalTargets = {
  durationMinutes: number;
  completedWorkouts: number;
  consistencyPercent: number;
  caloriesKcal: number;
};

export type WorkoutGoalPreference = {
  metric: WorkoutGoalMetric;
  targets: WorkoutGoalTargets;
};

export const DEFAULT_WORKOUT_GOAL_TARGETS: WorkoutGoalTargets = {
  durationMinutes: 45,
  completedWorkouts: 1,
  consistencyPercent: 100,
  caloriesKcal: 250,
};

/** Default active ring is Total Duration ("duration"). */
export const DEFAULT_WORKOUT_GOAL_PREFERENCE: WorkoutGoalPreference = {
  metric: "duration",
  targets: { ...DEFAULT_WORKOUT_GOAL_TARGETS },
};

export const WORKOUT_GOAL_METRIC_OPTIONS: ReadonlyArray<{
  key: WorkoutGoalMetric;
  label: string;
  tabLabel: string;
  shortLabel: string;
  unit: string;
  accentColor: string;
  trackColor: string;
}> = [
  {
    key: "duration",
    label: "Total Duration",
    tabLabel: "Duration",
    shortLabel: "DURATION",
    unit: "min",
    accentColor: "#007AFF",
    trackColor: "rgba(0, 122, 255, 0.16)",
  },
  {
    key: "completed",
    label: "Complete Workout",
    tabLabel: "Workout",
    shortLabel: "WORKOUT",
    unit: "workouts",
    accentColor: "#E91E63",
    trackColor: "rgba(233, 30, 99, 0.16)",
  },
  {
    key: "consistency",
    label: "Monthly Consistency",
    tabLabel: "Consistency",
    shortLabel: "MONTHLY",
    unit: "%",
    accentColor: "#34C759",
    trackColor: "rgba(52, 199, 89, 0.16)",
  },
  {
    key: "calories",
    label: "Active Energy",
    tabLabel: "Energy",
    shortLabel: "ENERGY",
    unit: "kcal",
    accentColor: "#FF3B30",
    trackColor: "rgba(255, 59, 48, 0.16)",
  },
];

const WEEKDAY_FULL = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const WEEKDAY_SHORT = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const GYM_WORKOUT_NET_METS = {
  light: 2.5,
  moderate: 4.5,
  vigorous: 7.0,
} as const;

const DEFAULT_WEIGHT_KG = 70;
const EXERCISE_NAME_KEYS = ["name", "title", "exercise_name", "exercise"] as const;
const DURATION_KEYS = ["duration_minutes", "duration"] as const;
const CALORIE_KEYS = [
  "calories_kcal",
  "calories",
  "estimated_calories",
  "calories_burned",
  "active_calories",
] as const;

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function formatInt(value: number): string {
  const safe = Math.max(0, Number.isFinite(value) ? Math.round(value) : 0);
  return safe.toLocaleString("en-US");
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatMonthLabel(date: Date): string {
  return `${MONTH_SHORT_NAMES[date.getMonth()] ?? "Month"} ${date.getFullYear()}`;
}

export function extractMonthShort(monthLabel?: string | null): string {
  if (!monthLabel || !monthLabel.trim()) return "";
  return monthLabel.trim().split(/\s+/)[0] ?? "";
}

function readPositiveInt(record: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const raw = record[key];
    if (raw === null || raw === undefined || raw === "") continue;
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  return null;
}

function isExerciseRecord(item: unknown): item is Record<string, unknown> {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const rec = item as Record<string, unknown>;
  return EXERCISE_NAME_KEYS.some((key) => {
    const val = rec[key];
    return (typeof val === "string" || typeof val === "number") && String(val).trim().length > 0;
  });
}

function hasScheduleTag(item: Record<string, unknown>): boolean {
  return Boolean(
    String(item.day ?? "").trim() ||
      String(item.weekday ?? "").trim() ||
      String(item.date ?? "").trim(),
  );
}

function matchesDateTag(item: Record<string, unknown>, targetDate: Date): boolean {
  const targetIso = formatLocalIsoDate(targetDate);
  const weekdayFull = WEEKDAY_FULL[targetDate.getDay()];
  const weekdayShort = WEEKDAY_SHORT[targetDate.getDay()];

  const itemDate = String(item.date ?? "").trim();
  if (itemDate && itemDate.slice(0, 10) === targetIso) return true;

  const rawDay = String(item.day ?? item.weekday ?? "").trim().toLowerCase();
  if (!rawDay) return false;
  if (
    rawDay === "daily" ||
    rawDay === "every day" ||
    rawDay === "everyday" ||
    rawDay === "all" ||
    rawDay === "all days"
  ) {
    return true;
  }
  const tokens = rawDay
    .replace(/[\/|]/g, ",")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return tokens.some(
    (tok) => tok === weekdayFull || tok === weekdayShort || tok.startsWith(weekdayShort),
  );
}

function getPlanSessionDicts(workout: MemberWorkout): Record<string, unknown>[] {
  const raw = Array.isArray(workout.sessions) && workout.sessions.length > 0
    ? workout.sessions
    : Array.isArray(workout.weekly_plan)
      ? workout.weekly_plan
      : [];
  return raw.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object" && !Array.isArray(item)),
  );
}

function isWorkoutScheduledOnDate(workout: MemberWorkout, targetDate: Date): boolean {
  const targetIso = formatLocalIsoDate(targetDate);
  if (workout.starts_at && String(workout.starts_at).slice(0, 10) > targetIso) {
    return false;
  }
  if (workout.ends_at && String(workout.ends_at).slice(0, 10) < targetIso) {
    return false;
  }
  const sessions = getPlanSessionDicts(workout);
  const tagged = sessions.filter(hasScheduleTag);
  if (tagged.length === 0) return true;
  return tagged.some((item) => matchesDateTag(item, targetDate));
}

function collectWorkoutDayExercises(
  workout: MemberWorkout,
  todaySession: Record<string, unknown> | null,
): Record<string, unknown>[] {
  if (todaySession && Array.isArray(todaySession.exercises)) {
    const nested = todaySession.exercises.filter(isExerciseRecord);
    if (nested.length > 0) return nested;
  }

  const sessions = getPlanSessionDicts(workout);
  const nestedFromSessions: Record<string, unknown>[] = [];
  for (const item of sessions) {
    if (Array.isArray(item.exercises)) {
      for (const ex of item.exercises) {
        if (isExerciseRecord(ex)) nestedFromSessions.push(ex);
      }
    }
  }
  if (nestedFromSessions.length > 0) return nestedFromSessions;

  const flat = sessions.filter(isExerciseRecord);
  if (flat.length > 0) return flat;

  if (todaySession && isExerciseRecord(todaySession)) {
    return [todaySession];
  }
  return [];
}

function resolveWorkoutIntensity(level?: string | null, goal?: string | null): keyof typeof GYM_WORKOUT_NET_METS {
  const combined = `${level ?? ""} ${goal ?? ""}`.toLowerCase();
  if (
    /(hiit|advanced|intense|fat loss|conditioning|circuit|athletic|cardio|crossfit)/.test(combined)
  ) {
    return "vigorous";
  }
  if (/(recovery|mobility|stretch|yoga|pilates|rehab|deload|light)/.test(combined)) {
    return "light";
  }
  return "moderate";
}

export function estimateWorkoutPlanDurationMinutes(
  workout: MemberWorkout,
  targetDate: Date = new Date(),
): number {
  if (
    typeof workout.today_duration_minutes === "number" &&
    Number.isFinite(workout.today_duration_minutes) &&
    workout.today_duration_minutes >= 0
  ) {
    return Math.round(workout.today_duration_minutes);
  }

  const sessions = getPlanSessionDicts(workout);
  const tagged = sessions.filter(hasScheduleTag);
  const matchedDaySession =
    tagged.length > 0
      ? tagged.find((item) => matchesDateTag(item, targetDate)) ?? null
      : null;

  const todayObj =
    matchedDaySession ??
    (workout.today_workout && typeof workout.today_workout === "object"
      ? (workout.today_workout as Record<string, unknown>)
      : sessions[0] ?? null);

  const warmupMinutes =
    typeof workout.warmup?.duration_minutes === "number" &&
    Number.isFinite(workout.warmup.duration_minutes) &&
    workout.warmup.duration_minutes > 0
      ? Math.round(workout.warmup.duration_minutes)
      : 0;

  if (todayObj) {
    const explicit = readPositiveInt(todayObj, DURATION_KEYS);
    if (explicit !== null) return explicit + warmupMinutes;
  }

  const exercises = collectWorkoutDayExercises(workout, todayObj);
  const explicitSum = exercises.reduce(
    (sum, ex) => sum + (readPositiveInt(ex, DURATION_KEYS) ?? 0),
    0,
  );
  if (explicitSum > 0) return explicitSum + warmupMinutes;

  if (exercises.length > 0) {
    return Math.max(15, exercises.length * 8) + warmupMinutes;
  }

  return 30 + warmupMinutes;
}

export function estimateWorkoutPlanEnergyKcal(
  workout: MemberWorkout,
  durationMinutes: number,
  weightKg?: number | null,
): number {
  if (
    typeof workout.today_calories_kcal === "number" &&
    Number.isFinite(workout.today_calories_kcal) &&
    workout.today_calories_kcal >= 0
  ) {
    return Math.round(workout.today_calories_kcal);
  }

  const todayObj =
    workout.today_workout && typeof workout.today_workout === "object"
      ? (workout.today_workout as Record<string, unknown>)
      : null;
  if (todayObj) {
    const explicit = readPositiveInt(todayObj, CALORIE_KEYS);
    if (explicit !== null) return explicit;
  }

  if (durationMinutes <= 0) return 0;

  const effectiveWeight =
    typeof weightKg === "number" && Number.isFinite(weightKg) && weightKg >= 25 && weightKg <= 300
      ? weightKg
      : DEFAULT_WEIGHT_KG;
  const intensity = resolveWorkoutIntensity(workout.level, workout.goal);
  const netMet = GYM_WORKOUT_NET_METS[intensity];
  return Math.max(1, Math.round(((netMet * 3.5 * effectiveWeight) / 200) * durationMinutes));
}

export type DayWorkoutGoalData = {
  completed: number;
  completedTarget: number;
  duration: number;
  durationTarget: number;
  warmupDurationMinutes: number;
  calories: number;
  caloriesTarget: number;
  consistency: number;
  consistencyTarget: number;
  monthlyCompletedDays: number;
  monthlyTargetDays: number;
  monthLabel: string;
  monthShort: string;
  todayAssignedCount: number;
  hasWorkoutToday: boolean;
  targets: WorkoutGoalTargets;
};

/**
 * Derives all 4 Workout Goal ring inputs and targets directly from today's real
 * assigned workouts (duration, energy, assigned/completed workouts) and
 * month-wise consistency. Never invents fake static targets.
 */
export function computeDayWorkoutGoalData(
  workouts: MemberWorkout[],
  options?: {
    weightKg?: number | null;
    today?: Date;
    completedWarmupMinutes?: number;
  },
): DayWorkoutGoalData {
  const today = options?.today ?? new Date();
  const list = Array.isArray(workouts) ? workouts : [];

  const todayAssigned = list.filter((w) => {
    if (typeof w.is_assigned_today === "boolean") return w.is_assigned_today;
    return isWorkoutScheduledOnDate(w, today);
  });

  let completedTodayCount = 0;
  let durationTarget = 0;
  let durationCompleted = 0;
  let warmupDurationMinutes = 0;
  let caloriesTarget = 0;
  let caloriesCompleted = 0;

  for (const w of todayAssigned) {
    const isDoneToday =
      typeof w.completed_today === "boolean"
        ? w.completed_today
        : (w.completion_status ?? "").toLowerCase().includes("complete");

    const plannedDur = estimateWorkoutPlanDurationMinutes(w, today);
    const plannedCal = estimateWorkoutPlanEnergyKcal(w, plannedDur, options?.weightKg);
    const wWarmup =
      typeof w.warmup?.duration_minutes === "number" &&
      Number.isFinite(w.warmup.duration_minutes) &&
      w.warmup.duration_minutes > 0
        ? Math.round(w.warmup.duration_minutes)
        : 0;

    durationTarget += plannedDur;
    warmupDurationMinutes += wWarmup;
    caloriesTarget += plannedCal;

    if (isDoneToday) {
      completedTodayCount += 1;
      const doneDur =
        typeof w.today_completed_duration_minutes === "number" &&
        Number.isFinite(w.today_completed_duration_minutes) &&
        w.today_completed_duration_minutes > 0
          ? Math.round(w.today_completed_duration_minutes)
          : plannedDur;
      const doneCal =
        typeof w.today_completed_calories_kcal === "number" &&
        Number.isFinite(w.today_completed_calories_kcal) &&
        w.today_completed_calories_kcal > 0
          ? Math.round(w.today_completed_calories_kcal)
          : plannedCal;
      durationCompleted += doneDur;
      caloriesCompleted += doneCal;
    }
  }

  // Credit completed warm-up minutes live into today's Workout Goal Duration before main workout finishes
  const extraWarmupDone =
    completedTodayCount === 0 &&
    typeof options?.completedWarmupMinutes === "number" &&
    Number.isFinite(options.completedWarmupMinutes) &&
    options.completedWarmupMinutes > 0
      ? Math.round(options.completedWarmupMinutes)
      : 0;
  if (extraWarmupDone > 0) {
    durationCompleted =
      durationTarget > 0
        ? Math.min(durationTarget, durationCompleted + extraWarmupDone)
        : durationCompleted + extraWarmupDone;
  }

  // Month-wise consistency (prefer exact backend monthly calculation when present)
  const withMonthly = list.find(
    (w) =>
      typeof w.monthly_target_days === "number" ||
      typeof w.monthly_completed_days === "number" ||
      typeof w.monthly_consistency === "number",
  );

  let monthLabel = withMonthly?.monthly_month_label?.trim() || formatMonthLabel(today);
  let monthlyCompletedDays = 0;
  let monthlyTargetDays = 0;
  let monthlyConsistency = 0;

  if (withMonthly) {
    monthlyCompletedDays = Math.max(0, Math.round(Number(withMonthly.monthly_completed_days ?? 0)));
    monthlyTargetDays = Math.max(0, Math.round(Number(withMonthly.monthly_target_days ?? 0)));
    if (typeof withMonthly.monthly_consistency === "number" && Number.isFinite(withMonthly.monthly_consistency)) {
      monthlyConsistency = Math.max(0, Math.min(100, Math.round(withMonthly.monthly_consistency)));
    } else if (monthlyTargetDays > 0) {
      monthlyConsistency = Math.max(
        0,
        Math.min(100, Math.round((monthlyCompletedDays / monthlyTargetDays) * 100)),
      );
    }
  } else if (list.length > 0) {
    // Client-side fallback for payloads without backend monthly fields (counts full calendar month)
    const year = today.getFullYear();
    const month = today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let scheduledDaysInMonth = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const cursor = new Date(year, month, day);
      if (list.some((w) => isWorkoutScheduledOnDate(w, cursor))) {
        scheduledDaysInMonth += 1;
      }
    }
    monthlyCompletedDays = completedTodayCount > 0 ? 1 : 0;
    monthlyTargetDays = Math.max(scheduledDaysInMonth, monthlyCompletedDays);
    monthlyConsistency =
      monthlyTargetDays > 0
        ? Math.max(0, Math.min(100, Math.round((monthlyCompletedDays / monthlyTargetDays) * 100)))
        : 0;
  }

  const monthShort = extractMonthShort(monthLabel);

  return {
    completed: completedTodayCount,
    completedTarget: todayAssigned.length,
    duration: durationCompleted,
    durationTarget,
    warmupDurationMinutes,
    calories: caloriesCompleted,
    caloriesTarget,
    consistency: monthlyConsistency,
    consistencyTarget: 100,
    monthlyCompletedDays,
    monthlyTargetDays,
    monthLabel,
    monthShort,
    todayAssignedCount: todayAssigned.length,
    hasWorkoutToday: todayAssigned.length > 0,
    targets: {
      durationMinutes: durationTarget,
      completedWorkouts: todayAssigned.length,
      consistencyPercent: 100,
      caloriesKcal: caloriesTarget,
    },
  };
}

export function formatWorkoutDuration(minutes: number, compactWholeHours = false): string {
  const safe = Math.max(0, Number.isFinite(minutes) ? Math.round(minutes) : 0);
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0) {
    if (compactWholeHours && mins === 0) return `${hrs}h`;
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
}

export function sanitizeWorkoutGoalMetric(value: unknown): WorkoutGoalMetric {
  if (
    value === "duration" ||
    value === "completed" ||
    value === "consistency" ||
    value === "calories"
  ) {
    return value;
  }
  return "duration";
}

export function sanitizeWorkoutGoalTarget(
  metric: WorkoutGoalMetric,
  rawValue: number,
): number {
  if (!Number.isFinite(rawValue) || rawValue < 0) {
    if (metric === "duration") return DEFAULT_WORKOUT_GOAL_TARGETS.durationMinutes;
    if (metric === "completed") return DEFAULT_WORKOUT_GOAL_TARGETS.completedWorkouts;
    if (metric === "consistency") return DEFAULT_WORKOUT_GOAL_TARGETS.consistencyPercent;
    return DEFAULT_WORKOUT_GOAL_TARGETS.caloriesKcal;
  }
  if (rawValue === 0) return metric === "consistency" ? 100 : 0;
  if (metric === "duration") return Math.round(clampNumber(rawValue, 1, 1200));
  if (metric === "completed") return Math.round(clampNumber(rawValue, 1, 60));
  if (metric === "consistency") return Math.round(clampNumber(rawValue, 10, 100));
  return Math.round(clampNumber(rawValue, 1, 20000));
}

export function sanitizeWorkoutGoalTargets(
  partial?: Partial<WorkoutGoalTargets> | null,
): WorkoutGoalTargets {
  return {
    durationMinutes:
      partial?.durationMinutes !== undefined
        ? sanitizeWorkoutGoalTarget("duration", partial.durationMinutes)
        : DEFAULT_WORKOUT_GOAL_TARGETS.durationMinutes,
    completedWorkouts:
      partial?.completedWorkouts !== undefined
        ? sanitizeWorkoutGoalTarget("completed", partial.completedWorkouts)
        : DEFAULT_WORKOUT_GOAL_TARGETS.completedWorkouts,
    consistencyPercent:
      partial?.consistencyPercent !== undefined
        ? sanitizeWorkoutGoalTarget("consistency", partial.consistencyPercent)
        : DEFAULT_WORKOUT_GOAL_TARGETS.consistencyPercent,
    caloriesKcal:
      partial?.caloriesKcal !== undefined
        ? sanitizeWorkoutGoalTarget("calories", partial.caloriesKcal)
        : DEFAULT_WORKOUT_GOAL_TARGETS.caloriesKcal,
  };
}

export function getWorkoutGoalStorageKey(userId?: string | null): string {
  const safeId = String(userId ?? "member").replace(/[^a-zA-Z0-9._-]/g, "_");
  return `workout-goal-pref-${safeId}`;
}

export function parseWorkoutGoalPreference(
  raw: string | null | undefined,
): WorkoutGoalPreference {
  if (!raw) {
    return {
      metric: DEFAULT_WORKOUT_GOAL_PREFERENCE.metric,
      targets: { ...DEFAULT_WORKOUT_GOAL_TARGETS },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") {
      return {
        metric: DEFAULT_WORKOUT_GOAL_PREFERENCE.metric,
        targets: { ...DEFAULT_WORKOUT_GOAL_TARGETS },
      };
    }
    return {
      metric: sanitizeWorkoutGoalMetric(parsed.metric),
      targets: sanitizeWorkoutGoalTargets(
        parsed.targets as Partial<WorkoutGoalTargets> | undefined,
      ),
    };
  } catch {
    return {
      metric: DEFAULT_WORKOUT_GOAL_PREFERENCE.metric,
      targets: { ...DEFAULT_WORKOUT_GOAL_TARGETS },
    };
  }
}

export type WorkoutGoalInput = {
  completed?: number | null;
  consistency?: number | null;
  calories?: number | null;
  duration?: number | null;
  monthlyCompletedDays?: number | null;
  monthlyTargetDays?: number | null;
  monthLabel?: string | null;
};

export type WorkoutGoalRingState = {
  metric: WorkoutGoalMetric;
  label: string;
  shortLabel: string;
  accentColor: string;
  trackColor: string;
  currentValue: number;
  targetValue: number;
  formattedCurrent: string;
  formattedTarget: string;
  centerValueText: string;
  targetSuffix: string;
  unit: string;
  percent: number;
  ringFillPercent: number;
  remainingText: string;
  isComplete: boolean;
};

export type WorkoutGoalSummaryComputation = {
  completed: number;
  completedGoal: number;
  completedPercent: number;
  completedBarPercent: number;
  consistency: number;
  consistencyGoal: number;
  consistencyPercent: number;
  consistencyBarPercent: number;
  monthlyCompletedDays: number | null;
  monthlyTargetDays: number | null;
  monthLabel: string | null;
  monthShort: string;
  calories: number;
  caloriesGoal: number;
  caloriesDisplay: string;
  caloriesGoalDisplay: string;
  caloriesPercent: number;
  caloriesBarPercent: number;
  duration: number;
  durationGoal: number;
  durationDisplay: string;
  durationGoalDisplay: string;
  durationPercent: number;
  durationBarPercent: number;
  activeRing: WorkoutGoalRingState;
};

/**
 * Computes the single selectable Workout Goal ring state alongside all 4
 * day-based workout completion metrics (no fake non-zero bars when value is 0,
 * and clean 0-target rest-day handling when no workout is assigned today).
 * Default ring is Total Duration ("duration").
 */
export function computeWorkoutGoalSummary(
  input: WorkoutGoalInput,
  selectedMetric: WorkoutGoalMetric = "duration",
  rawTargets?: Partial<WorkoutGoalTargets> | null,
  customDurationFormatter?: (minutes: number) => string,
): WorkoutGoalSummaryComputation {
  const metric = sanitizeWorkoutGoalMetric(selectedMetric);
  const targets = sanitizeWorkoutGoalTargets(rawTargets);

  const completed = Math.max(
    0,
    Number.isFinite(Number(input.completed)) ? Math.round(Number(input.completed)) : 0,
  );
  const consistency = Math.max(
    0,
    Math.min(100, Number.isFinite(Number(input.consistency)) ? Math.round(Number(input.consistency)) : 0),
  );
  const calories = Math.max(
    0,
    Number.isFinite(Number(input.calories)) ? Math.round(Number(input.calories)) : 0,
  );
  const duration = Math.max(
    0,
    Number.isFinite(Number(input.duration)) ? Math.round(Number(input.duration)) : 0,
  );

  const monthlyCompletedDays =
    typeof input.monthlyCompletedDays === "number" && Number.isFinite(input.monthlyCompletedDays)
      ? Math.max(0, Math.round(input.monthlyCompletedDays))
      : null;
  const monthlyTargetDays =
    typeof input.monthlyTargetDays === "number" && Number.isFinite(input.monthlyTargetDays)
      ? Math.max(0, Math.round(input.monthlyTargetDays))
      : null;
  const monthLabel =
    typeof input.monthLabel === "string" && input.monthLabel.trim().length > 0
      ? input.monthLabel.trim()
      : null;
  const monthShort = extractMonthShort(monthLabel);

  const completedPercent =
    targets.completedWorkouts > 0 ? Math.round((completed * 100) / targets.completedWorkouts) : 0;
  const completedBarPercent =
    targets.completedWorkouts > 0 && completed > 0 ? clampNumber(completedPercent, 4, 100) : 0;

  const consistencyPercent =
    targets.consistencyPercent > 0 ? Math.round((consistency * 100) / targets.consistencyPercent) : 0;
  const consistencyBarPercent = consistency > 0 ? clampNumber(consistencyPercent, 4, 100) : 0;

  const caloriesPercent =
    targets.caloriesKcal > 0 ? Math.round((calories * 100) / targets.caloriesKcal) : 0;
  const caloriesBarPercent =
    targets.caloriesKcal > 0 && calories > 0 ? clampNumber(caloriesPercent, 4, 100) : 0;

  const durationPercent =
    targets.durationMinutes > 0 ? Math.round((duration * 100) / targets.durationMinutes) : 0;
  const durationBarPercent =
    targets.durationMinutes > 0 && duration > 0 ? clampNumber(durationPercent, 4, 100) : 0;

  const durationDisplay = customDurationFormatter
    ? customDurationFormatter(duration)
    : formatWorkoutDuration(duration);
  const durationGoalDisplay = formatWorkoutDuration(targets.durationMinutes, true);
  const caloriesDisplay = formatInt(calories);
  const caloriesGoalDisplay = formatInt(targets.caloriesKcal);

  let activeRing: WorkoutGoalRingState;

  if (metric === "completed") {
    const hasGoal = targets.completedWorkouts > 0;
    const remaining = Math.max(0, targets.completedWorkouts - completed);
    const isComplete = hasGoal && completedPercent >= 100;
    const unitWord = targets.completedWorkouts === 1 ? "workout" : "workouts";
    activeRing = {
      metric: "completed",
      label: "Complete Workout",
      shortLabel: "WORKOUT",
      accentColor: "#E91E63",
      trackColor: "rgba(233, 30, 99, 0.16)",
      currentValue: completed,
      targetValue: targets.completedWorkouts,
      formattedCurrent: formatInt(completed),
      formattedTarget: formatInt(targets.completedWorkouts),
      centerValueText: `${formatInt(completed)} / ${formatInt(targets.completedWorkouts)}`,
      targetSuffix: hasGoal
        ? ` / ${formatInt(targets.completedWorkouts)} ${unitWord}`
        : " • No workout today",
      unit: unitWord,
      percent: completedPercent,
      ringFillPercent: hasGoal && completed > 0 ? clampNumber(completedPercent, 3, 100) : 0,
      remainingText: !hasGoal
        ? "No workout assigned today"
        : isComplete
          ? "Today's workout completed!"
          : `${remaining} ${remaining === 1 ? "workout" : "workouts"} left today`,
      isComplete,
    };
  } else if (metric === "consistency") {
    const hasMonthlyDays = monthlyTargetDays !== null && monthlyCompletedDays !== null;
    const isComplete = consistencyPercent >= 100 && (!hasMonthlyDays || monthlyTargetDays > 0);
    const monthSuffix = monthShort ? ` (${monthShort})` : "";
    const monthPhrase = monthShort || "this month";
    activeRing = {
      metric: "consistency",
      label: "Monthly Consistency",
      shortLabel: monthShort ? `${monthShort.toUpperCase()} MONTH` : "MONTHLY",
      accentColor: "#34C759",
      trackColor: "rgba(52, 199, 89, 0.16)",
      currentValue: consistency,
      targetValue: targets.consistencyPercent,
      formattedCurrent: `${consistency}%`,
      formattedTarget: hasMonthlyDays
        ? `${monthlyCompletedDays}/${monthlyTargetDays} days`
        : `${targets.consistencyPercent}%`,
      centerValueText: hasMonthlyDays
        ? `${monthlyCompletedDays}/${monthlyTargetDays} days`
        : `${consistency}%`,
      targetSuffix: hasMonthlyDays
        ? ` • ${monthlyCompletedDays}/${monthlyTargetDays} days${monthSuffix}`
        : ` / ${targets.consistencyPercent}%${monthSuffix}`,
      unit: "%",
      percent: consistencyPercent,
      ringFillPercent: consistency > 0 ? clampNumber(consistencyPercent, 3, 100) : 0,
      remainingText:
        hasMonthlyDays && monthlyTargetDays === 0
          ? `No workout days scheduled in ${monthPhrase} yet`
          : isComplete
            ? `100% consistent in ${monthPhrase}!`
            : hasMonthlyDays
              ? `${monthlyCompletedDays} of ${monthlyTargetDays} days completed in ${monthPhrase}`
              : `${Math.max(0, targets.consistencyPercent - consistency)}% more in ${monthPhrase}`,
      isComplete,
    };
  } else if (metric === "calories") {
    const hasGoal = targets.caloriesKcal > 0;
    const remainingKcal = Math.max(0, targets.caloriesKcal - calories);
    const isComplete = hasGoal && caloriesPercent >= 100;
    activeRing = {
      metric: "calories",
      label: "Active Energy",
      shortLabel: "ENERGY",
      accentColor: "#FF3B30",
      trackColor: "rgba(255, 59, 48, 0.16)",
      currentValue: calories,
      targetValue: targets.caloriesKcal,
      formattedCurrent: caloriesDisplay,
      formattedTarget: caloriesGoalDisplay,
      centerValueText: `${caloriesDisplay} kcal`,
      targetSuffix: hasGoal ? ` / ${caloriesGoalDisplay} kcal` : " kcal • Rest day",
      unit: "kcal",
      percent: caloriesPercent,
      ringFillPercent: hasGoal && calories > 0 ? clampNumber(caloriesPercent, 3, 100) : 0,
      remainingText: !hasGoal
        ? "No workout scheduled today"
        : isComplete
          ? "Today's energy goal reached!"
          : `${formatInt(remainingKcal)} kcal left today`,
      isComplete,
    };
  } else {
    const hasGoal = targets.durationMinutes > 0;
    const remainingMins = Math.max(0, targets.durationMinutes - duration);
    const isComplete = hasGoal && durationPercent >= 100;
    activeRing = {
      metric: "duration",
      label: "Total Duration",
      shortLabel: "DURATION",
      accentColor: "#007AFF",
      trackColor: "rgba(0, 122, 255, 0.16)",
      currentValue: duration,
      targetValue: targets.durationMinutes,
      formattedCurrent: durationDisplay,
      formattedTarget: durationGoalDisplay,
      centerValueText: durationDisplay,
      targetSuffix: hasGoal ? ` / ${durationGoalDisplay}` : " • Rest day",
      unit: "min",
      percent: durationPercent,
      ringFillPercent: hasGoal && duration > 0 ? clampNumber(durationPercent, 3, 100) : 0,
      remainingText: !hasGoal
        ? "No workout scheduled today"
        : isComplete
          ? "Today's duration reached!"
          : `${formatWorkoutDuration(remainingMins)} left today`,
      isComplete,
    };
  }

  return {
    completed,
    completedGoal: targets.completedWorkouts,
    completedPercent,
    completedBarPercent,
    consistency,
    consistencyGoal: targets.consistencyPercent,
    consistencyPercent,
    consistencyBarPercent,
    monthlyCompletedDays,
    monthlyTargetDays,
    monthLabel,
    monthShort,
    calories,
    caloriesGoal: targets.caloriesKcal,
    caloriesDisplay,
    caloriesGoalDisplay,
    caloriesPercent,
    caloriesBarPercent,
    duration,
    durationGoal: targets.durationMinutes,
    durationDisplay,
    durationGoalDisplay,
    durationPercent,
    durationBarPercent,
    activeRing,
  };
}
