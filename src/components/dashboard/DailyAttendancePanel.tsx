import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DailyAttendancePanelView, MetricView } from "./DailyAttendancePanel.presentation";
import { makeMetricStyles, makeStyles } from "./DailyAttendancePanel.styles";
import { attendanceVerificationApi } from "../../services/api/attendance";
import { getActiveRateLimitDelayMs } from "../../services/api/client";
import { attendanceApi } from "../../services/api/operations";
import { getAttendanceDeviceIdentifier } from "../../services/attendanceDeviceId";
import type {
  useAttendanceReadersAndPolicy,
  useStaffAttendanceTerminal,
} from "../../hooks/useAttendanceNfc";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";

export type DailyAttendancePanelInput = {
  nfcTerminal?: ReturnType<typeof useStaffAttendanceTerminal>;
  readersAndPolicy?: ReturnType<typeof useAttendanceReadersAndPolicy>;
  canScanAttendance?: boolean;
};

type ResolvedQrData = {
  qr_token_id?: string | null;
  token: string;
  gym_id: string;
  gym_name: string;
  expires_at: string;
  isRotatingSession: boolean;
  expires_in_seconds?: number;
};

export type RecentAttendanceScanNotice = {
  id: string;
  memberName: string;
  action: "check_in" | "check_out";
  timeLabel: string;
};

export function useDailyAttendancePanelPresentation(input?: DailyAttendancePanelInput) {
  const queryClient = useQueryClient();
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canScanAttendance = input?.canScanAttendance ?? hasPermission("scan_attendance");
  const [panelWidth, setPanelWidth] = useState(width);
  const compact = panelWidth < 620;
  const styles = useMemo(() => makeStyles(colors, compact), [colors, compact]);
  const [showQr, setShowQr] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const [registerNotice, setRegisterNotice] = useState<string | null>(null);
  const [recentScanNotice, setRecentScanNotice] = useState<RecentAttendanceScanNotice | null>(null);
  const currentReaderId = input?.readersAndPolicy?.currentReader?.id ?? null;

  const qr = useQuery<ResolvedQrData>({
    queryKey: ["attendance", "daily-qr", canScanAttendance ? "session" : "legacy", currentReaderId],
    queryFn: async () => {
      if (canScanAttendance) {
        try {
          const deviceId = await getAttendanceDeviceIdentifier();
          const issued = await attendanceVerificationApi.issueQr({
            mode: "gym_session",
            action_hint: "auto",
            reader_device_id: currentReaderId,
            device_identifier: deviceId,
          });
          return {
            qr_token_id: issued.qr_token_id,
            token: issued.token,
            gym_id: issued.gym_id,
            gym_name: issued.gym_name,
            expires_at: issued.expires_at,
            isRotatingSession: true,
            expires_in_seconds: issued.expires_in_seconds,
          };
        } catch (err: any) {
          const code = String(
            err?.response?.headers?.["x-attendance-error-code"] ||
              err?.response?.data?.error?.code ||
              ""
          ).toUpperCase();
          // Hard policy / reader errors should surface directly unless we can fall back cleanly.
          if (code === "QR_DISABLED_BY_POLICY" || code === "READER_REVOKED" || code === "READER_NOT_AUTHORIZED") {
            throw err;
          }
          // Fall back to legacy 24h gym QR when policy permits (e.g. older backend or missing permission).
        }
      }
      const daily = await attendanceApi.dailyQr();
      return {
        qr_token_id: null,
        token: daily.token,
        gym_id: daily.gym_id,
        gym_name: daily.gym_name,
        expires_at: daily.expires_at,
        isRotatingSession: false,
      };
    },
    staleTime: 0,
    retry: false,
  });

  const stats = useQuery({
    queryKey: ["attendance", "today"],
    queryFn: ({ signal }) => attendanceApi.today(signal),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const rotatingRef = useRef(false);
  const handledRedeemedTokenRef = useRef<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qrRefetch = qr.refetch;
  const qrFetching = qr.isFetching;
  const qrTokenId = qr.data?.qr_token_id ?? null;
  const expiresAt = qr.data?.expires_at;
  const isRotatingSessionQr = Boolean(qr.data?.isRotatingSession);

  // Live poll current single-use QR status so a member's scan immediately shows
  // the inline attendance-marked notification row and rotates to a fresh QR.
  const qrStatusQuery = useQuery({
    queryKey: ["attendance", "qr-status", qrTokenId],
    queryFn: ({ signal }) => attendanceVerificationApi.getQrStatus(qrTokenId!, signal),
    enabled: Boolean(qrTokenId && isRotatingSessionQr && !qrFetching),
    refetchInterval: () => {
      const rateLimitDelay = getActiveRateLimitDelayMs();
      return rateLimitDelay > 0 ? rateLimitDelay : 5_000;
    },
    refetchIntervalInBackground: false,
    retry: false,
  });

  useEffect(() => {
    const statusData = qrStatusQuery.data;
    if (!statusData || !qrTokenId || statusData.qr_token_id !== qrTokenId) return;

    if (statusData.status === "redeemed" && handledRedeemedTokenRef.current !== qrTokenId) {
      handledRedeemedTokenRef.current = qrTokenId;
      const scannedAt = statusData.redeemed_at ? new Date(statusData.redeemed_at) : new Date();
      const timeLabel = scannedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      setRecentScanNotice({
        id: statusData.attendance_id || qrTokenId,
        memberName: statusData.member_name || "Member",
        action: statusData.action === "check_out" ? "check_out" : "check_in",
        timeLabel,
      });
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => {
        setRecentScanNotice(null);
      }, 9_000);

      // Immediately rotate to a fresh single-use QR (resetting 45s countdown)
      // and refresh live attendance counters & history.
      if (!rotatingRef.current) {
        rotatingRef.current = true;
        void qrRefetch().finally(() => {
          rotatingRef.current = false;
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["attendance", "today"] });
      void queryClient.invalidateQueries({ queryKey: ["attendance", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["operations", "attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["reports", "attendance-methods", 30] });
    } else if (
      (statusData.status === "expired" || statusData.status === "revoked") &&
      !rotatingRef.current &&
      !qrFetching
    ) {
      rotatingRef.current = true;
      void qrRefetch().finally(() => {
        rotatingRef.current = false;
      });
    }
  }, [qrStatusQuery.data, qrTokenId, qrFetching, qrRefetch, queryClient]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const dismissRecentScanNotice = useCallback(() => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setRecentScanNotice(null);
  }, []);

  useEffect(() => {
    if (!expiresAt) {
      setSecondsRemaining(0);
      return;
    }
    const targetMs = new Date(expiresAt).getTime();
    const tick = () => {
      const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsRemaining(rem);
      if (rem <= 0 && !rotatingRef.current && !qrFetching) {
        rotatingRef.current = true;
        void qrRefetch().finally(() => {
          rotatingRef.current = false;
        });
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, qrFetching, qrRefetch]);

  const refreshQr = useCallback(() => {
    void qr.refetch();
    void stats.refetch();
  }, [qr, stats]);

  const error = qr.error ?? stats.error;
  const qrErrorCode = String(
    (qr.error as any)?.response?.headers?.["x-attendance-error-code"] ||
      (qr.error as any)?.response?.data?.error?.code ||
      ""
  ).toUpperCase();
  const isReaderNotAuthorized =
    qrErrorCode === "READER_NOT_AUTHORIZED" ||
    input?.nfcTerminal?.lastError?.code === "READER_NOT_AUTHORIZED";
  const canRegisterThisDevice = Boolean(input?.readersAndPolicy);
  const canConfigureGym = Boolean(input?.readersAndPolicy?.canConfigureGym);
  const isRegisteringDevice = Boolean(input?.readersAndPolicy?.isMutatingReader);

  const registerThisReaderAndRetry = useCallback(async () => {
    if (!input?.readersAndPolicy) return;
    setRegisterNotice(null);
    try {
      const created = await input.readersAndPolicy.registerThisReader();
      input.nfcTerminal?.clearFeedback();
      if (created.status === "active") {
        setRegisterNotice("This device is now authorized as an attendance reader.");
        void qr.refetch();
      } else {
        setRegisterNotice(
          "Device registered and waiting for your gym owner to approve it in Attendance Security & Readers."
        );
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error?.message ||
        err?.message ||
        "Could not register this reader device.";
      setRegisterNotice(String(msg));
    }
  }, [input?.nfcTerminal, input?.readersAndPolicy, qr]);

  const expiryLabel = qr.data
    ? isRotatingSessionQr
      ? secondsRemaining > 0
        ? `Expires in ${secondsRemaining}s`
        : "Rotating…"
      : new Date(qr.data.expires_at).toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
    : "Loading…";

  return {
    kind: "view1" as const,
    props: {
      styles,
      setPanelWidth,
      expiryLabel,
      qr,
      stats,
      colors,
      error,
      panelWidth,
      setShowQr,
      Metric,
      showQr,
      width,
      isRotatingSessionQr,
      secondsRemaining,
      refreshQr,
      canScanAttendance,
      nfcTerminal: input?.nfcTerminal,
      isReaderNotAuthorized,
      canRegisterThisDevice,
      canConfigureGym,
      isRegisteringDevice,
      registerNotice,
      registerThisReaderAndRetry,
      recentScanNotice,
      dismissRecentScanNotice,
    },
  };
}

export function DailyAttendancePanel(props: DailyAttendancePanelInput = {}): React.JSX.Element {
  return <DailyAttendancePanelView model={useDailyAttendancePanelPresentation(props)} />;
}

export function useMetricPresentation({
  label,
  value,
  tone,
}: {
  label: string;
  value?: number;
  tone: string;
}) {
  const { colors } = useAppTheme();
  const base = useMemo(() => makeMetricStyles(colors), [colors]);
  return { kind: "view1" as const, props: { base, tone, value, label } };
}

function Metric(...args: Parameters<typeof useMetricPresentation>): React.JSX.Element {
  return <MetricView model={useMetricPresentation(...args)} />;
}
