import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export type AccessibilityPreferences = {
  reduceTransparency: boolean;
  reduceMotion: boolean;
  boldText: boolean;
};

const DEFAULT_PREFS: AccessibilityPreferences = {
  reduceTransparency: false,
  reduceMotion: false,
  boldText: false,
};

/**
 * Tracks OS accessibility preferences (Reduce Transparency, Reduce Motion, Bold Text)
 * safely across iOS, Android, Web, and Node test environments.
 */
export function useAccessibilityPreferences(): AccessibilityPreferences {
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(DEFAULT_PREFS);

  useEffect(() => {
    let mounted = true;
    const subscriptions: Array<{ remove?: () => void }> = [];

    const readSafe = async <T,>(
      getter: (() => Promise<T>) | undefined,
      apply: (value: T) => void,
    ) => {
      if (typeof getter !== "function") return;
      try {
        const result = await getter();
        if (mounted) apply(result);
      } catch {
        // Ignore platform-unsupported accessibility queries
      }
    };

    const listenSafe = (
      eventName: string,
      handler: (value: boolean) => void,
    ) => {
      if (typeof AccessibilityInfo?.addEventListener !== "function") return;
      try {
        const sub = (AccessibilityInfo.addEventListener as any)(
          eventName,
          (value: boolean) => {
            if (mounted) handler(Boolean(value));
          },
        );
        if (sub) subscriptions.push(sub);
      } catch {
        // Ignore unsupported listener names on older OS/platforms
      }
    };

    void readSafe(
      AccessibilityInfo?.isReduceTransparencyEnabled,
      (reduceTransparency) =>
        setPrefs((prev) => ({
          ...prev,
          reduceTransparency: Boolean(reduceTransparency),
        })),
    );
    void readSafe(
      AccessibilityInfo?.isReduceMotionEnabled,
      (reduceMotion) =>
        setPrefs((prev) => ({
          ...prev,
          reduceMotion: Boolean(reduceMotion),
        })),
    );
    void readSafe(
      AccessibilityInfo?.isBoldTextEnabled,
      (boldText) =>
        setPrefs((prev) => ({
          ...prev,
          boldText: Boolean(boldText),
        })),
    );

    listenSafe("reduceTransparencyChanged", (reduceTransparency) =>
      setPrefs((prev) => ({ ...prev, reduceTransparency })),
    );
    listenSafe("reduceMotionChanged", (reduceMotion) =>
      setPrefs((prev) => ({ ...prev, reduceMotion })),
    );
    listenSafe("boldTextChanged", (boldText) =>
      setPrefs((prev) => ({ ...prev, boldText })),
    );

    return () => {
      mounted = false;
      for (const sub of subscriptions) {
        try {
          sub.remove?.();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return prefs;
}
