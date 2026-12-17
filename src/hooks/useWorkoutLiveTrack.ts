import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { getSharedWorkoutLiveTrackController } from "../services/workoutLiveTrackBridge";
import {
  computeWorkoutGoalSummary,
  type WorkoutGoalMetric,
  type WorkoutGoalTargets,
} from "../utils/workoutGoalMetrics";
import {
  buildLiveTrackSnapshot,
  computeElapsedSecondsFromStart,
  formatLockScreenStatusLabel,
  getNextLiveTrackMetric,
  getNextLiveTrackMode,
  type LiveTrackPillMode,
  type LiveTrackTransport,
  type WarmupLiveTelemetry,
  type WorkoutLiveTrackSnapshot,
  type WorkoutSessionLiveTelemetry,
} from "../utils/workoutLiveTrack";

export type UseWorkoutLiveTrackParams = {
  activeMetric: WorkoutGoalMetric;
  onSelectMetric: (metric: WorkoutGoalMetric) => void;
  targets: WorkoutGoalTargets;
  completed: number;
  consistency: number;
  calories: number;
  duration: number;
  monthlyCompletedDays?: number | null;
  monthlyTargetDays?: number | null;
  monthLabel?: string | null;
  workoutName?: string | null;
  warmupLive?: WarmupLiveTelemetry | null;
  workoutSessionLive?: WorkoutSessionLiveTelemetry | null;
  activeMode?: LiveTrackPillMode;
  onSelectMode?: (mode: LiveTrackPillMode) => void;
  onStopAll?: () => void;
  onOpenWorkoutScreen?: () => void;
};

export type WorkoutLiveTrackState = {
  isLiveTracking: boolean;
  activeMode: LiveTrackPillMode;
  snapshot: WorkoutLiveTrackSnapshot | null;
  liveSeconds: number;
  startedAtEpochMs: number | null;
  transport: LiveTrackTransport;
  lockScreenStatusText: string;
  lockScreenReason: string | null;
  toggleLiveTrack: () => void;
  startLiveTrack: (initialMode?: LiveTrackPillMode) => void;
  stopLiveTrack: () => void;
  cycleLiveMode: () => void;
  setLiveMode: (mode: LiveTrackPillMode) => void;
  cycleLiveMetric: () => void;
};

/**
 * Shared React hook coordinating the auto-triggered Live Track Dynamic Pill
 * (Warm-Up -> Workout -> Workout Goal) with native Lock Screen Live Activity
 * (Android ongoing chronometer notification / iOS ActivityKit Dynamic Island)
 * and local lock-screen notification fallback.
 */
export function useWorkoutLiveTrack(
  params: UseWorkoutLiveTrackParams,
): WorkoutLiveTrackState {
  const {
    activeMetric,
    onSelectMetric,
    targets,
    completed,
    consistency,
    calories,
    duration,
    monthlyCompletedDays,
    monthlyTargetDays,
    monthLabel,
    workoutName,
    warmupLive = null,
    workoutSessionLive = null,
    activeMode: controlledMode,
    onSelectMode,
    onStopAll,
    onOpenWorkoutScreen,
  } = params;

  const isSessionAutoActive = Boolean(warmupLive?.active || workoutSessionLive?.active);
  const [manualActive, setManualActive] = useState(false);
  const [localMode, setLocalMode] = useState<LiveTrackPillMode>(
    warmupLive?.active ? "warmup" : workoutSessionLive?.active ? "workout" : "warmup",
  );
  const [startedAtEpochMs, setStartedAtEpochMs] = useState<number | null>(null);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [transport, setTransport] = useState<LiveTrackTransport>("in_app_only");
  const [lockScreenReason, setLockScreenReason] = useState<string | null>(null);

  const isLiveTracking = isSessionAutoActive || manualActive;
  const resolvedMode: LiveTrackPillMode = controlledMode ?? localMode;

  const activeMetricRef = useRef<WorkoutGoalMetric>(activeMetric);
  activeMetricRef.current = activeMetric;
  const activeModeRef = useRef<LiveTrackPillMode>(resolvedMode);
  activeModeRef.current = resolvedMode;
  const isTrackingRef = useRef<boolean>(isLiveTracking);
  isTrackingRef.current = isLiveTracking;
  const startedAtRef = useRef<number | null>(startedAtEpochMs);
  startedAtRef.current = startedAtEpochMs;
  const warmupRef = useRef<WarmupLiveTelemetry | null>(warmupLive);
  warmupRef.current = warmupLive;
  const workoutSessionRef = useRef<WorkoutSessionLiveTelemetry | null>(workoutSessionLive);
  workoutSessionRef.current = workoutSessionLive;
  const onSelectMetricRef = useRef(onSelectMetric);
  onSelectMetricRef.current = onSelectMetric;
  const onSelectModeRef = useRef(onSelectMode);
  onSelectModeRef.current = onSelectMode;
  const onStopAllRef = useRef(onStopAll);
  onStopAllRef.current = onStopAll;
  const onOpenRef = useRef(onOpenWorkoutScreen);
  onOpenRef.current = onOpenWorkoutScreen;
  const lastSyncedKeyRef = useRef<string | null>(null);
  const wasAutoActiveRef = useRef<boolean>(false);

  const setResolvedMode = useCallback((next: LiveTrackPillMode) => {
    activeModeRef.current = next;
    if (onSelectModeRef.current) {
      onSelectModeRef.current(next);
    } else {
      setLocalMode(next);
    }
  }, []);

  const buildSyncKey = useCallback(
    (mode: LiveTrackPillMode, metric: WorkoutGoalMetric, startMs: number) =>
      [
        startMs,
        mode,
        metric,
        completed,
        consistency,
        calories,
        duration,
        targets.durationMinutes,
        targets.completedWorkouts,
        targets.consistencyPercent,
        targets.caloriesKcal,
        monthlyCompletedDays ?? "",
        monthlyTargetDays ?? "",
        monthLabel ?? "",
        workoutName ?? "",
        warmupRef.current?.active ? "1" : "0",
        warmupRef.current?.mode ?? "",
        warmupRef.current?.paused ? "p" : "r",
        warmupRef.current?.completedDrillsCount ?? 0,
        warmupRef.current?.drillName ?? "",
        warmupRef.current?.secondsLeft ?? 0,
        workoutSessionRef.current?.active ? "1" : "0",
        workoutSessionRef.current?.paused ? "p" : "r",
        workoutSessionRef.current?.exerciseName ?? "",
        workoutSessionRef.current?.doneSets ?? 0,
        workoutSessionRef.current?.restSeconds ?? 0,
      ].join("|"),
    [
      calories,
      completed,
      consistency,
      duration,
      monthLabel,
      monthlyCompletedDays,
      monthlyTargetDays,
      targets.caloriesKcal,
      targets.completedWorkouts,
      targets.consistencyPercent,
      targets.durationMinutes,
      workoutName,
    ],
  );

  const makeSnapshot = useCallback(
    (
      modeOverride?: LiveTrackPillMode,
      metricOverride?: WorkoutGoalMetric,
      startOverride?: number,
    ) => {
      const resolvedMetric = metricOverride ?? activeMetricRef.current;
      const modeToUse = modeOverride ?? activeModeRef.current;
      const startMs =
        startOverride ??
        startedAtRef.current ??
        warmupRef.current?.startedAtEpochMs ??
        workoutSessionRef.current?.startedAtEpochMs ??
        Date.now();
      const summary = computeWorkoutGoalSummary(
        {
          completed,
          consistency,
          calories,
          duration,
          monthlyCompletedDays,
          monthlyTargetDays,
          monthLabel,
        },
        resolvedMetric,
        targets,
      );
      return buildLiveTrackSnapshot({
        summary,
        activeMetric: resolvedMetric,
        activeMode: modeToUse,
        warmup: warmupRef.current,
        workoutSession: workoutSessionRef.current,
        workoutName,
        startedAtEpochMs: startMs,
        nowEpochMs: Date.now(),
      });
    },
    [
      calories,
      completed,
      consistency,
      duration,
      monthLabel,
      monthlyCompletedDays,
      monthlyTargetDays,
      targets,
      workoutName,
    ],
  );

  const stopLiveTrack = useCallback(() => {
    setManualActive(false);
    setStartedAtEpochMs(null);
    setLiveSeconds(0);
    setTransport("in_app_only");
    setLockScreenReason(null);
    startedAtRef.current = null;
    isTrackingRef.current = false;
    wasAutoActiveRef.current = false;
    lastSyncedKeyRef.current = null;
    onStopAllRef.current?.();
    void getSharedWorkoutLiveTrackController().stop();
  }, []);

  const startLiveTrack = useCallback(
    (initialMode?: LiveTrackPillMode) => {
      const startMs =
        warmupRef.current?.startedAtEpochMs ??
        workoutSessionRef.current?.startedAtEpochMs ??
        Date.now();
      const mode: LiveTrackPillMode =
        initialMode ??
        (warmupRef.current?.active
          ? "warmup"
          : workoutSessionRef.current?.active
            ? "workout"
            : "warmup");
      onSelectMetricRef.current("duration");
      activeMetricRef.current = "duration";
      setResolvedMode(mode);
      startedAtRef.current = startMs;
      isTrackingRef.current = true;
      lastSyncedKeyRef.current = buildSyncKey(mode, "duration", startMs);
      setStartedAtEpochMs(startMs);
      setLiveSeconds(computeElapsedSecondsFromStart(startMs, Date.now()));
      setManualActive(true);

      const snapshot = makeSnapshot(mode, "duration", startMs);
      void getSharedWorkoutLiveTrackController()
        .start(snapshot)
        .then((res) => {
          if (!isTrackingRef.current) return;
          setTransport(res.transport);
          setLockScreenReason(res.reason);
        });
    },
    [buildSyncKey, makeSnapshot, setResolvedMode],
  );

  const toggleLiveTrack = useCallback(() => {
    if (isTrackingRef.current) {
      stopLiveTrack();
    } else {
      startLiveTrack();
    }
  }, [startLiveTrack, stopLiveTrack]);

  const cycleLiveMode = useCallback(() => {
    const nextMode = getNextLiveTrackMode(activeModeRef.current);
    setResolvedMode(nextMode);
    if (isTrackingRef.current) {
      const startMs = startedAtRef.current ?? Date.now();
      lastSyncedKeyRef.current = buildSyncKey(nextMode, activeMetricRef.current, startMs);
      const snapshot = makeSnapshot(nextMode, activeMetricRef.current, startMs);
      void getSharedWorkoutLiveTrackController()
        .update(snapshot)
        .then((res) => {
          if (!isTrackingRef.current) return;
          setTransport(res.transport);
          setLockScreenReason(res.reason);
        });
    }
  }, [buildSyncKey, makeSnapshot, setResolvedMode]);

  const cycleLiveMetric = useCallback(() => {
    const nextMetric = getNextLiveTrackMetric(activeMetricRef.current);
    activeMetricRef.current = nextMetric;
    onSelectMetricRef.current(nextMetric);
    if (isTrackingRef.current) {
      const startMs = startedAtRef.current ?? Date.now();
      lastSyncedKeyRef.current = buildSyncKey(activeModeRef.current, nextMetric, startMs);
      const snapshot = makeSnapshot(activeModeRef.current, nextMetric, startMs);
      void getSharedWorkoutLiveTrackController()
        .update(snapshot)
        .then((res) => {
          if (!isTrackingRef.current) return;
          setTransport(res.transport);
          setLockScreenReason(res.reason);
        });
    }
  }, [buildSyncKey, makeSnapshot]);

  // AUTO-TRIGGER: Automatically start Dynamic Pill + Lock Screen when Warm-Up OR Workout starts,
  // and auto-stop cleanly when both finish/stop.
  useEffect(() => {
    if (isSessionAutoActive) {
      if (!wasAutoActiveRef.current) {
        wasAutoActiveRef.current = true;
        const startMs =
          startedAtRef.current ??
          warmupLive?.startedAtEpochMs ??
          workoutSessionLive?.startedAtEpochMs ??
          Date.now();
        const initialMode: LiveTrackPillMode = workoutSessionLive?.active
          ? "workout"
          : "warmup";
        setResolvedMode(initialMode);
        startedAtRef.current = startMs;
        isTrackingRef.current = true;
        setStartedAtEpochMs(startMs);
        setLiveSeconds(computeElapsedSecondsFromStart(startMs, Date.now()));
        lastSyncedKeyRef.current = buildSyncKey(initialMode, activeMetricRef.current, startMs);

        const snapshot = makeSnapshot(initialMode, activeMetricRef.current, startMs);
        void getSharedWorkoutLiveTrackController()
          .start(snapshot)
          .then((res) => {
            if (!isTrackingRef.current) return;
            setTransport(res.transport);
            setLockScreenReason(res.reason);
          });
      }
    } else if (wasAutoActiveRef.current && !manualActive) {
      wasAutoActiveRef.current = false;
      setStartedAtEpochMs(null);
      setLiveSeconds(0);
      setTransport("in_app_only");
      setLockScreenReason(null);
      startedAtRef.current = null;
      isTrackingRef.current = false;
      lastSyncedKeyRef.current = null;
      void getSharedWorkoutLiveTrackController().stop();
    }
  }, [
    isSessionAutoActive,
    manualActive,
    warmupLive?.startedAtEpochMs,
    workoutSessionLive?.active,
    workoutSessionLive?.startedAtEpochMs,
    buildSyncKey,
    makeSnapshot,
    setResolvedMode,
  ]);

  // Foreground 1-second visual timer derived from exact `startedAtEpochMs` (drift-free across locks)
  useEffect(() => {
    if (!isLiveTracking || startedAtEpochMs === null) return;
    const syncClock = () => {
      setLiveSeconds(computeElapsedSecondsFromStart(startedAtEpochMs, Date.now()));
    };
    syncClock();
    const interval = setInterval(syncClock, 1000);
    return () => clearInterval(interval);
  }, [isLiveTracking, startedAtEpochMs]);

  // Keep lock-screen pill synced whenever active mode, warmup/workout telemetry, or goal metrics change
  useEffect(() => {
    if (!isLiveTracking || startedAtEpochMs === null) return;
    const nextKey = buildSyncKey(resolvedMode, activeMetric, startedAtEpochMs);
    if (lastSyncedKeyRef.current === nextKey) return;
    lastSyncedKeyRef.current = nextKey;
    const snapshot = makeSnapshot(resolvedMode, activeMetric, startedAtEpochMs);
    void getSharedWorkoutLiveTrackController()
      .update(snapshot)
      .then((res) => {
        if (!isTrackingRef.current) return;
        setTransport(res.transport);
        setLockScreenReason(res.reason);
      });
  }, [
    isLiveTracking,
    startedAtEpochMs,
    resolvedMode,
    activeMetric,
    warmupLive?.active,
    warmupLive?.mode,
    warmupLive?.paused,
    warmupLive?.completedDrillsCount,
    warmupLive?.drillName,
    warmupLive?.secondsLeft,
    workoutSessionLive?.active,
    workoutSessionLive?.paused,
    workoutSessionLive?.exerciseName,
    workoutSessionLive?.doneSets,
    workoutSessionLive?.restSeconds,
    buildSyncKey,
    makeSnapshot,
  ]);

  // Push fresh lock-screen pill immediately when user locks/backgrounds phone;
  // resync exact elapsed seconds when returning to foreground.
  useEffect(() => {
    if (!isLiveTracking || startedAtEpochMs === null) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (!isTrackingRef.current || startedAtRef.current === null) return;
      setLiveSeconds(computeElapsedSecondsFromStart(startedAtRef.current, Date.now()));
      if (nextState === "inactive" || nextState === "background") {
        const snapshot = makeSnapshot(
          activeModeRef.current,
          activeMetricRef.current,
          startedAtRef.current,
        );
        void getSharedWorkoutLiveTrackController()
          .update(snapshot)
          .then((res) => {
            if (!isTrackingRef.current) return;
            setTransport(res.transport);
            setLockScreenReason(res.reason);
          });
      }
    });
    return () => sub.remove();
  }, [isLiveTracking, startedAtEpochMs, makeSnapshot]);

  // Respond to lock-screen interactive pill actions (Switch View: Warm-Up -> Workout -> Workout Goal, Stop, Open)
  useEffect(() => {
    const controller = getSharedWorkoutLiveTrackController();
    const sub = controller.subscribeActions((action) => {
      if (action === "next_metric") {
        cycleLiveMode();
      } else if (action === "stop") {
        stopLiveTrack();
      } else if (action === "open") {
        onOpenRef.current?.();
      }
    });
    return () => sub.remove();
  }, [cycleLiveMode, stopLiveTrack]);

  // Handle iOS Lock Screen Live Activity / Dynamic Island tap URL (`pulsefit://live-track/next`)
  useEffect(() => {
    if (!Linking?.addEventListener) return;
    const sub = Linking.addEventListener("url", (event) => {
      const url = typeof event?.url === "string" ? event.url : "";
      if (url.includes("live-track/next") && isTrackingRef.current) {
        cycleLiveMode();
      } else if (url.includes("live-track/stop") && isTrackingRef.current) {
        stopLiveTrack();
      }
    });
    return () => sub?.remove?.();
  }, [cycleLiveMode, stopLiveTrack]);

  const currentSnapshot = useMemo(() => {
    if (!isLiveTracking) return null;
    const startMs = startedAtEpochMs ?? Date.now();
    return makeSnapshot(resolvedMode, activeMetric, startMs);
  }, [
    isLiveTracking,
    startedAtEpochMs,
    resolvedMode,
    activeMetric,
    liveSeconds,
    warmupLive,
    workoutSessionLive,
    makeSnapshot,
  ]);

  return {
    isLiveTracking,
    activeMode: resolvedMode,
    snapshot: currentSnapshot,
    liveSeconds,
    startedAtEpochMs,
    transport,
    lockScreenStatusText: formatLockScreenStatusLabel(transport, Platform.OS),
    lockScreenReason,
    toggleLiveTrack,
    startLiveTrack,
    stopLiveTrack,
    cycleLiveMode,
    setLiveMode: setResolvedMode,
    cycleLiveMetric,
  };
}
