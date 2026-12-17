import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import type * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { formatCurrency } from "../../../../utils/formatters";
import { formatMembershipExpiryDate } from "../../../../utils/membershipExpiry";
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
  const styles = useMemo(() => createStyles(isDark), [isDark]);
  const mutedIconColor = isDark ? "#F2F2F7" : "rgba(0, 0, 0, 0.65)";
  const placeholderColor = isDark ? "rgba(255, 255, 255, 0.50)" : "rgba(0, 0, 0, 0.45)";

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  const {
    user,
    gym,
    subscription,
    plans = [],
    isLoading,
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
    <ScrollView style={styles.root} contentContainerStyle={styles.container}>
      <View style={styles.shell}>
        <View style={styles.headerRow}>
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed-outline" size={15} color="#FF3B30" />
            <Text style={styles.lockBadgeText}>PLAN ACTIVATION WINDOW ONLY</Text>
          </View>
          <View style={styles.headerActions}>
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
                <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />
              )}
              <Text style={styles.checkBtnText}>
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

        <View style={styles.heroCard}>
          <Text style={styles.kicker}>{gymName.toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{title}</Text>
          <Text style={styles.heroSubtitle}>{description}</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Current Plan</Text>
              <Text style={styles.metaValue}>{subscription?.plan_name || "No Active Plan"}</Text>
            </View>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Expired On</Text>
              <Text style={[styles.metaValue, { color: "#FF3B30" }]}>{formattedExpiry}</Text>
            </View>
            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Current Dues</Text>
              <Text style={styles.metaValue}>
                {formatCurrency(subscription?.dues_cents ?? 0, subscription?.currency || "INR")}
              </Text>
            </View>
          </View>

          <View style={styles.disabledRow}>
            {disabledModules.map((item: { key: string; label: string }) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} disabled until platform plan is reactivated`}
                accessibilityState={{ disabled: true }}
                disabled
                style={styles.disabledChip}
              >
                <Ionicons name="lock-closed" size={12} color={mutedIconColor} />
                <Text style={styles.disabledChipText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {pendingRenewal ? (
          <View style={styles.pendingCard}>
            <Ionicons name="time-outline" size={17} color="#007AFF" />
            <Text style={styles.pendingText}>
              {`Renewal request ${pendingRenewal.ticket_id} for ${pendingRenewal.plan_name} is pending platform approval. Your gym workspace will unlock automatically once activated.`}
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Reactivate or Resubscribe Platform Plan</Text>
          {isLoading ? (
            <ActivityIndicator color="#E91E63" size="small" />
          ) : plans.length === 0 ? (
            <Text style={styles.emptyText}>
              Contact PulseFit platform support to reactivate your subscription.
            </Text>
          ) : (
            <View style={styles.planGrid}>
              {plans.map((plan: PlatformPlan) => {
                const selected = selectedPlanId === plan.id;
                return (
                  <Pressable
                    key={plan.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Select ${plan.name} plan`}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedPlanId?.(plan.id)}
                    style={[styles.planTile, selected && styles.planTileSelected]}
                  >
                    <View style={styles.planTileTop}>
                      <Text style={styles.planName}>{plan.name}</Text>
                      <Text style={[styles.planPrice, selected && { color: "#E91E63" }]}>
                        {`${formatPlanPrice(plan)}/${plan.billing_period || "month"}`}
                      </Text>
                    </View>
                    {plan.description ? (
                      <Text style={styles.planDesc}>{plan.description}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.inputRow}>
            <TextInput
              accessibilityLabel="Payment Reference"
              value={paymentReference}
              onChangeText={setPaymentReference}
              placeholder="Payment / UTR reference (optional)"
              placeholderTextColor={placeholderColor}
              style={styles.input}
            />
            <TextInput
              accessibilityLabel="Renewal Note"
              value={note}
              onChangeText={setNote}
              placeholder="Billing note for platform admin (optional)"
              placeholderTextColor={placeholderColor}
              style={styles.input}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Submit Renewal Request"
            disabled={Boolean(isSubmitting) || !selectedPlanId}
            onPress={onSubmitRenewal}
            style={[styles.submitBtn, (!selectedPlanId || isSubmitting) && { opacity: 0.6 }]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
            )}
            <Text style={styles.submitBtnText}>
              {isSubmitting ? "Submitting..." : "Submit Renewal Request"}
            </Text>
          </Pressable>

          {notice ? (
            <View style={styles.noticeBox}>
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
      </View>
    </ScrollView>
  );
}

function createStyles(isDark: boolean) {
  const bg = isDark ? "#000000" : "#F2F2F7";
  const surface = isDark ? "#1C1C1E" : "#FFFFFF";
  const inset = isDark ? "#000000" : "#F2F2F7";
  const textPrimary = isDark ? "#FFFFFF" : "#000000";
  const textSecondary = isDark ? "rgba(255, 255, 255, 0.72)" : "rgba(0, 0, 0, 0.65)";
  const border = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0.10)";
  const subtleBorder = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)";

  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: bg,
  },
  container: {
    padding: 24,
    alignItems: "center",
  },
  shell: {
    width: "100%",
    maxWidth: 920,
    gap: 18,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  lockBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: isDark ? "rgba(255, 59, 48, 0.16)" : "rgba(255, 59, 48, 0.10)",
    borderColor: isDark ? "rgba(255, 59, 48, 0.38)" : "rgba(255, 59, 48, 0.28)",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  lockBadgeText: {
    color: "#FF3B30",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  checkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#007AFF",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  checkBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: surface,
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
  heroCard: {
    backgroundColor: surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: isDark ? "rgba(255, 59, 48, 0.35)" : "rgba(255, 59, 48, 0.24)",
    padding: 22,
    gap: 12,
  },
  kicker: {
    color: "#E91E63",
    fontSize: 11.5,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: textPrimary,
    fontSize: 26,
    fontWeight: "800",
  },
  heroSubtitle: {
    color: textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 4,
  },
  metaBox: {
    flex: 1,
    minWidth: 160,
    backgroundColor: inset,
    borderWidth: 1,
    borderColor: subtleBorder,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  metaLabel: {
    color: textSecondary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  metaValue: {
    color: textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  disabledRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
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
  pendingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: isDark ? "rgba(0, 122, 255, 0.14)" : "rgba(0, 122, 255, 0.10)",
    borderColor: isDark ? "rgba(0, 122, 255, 0.38)" : "rgba(0, 122, 255, 0.28)",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  pendingText: {
    color: textPrimary,
    fontSize: 13.5,
    lineHeight: 19,
    flex: 1,
  },
  card: {
    backgroundColor: surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: subtleBorder,
    padding: 22,
    gap: 14,
  },
  sectionTitle: {
    color: textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  planGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  planTile: {
    flex: 1,
    minWidth: 220,
    backgroundColor: inset,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: border,
    padding: 16,
    gap: 6,
  },
  planTileSelected: {
    borderColor: "#E91E63",
    backgroundColor: isDark ? "rgba(233, 30, 99, 0.12)" : "rgba(233, 30, 99, 0.08)",
  },
  planTileTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  planName: {
    color: textPrimary,
    fontSize: 15.5,
    fontWeight: "700",
  },
  planPrice: {
    color: textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
  },
  planDesc: {
    color: textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  emptyText: {
    color: textSecondary,
    fontSize: 13.5,
  },
  inputRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  input: {
    flex: 1,
    minWidth: 240,
    backgroundColor: inset,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: textPrimary,
    fontSize: 13.5,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#E91E63",
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignSelf: "flex-start",
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  noticeBox: {
    backgroundColor: inset,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: border,
  },
  noticeText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
}
