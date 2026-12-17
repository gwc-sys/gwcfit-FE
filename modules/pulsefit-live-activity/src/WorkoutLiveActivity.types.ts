export interface LiveActivityCapabilities {
  platform: "android" | "ios" | "web" | "unknown";
  nativeModuleAvailable: boolean;
  canShowLockScreenLive: boolean;
  supportsDynamicIsland: boolean;
  reason: string | null;
}

export interface LiveActivityPayload {
  workoutName: string;
  activeMode?: "warmup" | "workout" | "goal" | string;
  modeLabel?: string;
  nextModeLabel?: string;
  isPaused?: boolean;
  liveTimerLabel?: string;
  warmupSummary?: string;
  workoutSummary?: string;
  goalSummary?: string;
  activeMetric: string;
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
  title: string;
  subtitle: string;
  body: string;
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
}

export interface LiveActivityActionEvent {
  action: "NEXT_METRIC" | "STOP_LIVE_TRACK" | string;
  timestampMs: number;
}

export interface SubscriptionHandle {
  remove: () => void;
}
