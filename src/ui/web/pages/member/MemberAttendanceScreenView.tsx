import { getMemberC, darkThemeColors } from "../../../../theme/colors";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Modal,
  Animated,
  Easing,
  TextInput,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import QRCode from "react-native-qrcode-svg";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { getApiErrorMessage } from "../../../../services/api/client";
import { formatVerificationMethodLabel } from "../../../../services/attendanceNfc";
import { showAlert } from "../../../../utils/appAlert";

type MemberPalette = ReturnType<typeof getMemberC>;
type AttendanceStyles = ReturnType<typeof createStyles>;

// ─── Gradient Button ──────────────────────────────────────────────────────────
function GradientBtn({
  onPress,
  children,
  style,
  disabled,
}: {
  onPress: () => void;
  children: React.ReactNode;
  style?: object;
  disabled?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          borderRadius: 50,
          overflow: "hidden",
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={["#E91E63", "#E91E63"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{
          paddingVertical: 14,
          paddingHorizontal: 28,
          borderRadius: 50,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 8,
        }}
      >
        {children}
      </LinearGradient>
    </Pressable>
  );
}

// ─── Metric Card ─────────────────────────────────────────────────────────────
interface MetricCardProps {
  title: string;
  value: string;
  unit?: string;
  subtitle: string;
  targetBadge?: string;
  secondarySubtitle?: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBgColor: string;
  barColor: string;
  barPercent: number;
  styles: AttendanceStyles;
}

function MetricCard({
  title,
  value,
  unit,
  subtitle,
  targetBadge,
  secondarySubtitle,
  iconName,
  iconColor,
  iconBgColor,
  barColor,
  barPercent,
  styles,
}: MetricCardProps) {
  return (
    <View style={styles.metricCard}>
      {/* Top row: Title and Icon */}
      <View style={styles.metricTopRow}>
        <Text style={styles.metricTitle}>{title}</Text>
        <View style={[styles.metricIconBox, { backgroundColor: iconBgColor, borderColor: iconColor + "55" }]}>
          <Ionicons name={iconName} size={15} color={iconColor} />
        </View>
      </View>

      {/* Main Value row */}
      <View style={styles.metricValueRow}>
        <Text style={styles.metricValue}>{value}</Text>
        {unit ? <Text style={styles.metricUnit}>{unit}</Text> : null}
        {targetBadge ? <Text style={styles.targetBadge}>{targetBadge}</Text> : null}
      </View>

      {/* Subtitles */}
      <Text style={styles.metricSubtitle}>{subtitle}</Text>
      {secondarySubtitle ? (
        <Text style={styles.metricSecondarySubtitle}>{secondarySubtitle}</Text>
      ) : null}

      {/* Progress bar line */}
      <View style={styles.progressBarTrack}>
        <View
          style={[
            styles.progressBarFill,
            {
              width: `${Math.min(Math.max(barPercent, 0), 100)}%` as any,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

// ─── QR Scanner Modal ─────────────────────────────────────────────────────────
function QRScannerModal({
  visible,
  onClose,
  onScanToken,
  isPending,
  isSuccessMessage,
  errorMessage,
  onClearError,
  C,
  styles,
}: {
  visible: boolean;
  onClose: () => void;
  onScanToken: (token: string) => Promise<void> | void;
  isPending?: boolean;
  isSuccessMessage?: string | null;
  errorMessage?: string | null;
  onClearError?: () => void;
  C: MemberPalette;
  styles: AttendanceStyles;
}) {
  const scanAnim = useRef(new Animated.Value(0)).current;
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<"front" | "back">("back");
  const [torch, setTorch] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualToken, setManualToken] = useState("");

  useEffect(() => {
    if (visible) {
      setScanned(false);
      setShowManualInput(false);
      setManualToken("");
      const loopAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, {
            toValue: 1,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(scanAnim, {
            toValue: 0,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      );
      loopAnim.start();
      return () => loopAnim.stop();
    } else {
      scanAnim.setValue(0);
      setTorch(false);
    }
  }, [visible]);

  const scanLineTop = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 190],
  });

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanned || isPending) return;
    const rawData = result.data?.trim();
    if (!rawData) return;
    setScanned(true);

    let token = rawData;
    try {
      if (rawData.startsWith("{") && rawData.endsWith("}")) {
        const parsed = JSON.parse(rawData);
        token = parsed.token || parsed.jwt || parsed.qr || rawData;
      } else if (rawData.includes("token=")) {
        const match = rawData.match(/[?&]token=([^&]+)/);
        if (match?.[1]) {
          token = decodeURIComponent(match[1]);
        }
      }
    } catch {
      // Keep token as rawData
    }

    onScanToken(token);
  };

  const handleManualSubmit = () => {
    const trimmed = manualToken.trim();
    if (!trimmed || isPending) return;
    setScanned(true);
    onScanToken(trimmed);
  };

  const handleRetry = () => {
    setScanned(false);
    onClearError?.();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalDialog} onPress={(e) => e.stopPropagation()}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderLeft}>
              <View style={styles.modalCameraIconWrap}>
                <Ionicons name="camera-outline" size={20} color={C.primary} />
              </View>
              <View>
                <Text style={styles.modalTitle}>QR Scanner</Text>
                <Text style={styles.modalSubtitle}>Point your camera at the gym kiosk QR</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={styles.modalCloseBtn}
              onPress={onClose}
            >
              <Ionicons name="close" size={18} color={C.muted} />
            </Pressable>
          </View>

          {/* Scanner Viewport Box */}
          <View style={styles.scannerViewport}>
            {permission?.granted ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing={facing}
                enableTorch={torch}
                barcodeScannerSettings={{
                  barcodeTypes: ["qr"],
                }}
                onBarcodeScanned={scanned || isPending ? undefined : handleBarcodeScanned}
              />
            ) : (
              <View style={styles.permissionPromptBox}>
                <View style={styles.permissionIconWrap}>
                  <Ionicons name="videocam-outline" size={24} color={C.primary} />
                </View>
                <Text style={styles.permissionPromptText}>Camera access is required</Text>
                <Text style={styles.permissionPromptSubtext}>
                  Enable camera to scan the gym kiosk QR code
                </Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.permissionBtn}
                  onPress={() => void requestPermission()}
                >
                  <Text style={styles.permissionBtnText}>Enable Camera</Text>
                </Pressable>
              </View>
            )}

            {/* Camera Floating Controls (Torch & Flip) */}
            {permission?.granted ? (
              <View style={styles.scannerControlsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Switch Camera"
                  onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
                  style={styles.scannerControlBtn}
                >
                  <Ionicons name="camera-reverse-outline" size={18} color={C.white} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle Flashlight"
                  onPress={() => setTorch((t) => !t)}
                  style={[styles.scannerControlBtn, torch && styles.scannerControlBtnActive]}
                >
                  <Ionicons
                    name={torch ? "flash" : "flash-outline"}
                    size={17}
                    color={torch ? C.yellow : C.white}
                  />
                </Pressable>
              </View>
            ) : null}

            {/* Glowing Corner Brackets */}
            <View style={[styles.cornerBracket, styles.cbTopLeft]} pointerEvents="none" />
            <View style={[styles.cornerBracket, styles.cbTopRight]} pointerEvents="none" />
            <View style={[styles.cornerBracket, styles.cbBottomLeft]} pointerEvents="none" />
            <View style={[styles.cornerBracket, styles.cbBottomRight]} pointerEvents="none" />

            {/* Center Crosshair Marks */}
            <View style={styles.centerCrosshairs} pointerEvents="none">
              <View style={styles.crosshairCornerTL} />
              <View style={styles.crosshairCornerTR} />
              <View style={styles.crosshairCornerBL} />
              <View style={styles.crosshairCornerBR} />
            </View>

            {/* Laser Scanning Line */}
            <Animated.View style={[styles.laserScanLine, { top: scanLineTop }]} pointerEvents="none">
              <LinearGradient
                colors={["rgba(233, 30, 99, 0)", "rgba(233, 30, 99, 0.9)", "rgba(233, 30, 99, 0)"]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>

            {/* Searching / Scanned Status Pill */}
            <View style={styles.searchingPill} pointerEvents="none">
              <Text style={styles.searchingPillText}>
                {isPending
                  ? "Validating QR code..."
                  : scanned
                  ? "QR Code Detected!"
                  : "Searching for QR code..."}
              </Text>
            </View>
          </View>

          {/* Error Message Banner */}
          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={C.primary} />
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={handleRetry}
                style={styles.retryBtn}
              >
                <Ionicons name="refresh" size={12} color={C.white} />
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : null}

          {/* Success Message Banner */}
          {isSuccessMessage ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={16} color={C.green} />
              <Text style={styles.successBannerText}>{isSuccessMessage}</Text>
            </View>
          ) : null}

          {/* Manual Token Entry Toggle (real server-verified opaque or daily QR token) */}
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowManualInput((prev) => !prev)}
            style={styles.manualInputToggle}
          >
            <Text style={styles.manualInputToggleText}>
              {showManualInput ? "Hide manual QR code entry" : "Enter QR code manually"}
            </Text>
          </Pressable>

          {showManualInput ? (
            <View style={styles.manualInputBox}>
              <TextInput
                style={styles.manualInputField}
                placeholder="Paste gym kiosk QR token here..."
                placeholderTextColor={C.muted}
                value={manualToken}
                onChangeText={setManualToken}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable
                accessibilityRole="button"
                disabled={!manualToken.trim() || isPending}
                onPress={handleManualSubmit}
                style={[
                  styles.manualInputSubmitBtn,
                  (!manualToken.trim() || isPending) && { opacity: 0.5 },
                ]}
              >
                <Text style={styles.manualInputSubmitText}>
                  {isPending ? "Validating..." : "Submit Scan Token"}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Cancel Button */}
          <Pressable style={styles.modalCancelBtn} onPress={onClose}>
            <Text style={styles.modalCancelBtnText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── History Row Component ────────────────────────────────────────────────────
interface HistoryLogItem {
  id: string;
  sessionTitle: string;
  methodLabel: string;
  isNfc: boolean;
  checkIn: string;
  checkOut: string;
  duration: string;
  date: string;
  status: "COMPLETED" | "ACTIVE";
}

function HistoryRow({
  item,
  isLast,
  showDetailedData,
  C,
  styles,
}: {
  item: HistoryLogItem;
  isLast: boolean;
  showDetailedData: boolean;
  C: MemberPalette;
  styles: AttendanceStyles;
}) {
  return (
    <View style={[styles.historyRow, !isLast && styles.historyRowBorder]}>
      {/* Icon */}
      <View style={styles.historyIconWrap}>
        <Ionicons
          name={item.isNfc ? "wifi-outline" : "log-in-outline"}
          size={20}
          color={item.isNfc ? "#007AFF" : C.green}
        />
      </View>

      {/* Main Info */}
      <View style={styles.historyInfoCol}>
        <View style={styles.historyTitleRow}>
          <Text style={styles.historySessionTitle}>{item.sessionTitle}</Text>
          <View style={styles.statusBadgeCompleted}>
            <Text style={styles.statusBadgeText}>{item.status}</Text>
          </View>
          <View
            style={[
              styles.statusBadgeCompleted,
              {
                backgroundColor: item.isNfc
                  ? "rgba(0, 122, 255, 0.16)"
                  : "rgba(233, 30, 99, 0.14)",
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                { color: item.isNfc ? "#007AFF" : C.primary },
              ]}
            >
              {item.methodLabel}
            </Text>
          </View>
        </View>

        {showDetailedData ? (
          <Text style={styles.historyCheckTimes}>
            Check-in: <Text style={styles.timeHighlight}>{item.checkIn}</Text> • Check-out:{" "}
            <Text style={styles.timeHighlight}>{item.checkOut}</Text>
          </Text>
        ) : (
          <Text style={styles.historyCheckTimes}>Completed Gym Session</Text>
        )}
      </View>

      {/* Right details */}
      <View style={styles.historyRightCol}>
        <View style={styles.historyDurationRow}>
          <Ionicons name="time-outline" size={13} color={C.green} />
          <Text style={styles.historyDurationValue}>{item.duration}</Text>
        </View>
        <Text style={styles.historyDateText}>{item.date}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Export log"
          style={styles.historyExportBtn}
        >
          <Ionicons name="document-text-outline" size={15} color={C.muted} />
        </Pressable>
      </View>
    </View>
  );
}

// ─── Main Attendance View (Pure presentation — receives all data/mutations from controller) ─
export function MemberAttendanceScreenView({ model }: { model?: any } = {}) {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const C = useMemo(() => getMemberC(theme?.colors ?? darkThemeColors), [theme?.colors]);
  const styles = useMemo(() => createStyles(C, isDark), [C, isDark]);

  const props = model?.props ?? {};
  const navigation = props.navigation;
  const query = props.query;
  const attendance = props.data ?? query?.data;
  const unreadNotifications = Array.isArray(props.unreadNotifications) ? props.unreadNotifications : [];
  const user = props.user;
  const scanMutation = props.scanMutation;
  const nfcPass = props.nfcPass;

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [dynamicQrModalOpen, setDynamicQrModalOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<"All Logs" | "This Week">("All Logs");
  const [showLogData] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date()),
    []
  );
  const elapsedDaysInMonth = new Date().getDate();
  const dailyLimit = attendance?.daily_visit_limit ?? 1;
  const todayVisitCount = attendance?.today_visit_count ?? 0;
  const todayVisits = `${todayVisitCount}/${dailyLimit}`;
  const monthlyAttended = attendance?.monthly_attendance_count ?? 0;
  const monthPercent = attendance ? Math.round(attendance.attendance_percentage) : 0;
  const missedDaysCount = attendance ? attendance.missed_days : 0;
  const weeklyDaysCount = attendance
    ? attendance.history.filter(
        (r: any) => Date.now() - new Date(r.check_in_at).getTime() <= 604800000
      ).length
    : 0;
  const todayPercent = dailyLimit > 0 ? Math.min(100, Math.round((todayVisitCount / dailyLimit) * 100)) : 0;

  const latestCheckIn = attendance?.history?.[0]?.check_in_at;
  const checkInTimeStr = latestCheckIn
    ? new Date(latestCheckIn).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
    : null;
  const checkInSubtitle =
    (attendance?.today_status === "checked_in" || todayVisitCount > 0) && checkInTimeStr
      ? `Checked in at ${checkInTimeStr}`
      : "No visits logged today";

  // Real history mapped strictly from backend API history
  const displayLogs: HistoryLogItem[] = useMemo(() => {
    if (attendance?.history && attendance.history.length > 0) {
      return attendance.history.map((h: any, i: number) => {
        const inDate = new Date(h.check_in_at);
        const outDate = h.check_out_at ? new Date(h.check_out_at) : null;
        const diffMs = outDate ? Math.max(60_000, outDate.getTime() - inDate.getTime()) : null;
        const durStr =
          diffMs !== null
            ? (() => {
                const diffMins = Math.max(1, Math.round(diffMs / 60000));
                const hours = Math.floor(diffMins / 60);
                const mins = diffMins % 60;
                return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
              })()
            : "In progress";

        return {
          id: h.attendance_uuid || `log-${i}`,
          sessionTitle: `${h.gym_name || props.gymName || user?.gym_name || "Main Branch"} - Session #${attendance.history.length - i}`,
          methodLabel: formatVerificationMethodLabel(h.verification_method, h.source),
          isNfc: h.source === "nfc" || h.verification_method === "nfc_hce_apdu",
          checkIn: inDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
          checkOut: outDate
            ? outDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
            : "Active",
          duration: durStr,
          date: inDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
          status: outDate ? ("COMPLETED" as const) : ("ACTIVE" as const),
        };
      });
    }
    return [];
  }, [attendance, props.gymName, user?.gym_name]);

  // Filtered list
  const filteredLogs = useMemo(() => {
    let result = displayLogs;
    if (filterTab === "This Week" && attendance?.history) {
      const now = Date.now();
      result = displayLogs.filter((_, i) => {
        const record = attendance.history[i];
        return record ? now - new Date(record.check_in_at).getTime() <= 604800000 : true;
      });
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (l) =>
          l.sessionTitle.toLowerCase().includes(q) ||
          l.methodLabel.toLowerCase().includes(q) ||
          l.date.toLowerCase().includes(q) ||
          l.checkIn.toLowerCase().includes(q)
      );
    }
    return result;
  }, [displayLogs, filterTab, searchQuery, attendance?.history]);

  const handleScanToken = async (token: string) => {
    setScanError(null);
    try {
      let isCheckout = false;
      if (nfcPass?.redeemGymQr) {
        const res = await nfcPass.redeemGymQr(token);
        isCheckout = res.action === "check_out";
      } else if (scanMutation?.mutateAsync) {
        const record = await scanMutation.mutateAsync(token);
        isCheckout = Boolean(record?.check_out_at);
      } else {
        setScanError("QR verification controller is unavailable.");
        return;
      }
      setToastMessage(
        isCheckout
          ? "Attendance marked • Checked out successfully!"
          : "Attendance marked • Checked in successfully!"
      );
      void query?.refetch?.();
      setTimeout(() => {
        setQrModalOpen(false);
        setToastMessage(null);
      }, 1800);
    } catch (err: any) {
      const errCode = String(
        err?.response?.headers?.["x-attendance-error-code"] ||
          err?.response?.data?.error?.code ||
          ""
      ).toUpperCase();
      const msg = getApiErrorMessage(err) || "Failed to validate attendance QR code.";
      if (errCode === "ALREADY_CHECKED_IN" || errCode === "CHECKOUT_TOO_EARLY") {
        const popupMessage = msg.toLowerCase().includes("already checked in")
          ? msg
          : `You are already checked in! ${msg} This QR code remains active for other members.`;
        setScanError(popupMessage);
        showAlert("Already Checked In", popupMessage);
        return;
      }
      setScanError(msg);
    }
  };

  const isScanPending = Boolean(scanMutation?.isPending || nfcPass?.isRedeemingGymQr);
  const enrolledCredentials = Array.isArray(nfcPass?.credentials) ? nfcPass.credentials : [];

  return (
    <View style={styles.root}>
      {/* ── Top Header matching reference ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.breadcrumb}>MEMBER DASHBOARD • GYM ACCESS</Text>
          <Text style={styles.pageTitle}>Attendance</Text>
          <Text style={styles.pageSubtitle}>
            Track check-ins, check-outs and attendance summary
          </Text>
        </View>

        <View style={styles.headerRight}>
          {/* Search bar with ⌘K badge */}
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={15} color={C.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search something..."
              placeholderTextColor={C.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <View style={styles.kbdBadge}>
              <Text style={styles.kbdText}>⌘K</Text>
            </View>
          </View>

          {/* Date pill */}
          <View style={styles.datePill}>
            <Ionicons name="calendar-outline" size={14} color={C.primary} />
            <Text style={styles.datePillText}>{todayFormatted}</Text>
          </View>

          {/* Notification bell with red badge */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => navigation?.navigate?.("MemberNotifications")}
            style={styles.bellBtn}
          >
            <Ionicons name="notifications-outline" size={18} color={C.ink} />
            {unreadNotifications.length > 0 ? <View style={styles.bellBadgeDot} /> : null}
          </Pressable>

          {/* Orange Profile Avatar "M" */}
          <View style={styles.avatarWrap}>
            <Text style={styles.avatarText}>
              {user?.full_name ? user.full_name.charAt(0).toUpperCase() : "M"}
            </Text>
          </View>
        </View>
      </View>

      {/* ── Scrollable Body ── */}
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── 4 Top Metric Cards Row ── */}
        <View style={styles.metricsRow}>
          {/* Card 1: Today's Visits */}
          <MetricCard
            title="Today's Visits"
            value={todayVisits}
            subtitle={checkInSubtitle}
            iconName="calendar-outline"
            iconColor={C.primary}
            iconBgColor="rgba(233, 30, 99, 0.15)"
            barColor={C.primary}
            barPercent={todayPercent}
            styles={styles}
          />

          {/* Card 2: This Month */}
          <MetricCard
            title="This Month"
            value={`${monthPercent}%`}
            subtitle={`${monthlyAttended} / ${elapsedDaysInMonth} Days Attended`}
            targetBadge="Target: 80%"
            iconName="pie-chart-outline"
            iconColor={C.green}
            iconBgColor={C.greenBg}
            barColor={C.green}
            barPercent={monthPercent}
            styles={styles}
          />

          {/* Card 3: This Week */}
          <MetricCard
            title="This Week"
            value={`${weeklyDaysCount}`}
            unit={weeklyDaysCount === 1 ? "Day" : "Days"}
            subtitle={weeklyDaysCount > 0 ? "Active check-ins in last 7 days" : "No sessions this week yet"}
            iconName="time-outline"
            iconColor={C.cyan}
            iconBgColor={C.cyanBg}
            barColor={C.cyan}
            barPercent={Math.min(100, Math.round((weeklyDaysCount / 7) * 100))}
            styles={styles}
          />

          {/* Card 4: Missed Days */}
          <MetricCard
            title="Missed Days"
            value={`${missedDaysCount}`}
            subtitle="Elapsed days without a visit"
            iconName="warning-outline"
            iconColor={C.amber}
            iconBgColor={C.amberBg}
            barColor={C.amber}
            barPercent={elapsedDaysInMonth > 0 ? Math.min(100, Math.round((missedDaysCount / elapsedDaysInMonth) * 100)) : 0}
            styles={styles}
          />
        </View>

        {/* ── Center Card: Scan the gym's daily QR ── */}
        <View style={styles.qrCardContainer}>
          <LinearGradient
            colors={
              isDark
                ? ["rgba(52, 199, 89, 0.14)", "#1C1C1E", "#000000"]
                : ["rgba(52, 199, 89, 0.12)", "#FFFFFF", "#F2F2F7"]
            }
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.qrCardGradient}
          >
            {/* Ambient emerald backlight circle */}
            <View style={styles.emeraldAura} />

            {/* QR Icon with red glowing corner brackets */}
            <View style={styles.qrIconGlowBox}>
              <View style={[styles.qrCorner, styles.qrCornerTL]} />
              <View style={[styles.qrCorner, styles.qrCornerTR]} />
              <View style={[styles.qrCorner, styles.qrCornerBL]} />
              <View style={[styles.qrCorner, styles.qrCornerBR]} />
              <Ionicons name="qr-code-outline" size={38} color={C.ink} />
            </View>

            {/* Big Card Title */}
            <Text style={styles.qrCardTitle}>Dynamic Attendance Pass & QR Scanner</Text>

            {/* Subtitle explanation */}
            <Text style={styles.qrCardSubtitle}>
              Checkout is available 30 minutes after check-in. Each pair of scans{"\n"}
              completes one visit. You can visit up to {dailyLimit} time{dailyLimit === 1 ? "" : "s"} per day.
            </Text>

            {/* CTA Buttons: Mode A Dynamic Member QR + Mode B Gym QR Scanner */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              {nfcPass ? (
                <GradientBtn
                  onPress={() => {
                    setDynamicQrModalOpen(true);
                    nfcPass.setAutoRotateQr?.(true);
                    void nfcPass.issueMemberQr?.("auto")?.catch?.(() => undefined);
                  }}
                  style={styles.openQrBtn}
                >
                  <Ionicons name="qr-code-outline" size={17} color={C.white} />
                  <Text style={styles.openQrBtnText}>Show My Dynamic QR</Text>
                </GradientBtn>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => setQrModalOpen(true)}
                style={{
                  borderRadius: 50,
                  borderWidth: 1,
                  borderColor: C.cardBorder,
                  backgroundColor: isDark ? "rgba(255,255,255,0.06)" : C.card,
                  paddingVertical: 14,
                  paddingHorizontal: 24,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Ionicons name="camera-outline" size={17} color={C.ink} />
                <Text style={[styles.openQrBtnText, { color: C.ink }]}>Scan Gym QR</Text>
              </Pressable>
            </View>

            <Text style={{ color: C.muted, fontSize: 12, marginTop: 12, textAlign: "center" }}>
              NFC tap pass requires the PulseFit Android mobile app (iPhone & web browsers use dynamic single-use QR).
            </Text>
          </LinearGradient>
        </View>

        {/* ── Recent History Section ── */}
        <View style={styles.historyCardContainer}>
          {/* Section Header */}
          <View style={styles.historyHeaderRow}>
            <View style={styles.historyHeaderLeft}>
              <View style={styles.historyRedIconWrap}>
                <Ionicons name="time-outline" size={16} color={C.primary} />
              </View>
              <View>
                <Text style={styles.historySectionTitle}>Recent History</Text>
                <Text style={styles.historySectionSubtitle}>
                  Your gym check-in and check-out logs
                </Text>
              </View>
            </View>

            <View style={styles.historyHeaderRight}>
              {/* Filter Tabs */}
              <View style={styles.filterPillsGroup}>
                <Pressable
                  onPress={() => setFilterTab("All Logs")}
                  style={[
                    styles.filterTabPill,
                    filterTab === "All Logs" && styles.filterTabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterTabPillText,
                      filterTab === "All Logs" && styles.filterTabPillTextActive,
                    ]}
                  >
                    All Logs
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setFilterTab("This Week")}
                  style={[
                    styles.filterTabPill,
                    filterTab === "This Week" && styles.filterTabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterTabPillText,
                      filterTab === "This Week" && styles.filterTabPillTextActive,
                    ]}
                  >
                    This Week
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* History List Rows */}
          <View style={styles.historyListWrap}>
            {filteredLogs.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: "center" }}>
                <Text style={{ color: C.muted, fontSize: 13 }}>No attendance check-in logs found.</Text>
              </View>
            ) : (
              filteredLogs.map((item, index) => (
                <HistoryRow
                  key={item.id}
                  item={item}
                  isLast={index === filteredLogs.length - 1}
                  showDetailedData={showLogData}
                  C={C}
                  styles={styles}
                />
              ))
            )}
          </View>
        </View>

        {/* ── Enrolled Pass Devices (Read-only overview with Revoke option) ── */}
        {enrolledCredentials.length > 0 ? (
          <View style={styles.historyCardContainer}>
            <View style={styles.historyHeaderRow}>
              <View style={styles.historyHeaderLeft}>
                <View style={styles.historyRedIconWrap}>
                  <Ionicons name="phone-portrait-outline" size={16} color={C.primary} />
                </View>
                <View>
                  <Text style={styles.historySectionTitle}>Enrolled NFC Pass Devices</Text>
                  <Text style={styles.historySectionSubtitle}>
                    Hardware-backed ECDSA P-256 credentials registered to your account
                  </Text>
                </View>
              </View>
            </View>
            <View style={{ gap: 8, marginTop: 8 }}>
              {enrolledCredentials.map((cred: any) => (
                <View
                  key={cred.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "#F2F2F7",
                    borderWidth: 1,
                    borderColor: C.cardBorder,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink, fontWeight: "700", fontSize: 13.5 }}>
                      {cred.device_label}
                    </Text>
                    <Text style={{ color: C.muted, fontSize: 12 }}>
                      {`${String(cred.platform || "").toUpperCase()} • ${String(cred.key_protection_level || "key").toUpperCase()} • Counter: ${cred.last_counter ?? 0} • ${String(cred.status || "").toUpperCase()}`}
                    </Text>
                  </View>
                  {cred.status === "active" && nfcPass?.revokeDevice ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void nfcPass.revokeDevice(cred.id, "Revoked from web dashboard")}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                        backgroundColor: "rgba(255, 59, 48, 0.16)",
                      }}
                    >
                      <Text style={{ color: "#FF3B30", fontWeight: "700", fontSize: 12 }}>Revoke</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* ── Mode A Dynamic Opaque Member QR Modal ── */}
      {nfcPass ? (
        <Modal
          visible={dynamicQrModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setDynamicQrModalOpen(false);
            nfcPass.setAutoRotateQr?.(false);
          }}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              setDynamicQrModalOpen(false);
              nfcPass.setAutoRotateQr?.(false);
            }}
          >
            <Pressable style={styles.modalDialog} onPress={(e) => e.stopPropagation()}>
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderLeft}>
                  <View style={styles.modalCameraIconWrap}>
                    <Ionicons name="qr-code-outline" size={20} color={C.primary} />
                  </View>
                  <View>
                    <Text style={styles.modalTitle}>Dynamic Member QR Pass</Text>
                    <Text style={styles.modalSubtitle}>
                      Single-use opaque code — show to reception staff
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close dynamic QR"
                  style={styles.modalCloseBtn}
                  onPress={() => {
                    setDynamicQrModalOpen(false);
                    nfcPass.setAutoRotateQr?.(false);
                  }}
                >
                  <Ionicons name="close" size={18} color={C.muted} />
                </Pressable>
              </View>

              <View
                style={{
                  backgroundColor: "#FFFFFF",
                  padding: 18,
                  borderRadius: 16,
                  alignSelf: "center",
                  marginVertical: 14,
                }}
              >
                {nfcPass.memberQr?.token ? (
                  <QRCode value={nfcPass.memberQr.token} size={200} backgroundColor="#FFFFFF" color="#000000" />
                ) : (
                  <Text style={{ color: "#1C1C1E", fontSize: 13, padding: 24 }}>
                    {nfcPass.isIssuingQr ? "Issuing single-use QR…" : "Click Refresh to generate QR"}
                  </Text>
                )}
              </View>

              <Text style={{ color: C.green, fontSize: 12.5, fontWeight: "700", textAlign: "center" }}>
                {nfcPass.memberQrSecondsLeft > 0
                  ? `Expires in ${nfcPass.memberQrSecondsLeft}s • Contains zero personal PII`
                  : "Rotating token…"}
              </Text>

              {nfcPass.errorMessage ? (
                <Text style={{ color: "#FF3B30", fontSize: 12, textAlign: "center", marginTop: 8 }}>
                  {nfcPass.errorMessage}
                </Text>
              ) : null}

              <GradientBtn
                onPress={() => void nfcPass.issueMemberQr?.("auto")}
                disabled={Boolean(nfcPass.isIssuingQr)}
                style={{ width: "100%", marginTop: 14 }}
              >
                <Ionicons name="refresh-outline" size={16} color={C.white} />
                <Text style={styles.simulateBtnText}>Refresh Dynamic QR</Text>
              </GradientBtn>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

      {/* ── QR Scanner Modal (Mode B Rotating Session QR / Legacy Daily QR) ── */}
      <QRScannerModal
        visible={qrModalOpen}
        onClose={() => {
          setQrModalOpen(false);
          setScanError(null);
        }}
        onScanToken={handleScanToken}
        isPending={isScanPending}
        isSuccessMessage={toastMessage}
        errorMessage={scanError}
        onClearError={() => setScanError(null)}
        C={C}
        styles={styles}
      />
    </View>
  );
}

// ─── Component Stubs for presentation compatibility ───────────────────────────
export function StatCardView(_props?: any) {
  return null;
}
export function ActionCardView(_props?: any) {
  return null;
}
export function HistoryRowView(_props?: any) {
  return null;
}

// ─── Stylesheet ───────────────────────────────────────────────────────────────
function createStyles(C: MemberPalette, isDark: boolean) {
  const insetBg = isDark ? "rgba(255, 255, 255, 0.05)" : "#F2F2F7";
  const trackBg = isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(0, 0, 0, 0.10)";
  const modalBackdropBg = isDark ? "rgba(0, 0, 0, 0.8)" : "rgba(0, 0, 0, 0.45)";
  const subtleBorder = isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.07)";

  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg,
  },

  // ── Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: C.headerBorder,
    paddingHorizontal: 28,
    paddingVertical: 18,
    gap: 16,
    flexWrap: "wrap",
  },
  headerLeft: {
    flex: 1,
    minWidth: 260,
    gap: 3,
  },
  breadcrumb: {
    fontSize: 10,
    fontWeight: "700",
    color: C.primary,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    color: C.muted,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 8,
    minWidth: 210,
  },
  searchInput: {
    color: C.ink,
    fontSize: 13,
    flex: 1,
    padding: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}),
  },
  kbdBadge: {
    backgroundColor: C.pillBg,
    borderWidth: 1,
    borderColor: C.pillBorder,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  kbdText: {
    color: C.muted,
    fontSize: 10,
    fontWeight: "600",
  },
  datePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  datePillText: {
    color: C.ink,
    fontSize: 13,
    fontWeight: "600",
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellBadgeDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.primary,
    borderWidth: 1.5,
    borderColor: C.headerBg,
  },
  avatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.primaryOrange,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: C.white,
    fontWeight: "800",
    fontSize: 15,
  },

  // ── Scroll Body
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 28,
    gap: 22,
    paddingBottom: 90,
  },

  // ── 4 Metric Cards Row
  metricsRow: {
    flexDirection: "row",
    gap: 16,
    flexWrap: "wrap",
  },
  metricCard: {
    flex: 1,
    minWidth: 210,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 18,
    padding: 18,
    justifyContent: "space-between",
  },
  metricTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  metricTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: C.muted,
  },
  metricIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 30,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -1,
  },
  metricUnit: {
    fontSize: 15,
    fontWeight: "700",
    color: C.ink,
  },
  targetBadge: {
    fontSize: 12,
    fontWeight: "700",
    color: C.green,
    marginLeft: 6,
  },
  metricSubtitle: {
    fontSize: 12,
    color: C.muted,
  },
  metricSecondarySubtitle: {
    fontSize: 11,
    color: C.mutedDark,
    marginTop: 2,
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: trackBg,
    borderRadius: 2,
    marginTop: 12,
    overflow: "hidden",
  },
  progressBarFill: {
    height: 4,
    borderRadius: 2,
  },

  // ── Center QR Card
  qrCardContainer: {
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.25)",
  },
  qrCardGradient: {
    paddingVertical: 44,
    paddingHorizontal: 28,
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  emeraldAura: {
    position: "absolute",
    top: -40,
    width: 320,
    height: 180,
    borderRadius: 160,
    backgroundColor: "rgba(52, 199, 89, 0.08)",
  },
  qrIconGlowBox: {
    width: 78,
    height: 78,
    borderRadius: 20,
    backgroundColor: isDark ? "rgba(0, 0, 0, 0.9)" : C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    position: "relative",
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
  },
  qrCorner: {
    position: "absolute",
    width: 14,
    height: 14,
    borderColor: C.primary,
  },
  qrCornerTL: {
    top: 6,
    left: 6,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  qrCornerTR: {
    top: 6,
    right: 6,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
  },
  qrCornerBL: {
    bottom: 6,
    left: 6,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  qrCornerBR: {
    bottom: 6,
    right: 6,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
  },
  qrCardTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: C.ink,
    textAlign: "center",
    marginBottom: 8,
  },
  qrCardSubtitle: {
    fontSize: 13,
    color: C.muted,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 540,
    marginBottom: 20,
  },
  openQrBtn: {
    minWidth: 210,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
  },
  openQrBtnText: {
    color: C.white,
    fontWeight: "700",
    fontSize: 15,
  },

  // ── History Section
  historyCardContainer: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 22,
    overflow: "hidden",
  },
  historyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: C.cardBorder,
    flexWrap: "wrap",
    gap: 14,
  },
  historyHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  historyRedIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "rgba(233, 30, 99, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  historySectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: C.ink,
  },
  historySectionSubtitle: {
    fontSize: 12,
    color: C.muted,
    marginTop: 2,
  },
  historyHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flexWrap: "wrap",
  },
  filterPillsGroup: {
    flexDirection: "row",
    backgroundColor: insetBg,
    borderRadius: 14,
    padding: 3,
    borderWidth: 1,
    borderColor: C.cardBorder,
  },
  filterTabPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 11,
  },
  filterTabPillActive: {
    backgroundColor: C.card,
  },
  filterTabPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: C.muted,
  },
  filterTabPillTextActive: {
    color: C.ink,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  toggleLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: C.muted,
  },
  toggleTrack: {
    width: 42,
    height: 24,
    borderRadius: 12,
    backgroundColor: trackBg,
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  toggleTrackActive: {
    backgroundColor: C.primary,
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: C.white,
    alignSelf: "flex-start",
  },
  toggleThumbActive: {
    alignSelf: "flex-end",
  },

  // ── History List
  historyListWrap: {
    paddingHorizontal: 8,
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 14,
    gap: 14,
  },
  historyRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: subtleBorder,
  },
  historyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.greenBg,
    borderWidth: 1,
    borderColor: C.greenBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  historyInfoCol: {
    flex: 1,
    gap: 4,
  },
  historyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  historySessionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: C.ink,
  },
  statusBadgeCompleted: {
    backgroundColor: C.greenBg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: C.greenBorder,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: C.green,
    letterSpacing: 0.5,
  },
  historyCheckTimes: {
    fontSize: 12,
    color: C.muted,
  },
  timeHighlight: {
    color: C.ink,
    fontWeight: "600",
  },
  historyRightCol: {
    alignItems: "flex-end",
    gap: 3,
  },
  historyDurationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  historyDurationValue: {
    fontSize: 14,
    fontWeight: "700",
    color: C.green,
  },
  historyDateText: {
    fontSize: 11,
    color: C.muted,
  },
  historyExportBtn: {
    padding: 2,
    marginTop: 2,
  },

  // ── QR Scanner Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: modalBackdropBg,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalDialog: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  modalHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalCameraIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "rgba(233, 30, 99, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(233, 30, 99, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: C.ink,
  },
  modalSubtitle: {
    fontSize: 12,
    color: C.muted,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: insetBg,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Viewport (camera viewfinder stays dark for scan contrast)
  scannerViewport: {
    backgroundColor: "#000000",
    borderRadius: 18,
    height: 230,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: C.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  scannerGridOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000000",
  },
  cornerBracket: {
    position: "absolute",
    width: 32,
    height: 32,
    borderColor: C.primary,
  },
  cbTopLeft: {
    top: 25,
    left: 45,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 6,
  },
  cbTopRight: {
    top: 25,
    right: 45,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 6,
  },
  cbBottomLeft: {
    bottom: 35,
    left: 45,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 6,
  },
  cbBottomRight: {
    bottom: 35,
    right: 45,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 6,
  },
  centerCrosshairs: {
    width: 44,
    height: 44,
    position: "relative",
  },
  crosshairCornerTL: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderColor: "#F2F2F7",
  },
  crosshairCornerTR: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: "#F2F2F7",
  },
  crosshairCornerBL: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 8,
    height: 8,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderColor: "#F2F2F7",
  },
  crosshairCornerBR: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 8,
    height: 8,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderColor: "#F2F2F7",
  },
  laserScanLine: {
    position: "absolute",
    left: 45,
    right: 45,
    height: 3,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  searchingPill: {
    position: "absolute",
    bottom: 12,
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  searchingPillText: {
    color: "#F2F2F7",
    fontSize: 12,
    fontWeight: "500",
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.greenBg,
    borderWidth: 1,
    borderColor: C.greenBorder,
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  successBannerText: {
    color: C.green,
    fontSize: 12,
    fontWeight: "600",
  },
  simulateBtnText: {
    color: C.white,
    fontWeight: "700",
    fontSize: 15,
  },
  scannerControlsRow: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    gap: 8,
    zIndex: 10,
  },
  scannerControlBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  scannerControlBtnActive: {
    backgroundColor: "rgba(233, 30, 99, 0.2)",
    borderColor: C.yellow,
  },
  permissionPromptBox: {
    ...(StyleSheet.absoluteFill as any),
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 5,
  },
  permissionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(233, 30, 99, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  permissionPromptText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 4,
  },
  permissionPromptSubtext: {
    color: "rgba(255, 255, 255, 0.7)",
    fontSize: 11,
    textAlign: "center",
    marginBottom: 14,
  },
  permissionBtn: {
    backgroundColor: C.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  permissionBtnText: {
    color: C.white,
    fontSize: 12,
    fontWeight: "700",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(233, 30, 99, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(233, 30, 99, 0.3)",
    borderRadius: 12,
    padding: 10,
    marginTop: 12,
  },
  errorBannerText: {
    flex: 1,
    color: "#E91E63",
    fontSize: 12,
    fontWeight: "600",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: C.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  retryBtnText: {
    color: C.white,
    fontSize: 11,
    fontWeight: "700",
  },
  manualInputToggle: {
    alignItems: "center",
    marginTop: 12,
  },
  manualInputToggleText: {
    color: C.muted,
    fontSize: 12,
    textDecorationLine: "underline",
  },
  manualInputBox: {
    marginTop: 10,
    gap: 8,
  },
  manualInputField: {
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 10,
    color: C.ink,
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  manualInputSubmitBtn: {
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
  },
  manualInputSubmitText: {
    color: C.ink,
    fontSize: 12,
    fontWeight: "600",
  },
  modalCancelBtn: {
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: C.cardBorder,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  modalCancelBtnText: {
    color: C.ink,
    fontWeight: "600",
    fontSize: 14,
  },
});
}
