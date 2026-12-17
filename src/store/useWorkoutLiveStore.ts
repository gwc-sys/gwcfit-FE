import { create } from "zustand";
import {
  getNextLiveTrackMode,
  type LiveTrackPillMode,
  type WarmupLiveTelemetry,
  type WorkoutSessionLiveTelemetry,
} from "../utils/workoutLiveTrack";

type WorkoutLiveStoreState = {
  warmup: WarmupLiveTelemetry | null;
  workout: WorkoutSessionLiveTelemetry | null;
  activeMode: LiveTrackPillMode;
  sessionStartedAtEpochMs: number | null;
  stopSignal: number;
  syncWarmupLive: (telemetry: WarmupLiveTelemetry | null) => void;
  syncWorkoutLive: (telemetry: WorkoutSessionLiveTelemetry | null) => void;
  cyclePillMode: () => LiveTrackPillMode;
  setPillMode: (mode: LiveTrackPillMode) => void;
  stopAllLiveTracking: () => void;
};

export const useWorkoutLiveStore = create<WorkoutLiveStoreState>((set, get) => ({
  warmup: null,
  workout: null,
  activeMode: "warmup",
  sessionStartedAtEpochMs: null,
  stopSignal: 0,

  syncWarmupLive: (telemetry) =>
    set((state) => {
      const wasWarmupActive = Boolean(state.warmup?.active);
      const isWarmupActive = Boolean(telemetry?.active);
      const isWorkoutActive = Boolean(state.workout?.active);

      if (!telemetry) {
        return {
          warmup: null,
          sessionStartedAtEpochMs: isWorkoutActive ? state.sessionStartedAtEpochMs : null,
        };
      }

      const nextStartedAt =
        isWarmupActive
          ? state.sessionStartedAtEpochMs ?? telemetry.startedAtEpochMs ?? Date.now()
          : isWorkoutActive
            ? state.sessionStartedAtEpochMs
            : null;

      return {
        warmup: telemetry,
        activeMode: !wasWarmupActive && isWarmupActive ? "warmup" : state.activeMode,
        sessionStartedAtEpochMs: nextStartedAt,
      };
    }),

  syncWorkoutLive: (telemetry) =>
    set((state) => {
      const wasWorkoutActive = Boolean(state.workout?.active);
      const isWorkoutActive = Boolean(telemetry?.active);
      const isWarmupActive = Boolean(state.warmup?.active);

      if (!telemetry) {
        return {
          workout: null,
          sessionStartedAtEpochMs: isWarmupActive ? state.sessionStartedAtEpochMs : null,
        };
      }

      const nextStartedAt =
        isWorkoutActive
          ? state.sessionStartedAtEpochMs ?? telemetry.startedAtEpochMs ?? Date.now()
          : isWarmupActive
            ? state.sessionStartedAtEpochMs
            : null;

      return {
        workout: telemetry,
        activeMode: !wasWorkoutActive && isWorkoutActive ? "workout" : state.activeMode,
        sessionStartedAtEpochMs: nextStartedAt,
      };
    }),

  cyclePillMode: () => {
    const next = getNextLiveTrackMode(get().activeMode);
    set({ activeMode: next });
    return next;
  },

  setPillMode: (mode) => set({ activeMode: mode }),

  stopAllLiveTracking: () =>
    set((state) => ({
      warmup: state.warmup ? { ...state.warmup, active: false, mode: "idle", paused: false } : null,
      workout: state.workout ? { ...state.workout, active: false, paused: false } : null,
      sessionStartedAtEpochMs: null,
      stopSignal: state.stopSignal + 1,
    })),
}));
