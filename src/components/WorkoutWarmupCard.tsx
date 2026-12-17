import * as React from "react";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { MemberWorkoutWarmup } from "../types/member";
import type { WarmupLiveTelemetry } from "../utils/workoutLiveTrack";
import { resolveGenderExerciseMedia } from "../utils/genderWorkoutMedia";
import { resolveWarmupDrillSeconds } from "../utils/workoutWarmup";
import { GoogleWarmupSvg } from "./GoogleWarmupSvg";

export type WarmupRunnerMode =
  | "idle"
  | "active"
  | "drill_countdown"
  | "workout_countdown"
  | "done";

export const DEFAULT_WARMUP_TRANSITION_SECONDS = 60; // 1 minute auto-start timer

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

type Props = {
  warmup: MemberWorkoutWarmup | null;
  memberGender?: string | null;
  dark?: boolean;
  defaultExpanded?: boolean;
  dayContextLabel?: string | null;
  workoutCompleted?: boolean;
  workoutName?: string | null;
  externalStopSignal?: number;
  onStartMainWorkout?: () => void;
  onWarmupComplete?: (durationMinutes: number) => void;
  onLiveStateChange?: (telemetry: WarmupLiveTelemetry) => void;
  transitionSeconds?: number;
  drillSecondsOverride?: number;
};

function phaseAccentColor(phase: string): string {
  const lower = phase.toLowerCase();
  if (lower.includes("raise")) return "#FF3B30";
  if (lower.includes("mobilize") || lower.includes("activate")) return "#007AFF";
  return "#34C759";
}

function shortPhaseLabel(phase: string): string {
  const lower = phase.toLowerCase();
  if (lower.includes("raise")) return "Raise";
  if (lower.includes("mobilize") || lower.includes("activate")) return "Mobilize";
  return "Rehearse";
}

/**
 * Compact, timer-driven day-specific Warm-Up Routine card.
 * - Zero verbose coaching paragraphs or truncated chips.
 * - Zero NativeWind style callbacks on Pressable (all visual styling on inner Views for 100% iOS/Android/Web fidelity).
 * - Automatic green tick mark (✓) appears ONLY when each drill's countdown finishes (or main workout completes).
 * - Includes Start Warm-Up, Pause / Resume, Stop, 1-minute auto-next countdown, and manual Start Workout Now.
 */
export function WorkoutWarmupCard({
  warmup,
  memberGender,
  dark = false,
  defaultExpanded = false,
  dayContextLabel = null,
  workoutCompleted = false,
  workoutName = null,
  externalStopSignal = 0,
  onStartMainWorkout,
  onWarmupComplete,
  onLiveStateChange,
  transitionSeconds = DEFAULT_WARMUP_TRANSITION_SECONDS,
  drillSecondsOverride,
}: Props): React.ReactNode {
  const safeTransition = Math.max(1, Math.round(transitionSeconds));
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [completedDrills, setCompletedDrills] = useState<Record<string, boolean>>({});
  const [runnerMode, setRunnerMode] = useState<WarmupRunnerMode>("idle");
  const [isPaused, setIsPaused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [nextIndex, setNextIndex] = useState<number | null>(null);
  const [drillSecondsLeft, setDrillSecondsLeft] = useState(0);
  const [drillTotalSeconds, setDrillTotalSeconds] = useState(0);
  const [countdownSeconds, setCountdownSeconds] = useState(safeTransition);
  const [notifiedComplete, setNotifiedComplete] = useState(false);
  const [warmupStartedAtMs, setWarmupStartedAtMs] = useState<number | null>(null);
  const [lastStopSignal, setLastStopSignal] = useState(externalStopSignal);
  const [hasReportedLive, setHasReportedLive] = useState(false);

  const exercises = warmup && Array.isArray(warmup.exercises) ? warmup.exercises : [];
  const totalCount = exercises.length;

  const getDrillDuration = (idx: number): number => {
    if (typeof drillSecondsOverride === "number" && drillSecondsOverride > 0) {
      return Math.round(drillSecondsOverride);
    }
    const ex = exercises[idx];
    if (!ex) return 90;
    return typeof resolveWarmupDrillSeconds === "function"
      ? resolveWarmupDrillSeconds(ex)
      : (ex.duration_seconds ?? 90);
  };

  const drillKey = (idx: number) =>
    `${warmup?.profile_key ?? "warmup"}-${idx}-${exercises[idx]?.name ?? idx}`;

  // Reset active timer if member switches to a different day's warm-up profile
  const profileKey = warmup?.profile_key ?? "";
  useEffect(() => {
    setRunnerMode("idle");
    setIsPaused(false);
    setActiveIndex(0);
    setNextIndex(null);
    setDrillSecondsLeft(0);
    setDrillTotalSeconds(0);
    setCountdownSeconds(safeTransition);
    setWarmupStartedAtMs(null);
  }, [profileKey, safeTransition]);

  // Respond when user taps Stop on the floating Dynamic Pill or Lock Screen
  useEffect(() => {
    if (externalStopSignal !== lastStopSignal) {
      setLastStopSignal(externalStopSignal);
      if (
        runnerMode === "active" ||
        runnerMode === "drill_countdown" ||
        runnerMode === "workout_countdown"
      ) {
        setIsPaused(false);
        setNextIndex(null);
        setDrillSecondsLeft(0);
        setDrillTotalSeconds(0);
        setWarmupStartedAtMs(null);
        setRunnerMode("idle");
      }
    }
  }, [externalStopSignal, lastStopSignal, runnerMode]);

  // Report live warm-up timer & status to the Dynamic Pill & Lock Screen controller
  // (Only reports once this card has actually been started so idle cards never overwrite another active card.)
  useEffect(() => {
    if (!warmup || totalCount === 0 || !onLiveStateChange) return;
    const liveActive =
      !workoutCompleted &&
      (runnerMode === "active" ||
        runnerMode === "drill_countdown" ||
        runnerMode === "workout_countdown");
    if (!liveActive && !hasReportedLive) return;
    if (liveActive && !hasReportedLive) {
      setHasReportedLive(true);
    }
    const completedNow = exercises.reduce(
      (acc, _, idx) => acc + (workoutCompleted || completedDrills[drillKey(idx)] ? 1 : 0),
      0,
    );
    const currentDrill = exercises[activeIndex] ?? exercises[0];
    const nextDrill = nextIndex !== null ? exercises[nextIndex] : null;
    onLiveStateChange({
      active: liveActive,
      mode: runnerMode,
      paused: isPaused,
      title: warmup.title,
      drillName:
        runnerMode === "drill_countdown"
          ? nextDrill?.name ?? "Next Drill"
          : currentDrill?.name ?? warmup.title,
      completedDrillsCount: completedNow,
      totalDrillsCount: totalCount,
      secondsLeft: runnerMode === "active" ? drillSecondsLeft : countdownSeconds,
      totalSeconds: runnerMode === "active" ? drillTotalSeconds : safeTransition,
      durationMinutes: warmup.duration_minutes,
      startedAtEpochMs: liveActive ? warmupStartedAtMs ?? Date.now() : null,
      completed: Boolean(workoutCompleted || (completedNow === totalCount && totalCount > 0)),
      workoutName: workoutName ?? warmup.title,
    });
    if (!liveActive && hasReportedLive) {
      setHasReportedLive(false);
    }
  }, [
    runnerMode,
    isPaused,
    activeIndex,
    nextIndex,
    drillSecondsLeft,
    drillTotalSeconds,
    countdownSeconds,
    completedDrills,
    workoutCompleted,
    warmupStartedAtMs,
    hasReportedLive,
    warmup?.title,
    warmup?.duration_minutes,
    workoutName,
    totalCount,
    safeTransition,
  ]);

  // 1-second timer for active drill countdown & 1-minute auto-next break countdown
  useEffect(() => {
    if (
      isPaused ||
      (runnerMode !== "active" &&
        runnerMode !== "drill_countdown" &&
        runnerMode !== "workout_countdown")
    ) {
      return;
    }
    const timer = setInterval(() => {
      if (runnerMode === "active") {
        setDrillSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      } else {
        setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [runnerMode, isPaused]);

  // Automatic completion & auto-transition when drill timer OR 1-min countdown hits 00:00
  useEffect(() => {
    if (!warmup || totalCount === 0 || isPaused) return;

    if (runnerMode === "active" && drillTotalSeconds > 0 && drillSecondsLeft <= 0) {
      const doneKey = drillKey(activeIndex);
      setCompletedDrills((prev) => ({ ...prev, [doneKey]: true }));
      const upcoming = activeIndex + 1 < totalCount ? activeIndex + 1 : null;
      if (upcoming !== null) {
        setNextIndex(upcoming);
        setCountdownSeconds(safeTransition);
        setRunnerMode("drill_countdown");
      } else {
        if (!notifiedComplete) {
          setNotifiedComplete(true);
          onWarmupComplete?.(warmup.duration_minutes);
        }
        if (onStartMainWorkout) {
          setNextIndex(null);
          setCountdownSeconds(safeTransition);
          setRunnerMode("workout_countdown");
        } else {
          setRunnerMode("done");
        }
      }
      return;
    }

    if (countdownSeconds <= 0) {
      if (runnerMode === "drill_countdown" && nextIndex !== null) {
        const dur = getDrillDuration(nextIndex);
        setActiveIndex(nextIndex);
        setNextIndex(null);
        setDrillTotalSeconds(dur);
        setDrillSecondsLeft(dur);
        setRunnerMode("active");
      } else if (runnerMode === "workout_countdown") {
        setRunnerMode("done");
        onStartMainWorkout?.();
      }
    }
  }, [
    drillSecondsLeft,
    drillTotalSeconds,
    countdownSeconds,
    runnerMode,
    isPaused,
    activeIndex,
    nextIndex,
    totalCount,
    notifiedComplete,
    warmup,
    safeTransition,
    onWarmupComplete,
    onStartMainWorkout,
  ]);

  if (!warmup || totalCount === 0) {
    return null;
  }

  const isDrillAutoTicked = (idx: number) =>
    Boolean(workoutCompleted || completedDrills[drillKey(idx)]);

  const doneCount = exercises.reduce((acc, _, idx) => acc + (isDrillAutoTicked(idx) ? 1 : 0), 0);
  const allDone = doneCount === totalCount && totalCount > 0;
  const isRunning =
    runnerMode === "active" ||
    runnerMode === "drill_countdown" ||
    runnerMode === "workout_countdown";

  const handleStartWarmup = () => {
    setExpanded(true);
    let startIdx = exercises.findIndex((_, idx) => !completedDrills[drillKey(idx)]);
    if (startIdx < 0) {
      setCompletedDrills({});
      setNotifiedComplete(false);
      startIdx = 0;
    }
    const dur = getDrillDuration(startIdx);
    setActiveIndex(startIdx);
    setNextIndex(null);
    setDrillTotalSeconds(dur);
    setDrillSecondsLeft(dur);
    setCountdownSeconds(safeTransition);
    setWarmupStartedAtMs((prev) => prev ?? Date.now());
    setIsPaused(false);
    setRunnerMode("active");
  };

  const handleTogglePauseResume = () => {
    setIsPaused((prev) => !prev);
  };

  const handleStopWarmup = () => {
    setIsPaused(false);
    setNextIndex(null);
    setDrillSecondsLeft(0);
    setDrillTotalSeconds(0);
    setWarmupStartedAtMs(null);
    setRunnerMode(allDone ? "done" : "idle");
  };

  const handleStartNextDrillNow = () => {
    if (nextIndex !== null) {
      const dur = getDrillDuration(nextIndex);
      setActiveIndex(nextIndex);
      setNextIndex(null);
      setDrillTotalSeconds(dur);
      setDrillSecondsLeft(dur);
      setIsPaused(false);
      setRunnerMode("active");
    }
  };

  const handleInstantStartMainWorkout = () => {
    setIsPaused(false);
    setNextIndex(null);
    setRunnerMode(allDone ? "done" : "idle");
    onStartMainWorkout?.();
  };

  const surfaceBg = dark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 122, 255, 0.05)";
  const cardBorder = dark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 122, 255, 0.18)";
  const rowBg = dark ? "#1C1C1E" : "#FFFFFF";
  const rowBorder = dark ? "rgba(255, 255, 255, 0.10)" : "rgba(28, 28, 30, 0.10)";
  const textPrimary = dark ? "#FFFFFF" : "#1C1C1E";
  const textSecondary = dark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 28, 30, 0.64)";
  const textTertiary = dark ? "rgba(255, 255, 255, 0.48)" : "rgba(28, 28, 30, 0.48)";

  const activeDrill = exercises[activeIndex] ?? exercises[0];
  const upcomingDrill = nextIndex !== null ? exercises[nextIndex] : null;
  const activeProgressPct =
    runnerMode === "active" && drillTotalSeconds > 0
      ? Math.max(0, Math.min(100, Math.round(((drillTotalSeconds - drillSecondsLeft) / drillTotalSeconds) * 100)))
      : Math.max(0, Math.min(100, Math.round(((safeTransition - countdownSeconds) / safeTransition) * 100)));

  return (
    <View
      testID={`warmup-card-${warmup.profile_key}`}
      style={[
        styles.container,
        {
          backgroundColor: surfaceBg,
          borderColor:
            allDone || workoutCompleted
              ? "rgba(52, 199, 89, 0.45)"
              : isRunning
                ? "rgba(233, 30, 99, 0.42)"
                : cardBorder,
        },
      ]}
    >
      {/* Compact 2-Line Header */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? "Collapse" : "Expand"} ${warmup.title}`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={styles.headerHit}
      >
        <View style={styles.headerRow}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor:
                  allDone || workoutCompleted
                    ? "rgba(52, 199, 89, 0.16)"
                    : "rgba(233, 30, 99, 0.14)",
              },
            ]}
          >
            {allDone || workoutCompleted ? (
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
            ) : typeof GoogleWarmupSvg === "function" ? (
              <GoogleWarmupSvg name={warmup.svg_icon} size={19} color="#E91E63" />
            ) : (
              <Ionicons name="flame-outline" size={18} color="#E91E63" />
            )}
          </View>

          <View style={styles.headerCopy}>
            <Text style={[styles.titleText, { color: textPrimary }]} numberOfLines={1}>
              {warmup.title}
            </Text>
            <Text style={[styles.metaText, { color: textSecondary }]} numberOfLines={1}>
              {`${dayContextLabel ? `${dayContextLabel} • ` : ""}${warmup.duration_minutes} min • ${totalCount} drills`}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <View
              style={[
                styles.progressPill,
                {
                  backgroundColor:
                    allDone || workoutCompleted
                      ? "rgba(52, 199, 89, 0.16)"
                      : dark
                        ? "rgba(255, 255, 255, 0.08)"
                        : "rgba(28, 28, 30, 0.06)",
                },
              ]}
            >
              {allDone || workoutCompleted ? (
                <View style={styles.donePillInner}>
                  <Ionicons name="checkmark" size={12} color="#34C759" />
                  <Text style={[styles.progressPillText, { color: "#34C759" }]}>Done</Text>
                </View>
              ) : (
                <Text style={[styles.progressPillText, { color: textPrimary }]}>
                  {`${doneCount}/${totalCount}`}
                </Text>
              )}
            </View>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={textSecondary}
            />
          </View>
        </View>
      </Pressable>

      {/* Idle / Completed Action Row (All styling on inner Views -> 100% visible on iOS/Android/Web) */}
      {workoutCompleted ? (
        <View style={styles.completedBanner}>
          <Ionicons name="checkmark-circle" size={15} color="#34C759" />
          <Text style={styles.completedBannerText}>
            {`Warm-up (${warmup.duration_minutes} min) completed`}
          </Text>
        </View>
      ) : !isRunning ? (
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              allDone ? "Repeat Warm-Up" : doneCount > 0 ? "Resume Warm-Up" : "Start Warm-Up"
            }
            onPress={handleStartWarmup}
            style={styles.btnHitFlex}
          >
            <View
              style={[
                styles.primaryActionVisual,
                allDone && styles.primaryActionVisualDone,
              ]}
            >
              {typeof GoogleWarmupSvg === "function" ? (
                <GoogleWarmupSvg
                  name="local_fire_department"
                  size={15}
                  color={allDone ? "#34C759" : "#FFFFFF"}
                />
              ) : (
                <Ionicons
                  name="flame"
                  size={15}
                  color={allDone ? "#34C759" : "#FFFFFF"}
                />
              )}
              <Text
                style={[
                  styles.primaryActionText,
                  allDone && { color: "#34C759" },
                ]}
              >
                {allDone ? "Repeat Warm-Up" : doneCount > 0 ? "Resume Warm-Up" : "Start Warm-Up"}
              </Text>
            </View>
          </Pressable>

          {onStartMainWorkout ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start Workout Now"
              onPress={handleInstantStartMainWorkout}
              style={styles.btnHitFlex}
            >
              <View
                style={[
                  styles.secondaryActionVisual,
                  {
                    backgroundColor: allDone ? "#E91E63" : rowBg,
                    borderColor: allDone ? "#E91E63" : rowBorder,
                  },
                ]}
              >
                <Ionicons
                  name="play"
                  size={13}
                  color={allDone ? "#FFFFFF" : "#007AFF"}
                />
                <Text
                  style={[
                    styles.secondaryActionText,
                    { color: allDone ? "#FFFFFF" : textPrimary },
                  ]}
                  numberOfLines={1}
                >
                  Start Workout
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* LIVE TIMER PANEL (Active Drill Countdown OR 1-Min Auto-Next Countdown + Pause/Resume + Stop) */}
      {!workoutCompleted && isRunning ? (
        <View
          testID={
            runnerMode === "active"
              ? "warmup-active-panel"
              : runnerMode === "drill_countdown"
                ? "warmup-drill-countdown"
                : "warmup-workout-countdown"
          }
          style={[
            styles.runnerPanel,
            {
              backgroundColor: rowBg,
              borderColor: isPaused
                ? "rgba(0, 122, 255, 0.42)"
                : runnerMode === "workout_countdown"
                  ? "rgba(52, 199, 89, 0.45)"
                  : runnerMode === "drill_countdown"
                    ? "rgba(0, 122, 255, 0.40)"
                    : "rgba(233, 30, 99, 0.40)",
            },
          ]}
        >
          <View style={styles.runnerTopRow}>
            <View
              style={[
                styles.runnerStatusPill,
                {
                  backgroundColor: isPaused
                    ? "rgba(0, 122, 255, 0.14)"
                    : runnerMode === "workout_countdown"
                      ? "rgba(52, 199, 89, 0.16)"
                      : runnerMode === "drill_countdown"
                        ? "rgba(0, 122, 255, 0.14)"
                        : "rgba(233, 30, 99, 0.14)",
                },
              ]}
            >
              <Text
                style={[
                  styles.runnerStatusText,
                  {
                    color: isPaused
                      ? "#007AFF"
                      : runnerMode === "workout_countdown"
                        ? "#34C759"
                        : runnerMode === "drill_countdown"
                          ? "#007AFF"
                          : "#E91E63",
                  },
                ]}
              >
                {isPaused
                  ? "PAUSED"
                  : runnerMode === "active"
                    ? `DRILL ${activeIndex + 1} OF ${totalCount}`
                    : runnerMode === "drill_countdown"
                      ? "NEXT IN 1 MIN"
                      : "WARM-UP DONE ✓"}
              </Text>
            </View>

            <View style={styles.clockBadge}>
              <Ionicons
                name="time-outline"
                size={14}
                color={
                  runnerMode === "workout_countdown"
                    ? "#34C759"
                    : runnerMode === "drill_countdown"
                      ? "#007AFF"
                      : "#E91E63"
                }
              />
              <Text
                style={[
                  styles.clockText,
                  {
                    color:
                      runnerMode === "workout_countdown"
                        ? "#34C759"
                        : runnerMode === "drill_countdown"
                          ? "#007AFF"
                          : textPrimary,
                  },
                ]}
              >
                {formatCountdownClock(
                  runnerMode === "active" ? drillSecondsLeft : countdownSeconds,
                )}
              </Text>
            </View>
          </View>

          <Text style={[styles.runnerHeadline, { color: textPrimary }]} numberOfLines={1}>
            {runnerMode === "active"
              ? activeDrill?.name ?? "Warm-Up"
              : runnerMode === "drill_countdown"
                ? `Next: ${upcomingDrill?.name ?? "Next Drill"}`
                : `Main workout starts in ${formatCountdownClock(countdownSeconds)}`}
          </Text>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${activeProgressPct}%`,
                  backgroundColor:
                    runnerMode === "workout_countdown"
                      ? "#34C759"
                      : runnerMode === "drill_countdown"
                        ? "#007AFF"
                        : "#E91E63",
                },
              ]}
            />
          </View>

          {/* Controls: Pause/Resume + Stop + Instant Next/Start Workout */}
          <View style={styles.runnerControlsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPaused ? "Resume Warm-Up" : "Pause Warm-Up"}
              onPress={handleTogglePauseResume}
              style={styles.btnHitFlex}
            >
              <View
                style={[
                  styles.controlBtnVisual,
                  {
                    backgroundColor: isPaused ? "#34C759" : "#007AFF",
                    borderColor: isPaused ? "#34C759" : "#007AFF",
                  },
                ]}
              >
                <Ionicons name={isPaused ? "play" : "pause"} size={14} color="#FFFFFF" />
                <Text style={styles.controlBtnTextLight}>
                  {isPaused ? "Resume" : "Pause"}
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop Warm-Up"
              onPress={handleStopWarmup}
              style={styles.btnHitFlex}
            >
              <View
                style={[
                  styles.controlBtnVisual,
                  {
                    backgroundColor: "rgba(255, 59, 48, 0.12)",
                    borderColor: "rgba(255, 59, 48, 0.32)",
                  },
                ]}
              >
                <Ionicons name="stop" size={13} color="#FF3B30" />
                <Text style={[styles.controlBtnTextLight, { color: "#FF3B30" }]}>Stop</Text>
              </View>
            </Pressable>

            {runnerMode === "drill_countdown" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Start Next Warm-Up Now"
                onPress={handleStartNextDrillNow}
                style={styles.btnHitFlex}
              >
                <View
                  style={[
                    styles.controlBtnVisual,
                    { backgroundColor: "#E91E63", borderColor: "#E91E63" },
                  ]}
                >
                  <Ionicons name="play-skip-forward" size={13} color="#FFFFFF" />
                  <Text style={styles.controlBtnTextLight}>Next</Text>
                </View>
              </Pressable>
            ) : onStartMainWorkout ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Start Workout Now"
                onPress={handleInstantStartMainWorkout}
                style={styles.btnHitFlex}
              >
                <View
                  style={[
                    styles.controlBtnVisual,
                    { backgroundColor: "#E91E63", borderColor: "#E91E63" },
                  ]}
                >
                  <Ionicons name="play" size={13} color="#FFFFFF" />
                  <Text style={styles.controlBtnTextLight} numberOfLines={1}>
                    Workout
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Compact Drills List (No manual checkboxes; tick mark appears automatically on timer finish!) */}
      {expanded ? (
        <View style={styles.drillsList}>
          {exercises.map((ex, idx) => {
            const key = drillKey(idx);
            const autoTicked = isDrillAutoTicked(idx);
            const isCurrent = runnerMode === "active" && activeIndex === idx;
            const phaseColor = phaseAccentColor(ex.phase);
            const drillSecs = getDrillDuration(idx);
            const media =
              typeof resolveGenderExerciseMedia === "function"
                ? resolveGenderExerciseMedia({
                    memberGender: memberGender ?? ex.gender ?? null,
                    sessionGender: ex.gender ?? null,
                    slug: ex.slug,
                    name: ex.name,
                    group: warmup.workout_match_label,
                  })
                : null;
            return (
              <View
                key={key}
                testID={`warmup-drill-row-${idx}`}
                style={[
                  styles.drillRow,
                  {
                    backgroundColor: rowBg,
                    borderColor: isCurrent
                      ? "#E91E63"
                      : autoTicked
                        ? "rgba(52, 199, 89, 0.42)"
                        : rowBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.drillThumbBox,
                    { borderColor: autoTicked ? "#34C759" : rowBorder },
                  ]}
                >
                  {media?.image ? (
                    <Image
                      source={media.image}
                      style={styles.drillThumbImage}
                      resizeMode="cover"
                      accessibilityLabel={`${media.gender} ${ex.name} warm-up`}
                    />
                  ) : typeof GoogleWarmupSvg === "function" ? (
                    <GoogleWarmupSvg name={ex.svg_icon} size={20} color={phaseColor} />
                  ) : (
                    <Ionicons name="flame-outline" size={16} color={phaseColor} />
                  )}
                </View>

                <View style={styles.drillCopy}>
                  <Text
                    style={[
                      styles.drillName,
                      { color: textPrimary },
                      autoTicked && styles.drillNameDone,
                    ]}
                    numberOfLines={1}
                  >
                    {ex.name}
                  </Text>
                  <View style={styles.drillSubLine}>
                    <View style={[styles.phaseDot, { backgroundColor: phaseColor }]} />
                    <Text style={[styles.drillSubText, { color: textSecondary }]} numberOfLines={1}>
                      {`${shortPhaseLabel(ex.phase)} • ${ex.prescription}`}
                    </Text>
                  </View>
                </View>

                {/* Automatic Status Indicator (Green ✓ ONLY when timer completes / workout completed) */}
                <View style={styles.drillStatusCol}>
                  {autoTicked ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color="#34C759"
                      accessibilityLabel={`${ex.name} completed`}
                    />
                  ) : isCurrent ? (
                    <View style={styles.liveDrillBadge}>
                      <Text style={styles.liveDrillBadgeText}>
                        {isPaused ? "Paused" : formatCountdownClock(drillSecondsLeft)}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.drillTimeText, { color: textTertiary }]}>
                      {formatCountdownClock(drillSecs)}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
    gap: 9,
  },
  headerHit: {
    minHeight: 44,
    justifyContent: "center",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  titleText: {
    fontSize: 14,
    fontWeight: "700",
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  progressPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  donePillInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  progressPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  completedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(52, 199, 89, 0.12)",
  },
  completedBannerText: {
    color: "#34C759",
    fontSize: 12,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  btnHitFlex: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
  },
  primaryActionVisual: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 11,
    backgroundColor: "#E91E63",
    paddingHorizontal: 12,
  },
  primaryActionVisualDone: {
    backgroundColor: "rgba(52, 199, 89, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.35)",
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryActionVisual: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  secondaryActionText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  runnerPanel: {
    borderRadius: 13,
    borderWidth: 1.5,
    padding: 10,
    gap: 7,
  },
  runnerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  runnerStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  runnerStatusText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  clockBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  clockText: {
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  runnerHeadline: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(128, 128, 128, 0.18)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  runnerControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  controlBtnVisual: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  controlBtnTextLight: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  drillsList: {
    gap: 6,
  },
  drillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 11,
    borderWidth: 1,
  },
  drillThumbBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "rgba(0, 122, 255, 0.08)",
  },
  drillThumbImage: {
    width: 38,
    height: 38,
    borderRadius: 9,
  },
  drillCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  drillName: {
    fontSize: 13,
    fontWeight: "700",
  },
  drillNameDone: {
    textDecorationLine: "line-through",
    opacity: 0.65,
  },
  drillSubLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  phaseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  drillSubText: {
    fontSize: 11,
    fontWeight: "600",
  },
  drillStatusCol: {
    alignItems: "flex-end",
    justifyContent: "center",
    minWidth: 42,
  },
  liveDrillBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  liveDrillBadgeText: {
    color: "#E91E63",
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  drillTimeText: {
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
