import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { Camera } from "expo-camera";
import { Pedometer } from "expo-sensors";
import * as SecureStore from "expo-secure-store";

import {
  ANDROID_PERMISSIONS,
  checkAndroidRuntimePermission,
  checkHealthPlatformPermissionStatus,
  detectSensorCapabilities,
  getOptionalLocationModule,
  openHealthPlatformSettings,
  requestAndroidRuntimePermission,
  requestHealthPlatformAuthorization,
  type SensorCapabilities,
} from "../services/fitnessSensors";
import { enableNotificationDelivery } from "../services/notificationDelivery";
import { useAuthStore } from "../store/useAuthStore";
import {
  detectExternalRevocations,
  getPermissionsOnboardingStorageKey,
  INITIAL_MOBILE_PERMISSION_STATES,
  normalizeExpoPermissionResponse,
  parsePermissionsOnboardingCompleted,
  shouldShowPermissionsOnboarding,
  summarizeMobilePermissions,
  type MobilePermissionStates,
  type MobilePermissionStatus,
} from "../utils/mobilePermissions";

let cachedNotificationsModule: any = undefined;

function getSafeNotificationsModule(): any {
  if (cachedNotificationsModule !== undefined) return cachedNotificationsModule;
  if (
    Platform.OS === "web" ||
    Constants.appOwnership === "expo" ||
    (Constants as any).executionEnvironment === "storeClient"
  ) {
    cachedNotificationsModule = null;
    return null;
  }
  try {
    cachedNotificationsModule = require("expo-notifications");
  } catch {
    cachedNotificationsModule = null;
  }
  return cachedNotificationsModule;
}

async function readStoredFlag(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStoredFlag(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Ignore storage errors
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Coordinates first-time permission onboarding, authoritative OS status polling,
 * and external-revocation detection across ALL Android (API 24-35+) and iPhone (iOS) devices:
 * 1. Physical Activity / Core Motion & Step Sensors (PermissionsAndroid ACTIVITY_RECOGNITION + Pedometer)
 * 2. Android Health Connect / Apple Health (HealthKit) + direct Health Settings launcher
 * 3. Foreground Location (expo-location or Android ACCESS_FINE_LOCATION) for outdoor distance
 * 4. Optional Background Location (ONLY when explicitly opted in for outdoor workouts)
 * 5. Push & Local Notifications (expo-notifications + Android 13+ POST_NOTIFICATIONS)
 * 6. Camera (QR gym attendance & workout coach)
 */
export function useMobilePermissions() {
  const userId = useAuthStore((s) => s.user?.id);
  const storageKey = getPermissionsOnboardingStorageKey(userId);

  const [statuses, setStatuses] = useState<MobilePermissionStates>(
    INITIAL_MOBILE_PERMISSION_STATES,
  );
  const [capabilities, setCapabilities] = useState<SensorCapabilities | null>(null);
  const [revokedPermissions, setRevokedPermissions] = useState<
    Array<keyof MobilePermissionStates>
  >([]);
  const [onboardingLoaded, setOnboardingLoaded] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [manualPromptOpen, setManualPromptOpen] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const previousStatusesRef = useRef<MobilePermissionStates>(INITIAL_MOBILE_PERMISSION_STATES);

  const applyStatuses = useCallback((next: MobilePermissionStates) => {
    const newlyRevoked = detectExternalRevocations(previousStatusesRef.current, next);
    if (newlyRevoked.length > 0) {
      setRevokedPermissions((prev) => Array.from(new Set([...prev, ...newlyRevoked])));
    } else {
      setRevokedPermissions((prev) => prev.filter((k) => next[k] !== "granted"));
    }
    previousStatusesRef.current = next;
    setStatuses(next);
  }, []);

  const checkAllStatuses = useCallback(async () => {
    if (Platform.OS === "web") {
      const win = globalThis as any;
      const notifications: MobilePermissionStatus =
        typeof win.Notification === "undefined"
          ? "unavailable"
          : win.Notification.permission === "granted"
            ? "granted"
            : win.Notification.permission === "denied"
              ? "denied"
              : "undetermined";
      const webCaps = await detectSensorCapabilities();
      setCapabilities(webCaps);
      applyStatuses({
        motion: "unavailable",
        health: "unavailable",
        location: "unavailable",
        backgroundLocation: "unavailable",
        notifications,
        camera: "unavailable",
      });
      return;
    }

    const caps = await detectSensorCapabilities();
    setCapabilities(caps);

    // 1. Physical Activity (Android ACTIVITY_RECOGNITION API 29+) & Core Motion (iOS Pedometer)
    let motion: MobilePermissionStatus = "unavailable";
    try {
      const pedPerm = await Pedometer.getPermissionsAsync();
      motion = normalizeExpoPermissionResponse(pedPerm);
    } catch {
      motion = "unavailable";
    }
    if (Platform.OS === "android" && typeof checkAndroidRuntimePermission === "function") {
      const androidAct = await checkAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.ACTIVITY_RECOGNITION ?? "android.permission.ACTIVITY_RECOGNITION",
        29,
      );
      if (androidAct === "granted" && motion === "unavailable") {
        motion = "granted";
      } else if (androidAct !== "unavailable" && androidAct !== "granted" && motion === "granted") {
        // Authoritative Android API 29+ ACTIVITY_RECOGNITION check prevents silent sensor block
        motion = androidAct;
      }
    }

    // 2. Notifications (expo-notifications + Android 13+ POST_NOTIFICATIONS fallback)
    let notifications: MobilePermissionStatus = "unavailable";
    const Notifications = getSafeNotificationsModule();
    if (Notifications?.getPermissionsAsync) {
      try {
        const perm = await Notifications.getPermissionsAsync();
        notifications = normalizeExpoPermissionResponse(perm);
      } catch {
        notifications = "unavailable";
      }
    }
    if (
      Platform.OS === "android" &&
      notifications === "unavailable" &&
      typeof checkAndroidRuntimePermission === "function"
    ) {
      notifications = await checkAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.POST_NOTIFICATIONS ?? "android.permission.POST_NOTIFICATIONS",
        33,
      );
    }

    // 3. Camera
    let camera: MobilePermissionStatus = "unavailable";
    try {
      const perm = await Camera.getCameraPermissionsAsync();
      camera = normalizeExpoPermissionResponse(perm);
    } catch {
      camera = "unavailable";
    }

    // 4. Foreground & Optional Background Location (expo-location or Android PermissionsAndroid)
    let location: MobilePermissionStatus = "unavailable";
    let backgroundLocation: MobilePermissionStatus = "unavailable";
    const locMod = getOptionalLocationModule();
    if (locMod?.getForegroundPermissionsAsync) {
      try {
        const fg = await locMod.getForegroundPermissionsAsync();
        location = normalizeExpoPermissionResponse(fg);
        if (locMod.getBackgroundPermissionsAsync) {
          const bg = await locMod.getBackgroundPermissionsAsync();
          backgroundLocation = normalizeExpoPermissionResponse(bg);
        }
      } catch {
        location = "unavailable";
      }
    } else if (
      Platform.OS === "android" &&
      caps.locationAvailable &&
      typeof checkAndroidRuntimePermission === "function"
    ) {
      location = await checkAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.ACCESS_FINE_LOCATION ?? "android.permission.ACCESS_FINE_LOCATION",
        23,
      );
      if (caps.backgroundLocationAvailable) {
        backgroundLocation = await checkAndroidRuntimePermission(
          ANDROID_PERMISSIONS?.ACCESS_BACKGROUND_LOCATION ??
            "android.permission.ACCESS_BACKGROUND_LOCATION",
          29,
        );
      }
    }

    // 5. Android Health Connect / iOS Apple Health (HealthKit)
    let health: MobilePermissionStatus = "unavailable";
    if (caps.healthPlatformAvailable) {
      if (typeof checkHealthPlatformPermissionStatus === "function") {
        health = await checkHealthPlatformPermissionStatus();
      } else {
        health = previousStatusesRef.current.health === "granted" ? "granted" : "undetermined";
      }
    }

    applyStatuses({
      motion,
      health,
      location,
      backgroundLocation,
      notifications,
      camera,
    });
  }, [applyStatuses]);

  useEffect(() => {
    let active = true;
    setOnboardingLoaded(false);
    setManualPromptOpen(false);
    void (async () => {
      const raw = await readStoredFlag(storageKey);
      if (!active) return;
      setOnboardingCompleted(parsePermissionsOnboardingCompleted(raw));
      setOnboardingLoaded(true);
      await checkAllStatuses();
    })();

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && active) {
        void checkAllStatuses();
      }
    });

    return () => {
      active = false;
      sub?.remove?.();
    };
  }, [storageKey, checkAllStatuses]);

  const markOnboardingComplete = useCallback(async () => {
    setOnboardingCompleted(true);
    setManualPromptOpen(false);
    await writeStoredFlag(
      storageKey,
      JSON.stringify({ completed: true, updatedAt: new Date().toISOString() }),
    );
  }, [storageKey]);

  const requestMotionPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") return "unavailable";
    try {
      // On Android 10+ (API 29+), explicitly request ACTIVITY_RECOGNITION via PermissionsAndroid
      // so ALL Android OEMs show the native Physical Activity system prompt reliably.
      if (Platform.OS === "android" && typeof requestAndroidRuntimePermission === "function") {
        const androidRes = await requestAndroidRuntimePermission(
          ANDROID_PERMISSIONS?.ACTIVITY_RECOGNITION ?? "android.permission.ACTIVITY_RECOGNITION",
          {
            title: "Allow Physical Activity Access",
            message:
              "PulseFit uses your phone's step sensor to count real daily steps, walking distance, and active calories.",
          },
          29,
        );
        if (androidRes === "denied") {
          applyStatuses({ ...previousStatusesRef.current, motion: "denied" });
          return "denied";
        }
      }
      const result = await Pedometer.requestPermissionsAsync();
      const next = normalizeExpoPermissionResponse(result);
      applyStatuses({ ...previousStatusesRef.current, motion: next });
      return next;
    } catch {
      applyStatuses({ ...previousStatusesRef.current, motion: "denied" });
      return "denied";
    }
  }, [applyStatuses]);

  const requestHealthPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") return "unavailable";
    const next = await requestHealthPlatformAuthorization();
    if (next === "unavailable" && typeof openHealthPlatformSettings === "function") {
      // When native Health Connect / HealthKit SDK dialog is not directly linked, open system Health settings
      await openHealthPlatformSettings();
    }
    applyStatuses({ ...previousStatusesRef.current, health: next });
    return next;
  }, [applyStatuses]);

  const requestLocationPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") return "unavailable";
    const locMod = getOptionalLocationModule();
    if (locMod?.requestForegroundPermissionsAsync) {
      try {
        const res = await locMod.requestForegroundPermissionsAsync();
        const next = normalizeExpoPermissionResponse(res);
        applyStatuses({ ...previousStatusesRef.current, location: next });
        return next;
      } catch {
        applyStatuses({ ...previousStatusesRef.current, location: "denied" });
        return "denied";
      }
    }
    if (Platform.OS === "android" && typeof requestAndroidRuntimePermission === "function") {
      const next = await requestAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.ACCESS_FINE_LOCATION ?? "android.permission.ACCESS_FINE_LOCATION",
        {
          title: "Allow Location for Outdoor Distance",
          message:
            "PulseFit uses GPS location only while you track outdoor walking, running, or cycling workouts.",
        },
        23,
      );
      applyStatuses({ ...previousStatusesRef.current, location: next });
      return next;
    }
    applyStatuses({ ...previousStatusesRef.current, location: "unavailable" });
    return "unavailable";
  }, [applyStatuses]);

  const requestBackgroundLocationPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") return "unavailable";
    const locMod = getOptionalLocationModule();
    // Foreground location must be authorized before requesting optional background location
    if (previousStatusesRef.current.location !== "granted") {
      const fg = await requestLocationPermission();
      if (fg !== "granted") return fg;
    }
    if (locMod?.requestBackgroundPermissionsAsync) {
      try {
        const res = await locMod.requestBackgroundPermissionsAsync();
        const next = normalizeExpoPermissionResponse(res);
        applyStatuses({ ...previousStatusesRef.current, backgroundLocation: next });
        return next;
      } catch {
        applyStatuses({ ...previousStatusesRef.current, backgroundLocation: "denied" });
        return "denied";
      }
    }
    if (Platform.OS === "android" && typeof requestAndroidRuntimePermission === "function") {
      const next = await requestAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.ACCESS_BACKGROUND_LOCATION ??
          "android.permission.ACCESS_BACKGROUND_LOCATION",
        {
          title: "Optional Background Workout Location",
          message:
            "Allow PulseFit to continue measuring outdoor running or cycling distance when your screen is locked.",
        },
        29,
      );
      applyStatuses({ ...previousStatusesRef.current, backgroundLocation: next });
      return next;
    }
    applyStatuses({ ...previousStatusesRef.current, backgroundLocation: "unavailable" });
    return "unavailable";
  }, [applyStatuses, requestLocationPermission]);

  const requestNotificationPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") {
      const win = globalThis as any;
      if (typeof win.Notification?.requestPermission === "function") {
        try {
          const res = await win.Notification.requestPermission();
          const next: MobilePermissionStatus = res === "granted" ? "granted" : "denied";
          applyStatuses({ ...previousStatusesRef.current, notifications: next });
          return next;
        } catch {
          applyStatuses({ ...previousStatusesRef.current, notifications: "denied" });
          return "denied";
        }
      }
      return previousStatusesRef.current.notifications;
    }

    const Notifications = getSafeNotificationsModule();
    if (Notifications?.requestPermissionsAsync) {
      try {
        const result = await Notifications.requestPermissionsAsync();
        const next = normalizeExpoPermissionResponse(result);
        applyStatuses({ ...previousStatusesRef.current, notifications: next });
        if (next === "granted") {
          await enableNotificationDelivery().catch(() => {});
        }
        return next;
      } catch {
        applyStatuses({ ...previousStatusesRef.current, notifications: "denied" });
        return "denied";
      }
    }

    // Android 13+ (API 33+) fallback via PermissionsAndroid POST_NOTIFICATIONS
    if (Platform.OS === "android" && typeof requestAndroidRuntimePermission === "function") {
      const next = await requestAndroidRuntimePermission(
        ANDROID_PERMISSIONS?.POST_NOTIFICATIONS ?? "android.permission.POST_NOTIFICATIONS",
        {
          title: "Allow PulseFit Notifications",
          message:
            "Receive daily step & calorie goal achievements, workout reminders, and gym updates.",
        },
        33,
      );
      applyStatuses({ ...previousStatusesRef.current, notifications: next });
      return next;
    }

    applyStatuses({ ...previousStatusesRef.current, notifications: "unavailable" });
    return "unavailable";
  }, [applyStatuses]);

  const requestCameraPermission = useCallback(async (): Promise<MobilePermissionStatus> => {
    if (Platform.OS === "web") return "unavailable";
    try {
      const result = await Camera.requestCameraPermissionsAsync();
      const next = normalizeExpoPermissionResponse(result);
      applyStatuses({ ...previousStatusesRef.current, camera: next });
      return next;
    } catch {
      applyStatuses({ ...previousStatusesRef.current, camera: "denied" });
      return "denied";
    }
  }, [applyStatuses]);

  const requestAllPermissions = useCallback(async () => {
    setIsRequesting(true);
    try {
      const cur = previousStatusesRef.current;
      if (cur.motion !== "granted" && cur.motion !== "unavailable") {
        await requestMotionPermission();
      }
      if (cur.health && cur.health !== "granted" && cur.health !== "unavailable") {
        await requestHealthPermission();
      }
      if (cur.location && cur.location !== "granted" && cur.location !== "unavailable") {
        await requestLocationPermission();
      }
      if (cur.notifications !== "granted" && cur.notifications !== "unavailable") {
        await requestNotificationPermission();
      }
      if (cur.camera !== "granted" && cur.camera !== "unavailable") {
        await requestCameraPermission();
      }
      await markOnboardingComplete();
    } finally {
      setIsRequesting(false);
    }
  }, [
    requestMotionPermission,
    requestHealthPermission,
    requestLocationPermission,
    requestNotificationPermission,
    requestCameraPermission,
    markOnboardingComplete,
  ]);

  const dismissPermissionsPrompt = useCallback(async () => {
    await markOnboardingComplete();
  }, [markOnboardingComplete]);

  const openPermissionsPrompt = useCallback(() => {
    setManualPromptOpen(true);
    void checkAllStatuses();
  }, [checkAllStatuses]);

  const openDeviceSettings = useCallback(() => {
    void Linking.openSettings?.();
  }, []);

  const handleOpenHealthSettings = useCallback(() => {
    if (typeof openHealthPlatformSettings === "function") {
      void openHealthPlatformSettings();
    } else {
      void Linking.openSettings?.();
    }
  }, []);

  const autoShowOnboarding = shouldShowPermissionsOnboarding({
    platformOS: Platform.OS,
    onboardingLoaded,
    onboardingCompleted,
    statuses,
  });

  const summary = summarizeMobilePermissions(statuses);
  const healthPlatformLabel =
    Platform.OS === "android" ? "Android Health Connect" : "Apple Health (HealthKit)";

  return {
    permissionStatuses: statuses,
    sensorCapabilities: capabilities,
    healthPlatformLabel,
    revokedPermissions,
    permissionsOnboardingLoaded: onboardingLoaded,
    permissionsOnboardingCompleted: onboardingCompleted,
    showPermissionsPrompt: manualPromptOpen || autoShowOnboarding,
    isRequestingPermissions: isRequesting,
    motionPermissionGranted: summary.motionGranted,
    healthPermissionGranted: summary.healthGranted,
    locationPermissionGranted: summary.locationGranted,
    backgroundLocationPermissionGranted: summary.backgroundLocationGranted,
    notificationsPermissionGranted: summary.notificationsGranted,
    cameraPermissionGranted: summary.cameraGranted,
    needsMotionSetup: summary.needsMotionSetup,
    requestMotionPermission,
    requestHealthPermission,
    requestLocationPermission,
    requestBackgroundLocationPermission,
    requestNotificationPermission,
    requestCameraPermission,
    requestAllPermissions,
    dismissPermissionsPrompt,
    openPermissionsPrompt,
    openDeviceSettings,
    openHealthPlatformSettings: handleOpenHealthSettings,
    refreshPermissionStatuses: checkAllStatuses,
  };
}
