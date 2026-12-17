import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
  LIVE_TRACK_MODE_ORDER,
  getLiveTrackModeLabel,
  type LiveTrackIslandIconName,
  type LiveTrackPillMode,
} from "../utils/workoutLiveTrack";

export type WorkoutLivePillProps = {
  visible: boolean;
  activeMode: LiveTrackPillMode;
  pillText: string;
  pillIcon: LiveTrackIslandIconName;
  accentColor: string;
  trackColor: string;
  lockScreenCaption?: string | null;
  lockScreenIsLive?: boolean;
  dark?: boolean;
  onCycleMode: () => void;
  onStop: () => void;
};

/**
 * Floating Dynamic Pill for live Warm-Up, Workout & Workout Goal tracking.
 * - Appears ONLY when Warm-Up or Main Workout is actively running.
 * - Tapping the pill cycles: Warm-Up -> Workout -> Workout Goal -> Warm-Up.
 * - Zero Pressable style callbacks (100% crisp on iOS, Android, and Web).
 * - Strictly adheres to the 8-color PulseFit mobile palette.
 */
export function WorkoutLivePill({
  visible,
  activeMode,
  pillText,
  pillIcon,
  accentColor,
  trackColor,
  lockScreenCaption = null,
  lockScreenIsLive = false,
  dark = false,
  onCycleMode,
  onStop,
}: WorkoutLivePillProps): React.ReactNode {
  if (!visible) return null;

  const modeLabel =
    typeof getLiveTrackModeLabel === "function"
      ? getLiveTrackModeLabel(activeMode)
      : activeMode === "warmup"
        ? "Warm-Up"
        : activeMode === "workout"
          ? "Workout"
          : "Workout Goal";
  const modes = Array.isArray(LIVE_TRACK_MODE_ORDER)
    ? LIVE_TRACK_MODE_ORDER
    : (["warmup", "workout", "goal"] as const);
  const secondaryText = dark ? "rgba(255, 255, 255, 0.72)" : "rgba(28, 28, 30, 0.68)";
  const tertiaryText = dark ? "rgba(255, 255, 255, 0.50)" : "rgba(28, 28, 30, 0.50)";
  const closeBg = dark ? "rgba(255, 255, 255, 0.12)" : "rgba(28, 28, 30, 0.08)";
  const dotIdle = dark ? "rgba(255, 255, 255, 0.28)" : "rgba(28, 28, 30, 0.24)";

  return (
    <View testID="workout-live-dynamic-pill" style={styles.wrapper}>
      <View
        style={[
          styles.pillShell,
          {
            borderColor: accentColor,
            backgroundColor: trackColor,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Live track ${modeLabel}. Tap to switch option`}
          hitSlop={{ top: 4, bottom: 4, left: 6, right: 4 }}
          onPress={onCycleMode}
          style={styles.pillHit}
        >
          <View style={styles.pillInner}>
            <View style={[styles.liveDot, { backgroundColor: accentColor }]} />
            <Ionicons name={pillIcon} size={15} color={accentColor} />
            <Text style={[styles.pillText, { color: accentColor }]} numberOfLines={1}>
              {pillText}
            </Text>
            <View style={styles.dotsRow}>
              {modes.map((modeKey) => {
                const isCurrent = modeKey === activeMode;
                return (
                  <View
                    key={modeKey}
                    style={[
                      styles.stepDot,
                      { backgroundColor: dotIdle },
                      isCurrent && {
                        width: 11,
                        backgroundColor: accentColor,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop Live Track"
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          onPress={onStop}
          style={styles.closeHit}
        >
          <View style={[styles.closeVisual, { backgroundColor: closeBg }]}>
            <Ionicons name="close" size={14} color={secondaryText} />
          </View>
        </Pressable>
      </View>

      {lockScreenCaption ? (
        <View style={styles.statusRow}>
          <Ionicons
            name={lockScreenIsLive ? "lock-closed-outline" : "phone-portrait-outline"}
            size={11}
            color={lockScreenIsLive ? "#34C759" : tertiaryText}
          />
          <Text
            style={[
              styles.statusText,
              { color: lockScreenIsLive ? secondaryText : tertiaryText },
            ]}
            numberOfLines={1}
          >
            {lockScreenCaption}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  pillShell: {
    maxWidth: "100%",
    borderRadius: 999,
    borderWidth: 1.5,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillHit: {
    flexShrink: 1,
    minHeight: 30,
    justifyContent: "center",
  },
  pillInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginLeft: 2,
  },
  stepDot: {
    width: 4,
    height: 4,
    borderRadius: 999,
  },
  closeHit: {
    minWidth: 28,
    minHeight: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  closeVisual: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: "600",
  },
});
