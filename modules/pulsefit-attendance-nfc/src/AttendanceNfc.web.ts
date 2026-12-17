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

export class AttendanceNfcError extends Error {
  readonly code: NfcErrorCode;
  constructor(code: NfcErrorCode, message: string) {
    super(message);
    this.name = "AttendanceNfcError";
    this.code = code;
  }
}

export function isNativeModuleLinked(): boolean {
  return false;
}

export async function getCapabilities(): Promise<NfcCapabilities> {
  return {
    platform: "web",
    nativeModuleAvailable: false,
    hasNfcHardware: false,
    isNfcEnabled: false,
    canReadIso7816: false,
    canPresentCredential: false,
    readerBlockReason: "WEB_PLATFORM_UNSUPPORTED",
    presenterBlockReason: "WEB_PLATFORM_UNSUPPORTED",
    aid: PULSEFIT_NFC_AID,
    protocolVersion: PULSEFIT_NFC_PROTOCOL_VERSION,
    supportsStrongBoxOrSecureEnclave: false,
    iosCardSessionEntitled: false,
  };
}

export async function isNfcAvailable(): Promise<boolean> {
  return false;
}

export async function isNfcEnabled(): Promise<boolean> {
  return false;
}

export async function enrollCredential(_options: EnrollCredentialOptions): Promise<EnrolledCredentialResult> {
  throw new AttendanceNfcError("NFC_UNAVAILABLE", "NFC device enrollment requires the PulseFit mobile app.");
}

export async function bindEnrolledCredential(_localKeyAlias: string, _credentialId: string): Promise<boolean> {
  return false;
}

export async function startCredentialPresentation(
  _options: StartPresentationOptions
): Promise<PresentationStateResult> {
  throw new AttendanceNfcError("NFC_UNAVAILABLE", "NFC pass presentation requires the PulseFit Android mobile app.");
}

export async function stopCredentialPresentation(): Promise<boolean> {
  return false;
}

export async function startReaderSession(_challenge: NfcChallengeInput): Promise<NfcSignedProofResult> {
  throw new AttendanceNfcError("NFC_UNAVAILABLE", "NFC reader requires the PulseFit mobile app (Android or iPhone).");
}

export async function stopReaderSession(): Promise<boolean> {
  return false;
}

export async function exchangeApdu(
  _commandHex: string,
  _aid?: string,
  _timeoutMs?: number
): Promise<ApduExchangeResult> {
  throw new AttendanceNfcError("NFC_UNAVAILABLE", "ISO 7816 APDU exchange is unavailable on web browsers.");
}

export async function getCredentialStatus(_credentialId?: string): Promise<CredentialStatusResult> {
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

export async function revokeCredential(_credentialId?: string, _localKeyAlias?: string): Promise<boolean> {
  return false;
}

export async function openNfcSettings(): Promise<boolean> {
  return false;
}

export function addPresentationListener(_listener: (event: NfcPresentationEvent) => void): SubscriptionHandle {
  return { remove: () => undefined };
}

export function addReaderStateListener(_listener: (event: NfcReaderStateEvent) => void): SubscriptionHandle {
  return { remove: () => undefined };
}
