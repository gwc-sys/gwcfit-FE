import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { Accelerometer, Pedometer } from "expo-sensors";
import * as SecureStore from "expo-secure-store";

import {
  ANDROID_PERMISSIONS,
  checkAndroidRuntimePermission,
  readAuthorizedHealthDaySnapshot,
  requestAndroidRuntimePermission,
} from "../services/fitnessSensors";
import { useAuthStore } from "../store/useAuthStore";

type Day = {
  date: string;
  utcOffsetMinutes: number;
  hours: number[];
  measuredDistanceKm: number | null;
  distanceSource: "health_kit" | "health_connect" | "gps" | "estimated_stride";
  dataSource: "ios_pedometer" | "android_foreground" | "health_kit" | "health_connect" | "none";
};

const MAX_HOURLY_STEPS = 30000;
const MAX_DELTA_PER_CALLBACK = 5000;

function getLocalDateKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const emptyDay = (now = new Date()): Day => ({
  date: getLocalDateKey(now),
  utcOffsetMinutes: -now.getTimezoneOffset(),
  hours: Array(24).fill(0),
  measuredDistanceKm: null,
  distanceSource: "estimated_stride",
  dataSource: "none",
});

async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage errors
  }
}

export type UseDailyStepsOptions = {
  autoRequest?: boolean;
  externalPermissionGranted?: boolean;
  healthPlatformGranted?: boolean;
};

export function useDailySteps(options: UseDailyStepsOptions = {}) {
  const {
    autoRequest = false,
    externalPermissionGranted = false,
    healthPlatformGranted = false,
  } = options;
  const userId = useAuthStore((s) => s.user?.id);
  const [day, setDay] = useState<Day>(() => emptyDay());
  const [status, setStatus] = useState(Platform.OS === "web" ? "web_synced" : "checking");
  const [attempt, setAttempt] = useState(0);
  const [ask, setAsk] = useState(false);
  const [owner, setOwner] = useState(userId);
  const addStepsRef = useRef<((delta: number) => void) | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") {
      setOwner(userId);
      setDay(emptyDay());
      setStatus("web_synced");
      addStepsRef.current = null;
      return;
    }

    setStatus("checking");
    setDay(emptyDay());
    setOwner(userId);
    let disposed = false;
    let generation = 0;
    let subscription: { remove: () => void } | undefined;
    let current = emptyDay();
    const key = `daily-steps-${String(userId ?? "member").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    let writes = Promise.resolve();

    const ensureCurrentDay = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const offset = -now.getTimezoneOffset();
      if (current.date !== todayKey) {
        current = emptyDay(now);
        return true;
      }
      if (current.utcOffsetMinutes !== offset) {
        current.utcOffsetMinutes = offset;
      }
      return false;
    };

    const publish = () => {
      if (disposed) return;
      setDay({ ...current, hours: [...current.hours] });
      const data = JSON.stringify(current);
      writes = writes.then(() => setStoredItem(key, data)).catch(() => {});
    };

    const addSafeSteps = (rawDelta: number) => {
      if (!Number.isFinite(rawDelta) || rawDelta <= 0) return;
      const cleanDelta = Math.min(MAX_DELTA_PER_CALLBACK, Math.round(rawDelta));
      ensureCurrentDay();
      const hour = new Date().getHours();
      current.hours[hour] = Math.min(MAX_HOURLY_STEPS, (current.hours[hour] ?? 0) + cleanDelta);
      publish();
    };

    addStepsRef.current = (delta: number) => {
      addSafeSteps(delta);
      setStatus("tracking");
    };

    const start = async () => {
      const run = ++generation;
      subscription?.remove();
      if (ensureCurrentDay()) {
        publish();
      }

      try {
        // 1. Check authoritative Android ACTIVITY_RECOGNITION (API 29+) & Expo Pedometer permission
        let androidActivityGranted = true;
        if (Platform.OS === "android" && typeof checkAndroidRuntimePermission === "function") {
          let androidState = await checkAndroidRuntimePermission(
            ANDROID_PERMISSIONS?.ACTIVITY_RECOGNITION ?? "android.permission.ACTIVITY_RECOGNITION",
            29,
          );
          if (
            androidState !== "granted" &&
            androidState !== "unavailable" &&
            (ask || autoRequest) &&
            typeof requestAndroidRuntimePermission === "function"
          ) {
            androidState = await requestAndroidRuntimePermission(
              ANDROID_PERMISSIONS?.ACTIVITY_RECOGNITION ?? "android.permission.ACTIVITY_RECOGNITION",
              {
                title: "Allow Physical Activity Access",
                message:
                  "PulseFit needs Physical Activity access to count real daily steps and walking distance.",
              },
              29,
            );
          }
          if (disposed || run !== generation) return;
          if (androidState === "denied") {
            setStatus("denied");
            return;
          }
          if (androidState === "undetermined") {
            androidActivityGranted = false;
          }
        }

        let permission = await Pedometer.getPermissionsAsync();
        if (!permission.granted && (ask || autoRequest) && permission.canAskAgain) {
          permission = await Pedometer.requestPermissionsAsync();
        }
        if (disposed || run !== generation) return;
        if (!permission.granted || !androidActivityGranted) {
          setStatus(permission.canAskAgain ? "permission" : "denied");
          return;
        }

        const pedometerAvailable = await Pedometer.isAvailableAsync();
        if (disposed || run !== generation) return;

        ensureCurrentDay();

        // 2. Recover authorized Health Connect (Android) or Apple HealthKit (iOS) day snapshot
        if (healthPlatformGranted) {
          const now = new Date();
          const midnight = new Date(now);
          midnight.setHours(0, 0, 0, 0);
          const healthSnap = await readAuthorizedHealthDaySnapshot(true, midnight, now).catch(() => null);
          if (disposed || run !== generation) return;
          if (healthSnap) {
            if (typeof healthSnap.distanceKm === "number" && healthSnap.distanceKm > 0) {
              current.measuredDistanceKm = Math.max(
                current.measuredDistanceKm ?? 0,
                healthSnap.distanceKm,
              );
              current.distanceSource = healthSnap.source;
            }
            const existingTotal = current.hours.reduce((a, b) => a + b, 0);
            if (typeof healthSnap.steps === "number" && healthSnap.steps > existingTotal) {
              const gap = Math.min(MAX_HOURLY_STEPS, healthSnap.steps - existingTotal);
              const hr = now.getHours();
              current.hours[hr] = Math.min(MAX_HOURLY_STEPS, (current.hours[hr] ?? 0) + gap);
              current.dataSource = healthSnap.source;
            }
          }
        }

        // 3. Start real platform hardware step counting (iOS Core Motion / Android Step Counter / Accelerometer fallback)
        if (Platform.OS === "ios" && pedometerAvailable) {
          const now = new Date();
          const midnight = new Date(now);
          midnight.setHours(0, 0, 0, 0);
          const hours = await Promise.all(
            Array.from({ length: now.getHours() + 1 }, async (_, hour) => {
              const from = new Date(midnight);
              from.setHours(hour);
              const to = new Date(midnight);
              to.setHours(hour + 1);
              const result = await Pedometer.getStepCountAsync(from, to > now ? now : to);
              return Math.min(MAX_HOURLY_STEPS, Math.max(0, Math.round(result.steps ?? 0)));
            }),
          );
          if (disposed || run !== generation) return;
          current = {
            ...current,
            date: getLocalDateKey(now),
            utcOffsetMinutes: -now.getTimezoneOffset(),
            dataSource: current.dataSource === "health_kit" ? "health_kit" : "ios_pedometer",
            hours: Array.from({ length: 24 }, (_, i) =>
              Math.min(MAX_HOURLY_STEPS, Math.max(current.hours[i] ?? 0, hours[i] ?? 0)),
            ),
          };
          let previous = 0;
          subscription = Pedometer.watchStepCount(({ steps }) => {
            if (disposed || run !== generation) return;
            if (ensureCurrentDay()) previous = 0;
            const safeSteps = Math.max(0, Math.round(steps ?? 0));
            const delta = safeSteps >= previous ? safeSteps - previous : safeSteps;
            previous = safeSteps;
            if (delta > 0) addSafeSteps(delta);
          });
          publish();
          setStatus("tracking");
        } else if (pedometerAvailable) {
          current.dataSource =
            current.dataSource === "health_connect" ? "health_connect" : "android_foreground";
          let previous = 0;
          subscription = Pedometer.watchStepCount(({ steps }) => {
            if (disposed || run !== generation) return;
            if (ensureCurrentDay()) previous = 0;
            const safeSteps = Math.max(0, Math.round(steps ?? 0));
            const delta = safeSteps >= previous ? safeSteps - previous : safeSteps;
            previous = safeSteps;
            if (delta > 0) addSafeSteps(delta);
          });
          publish();
          setStatus("tracking");
        } else if (await Accelerometer.isAvailableAsync()) {
          // Budget Android / device fallback when hardware TYPE_STEP_COUNTER is absent
          current.dataSource = "android_foreground";
          Accelerometer.setUpdateInterval(100);
          let lastStepAt = 0;
          let aboveThreshold = false;
          subscription = Accelerometer.addListener(({ x, y, z }) => {
            if (disposed || run !== generation) return;
            const magG = Math.sqrt(x * x + y * y + z * z);
            const nowMs = Date.now();
            if (magG > 1.22 && !aboveThreshold && nowMs - lastStepAt > 320) {
              aboveThreshold = true;
              lastStepAt = nowMs;
              addSafeSteps(1);
            } else if (magG < 1.05) {
              aboveThreshold = false;
            }
          });
          publish();
          setStatus("tracking");
        } else {
          if (!disposed) setStatus("unavailable");
        }
      } catch {
        if (!disposed && run === generation) setStatus("error");
      }
    };

    void (async () => {
      try {
        const stored = JSON.parse((await getStoredItem(key)) ?? "null");
        if (
          stored?.date === current.date &&
          stored.hours?.length === 24 &&
          stored.hours.every((n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0)
        ) {
          current = {
            ...emptyDay(),
            ...stored,
            hours: stored.hours.map((v: number) => Math.min(MAX_HOURLY_STEPS, Math.max(0, Math.round(v)))),
          };
        }
      } catch {}
      if (!disposed) {
        setDay(current);
        await start();
      }
    })();

    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void start();
      else {
        generation++;
        subscription?.remove();
      }
    });

    const timer = setInterval(() => {
      if (AppState.currentState !== "active") return;
      if (Platform.OS === "ios" || current.date !== getLocalDateKey()) void start();
    }, 30000);

    return () => {
      disposed = true;
      generation++;
      addStepsRef.current = null;
      subscription?.remove();
      listener.remove();
      clearInterval(timer);
    };
  }, [userId, attempt, ask, autoRequest, externalPermissionGranted, healthPlatformGranted]);

  const enable = useCallback(() => {
    setAsk(true);
    setAttempt((n) => n + 1);
  }, []);

  const addSteps = useCallback((delta: number) => {
    addStepsRef.current?.(delta);
  }, []);

  const visible = owner === userId ? day : emptyDay();
  return {
    date: visible.date,
    steps: visible.hours.reduce((a, b) => a + b, 0),
    hours: visible.hours,
    status: owner === userId ? status : "checking",
    measuredDistanceKm: visible.measuredDistanceKm,
    distanceSource: visible.distanceSource,
    dataSource: visible.dataSource,
    isMeasured:
      status === "tracking" &&
      visible.dataSource !== "none" &&
      visible.hours.some((h) => h > 0),
    enable,
    addSteps,
  };
}
