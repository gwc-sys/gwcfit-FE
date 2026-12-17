import { Ionicons } from "@expo/vector-icons";
import type * as React from "react";
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import type {
  MobilePermissionStates,
  MobilePermissionStatus,
} from "../../../utils/mobilePermissions";
import { useAppTheme } from "../../../theme/AppThemeProvider";
import {
  getMobileSemanticPalette,
  type MobileSemanticPalette,
} from "../theme/theme";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

export type PermissionsOnboardingModalProps = {
  visible: boolean;
  statuses?: MobilePermissionStates | null;
  isRequesting?: boolean;
  healthPlatformLabel?: string;
  onRequestMotion?: () => void;
  onRequestHealth?: () => void;
  onRequestLocation?: () => void;
  onRequestNotifications?: () => void;
  onRequestCamera?: () => void;
  onAllowAll?: () => void;
  onDismiss?: () => void;
  onOpenSettings?: () => void;
  onOpenHealthSettings?: () => void;
};

type PermissionRowItem = {
  key: "motion" | "health" | "location" | "notifications" | "camera";
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  accentColor: string;
  tintBg: string;
  status: MobilePermissionStatus;
  allowLabel: string;
  onAllow?: () => void;
};

const modalStyleCache = new Map<boolean, ReturnType<typeof createModalStyles>>();

function getModalStyles(isDark: boolean) {
  let cached = modalStyleCache.get(isDark);
  if (!cached) {
    cached = createModalStyles(getMobileSemanticPalette(isDark));
    modalStyleCache.set(isDark, cached);
  }
  return cached;
}

export function PermissionsOnboardingModal({
  visible,
  statuses,
  isRequesting = false,
  healthPlatformLabel,
  onRequestMotion,
  onRequestHealth,
  onRequestLocation,
  onRequestNotifications,
  onRequestCamera,
  onAllowAll,
  onDismiss,
  onOpenSettings,
  onOpenHealthSettings,
}: PermissionsOnboardingModalProps): React.ReactElement | null {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const styles = getModalStyles(isDark);
  const GlassSurface =
    typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;

  if (!visible) return null;

  const isAndroid = Platform?.OS === "android";
  const resolvedHealthLabel =
    healthPlatformLabel ??
    (isAndroid ? "Android Health Connect" : "Apple Health (HealthKit)");

  const resolved: MobilePermissionStates = {
    motion: statuses?.motion ?? "undetermined",
    health: statuses?.health ?? "unavailable",
    location: statuses?.location ?? "unavailable",
    notifications: statuses?.notifications ?? "undetermined",
    camera: statuses?.camera ?? "undetermined",
  };

  const rows: PermissionRowItem[] = [
    {
      key: "motion",
      title: isAndroid
        ? "Physical Activity · Motion & Step Sensor"
        : "Motion & Step Sensor",
      description: isAndroid
        ? "Android Physical Activity & step counter for real daily steps, distance, and active kcal."
        : "iPhone Core Motion & Fitness sensor for real daily steps, distance, and active kcal.",
      icon: "footsteps-outline",
      accentColor: "#E91E63",
      tintBg: "rgba(233, 30, 99, 0.14)",
      status: resolved.motion,
      allowLabel: "Allow Motion Sensor",
      onAllow: onRequestMotion,
    },
    ...(resolved.health && (resolved.health !== "unavailable" || Boolean(onOpenHealthSettings))
      ? [
          {
            key: "health" as const,
            title: resolvedHealthLabel,
            description: isAndroid
              ? "Sync steps, distance, and workouts from Android Health Connect even while closed."
              : "Read authorized Apple Health steps, walking/running distance, and active energy.",
            icon: "heart-outline" as const,
            accentColor: "#E91E63",
            tintBg: "rgba(233, 30, 99, 0.14)",
            status: resolved.health,
            allowLabel: "Allow Health Data",
            onAllow:
              resolved.health === "unavailable"
                ? (onOpenHealthSettings ?? onRequestHealth)
                : onRequestHealth,
          },
        ]
      : []),
    ...(resolved.location && resolved.location !== "unavailable"
      ? [
          {
            key: "location" as const,
            title: "Location (Outdoor Workouts)",
            description:
              "Measures outdoor walking, running, and cycling distance using GPS only while active.",
            icon: "location-outline" as const,
            accentColor: "#007AFF",
            tintBg: "rgba(0, 122, 255, 0.14)",
            status: resolved.location,
            allowLabel: "Allow Location",
            onAllow: onRequestLocation,
          },
        ]
      : []),
    {
      key: "notifications",
      title: "Notifications",
      description:
        "Daily goal achievements, workout reminders, membership expiry, and gym alerts.",
      icon: "notifications-outline",
      accentColor: "#007AFF",
      tintBg: "rgba(0, 122, 255, 0.14)",
      status: resolved.notifications,
      allowLabel: "Allow Notifications",
      onAllow: onRequestNotifications,
    },
    {
      key: "camera",
      title: "Camera (QR Pass & Coach)",
      description:
        "Scan gym attendance QR codes and use camera-assisted workout tracking.",
      icon: "camera-outline",
      accentColor: "#34C759",
      tintBg: "rgba(52, 199, 89, 0.14)",
      status: resolved.camera,
      allowLabel: "Allow Camera",
      onAllow: onRequestCamera,
    },
  ];

  const allGranted = rows
    .filter((r) => r.status !== "unavailable")
    .every((r) => r.status === "granted");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheetCard}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetScrollContent}
          >
            <View style={styles.headerBlock}>
              <GlassSurface
                {...(GlassSurface !== View
                  ? { variant: "tinted", shape: "circle" }
                  : {})}
                style={styles.heroIconWrap}
              >
                <Ionicons name="shield-checkmark-outline" size={26} color="#E91E63" />
              </GlassSurface>
              <Text style={styles.sheetTitle}>Allow PulseFit Access</Text>
              <Text style={styles.sheetSubtitle}>
                Review why each permission is requested. You can change or revoke
                any permission anytime in Health &amp; Activity settings.
              </Text>
            </View>

            <View style={styles.rowsGroup}>
              {rows.map((item) => {
                const isGranted = item.status === "granted";
                const isDenied = item.status === "denied";
                const isUnavailable = item.status === "unavailable";

                return (
                  <View key={item.key} style={styles.permRow}>
                    <View
                      style={[
                        styles.permIconCircle,
                        { backgroundColor: item.tintBg },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={19}
                        color={item.accentColor}
                      />
                    </View>
                    <View style={styles.permCopy}>
                      <Text style={styles.permTitle}>{item.title}</Text>
                      <Text style={styles.permDesc}>{item.description}</Text>
                    </View>

                    {isGranted ? (
                      <View
                        accessibilityLabel={`${item.title} allowed`}
                        style={styles.allowedBadge}
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={15}
                          color="#34C759"
                        />
                        <Text style={styles.allowedBadgeText}>Allowed</Text>
                      </View>
                    ) : isUnavailable ? (
                      item.key === "health" && onOpenHealthSettings ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${resolvedHealthLabel}`}
                          onPress={onOpenHealthSettings}
                          style={styles.settingsBtn}
                        >
                          <Text style={styles.settingsBtnText}>Open</Text>
                        </Pressable>
                      ) : (
                        <View style={styles.unavailableBadge}>
                          <Text style={styles.unavailableText}>N/A</Text>
                        </View>
                      )
                    ) : isDenied ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Open Settings for ${item.title}`}
                        onPress={onOpenSettings ?? item.onAllow}
                        style={styles.settingsBtn}
                      >
                        <Text style={styles.settingsBtnText}>Settings</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={item.allowLabel}
                        disabled={isRequesting}
                        onPress={item.onAllow}
                        style={[
                          styles.allowRowBtn,
                          { borderColor: item.accentColor },
                        ]}
                      >
                        <Text
                          style={[
                            styles.allowRowBtnText,
                            { color: item.accentColor },
                          ]}
                        >
                          Allow
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>

            <View style={styles.footerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  allGranted ? "Continue to Summary" : "Allow All Permissions"
                }
                disabled={isRequesting}
                onPress={allGranted ? onDismiss : onAllowAll}
                style={[
                  styles.primaryCta,
                  isRequesting && styles.primaryCtaDisabled,
                ]}
              >
                <Text style={styles.primaryCtaText}>
                  {isRequesting
                    ? "Requesting Permissions..."
                    : allGranted
                      ? "Start Tracking"
                      : "Allow All & Start"}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip Permissions For Now"
                onPress={onDismiss}
                style={styles.secondaryCta}
              >
                <Text style={styles.secondaryCtaText}>
                  {allGranted ? "Close" : "Not Now"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function createModalStyles(p: MobileSemanticPalette) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.56)",
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingVertical: 24,
    },
    sheetCard: {
      width: "100%",
      maxWidth: 420,
      maxHeight: "90%",
      backgroundColor: p.surface,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 20,
    },
    sheetScrollContent: {
      gap: 16,
    },
    headerBlock: {
      alignItems: "center",
      gap: 8,
    },
    heroIconWrap: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: "rgba(233, 30, 99, 0.14)",
      alignItems: "center",
      justifyContent: "center",
    },
    sheetTitle: {
      color: p.textPrimary,
      fontSize: 21,
      fontWeight: "700",
      letterSpacing: -0.4,
      textAlign: "center",
    },
    sheetSubtitle: {
      color: p.textSecondary,
      fontSize: 13.5,
      lineHeight: 19,
      textAlign: "center",
    },
    rowsGroup: {
      gap: 10,
    },
    permRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      backgroundColor: p.surfaceInset,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.hairline,
      padding: 12,
    },
    permIconCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
    },
    permCopy: {
      flex: 1,
      gap: 2,
    },
    permTitle: {
      color: p.textPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
    permDesc: {
      color: p.textSecondary,
      fontSize: 12,
      lineHeight: 16,
    },
    allowRowBtn: {
      minHeight: 36,
      minWidth: 66,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 1,
      backgroundColor: p.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    allowRowBtnText: {
      fontSize: 12.5,
      fontWeight: "700",
    },
    settingsBtn: {
      minHeight: 36,
      paddingHorizontal: 10,
      borderRadius: 999,
      backgroundColor: "rgba(0, 122, 255, 0.14)",
      alignItems: "center",
      justifyContent: "center",
    },
    settingsBtnText: {
      color: "#007AFF",
      fontSize: 12,
      fontWeight: "700",
    },
    allowedBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: "rgba(52, 199, 89, 0.14)",
    },
    allowedBadgeText: {
      color: "#34C759",
      fontSize: 11.5,
      fontWeight: "700",
    },
    unavailableBadge: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: p.surface,
    },
    unavailableText: {
      color: p.textTertiary,
      fontSize: 11,
      fontWeight: "600",
    },
    footerActions: {
      gap: 8,
      marginTop: 2,
    },
    primaryCta: {
      minHeight: 48,
      borderRadius: 14,
      backgroundColor: "#E91E63",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
    },
    primaryCtaDisabled: {
      opacity: 0.65,
    },
    primaryCtaText: {
      color: "#FFFFFF",
      fontSize: 15,
      fontWeight: "700",
    },
    secondaryCta: {
      minHeight: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryCtaText: {
      color: p.textSecondary,
      fontSize: 14,
      fontWeight: "600",
    },
  });
}
