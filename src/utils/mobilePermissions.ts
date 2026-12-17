export type MobilePermissionStatus =
  | "checking"
  | "undetermined"
  | "granted"
  | "denied"
  | "unavailable";

export type MobilePermissionStates = {
  motion: MobilePermissionStatus;
  notifications: MobilePermissionStatus;
  camera: MobilePermissionStatus;
  health?: MobilePermissionStatus;
  location?: MobilePermissionStatus;
  backgroundLocation?: MobilePermissionStatus;
};

export const INITIAL_MOBILE_PERMISSION_STATES: MobilePermissionStates = {
  motion: "checking",
  notifications: "checking",
  camera: "checking",
  health: "checking",
  location: "checking",
  backgroundLocation: "unavailable",
};

export function getPermissionsOnboardingStorageKey(userId?: string | null): string {
  const safeId = String(userId ?? "member").replace(/[^a-zA-Z0-9._-]/g, "_");
  return `mobile-permissions-onboarding-v1-${safeId}`;
}

export function parsePermissionsOnboardingCompleted(
  raw: string | null | undefined,
): boolean {
  if (!raw) return false;
  if (raw === "true" || raw === "1") return true;
  try {
    const parsed = JSON.parse(raw) as { completed?: unknown } | boolean | null;
    if (typeof parsed === "boolean") return parsed;
    return Boolean(parsed && typeof parsed === "object" && parsed.completed === true);
  } catch {
    return false;
  }
}

export function normalizeExpoPermissionResponse(
  response: { granted?: boolean; canAskAgain?: boolean; status?: string } | null | undefined,
): MobilePermissionStatus {
  if (!response) return "unavailable";
  if (response.granted || response.status === "granted") return "granted";
  if (response.status === "denied") return "denied";
  return "undetermined";
}

export function shouldShowPermissionsOnboarding(params: {
  platformOS: string;
  onboardingLoaded: boolean;
  onboardingCompleted: boolean;
  statuses: MobilePermissionStates;
}): boolean {
  if (params.platformOS === "web") return false;
  if (!params.onboardingLoaded || params.onboardingCompleted) return false;
  if (
    params.statuses.motion === "checking" ||
    params.statuses.notifications === "checking"
  ) {
    return false;
  }

  // Show on first open whenever at least one core askable permission is not granted yet
  const askable = [
    params.statuses.motion,
    params.statuses.notifications,
    params.statuses.camera,
    params.statuses.health ?? "unavailable",
    params.statuses.location ?? "unavailable",
  ].filter((st) => st !== "unavailable" && st !== "checking");

  if (askable.length === 0) return false;
  return askable.some((st) => st !== "granted");
}

export function hasMotionSensorPermission(status: MobilePermissionStatus): boolean {
  return status === "granted";
}

/**
 * Detects permissions that were previously granted and subsequently revoked externally
 * in iOS/Android system Settings.
 */
export function detectExternalRevocations(
  previous: MobilePermissionStates,
  next: MobilePermissionStates,
): Array<keyof MobilePermissionStates> {
  const keys: Array<keyof MobilePermissionStates> = [
    "motion",
    "health",
    "location",
    "backgroundLocation",
    "notifications",
    "camera",
  ];
  const revoked: Array<keyof MobilePermissionStates> = [];
  for (const key of keys) {
    if (previous[key] === "granted" && next[key] === "denied") {
      revoked.push(key);
    }
  }
  return revoked;
}

export function summarizeMobilePermissions(statuses: MobilePermissionStates): {
  motionGranted: boolean;
  healthGranted: boolean;
  locationGranted: boolean;
  backgroundLocationGranted: boolean;
  notificationsGranted: boolean;
  cameraGranted: boolean;
  allAvailableGranted: boolean;
  needsMotionSetup: boolean;
} {
  const motionGranted = statuses.motion === "granted";
  const healthGranted = statuses.health === "granted";
  const locationGranted = statuses.location === "granted";
  const backgroundLocationGranted = statuses.backgroundLocation === "granted";
  const notificationsGranted = statuses.notifications === "granted";
  const cameraGranted = statuses.camera === "granted";

  const available = [
    statuses.motion,
    statuses.notifications,
    statuses.camera,
    statuses.health ?? "unavailable",
    statuses.location ?? "unavailable",
  ].filter((st) => st !== "unavailable" && st !== "checking");
  const allAvailableGranted =
    available.length > 0 && available.every((st) => st === "granted");
  const needsMotionSetup =
    statuses.motion === "undetermined" || statuses.motion === "denied";

  return {
    motionGranted,
    healthGranted,
    locationGranted,
    backgroundLocationGranted,
    notificationsGranted,
    cameraGranted,
    allAvailableGranted,
    needsMotionSetup,
  };
}
