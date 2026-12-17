import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import type * as React from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import QRCode from "react-native-qrcode-svg";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";
import { NoticeBanner } from "../../components/NoticeBanner";
import { getApiErrorMessage } from "../../../../services/api/client";
import type { useMemberAttendanceScreenPresentation } from "../../../../screens/member/MemberAttendanceScreen";
import type { MemberAttendance } from "../../../../types/member";

export {
  StatCardView,
  ActionCardView,
  HistoryRowView,
} from "../../../web/pages/member/MemberAttendanceScreen";

function getInitials(name?: string | null, fallback = "GR"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function formatPassDate(value?: string | null): string {
  if (!value) return "No Expiry";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

function formatSessionTime(value?: string | null, fallback = "--:--"): string {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function formatSessionDuration(
  checkIn?: string | null,
  checkOut?: string | null,
): string | null {
  if (!checkIn || !checkOut) return null;
  const startMs = new Date(checkIn).getTime();
  const endMs = new Date(checkOut).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null;
  }
  const mins = Math.max(1, Math.round((endMs - startMs) / 60_000));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return hours > 0 ? `${hours}h ${rem}m` : `${rem}m`;
}

function formatMethodBadge(method?: string | null, source?: string | null): string {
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
      return "Self";
    default:
      if (source === "nfc") return "NFC Tap";
      if (source === "qr_code") return "QR";
      return "Manual";
  }
}

export function MemberAttendanceScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberAttendanceScreenPresentation> | any;
}): React.ReactNode {
  const { width = 390, height = 844, fontScale = 1 } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberAttendanceStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;

  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<"all" | "week">("all");
  const [scannerModalOpen, setScannerModalOpen] = useState(false);
  const [dynamicQrModalOpen, setDynamicQrModalOpen] = useState(false);
  const [devicesExpanded, setDevicesExpanded] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"front" | "back">("back");
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [accessDeniedAlert, setAccessDeniedAlert] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const [localCamPerm, requestLocalCamPerm] = useCameraPermissions();

  const isModelValid = model != null && typeof model === "object" && "kind" in model;
  const props = (isModelValid ? model.props : {}) as any;
  const query = props.query;
  const data = props.data ?? query?.data;
  const profile = props.profile;
  const membership = props.membership;
  const user = props.user;
  const unreadNotifications = props.unreadNotifications ?? [];
  const navigation = props.navigation;
  const checkIn = props.checkIn;
  const checkOut = props.checkOut;
  const scanMutation = props.scanMutation;
  const nfcPass = props.nfcPass;

  const cameraPermission = props.cameraPermission ?? localCamPerm;
  const requestCameraPermission = props.requestCameraPermission ?? requestLocalCamPerm;

  const scanAnim = useRef(
    Animated?.Value
      ? new Animated.Value(0)
      : ({ interpolate: () => 24, setValue: () => {} } as any),
  ).current;

  const isScannerActive = isModelValid && (scannerModalOpen || isCardFlipped);

  useEffect(() => {
    if (!isModelValid) return;
    if (isScannerActive && Animated?.timing && Animated?.loop) {
      setScanned(false);
      setScanError(null);
      setAccessDeniedAlert(null);
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim as any, {
            toValue: 1,
            duration: 1800,
            easing: Easing?.inOut?.(Easing?.ease) ?? undefined,
            useNativeDriver: false,
          }),
          Animated.timing(scanAnim as any, {
            toValue: 0,
            duration: 1800,
            easing: Easing?.inOut?.(Easing?.ease) ?? undefined,
            useNativeDriver: false,
          }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    } else {
      (scanAnim as any)?.setValue?.(0);
      setTorchEnabled(false);
      setAccessDeniedAlert(null);
    }
  }, [isModelValid, isScannerActive]);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const scanLineTop = typeof scanAnim?.interpolate === "function"
    ? scanAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [24, 218],
      })
    : 24;

  const inlineScanLineTop = typeof scanAnim?.interpolate === "function"
    ? scanAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [18, 178],
      })
    : 18;

  const memberName =
    profile?.member_name ?? user?.full_name ?? "Member";
  const firstName = memberName.trim().split(/\s+/)[0] || "MEMBER";
  const userInitials = getInitials(memberName, "MB");
  const unreadCount = Array.isArray(unreadNotifications)
    ? unreadNotifications.length
    : 0;

  const rawGymName =
    membership?.gym_name ??
    profile?.gym_name ??
    props.gymName ??
    user?.gym_name ??
    "PulseFit Workspace";
  const shortGymName = rawGymName.replace(/\s+Moshi$/i, "").trim() || "PulseFit Workspace";
  const gymPassHeader = `${shortGymName.toUpperCase()} PASS`;

  const rawCode =
    profile?.member_code ??
    membership?.membership_uuid?.slice(0, 12)?.toUpperCase() ??
    (profile?.id ? `MBR-${String(profile.id).slice(0, 8).toUpperCase()}` : "MBR-PENDING");
  const memberCodeDisplay = rawCode.startsWith("#")
    ? rawCode
    : `#${rawCode}`;

  const isMembershipActive =
    (membership?.status ?? profile?.membership_status ?? "active")
      .toLowerCase()
      .includes("active");

  const rawPlanName =
    membership?.membership_plan_name ??
    profile?.membership_plan_name ??
    (isMembershipActive ? "Standard Membership" : "No Active Plan");
  const durationDays = membership?.plan_duration_days;
  const planDisplay = durationDays
    ? rawPlanName.includes("(")
      ? rawPlanName
      : `${rawPlanName} (${durationDays}d)`
    : rawPlanName;

  const validUntilDisplay = formatPassDate(membership?.expiry_date);

  // 4 Attendance Metrics
  const todayVisits = data?.today_visit_count ?? 0;
  const dailyLimit = data?.daily_visit_limit ?? 1;
  const monthlyPercent = Math.round(data?.attendance_percentage ?? 0);
  const historyList: MemberAttendance[] = Array.isArray(data?.history)
    ? data.history
    : [];
  const streakDays = data?.streak_days ?? (data?.monthly_attendance_count ? 1 : 0);
  const missedDays = data?.missed_days ?? 0;
  const filteredHistory =
    historyFilter === "week"
      ? historyList.filter(
          (record) =>
            Date.now() - new Date(record.check_in_at).getTime() <= 604_800_000,
        )
      : historyList;

  const homeGymId =
    props.homeGymId ??
    profile?.gym_uuid ??
    profile?.gym_id ??
    membership?.gym_uuid ??
    membership?.gym_id ??
    user?.gym_id ??
    undefined;

  const isPending = Boolean(scanMutation?.isPending || checkIn?.isPending || checkOut?.isPending);

  const processScanToken = (rawData: string) => {
    setScanError(null);
    setAccessDeniedAlert(null);

    let token = rawData.trim();
    let scannedGymId: string | undefined;
    let scannedBranchId: string | undefined;

    try {
      if (token.startsWith("{") && token.endsWith("}")) {
        const parsed = JSON.parse(token);
        token = parsed.token || parsed.jwt || parsed.qr || token;
        scannedGymId = parsed.gym_id || parsed.gymId || parsed.gym || parsed.gym_uuid || parsed.gymUuid || undefined;
        scannedBranchId = parsed.branch_id || parsed.branchId || parsed.branch || undefined;
      } else if (
        token.includes("gym_id=") ||
        token.includes("gymId=") ||
        token.includes("gym_uuid=") ||
        token.includes("gymUuid=") ||
        token.includes("token=") ||
        token.includes("branch_id=")
      ) {
        const queryString = token.includes("?") ? token.split("?")[1] : token;
        const params = new URLSearchParams(queryString);
        if (params.get("token")) token = params.get("token")!;
        scannedGymId = params.get("gym_id") || params.get("gymId") || params.get("gym_uuid") || params.get("gymUuid") || undefined;
        scannedBranchId = params.get("branch_id") || params.get("branchId") || undefined;
      }
    } catch {
      // Keep raw token string
    }

    // Home Gym Validation Mismatch Check
    const targetGymId = scannedGymId || scannedBranchId;
    if (
      targetGymId &&
      homeGymId &&
      String(targetGymId).trim().toLowerCase() !== String(homeGymId).trim().toLowerCase()
    ) {
      // Mismatched / Foreign Gym: Reject immediately, pause playback & alert user
      setScanned(true);
      setAccessDeniedAlert({
        title: "Access Denied: Unrecognized Gym QR",
        message:
          "This QR code belongs to another gym location. Attendance check-in is restricted to your registered home gym.",
      });
      return;
    }

    // Authorized Check-In: Submit to attendanceApi.scanDailyQr
    if (scanMutation?.mutate) {
      scanMutation.mutate(token, {
        onSuccess: (record: any) => {
          const isCheckout = Boolean(record?.check_out_at);
          setToastMessage(
            isCheckout
              ? "Attendance marked • Checked out successfully!"
              : "Attendance marked • Checked in successfully!",
          );
          void query?.refetch?.();
          setTimeout(() => {
            setScannerModalOpen(false);
            setIsCardFlipped(false);
            setToastMessage(null);
            setScanned(false);
          }, 1600);
        },
        onError: (err: any) => {
          const errCode = String(
            err?.response?.headers?.["x-attendance-error-code"] ||
              err?.response?.data?.error?.code ||
              ""
          ).toUpperCase();
          const msg = getApiErrorMessage(err) || "Failed to validate gym attendance QR code.";
          if (errCode === "ALREADY_CHECKED_IN" || errCode === "CHECKOUT_TOO_EARLY") {
            const popupMessage = msg.toLowerCase().includes("already checked in")
              ? msg
              : `You are already checked in! ${msg} This QR code remains active for other members.`;
            setScanned(true);
            setAccessDeniedAlert({
              title: "Already Checked In",
              message: popupMessage,
            });
            Alert.alert("Already Checked In", popupMessage, [
              {
                text: "OK",
                onPress: () => {
                  setAccessDeniedAlert(null);
                  setScannerModalOpen(false);
                  setIsCardFlipped(false);
                  setScanned(false);
                },
              },
            ]);
            return;
          }
          setScanError(msg);
          setScanned(false);
        },
      });
    }
  };

  const handleBarcodeScanned = (result: any) => {
    if (scanned || isPending) return;
    const rawData = (result?.data || "").trim();
    if (!rawData) return;
    setScanned(true);
    processScanToken(rawData);
  };

  const handleFlipPassCard = () => {
    setIsCardFlipped((prev) => {
      const next = !prev;
      setScanned(false);
      setScanError(null);
      setAccessDeniedAlert(null);
      if (next) {
        if (!cameraPermission?.granted && cameraPermission?.canAskAgain !== false) {
          void requestCameraPermission?.();
        }
      } else {
        setTorchEnabled(false);
      }
      return next;
    });
  };

  const handleOpenScannerModal = () => {
    setScanned(false);
    setScanError(null);
    setAccessDeniedAlert(null);
    if (!cameraPermission?.granted && cameraPermission?.canAskAgain !== false) {
      void requestCameraPermission?.();
    }
    setScannerModalOpen(true);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.contentContainer,
          {
            paddingHorizontal: vp.horizontalPadding,
            paddingBottom: vp.safeBottomPadding + 84,
            gap: vp.gridGap + 2,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(query?.isRefetching)}
            onRefresh={() => query?.refetch?.()}
            tintColor={palette.accent}
          />
        }
      >
        {/* Top Header Row */}
        <View style={styles.topHeaderRow}>
          <View style={styles.topHeaderBrand}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "tinted", shape: "circle", interactive: true }
                : {})}
              style={{ borderRadius: 999 }}
            >
              <View
                style={[
                  styles.brandLogoBadge,
                  GlassSurface !== View && { backgroundColor: "transparent", borderWidth: 0 },
                ]}
              >
                <Image
                  source={require("../../../../../assets/images/pulsefit-logo.png")}
                  style={styles.brandLogoImage}
                  resizeMode="contain"
                  accessibilityLabel="PulseFit logo"
                />
              </View>
            </GlassSurface>
            <Text style={styles.topKicker} numberOfLines={1}>
              TURNSTILE ACCESS & ATTENDANCE
            </Text>
          </View>
          <View style={styles.topHeaderActions}>
            <GlassSurface
              {...(GlassSurface !== View
                ? { variant: "regular", shape: "circle", interactive: true }
                : {})}
              style={{ borderRadius: 999 }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                onPress={() => navigation?.navigate?.("MemberNotifications")}
                style={styles.bellButton}
              >
                <Ionicons name="notifications-outline" size={20} color={palette.textPrimary} />
                {unreadCount > 0 ? <View style={styles.bellBadgeDot} /> : null}
              </Pressable>
            </GlassSurface>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Member Profile"
              onPress={() => navigation?.navigate?.("MemberProfileHome")}
              style={styles.avatarCircle}
            >
              <Text style={styles.avatarInitials}>{userInitials}</Text>
            </Pressable>
          </View>
        </View>

        <View
          style={[
            styles.headerDivider,
            { marginHorizontal: -vp.horizontalPadding },
          ]}
        />

        {/* Hero Row */}
        <View style={styles.heroRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.heroKicker} numberOfLines={1}>
              {gymPassHeader}
            </Text>
            <Text
              style={[styles.heroTitle, { fontSize: vp.heroTitleSize }]}
              numberOfLines={1}
            >
              Gym Access
            </Text>
          </View>
          <View style={styles.nodeOnlineRow}>
            {isCardFlipped ? <View style={styles.nodeOnlineDot} /> : null}
            <Text style={styles.nodeOnlineText}>Node Online</Text>
          </View>
        </View>

        {/* Flippable Pass Card (Front: Member Pass, Back: Live QR Scanner) */}
        {!isCardFlipped ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tap pass card to flip to QR scanner"
            onPress={handleFlipPassCard}
          >
            <LinearGradient
              colors={["#000000", "#E91E63", "#000000"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.passCardFront}
            >
              {/* Top Row */}
              <View style={styles.passTopRow}>
                <View style={styles.passBrandLeft}>
                  <View style={styles.passPinkCircle}>
                    <Text style={styles.passPinkCircleLetter}>P</Text>
                  </View>
                  <View style={styles.passTitleBlock}>
                    <Text style={styles.passGymTitle}>{gymPassHeader}</Text>
                    <Text style={styles.passMemberCode}>{memberCodeDisplay}</Text>
                  </View>
                </View>

                <View style={styles.passActiveBadge}>
                  <Text style={styles.passActiveBadgeText}>
                    {isMembershipActive ? "ACTIVE" : "INACTIVE"}
                  </Text>
                </View>
              </View>

              {/* Middle 3-Column Row */}
              <View style={styles.passMetaRow}>
                <View style={styles.passMetaCol}>
                  <Text style={styles.passMetaLabel}>MEMBER</Text>
                  <Text style={styles.passMetaValueWhite} numberOfLines={1}>
                    {memberName}
                  </Text>
                </View>

                <View style={styles.passMetaCol}>
                  <Text style={styles.passMetaLabel}>PLAN</Text>
                  <Text style={styles.passMetaValuePink} numberOfLines={1}>
                    {planDisplay}
                  </Text>
                </View>

                <View style={styles.passMetaColRight}>
                  <Text style={styles.passMetaLabel}>VALID UNTIL</Text>
                  <Text style={styles.passMetaValueWhite} numberOfLines={1}>
                    {validUntilDisplay}
                  </Text>
                </View>
              </View>

              <View style={styles.passDivider} />

              {/* Bottom Row */}
              <View style={styles.passBottomRow}>
                <View style={styles.passNfcRow}>
                  <Ionicons
                    name={nfcPass?.isNfcArmed ? "wifi-outline" : "qr-code-outline"}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.passNfcText}>
                    {nfcPass?.isNfcArmed
                      ? `NFC Armed • ${nfcPass.nfcArmSecondsLeft}s`
                      : nfcPass?.canEnrollNfcOnThisPhone && nfcPass?.isCurrentPhoneEnrolled
                        ? "NFC & Dynamic QR • Ready"
                        : "Daily QR Pass • Ready"}
                  </Text>
                </View>

                <View style={styles.passFlipActionRow}>
                  <Ionicons name="refresh" size={13} color="#FFFFFF" />
                  <Text style={styles.passFlipActionText}>Tap to flip</Text>
                </View>
              </View>
            </LinearGradient>
          </Pressable>
        ) : (
          <View style={styles.passCardBack}>
            <View style={styles.inlineScannerHeader}>
              <Text style={styles.presentTurnstileTitle}>Scan Gym QR Code</Text>
              <View style={styles.inlineScannerControls}>
                {cameraPermission?.granted ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Toggle card scanner flashlight"
                      onPress={() => setTorchEnabled((t) => !t)}
                      style={[
                        styles.inlineScannerIconBtn,
                        torchEnabled && styles.inlineScannerIconBtnActive,
                      ]}
                    >
                      <Ionicons
                        name={torchEnabled ? "flash" : "flash-outline"}
                        size={16}
                        color={torchEnabled ? "#E91E63" : palette.textPrimary}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Switch card scanner camera"
                      onPress={() => setCameraFacing((f) => (f === "back" ? "front" : "back"))}
                      style={styles.inlineScannerIconBtn}
                    >
                      <Ionicons name="camera-reverse-outline" size={17} color={palette.textPrimary} />
                    </Pressable>
                  </>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Expand QR scanner to full screen"
                  onPress={handleOpenScannerModal}
                  style={styles.inlineScannerIconBtn}
                >
                  <Ionicons name="expand-outline" size={16} color={palette.textPrimary} />
                </Pressable>
              </View>
            </View>

            <View style={styles.inlineScannerFrameBox}>
              {cameraPermission?.granted && !scannerModalOpen ? (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing={cameraFacing}
                  enableTorch={torchEnabled}
                  barcodeScannerSettings={{
                    barcodeTypes: ["qr"],
                  }}
                  onBarcodeScanned={scanned || isPending ? undefined : handleBarcodeScanned}
                />
              ) : !cameraPermission?.granted ? (
                <View style={styles.scannerNoCameraView}>
                  <Ionicons name="camera-outline" size={28} color="#E91E63" />
                  <Text style={styles.scannerNoCameraTitle}>Camera Access Required</Text>
                  <Text style={styles.scannerNoCameraSub}>
                    Enable camera to scan gym door QR codes
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Enable Camera"
                    onPress={() => void requestCameraPermission?.()}
                    style={styles.scannerEnableCamBtn}
                  >
                    <Text style={styles.scannerEnableCamBtnText}>Enable Camera</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={[styles.cornerBracket, styles.cornerTopLeft]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerTopRight]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerBottomLeft]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerBottomRight]} pointerEvents="none" />

              {cameraPermission?.granted && !scannerModalOpen ? (
                <Animated.View
                  style={[styles.inlineScannerLaserLine, { top: inlineScanLineTop }]}
                  pointerEvents="none"
                />
              ) : null}

              <Text style={styles.inlineScannerAlignText} pointerEvents="none">
                {isPending
                  ? "Validating QR code..."
                  : scanned
                    ? "QR Code Detected!"
                    : "Align Daily QR in Frame"}
              </Text>
            </View>

            {accessDeniedAlert && !scannerModalOpen ? (
              <View style={styles.inlineAlertBanner}>
                <Ionicons name="shield-outline" size={18} color="#FF3B30" />
                <View style={styles.accessDeniedContent}>
                  <Text style={styles.accessDeniedTitle}>{accessDeniedAlert.title}</Text>
                  <Text style={styles.inlineAlertMessage}>{accessDeniedAlert.message}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Try Again"
                  onPress={() => {
                    setAccessDeniedAlert(null);
                    setScanned(false);
                  }}
                  style={styles.accessDeniedRetryBtn}
                >
                  <Text style={styles.accessDeniedRetryText}>Try Again</Text>
                </Pressable>
              </View>
            ) : null}

            {toastMessage && !scannerModalOpen ? (
              <View style={styles.inlineToastSuccess}>
                <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                <Text style={styles.scannerToastSuccessText}>{toastMessage}</Text>
              </View>
            ) : null}

            {scanError && !scannerModalOpen ? (
              <View style={styles.inlineToastError}>
                <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                <Text style={styles.scannerToastErrorText}>{scanError}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry QR Scan"
                  onPress={() => {
                    setScanError(null);
                    setScanned(false);
                  }}
                  style={styles.scannerRetryBtn}
                >
                  <Text style={styles.scannerRetryBtnText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tap card again to flip back"
              onPress={handleFlipPassCard}
              style={styles.flipBackButton}
            >
              <Ionicons name="refresh" size={14} color={palette.accent} />
              <Text style={styles.flipBackHint}>Tap to flip back</Text>
            </Pressable>
          </View>
        )}

        {/* Full-Width Open QR Scanner Button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open QR Scanner for Gym Check-In"
          onPress={handleOpenScannerModal}
          style={styles.openScannerButton}
        >
          <Ionicons name="qr-code-outline" size={18} color="#FFFFFF" />
          <Text style={styles.openScannerButtonText}>
            Open QR Scanner for Gym Check-In
          </Text>
        </Pressable>

        {/* Hybrid NFC + Mode A Dynamic Member QR Controls (gracefully omitted if controller did not supply nfcPass) */}
        {nfcPass ? (
          <View style={styles.passControlsCard}>
            <View style={styles.passControlsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show My Dynamic QR Pass"
                disabled={Boolean(nfcPass.isIssuingQr)}
                onPress={() => {
                  setDynamicQrModalOpen(true);
                  nfcPass.setAutoRotateQr?.(true);
                  void nfcPass.issueMemberQr?.("auto")?.catch?.(() => undefined);
                }}
                style={styles.secondaryPassBtn}
              >
                <Ionicons name="qr-code-outline" size={16} color={palette.accent} />
                <Text style={styles.secondaryPassBtnText}>
                  {nfcPass.isIssuingQr ? "Issuing QR…" : "Show Dynamic QR"}
                </Text>
              </Pressable>

              {nfcPass.capabilities?.canPresentNfcHce ? (
                nfcPass.isCurrentPhoneEnrolled ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={nfcPass.isNfcArmed ? "Disarm NFC Pass" : "Ready to Tap NFC Pass"}
                    onPress={() => {
                      if (nfcPass.isNfcArmed) {
                        void nfcPass.disarmNfcPass?.();
                      } else {
                        void nfcPass.armNfcPass?.(90_000);
                      }
                    }}
                    style={[
                      styles.secondaryPassBtn,
                      nfcPass.isNfcArmed ? styles.nfcArmedBtn : styles.nfcReadyBtn,
                    ]}
                  >
                    <Ionicons
                      name={nfcPass.isNfcArmed ? "stop-circle-outline" : "wifi-outline"}
                      size={16}
                      color="#FFFFFF"
                    />
                    <Text style={styles.nfcArmedBtnText}>
                      {nfcPass.isNfcArmed
                        ? `Stop Tap (${nfcPass.nfcArmSecondsLeft}s)`
                        : "Ready to Tap"}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Enroll This Phone for NFC Tap"
                    disabled={Boolean(nfcPass.isEnrolling)}
                    onPress={() => void nfcPass.enrollThisDevice?.()}
                    style={[styles.secondaryPassBtn, styles.nfcReadyBtn]}
                  >
                    <Ionicons name="key-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.nfcArmedBtnText}>
                      {nfcPass.isEnrolling ? "Enrolling…" : "Enroll NFC Pass"}
                    </Text>
                  </Pressable>
                )
              ) : nfcPass.capabilities?.presenterBlockReason === "NFC_DISABLED" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Enable NFC in Settings"
                  onPress={() => void nfcPass.openNfcSettings?.()}
                  style={styles.secondaryPassBtn}
                >
                  <Ionicons name="settings-outline" size={16} color="#007AFF" />
                  <Text style={[styles.secondaryPassBtnText, { color: "#007AFF" }]}>
                    Enable NFC
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.capabilityNoteRow}>
              <Ionicons
                name={
                  nfcPass.capabilities?.canPresentNfcHce
                    ? "shield-checkmark-outline"
                    : "information-circle-outline"
                }
                size={14}
                color={
                  nfcPass.capabilities?.canPresentNfcHce ? "#34C759" : palette.textSecondary
                }
              />
              <Text style={styles.capabilityNoteText}>
                {nfcPass.capabilities?.presenterStatusText ||
                  "Dynamic 45-second single-use QR pass is active."}
              </Text>
            </View>

            {nfcPass.statusMessage ? (
              <NoticeBanner message={nfcPass.statusMessage} tone="success" />
            ) : null}
            {nfcPass.errorMessage ? (
              <NoticeBanner message={nfcPass.errorMessage} tone="error" />
            ) : null}

            {(nfcPass.credentials?.length ?? 0) > 0 ? (
              <View style={styles.devicesSection}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle enrolled pass devices"
                  onPress={() => setDevicesExpanded((prev) => !prev)}
                  style={styles.devicesHeaderRow}
                >
                  <Text style={styles.devicesHeaderText}>
                    {`Enrolled Pass Devices (${nfcPass.credentials.filter((c: any) => c.status === "active").length} active)`}
                  </Text>
                  <Ionicons
                    name={devicesExpanded ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={palette.textSecondary}
                  />
                </Pressable>
                {devicesExpanded
                  ? nfcPass.credentials.map((cred: any) => {
                      const isActive = cred.status === "active";
                      return (
                        <View key={cred.id} style={styles.deviceItemRow}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.deviceItemTitle} numberOfLines={1}>
                              {cred.device_label}
                            </Text>
                            <Text style={styles.deviceItemMeta} numberOfLines={1}>
                              {`${String(cred.platform || "").toUpperCase()} • ${String(cred.key_protection_level || "key").toUpperCase()} • ${cred.status.toUpperCase()}`}
                            </Text>
                          </View>
                          {isActive ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Revoke ${cred.device_label}`}
                              disabled={Boolean(nfcPass.isRevoking)}
                              onPress={() => {
                                Alert.alert(
                                  "Revoke Device Pass",
                                  `Revoke NFC pass key on "${cred.device_label}"? You will need to re-enroll to use NFC tap on that device.`,
                                  [
                                    { text: "Cancel", style: "cancel" },
                                    {
                                      text: "Revoke",
                                      style: "destructive",
                                      onPress: () =>
                                        void nfcPass.revokeDevice?.(cred.id, "Revoked by member"),
                                    },
                                  ],
                                );
                              }}
                              style={styles.revokeDeviceBtn}
                            >
                              <Text style={styles.revokeDeviceBtnText}>Revoke</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })
                  : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.visitRuleHint}>
          {`Checkout opens 30 minutes after check-in • Up to ${dailyLimit} visit${dailyLimit === 1 ? "" : "s"}/day`}
        </Text>

        {toastMessage && !scannerModalOpen && !isCardFlipped ? (
          <NoticeBanner message={toastMessage} tone="success" />
        ) : null}

        {props.error ? (
          <NoticeBanner message={getApiErrorMessage(props.error)} tone="error" />
        ) : null}

        {/* 4 Attendance Metric Tiles Row */}
        <View style={styles.statsQuadRow}>
          <View style={[styles.statQuadTile, fontScale > 1.15 && styles.statQuadTileLargeText]}>
            <Text style={styles.statQuadLabel}>TODAY</Text>
            <Text style={[styles.statQuadValue, { color: "#E91E63" }]}>
              {`${todayVisits}/${dailyLimit}`}
            </Text>
          </View>

          <View style={[styles.statQuadTile, fontScale > 1.15 && styles.statQuadTileLargeText]}>
            <Text style={styles.statQuadLabel}>THIS MONTH</Text>
            <Text style={[styles.statQuadValue, { color: "#34C759" }]}>
              {`${monthlyPercent}%`}
            </Text>
          </View>

          <View style={[styles.statQuadTile, fontScale > 1.15 && styles.statQuadTileLargeText]}>
            <Text style={styles.statQuadLabel}>STREAK</Text>
            <Text style={[styles.statQuadValue, { color: "#E91E63" }]}>
              {`${streakDays} Day${streakDays === 1 ? "" : "s"}`}
            </Text>
          </View>

          <View style={[styles.statQuadTile, fontScale > 1.15 && styles.statQuadTileLargeText]}>
            <Text style={styles.statQuadLabel}>MISSED</Text>
            <Text style={[styles.statQuadValue, { color: palette.textPrimary }]}>
              {`${missedDays} Day${missedDays === 1 ? "" : "s"}`}
            </Text>
          </View>
        </View>

        {/* RECENT CHECK-INS Card (with All Logs | This Week filter pills & session duration matching Web UI) */}
        <View style={styles.recentCheckinsCard}>
          <View style={styles.recentHeaderRow}>
            <Text style={styles.recentHeaderTitle}>RECENT CHECK-INS</Text>
            <View style={styles.historyFilterGroup} accessibilityRole="tablist">
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="All Logs"
                accessibilityState={{ selected: historyFilter === "all" }}
                hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
                onPress={() => setHistoryFilter("all")}
                style={[
                  styles.historyFilterPill,
                  historyFilter === "all" && styles.historyFilterPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.historyFilterText,
                    historyFilter === "all" && styles.historyFilterTextActive,
                  ]}
                >
                  All Logs
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="This Week"
                accessibilityState={{ selected: historyFilter === "week" }}
                hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
                onPress={() => setHistoryFilter("week")}
                style={[
                  styles.historyFilterPill,
                  historyFilter === "week" && styles.historyFilterPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.historyFilterText,
                    historyFilter === "week" && styles.historyFilterTextActive,
                  ]}
                >
                  This Week
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.recentList}>
            {filteredHistory.length === 0 ? (
              <View style={styles.recentEmptyBox}>
                <Ionicons name="time-outline" size={24} color={palette.textSecondary} />
                <Text style={styles.recentEmptyText}>
                  {historyFilter === "week" && historyList.length > 0
                    ? "No check-ins recorded in the last 7 days."
                    : "No recent check-in sessions recorded. Scan your gym's daily QR code to check in."}
                </Text>
              </View>
            ) : (
              filteredHistory.slice(0, 8).map((record, index) => {
                const inTime = formatSessionTime(record.check_in_at, "--:--");
                const outTime = record.check_out_at
                  ? formatSessionTime(record.check_out_at, "--:--")
                  : "Active";
                const duration = formatSessionDuration(
                  record.check_in_at,
                  record.check_out_at,
                );
                const sessionGym = record.gym_name
                  ? record.gym_name.replace(/\s+Moshi$/i, "")
                  : shortGymName;
                const methodLabel = formatMethodBadge(record.verification_method, record.source);
                const rowIcon =
                  record.source === "nfc"
                    ? "wifi-outline"
                    : record.source === "qr_code"
                      ? "qr-code-outline"
                      : "log-in-outline";

                return (
                  <View
                    key={record.attendance_uuid}
                    style={styles.recentSessionRow}
                  >
                    <View style={styles.recentDoorIconBox}>
                      <Ionicons name={rowIcon} size={18} color={record.source === "nfc" ? "#007AFF" : "#34C759"} />
                    </View>
                    <View style={styles.recentSessionInfo}>
                      <Text style={styles.recentSessionTitle} numberOfLines={1}>
                        {`${sessionGym} • Session #${filteredHistory.length - index}`}
                      </Text>
                      <Text style={styles.recentSessionSub} numberOfLines={1}>
                        {`${methodLabel} • In: ${inTime} • Out: ${outTime}${duration ? ` • ${duration}` : ""}`}
                      </Text>
                    </View>
                    <View style={styles.recentCompletedPill}>
                      <Text style={styles.recentCompletedPillText}>
                        {record.check_out_at ? "Completed" : "Checked In"}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* Full-Screen QR Scanner Overlay Modal (Matches Reference Image) */}
      <Modal
        visible={scannerModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setScannerModalOpen(false)}
      >
        <View style={styles.scannerOverlayContainer}>
          {/* Top Floating Controls Bar */}
          <SafeAreaView edges={["top"]} style={styles.scannerTopNav}>
            <View style={styles.scannerTopActions}>
              {cameraPermission?.granted ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Toggle Flashlight"
                    onPress={() => setTorchEnabled((t) => !t)}
                    style={[styles.scannerHeaderIconBtn, torchEnabled && styles.scannerHeaderIconBtnActive]}
                  >
                    <Ionicons
                      name={torchEnabled ? "flash" : "flash-outline"}
                      size={18}
                      color={torchEnabled ? "#E91E63" : "#FFFFFF"}
                    />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Switch Camera"
                    onPress={() => setCameraFacing((f) => (f === "back" ? "front" : "back"))}
                    style={styles.scannerHeaderIconBtn}
                  >
                    <Ionicons name="camera-reverse-outline" size={20} color="#FFFFFF" />
                  </Pressable>
                </>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close QR Scanner"
              onPress={() => setScannerModalOpen(false)}
              style={styles.scannerClosePill}
            >
              <Text style={styles.scannerClosePillText}>Close ×</Text>
            </Pressable>
          </SafeAreaView>

          {/* Central Viewfinder Area */}
          <View style={styles.scannerCenterArea}>
            <View style={styles.scannerFrameBox}>
              {/* Live Camera Stream if permission granted */}
              {cameraPermission?.granted ? (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing={cameraFacing}
                  enableTorch={torchEnabled}
                  barcodeScannerSettings={{
                    barcodeTypes: ["qr"],
                  }}
                  onBarcodeScanned={scanned || isPending ? undefined : handleBarcodeScanned}
                />
              ) : (
                <View style={styles.scannerNoCameraView}>
                  <Ionicons name="camera-outline" size={32} color="#E91E63" />
                  <Text style={styles.scannerNoCameraTitle}>Camera Access Required</Text>
                  <Text style={styles.scannerNoCameraSub}>
                    Enable camera to scan gym door QR codes
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Enable Camera"
                    onPress={() => void requestCameraPermission?.()}
                    style={styles.scannerEnableCamBtn}
                  >
                    <Text style={styles.scannerEnableCamBtnText}>Enable Camera</Text>
                  </Pressable>
                </View>
              )}

              {/* 4 Corner Brackets in Pink/Crimson */}
              <View style={[styles.cornerBracket, styles.cornerTopLeft]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerTopRight]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerBottomLeft]} pointerEvents="none" />
              <View style={[styles.cornerBracket, styles.cornerBottomRight]} pointerEvents="none" />

              {/* Animated Laser Scanning Line */}
              <Animated.View style={[styles.scannerLaserLine, { top: scanLineTop }]} pointerEvents="none" />

              {/* Bottom Frame Prompt */}
              <Text style={styles.scannerAlignText} pointerEvents="none">
                {isPending
                  ? "Validating QR code..."
                  : scanned
                    ? "QR Code Detected!"
                    : "Align Daily QR in Frame"}
              </Text>
            </View>

            {/* Access Denied Alert (Mismatched / Foreign Gym) */}
            {accessDeniedAlert ? (
              <View style={styles.accessDeniedBanner}>
                <Ionicons name="shield-outline" size={20} color="#E91E63" />
                <View style={styles.accessDeniedContent}>
                  <Text style={styles.accessDeniedTitle}>{accessDeniedAlert.title}</Text>
                  <Text style={styles.accessDeniedMessage}>{accessDeniedAlert.message}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Try Again"
                  onPress={() => {
                    setAccessDeniedAlert(null);
                    setScanned(false);
                  }}
                  style={styles.accessDeniedRetryBtn}
                >
                  <Text style={styles.accessDeniedRetryText}>Try Again</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Success Toast */}
            {toastMessage ? (
              <View style={styles.scannerToastSuccess}>
                <Ionicons name="checkmark-circle" size={18} color="#34C759" />
                <Text style={styles.scannerToastSuccessText}>{toastMessage}</Text>
              </View>
            ) : null}

            {/* Error Toast */}
            {scanError ? (
              <View style={styles.scannerToastError}>
                <Ionicons name="alert-circle" size={18} color="#E91E63" />
                <Text style={styles.scannerToastErrorText}>{scanError}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry QR Scan"
                  onPress={() => {
                    setScanError(null);
                    setScanned(false);
                  }}
                  style={styles.scannerRetryBtn}
                >
                  <Text style={styles.scannerRetryBtnText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Bottom Floating Cancel Button (Matches Clean Overlay Spec) */}
          <SafeAreaView edges={["bottom"]} style={styles.scannerBottomContainer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel Scanner"
              onPress={() => setScannerModalOpen(false)}
              style={styles.scannerBottomCancelBtn}
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
              <Text style={styles.scannerBottomCancelText}>Cancel</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Mode A Dynamic Single-Use Member QR Modal (45s rotating opaque token, zero PII) */}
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
          <View style={styles.dynamicQrBackdrop}>
            <View accessibilityViewIsModal style={styles.dynamicQrSheet}>
              <View style={styles.dynamicQrHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dynamicQrTitle}>Dynamic Check-In QR</Text>
                  <Text style={styles.dynamicQrSub}>
                    Show this single-use code to reception to check in or out.
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close dynamic QR modal"
                  onPress={() => {
                    setDynamicQrModalOpen(false);
                    nfcPass.setAutoRotateQr?.(false);
                  }}
                  style={styles.dynamicQrCloseBtn}
                >
                  <Ionicons name="close" size={18} color={palette.textPrimary} />
                </Pressable>
              </View>

              <View style={styles.dynamicQrBox}>
                {nfcPass.memberQr?.token ? (
                  <QRCode
                    value={nfcPass.memberQr.token}
                    size={208}
                    backgroundColor="#FFFFFF"
                    color="#000000"
                  />
                ) : (
                  <Text style={{ color: "#1C1C1E", fontSize: 13, fontWeight: "600", padding: 24 }}>
                    {nfcPass.isIssuingQr ? "Generating opaque token…" : "Tap Refresh to generate QR"}
                  </Text>
                )}
              </View>

              <View style={styles.dynamicQrTimerPill}>
                <Ionicons name="shield-checkmark-outline" size={14} color="#34C759" />
                <Text style={styles.dynamicQrTimerText}>
                  {nfcPass.memberQrSecondsLeft > 0
                    ? `Expires in ${nfcPass.memberQrSecondsLeft}s • Single-use`
                    : "Rotating code…"}
                </Text>
              </View>

              <Text style={styles.dynamicQrPrivacyNote}>
                Contains zero personal details — verified server-side at scan time.
              </Text>

              <View style={styles.passControlsRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh dynamic QR code"
                  disabled={Boolean(nfcPass.isIssuingQr)}
                  onPress={() => void nfcPass.issueMemberQr?.("auto")}
                  style={styles.secondaryPassBtn}
                >
                  <Ionicons name="refresh-outline" size={16} color={palette.accent} />
                  <Text style={styles.secondaryPassBtnText}>Refresh Code</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Done viewing dynamic QR"
                  onPress={() => {
                    setDynamicQrModalOpen(false);
                    nfcPass.setAutoRotateQr?.(false);
                  }}
                  style={[styles.secondaryPassBtn, styles.nfcReadyBtn]}
                >
                  <Text style={styles.nfcArmedBtnText}>Done</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const cachedAttendanceStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberAttendanceStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedAttendanceStyles[key]) {
    cachedAttendanceStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedAttendanceStyles[key]!;
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: p.background,
  },
  scroll: {
    flex: 1,
    backgroundColor: p.background,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 112,
    gap: 14,
  },
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  topHeaderBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  brandLogoBadge: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "rgba(233, 30, 99, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(233, 30, 99, 0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandLogoImage: {
    width: 28,
    height: 28,
  },
  topKicker: {
    color: p.accent,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
    flexShrink: 1,
    paddingRight: 8,
  },
  topHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bellButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellBadgeDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: p.accent,
    borderWidth: 1.5,
    borderColor: p.background,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: p.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: p.border,
  },
  avatarInitials: {
    color: p.white,
    fontSize: 14,
    fontWeight: "700",
  },
  headerDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: p.hairline,
    marginHorizontal: -16,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginTop: 2,
  },
  heroKicker: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  heroTitle: {
    color: p.textPrimary,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.7,
  },
  nodeOnlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 6,
  },
  nodeOnlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: p.success,
  },
  nodeOnlineText: {
    color: p.success,
    fontSize: 13,
    fontWeight: "700",
  },
  passCardFront: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    padding: 20,
    gap: 20,
    minHeight: 214,
    justifyContent: "space-between",
  },
  passTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  passBrandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  passPinkCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#E91E63",
    alignItems: "center",
    justifyContent: "center",
  },
  passPinkCircleLetter: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  passTitleBlock: {
    gap: 2,
    flex: 1,
    minWidth: 0,
  },
  passGymTitle: {
    color: "#FFFFFF",
    fontSize: 16.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  passMemberCode: {
    flexShrink: 1,
    color: "rgba(255,255,255,0.82)",
    fontSize: 11.5,
    fontWeight: "600",
  },
  passActiveBadge: {
    backgroundColor: "rgba(52, 199, 89, 0.18)",
    borderColor: "rgba(52, 199, 89, 0.48)",
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  passActiveBadgeText: {
    color: "#34C759",
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  passMetaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  passMetaCol: {
    flex: 1,
    gap: 4,
  },
  passMetaColRight: {
    alignItems: "flex-start",
    gap: 4,
  },
  passMetaLabel: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  passMetaValueWhite: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  passMetaValuePink: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  passDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  passBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  passNfcRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  passNfcText: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 12,
    fontWeight: "500",
  },
  passFlipActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  passFlipActionText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  passCardBack: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  inlineScannerHeader: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inlineScannerControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  inlineScannerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineScannerIconBtnActive: {
    backgroundColor: "rgba(233, 30, 99, 0.16)",
    borderColor: "rgba(233, 30, 99, 0.4)",
  },
  inlineScannerFrameBox: {
    width: "100%",
    height: 210,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(233, 30, 99, 0.55)",
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  inlineScannerLaserLine: {
    position: "absolute",
    left: 16,
    right: 16,
    height: 2,
    backgroundColor: "#E91E63",
  },
  inlineScannerAlignText: {
    position: "absolute",
    bottom: 12,
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
  },
  inlineAlertBanner: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 59, 48, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.38)",
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  inlineAlertMessage: {
    color: p.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  inlineToastSuccess: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.38)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineToastError: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 59, 48, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.38)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  flipBackButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: p.surfaceInset,
  },
  presentTurnstileTitle: {
    color: p.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  flipBackHint: {
    color: p.textSecondary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  openScannerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: p.accent,
    borderRadius: 16,
    minHeight: 52,
    paddingVertical: 14,
  },
  openScannerButtonText: {
    color: p.white,
    fontSize: 15,
    fontWeight: "700",
  },
  visitRuleHint: {
    color: p.textSecondary,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17,
    marginTop: -6,
  },
  historyFilterGroup: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.surfaceInset,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 2,
    gap: 2,
  },
  historyFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    minHeight: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  historyFilterPillActive: {
    backgroundColor: p.accent,
  },
  historyFilterText: {
    color: p.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  historyFilterTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  statsQuadRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statQuadTile: {
    flexGrow: 1,
    flexBasis: 140,
    minWidth: 0,
    backgroundColor: p.surface,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  statQuadTileLargeText: {
    flexBasis: "100%",
  },
  statQuadLabel: {
    color: p.textSecondary,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  statQuadValue: {
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  recentCheckinsCard: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    gap: 14,
  },
  recentHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recentHeaderTitle: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  autoSyncedLabel: {
    color: p.textTertiary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  recentList: {
    gap: 10,
  },
  recentSessionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.surfaceInset,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.hairline,
    padding: 13,
    gap: 12,
  },
  recentDoorIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: p.successSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  recentSessionInfo: {
    flex: 1,
    gap: 3,
  },
  recentSessionTitle: {
    color: p.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
  },
  recentSessionSub: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  recentCompletedPill: {
    backgroundColor: p.successSoft,
    borderColor: p.successBorder,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  recentCompletedPillText: {
    color: p.success,
    fontSize: 11,
    fontWeight: "700",
  },
  scannerOverlayContainer: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.96)",
    justifyContent: "space-between",
  },
  scannerTopNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    zIndex: 10,
  },
  scannerTopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  scannerHeaderIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  scannerHeaderIconBtnActive: {
    backgroundColor: "rgba(233, 30, 99, 0.28)",
  },
  scannerClosePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  scannerClosePillText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  scannerCenterArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scannerFrameBox: {
    width: 248,
    height: 258,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: "rgba(233, 30, 99, 0.55)",
    backgroundColor: "rgba(0, 0, 0, 0.28)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
  },
  scannerNoCameraView: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 8,
  },
  scannerNoCameraTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
    marginTop: 6,
    textAlign: "center",
  },
  scannerNoCameraSub: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    textAlign: "center",
  },
  scannerEnableCamBtn: {
    backgroundColor: "#E91E63",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 8,
  },
  scannerEnableCamBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  cornerBracket: {
    position: "absolute",
    width: 24,
    height: 24,
    borderColor: "#E91E63",
  },
  cornerTopLeft: {
    top: 14,
    left: 14,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  cornerTopRight: {
    top: 14,
    right: 14,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
  },
  cornerBottomLeft: {
    bottom: 14,
    left: 14,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  cornerBottomRight: {
    bottom: 14,
    right: 14,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
  },
  scannerLaserLine: {
    width: "100%",
    height: 2,
    backgroundColor: "#E91E63",
  },
  scannerAlignText: {
    position: "absolute",
    bottom: 20,
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
  },
  scannerToastSuccess: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(52, 199, 89, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.4)",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 20,
  },
  scannerToastSuccessText: {
    color: "#34C759",
    fontSize: 13,
    fontWeight: "700",
  },
  scannerToastError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 59, 48, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.4)",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 20,
  },
  scannerToastErrorText: {
    color: "#FF3B30",
    fontSize: 12.5,
    fontWeight: "600",
    flex: 1,
  },
  scannerRetryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#E91E63",
    borderRadius: 8,
  },
  scannerRetryBtnText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  accessDeniedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 59, 48, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.42)",
    borderRadius: 16,
    padding: 12,
    marginHorizontal: 20,
    marginTop: 16,
    gap: 10,
  },
  accessDeniedContent: {
    flex: 1,
    gap: 3,
  },
  accessDeniedTitle: {
    color: "#FF3B30",
    fontSize: 13,
    fontWeight: "800",
  },
  accessDeniedMessage: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 11.5,
    lineHeight: 16,
  },
  accessDeniedRetryBtn: {
    backgroundColor: "#E91E63",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  accessDeniedRetryText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  scannerBottomContainer: {
    alignItems: "center",
    paddingBottom: 24,
  },
  scannerBottomCancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 999,
  },
  scannerBottomCancelText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  recentEmptyBox: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  recentEmptyText: {
    color: p.textSecondary,
    fontSize: 13.5,
    fontWeight: "500",
    textAlign: "center",
  },
  passControlsCard: {
    backgroundColor: p.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: p.border,
    padding: 12,
    gap: 10,
  },
  passControlsRow: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryPassBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: p.surfaceInset,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  secondaryPassBtnText: {
    color: p.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  nfcReadyBtn: {
    backgroundColor: "#E91E63",
    borderColor: "#E91E63",
  },
  nfcArmedBtn: {
    backgroundColor: "#34C759",
    borderColor: "#34C759",
  },
  nfcArmedBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  capabilityNoteRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  capabilityNoteText: {
    flex: 1,
    color: p.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  devicesSection: {
    borderTopWidth: 1,
    borderTopColor: p.border,
    paddingTop: 8,
    gap: 8,
  },
  devicesHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 32,
  },
  devicesHeaderText: {
    color: p.textPrimary,
    fontSize: 12.5,
    fontWeight: "700",
  },
  deviceItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: p.surfaceInset,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  deviceItemTitle: {
    color: p.textPrimary,
    fontSize: 12.5,
    fontWeight: "700",
  },
  deviceItemMeta: {
    color: p.textSecondary,
    fontSize: 11,
  },
  revokeDeviceBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255, 59, 48, 0.14)",
  },
  revokeDeviceBtnText: {
    color: "#FF3B30",
    fontSize: 11.5,
    fontWeight: "700",
  },
  dynamicQrBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.78)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  dynamicQrSheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: p.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: p.border,
    padding: 20,
    gap: 14,
    alignItems: "center",
  },
  dynamicQrHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    width: "100%",
    gap: 10,
  },
  dynamicQrTitle: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  dynamicQrSub: {
    color: p.textSecondary,
    fontSize: 12.5,
    marginTop: 2,
  },
  dynamicQrCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.surfaceInset,
    alignItems: "center",
    justifyContent: "center",
  },
  dynamicQrBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dynamicQrTimerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  dynamicQrTimerText: {
    color: "#34C759",
    fontSize: 12,
    fontWeight: "700",
  },
  dynamicQrPrivacyNote: {
    color: p.textSecondary,
    fontSize: 11.5,
    textAlign: "center",
  },
  });
