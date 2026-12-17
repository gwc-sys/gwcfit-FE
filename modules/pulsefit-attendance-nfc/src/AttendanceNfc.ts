import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  ApduExchangeResult,
  CredentialStatusResult,
  EnrollCredentialOptions,
  EnrolledCredentialResult,
  NfcCapabilities,
  NfcChallengeInput,
  NfcErrorCode,
  NfcPresentationEvent,
  NfcReaderStateEvent,
  NfcSignedProofResult,
  PresentationStateResult,
  StartPresentationOptions,
  SubscriptionHandle,
} from "./AttendanceNfc.types";

export const PULSEFIT_NFC_AID = "F0504647594D41545401";
export const PULSEFIT_NFC_PROTOCOL_VERSION = 1;

interface NativePulseFitNfcModule {
  getCapabilities(): Promise<NfcCapabilities>;
  isNfcAvailable(): Promise<boolean>;
  isNfcEnabled(): Promise<boolean>;
  enrollCredential(options: EnrollCredentialOptions): Promise<EnrolledCredentialResult>;
  bindEnrolledCredential(localKeyAlias: string, credentialId: string): Promise<boolean>;
  startCredentialPresentation(options: StartPresentationOptions): Promise<PresentationStateResult>;
  stopCredentialPresentation(): Promise<boolean>;
  startReaderSession(challenge: NfcChallengeInput): Promise<NfcSignedProofResult>;
  stopReaderSession(): Promise<boolean>;
  exchangeApdu(commandHex: string, aid?: string, timeoutMs?: number): Promise<ApduExchangeResult>;
  getCredentialStatus(credentialId?: string): Promise<CredentialStatusResult>;
  revokeCredential(credentialId?: string, localKeyAlias?: string): Promise<boolean>;
  openNfcSettings(): Promise<boolean>;
  addListener?: (eventName: string, listener: (event: any) => void) => SubscriptionHandle;
}

const nativeModule = requireOptionalNativeModule<NativePulseFitNfcModule>("PulseFitAttendanceNfc");

export class AttendanceNfcError extends Error {
  readonly code: NfcErrorCode;
  constructor(code: NfcErrorCode, message: string) {
    super(message);
    this.name = "AttendanceNfcError";
    this.code = code;
  }
}

function getPlatformName(): NfcCapabilities["platform"] {
  if (Platform.OS === "android") return "android";
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "web") return "web";
  return "unknown";
}

function unavailableCapabilities(): NfcCapabilities {
  const platform = getPlatformName();
  return {
    platform,
    nativeModuleAvailable: false,
    hasNfcHardware: false,
    isNfcEnabled: false,
    canReadIso7816: false,
    canPresentCredential: false,
    readerBlockReason: platform === "web" ? "WEB_PLATFORM_UNSUPPORTED" : "NATIVE_MODULE_UNAVAILABLE",
    presenterBlockReason:
      platform === "web"
        ? "WEB_PLATFORM_UNSUPPORTED"
        : platform === "ios"
          ? "IOS_HCE_ENTITLEMENT_REQUIRED"
          : "NATIVE_MODULE_UNAVAILABLE",
    aid: PULSEFIT_NFC_AID,
    protocolVersion: PULSEFIT_NFC_PROTOCOL_VERSION,
    supportsStrongBoxOrSecureEnclave: false,
    iosCardSessionEntitled: false,
  };
}

function mapNativeError(error: unknown): AttendanceNfcError {
  if (error instanceof AttendanceNfcError) return error;
  const errObj = error as { code?: string; message?: string } | null;
  const rawCode = String(errObj?.code || "").toUpperCase();
  const knownCodes: ReadonlySet<string> = new Set<NfcErrorCode>([
    "NATIVE_MODULE_UNAVAILABLE",
    "NFC_UNAVAILABLE",
    "NFC_DISABLED",
    "HCE_UNSUPPORTED",
    "IOS_HCE_ENTITLEMENT_REQUIRED",
    "KEY_GENERATION_FAILED",
    "CREDENTIAL_NOT_FOUND",
    "ACTIVITY_UNAVAILABLE",
    "SESSION_CANCELLED",
    "SESSION_TIMEOUT",
    "TAG_LOST",
    "APPLET_NOT_SELECTED",
    "CREDENTIAL_NOT_ARMED",
    "DEVICE_LOCKED",
    "PROTOCOL_ERROR",
    "INVALID_ARGUMENT",
    "IO_ERROR",
  ]);
  const code = (knownCodes.has(rawCode) ? rawCode : "UNKNOWN") as NfcErrorCode;
  return new AttendanceNfcError(code, errObj?.message || "NFC operation failed.");
}

function requireModule(): NativePulseFitNfcModule {
  if (!nativeModule) {
    throw new AttendanceNfcError(
      "NATIVE_MODULE_UNAVAILABLE",
      "PulseFit native NFC module is not present in this runtime. Build a custom Expo development or production binary."
    );
  }
  return nativeModule;
}

export function isNativeModuleLinked(): boolean {
  return nativeModule !== null;
}

export async function getCapabilities(): Promise<NfcCapabilities> {
  if (!nativeModule) return unavailableCapabilities();
  try {
    return await nativeModule.getCapabilities();
  } catch {
    return unavailableCapabilities();
  }
}

export async function isNfcAvailable(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.isNfcAvailable();
  } catch {
    return false;
  }
}

export async function isNfcEnabled(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.isNfcEnabled();
  } catch {
    return false;
  }
}

export async function enrollCredential(options: EnrollCredentialOptions): Promise<EnrolledCredentialResult> {
  try {
    return await requireModule().enrollCredential(options);
  } catch (error) {
    throw mapNativeError(error);
  }
}

export async function bindEnrolledCredential(localKeyAlias: string, credentialId: string): Promise<boolean> {
  try {
    return await requireModule().bindEnrolledCredential(localKeyAlias, credentialId);
  } catch (error) {
    throw mapNativeError(error);
  }
}

export async function startCredentialPresentation(
  options: StartPresentationOptions
): Promise<PresentationStateResult> {
  try {
    return await requireModule().startCredentialPresentation(options);
  } catch (error) {
    throw mapNativeError(error);
  }
}

export async function stopCredentialPresentation(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.stopCredentialPresentation();
  } catch {
    return false;
  }
}

export async function startReaderSession(challenge: NfcChallengeInput): Promise<NfcSignedProofResult> {
  try {
    return await requireModule().startReaderSession({
      ...challenge,
      protocolVersion: challenge.protocolVersion ?? PULSEFIT_NFC_PROTOCOL_VERSION,
      aid: challenge.aid ?? PULSEFIT_NFC_AID,
    });
  } catch (error) {
    throw mapNativeError(error);
  }
}

export async function stopReaderSession(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.stopReaderSession();
  } catch {
    return false;
  }
}

export async function exchangeApdu(
  commandHex: string,
  aid: string = PULSEFIT_NFC_AID,
  timeoutMs: number = 2500
): Promise<ApduExchangeResult> {
  try {
    return await requireModule().exchangeApdu(commandHex, aid, timeoutMs);
  } catch (error) {
    throw mapNativeError(error);
  }
}

export async function getCredentialStatus(credentialId?: string): Promise<CredentialStatusResult> {
  if (!nativeModule) {
    return {
      exists: false,
      credentialId: null,
      localKeyAlias: null,
      keyProtectionLevel: "unknown",
      counter: 0,
      isArmed: false,
      armedUntilEpochMs: null,
    };
  }
  try {
    return await nativeModule.getCredentialStatus(credentialId);
  } catch {
    return {
      exists: false,
      credentialId: null,
      localKeyAlias: null,
      keyProtectionLevel: "unknown",
      counter: 0,
      isArmed: false,
      armedUntilEpochMs: null,
    };
  }
}

export async function revokeCredential(credentialId?: string, localKeyAlias?: string): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.revokeCredential(credentialId, localKeyAlias);
  } catch {
    return false;
  }
}

export async function openNfcSettings(): Promise<boolean> {
  if (!nativeModule) return false;
  try {
    return await nativeModule.openNfcSettings();
  } catch {
    return false;
  }
}

export function addPresentationListener(listener: (event: NfcPresentationEvent) => void): SubscriptionHandle {
  if (!nativeModule || typeof nativeModule.addListener !== "function") {
    return { remove: () => undefined };
  }
  return nativeModule.addListener("onPresentationEvent", listener);
}

export function addReaderStateListener(listener: (event: NfcReaderStateEvent) => void): SubscriptionHandle {
  if (!nativeModule || typeof nativeModule.addListener !== "function") {
    return { remove: () => undefined };
  }
  return nativeModule.addListener("onReaderStateEvent", listener);
}
