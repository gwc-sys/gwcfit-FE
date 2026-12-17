import { Ionicons } from "@expo/vector-icons";
import type * as React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { formatMembershipExpiryDate } from "../../../../utils/membershipExpiry";
import { Pressable } from "../../components/NativePressable";
import { getMobileSemanticPalette, type MobileSemanticPalette } from "../../theme/theme";
import type { useMemberPlanActivationScreenPresentation } from "../../../../screens/member/MemberPlanActivationScreen";

export function MemberPlanActivationScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberPlanActivationScreenPresentation> | any;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = createStyles(palette);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const {
    isPendingApproval,
    title,
    description,
    expiryDateIso,
    disabledModules = [],
    isCheckingStatus,
    statusMessage,
    onCheckActivation,
    onSignOut,
    isSigningOut,
    MembershipContent,
  } = model.props;

  const formattedExpiry = expiryDateIso
    ? typeof formatMembershipExpiryDate === "function"
      ? formatMembershipExpiryDate(expiryDateIso)
      : expiryDateIso
    : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.lockHeader}>
        <View style={styles.lockTopRow}>
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed-outline" size={14} color="#FF3B30" />
            <Text style={styles.lockBadgeText}>
              {isPendingApproval ? "PENDING PAYMENT & APPROVAL" : "MEMBERSHIP ACTIVATION ONLY"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign Out"
            disabled={Boolean(isSigningOut)}
            onPress={onSignOut}
            style={styles.signOutBtn}
          >
            <Ionicons name="log-out-outline" size={15} color={palette.textSecondary} />
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>

        <Text style={styles.lockTitle}>{title}</Text>
        <Text style={styles.lockSubtitle}>
          {formattedExpiry ? `Expired on ${formattedExpiry}. ${description}` : description}
        </Text>

        {/* Disabled App Modules Strip */}
        <View style={styles.disabledRow}>
          {disabledModules.map((item: { key: string; label: string; icon: string }) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={`${item.label} disabled until membership is reactivated`}
              accessibilityState={{ disabled: true }}
              disabled
              style={styles.disabledChip}
            >
              <Ionicons name="lock-closed" size={11} color={palette.textTertiary} />
              <Text style={styles.disabledChipText}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check Activation Status"
            disabled={Boolean(isCheckingStatus)}
            onPress={onCheckActivation}
            style={styles.refreshBtn}
          >
            {isCheckingStatus ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />
            )}
            <Text style={styles.refreshBtnText}>
              {isCheckingStatus ? "Checking Status..." : "Check Activation Status"}
            </Text>
          </Pressable>
        </View>

        {statusMessage ? (
          <View style={styles.noticeBox}>
            <Ionicons name="information-circle-outline" size={15} color="#007AFF" />
            <Text style={styles.noticeText}>{statusMessage}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.membershipContainer}>
        {typeof MembershipContent === "function" ? <MembershipContent /> : null}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: p.background,
    },
    lockHeader: {
      backgroundColor: p.surface,
      borderBottomWidth: 1,
      borderBottomColor: "rgba(255, 59, 48, 0.32)",
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 14,
      gap: 8,
    },
    lockTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    lockBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(255, 59, 48, 0.14)",
      borderColor: "rgba(255, 59, 48, 0.35)",
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    lockBadgeText: {
      color: "#FF3B30",
      fontSize: 10.5,
      fontWeight: "800",
      letterSpacing: 0.5,
    },
    signOutBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: p.surfaceInset,
    },
    signOutText: {
      color: p.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    lockTitle: {
      color: p.textPrimary,
      fontSize: 18,
      fontWeight: "800",
      letterSpacing: -0.3,
    },
    lockSubtitle: {
      color: p.textSecondary,
      fontSize: 12.5,
      lineHeight: 17,
    },
    disabledRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 2,
    },
    disabledChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      opacity: 0.65,
    },
    disabledChipText: {
      color: p.textTertiary,
      fontSize: 11,
      fontWeight: "600",
    },
    actionsRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 2,
    },
    refreshBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: "#E91E63",
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    refreshBtnText: {
      color: "#FFFFFF",
      fontSize: 12.5,
      fontWeight: "700",
    },
    noticeBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    noticeText: {
      color: "#007AFF",
      fontSize: 11.5,
      fontWeight: "600",
      flex: 1,
    },
    membershipContainer: {
      flex: 1,
    },
  });
