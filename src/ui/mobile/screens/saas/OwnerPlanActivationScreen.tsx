import { Ionicons } from "@expo/vector-icons";
import type * as React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { formatCurrency } from "../../../../utils/formatters";
import { formatMembershipExpiryDate } from "../../../../utils/membershipExpiry";
import { Pressable } from "../../components/NativePressable";
import { getMobileSemanticPalette, type MobileSemanticPalette } from "../../theme/theme";
import type { useOwnerPlanActivationScreenPresentation } from "../../../../screens/saas/OwnerPlanActivationScreen";
import type { PlatformPlan } from "../../../../types/saas";

function formatPlanPrice(plan: PlatformPlan): string {
  if (plan.price_cents == null) return "Custom";
  if (typeof formatCurrency === "function") {
    return formatCurrency(plan.price_cents, plan.currency || "INR");
  }
  const sym = (plan.currency || "INR").toUpperCase() === "INR" ? "₹" : "$";
  return `${sym}${Math.round(plan.price_cents / 100).toLocaleString("en-US")}`;
}

export function OwnerPlanActivationScreenView({
  model,
}: {
  model: ReturnType<typeof useOwnerPlanActivationScreenPresentation> | any;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = createStyles(palette);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const {
    user,
    gym,
    subscription,
    plans = [],
    isLoading,
    isRefreshing,
    onRefresh,
    title,
    description,
    expiryDateIso,
    disabledModules = [],
    selectedPlanId,
    setSelectedPlanId,
    paymentReference,
    setPaymentReference,
    note,
    setNote,
    notice,
    isSubmitting,
    onSubmitRenewal,
    isCheckingStatus,
    onCheckActivation,
    isSigningOut,
    onSignOut,
  } = model.props;

  const gymName = gym?.name || user?.gym_name || "Your Gym";
  const rawExpiry = subscription?.current_period_ends_at || expiryDateIso;
  const formattedExpiry = rawExpiry
    ? typeof formatMembershipExpiryDate === "function"
      ? formatMembershipExpiryDate(String(rawExpiry).slice(0, 10))
      : String(rawExpiry).slice(0, 10)
    : "Expired";
  const pendingRenewal = subscription?.pending_renewal_request ?? null;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(isRefreshing)}
            onRefresh={onRefresh}
            tintColor="#E91E63"
          />
        }
      >
        {/* Top Bar */}
        <View style={styles.topRow}>
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed-outline" size={14} color="#FF3B30" />
            <Text style={styles.lockBadgeText}>PLAN ACTIVATION ONLY</Text>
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

        {/* Expired Hero Card */}
        <View style={styles.heroCard}>
          <Text style={styles.kicker}>{gymName.toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{title}</Text>
          <Text style={styles.heroSubtitle}>{description}</Text>

          <View style={styles.summaryRow}>
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Current Plan</Text>
              <Text style={styles.summaryValue} numberOfLines={1}>
                {subscription?.plan_name || "No Active Plan"}
              </Text>
            </View>
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Expired On</Text>
              <Text style={[styles.summaryValue, { color: "#FF3B30" }]} numberOfLines={1}>
                {formattedExpiry}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check Activation Status"
            disabled={Boolean(isCheckingStatus)}
            onPress={onCheckActivation}
            style={styles.checkBtn}
          >
            {isCheckingStatus ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
            )}
            <Text style={styles.checkBtnText}>
              {isCheckingStatus ? "Checking Activation..." : "Check Activation Status"}
            </Text>
          </Pressable>
        </View>

        {/* Disabled Gym Owner Modules */}
        <View style={styles.card}>
          <Text style={styles.sectionKicker}>DISABLED UNTIL REACTIVATED</Text>
          <View style={styles.disabledGrid}>
            {disabledModules.map((item: { key: string; label: string }) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} disabled until platform plan is reactivated`}
                accessibilityState={{ disabled: true }}
                disabled
                style={styles.disabledChip}
              >
                <Ionicons name="lock-closed" size={12} color={palette.textTertiary} />
                <Text style={styles.disabledChipText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Pending Renewal Status */}
        {pendingRenewal ? (
          <View style={styles.pendingCard}>
            <View style={styles.pendingHeader}>
              <Ionicons name="time-outline" size={16} color="#007AFF" />
              <Text style={styles.pendingTitle}>Renewal Request Submitted</Text>
            </View>
            <Text style={styles.pendingBody}>
              {`Request ${pendingRenewal.ticket_id} for ${pendingRenewal.plan_name} is awaiting platform verification. Once approved, all disabled modules will unlock automatically.`}
            </Text>
          </View>
        ) : null}

        {/* Choose Plan & Submit Renewal Request */}
        <View style={styles.card}>
          <Text style={styles.sectionKicker}>REACTIVATE OR RESUBSCRIBE PLAN</Text>
          {isLoading ? (
            <ActivityIndicator color="#E91E63" size="small" />
          ) : plans.length === 0 ? (
            <Text style={styles.emptyText}>
              Contact PulseFit platform support to reactivate your gym subscription.
            </Text>
          ) : (
            <View style={styles.planList}>
              {plans.map((plan: PlatformPlan) => {
                const selected = selectedPlanId === plan.id;
                return (
                  <Pressable
                    key={plan.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Select ${plan.name} plan`}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedPlanId?.(plan.id)}
                    style={[styles.planItem, selected && styles.planItemSelected]}
                  >
                    <View style={styles.planItemTop}>
                      <Text style={styles.planName}>{plan.name}</Text>
                      <Text style={[styles.planPrice, selected && { color: "#E91E63" }]}>
                        {`${formatPlanPrice(plan)}/${plan.billing_period || "month"}`}
                      </Text>
                    </View>
                    {plan.description ? (
                      <Text style={styles.planDesc} numberOfLines={2}>
                        {plan.description}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          <TextInput
            accessibilityLabel="Payment Reference"
            value={paymentReference}
            onChangeText={setPaymentReference}
            placeholder="Payment / UTR reference (optional)"
            placeholderTextColor={palette.textTertiary}
            style={styles.input}
          />
          <TextInput
            accessibilityLabel="Renewal Note"
            value={note}
            onChangeText={setNote}
            placeholder="Add billing note for PulseFit admin (optional)"
            placeholderTextColor={palette.textTertiary}
            style={styles.input}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Submit Renewal Request"
            disabled={Boolean(isSubmitting) || !selectedPlanId}
            onPress={onSubmitRenewal}
            style={[
              styles.submitBtn,
              (!selectedPlanId || isSubmitting) && { opacity: 0.6 },
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
            )}
            <Text style={styles.submitBtnText}>
              {isSubmitting ? "Submitting Request..." : "Submit Renewal Request"}
            </Text>
          </Pressable>

          {notice ? (
            <View
              style={[
                styles.noticeBox,
                notice.tone === "success"
                  ? styles.noticeSuccess
                  : notice.tone === "error"
                    ? styles.noticeError
                    : styles.noticeInfo,
              ]}
            >
              <Text
                style={[
                  styles.noticeText,
                  {
                    color:
                      notice.tone === "success"
                        ? "#34C759"
                        : notice.tone === "error"
                          ? "#FF3B30"
                          : "#007AFF",
                  },
                ]}
              >
                {notice.text}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: p.background,
    },
    scroll: {
      flex: 1,
    },
    content: {
      padding: 16,
      paddingBottom: 40,
      gap: 14,
    },
    topRow: {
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
      paddingVertical: 5,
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
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: p.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
    },
    signOutText: {
      color: p.textSecondary,
      fontSize: 12.5,
      fontWeight: "600",
    },
    heroCard: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: "rgba(255, 59, 48, 0.32)",
      padding: 18,
      gap: 10,
    },
    kicker: {
      color: "#E91E63",
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.8,
    },
    heroTitle: {
      color: p.textPrimary,
      fontSize: 22,
      fontWeight: "800",
      letterSpacing: -0.4,
    },
    heroSubtitle: {
      color: p.textSecondary,
      fontSize: 13.5,
      lineHeight: 19,
    },
    summaryRow: {
      flexDirection: "row",
      gap: 10,
      marginTop: 4,
    },
    summaryBox: {
      flex: 1,
      backgroundColor: p.surfaceInset,
      borderRadius: 14,
      padding: 12,
      gap: 3,
    },
    summaryLabel: {
      color: p.textSecondary,
      fontSize: 11,
      fontWeight: "600",
    },
    summaryValue: {
      color: p.textPrimary,
      fontSize: 14.5,
      fontWeight: "700",
    },
    checkBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      backgroundColor: "#007AFF",
      borderRadius: 14,
      paddingVertical: 12,
      marginTop: 4,
    },
    checkBtnText: {
      color: "#FFFFFF",
      fontSize: 13.5,
      fontWeight: "700",
    },
    card: {
      backgroundColor: p.surface,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      padding: 16,
      gap: 12,
    },
    sectionKicker: {
      color: p.textSecondary,
      fontSize: 11.5,
      fontWeight: "700",
      letterSpacing: 0.6,
    },
    disabledGrid: {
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
      backgroundColor: p.surfaceInset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      opacity: 0.65,
    },
    disabledChipText: {
      color: p.textTertiary,
      fontSize: 12,
      fontWeight: "600",
    },
    pendingCard: {
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderColor: "rgba(0, 122, 255, 0.35)",
      borderWidth: 1,
      borderRadius: 18,
      padding: 14,
      gap: 6,
    },
    pendingHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    pendingTitle: {
      color: "#007AFF",
      fontSize: 14,
      fontWeight: "700",
    },
    pendingBody: {
      color: p.textPrimary,
      fontSize: 12.5,
      lineHeight: 18,
    },
    planList: {
      gap: 10,
    },
    planItem: {
      backgroundColor: p.surfaceInset,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: p.border,
      padding: 14,
      gap: 4,
    },
    planItemSelected: {
      borderColor: "#E91E63",
      backgroundColor: "rgba(233, 30, 99, 0.1)",
    },
    planItemTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    planName: {
      color: p.textPrimary,
      fontSize: 15,
      fontWeight: "700",
    },
    planPrice: {
      color: p.textPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
    planDesc: {
      color: p.textSecondary,
      fontSize: 12,
      lineHeight: 17,
    },
    emptyText: {
      color: p.textSecondary,
      fontSize: 13,
    },
    input: {
      backgroundColor: p.surfaceInset,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: p.border,
      paddingHorizontal: 12,
      paddingVertical: 11,
      color: p.textPrimary,
      fontSize: 13.5,
    },
    submitBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      backgroundColor: "#E91E63",
      borderRadius: 14,
      paddingVertical: 13,
    },
    submitBtnText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "700",
    },
    noticeBox: {
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
    },
    noticeSuccess: {
      backgroundColor: "rgba(52, 199, 89, 0.12)",
      borderColor: "rgba(52, 199, 89, 0.35)",
    },
    noticeError: {
      backgroundColor: "rgba(255, 59, 48, 0.12)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    },
    noticeInfo: {
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderColor: "rgba(0, 122, 255, 0.35)",
    },
    noticeText: {
      fontSize: 12.5,
      fontWeight: "600",
      lineHeight: 18,
    },
  });
