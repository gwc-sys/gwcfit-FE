import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import type * as React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { formatMembershipExpiryDate } from "../../../../utils/membershipExpiry";
import type { useMemberPlanActivationScreenPresentation } from "../../../../screens/member/MemberPlanActivationScreen";

export function MemberPlanActivationScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberPlanActivationScreenPresentation> | any;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const styles = useMemo(() => createStyles(isDark), [isDark]);
  const mutedIconColor = isDark ? "#F2F2F7" : "rgba(0, 0, 0, 0.65)";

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
    <View style={styles.root}>
      <View style={styles.banner}>
        <View style={styles.bannerTop}>
          <View style={styles.badge}>
            <Ionicons name="lock-closed-outline" size={14} color="#FF3B30" />
            <Text style={styles.badgeText}>
              {isPendingApproval ? "PENDING PAYMENT & APPROVAL" : "MEMBERSHIP ACTIVATION ONLY"}
            </Text>
          </View>
          <View style={styles.bannerActions}>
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
                {isCheckingStatus ? "Checking..." : "Check Activation Status"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign Out"
              disabled={Boolean(isSigningOut)}
              onPress={onSignOut}
              style={styles.signOutBtn}
            >
              <Ionicons name="log-out-outline" size={15} color={mutedIconColor} />
              <Text style={styles.signOutText}>Sign Out</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>
          {formattedExpiry ? `Expired on ${formattedExpiry}. ${description}` : description}
        </Text>

        <View style={styles.disabledRow}>
          {disabledModules.map((item: { key: string; label: string }) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={`${item.label} disabled until membership is reactivated`}
              accessibilityState={{ disabled: true }}
              disabled
              style={styles.disabledChip}
            >
              <Ionicons name="lock-closed" size={12} color={mutedIconColor} />
              <Text style={styles.disabledChipText}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {statusMessage ? (
          <View style={styles.noticeBox}>
            <Ionicons name="information-circle-outline" size={15} color="#007AFF" />
            <Text style={styles.noticeText}>{statusMessage}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        {typeof MembershipContent === "function" ? <MembershipContent /> : null}
      </View>
    </View>
  );
}

function createStyles(isDark: boolean) {
  const bg = isDark ? "#000000" : "#F2F2F7";
  const surface = isDark ? "#1C1C1E" : "#FFFFFF";
  const inset = isDark ? "#000000" : "#F2F2F7";
  const textPrimary = isDark ? "#FFFFFF" : "#000000";
  const textSecondary = isDark ? "rgba(255, 255, 255, 0.72)" : "rgba(0, 0, 0, 0.65)";
  const border = isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(0, 0, 0, 0.10)";

  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: bg,
  },
  banner: {
    backgroundColor: surface,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? "rgba(255, 59, 48, 0.35)" : "rgba(255, 59, 48, 0.25)",
    paddingHorizontal: 24,
    paddingVertical: 18,
    gap: 10,
  },
  bannerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: isDark ? "rgba(255, 59, 48, 0.16)" : "rgba(255, 59, 48, 0.10)",
    borderColor: isDark ? "rgba(255, 59, 48, 0.38)" : "rgba(255, 59, 48, 0.28)",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: {
    color: "#FF3B30",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  bannerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#E91E63",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  refreshBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: inset,
    borderWidth: 1,
    borderColor: border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  signOutText: {
    color: textPrimary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  title: {
    color: textPrimary,
    fontSize: 22,
    fontWeight: "800",
  },
  subtitle: {
    color: textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  disabledRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  disabledChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: inset,
    borderWidth: 1,
    borderColor: border,
    opacity: 0.72,
  },
  disabledChipText: {
    color: textSecondary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: isDark ? "rgba(0, 122, 255, 0.14)" : "rgba(0, 122, 255, 0.10)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: {
    color: "#007AFF",
    fontSize: 12.5,
    fontWeight: "600",
    flex: 1,
  },
  body: {
    flex: 1,
  },
});
}
