import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import QRCode from "react-native-qrcode-svg";
import { getApiErrorMessage } from "../../../../services/api/client";
import {
  NfcWaveSvg,
  QrCodeSvg,
} from "../../../../components/icons/PulseSvgIcons";
import { createStyles } from "../../styles/components/dashboard/DailyAttendancePanel.styles";
import type * as React from "react";
import type {
  useDailyAttendancePanelPresentation,
  useMetricPresentation,
} from "../../../../components/dashboard/DailyAttendancePanel";

function formatWebCountdown(seconds: number, isRotating: boolean, expiryLabel: string): string {
  if (isRotating) {
    return seconds > 0 ? `Expires in ${seconds}s • Single-use` : "Rotating…";
  }
  return `Valid until ${expiryLabel}`;
}

export function DailyAttendancePanelView({
  model,
}: {
  model: ReturnType<typeof useDailyAttendancePanelPresentation>;
}): React.ReactNode {
  const reduceMotion = useReducedMotion();
  // Default to live rotating QR on web (browsers cannot perform raw ISO 7816-4 phone-to-phone NFC).
  const [passMode, setPassMode] = useState<"qr" | "nfc">("qr");

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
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
        isReaderNotAuthorized,
        canRegisterThisDevice,
        canConfigureGym,
        isRegisteringDevice,
        registerNotice,
        registerThisReaderAndRetry,
        recentScanNotice,
        dismissRecentScanNotice,
      } = model.props;
      const styles = createStyles(colors, panelWidth);
      const isNfc = passMode === "nfc";
      const gymLabel = qr.data?.gym_name ?? "Your Gym";
      const countdownText = formatWebCountdown(
        secondsRemaining ?? 0,
        Boolean(isRotatingSessionQr),
        expiryLabel,
      );

      return (
        <>
          <View
            style={styles.panel}
            onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}
          >
            {/* Header */}
            <View style={styles.panelHeader}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.panelTitle}>
                  {isNfc
                    ? "NFC Tap Reader (Mobile App)"
                    : isRotatingSessionQr
                      ? "Rotating Session QR"
                      : "Today's Attendance QR"}
                </Text>
                <Text style={styles.panelSubtitle}>
                  {isNfc
                    ? "Phone-to-phone ISO 7816-4 NFC requires the PulseFit mobile app."
                    : isRotatingSessionQr
                      ? `Single-use opaque desk QR. ${expiryLabel}.`
                      : `Daily gym pass. Valid until ${expiryLabel}.`}
                </Text>
              </View>

              {/* Segmented Toggle QR | NFC + Refresh */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={styles.segmentedToggle}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch to QR mode"
                    style={[
                      styles.toggleSegment,
                      !isNfc && styles.toggleSegmentActive,
                    ]}
                    onPress={() => setPassMode("qr")}
                  >
                    <QrCodeSvg
                      size={13}
                      color={!isNfc ? "#FFFFFF" : "#F2F2F7"}
                    />
                    <Text
                      style={[
                        styles.toggleText,
                        !isNfc && styles.toggleTextActive,
                      ]}
                    >
                      QR
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch to NFC mode"
                    style={[
                      styles.toggleSegment,
                      isNfc && styles.toggleSegmentActive,
                    ]}
                    onPress={() => setPassMode("nfc")}
                  >
                    <NfcWaveSvg
                      size={13}
                      color={isNfc ? "#FFFFFF" : "#F2F2F7"}
                    />
                    <Text
                      style={[
                        styles.toggleText,
                        isNfc && styles.toggleTextActive,
                      ]}
                    >
                      NFC
                    </Text>
                  </Pressable>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh attendance QR"
                  disabled={Boolean(qr.isFetching)}
                  onPress={() => (refreshQr ? refreshQr() : (void qr.refetch(), void stats.refetch()))}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: "rgba(255,255,255,0.06)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="refresh-outline" size={17} color="#E91E63" />
                </Pressable>
              </View>
            </View>

            {error ? (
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
              <View
                accessibilityRole="alert"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: "rgba(52, 199, 89, 0.14)",
                  borderWidth: 1,
                  borderColor: "rgba(52, 199, 89, 0.35)",
                }}
              >
                <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                <Text
                  numberOfLines={1}
                  style={{ flex: 1, color: "#34C759", fontSize: 12.5, fontWeight: "600" }}
                >
                  {`Attendance marked • ${recentScanNotice.memberName} ${
                    recentScanNotice.action === "check_out" ? "checked out" : "checked in"
                  } at ${recentScanNotice.timeLabel} • New QR ready`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss attendance notification"
                  onPress={dismissRecentScanNotice}
                >
                  <Ionicons name="close" size={15} color="#34C759" />
                </Pressable>
              </View>
            ) : null}

            {isNfc ? (
              /* Honest Web NFC Capability State — no fake simulation */
              <View style={styles.nfcContainer}>
                <View style={styles.nfcRippleOuter}>
                  <View style={styles.nfcRippleMiddle}>
                    <View
                      style={styles.nfcTapSquircle}
                      accessible={true}
                      accessibilityLabel="NFC Reader mobile app required"
                    >
                      <NfcWaveSvg size={28} color="#FFFFFF" />
                      <Text style={styles.nfcTapText}>NFC TAP</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.nfcStatusPill}>
                  <View style={[styles.nfcStatusDot, { backgroundColor: "#E91E63" }]} />
                  <Text style={styles.nfcStatusText}>
                    Mobile App Required for NFC
                  </Text>
                </View>

                <View style={{ alignItems: "center", gap: 4 }}>
                  <Text style={styles.nfcInstructionTitle}>
                    NFC Reader requires PulseFit Mobile App (Android / iPhone)
                  </Text>
                  <Text style={styles.nfcInstructionSub}>
                    Web browsers do not support ISO/IEC 7816-4 phone-to-phone NFC APDU exchange. Use the rotating single-use QR on web, or open PulseFit on Android/iPhone at the desk.
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Switch to Rotating QR"
                  style={styles.nfcSimulateButton}
                  onPress={() => setPassMode("qr")}
                >
                  <QrCodeSvg size={15} color="#E91E63" />
                  <Text style={styles.nfcSimulateText}>
                    Switch to Rotating QR
                  </Text>
                </Pressable>
              </View>
            ) : (
              /* Live Rotating / Daily QR Mode View */
              <View style={styles.layout}>
                <View style={styles.qrWrap}>
                  <Pressable
                    style={[styles.qr, { width: 180, height: 180 }]}
                    onPress={() => setShowQr(true)}
                    accessibilityLabel="Open attendance QR"
                    accessibilityRole="button"
                    disabled={!qr.data?.token}
                  >
                    {qr.data?.token ? (
                      <QRCode
                        value={qr.data.token}
                        size={152}
                        backgroundColor="#FFFFFF"
                        color="#000000"
                      />
                    ) : (
                      <Text style={styles.muted}>
                        {qr.error ? "QR unavailable" : "Generating code…"}
                      </Text>
                    )}
                  </Pressable>
                  {qr.data?.token ? (
                    <View style={styles.expiryPill}>
                      <Text style={styles.expiryPillText}>{countdownText}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.body}>
                  <Text style={styles.title}>{gymLabel}</Text>
                  <Text style={styles.muted}>
                    {isRotatingSessionQr
                      ? "Single-use opaque session QR refreshes automatically. Members scan with the PulseFit Pass tab."
                      : "Display this QR code at reception for members to scan on arrival."}
                  </Text>
                </View>
              </View>
            )}

            {/* 3 Metric Pills Shelf (strictly live backend counts, zero mock defaults) */}
            <View style={styles.metrics}>
              <Metric
                label="Check-ins"
                value={stats.data?.total_check_ins ?? 0}
                tone="#E91E63"
              />
              <Metric
                label="Check-outs"
                value={stats.data?.total_check_outs ?? 0}
                tone="#34C759"
              />
              <Metric
                label="Inside now"
                value={stats.data?.currently_checked_in ?? 0}
                tone="#007AFF"
              />
            </View>
          </View>

          {/* Modal Enlarged QR */}
          <Modal
            visible={showQr}
            transparent
            animationType={reduceMotion ? "none" : "fade"}
            onRequestClose={() => setShowQr(false)}
          >
            <ScrollView
              style={{ backgroundColor: "rgba(0, 0, 0, 0.8)" }}
              contentContainerStyle={styles.backdrop}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityViewIsModal
                style={styles.qrModal}
                onPress={(event) => event.stopPropagation()}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close attendance QR"
                  style={styles.close}
                  onPress={() => setShowQr(false)}
                >
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                </Pressable>
                <View style={styles.modalIcon}>
                  <Ionicons name="qr-code-outline" size={26} color="#E91E63" />
                </View>
                <Text style={styles.modalTitle}>
                  {gymLabel} Attendance QR
                </Text>
                <Text style={styles.modalSubtitle}>
                  {isRotatingSessionQr
                    ? `Single-use opaque code rotates automatically. ${countdownText}.`
                    : `Scan this code for quick check-in. Valid until ${expiryLabel}.`}
                </Text>
                <View style={styles.modalQr}>
                  {qr.data?.token ? (
                    <QRCode
                      value={qr.data.token}
                      size={Math.max(160, Math.min(260, width - 124))}
                      backgroundColor="#FFFFFF"
                      color="#000000"
                    />
                  ) : null}
                </View>
                {recentScanNotice ? (
                  <View
                    accessibilityRole="alert"
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "rgba(52, 199, 89, 0.16)",
                      borderWidth: 1,
                      borderColor: "rgba(52, 199, 89, 0.4)",
                      marginTop: 10,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                    <Text style={{ flex: 1, color: "#34C759", fontSize: 12.5, fontWeight: "600" }}>
                      {`Attendance marked • ${recentScanNotice.memberName} ${
                        recentScanNotice.action === "check_out" ? "checked out" : "checked in"
                      } • New QR ready`}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            </ScrollView>
          </Modal>
        </>
      );
    }
  }
}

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
