import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  LiveActivityActionEvent,
  LiveActivityCapabilities,
  LiveActivityPayload,
  SubscriptionHandle,
} from "./WorkoutLiveActivity.types";

interface NativePulseFitLiveActivityModule {
  getCapabilities(): Promise<LiveActivityCapabilities>;
  startLiveActivity(payload: LiveActivityPayload): Promise<boolean>;
  updateLiveActivity(payload: LiveActivityPayload): Promise<boolean>;
  stopLiveActivity(): Promise<boolean>;
  addListener?: (eventName: string, listener: (event: any) => void) => SubscriptionHandle;
}

const nativeModule =
  requireOptionalNativeModule<NativePulseFitLiveActivityModule>("PulseFitLiveActivity");

function getPlatformName(): LiveActivityCapabilities["platform"] {
  if (Platform.OS === "android") return "android";
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "web") return "web";
  return "unknown";
}

export function isNativeLiveActivityLinked(): boolean {
  return nativeModule !== null;
}

export async function getCapabilities(): Promise<LiveActivityCapabilities> {
  const platform = getPlatformName();
  if (!nativeModule) {
    return {
      platform,
      nativeModuleAvailable: false,
      canShowLockScreenLive: false,
      supportsDynamicIsland: false,
      reason: platform === "web" ? "WEB_UNSUPPORTED" : "NATIVE_MODULE_UNAVAILABLE",
    };
  }
  try {
    return await nativeModule.getCapabilities();
  } catch {
    return {
      platform,
      nativeModuleAvailable: false,
      canShowLockScreenLive: false,
      supportsDynamicIsland: false,
      reason: "CAPABILITY_CHECK_FAILED",
    };
  }
}

export async function startLiveActivity(payload: LiveActivityPayload): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return Boolean(await nativeModule.startLiveActivity(payload));
  } catch {
    return false;
  }
}

export async function updateLiveActivity(payload: LiveActivityPayload): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return Boolean(await nativeModule.updateLiveActivity(payload));
  } catch {
    return false;
  }
}

export async function stopLiveActivity(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return Boolean(await nativeModule.stopLiveActivity());
  } catch {
    return false;
  }
}

export function addActionListener(
  listener: (event: LiveActivityActionEvent) => void,
): SubscriptionHandle {
  if (!nativeModule || typeof nativeModule.addListener !== "function") {
    return { remove: () => undefined };
  }
  return nativeModule.addListener("onLiveTrackAction", listener);
}
