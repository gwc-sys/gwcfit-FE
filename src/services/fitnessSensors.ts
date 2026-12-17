import { Linking, PermissionsAndroid, Platform } from "react-native";
import Constants from "expo-constants";
import * as IntentLauncher from "expo-intent-launcher";
import { Accelerometer, Pedometer } from "expo-sensors";

export type HealthPlatformKind = "health_kit" | "health_connect" | "none";

export type RuntimePermissionState = "granted" | "denied" | "undetermined" | "unavailable";

export type SensorCapabilities = {
  platform: string;
  androidApiLevel: number | null;
  isExpoGo: boolean;
  pedometerAvailable: boolean;
  accelerometerAvailable: boolean;
  healthPlatform: HealthPlatformKind;
  healthPlatformAvailable: boolean;
  healthPlatformReason: string | null;
  locationAvailable: boolean;
  backgroundLocationAvailable: boolean;
};

export type AuthorizedHealthDaySnapshot = {
  source: "health_kit" | "health_connect";
  steps: number | null;
  distanceKm: number | null;
  activeCalories: number | null;
  activeMinutes: number | null;
};

export type GpsCoordinatePoint = {
  latitude: number;
  longitude: number;
  timestampMs: number;
  accuracyMeters?: number | null;
};

export const ANDROID_PERMISSIONS = {
  ACTIVITY_RECOGNITION: "android.permission.ACTIVITY_RECOGNITION",
  POST_NOTIFICATIONS: "android.permission.POST_NOTIFICATIONS",
  ACCESS_FINE_LOCATION: "android.permission.ACCESS_FINE_LOCATION",
  ACCESS_COARSE_LOCATION: "android.permission.ACCESS_COARSE_LOCATION",
  ACCESS_BACKGROUND_LOCATION: "android.permission.ACCESS_BACKGROUND_LOCATION",
  BODY_SENSORS: "android.permission.BODY_SENSORS",
} as const;

export function getAndroidApiLevel(): number | null {
  if (Platform.OS !== "android") return null;
  const ver = typeof Platform.Version === "number" ? Platform.Version : Number(Platform.Version);
  return Number.isFinite(ver) && ver > 0 ? ver : 33;
}

export function isRunningInsideExpoGo(): boolean {
  return (
    Constants.appOwnership === "expo" ||
    (Constants as any).executionEnvironment === "storeClient"
  );
}

function tryLoadOptionalModule(moduleName: string): any {
  if (Platform.OS === "web" || isRunningInsideExpoGo()) {
    return null;
  }
  try {
    const dynamicRequire = Function("name", "return require(name)") as (name: string) => any;
    return dynamicRequire(moduleName);
  } catch {
    return null;
  }
}

export function getOptionalLocationModule(): any {
  return tryLoadOptionalModule("expo-location");
}

export function getOptionalHealthConnectModule(): any {
  if (Platform.OS !== "android") return null;
  return tryLoadOptionalModule("react-native-health-connect");
}

export function getOptionalHealthKitModule(): any {
  if (Platform.OS !== "ios") return null;
  return (
    tryLoadOptionalModule("react-native-health") ??
    tryLoadOptionalModule("@kingstinct/react-native-healthkit")
  );
}

/**
 * Checks an Android runtime permission cleanly across ALL Android API levels:
 * - ACTIVITY_RECOGNITION is runtime on API 29+ (Android 10+) and install-time on API <= 28.
 * - POST_NOTIFICATIONS is runtime on API 33+ (Android 13+) and install-time on API <= 32.
 * - ACCESS_FINE_LOCATION is runtime on API 23+ (Android 6+).
 */
export async function checkAndroidRuntimePermission(
  permission: string,
  minApiLevel = 23,
): Promise<RuntimePermissionState> {
  if (Platform.OS !== "android") return "unavailable";
  const api = getAndroidApiLevel() ?? 33;
  if (api < minApiLevel) return "granted";
  if (!PermissionsAndroid?.check) return "undetermined";
  try {
    const granted = await PermissionsAndroid.check(permission as any);
    return granted ? "granted" : "undetermined";
  } catch {
    return "undetermined";
  }
}

/**
 * Requests an Android runtime permission with a clear user-facing rationale dialog.
 * Works on ALL Android phones (Samsung, Pixel, Xiaomi, OnePlus, Oppo, Vivo, Motorola, Realme).
 */
export async function requestAndroidRuntimePermission(
  permission: string,
  rationale: { title: string; message: string },
  minApiLevel = 23,
): Promise<RuntimePermissionState> {
  if (Platform.OS !== "android") return "unavailable";
  const api = getAndroidApiLevel() ?? 33;
  if (api < minApiLevel) return "granted";
  if (!PermissionsAndroid?.request) return "unavailable";
  try {
    const result = String(
      await PermissionsAndroid.request(permission as any, {
        title: rationale.title,
        message: rationale.message,
        buttonPositive: "Allow",
        buttonNegative: "Not Now",
      }),
    );
    if (result === PermissionsAndroid.RESULTS?.GRANTED || result === "granted") {
      return "granted";
    }
    if (
      result === PermissionsAndroid.RESULTS?.NEVER_ASK_AGAIN ||
      result === "never_ask_again"
    ) {
      return "denied";
    }
    return "denied";
  } catch {
    return "denied";
  }
}

/**
 * Checks current Health Connect (Android) or Apple HealthKit (iOS) authorization state
 * without firing an OS dialog.
 */
export async function checkHealthPlatformPermissionStatus(): Promise<RuntimePermissionState> {
  if (Platform.OS === "android") {
    const hc = getOptionalHealthConnectModule();
    if (!hc) return "unavailable";
    try {
      const sdk = await hc.getSdkStatus?.();
      if (sdk !== 3 && sdk !== "SDK_AVAILABLE") return "unavailable";
      await hc.initialize?.();
      const granted = await hc.getGrantedPermissions?.();
      if (Array.isArray(granted)) {
        const hasSteps = granted.some(
          (p: any) => p?.recordType === "Steps" && p?.accessType === "read",
        );
        return hasSteps ? "granted" : "undetermined";
      }
      return "undetermined";
    } catch {
      return "undetermined";
    }
  }

  if (Platform.OS === "ios") {
    const hk = getOptionalHealthKitModule();
    if (!hk) return "unavailable";
    try {
      if (typeof hk.getAuthStatus === "function") {
        const status = await new Promise<any>((resolve) => {
          hk.getAuthStatus(
            { permissions: { read: ["StepCount", "DistanceWalkingRunning"], write: [] } },
            (err: unknown, res: any) => resolve(err ? null : res),
          );
        });
        const readStatuses = status?.permissions?.read;
        if (Array.isArray(readStatuses) && readStatuses.some((s: number) => s === 2)) {
          return "granted";
        }
        return "undetermined";
      }
      if (typeof hk.authorizationStatusFor === "function") {
        const st = await hk.authorizationStatusFor("HKQuantityTypeIdentifierStepCount");
        if (st === 2 || st === "sharingAuthorized") return "granted";
        if (st === 1 || st === "sharingDenied") return "denied";
      }
      return "undetermined";
    } catch {
      return "undetermined";
    }
  }

  return "unavailable";
}

/**
 * Opens Android Health Connect settings directly via expo-intent-launcher (or Play Store / App Settings)
 * and opens Apple Health / App Settings on iPhone.
 */
export async function openHealthPlatformSettings(): Promise<boolean> {
  if (Platform.OS === "android") {
    const hc = getOptionalHealthConnectModule();
    if (hc?.openHealthConnectSettings) {
      try {
        await hc.openHealthConnectSettings();
        return true;
      } catch {
        // Fall through to IntentLauncher
      }
    }
    try {
      if (typeof IntentLauncher?.startActivityAsync === "function") {
        await IntentLauncher.startActivityAsync("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS");
        return true;
      }
    } catch {
      // Fall through to system app settings
    }
    try {
      await Linking.openSettings?.();
      return true;
    } catch {
      return false;
    }
  }

  if (Platform.OS === "ios") {
    try {
      const canOpen = await Linking.canOpenURL?.("x-apple-health://");
      if (canOpen) {
        await Linking.openURL?.("x-apple-health://");
        return true;
      }
    } catch {
      // Fall through to iOS App Settings
    }
    try {
      await Linking.openSettings?.();
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Automatically detects available hardware sensors and native OS fitness APIs
 * across all Android phones, iPhones, and Web browsers without fabricating capabilities.
 */
export async function detectSensorCapabilities(): Promise<SensorCapabilities> {
  if (Platform.OS === "web") {
    return {
      platform: "web",
      androidApiLevel: null,
      isExpoGo: false,
      pedometerAvailable: false,
      accelerometerAvailable: false,
      healthPlatform: "none",
      healthPlatformAvailable: false,
      healthPlatformReason: "Web browser displays synchronized mobile activity records.",
      locationAvailable: false,
      backgroundLocationAvailable: false,
    };
  }

  const expoGo = isRunningInsideExpoGo();
  const androidApiLevel = getAndroidApiLevel();
  let pedometerAvailable = false;
  let accelerometerAvailable = false;
  try {
    pedometerAvailable = Boolean(await Pedometer.isAvailableAsync());
  } catch {
    pedometerAvailable = false;
  }
  try {
    accelerometerAvailable = Boolean(await Accelerometer.isAvailableAsync());
  } catch {
    accelerometerAvailable = false;
  }

  const locationMod = getOptionalLocationModule();
  // On Android, built-in PermissionsAndroid can check/request ACCESS_FINE_LOCATION even without expo-location
  const locationAvailable =
    Boolean(locationMod?.getForegroundPermissionsAsync) ||
    (Platform.OS === "android" && Boolean(PermissionsAndroid?.check));
  const backgroundLocationAvailable =
    Boolean(locationMod?.getBackgroundPermissionsAsync) ||
    (Platform.OS === "android" && (androidApiLevel ?? 0) >= 29 && Boolean(PermissionsAndroid?.check));

  if (Platform.OS === "ios") {
    const hk = getOptionalHealthKitModule();
    return {
      platform: "ios",
      androidApiLevel: null,
      isExpoGo: expoGo,
      pedometerAvailable,
      accelerometerAvailable,
      healthPlatform: "health_kit",
      healthPlatformAvailable: Boolean(hk),
      healthPlatformReason: hk
        ? null
        : expoGo
          ? "Apple Health requires an EAS Development Build. Core Motion Pedometer tracks real steps & distance."
          : "Apple Health module is not linked in this build. Core Motion Pedometer tracks real steps & distance.",
      locationAvailable,
      backgroundLocationAvailable,
    };
  }

  if (Platform.OS === "android") {
    const hc = getOptionalHealthConnectModule();
    let hcAvailable = false;
    if (hc?.getSdkStatus) {
      try {
        const status = await hc.getSdkStatus();
        hcAvailable = status === 3 || status === "SDK_AVAILABLE";
      } catch {
        hcAvailable = false;
      }
    }
    return {
      platform: "android",
      androidApiLevel,
      isExpoGo: expoGo,
      pedometerAvailable,
      accelerometerAvailable,
      healthPlatform: "health_connect",
      healthPlatformAvailable: hcAvailable,
      healthPlatformReason: hcAvailable
        ? null
        : expoGo
          ? "Android Health Connect requires an EAS Development Build. Hardware step sensor & accelerometer track real steps."
          : "Open Android Health Connect settings to connect step & distance sync.",
      locationAvailable,
      backgroundLocationAvailable,
    };
  }

  return {
    platform: Platform.OS,
    androidApiLevel,
    isExpoGo: expoGo,
    pedometerAvailable,
    accelerometerAvailable,
    healthPlatform: "none",
    healthPlatformAvailable: false,
    healthPlatformReason: "No supported OS health platform on this device.",
    locationAvailable,
    backgroundLocationAvailable,
  };
}

/**
 * Requests read authorization for Apple Health (iOS) or Android Health Connect when linked.
 * Never fabricates granted status when the native SDK is unavailable.
 */
export async function requestHealthPlatformAuthorization(): Promise<
  "granted" | "denied" | "unavailable"
> {
  if (Platform.OS === "ios") {
    const hk = getOptionalHealthKitModule();
    if (!hk) return "unavailable";
    try {
      if (typeof hk.initHealthKit === "function") {
        const ok = await new Promise<boolean>((resolve) => {
          hk.initHealthKit(
            {
              permissions: {
                read: [
                  "StepCount",
                  "DistanceWalkingRunning",
                  "DistanceCycling",
                  "ActiveEnergyBurned",
                  "AppleExerciseTime",
                ],
                write: [],
              },
            },
            (err: unknown) => resolve(!err),
          );
        });
        return ok ? "granted" : "denied";
      }
      if (typeof hk.requestAuthorization === "function") {
        const ok = await hk.requestAuthorization([
          "HKQuantityTypeIdentifierStepCount",
          "HKQuantityTypeIdentifierDistanceWalkingRunning",
          "HKQuantityTypeIdentifierDistanceCycling",
          "HKQuantityTypeIdentifierActiveEnergyBurned",
        ]);
        return ok ? "granted" : "denied";
      }
      return "unavailable";
    } catch {
      return "denied";
    }
  }

  if (Platform.OS === "android") {
    const hc = getOptionalHealthConnectModule();
    if (!hc) return "unavailable";
    try {
      await hc.initialize?.();
      const granted = await hc.requestPermission?.([
        { accessType: "read", recordType: "Steps" },
        { accessType: "read", recordType: "Distance" },
        { accessType: "read", recordType: "ActiveCaloriesBurned" },
        { accessType: "read", recordType: "ExerciseSession" },
      ]);
      return Array.isArray(granted) && granted.length > 0 ? "granted" : "denied";
    } catch {
      return "denied";
    }
  }

  return "unavailable";
}

/**
 * Reads today's authorized measured metrics from Apple Health / Android Health Connect
 * when permission has ALREADY been granted. Never accesses records without authorization.
 */
export async function readAuthorizedHealthDaySnapshot(
  authorized: boolean,
  dayStart: Date,
  dayEnd: Date,
): Promise<AuthorizedHealthDaySnapshot | null> {
  if (!authorized || Platform.OS === "web") return null;

  if (Platform.OS === "android") {
    const hc = getOptionalHealthConnectModule();
    if (!hc?.readRecords) return null;
    try {
      const timeRangeFilter = {
        operator: "between",
        startTime: dayStart.toISOString(),
        endTime: dayEnd.toISOString(),
      };
      const [stepsRes, distRes, calRes] = await Promise.all([
        hc.readRecords("Steps", { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords("Distance", { timeRangeFilter }).catch(() => ({ records: [] })),
        hc.readRecords("ActiveCaloriesBurned", { timeRangeFilter }).catch(() => ({ records: [] })),
      ]);
      const steps = (stepsRes?.records ?? []).reduce(
        (s: number, r: any) => s + Math.max(0, Number(r?.count || 0)),
        0,
      );
      const meters = (distRes?.records ?? []).reduce(
        (s: number, r: any) => s + Math.max(0, Number(r?.distance?.inMeters || 0)),
        0,
      );
      const kcal = (calRes?.records ?? []).reduce(
        (s: number, r: any) => s + Math.max(0, Number(r?.energy?.inKilocalories || 0)),
        0,
      );
      return {
        source: "health_connect",
        steps: steps > 0 ? Math.round(steps) : null,
        distanceKm: meters > 0 ? Math.round((meters / 1000) * 10000) / 10000 : null,
        activeCalories: kcal > 0 ? Math.round(kcal) : null,
        activeMinutes: null,
      };
    } catch {
      return null;
    }
  }

  if (Platform.OS === "ios") {
    const hk = getOptionalHealthKitModule();
    if (!hk) return null;
    try {
      if (typeof hk.getStepCount === "function") {
        const steps = await new Promise<number | null>((resolve) => {
          hk.getStepCount({ date: dayEnd.toISOString() }, (err: unknown, res: any) =>
            resolve(err ? null : Math.max(0, Math.round(Number(res?.value || 0)))),
          );
        });
        const distMeters =
          typeof hk.getDistanceWalkingRunning === "function"
            ? await new Promise<number | null>((resolve) => {
                hk.getDistanceWalkingRunning(
                  { date: dayEnd.toISOString() },
                  (err: unknown, res: any) =>
                    resolve(err ? null : Math.max(0, Number(res?.value || 0))),
                );
              })
            : null;
        return {
          source: "health_kit",
          steps,
          distanceKm:
            distMeters && distMeters > 0 ? Math.round((distMeters / 1000) * 10000) / 10000 : null,
          activeCalories: null,
          activeMinutes: null,
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Haversine GPS distance in km with anti-jitter accuracy & speed validation.
 * Rejects low-accuracy fixes (> 45m) and physically impossible teleport jumps.
 */
export function calculateFilteredGpsDistanceKm(
  points: readonly GpsCoordinatePoint[],
  activityType: "walking" | "running" | "cycling" = "walking",
): number {
  if (!Array.isArray(points) || points.length < 2) return 0;
  const maxSpeedMps = activityType === "cycling" ? 28 : activityType === "running" ? 12 : 5.5;
  const R = 6371000;
  let totalMeters = 0;
  let prev: GpsCoordinatePoint | null = null;

  for (const pt of points) {
    if (!Number.isFinite(pt.latitude) || !Number.isFinite(pt.longitude)) continue;
    if (typeof pt.accuracyMeters === "number" && pt.accuracyMeters > 45) continue;
    if (!prev) {
      prev = pt;
      continue;
    }
    const dtSec = (pt.timestampMs - prev.timestampMs) / 1000;
    if (dtSec <= 0) continue;

    const dLat = ((pt.latitude - prev.latitude) * Math.PI) / 180;
    const dLon = ((pt.longitude - prev.longitude) * Math.PI) / 180;
    const lat1 = (prev.latitude * Math.PI) / 180;
    const lat2 = (pt.latitude * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const meters = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    if (meters >= 3 && meters / dtSec <= maxSpeedMps) {
      totalMeters += meters;
      prev = pt;
    }
  }
  return Math.round((totalMeters / 1000) * 10000) / 10000;
}
