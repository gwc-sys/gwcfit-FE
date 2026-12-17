import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shouldRetryQuery } from "../services/queryClient";
import {
  attendanceVerificationApi,
  extractAttendanceApiError,
  generateIdempotencyKey,
  isOpaqueQrToken,
} from "../services/api/attendance";
import { attendanceApi } from "../services/api/operations";
import {
  detectAttendanceCapabilities,
  type AttendanceCapabilityProfile,
} from "../services/attendanceCapabilities";
import {
  getAttendanceDeviceIdentifier,
  getDefaultAttendanceDeviceLabel,
  getDeviceOsVersionLabel,
  getSavedReaderDeviceId,
  setSavedReaderDeviceId,
} from "../services/attendanceDeviceId";
import {
  attendanceNfc,
  formatNfcErrorMessage,
  type CredentialStatusResult,
  type NfcPresentationEvent,
} from "../services/attendanceNfc";
import type {
  AttendanceActionHint,
  AttendancePolicyUpdatePayload,
  AttendanceVerificationResult,
  DeviceCredential,
  QrIssueResponse,
  ReaderDevice,
} from "../types/saas";

const DEFAULT_CAPABILITY_PROFILE: AttendanceCapabilityProfile = {
  platform: Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "web",
  osVersion: String(Platform.Version ?? ""),
  executionEnvironment: "unknown",
  isExpoGo: false,
  nativeModuleAvailable: false,
  hasNfcHardware: false,
  isNfcEnabled: false,
  canReadNfcIso7816: false,
  canPresentNfcHce: false,
  readerBlockReason: Platform.OS === "web" ? "WEB_PLATFORM_UNSUPPORTED" : "NATIVE_MODULE_UNAVAILABLE",
  presenterBlockReason:
    Platform.OS === "web"
      ? "WEB_PLATFORM_UNSUPPORTED"
      : Platform.OS === "ios"
        ? "IOS_HCE_ENTITLEMENT_REQUIRED"
        : "NATIVE_MODULE_UNAVAILABLE",
  readerStatusText:
    Platform.OS === "web"
      ? "NFC reader requires the PulseFit mobile app (Android or iPhone)."
      : "Checking NFC hardware capabilities...",
  presenterStatusText:
    Platform.OS === "ios"
      ? "iPhone NFC pass emulation requires Apple's restricted HCE approval. Use dynamic QR."
      : Platform.OS === "web"
        ? "NFC tap pass requires the PulseFit Android app."
        : "Checking NFC hardware capabilities...",
  supportsStrongBoxOrSecureEnclave: false,
  iosCardSessionEntitled: false,
  cameraPermissionStatus: Platform.OS === "web" ? "unavailable" : "undetermined",
  isOnline: true,
  appState: "active",
  recommendedMemberMethod: "qr_member_pass",
  recommendedStaffMethod: Platform.OS === "web" ? "qr_show_session" : "qr_scan_member",
};

export function useAttendanceCapabilities(options?: {
  enabled?: boolean;
}) {
  const enabled = options?.enabled !== false;
  const [deviceProfile, setDeviceProfile] = useState<AttendanceCapabilityProfile>(DEFAULT_CAPABILITY_PROFILE);

  const serverQuery = useQuery({
    queryKey: ["attendance", "capabilities"],
    queryFn: ({ signal }) => attendanceVerificationApi.getCapabilities(signal),
    enabled,
    staleTime: 60_000,
    retry: shouldRetryQuery,
  });

  const refreshDevice = useCallback(async () => {
    const profile = await detectAttendanceCapabilities({
      nfcPolicyEnabled: serverQuery.data?.policy.nfc_enabled,
      qrPolicyEnabled: serverQuery.data?.policy.qr_enabled,
    });
    setDeviceProfile(profile);
    return profile;
  }, [serverQuery.data?.policy.nfc_enabled, serverQuery.data?.policy.qr_enabled]);

  useEffect(() => {
    void refreshDevice();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void refreshDevice();
      }
    });
    return () => sub.remove();
  }, [refreshDevice]);

  return {
    device: deviceProfile,
    server: serverQuery.data,
    isLoading: serverQuery.isLoading,
    refreshDevice,
    openNfcSettings: () => attendanceNfc.openNfcSettings(),
  };
}

export function useMemberAttendancePass(params: {
  userId?: string | null;
  gymId?: string | null;
  enabled?: boolean;
}) {
  const enabled = params.enabled !== false && Boolean(params.userId && params.gymId);
  const queryClient = useQueryClient();
  const caps = useAttendanceCapabilities({ enabled });

  const [localStatus, setLocalStatus] = useState<CredentialStatusResult>({
    exists: false,
    credentialId: null,
    localKeyAlias: null,
    keyProtectionLevel: "unknown",
    counter: 0,
    isArmed: false,
    armedUntilEpochMs: null,
  });
  const [nfcArmSecondsLeft, setNfcArmSecondsLeft] = useState<number>(0);
  const [lastPresentationEvent, setLastPresentationEvent] = useState<NfcPresentationEvent | null>(null);
  const [memberQr, setMemberQr] = useState<QrIssueResponse | null>(null);
  const [memberQrSecondsLeft, setMemberQrSecondsLeft] = useState<number>(0);
  const [autoRotateQr, setAutoRotateQr] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const credentialsQuery = useQuery({
    queryKey: ["attendance", "credentials", "mine"],
    queryFn: ({ signal }) => attendanceVerificationApi.listCredentials({ include_revoked: true }, signal),
    enabled,
    staleTime: 30_000,
    retry: shouldRetryQuery,
  });

  const activeServerCredential: DeviceCredential | null =
    (credentialsQuery.data ?? []).find((c) => c.status === "active" && c.is_active) ?? null;

  const syncLocalStatus = useCallback(async () => {
    const status = await attendanceNfc.getCredentialStatus(activeServerCredential?.id);
    setLocalStatus(status);
    if (status.isArmed && status.armedUntilEpochMs) {
      setNfcArmSecondsLeft(Math.max(0, Math.ceil((status.armedUntilEpochMs - Date.now()) / 1000)));
    } else {
      setNfcArmSecondsLeft(0);
    }
  }, [activeServerCredential?.id]);

  useEffect(() => {
    void syncLocalStatus();
  }, [syncLocalStatus]);

  // Listen for Android HCE APDU presentation events
  useEffect(() => {
    const sub = attendanceNfc.addPresentationListener((event) => {
      setLastPresentationEvent(event);
      if (event.type === "signed") {
        setStatusMessage("NFC tap signed — waiting for gym desk confirmation...");
        setErrorMessage(null);
        void queryClient.invalidateQueries({ queryKey: ["member", "attendance"] });
        void queryClient.invalidateQueries({ queryKey: ["member", "dashboard"] });
      } else if (event.type === "disarmed") {
        setLocalStatus((prev) => ({ ...prev, isArmed: false, armedUntilEpochMs: null }));
        setNfcArmSecondsLeft(0);
      } else if (event.type === "rejected" && event.reason === "DEVICE_LOCKED") {
        setErrorMessage("Unlock your phone before tapping NFC.");
      }
    });
    return () => sub.remove();
  }, [queryClient]);

  // Countdown for armed NFC presentation + auto-disarm on background/unmount
  useEffect(() => {
    if (!localStatus.isArmed || !localStatus.armedUntilEpochMs) return;
    const until = localStatus.armedUntilEpochMs;
    const timer = setInterval(() => {
      const rem = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setNfcArmSecondsLeft(rem);
      if (rem <= 0) {
        void attendanceNfc.stopCredentialPresentation();
        setLocalStatus((prev) => ({ ...prev, isArmed: false, armedUntilEpochMs: null }));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [localStatus.isArmed, localStatus.armedUntilEpochMs]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") {
        void attendanceNfc.stopCredentialPresentation();
        setLocalStatus((prev) => ({ ...prev, isArmed: false, armedUntilEpochMs: null }));
        setNfcArmSecondsLeft(0);
      }
    });
    return () => {
      sub.remove();
      void attendanceNfc.stopCredentialPresentation();
    };
  }, []);

  const enrollMutation = useMutation({
    mutationFn: async (deviceLabel?: string) => {
      if (!params.userId || !params.gymId) {
        throw new Error("Signed-in gym member session is required.");
      }
      if (Platform.OS !== "android" && Platform.OS !== "ios") {
        throw new Error("Hardware pass enrollment requires the PulseFit mobile app.");
      }
      const deviceId = await getAttendanceDeviceIdentifier();
      const generated = await attendanceNfc.enrollCredential({
        userId: params.userId,
        gymId: params.gymId,
        deviceIdentifier: deviceId,
      });
      const enrolled = await attendanceVerificationApi.enrollCredential({
        device_identifier: deviceId,
        device_label: (deviceLabel || getDefaultAttendanceDeviceLabel()).trim(),
        platform: Platform.OS,
        os_version: getDeviceOsVersionLabel(),
        public_key_spki_b64: generated.publicKeySpkiB64,
        key_protection_level: generated.keyProtectionLevel,
        nfc_presentment_capable: generated.nfcPresentmentCapable,
        replace_credential_id: activeServerCredential?.id ?? null,
        proof_nonce: generated.proofNonce,
        proof_signature_b64: generated.proofSignatureB64,
      });
      await attendanceNfc.bindEnrolledCredential(generated.localKeyAlias, enrolled.id);
      return enrolled;
    },
    onSuccess: async (cred) => {
      setErrorMessage(null);
      setStatusMessage(
        cred.nfc_presentment_capable
          ? `Device pass enrolled (${cred.key_protection_level.toUpperCase()}). Tap 'Ready to Tap' at reception.`
          : "Device key enrolled. Use your dynamic QR pass on this device."
      );
      await queryClient.invalidateQueries({ queryKey: ["attendance", "credentials", "mine"] });
      await syncLocalStatus();
    },
    onError: (err) => {
      const apiErr = extractAttendanceApiError(err, "");
      if (apiErr.status) {
        setErrorMessage(apiErr.message);
      } else {
        setErrorMessage(formatNfcErrorMessage(err).message);
      }
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async ({ credentialId, reason }: { credentialId: string; reason?: string }) => {
      const updated = await attendanceVerificationApi.revokeCredential(credentialId, reason);
      if (localStatus.credentialId === credentialId) {
        await attendanceNfc.revokeCredential(credentialId, localStatus.localKeyAlias ?? undefined);
      }
      return updated;
    },
    onSuccess: async () => {
      setStatusMessage("Device credential revoked.");
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["attendance", "credentials", "mine"] });
      await syncLocalStatus();
    },
    onError: (err) => {
      setErrorMessage(extractAttendanceApiError(err, "Unable to revoke device credential.").message);
    },
  });

  const armNfcPass = useCallback(
    async (durationMs: number = 90_000) => {
      setErrorMessage(null);
      if (!activeServerCredential) {
        setErrorMessage("Enroll this phone first before arming NFC tap.");
        return false;
      }
      try {
        const res = await attendanceNfc.startCredentialPresentation({
          credentialId: activeServerCredential.id,
          localKeyAlias: localStatus.localKeyAlias ?? undefined,
          durationMs,
        });
        setLocalStatus((prev) => ({
          ...prev,
          exists: true,
          credentialId: res.credentialId,
          isArmed: res.armed,
          armedUntilEpochMs: res.armedUntilEpochMs,
        }));
        if (res.armedUntilEpochMs) {
          setNfcArmSecondsLeft(Math.max(1, Math.ceil((res.armedUntilEpochMs - Date.now()) / 1000)));
        }
        setStatusMessage("Ready to tap — hold the back of your unlocked phone near the reception phone.");
        return true;
      } catch (err) {
        setErrorMessage(formatNfcErrorMessage(err).message);
        return false;
      }
    },
    [activeServerCredential, localStatus.localKeyAlias]
  );

  const disarmNfcPass = useCallback(async () => {
    await attendanceNfc.stopCredentialPresentation();
    setLocalStatus((prev) => ({ ...prev, isArmed: false, armedUntilEpochMs: null }));
    setNfcArmSecondsLeft(0);
    setStatusMessage(null);
  }, []);

  const issueQrMutation = useMutation({
    mutationFn: (actionHint: AttendanceActionHint = "auto") =>
      attendanceVerificationApi.issueQr({
        mode: "member_pass",
        action_hint: actionHint,
      }),
    onSuccess: (data) => {
      setMemberQr(data);
      const expMs = new Date(data.expires_at).getTime();
      const rem = Number.isFinite(expMs)
        ? Math.max(1, Math.ceil((expMs - Date.now()) / 1000))
        : data.expires_in_seconds;
      setMemberQrSecondsLeft(rem);
      setErrorMessage(null);
    },
    onError: (err) => {
      setErrorMessage(extractAttendanceApiError(err, "Could not generate dynamic QR pass.").message);
    },
  });

  // Live countdown & optional auto-rotate for Mode A dynamic opaque QR
  const autoRotatingRef = useRef(false);
  const issueQrMutateAsync = issueQrMutation.mutateAsync;
  const issueQrPending = issueQrMutation.isPending;
  useEffect(() => {
    if (!memberQr) {
      setMemberQrSecondsLeft(0);
      return;
    }
    const expMs = new Date(memberQr.expires_at).getTime();
    const tick = () => {
      const rem = Math.max(0, Math.ceil((expMs - Date.now()) / 1000));
      setMemberQrSecondsLeft(rem);
      if (rem <= 0 && autoRotateQr && !autoRotatingRef.current && !issueQrPending) {
        autoRotatingRef.current = true;
        void issueQrMutateAsync("auto")
          .catch(() => undefined)
          .finally(() => {
            autoRotatingRef.current = false;
          });
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [memberQr, autoRotateQr, issueQrMutateAsync, issueQrPending]);

  const redeemGymQrMutation = useMutation({
    mutationFn: async (rawToken: string): Promise<AttendanceVerificationResult> => {
      const cleaned = rawToken.trim();
      if (isOpaqueQrToken(cleaned)) {
        return attendanceVerificationApi.redeemQr(
          { token: cleaned },
          generateIdempotencyKey("m_qr")
        );
      }
      const attendance = await attendanceApi.scanDailyQr(cleaned);
      const action = attendance.check_out_at ? "check_out" : "check_in";
      return {
        attendance,
        action,
        verification_method: attendance.verification_method || "legacy_daily_qr",
        idempotent_replay: false,
        member_name: attendance.member_name,
        message: action === "check_in" ? "Checked in via Daily Gym QR" : "Checked out via Daily Gym QR",
      };
    },
    onSuccess: async (res) => {
      setStatusMessage(res.message);
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ["member", "attendance"] });
      await queryClient.invalidateQueries({ queryKey: ["member", "dashboard"] });
    },
    onError: (err) => {
      setErrorMessage(extractAttendanceApiError(err, "Unable to verify gym QR code.").message);
    },
  });

  const canEnrollNfcOnThisPhone =
    caps.device.canPresentNfcHce && (caps.server?.policy.nfc_enabled ?? true);
  const isCurrentPhoneEnrolled = Boolean(
    activeServerCredential && localStatus.exists && localStatus.credentialId === activeServerCredential.id
  );

  return {
    capabilities: caps.device,
    serverCapabilities: caps.server,
    credentials: credentialsQuery.data ?? [],
    credentialsLoading: credentialsQuery.isLoading,
    activeCredential: activeServerCredential,
    localCredentialStatus: localStatus,
    isCurrentPhoneEnrolled,
    canEnrollNfcOnThisPhone,
    isNfcArmed: localStatus.isArmed,
    nfcArmSecondsLeft,
    lastPresentationEvent,
    memberQr,
    memberQrSecondsLeft,
    isIssuingQr: issueQrMutation.isPending,
    isEnrolling: enrollMutation.isPending,
    isRevoking: revokeMutation.isPending,
    isRedeemingGymQr: redeemGymQrMutation.isPending,
    statusMessage,
    errorMessage,
    clearMessages: () => {
      setStatusMessage(null);
      setErrorMessage(null);
    },
    setAutoRotateQr,
    issueMemberQr: (hint: AttendanceActionHint = "auto") => issueQrMutation.mutateAsync(hint),
    enrollThisDevice: (label?: string) => enrollMutation.mutateAsync(label),
    revokeDevice: (credentialId: string, reason?: string) =>
      revokeMutation.mutateAsync({ credentialId, reason }),
    armNfcPass,
    disarmNfcPass,
    redeemGymQr: (token: string) => redeemGymQrMutation.mutateAsync(token),
    openNfcSettings: caps.openNfcSettings,
    refreshCapabilities: caps.refreshDevice,
  };
}

export function useAttendanceReadersAndPolicy(options?: {
  enabled?: boolean;
  canConfigureGym?: boolean;
}) {
  const enabled = options?.enabled !== false;
  const queryClient = useQueryClient();
  const [savedReaderId, setSavedReaderIdState] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getSavedReaderDeviceId().then((id) => {
      if (active) setSavedReaderIdState(id);
    });
    return () => {
      active = false;
    };
  }, []);

  const policyQuery = useQuery({
    queryKey: ["attendance", "policy"],
    queryFn: ({ signal }) => attendanceVerificationApi.getPolicy(signal),
    enabled,
    staleTime: 60_000,
    retry: shouldRetryQuery,
  });

  const readersQuery = useQuery({
    queryKey: ["attendance", "readers"],
    queryFn: ({ signal }) => attendanceVerificationApi.listReaders(signal),
    enabled,
    staleTime: 30_000,
    retry: shouldRetryQuery,
  });

  const registerReaderMutation = useMutation({
    mutationFn: async (args?: { deviceLabel?: string; supportsNfcReader?: boolean }) => {
      const deviceId = await getAttendanceDeviceIdentifier();
      const platform = Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "web";
      const nfcCaps = await attendanceNfc.getCapabilities();
      return attendanceVerificationApi.registerReader({
        device_identifier: deviceId,
        device_label: (args?.deviceLabel || getDefaultAttendanceDeviceLabel()).trim(),
        platform,
        supports_nfc_reader: args?.supportsNfcReader ?? nfcCaps.hasNfcHardware,
        supports_qr_scanner: platform !== "web",
      });
    },
    onSuccess: (created) => {
      if (created?.id) {
        setSavedReaderIdState(created.id);
        void setSavedReaderDeviceId(created.id);
      }
      void queryClient.invalidateQueries({ queryKey: ["attendance", "readers"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "daily-qr"] });
    },
  });

  const authorizeReaderMutation = useMutation({
    mutationFn: (readerId: string) => attendanceVerificationApi.authorizeReader(readerId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["attendance", "readers"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "daily-qr"] });
    },
  });

  const revokeReaderMutation = useMutation({
    mutationFn: ({ readerId, reason }: { readerId: string; reason?: string }) =>
      attendanceVerificationApi.revokeReader(readerId, reason),
    onSuccess: (_data, variables) => {
      if (variables.readerId === savedReaderId) {
        setSavedReaderIdState(null);
        void setSavedReaderDeviceId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["attendance", "readers"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "daily-qr"] });
    },
  });

  const updatePolicyMutation = useMutation({
    mutationFn: (patch: AttendancePolicyUpdatePayload) => attendanceVerificationApi.updatePolicy(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(["attendance", "policy"], updated);
      void queryClient.invalidateQueries({ queryKey: ["attendance", "capabilities"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "daily-qr"] });
    },
  });

  const readers = readersQuery.data ?? [];
  const currentReader =
    (savedReaderId ? readers.find((r) => r.id === savedReaderId && r.status === "active") : null) ??
    (registerReaderMutation.data?.status === "active" ? registerReaderMutation.data : null);

  return {
    policy: policyQuery.data,
    policyLoading: policyQuery.isLoading,
    readers,
    currentReader,
    readersLoading: readersQuery.isLoading,
    canConfigureGym: Boolean(options?.canConfigureGym),
    registerThisReader: (args?: { deviceLabel?: string; supportsNfcReader?: boolean }) =>
      registerReaderMutation.mutateAsync(args),
    authorizeReader: (readerId: string) => authorizeReaderMutation.mutateAsync(readerId),
    revokeReader: (readerId: string, reason?: string) =>
      revokeReaderMutation.mutateAsync({ readerId, reason }),
    updatePolicy: (patch: AttendancePolicyUpdatePayload) => updatePolicyMutation.mutateAsync(patch),
    isUpdatingPolicy: updatePolicyMutation.isPending,
    isMutatingReader:
      registerReaderMutation.isPending ||
      authorizeReaderMutation.isPending ||
      revokeReaderMutation.isPending,
  };
}

export type StaffNfcScanState = "idle" | "issuing_challenge" | "listening" | "verifying";

export function useStaffAttendanceTerminal(options?: {
  enabled?: boolean;
  canScanAttendance?: boolean;
  readerDevice?: ReaderDevice | null;
}) {
  const enabled = options?.enabled !== false;
  const canScan = options?.canScanAttendance !== false;
  const queryClient = useQueryClient();
  const caps = useAttendanceCapabilities({ enabled });

  const [scanState, setScanState] = useState<StaffNfcScanState>("idle");
  const [challengeSecondsLeft, setChallengeSecondsLeft] = useState<number>(0);
  const [lastResult, setLastResult] = useState<AttendanceVerificationResult | null>(null);
  const [lastError, setLastError] = useState<{ code: string; message: string } | null>(null);
  const [isRedeemingQr, setIsRedeemingQr] = useState<boolean>(false);
  const challengeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeRunRef = useRef<boolean>(false);

  const clearChallengeTimer = useCallback(() => {
    if (challengeTimerRef.current) {
      clearInterval(challengeTimerRef.current);
      challengeTimerRef.current = null;
    }
    setChallengeSecondsLeft(0);
  }, []);

  const stopNfcScan = useCallback(async () => {
    activeRunRef.current = false;
    clearChallengeTimer();
    await attendanceNfc.stopReaderSession();
    setScanState("idle");
  }, [clearChallengeTimer]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active" && activeRunRef.current) {
        void stopNfcScan();
      }
    });
    return () => {
      sub.remove();
      void attendanceNfc.stopReaderSession();
      clearChallengeTimer();
    };
  }, [stopNfcScan, clearChallengeTimer]);

  const invalidateAttendanceQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["attendance"] }),
      queryClient.invalidateQueries({ queryKey: ["attendance", "today"] }),
      queryClient.invalidateQueries({ queryKey: ["reports", "attendance-methods"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  }, [queryClient]);

  const startNfcScan = useCallback(
    async (actionHint: AttendanceActionHint = "auto") => {
      if (!canScan) {
        setLastError({
          code: "SCAN_PERMISSION_REQUIRED",
          message: "Your role requires the scan_attendance permission to verify member taps.",
        });
        return null;
      }
      setLastError(null);
      setLastResult(null);
      activeRunRef.current = true;
      setScanState("issuing_challenge");

      try {
        const deviceId = await getAttendanceDeviceIdentifier();
        const challenge = await attendanceVerificationApi.createNfcChallenge({
          action_hint: actionHint,
          reader_device_id: options?.readerDevice?.id ?? null,
          device_identifier: deviceId,
        });
        if (!activeRunRef.current) return null;

        const expMs = challenge.expires_at_epoch_sec * 1000;
        setChallengeSecondsLeft(Math.max(1, challenge.ttl_seconds));
        clearChallengeTimer();
        challengeTimerRef.current = setInterval(() => {
          const rem = Math.max(0, Math.ceil((expMs - Date.now()) / 1000));
          setChallengeSecondsLeft(rem);
        }, 1000);

        setScanState("listening");
        const proof = await attendanceNfc.startReaderSession({
          challengeId: challenge.challenge_id,
          nonceB64: challenge.nonce_b64,
          expiresAtEpochSec: challenge.expires_at_epoch_sec,
          readerContextHashHex: challenge.reader_context_hash_hex,
          actionCode: challenge.action_code,
          protocolVersion: challenge.protocol_version,
          aid: challenge.nfc_aid,
          timeoutMs: Math.max(8_000, (challenge.ttl_seconds - 1) * 1000),
          promptMessage: "Hold member's Android phone near the top of your iPhone.",
        });

        clearChallengeTimer();
        setScanState("verifying");

        const verification = await attendanceVerificationApi.verifyNfc(
          {
            challenge_id: proof.challengeId,
            credential_id: proof.credentialId,
            protocol_version: proof.protocolVersion,
            action_code: proof.actionCode,
            counter: proof.counter,
            signature_raw_b64: proof.signatureRawB64,
            reader_device_id: options?.readerDevice?.id ?? challenge.reader_device_id ?? null,
            device_identifier: deviceId,
            rf_exchange_ms: proof.rfExchangeMs,
          },
          generateIdempotencyKey("nfc")
        );
        setLastResult(verification);
        setLastError(null);
        await invalidateAttendanceQueries();
        return verification;
      } catch (err) {
        const apiErr = extractAttendanceApiError(err, "");
        if (apiErr.status) {
          setLastError({ code: apiErr.code, message: apiErr.message });
        } else {
          const mapped = formatNfcErrorMessage(err);
          if (!mapped.isCancelled) {
            setLastError({ code: mapped.code, message: mapped.message });
          }
        }
        return null;
      } finally {
        activeRunRef.current = false;
        clearChallengeTimer();
        setScanState("idle");
      }
    },
    [canScan, clearChallengeTimer, invalidateAttendanceQueries, options?.readerDevice?.id]
  );

  const redeemMemberQr = useCallback(
    async (rawToken: string): Promise<AttendanceVerificationResult | null> => {
      if (!canScan) {
        setLastError({
          code: "SCAN_PERMISSION_REQUIRED",
          message: "Your role requires the scan_attendance permission to scan member QR codes.",
        });
        return null;
      }
      const cleaned = rawToken.trim();
      if (!cleaned) return null;
      setIsRedeemingQr(true);
      setLastError(null);
      try {
        const deviceId = await getAttendanceDeviceIdentifier();
        let result: AttendanceVerificationResult;
        if (isOpaqueQrToken(cleaned)) {
          result = await attendanceVerificationApi.redeemQr(
            {
              token: cleaned,
              reader_device_id: options?.readerDevice?.id ?? null,
              device_identifier: deviceId,
            },
            generateIdempotencyKey("s_qr")
          );
        } else {
          const attendance = await attendanceApi.scanQr(cleaned);
          const action = attendance.check_out_at ? "check_out" : "check_in";
          result = {
            attendance,
            action,
            verification_method: attendance.verification_method || "legacy_member_qr",
            idempotent_replay: false,
            member_name: attendance.member_name,
            message: `${action === "check_in" ? "Checked in" : "Checked out"}${attendance.member_name ? ` — ${attendance.member_name}` : ""}`,
          };
        }
        setLastResult(result);
        setLastError(null);
        await invalidateAttendanceQueries();
        return result;
      } catch (err) {
        const parsed = extractAttendanceApiError(err, "Unable to verify member QR code.");
        setLastError({ code: parsed.code, message: parsed.message });
        return null;
      } finally {
        setIsRedeemingQr(false);
      }
    },
    [canScan, invalidateAttendanceQueries, options?.readerDevice?.id]
  );

  return {
    capabilities: caps.device,
    serverCapabilities: caps.server,
    canScanAttendance: canScan,
    scanState,
    isScanningNfc: scanState !== "idle",
    challengeSecondsLeft,
    isRedeemingQr,
    lastResult,
    lastError,
    clearFeedback: () => {
      setLastResult(null);
      setLastError(null);
    },
    startNfcScan,
    stopNfcScan,
    redeemMemberQr,
    openNfcSettings: caps.openNfcSettings,
    refreshCapabilities: caps.refreshDevice,
  };
}
