import { apiClient, resolveAbortSignal, type AbortSignalInput } from "./client";
import type {
  AttendanceActionHint,
  AttendanceCapabilities,
  AttendanceMethodBreakdown,
  AttendancePolicy,
  AttendancePolicyUpdatePayload,
  AttendanceTransaction,
  AttendanceVerificationResult,
  DeviceCredential,
  DeviceCredentialEnrollPayload,
  NfcChallenge,
  NfcVerifyPayload,
  QrIssueResponse,
  QrTokenMode,
  QrTokenStatus,
  ReaderDevice,
  ReaderDeviceRegisterPayload,
} from "../../types/saas";

export const OPAQUE_QR_PREFIX = "pfqr1:";

export function isOpaqueQrToken(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.startsWith(OPAQUE_QR_PREFIX) && trimmed.length >= OPAQUE_QR_PREFIX.length + 32;
}

export function generateIdempotencyKey(prefix: string = "att"): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj?.randomUUID) {
    return `${prefix}_${cryptoObj.randomUUID()}`;
  }
  const bytes = new Uint8Array(16);
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export type ParsedAttendanceError = {
  code: string;
  message: string;
  status?: number;
};

export function extractAttendanceApiError(error: unknown, fallback = "Attendance verification failed."): ParsedAttendanceError {
  const err = error as {
    code?: string;
    message?: string;
    response?: {
      status?: number;
      headers?: Record<string, string | undefined>;
      data?: {
        detail?: string;
        error?: { code?: string; message?: string };
      };
    };
  } | null;

  const status = err?.response?.status;
  const headerCode = err?.response?.headers?.["x-attendance-error-code"];
  const bodyCode = err?.response?.data?.error?.code;
  const bodyMsg = err?.response?.data?.error?.message || err?.response?.data?.detail;

  return {
    code: String(headerCode || bodyCode || err?.code || "UNKNOWN").toUpperCase(),
    message: typeof bodyMsg === "string" && bodyMsg.trim() ? bodyMsg : err?.message || fallback,
    status,
  };
}

export const attendanceVerificationApi = {
  async getCapabilities(signal?: AbortSignalInput): Promise<AttendanceCapabilities> {
    const res = await apiClient.get<AttendanceCapabilities>("/attendance/capabilities", {
      signal: resolveAbortSignal(signal),
    });
    return res.data;
  },

  async getPolicy(signal?: AbortSignalInput): Promise<AttendancePolicy> {
    const res = await apiClient.get<AttendancePolicy>("/attendance/policy", {
      signal: resolveAbortSignal(signal),
    });
    return res.data;
  },

  async updatePolicy(payload: AttendancePolicyUpdatePayload): Promise<AttendancePolicy> {
    const res = await apiClient.patch<AttendancePolicy>("/attendance/policy", payload);
    return res.data;
  },

  async enrollCredential(payload: DeviceCredentialEnrollPayload): Promise<DeviceCredential> {
    const res = await apiClient.post<DeviceCredential>("/attendance/credentials/enroll", payload);
    return res.data;
  },

  async listCredentials(params?: { member_id?: string; include_revoked?: boolean }, signal?: AbortSignal): Promise<DeviceCredential[]> {
    const res = await apiClient.get<DeviceCredential[]>("/attendance/credentials", { params, signal });
    return res.data;
  },

  async revokeCredential(credentialId: string, reason?: string): Promise<DeviceCredential> {
    const res = await apiClient.post<DeviceCredential>(
      `/attendance/credentials/${credentialId}/revoke`,
      reason ? { reason } : {}
    );
    return res.data;
  },

  async registerReader(payload: ReaderDeviceRegisterPayload): Promise<ReaderDevice> {
    const res = await apiClient.post<ReaderDevice>("/attendance/readers/register", payload);
    return res.data;
  },

  async listReaders(signal?: AbortSignalInput): Promise<ReaderDevice[]> {
    const res = await apiClient.get<ReaderDevice[]>("/attendance/readers", {
      signal: resolveAbortSignal(signal),
    });
    return res.data;
  },

  async authorizeReader(readerId: string): Promise<ReaderDevice> {
    const res = await apiClient.post<ReaderDevice>(`/attendance/readers/${readerId}/authorize`);
    return res.data;
  },

  async revokeReader(readerId: string, reason?: string): Promise<ReaderDevice> {
    const res = await apiClient.post<ReaderDevice>(
      `/attendance/readers/${readerId}/revoke`,
      reason ? { reason } : {}
    );
    return res.data;
  },

  async createNfcChallenge(payload: {
    action_hint?: AttendanceActionHint;
    reader_device_id?: string | null;
    device_identifier?: string | null;
    session_id?: string | null;
  }): Promise<NfcChallenge> {
    const res = await apiClient.post<NfcChallenge>("/attendance/nfc/challenge", {
      action_hint: payload.action_hint ?? "auto",
      reader_device_id: payload.reader_device_id ?? undefined,
      device_identifier: payload.device_identifier ?? undefined,
      session_id: payload.session_id ?? undefined,
    });
    return res.data;
  },

  async verifyNfc(payload: NfcVerifyPayload, idempotencyKey?: string): Promise<AttendanceVerificationResult> {
    const res = await apiClient.post<AttendanceVerificationResult>("/attendance/nfc/verify", payload, {
      headers: {
        "Idempotency-Key": idempotencyKey || generateIdempotencyKey("nfc"),
      },
    });
    return res.data;
  },

  async issueQr(payload: {
    mode: QrTokenMode;
    action_hint?: AttendanceActionHint;
    reader_device_id?: string | null;
    device_identifier?: string | null;
  }): Promise<QrIssueResponse> {
    const res = await apiClient.post<QrIssueResponse>("/attendance/qr/issue", {
      mode: payload.mode,
      action_hint: payload.action_hint ?? "auto",
      reader_device_id: payload.reader_device_id ?? undefined,
      device_identifier: payload.device_identifier ?? undefined,
    });
    return res.data;
  },

  async getQrStatus(qrTokenId: string, signal?: AbortSignal): Promise<QrTokenStatus> {
    const res = await apiClient.get<QrTokenStatus>(`/attendance/qr/${qrTokenId}/status`, { signal });
    return res.data;
  },

  async redeemQr(
    payload: {
      token: string;
      reader_device_id?: string | null;
      device_identifier?: string | null;
    },
    idempotencyKey?: string
  ): Promise<AttendanceVerificationResult> {
    const res = await apiClient.post<AttendanceVerificationResult>(
      "/attendance/qr/redeem",
      {
        token: payload.token,
        reader_device_id: payload.reader_device_id ?? undefined,
        device_identifier: payload.device_identifier ?? undefined,
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey || generateIdempotencyKey("qr"),
        },
      }
    );
    return res.data;
  },

  async getTransaction(attendanceId: string, signal?: AbortSignal): Promise<AttendanceTransaction> {
    const res = await apiClient.get<AttendanceTransaction>(`/attendance/transactions/${attendanceId}`, { signal });
    return res.data;
  },

  async getMethodBreakdown(days: number = 30, signal?: AbortSignal): Promise<AttendanceMethodBreakdown> {
    const res = await apiClient.get<AttendanceMethodBreakdown>("/reports/attendance-methods", {
      params: { days },
      signal,
    });
    return res.data;
  },
};
