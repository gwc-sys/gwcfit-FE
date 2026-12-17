import { Platform, Vibration } from "react-native";

export type HapticFeedbackKind =
  | "selection"
  | "light"
  | "medium"
  | "success"
  | "warning"
  | "error";

let cachedExpoHaptics: Record<string, any> | null | undefined;

function getOptionalExpoHaptics(): Record<string, any> | null {
  if (cachedExpoHaptics !== undefined) return cachedExpoHaptics;
  try {
    // Dynamic optional lookup so missing expo-haptics never breaks bundling or runtime
    const dynamicRequire = Function(
      "m",
      "try { return require(m); } catch { return null; }",
    );
    cachedExpoHaptics = dynamicRequire("expo-haptics");
  } catch {
    cachedExpoHaptics = null;
  }
  return cachedExpoHaptics ?? null;
}

/**
 * Triggers subtle, platform-appropriate haptic feedback while respecting Reduce Motion.
 * Uses expo-haptics when installed and a restrained Android vibration fallback for primary feedback.
 */
export function triggerHaptic(
  kind: HapticFeedbackKind = "selection",
  options?: { reduceMotion?: boolean },
): void {
  if (options?.reduceMotion) return;
  if (Platform.OS === "web") return;

  const haptics = getOptionalExpoHaptics();
  if (haptics) {
    try {
      if (kind === "selection" && typeof haptics.selectionAsync === "function") {
        void haptics.selectionAsync();
        return;
      }
      if (
        (kind === "success" || kind === "warning" || kind === "error") &&
        typeof haptics.notificationAsync === "function" &&
        haptics.NotificationFeedbackType
      ) {
        const map = {
          success: haptics.NotificationFeedbackType.Success,
          warning: haptics.NotificationFeedbackType.Warning,
          error: haptics.NotificationFeedbackType.Error,
        };
        void haptics.notificationAsync(map[kind]);
        return;
      }
      if (
        typeof haptics.impactAsync === "function" &&
        haptics.ImpactFeedbackStyle
      ) {
        const style =
          kind === "medium"
            ? haptics.ImpactFeedbackStyle.Medium
            : haptics.ImpactFeedbackStyle.Light;
        void haptics.impactAsync(style);
        return;
      }
    } catch {
      // Fall through cleanly
    }
  }

  if (
    Platform.OS === "android" &&
    typeof Vibration?.vibrate === "function" &&
    (kind === "medium" || kind === "success" || kind === "error")
  ) {
    try {
      Vibration.vibrate(kind === "error" ? 18 : 10);
    } catch {
      // Ignore permission/emulator vibration failures
    }
  }
}
