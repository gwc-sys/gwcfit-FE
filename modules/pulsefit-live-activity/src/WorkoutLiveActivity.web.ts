import type {
  LiveActivityActionEvent,
  LiveActivityCapabilities,
  LiveActivityPayload,
  SubscriptionHandle,
} from "./WorkoutLiveActivity.types";

export function isNativeLiveActivityLinked(): boolean {
  return false;
}

export async function getCapabilities(): Promise<LiveActivityCapabilities> {
  return {
    platform: "web",
    nativeModuleAvailable: false,
    canShowLockScreenLive: false,
    supportsDynamicIsland: false,
    reason: "WEB_UNSUPPORTED",
  };
}

export async function startLiveActivity(_payload: LiveActivityPayload): Promise<boolean> {
  return false;
}

export async function updateLiveActivity(_payload: LiveActivityPayload): Promise<boolean> {
  return false;
}

export async function stopLiveActivity(): Promise<boolean> {
  return false;
}

export function addActionListener(
  _listener: (event: LiveActivityActionEvent) => void,
): SubscriptionHandle {
  return { remove: () => undefined };
}
