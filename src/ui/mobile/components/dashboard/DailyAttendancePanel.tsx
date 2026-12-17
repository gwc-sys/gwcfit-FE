import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import type * as React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import QRCode from "react-native-qrcode-svg";
import { useReducedMotion } from "react-native-reanimated";
import {
  NfcWaveSvg,
  QrCodeSvg,
} from "../../../../components/icons/PulseSvgIcons";
import type {
  useDailyAttendancePanelPresentation,
  useMetricPresentation,
} from "../../../../components/dashboard/DailyAttendancePanel";
import { getApiErrorMessage } from "../../../../services/api/client";
import { Pressable } from "../NativePressable";

function formatCountdown(seconds: number, isRotating: boolean, expiresAt?: string | null): string {
  if (isRotating) {
    return seconds > 0 ? `Expires in ${seconds}s • Single-use` : "Rotating…";
  }
  if (!expiresAt) return "Loading…";
  const remainingMs = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return "Refreshing…";
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 60) return `Expires in ${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `Expires in ${hours}h ${mins}m` : `Expires in ${hours}h`;
}

export function DailyAttendancePanelView({
  model,
}: {
  model: ReturnType<typeof useDailyAttendancePanelPresentation>;
}): React.ReactNode {
  const reduceMotion = useReducedMotion();
  const [passMode, setPassMode] = useState<"qr" | "scan" | "nfc">("qr");
  const [scanLocked, setScanLocked] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  switch (model.kind) {
    case "view1": {
      const {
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
        nfcTerminal,
        isReaderNotAuthorized,
        canRegisterThisDevice,
        canConfigureGym,
        isRegisteringDevice,
        registerNotice,
        registerThisReaderAndRetry,
        recentScanNotice,
        dismissRecentScanNotice,
      } = model.props;
      void Metric;

      const hasScanner = Boolean(nfcTerminal && canScanAttendance);
      const isNfc = passMode === "nfc";
      const isScan = passMode === "scan" && hasScanner;
      const isQr = !isNfc && !isScan;

      const gymLabel = qr.data?.gym_name ?? "Your Gym";
      const remainingLabel = formatCountdown(
        secondsRemaining ?? 0,
        Boolean(isRotatingSessionQr),
        qr.data?.expires_at,
      );
      const qrSize = Math.max(150, Math.min(204, panelWidth - 116));
      const isRefreshing = Boolean(qr.isFetching || stats.isFetching);

      const nfcCaps = nfcTerminal?.capabilities;
      const canReadNfc = Boolean(hasScanner && nfcCaps?.canReadNfcIso7816);
      const isNfcBusy = Boolean(nfcTerminal?.isScanningNfc);
      const nfcBlockReason = nfcCaps?.readerBlockReason ?? "NATIVE_MODULE_UNAVAILABLE";

      const handleMemberQrScanned = async (result: { data?: string }) => {
        if (scanLocked || nfcTerminal?.isRedeemingQr) return;
        const raw = (result?.data || "").trim();
        if (!raw) return;
        setScanLocked(true);
        await nfcTerminal?.redeemMemberQr(raw);
        setTimeout(() => setScanLocked(false), 1800);
      };

      const switchMode = (next: "qr" | "scan" | "nfc") => {
        if (passMode === "nfc" && next !== "nfc" && nfcTerminal?.isScanningNfc) {
          void nfcTerminal.stopNfcScan();
        }
        if (next === "scan") {
          setScanLocked(false);
          if (!cameraPermission?.granted && cameraPermission?.canAskAgain !== false) {
            void requestCameraPermission?.();
          }
        }
        setPassMode(next);
      };

      const headerTitle = isNfc
        ? "NFC Tap Reader"
        : isScan
          ? "Scan Member QR"
          : isRotatingSessionQr
            ? "Rotating Session QR"
            : "Today's Attendance QR";

      const headerSubtitle = isNfc
        ? "ISO 7816-4 phone-to-phone NFC reader (Android & iPhone)."
        : isScan
          ? "Point camera at a member's 45s dynamic QR pass."
          : isRotatingSessionQr
            ? `Single-use opaque desk QR. ${expiryLabel}.`
            : `Daily gym pass. Valid until ${expiryLabel}.`;

      return (
        <>
          <View
            style={styles.panel}
            onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}
          >
            {/* Title Header + Refresh */}
            <View style={styles.panelHeader}>
              <View style={{ flex: 1, minWidth: 150 }}>
                <Text accessibilityRole="header" style={styles.panelTitle}>
                  {headerTitle}
                </Text>
                <Text style={styles.panelSubtitle}>{headerSubtitle}</Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh attendance QR"
                accessibilityState={{ busy: isRefreshing, disabled: isRefreshing }}
                disabled={isRefreshing}
                onPress={() => (refreshQr ? refreshQr() : (void qr.refetch(), void stats.refetch()))}
                style={styles.refreshButton}
              >
                <Ionicons name="refresh-outline" size={20} color={colors.primary} />
              </Pressable>
            </View>

            {/* Full-Width Pass Mode Toggle: QR | Scan | NFC */}
            <View style={styles.segmentedToggle} accessibilityRole="tablist">
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Switch to QR mode"
                accessibilityState={{ selected: isQr }}
                style={[styles.toggleSegment, isQr && styles.toggleSegmentActive]}
                onPress={() => switchMode("qr")}
              >
                <QrCodeSvg size={14} color={isQr ? "#FFFFFF" : colors.textSecondary} />
                <Text style={[styles.toggleText, isQr && styles.toggleTextActive]}>Desk QR</Text>
              </Pressable>

              {hasScanner ? (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="Switch to Scan Member QR mode"
                  accessibilityState={{ selected: isScan }}
                  style={[styles.toggleSegment, isScan && styles.toggleSegmentActive]}
                  onPress={() => switchMode("scan")}
                >
                  <Ionicons
                    name="camera-outline"
                    size={15}
                    color={isScan ? "#FFFFFF" : colors.textSecondary}
                  />
                  <Text style={[styles.toggleText, isScan && styles.toggleTextActive]}>
                    Scan QR
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Switch to NFC mode"
                accessibilityState={{ selected: isNfc }}
                style={[styles.toggleSegment, isNfc && styles.toggleSegmentActive]}
                onPress={() => switchMode("nfc")}
              >
                <NfcWaveSvg size={14} color={isNfc ? "#FFFFFF" : colors.textSecondary} />
                <Text style={[styles.toggleText, isNfc && styles.toggleTextActive]}>NFC Tap</Text>
              </Pressable>
            </View>

            {error && isQr ? (
              <View style={{ gap: 8 }}>
                <Text accessibilityRole="alert" style={styles.error}>
                  {getApiErrorMessage(error)}
                </Text>
                {isReaderNotAuthorized && canRegisterThisDevice ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      canConfigureGym ? "Authorize this device as a reader" : "Register this device for approval"
                    }
                    disabled={isRegisteringDevice}
                    onPress={() => void registerThisReaderAndRetry?.()}
                    style={{
                      alignSelf: "flex-start",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#E91E63",
                      opacity: isRegisteringDevice ? 0.6 : 1,
                    }}
                  >
                    <Ionicons name="shield-checkmark-outline" size={15} color="#FFFFFF" />
                    <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
                      {isRegisteringDevice
                        ? "Registering…"
                        : canConfigureGym
                          ? "Authorize This Device"
                          : "Register This Device"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {registerNotice ? (
              <Text style={{ color: "#34C759", fontSize: 12, fontWeight: "600" }}>
                {registerNotice}
              </Text>
            ) : null}

            {/* Small Inline Row Notification when a member marks attendance via QR */}
            {recentScanNotice ? (
              <View style={localStyles.successBanner} accessibilityRole="alert">
                <Ionicons name="checkmark-circle" size={17} color="#34C759" />
                <Text numberOfLines={2} style={[localStyles.successTitle, { flex: 1 }]}>
                  {`Attendance marked • ${recentScanNotice.memberName} ${
                    recentScanNotice.action === "check_out" ? "checked out" : "checked in"
                  } at ${recentScanNotice.timeLabel} • New QR ready`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss attendance notification"
                  onPress={dismissRecentScanNotice}
                >
                  <Ionicons name="close" size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            ) : null}

            {/* Inline Verification Feedback (from NFC tap or Member QR scan) */}
            {nfcTerminal?.lastResult ? (
              <View style={localStyles.successBanner}>
                <Ionicons name="checkmark-circle" size={18} color="#34C759" />
                <View style={{ flex: 1 }}>
                  <Text style={localStyles.successTitle}>
                    {nfcTerminal.lastResult.message}
                  </Text>
                  <Text style={localStyles.bannerSub}>
                    {`${nfcTerminal.lastResult.membership_plan_name || "Active plan"} • ${
                      nfcTerminal.lastResult.verification_method === "nfc_hce_apdu"
                        ? "NFC Tap"
                        : "Dynamic QR"
                    }`}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss verification result"
                  onPress={nfcTerminal.clearFeedback}
                >
                  <Ionicons name="close" size={16} color={colors.textSecondary} />
                </Pressable>
              </View>
            ) : null}

            {nfcTerminal?.lastError ? (
              <View style={localStyles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color="#FF3B30" />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={localStyles.errorTitle}>
                    {nfcTerminal.lastError.message}
                  </Text>
                  {nfcTerminal.lastError.code === "READER_NOT_AUTHORIZED" && canRegisterThisDevice ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        canConfigureGym ? "Authorize this device as a reader" : "Register this device for approval"
                      }
                      disabled={isRegisteringDevice}
                      onPress={() => void registerThisReaderAndRetry?.()}
                      style={{
                        alignSelf: "flex-start",
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        backgroundColor: "#E91E63",
                        opacity: isRegisteringDevice ? 0.6 : 1,
                      }}
                    >
                      <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
                        {isRegisteringDevice
                          ? "Registering…"
                          : canConfigureGym
                            ? "Authorize This Device"
                            : "Register This Device"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {hasScanner && !isScan ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch to Scan QR"
                    onPress={() => switchMode("scan")}
                    style={localStyles.fallbackChip}
                  >
                    <Text style={localStyles.fallbackChipText}>Use QR</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {isNfc ? (
              <View style={styles.nfcContainer}>
                <View style={styles.nfcRingOuter}>
                  <View style={styles.nfcRingMiddle}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isNfcBusy ? "Stop NFC Reader" : "Start NFC Reader"}
                      disabled={!canReadNfc}
                      onPress={() => {
                        if (!nfcTerminal) return;
                        if (isNfcBusy) {
                          void nfcTerminal.stopNfcScan();
                        } else {
                          void nfcTerminal.startNfcScan("auto");
                        }
                      }}
                      style={[
                        styles.nfcTapSquircle,
                        isNfcBusy && { backgroundColor: "#34C759" },
                      ]}
                    >
                      <NfcWaveSvg size={28} color="#FFFFFF" />
                      <Text style={styles.nfcTapText}>
                        {isNfcBusy ? "LISTENING" : "NFC TAP"}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.nfcStatusPill}>
                  <View
                    style={[
                      styles.nfcStatusDot,
                      {
                        backgroundColor: isNfcBusy
                          ? "#34C759"
                          : canReadNfc
                            ? "#007AFF"
                            : "#E91E63",
                      },
                    ]}
                  />
                  <Text style={styles.nfcStatusText}>
                    {!canScanAttendance
                      ? "Scan Permission Required"
                      : isNfcBusy
                        ? nfcTerminal?.scanState === "verifying"
                          ? "Verifying signature…"
                          : `Listening (${nfcTerminal?.challengeSecondsLeft ?? 0}s)`
                        : canReadNfc
                          ? "NFC Reader Ready"
                          : nfcBlockReason === "NFC_DISABLED"
                            ? "NFC Turned Off"
                            : nfcBlockReason === "HARDWARE_UNSUPPORTED"
                              ? "No NFC Hardware"
                              : "Native NFC Build Required"}
                  </Text>
                </View>

                <View style={{ alignItems: "center", gap: 4 }}>
                  <Text style={styles.nfcInstructionTitle}>
                    {canReadNfc
                      ? isNfcBusy
                        ? "Hold Member's Android Phone Back-to-Back"
                        : "Ready to Read Android NFC Passes"
                      : "Use Dynamic QR on This Device"}
                  </Text>
                  <Text style={styles.nfcInstructionSub}>
                    {!canScanAttendance
                      ? "Ask the gym owner to grant scan_attendance permission to verify member taps."
                      : canReadNfc
                        ? "Tap unlocked Android member phones near the NFC antenna. For iPhone members, switch to Scan QR."
                        : nfcCaps?.readerStatusText ||
                          "Custom native development build required for ISO 7816-4 NFC reader mode. Use QR for verified check-in."}
                  </Text>
                </View>

                <View style={localStyles.nfcButtonRow}>
                  {canReadNfc ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isNfcBusy ? "Stop NFC Reader" : "Start NFC Reader"}
                      style={[
                        styles.nfcActionButton,
                        isNfcBusy && { backgroundColor: "#FF3B30" },
                      ]}
                      onPress={() => {
                        if (isNfcBusy) {
                          void nfcTerminal?.stopNfcScan();
                        } else {
                          void nfcTerminal?.startNfcScan("auto");
                        }
                      }}
                    >
                      <NfcWaveSvg size={15} color="#FFFFFF" />
                      <Text style={styles.nfcActionText}>
                        {isNfcBusy ? "Stop Reader" : "Start NFC Reader"}
                      </Text>
                    </Pressable>
                  ) : nfcBlockReason === "NFC_DISABLED" && nfcTerminal?.openNfcSettings ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open NFC Settings"
                      style={[styles.nfcActionButton, { backgroundColor: "#007AFF" }]}
                      onPress={() => void nfcTerminal.openNfcSettings()}
                    >
                      <Ionicons name="settings-outline" size={15} color="#FFFFFF" />
                      <Text style={styles.nfcActionText}>Open NFC Settings</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={hasScanner ? "Scan Member QR" : "Use Today's QR Pass"}
                    style={styles.nfcActionButton}
                    onPress={() => switchMode(hasScanner ? "scan" : "qr")}
                  >
                    <QrCodeSvg size={15} color="#FFFFFF" />
                    <Text style={styles.nfcActionText}>
                      {hasScanner ? "Scan Member QR" : "Use Today's QR Pass"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : isScan ? (
              <View style={localStyles.scannerBoxWrap}>
                <View style={localStyles.scannerViewport}>
                  {cameraPermission?.granted ? (
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                      onBarcodeScanned={
                        scanLocked || nfcTerminal?.isRedeemingQr
                          ? undefined
                          : (res) => void handleMemberQrScanned(res)
                      }
                    />
                  ) : (
                    <View style={localStyles.camPrompt}>
                      <Ionicons name="camera-outline" size={28} color="#E91E63" />
                      <Text style={[localStyles.camPromptTitle, { color: colors.ink }]}>
                        Camera Permission Needed
                      </Text>
                      <Text style={[localStyles.camPromptSub, { color: colors.textSecondary }]}>
                        Allow camera access to scan members' dynamic single-use QR passes.
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Allow camera for member QR scan"
                        onPress={() => void requestCameraPermission?.()}
                        style={styles.nfcActionButton}
                      >
                        <Text style={styles.nfcActionText}>Enable Camera</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
                <Text style={[styles.muted, { textAlign: "center" }]}>
                  {nfcTerminal?.isRedeemingQr
                    ? "Verifying member QR with server…"
                    : "Works universally for both Android & iPhone members."}
                </Text>
              </View>
            ) : (
              <View style={styles.layout}>
                <View style={styles.qrWrap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Enlarge attendance QR code"
                    accessibilityState={{ disabled: !qr.data?.token }}
                    disabled={!qr.data?.token}
                    onPress={() => setShowQr(true)}
                    style={styles.qr}
                  >
                    {qr.data?.token ? (
                      <QRCode
                        value={qr.data.token}
                        size={qrSize}
                        backgroundColor="#FFFFFF"
                        color="#000000"
                      />
                    ) : (
                      <Text style={{ color: "#1C1C1E", padding: 14, fontSize: 12.5 }}>
                        {qr.error ? "QR code unavailable" : "Generating code…"}
                      </Text>
                    )}
                  </Pressable>
                  {qr.data?.token ? (
                    <View style={styles.expiryPill}>
                      <Text style={styles.expiryPillText}>{remainingLabel}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.body}>
                  <Text style={styles.title}>{gymLabel}</Text>
                  <Text style={styles.muted}>
                    {isRotatingSessionQr
                      ? "Auto-rotating single-use opaque session QR. Members scan on arrival."
                      : "Members scan this code on arrival or departure."}
                  </Text>
                  {qr.data?.token ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open fullscreen QR pass"
                      onPress={() => setShowQr(true)}
                      style={localStyles.enlargePill}
                    >
                      <Ionicons name="expand-outline" size={14} color="#E91E63" />
                      <Text style={localStyles.enlargePillText}>Enlarge Fullscreen QR</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            )}
          </View>

          {/* Enlarged QR Modal */}
          <Modal
            visible={showQr}
            transparent
            animationType={reduceMotion ? "none" : "fade"}
            onRequestClose={() => setShowQr(false)}
          >
            <ScrollView
              style={{ backgroundColor: "rgba(0, 0, 0, 0.72)" }}
              contentContainerStyle={styles.backdrop}
            >
              <View accessibilityViewIsModal style={styles.qrModal}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close attendance QR"
                  style={styles.close}
                  onPress={() => setShowQr(false)}
                >
                  <Ionicons name="close" size={22} color={colors.ink} />
                </Pressable>

                <View style={styles.modalIcon}>
                  <Ionicons name="qr-code-outline" size={28} color="#E91E63" />
                </View>

                <Text style={styles.modalTitle}>{gymLabel} Attendance QR</Text>
                <Text style={styles.modalSubtitle}>
                  {isRotatingSessionQr
                    ? `Single-use opaque code rotates automatically. ${remainingLabel}.`
                    : `Members scan this code on arrival or departure. Valid until ${expiryLabel}.`}
                </Text>

                <View style={styles.modalQr}>
                  {qr.data?.token ? (
                    <QRCode
                      value={qr.data.token}
                      size={Math.max(140, Math.min(260, width - 124))}
                      backgroundColor="#FFFFFF"
                      color="#000000"
                    />
                  ) : null}
                </View>

                <View style={styles.modalInfo}>
                  <View style={styles.infoCard}>
                    <Ionicons name="qr-code-outline" size={18} color="#E91E63" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoTitle}>
                        {isRotatingSessionQr ? "Session QR" : "Daily Pass"}
                      </Text>
                      <Text style={styles.infoText}>
                        {isRotatingSessionQr ? "Single-use opaque" : "Desk QR display"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.infoCard}>
                    <Ionicons name="shield-checkmark-outline" size={18} color="#34C759" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoTitle}>Verified</Text>
                      <Text style={styles.infoText}>Server validated</Text>
                    </View>
                  </View>
                  <View style={styles.infoCard}>
                    <Ionicons name="time-outline" size={18} color="#007AFF" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoTitle}>Validity</Text>
                      <Text style={styles.infoText}>{expiryLabel}</Text>
                    </View>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Done viewing attendance QR"
                  style={styles.downloadButton}
                  onPress={() => setShowQr(false)}
                >
                  <Ionicons name="checkmark-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.downloadText}>Done</Text>
                </Pressable>
              </View>
            </ScrollView>
          </Modal>
        </>
      );
    }
  }
}

const localStyles = StyleSheet.create({
  nfcButtonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.4)",
  },
  successTitle: {
    color: "#34C759",
    fontSize: 13,
    fontWeight: "700",
  },
  bannerSub: {
    color: "#34C759",
    fontSize: 11.5,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255, 59, 48, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.4)",
  },
  errorTitle: {
    color: "#FF3B30",
    fontSize: 12.5,
    fontWeight: "600",
  },
  fallbackChip: {
    backgroundColor: "#E91E63",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fallbackChipText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  scannerBoxWrap: {
    gap: 10,
    alignItems: "center",
  },
  scannerViewport: {
    width: "100%",
    height: 220,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: "rgba(233, 30, 99, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  camPrompt: {
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.06)",
    width: "100%",
    height: "100%",
  },
  camPromptTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  camPromptSub: {
    fontSize: 12,
    textAlign: "center",
  },
  enlargePill: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: "rgba(233, 30, 99, 0.12)",
  },
  enlargePillText: {
    color: "#E91E63",
    fontSize: 12.5,
    fontWeight: "700",
  },
});

export function MetricView({
  model,
}: {
  model: ReturnType<typeof useMetricPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { base, tone, value, label } = model.props;
      return (
        <View style={base.metric}>
          <Text style={[base.value, { color: tone }]}>{value ?? 0}</Text>
          <Text style={base.label}>{label}</Text>
        </View>
      );
    }
  }
}
