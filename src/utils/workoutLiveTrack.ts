import {
  computeWorkoutGoalSummary,
  type WorkoutGoalInput,
  type WorkoutGoalMetric,
  type WorkoutGoalSummaryComputation,
  type WorkoutGoalTargets,
} from "./workoutGoalMetrics";

export const WORKOUT_LIVE_CHANNEL_ID = "workout-live-track";
export const WORKOUT_LIVE_NOTIFICATION_ID = "pulsefit-workout-live-track";
export const WORKOUT_LIVE_CATEGORY_ID = "workout-live-track-actions";
export const WORKOUT_LIVE_ACTION_NEXT_METRIC = "NEXT_METRIC";
export const WORKOUT_LIVE_ACTION_STOP = "STOP_LIVE_TRACK";

export type LiveTrackPillMode = "warmup" | "workout" | "goal";

export const LIVE_TRACK_MODE_ORDER: readonly LiveTrackPillMode[] = [
  "warmup",
  "workout",
  "goal",
];

export const LIVE_TRACK_METRIC_ORDER: readonly WorkoutGoalMetric[] = [
  "duration",
  "completed",
  "consistency",
  "calories",
];

export type LiveTrackTransport =
  | "native_live_activity"
  | "local_notification"
  | "in_app_only";

export type LiveTrackActionType = "next_metric" | "stop" | "open";

export type LiveTrackIslandIconName =
  | "time-outline"
  | "barbell-outline"
  | "trending-up-outline"
  | "flame-outline";

export type WarmupLiveTelemetry = {
  active: boolean;
  mode: "idle" | "active" | "drill_countdown" | "workout_countdown" | "done";
  paused: boolean;
  title: string;
  drillName: string;
  completedDrillsCount: number;
  totalDrillsCount: number;
  secondsLeft: number;
  totalSeconds: number;
  durationMinutes: number;
  startedAtEpochMs: number | null;
  completed: boolean;
  workoutName?: string | null;
};

export type WorkoutSessionLiveTelemetry = {
  active: boolean;
  paused: boolean;
  workoutPlanUuid: string;
  workoutName: string;
  exerciseName: string;
  exerciseIndex: number;
  totalExercises: number;
  doneSets: number;
  totalSets: number;
  restSeconds: number;
  startedAtEpochMs: number | null;
  elapsedSeconds: number;
};

export type WorkoutLiveTrackSnapshot = {
  workoutName: string;
  activeMode: LiveTrackPillMode;
  modeLabel: string;
  nextModeLabel: string;
  isPaused: boolean;
  liveTimerLabel: string;
  warmupSummary: string;
  workoutSummary: string;
  goalSummary: string;
  pillIcon: LiveTrackIslandIconName;
  pillAccentColor: string;
  pillTrackColor: string;
  pillText: string;
  activeMetric: WorkoutGoalMetric;
  activeLabel: string;
  activeShortLabel: string;
  accentColor: string;
  activePercent: number;
  ringFillPercent: number;
  activeCurrentFormatted: string;
  activeTargetFormatted: string;
  activeRemainingText: string;
  isComplete: boolean;
  startedAtEpochMs: number;
  elapsedSeconds: number;
  elapsedFormatted: string;
  islandIcon: LiveTrackIslandIconName;
  islandText: string;
  title: string;
  subtitle: string;
  body: string;
  // All 4 metrics included explicitly for Lock Screen & iOS Dynamic Island rendering
  durationDisplay: string;
  durationGoalDisplay: string;
  durationPercent: number;
  completed: number;
  completedGoal: number;
  completedPercent: number;
  consistency: number;
  consistencyGoal: number;
  consistencyPercent: number;
  caloriesDisplay: string;
  caloriesGoalDisplay: string;
  caloriesPercent: number;
};

export function getNextLiveTrackMode(current: LiveTrackPillMode): LiveTrackPillMode {
  const idx = LIVE_TRACK_MODE_ORDER.indexOf(current);
  if (idx < 0) return "warmup";
  return LIVE_TRACK_MODE_ORDER[(idx + 1) % LIVE_TRACK_MODE_ORDER.length];
}

export function getLiveTrackModeLabel(mode: LiveTrackPillMode): string {
  if (mode === "warmup") return "Warm-Up";
  if (mode === "workout") return "Workout";
  return "Workout Goal";
}

export function getNextLiveTrackMetric(current: WorkoutGoalMetric): WorkoutGoalMetric {
  const idx = LIVE_TRACK_METRIC_ORDER.indexOf(current);
  if (idx < 0) return "duration";
  return LIVE_TRACK_METRIC_ORDER[(idx + 1) % LIVE_TRACK_METRIC_ORDER.length];
}

export function formatLiveElapsedClock(totalSeconds: number): string {
  const safe = Math.max(0, Number.isFinite(totalSeconds) ? Math.floor(totalSeconds) : 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Timestamp-based elapsed calculation so the live timer never drifts when
 * the phone is locked or backgrounded (where JS `setInterval` pauses).
 */
export function computeElapsedSecondsFromStart(
  startedAtEpochMs: number | null | undefined,
  nowEpochMs: number = Date.now(),
): number {
  if (typeof startedAtEpochMs !== "number" || !Number.isFinite(startedAtEpochMs)) {
    return 0;
  }
  const diff = Math.floor((nowEpochMs - startedAtEpochMs) / 1000);
  return diff > 0 ? diff : 0;
}

export function getLiveIslandIconName(metric: WorkoutGoalMetric): LiveTrackIslandIconName {
  switch (metric) {
    case "completed":
      return "barbell-outline";
    case "consistency":
      return "trending-up-outline";
    case "calories":
      return "flame-outline";
    case "duration":
    default:
      return "time-outline";
  }
}

function shortLabel(text: string | null | undefined, maxLen = 18): string {
  const clean = (text ?? "").trim();
  if (!clean) return "";
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trim()}…`;
}

export function buildLiveTrackSnapshot(params: {
  summary?: WorkoutGoalSummaryComputation;
  input?: WorkoutGoalInput;
  targets?: Partial<WorkoutGoalTargets> | null;
  activeMetric: WorkoutGoalMetric;
  activeMode?: LiveTrackPillMode;
  warmup?: WarmupLiveTelemetry | null;
  workoutSession?: WorkoutSessionLiveTelemetry | null;
  workoutName?: string | null;
  startedAtEpochMs: number;
  nowEpochMs?: number;
}): WorkoutLiveTrackSnapshot {
  const nowMs = params.nowEpochMs ?? Date.now();
  const safeStartMs = Number.isFinite(params.startedAtEpochMs) ? params.startedAtEpochMs : nowMs;
  const elapsedSeconds = computeElapsedSecondsFromStart(safeStartMs, nowMs);
  const elapsedFormatted = formatLiveElapsedClock(elapsedSeconds);
  const workoutName =
    (params.workoutSession?.workoutName?.trim() ||
      params.warmup?.workoutName?.trim() ||
      (typeof params.workoutName === "string" ? params.workoutName.trim() : "")) ||
    "Live Workout";

  const summary =
    params.summary ??
    computeWorkoutGoalSummary(params.input ?? {}, params.activeMetric, params.targets);
  const { activeRing } = summary;
  const metric = activeRing.metric;

  const warmup = params.warmup ?? null;
  const workoutSession = params.workoutSession ?? null;

  const resolvedMode: LiveTrackPillMode =
    params.activeMode ??
    (warmup?.active ? "warmup" : workoutSession?.active ? "workout" : "goal");
  const modeLabel = getLiveTrackModeLabel(resolvedMode);
  const nextModeLabel = getLiveTrackModeLabel(getNextLiveTrackMode(resolvedMode));

  const consistencySummaryShort =
    summary.monthlyCompletedDays !== null && summary.monthlyTargetDays !== null
      ? `${summary.consistency}% (${summary.monthlyCompletedDays}/${summary.monthlyTargetDays}d${summary.monthShort ? ` ${summary.monthShort}` : ""})`
      : `${summary.consistency}% / ${summary.consistencyGoal}%`;

  // 1. Warm-Up summary & live timer
  const warmupClock = warmup?.active
    ? formatLiveElapsedClock(warmup.secondsLeft)
    : elapsedFormatted;
  const warmupSummary = warmup?.active
    ? warmup.paused
      ? `Paused (${warmup.completedDrillsCount}/${warmup.totalDrillsCount}) • ${warmupClock}`
      : warmup.mode === "drill_countdown"
        ? `Next drill in ${warmupClock} (${warmup.completedDrillsCount}/${warmup.totalDrillsCount})`
        : warmup.mode === "workout_countdown"
          ? `Done ✓ • Workout in ${warmupClock}`
          : `${shortLabel(warmup.drillName, 20)} (${warmup.completedDrillsCount}/${warmup.totalDrillsCount}) • ${warmupClock}`
    : warmup?.completed
      ? `Done (${warmup.durationMinutes}m) ✓`
      : warmup?.durationMinutes
        ? `${warmup.durationMinutes}m warm-up ready`
        : "Warm-up ready";

  // 2. Main Workout summary & live timer
  const workoutSeconds = workoutSession?.active
    ? Math.max(
        workoutSession.elapsedSeconds,
        workoutSession.startedAtEpochMs && !workoutSession.paused
          ? computeElapsedSecondsFromStart(workoutSession.startedAtEpochMs, nowMs)
          : workoutSession.elapsedSeconds,
      )
    : elapsedSeconds;
  const workoutClock = formatLiveElapsedClock(workoutSeconds);
  const workoutSummary = workoutSession?.active
    ? workoutSession.paused
      ? `Paused • ${workoutSession.doneSets}/${workoutSession.totalSets} sets • ${workoutClock}`
      : workoutSession.restSeconds > 0
        ? `Rest ${formatLiveElapsedClock(workoutSession.restSeconds)} • ${workoutSession.doneSets}/${workoutSession.totalSets} sets`
        : `${shortLabel(workoutSession.exerciseName, 18)} • ${workoutSession.doneSets}/${workoutSession.totalSets} sets • ${workoutClock}`
    : `${shortLabel(workoutName, 20)} • ${summary.completed}/${summary.completedGoal} done • ${elapsedFormatted}`;

  // 3. Workout Goal summary & live timer
  const goalMetricShort =
    metric === "duration"
      ? `${summary.durationDisplay}/${summary.durationGoalDisplay} (${summary.durationPercent}%)`
      : metric === "completed"
        ? `${summary.completed}/${summary.completedGoal} done (${summary.completedPercent}%)`
        : metric === "consistency"
          ? consistencySummaryShort
          : `${summary.caloriesDisplay} kcal (${summary.caloriesPercent}%)`;
  const goalSummary = `${goalMetricShort} • ${elapsedFormatted}`;

  const isPaused =
    resolvedMode === "warmup"
      ? Boolean(warmup?.active && warmup.paused)
      : resolvedMode === "workout"
        ? Boolean(workoutSession?.active && workoutSession.paused)
        : Boolean(
            (warmup?.active && warmup.paused) ||
              (workoutSession?.active && workoutSession.paused),
          );

  const liveTimerLabel =
    resolvedMode === "warmup"
      ? warmupClock
      : resolvedMode === "workout"
        ? workoutSession?.active && workoutSession.restSeconds > 0
          ? formatLiveElapsedClock(workoutSession.restSeconds)
          : workoutClock
        : elapsedFormatted;

  // Pill appearance (strict 8-color palette)
  let pillIcon: LiveTrackIslandIconName;
  let pillAccentColor: string;
  let pillTrackColor: string;
  let pillText: string;

  if (resolvedMode === "warmup") {
    pillIcon = "flame-outline";
    pillAccentColor = warmup?.mode === "workout_countdown" ? "#34C759" : "#FF3B30";
    pillTrackColor =
      warmup?.mode === "workout_countdown"
        ? "rgba(52, 199, 89, 0.16)"
        : "rgba(255, 59, 48, 0.14)";
    pillText = warmup?.active
      ? warmup.paused
        ? `Warm-Up • Paused • ${warmupClock}`
        : warmup.mode === "drill_countdown"
          ? `Warm-Up • Next in ${warmupClock}`
          : warmup.mode === "workout_countdown"
            ? `Warm-Up Done ✓ • ${warmupClock}`
            : `Warm-Up • ${shortLabel(warmup.drillName, 16)} • ${warmupClock}`
      : warmup?.completed
        ? `Warm-Up • Done (${warmup.durationMinutes}m) • ${elapsedFormatted}`
        : `Warm-Up • Ready • ${elapsedFormatted}`;
  } else if (resolvedMode === "workout") {
    pillIcon = "barbell-outline";
    pillAccentColor = "#E91E63";
    pillTrackColor = "rgba(233, 30, 99, 0.14)";
    pillText = workoutSession?.active
      ? workoutSession.paused
        ? `Workout • Paused • ${workoutClock}`
        : workoutSession.restSeconds > 0
          ? `Workout • Rest ${formatLiveElapsedClock(workoutSession.restSeconds)} • ${workoutSession.doneSets}/${workoutSession.totalSets}`
          : `Workout • ${shortLabel(workoutSession.exerciseName, 16)} • ${workoutClock}`
      : `Workout • ${shortLabel(workoutName, 16)} • ${elapsedFormatted}`;
  } else {
    pillIcon = getLiveIslandIconName(metric);
    pillAccentColor = activeRing.accentColor;
    pillTrackColor = activeRing.trackColor;
    pillText = `Goal • ${goalMetricShort} • ${elapsedFormatted}`;
  }

  const islandIcon = pillIcon;
  const islandText =
    params.activeMode !== undefined || warmup?.active || workoutSession?.active
      ? pillText
      : metric === "duration"
        ? `Total Duration • ${summary.durationDisplay} • ${elapsedFormatted}`
        : metric === "completed"
          ? `Workout • ${summary.completed}/${summary.completedGoal} • ${summary.completedPercent}%`
          : metric === "consistency"
            ? `Consistency • ${consistencySummaryShort}`
            : `Energy • ${summary.caloriesDisplay} kcal • ${summary.caloriesPercent}%`;

  const modeAwareTitle =
    params.activeMode !== undefined || warmup?.active || workoutSession?.active
      ? `${workoutName} • ${modeLabel}`
      : `${workoutName} • ${activeRing.label}`;

  const modeAwareSubtitle =
    resolvedMode === "warmup"
      ? `${warmupSummary}`
      : resolvedMode === "workout"
        ? `${workoutSummary}`
        : metric === "duration"
          ? `${summary.durationDisplay} / ${summary.durationGoalDisplay} (${summary.durationPercent}%) • ${elapsedFormatted}`
          : metric === "completed"
            ? `${summary.completed} / ${summary.completedGoal} ${summary.completedGoal === 1 ? "workout" : "workouts"} (${summary.completedPercent}%) • ${elapsedFormatted}`
            : metric === "consistency"
              ? `${consistencySummaryShort} • ${elapsedFormatted}`
              : `${summary.caloriesDisplay} / ${summary.caloriesGoalDisplay} kcal (${summary.caloriesPercent}%) • ${elapsedFormatted}`;

  const body =
    `Warm-Up: ${warmupSummary} | Workout: ${workoutSummary}\n` +
    `Duration: ${summary.durationDisplay}/${summary.durationGoalDisplay} (${summary.durationPercent}%) • ` +
    `Workout: ${summary.completed}/${summary.completedGoal} (${summary.completedPercent}%) • ` +
    `Consistency: ${consistencySummaryShort} • ` +
    `Energy: ${summary.caloriesDisplay}/${summary.caloriesGoalDisplay} kcal`;

  return {
    workoutName,
    activeMode: resolvedMode,
    modeLabel,
    nextModeLabel,
    isPaused,
    liveTimerLabel,
    warmupSummary,
    workoutSummary,
    goalSummary,
    pillIcon,
    pillAccentColor,
    pillTrackColor,
    pillText,
    activeMetric: metric,
    activeLabel:
      params.activeMode !== undefined || warmup?.active || workoutSession?.active
        ? modeLabel
        : activeRing.label,
    activeShortLabel:
      resolvedMode === "warmup"
        ? "WARM-UP"
        : resolvedMode === "workout"
          ? "WORKOUT"
          : activeRing.shortLabel,
    accentColor:
      params.activeMode !== undefined || warmup?.active || workoutSession?.active
        ? pillAccentColor
        : activeRing.accentColor,
    activePercent:
      resolvedMode === "warmup" && warmup && warmup.totalDrillsCount > 0
        ? Math.round((warmup.completedDrillsCount * 100) / warmup.totalDrillsCount)
        : resolvedMode === "workout" && workoutSession && workoutSession.totalSets > 0
          ? Math.round((workoutSession.doneSets * 100) / workoutSession.totalSets)
          : activeRing.percent,
    ringFillPercent:
      resolvedMode === "warmup" && warmup && warmup.totalDrillsCount > 0
        ? Math.min(100, Math.round((warmup.completedDrillsCount * 100) / warmup.totalDrillsCount))
        : resolvedMode === "workout" && workoutSession && workoutSession.totalSets > 0
          ? Math.min(100, Math.round((workoutSession.doneSets * 100) / workoutSession.totalSets))
          : activeRing.ringFillPercent,
    activeCurrentFormatted:
      resolvedMode === "warmup"
        ? warmup?.active
          ? `${warmup.completedDrillsCount}/${warmup.totalDrillsCount}`
          : warmup?.completed
            ? "Done"
            : "0/4"
        : resolvedMode === "workout" && workoutSession?.active
          ? `${workoutSession.doneSets}/${workoutSession.totalSets}`
          : activeRing.formattedCurrent,
    activeTargetFormatted:
      resolvedMode === "warmup"
        ? `${warmup?.durationMinutes ?? 7}m`
        : resolvedMode === "workout" && workoutSession?.active
          ? `${workoutSession.totalSets} sets`
          : activeRing.formattedTarget,
    activeRemainingText:
      resolvedMode === "warmup"
        ? warmupSummary
        : resolvedMode === "workout"
          ? workoutSummary
          : activeRing.remainingText,
    isComplete: activeRing.isComplete,
    startedAtEpochMs: safeStartMs,
    elapsedSeconds,
    elapsedFormatted,
    islandIcon,
    islandText,
    title: modeAwareTitle,
    subtitle: modeAwareSubtitle,
    body,
    durationDisplay: summary.durationDisplay,
    durationGoalDisplay: summary.durationGoalDisplay,
    durationPercent: summary.durationPercent,
    completed: summary.completed,
    completedGoal: summary.completedGoal,
    completedPercent: summary.completedPercent,
    consistency: summary.consistency,
    consistencyGoal: summary.consistencyGoal,
    consistencyPercent: summary.consistencyPercent,
    caloriesDisplay: summary.caloriesDisplay,
    caloriesGoalDisplay: summary.caloriesGoalDisplay,
    caloriesPercent: summary.caloriesPercent,
  };
}

export function formatLockScreenStatusLabel(
  transport: LiveTrackTransport,
  platform: string,
): string {
  if (transport === "native_live_activity") {
    return platform === "ios"
      ? "Dynamic Island & Lock Screen Live"
      : "Lock Screen Live Active";
  }
  if (transport === "local_notification") {
    return "Lock Screen Live Notification Active";
  }
  return "In-App Island Only";
}
