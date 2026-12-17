import * as NativeNfc from "../../modules/pulsefit-attendance-nfc/src";
import type {
  NfcBlockReason,
  NfcCapabilities,
  NfcChallengeInput,
  NfcErrorCode,
  NfcPresentationEvent,
  NfcReaderStateEvent,
  NfcSignedProofResult,
  EnrollCredentialOptions,
  EnrolledCredentialResult,
  CredentialStatusResult,
  PresentationStateResult,
  StartPresentationOptions,
  SubscriptionHandle,
} from "../../modules/pulsefit-attendance-nfc/src";

export {
  PULSEFIT_NFC_AID,
  PULSEFIT_NFC_PROTOCOL_VERSION,
  AttendanceNfcError,
  isNativeModuleLinked,
} from "../../modules/pulsefit-attendance-nfc/src";

export type {
  NfcBlockReason,
  NfcCapabilities,
  NfcChallengeInput,
  NfcErrorCode,
  NfcPresentationEvent,
  NfcReaderStateEvent,
  NfcSignedProofResult,
  EnrollCredentialOptions,
  EnrolledCredentialResult,
  CredentialStatusResult,
  PresentationStateResult,
  StartPresentationOptions,
  SubscriptionHandle,
};

export function formatNfcBlockReason(reason: NfcBlockReason | null, role: "reader" | "presenter"): string {
  switch (reason) {
    case null:
      return role === "reader" ? "NFC Reader Ready" : "NFC Tap Pass Ready";
    case "WEB_PLATFORM_UNSUPPORTED":
      return role === "reader"
        ? "NFC reader requires the PulseFit mobile app (Android or iPhone). Use rotating QR on web."
        : "NFC tap pass requires the PulseFit Android app. Use dynamic QR on web.";
    case "NATIVE_MODULE_UNAVAILABLE":
      return "Custom native mobile build required for NFC (unavailable inside Expo Go). Dynamic QR is ready now.";
    case "HARDWARE_UNSUPPORTED":
      return "This device does not have NFC hardware. Dynamic QR attendance is available.";
    case "NFC_DISABLED":
      return "NFC is turned off on this phone. Enable NFC in device Settings or switch to QR.";
    case "HCE_UNSUPPORTED":
      return "This Android phone does not support Host Card Emulation (HCE). Use dynamic QR instead.";
    case "IOS_HCE_ENTITLEMENT_REQUIRED":
      return "iPhone NFC pass emulation requires Apple's restricted HCE approval. Use your dynamic 45-second QR pass.";
    case "DEVICE_LOCKED":
      return "Unlock your phone before tapping NFC.";
    case "CREDENTIAL_NOT_ENROLLED":
      return "Enroll this phone to enable NFC tap attendance.";
    default:
      return "NFC is currently unavailable. Use dynamic QR attendance.";
  }
}

export function formatNfcErrorMessage(error: unknown): { code: string; message: string; isCancelled: boolean } {
  const err = error as { code?: string; message?: string } | null;
  const code = String(err?.code || "UNKNOWN").toUpperCase();
  if (code === "SESSION_CANCELLED") {
    return { code, message: "NFC scan stopped.", isCancelled: true };
  }
  const friendlyMap: Record<string, string> = {
    NATIVE_MODULE_UNAVAILABLE:
      "Native NFC module is not bundled in this build (Expo Go does not include custom native NFC). Use QR instead.",
    NFC_UNAVAILABLE: "NFC hardware is not available on this device. Switch to QR.",
    NFC_DISABLED: "NFC is disabled. Open Settings to enable NFC or switch to QR.",
    HCE_UNSUPPORTED: "This phone does not support Android NFC card emulation (HCE). Use dynamic QR.",
    IOS_HCE_ENTITLEMENT_REQUIRED:
      "iPhone NFC card emulation is gated by Apple's restricted entitlement. Show your dynamic QR pass instead.",
    SESSION_TIMEOUT: "Timed out waiting for a phone tap. Tap again or switch to QR.",
    TAG_LOST: "Phones moved apart too quickly. Hold back-to-back steadily for 1 second.",
    APPLET_NOT_SELECTED:
      "PulseFit pass was not found. Ask the member to open PulseFit on Android, or scan their dynamic QR (required for iPhone members).",
    CREDENTIAL_NOT_ARMED: "Ask the member to open their Pass tab and tap 'Ready to Tap'.",
    DEVICE_LOCKED: "Member must unlock their phone before tapping NFC.",
    CREDENTIAL_NOT_FOUND: "No active NFC pass key found on this phone. Re-enroll your device pass.",
  };
  return {
    code,
    message: friendlyMap[code] || err?.message || "NFC exchange failed. Please retry or switch to QR.",
    isCancelled: false,
  };
}

export function formatVerificationMethodLabel(method?: string | null, source?: string | null): string {
  switch (method) {
    case "nfc_hce_apdu":
      return "NFC Tap";
    case "qr_member_pass":
      return "Member QR";
    case "qr_gym_session":
      return "Session QR";
    case "legacy_daily_qr":
      return "Daily QR";
    case "legacy_member_qr":
      return "Legacy QR";
    case "manual_desk":
      return "Manual";
    case "member_self":
      return "Self Check-In";
    default:
      if (source === "nfc") return "NFC Tap";
      if (source === "qr_code") return "QR Scan";
      if (source === "barcode") return "Barcode";
      if (source === "offline_sync") return "Offline Sync";
      return "Manual";
  }
}

export const attendanceNfc = {
  getCapabilities: () => NativeNfc.getCapabilities(),
  isNfcAvailable: () => NativeNfc.isNfcAvailable(),
  isNfcEnabled: () => NativeNfc.isNfcEnabled(),
  enrollCredential: (opts: EnrollCredentialOptions) => NativeNfc.enrollCredential(opts),
  bindEnrolledCredential: (alias: string, credId: string) => NativeNfc.bindEnrolledCredential(alias, credId),
  startCredentialPresentation: (opts: StartPresentationOptions) => NativeNfc.startCredentialPresentation(opts),
  stopCredentialPresentation: () => NativeNfc.stopCredentialPresentation(),
  startReaderSession: (challenge: NfcChallengeInput) => NativeNfc.startReaderSession(challenge),
  stopReaderSession: () => NativeNfc.stopReaderSession(),
  exchangeApdu: (commandHex: string, aid?: string, timeoutMs?: number) =>
    NativeNfc.exchangeApdu(commandHex, aid, timeoutMs),
  getCredentialStatus: (credentialId?: string) => NativeNfc.getCredentialStatus(credentialId),
  revokeCredential: (credentialId?: string, localKeyAlias?: string) =>
    NativeNfc.revokeCredential(credentialId, localKeyAlias),
  openNfcSettings: () => NativeNfc.openNfcSettings(),
  addPresentationListener: (cb: (e: NfcPresentationEvent) => void) => NativeNfc.addPresentationListener(cb),
  addReaderStateListener: (cb: (e: NfcReaderStateEvent) => void) => NativeNfc.addReaderStateListener(cb),
};
