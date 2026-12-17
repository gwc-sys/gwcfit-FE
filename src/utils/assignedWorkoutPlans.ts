import type { MemberWorkout } from "../types/member";

export type AssignedPlanFilter = "all" | "active" | "completed";

export type AssignedExerciseItem = {
  name: string;
  slug: string | null;
  gender: string | null;
  sets: number;
  repsText: string;
  setsRepsCompact: string;
  setsRepsLong: string;
  restText: string | null;
  equipment: string | null;
  muscleGroup: string | null;
  completed: boolean;
};

export type AssignedWorkoutCardMeta = {
  planName: string;
  status: "completed" | "in_progress" | "assigned";
  statusLabel: string;
  isCompleted: boolean;
  focusTag: string | null;
  levelLabel: string | null;
  trainerLabel: string;
  durationMins: number | null;
  durationIsEstimated: boolean;
  exercises: AssignedExerciseItem[];
  totalExercises: number;
  totalSets: number;
  consistencyPercent: number;
  completedSessions: number;
  trainerNotes: string | null;
  isDefaultPlan: boolean;
  isScheduledToday: boolean;
  scheduledDaysLabel: string | null;
  weeklyFrequency: number;
  weeklyFrequencyLabel: string | null;
  completedThisWeek: number;
  repeatSummary: string | null;
};

const EXERCISE_FIELD_KEYS = ["name", "title", "exercise_name", "exercise"] as const;

function readString(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const val = record[key];
    if ((typeof val === "string" || typeof val === "number") && String(val).trim()) {
      return String(val).trim();
    }
  }
  return "";
}

function readPositiveNumber(record: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const num = Number(record[key]);
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  return null;
}

export function formatTitleCaseLabel(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  return cleaned
    .split(" ")
    .map((word) => {
      if (!word) return "";
      // Preserve common acronyms like HIIT, PPL, AMRAP, EMOM
      if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function formatTrainerAttribution(rawTrainer?: string | null): string {
  const cleaned = rawTrainer?.trim();
  if (!cleaned) return "Assigned by Coach";
  if (/^(trainer|coach)\b/i.test(cleaned)) {
    return `Assigned by ${cleaned}`;
  }
  return `Assigned by Coach ${cleaned}`;
}

export function formatCompactTrainerName(rawTrainer?: string | null, isDefaultPlan = false): string {
  const cleaned = rawTrainer?.trim();
  if (!cleaned) return isDefaultPlan ? "Default Plan" : "Coach";
  if (/^(trainer|coach)\b/i.test(cleaned)) {
    return cleaned;
  }
  return `Coach ${cleaned}`;
}

export function formatScheduledDaysCompact(days?: string[] | null): string | null {
  if (!Array.isArray(days) || days.length === 0) return null;
  const shorts = days
    .map((d) => String(d ?? "").trim().slice(0, 3))
    .filter(Boolean);
  if (shorts.length === 0) return null;
  if (shorts.length === 2) return `${shorts[0]} & ${shorts[1]}`;
  return shorts.join(" · ");
}

function isExerciseLikeObject(item: unknown): item is Record<string, unknown> {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const record = item as Record<string, unknown>;
  return Boolean(readString(record, EXERCISE_FIELD_KEYS));
}

function collectRawExerciseRecords(workout: MemberWorkout): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  const workoutRecord = workout as unknown as Record<string, unknown>;

  // 1. Nested exercises inside today_workout
  if (todayObj && Array.isArray(todayObj.exercises) && todayObj.exercises.length > 0) {
    for (const item of todayObj.exercises) {
      if (isExerciseLikeObject(item)) out.push(item);
    }
    if (out.length > 0) return out;
  }

  // 2. Direct exercises array on workout record (legacy/extended payloads)
  if (Array.isArray(workoutRecord.exercises) && workoutRecord.exercises.length > 0) {
    for (const item of workoutRecord.exercises) {
      if (isExerciseLikeObject(item)) out.push(item);
    }
    if (out.length > 0) return out;
  }

  // 3. workout.sessions: supports BOTH nested { exercises: [...] } AND flat exercise objects (PulseFit backend default)
  if (Array.isArray(workout.sessions) && workout.sessions.length > 0) {
    const nested: Record<string, unknown>[] = [];
    for (const session of workout.sessions) {
      if (session && typeof session === "object" && Array.isArray((session as Record<string, unknown>).exercises)) {
        for (const ex of (session as Record<string, unknown>).exercises as unknown[]) {
          if (isExerciseLikeObject(ex)) nested.push(ex);
        }
      }
    }
    if (nested.length > 0) return nested;

    const flat: Record<string, unknown>[] = [];
    for (const session of workout.sessions) {
      if (isExerciseLikeObject(session)) flat.push(session);
    }
    if (flat.length > 0) return flat;
  }

  // 4. workout.weekly_plan: supports BOTH nested { exercises: [...] } AND flat exercise objects
  if (Array.isArray(workout.weekly_plan) && workout.weekly_plan.length > 0) {
    const nested: Record<string, unknown>[] = [];
    for (const day of workout.weekly_plan) {
      if (day && typeof day === "object" && Array.isArray((day as Record<string, unknown>).exercises)) {
        for (const ex of (day as Record<string, unknown>).exercises as unknown[]) {
          if (isExerciseLikeObject(ex)) nested.push(ex);
        }
      }
    }
    if (nested.length > 0) return nested;

    const flat: Record<string, unknown>[] = [];
    for (const day of workout.weekly_plan) {
      if (isExerciseLikeObject(day)) flat.push(day);
    }
    if (flat.length > 0) return flat;
  }

  // 5. Fallback: today_workout itself might be a single exercise object from _extract_today_item(sessions)
  if (todayObj && isExerciseLikeObject(todayObj)) {
    return [todayObj];
  }

  return [];
}

export function extractAssignedWorkoutExercises(workout: MemberWorkout): AssignedExerciseItem[] {
  const defaultSets = workout.level?.toLowerCase().includes("begin") ? 3 : 3;
  const rawRecords = collectRawExerciseRecords(workout);

  return rawRecords.map((item) => {
    const name = readString(item, EXERCISE_FIELD_KEYS);
    const sets = readPositiveNumber(item, ["sets", "target_sets"]) ?? defaultSets;
    const rawReps = readString(item, ["reps", "target_reps", "rep_range"]) || "12";
    const repsNumericOnly = rawReps.replace(/\s*reps?$/i, "").trim();
    const repsText = /\b(rep|sec|s|min|m)\b/i.test(rawReps) ? rawReps : `${rawReps} reps`;
    const rawRest = readString(item, ["rest", "rest_time", "rest_seconds"]);
    const restText = rawRest
      ? /^\d+$/.test(rawRest)
        ? `${rawRest}s rest`
        : /rest/i.test(rawRest)
          ? rawRest
          : `${rawRest} rest`
      : null;
    const equipment = readString(item, ["equipment"]) || null;
    const muscleGroup = readString(item, ["group", "category", "focus", "muscle_group"]) || null;
    const slug = readString(item, ["slug", "exerciseId", "exercise_id"]) || null;
    const gender = readString(item, ["gender"]) || null;

    return {
      name,
      slug,
      gender,
      sets,
      repsText,
      setsRepsCompact: `${sets} × ${repsNumericOnly}`,
      setsRepsLong: `${sets} sets × ${repsText}`,
      restText,
      equipment: equipment && equipment.toLowerCase() !== "gym equipment" ? equipment : null,
      muscleGroup,
      completed: Boolean(item.completed),
    };
  });
}

export function resolveWorkoutPlanStatus(workout: MemberWorkout): {
  status: "completed" | "in_progress" | "assigned";
  statusLabel: string;
  isCompleted: boolean;
} {
  const lower = (workout.completion_status ?? "").toLowerCase();
  if (lower.includes("complete")) {
    return { status: "completed", statusLabel: "Completed", isCompleted: true };
  }
  if (lower.includes("progress")) {
    return { status: "in_progress", statusLabel: "In Progress", isCompleted: false };
  }
  return { status: "assigned", statusLabel: "Assigned", isCompleted: false };
}

export function buildAssignedWorkoutMeta(
  workout: MemberWorkout,
  fallbackTrainerName?: string | null,
): AssignedWorkoutCardMeta {
  const planName = workout.workout_plan_name?.trim() || "Assigned Workout";
  const statusInfo = resolveWorkoutPlanStatus(workout);
  const exercises = extractAssignedWorkoutExercises(workout);
  const totalExercises = exercises.length;
  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets, 0);

  // Deduplicate goal/focus badge when it repeats the plan title (e.g. "Back Workout" + "Back Workout")
  const rawGoal = workout.goal?.trim() || workout.category?.trim() || "";
  const goalMatchesName =
    rawGoal.length > 0 &&
    (rawGoal.toLowerCase() === planName.toLowerCase() ||
      planName.toLowerCase().includes(rawGoal.toLowerCase()));
  const focusTag = rawGoal && !goalMatchesName ? formatTitleCaseLabel(rawGoal) : null;

  const isDefaultPlan = Boolean(workout.is_default_plan || workout.workout_source === "default");
  const isScheduledToday = workout.is_assigned_today === true;
  const levelLabel = formatTitleCaseLabel(workout.level);
  const rawTrainer = isDefaultPlan
    ? workout.trainer_name ?? null
    : (workout.trainer_name ?? fallbackTrainerName ?? null);
  const trainerLabel =
    isDefaultPlan && !rawTrainer
      ? "PulseFit Default Plan"
      : formatTrainerAttribution(rawTrainer);

  const scheduledDaysLabel = formatScheduledDaysCompact(workout.scheduled_days);
  const weeklyFrequency =
    typeof workout.weekly_frequency === "number" && workout.weekly_frequency > 0
      ? Math.round(workout.weekly_frequency)
      : Array.isArray(workout.scheduled_days) && workout.scheduled_days.length > 0
        ? workout.scheduled_days.length
        : 1;
  const weeklyFrequencyLabel =
    isDefaultPlan || (Array.isArray(workout.scheduled_days) && workout.scheduled_days.length > 0)
      ? `${weeklyFrequency}x / wk`
      : null;
  const completedThisWeek = Math.max(0, Math.round(Number(workout.completed_this_week) || 0));
  const repeatSummary = workout.repeat_summary?.trim() || null;

  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  const explicitDuration =
    readPositiveNumber((todayObj ?? {}) as Record<string, unknown>, ["duration_minutes", "duration"]) ??
    readPositiveNumber(workout as unknown as Record<string, unknown>, ["duration_minutes", "duration"]);

  const durationMins = explicitDuration ?? (totalExercises > 0 ? Math.max(15, totalExercises * 8) : null);
  const durationIsEstimated = explicitDuration === null && durationMins !== null;

  const consistencyPercent = Math.max(
    0,
    Math.min(100, Math.round(Number(workout.weekly_consistency) || 0)),
  );
  const completedSessions = Math.max(0, Math.round(Number(workout.completed_workouts) || 0));
  const trainerNotes = workout.trainer_notes?.trim() ? workout.trainer_notes.trim() : null;

  return {
    planName,
    ...statusInfo,
    focusTag,
    levelLabel,
    trainerLabel,
    durationMins,
    durationIsEstimated,
    exercises,
    totalExercises,
    totalSets,
    consistencyPercent,
    completedSessions,
    trainerNotes,
    isDefaultPlan,
    isScheduledToday,
    scheduledDaysLabel,
    weeklyFrequency,
    weeklyFrequencyLabel,
    completedThisWeek,
    repeatSummary,
  };
}

export function filterAssignedWorkouts(
  workouts: MemberWorkout[],
  filter: AssignedPlanFilter,
): MemberWorkout[] {
  if (filter === "all") return workouts;
  return workouts.filter((w) => {
    const { isCompleted } = resolveWorkoutPlanStatus(w);
    return filter === "completed" ? isCompleted : !isCompleted;
  });
}
