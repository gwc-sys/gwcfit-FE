export type NfcPlatform = "android" | "ios" | "web" | "unknown";

export type KeyProtectionLevel =
  | "strongbox"
  | "tee"
  | "secure_enclave"
  | "keychain_software"
  | "software"
  | "unknown";

export type NfcBlockReason =
  | "NATIVE_MODULE_UNAVAILABLE"
  | "WEB_PLATFORM_UNSUPPORTED"
  | "HARDWARE_UNSUPPORTED"
  | "NFC_DISABLED"
  | "HCE_UNSUPPORTED"
  | "IOS_HCE_ENTITLEMENT_REQUIRED"
  | "DEVICE_LOCKED"
  | "CREDENTIAL_NOT_ENROLLED"
  | "UNKNOWN";

export type NfcErrorCode =
  | "NATIVE_MODULE_UNAVAILABLE"
  | "NFC_UNAVAILABLE"
  | "NFC_DISABLED"
  | "HCE_UNSUPPORTED"
  | "IOS_HCE_ENTITLEMENT_REQUIRED"
  | "KEY_GENERATION_FAILED"
  | "CREDENTIAL_NOT_FOUND"
  | "ACTIVITY_UNAVAILABLE"
  | "SESSION_CANCELLED"
  | "SESSION_TIMEOUT"
  | "TAG_LOST"
  | "APPLET_NOT_SELECTED"
  | "CREDENTIAL_NOT_ARMED"
  | "DEVICE_LOCKED"
  | "PROTOCOL_ERROR"
  | "INVALID_ARGUMENT"
  | "IO_ERROR"
  | "UNKNOWN";

export interface NfcCapabilities {
  platform: NfcPlatform;
  nativeModuleAvailable: boolean;
  hasNfcHardware: boolean;
  isNfcEnabled: boolean;
  canReadIso7816: boolean;
  canPresentCredential: boolean;
  readerBlockReason: NfcBlockReason | null;
  presenterBlockReason: NfcBlockReason | null;
  aid: string;
  protocolVersion: number;
  supportsStrongBoxOrSecureEnclave: boolean;
  iosCardSessionEntitled: boolean;
}

export interface EnrollCredentialOptions {
  userId: string;
  gymId: string;
  deviceIdentifier: string;
  proofNonce?: string;
}

export interface EnrolledCredentialResult {
  localKeyAlias: string;
  publicKeySpkiB64: string;
  keyProtectionLevel: KeyProtectionLevel;
  proofNonce: string;
  proofSignatureB64: string;
  nfcPresentmentCapable: boolean;
}

export interface CredentialStatusResult {
  exists: boolean;
  credentialId: string | null;
  localKeyAlias: string | null;
  keyProtectionLevel: KeyProtectionLevel;
  counter: number;
  isArmed: boolean;
  armedUntilEpochMs: number | null;
}

export interface StartPresentationOptions {
  credentialId: string;
  localKeyAlias?: string;
  durationMs?: number;
}

export interface PresentationStateResult {
  armed: boolean;
  credentialId: string | null;
  armedUntilEpochMs: number | null;
}

export interface NfcChallengeInput {
  challengeId: string;
  nonceB64: string;
  expiresAtEpochSec: number;
  readerContextHashHex: string;
  actionCode: 0 | 1 | 2;
  protocolVersion?: number;
  aid?: string;
  promptMessage?: string;
  timeoutMs?: number;
}

export interface NfcSignedProofResult {
  protocolVersion: number;
  keyAlgorithm: number;
  credentialId: string;
  challengeId: string;
  actionCode: number;
  counter: number;
  signatureRawB64: string;
  rfExchangeMs: number;
  selectFlags: number;
}

export interface ApduExchangeResult {
  responseHex: string;
  statusWordHex: string;
  elapsedMs: number;
}

export interface NfcPresentationEvent {
  type: "armed" | "disarmed" | "selected" | "signed" | "rejected" | "deactivated";
  credentialId?: string;
  challengeId?: string;
  counter?: number;
  statusWordHex?: string;
  reason?: string;
  timestampMs: number;
}

export interface NfcReaderStateEvent {
  type: "started" | "stopped" | "tag_discovered" | "proof_read" | "error";
  code?: NfcErrorCode | string;
  message?: string;
  timestampMs: number;
}

export interface SubscriptionHandle {
  remove: () => void;
}
