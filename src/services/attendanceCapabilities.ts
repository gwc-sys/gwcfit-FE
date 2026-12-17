import Constants from "expo-constants";
import { AppState, Platform } from "react-native";
import { attendanceNfc, formatNfcBlockReason, type NfcBlockReason, type NfcCapabilities } from "./attendanceNfc";

export type RecommendedMemberMethod = "nfc_hce" | "qr_member_pass" | "qr_gym_session";
export type RecommendedStaffMethod = "nfc_reader" | "qr_scan_member" | "qr_show_session";

export interface AttendanceCapabilityProfile {
  platform: "android" | "ios" | "web" | "unknown";
  osVersion: string;
  executionEnvironment: string;
  isExpoGo: boolean;
  nativeModuleAvailable: boolean;
  hasNfcHardware: boolean;
  isNfcEnabled: boolean;
  canReadNfcIso7816: boolean;
  canPresentNfcHce: boolean;
  readerBlockReason: NfcBlockReason | null;
  presenterBlockReason: NfcBlockReason | null;
  readerStatusText: string;
  presenterStatusText: string;
  supportsStrongBoxOrSecureEnclave: boolean;
  iosCardSessionEntitled: boolean;
  cameraPermissionStatus: "granted" | "denied" | "undetermined" | "unavailable";
  isOnline: boolean;
  appState: string;
  recommendedMemberMethod: RecommendedMemberMethod;
  recommendedStaffMethod: RecommendedStaffMethod;
}

async function readCameraPermissionSafely(): Promise<AttendanceCapabilityProfile["cameraPermissionStatus"]> {
  if (Platform.OS === "web") return "unavailable";
  try {
    // Dynamic require avoids crashing unit tests that mock only parts of expo-camera.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const expoCamera = require("expo-camera") as {
      Camera?: { getCameraPermissionsAsync?: () => Promise<{ status?: string }> };
    };
    const res = await expoCamera?.Camera?.getCameraPermissionsAsync?.();
    if (res?.status === "granted") return "granted";
    if (res?.status === "denied") return "denied";
    return "undetermined";
  } catch {
    return "undetermined";
  }
}

function readOnlineStatus(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  if (Platform.OS === "web" && typeof nav?.onLine === "boolean") {
    return nav.onLine;
  }
  return true;
}

export async function detectAttendanceCapabilities(options?: {
  nfcPolicyEnabled?: boolean;
  qrPolicyEnabled?: boolean;
}): Promise<AttendanceCapabilityProfile> {
  const execEnv = String((Constants as { executionEnvironment?: string }).executionEnvironment || "unknown");
  const isExpoGo =
    execEnv === "storeClient" ||
    Boolean((Constants as { appOwnership?: string }).appOwnership === "expo");

  const nfc: NfcCapabilities = await attendanceNfc.getCapabilities();
  const cameraPermissionStatus = await readCameraPermissionSafely();
  const isOnline = readOnlineStatus();
  const nfcAllowed = options?.nfcPolicyEnabled !== false;
  const qrAllowed = options?.qrPolicyEnabled !== false;

  const canReadNfc = nfc.canReadIso7816 && nfcAllowed;
  const canPresentNfc = nfc.canPresentCredential && nfcAllowed;

  const recommendedMemberMethod: RecommendedMemberMethod = canPresentNfc
    ? "nfc_hce"
    : qrAllowed
      ? "qr_member_pass"
      : "qr_gym_session";

  const recommendedStaffMethod: RecommendedStaffMethod = canReadNfc
    ? "nfc_reader"
    : Platform.OS === "web"
      ? "qr_show_session"
      : "qr_scan_member";

  return {
    platform: nfc.platform,
    osVersion: String(Platform.Version ?? ""),
    executionEnvironment: execEnv,
    isExpoGo,
    nativeModuleAvailable: nfc.nativeModuleAvailable,
    hasNfcHardware: nfc.hasNfcHardware,
    isNfcEnabled: nfc.isNfcEnabled,
    canReadNfcIso7816: nfc.canReadIso7816,
    canPresentNfcHce: nfc.canPresentCredential,
    readerBlockReason: nfc.readerBlockReason,
    presenterBlockReason: nfc.presenterBlockReason,
    readerStatusText: formatNfcBlockReason(nfc.readerBlockReason, "reader"),
    presenterStatusText: formatNfcBlockReason(nfc.presenterBlockReason, "presenter"),
    supportsStrongBoxOrSecureEnclave: nfc.supportsStrongBoxOrSecureEnclave,
    iosCardSessionEntitled: nfc.iosCardSessionEntitled,
    cameraPermissionStatus,
    isOnline,
    appState: AppState.currentState || "active",
    recommendedMemberMethod,
    recommendedStaffMethod,
  };
}
