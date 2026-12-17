import { Ionicons } from "@expo/vector-icons";
import React, { Fragment, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Text as SvgText } from "react-native-svg";
import { OwnerMembershipPayments } from "../../../../features/operations/MembershipCheckout";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import type {
  useChartPresentation,
  useMetricPresentation,
  usePaymentFiltersPresentation,
  usePaymentScreenPresentation,
  useReceiptDetailPresentation,
  useReceiptModalPresentation,
  useRecentPresentation,
  useTablePresentation,
} from "../../../../screens/saas/PaymentScreen";
import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { Payment } from "../../../../types/saas";
import { showAlert } from "../../../../utils/appAlert";
import { formatCurrency, formatDate } from "../../../../utils/formatters";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { controlMetrics } from "../../theme/theme";

function shortPaymentRef(id: string): string {
  return `PAY-${id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase() || "TXN"}`;
}

function getStatusMeta(status?: string | null) {
  const s = String(status || "paid").toLowerCase();
  if (s === "pending") {
    return { label: "Pending", fg: "#E91E63", bg: "rgba(233, 30, 99, 0.14)" };
  }
  if (s === "overdue") {
    return { label: "Overdue", fg: "#FF3B30", bg: "rgba(255, 59, 48, 0.14)" };
  }
  if (s === "refunded") {
    return { label: "Refunded", fg: "#007AFF", bg: "rgba(0, 122, 255, 0.14)" };
  }
  return { label: "Paid", fg: "#34C759", bg: "rgba(52, 199, 89, 0.14)" };
}

function getMethodVisual(method?: string | null): { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string } {
  const m = String(method || "cash").toLowerCase();
  if (m === "upi") {
    return { icon: "qr-code-outline", color: "#007AFF", bg: "rgba(0, 122, 255, 0.12)" };
  }
  if (m === "card") {
    return { icon: "card-outline", color: "#E91E63", bg: "rgba(233, 30, 99, 0.12)" };
  }
  if (m === "cash") {
    return { icon: "cash-outline", color: "#34C759", bg: "rgba(52, 199, 89, 0.12)" };
  }
  return { icon: "receipt-outline", color: "#007AFF", bg: "rgba(0, 122, 255, 0.12)" };
}

export function PaymentScreenView({
  model,
}: {
  model: ReturnType<typeof usePaymentScreenPresentation>;
}): React.ReactNode {
  const scrollRef = useRef<any>(null);
  const insets = useSafeAreaInsets();
  const [activeSection, setActiveSection] = useState<"history" | "record" | "qr">("history");
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<Payment | null>(null);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;

  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "view3": {
      const {
        styles,
        colors,
        search = "",
        setSearch,
        total = 0,
        pending = 0,
        members = [],
        setTab,
        tab = "all",
        plans = [],
        shown = [],
        payments = [],
        member,
        memberSearch = "",
        setMemberSearch,
        setMemberId,
        setPlanId,
        planId,
        amount,
        setAmount,
        setMethod,
        method,
        notice,
        save,
      } = model.props;

      const paymentsList: Payment[] = payments ?? [];
      const activePayments: Payment[] = shown ?? [];
      const membersList = members ?? [];
      const activePlans = plans ?? [];

      const now = new Date();
      const thisMonthPaid = paymentsList.filter((item) => {
        if (item.status !== "paid" || !item.paid_at) return false;
        const d = new Date(item.paid_at);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const thisMonthTotal = thisMonthPaid.reduce((sum, item) => sum + Number(item.amount_cents ?? 0), 0);
      const totalPaidCount = paymentsList.filter((item) => item.status === "paid").length;

      const memberSearchTerm = String(memberSearch ?? "").trim().toLowerCase();
      const filteredPickerMembers = !memberSearchTerm
        ? membersList
        : membersList.filter((m) =>
            `${m.first_name ?? ""} ${m.last_name ?? ""} ${m.member_code ?? ""} ${m.phone ?? ""} ${m.email ?? ""}`
              .toLowerCase()
              .includes(memberSearchTerm),
          );

      const selectedPlanId = planId || activePlans[0]?.id || "";
      const memberDisplayName = member
        ? `${member.first_name} ${member.last_name}`.trim()
        : "Choose unpaid member";

      const openRecordSection = () => {
        setActiveSection("record");
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      };

      const statusFilterTabs: Array<[string, string]> = [
        ["all", "All"],
        ["paid", "Paid"],
        ["pending", "Pending"],
        ["overdue", "Overdue"],
        ["refunded", "Refunded"],
      ];

      const paymentMethods: Array<{ key: string; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
        { key: "cash", label: "Cash", icon: "cash-outline" },
        { key: "upi", label: "UPI", icon: "qr-code-outline" },
        { key: "card", label: "Card", icon: "card-outline" },
        { key: "other", label: "Other", icon: "ellipsis-horizontal" },
      ];

      return (
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1, backgroundColor: colors.background }}
          contentContainerStyle={[
            styles.screen,
            { paddingTop: Math.max(insets.top + 8, 14) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* 1. Compact Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text accessibilityRole="header" style={styles.title}>
                Payments
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                Collections, member dues & UPI verification
              </Text>
            </View>

            <View style={styles.headerButtonsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Export payments"
                onPress={() => showAlert("Export Payments", "Payment report CSV is ready for export.")}
                style={styles.exportButton}
              >
                <Ionicons name="download-outline" size={18} color="#34C759" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Record payment"
                onPress={openRecordSection}
                style={styles.recordPaymentButton}
              >
                <Ionicons name="add" size={17} color="#FFFFFF" />
                <Text style={styles.recordPaymentButtonText}>Record</Text>
              </Pressable>
            </View>
          </View>

          {/* 2. Single-Row Live Glance Card */}
          <View style={styles.glanceCard}>
            <View style={styles.glanceRow}>
              <View style={styles.glanceCell}>
                <Text style={[styles.glanceValue, { color: "#34C759" }]} numberOfLines={1}>
                  {formatCurrency(total, "INR")}
                </Text>
                <Text style={styles.glanceLabel} numberOfLines={1}>
                  Collected
                </Text>
              </View>

              <View style={styles.glanceDivider} />

              <View style={styles.glanceCell}>
                <Text style={[styles.glanceValue, { color: "#E91E63" }]} numberOfLines={1}>
                  {formatCurrency(pending, "INR")}
                </Text>
                <Text style={styles.glanceLabel} numberOfLines={1}>
                  Pending
                </Text>
              </View>

              <View style={styles.glanceDivider} />

              <View style={styles.glanceCell}>
                <Text style={[styles.glanceValue, { color: "#007AFF" }]} numberOfLines={1}>
                  {membersList.length}
                </Text>
                <Text style={styles.glanceLabel} numberOfLines={1}>
                  Unpaid
                </Text>
              </View>
            </View>

            <View style={styles.glanceFooter}>
              <Text style={styles.glanceFooterText}>
                This month:{" "}
                <Text style={styles.glanceFooterValue}>
                  {formatCurrency(thisMonthTotal, "INR")}
                </Text>
              </Text>
              <Text style={styles.glanceFooterText}>
                {totalPaidCount} paid {totalPaidCount === 1 ? "txn" : "txns"}
              </Text>
            </View>
          </View>

          {/* 3. 3-Tab Segmented Switcher (History | Record | QR & Verify) */}
          <View style={styles.primaryTabBar} accessibilityRole="tablist">
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeSection === "history" }}
              onPress={() => setActiveSection("history")}
              style={[
                styles.primaryTab,
                activeSection === "history" && styles.primaryTabActive,
              ]}
            >
              <Ionicons
                name="receipt-outline"
                size={15}
                color={activeSection === "history" ? "#FFFFFF" : colors.textSecondary}
              />
              <Text
                style={[
                  styles.primaryTabText,
                  activeSection === "history" && styles.primaryTabTextActive,
                ]}
                numberOfLines={1}
              >
                History ({paymentsList.length})
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeSection === "record" }}
              onPress={() => setActiveSection("record")}
              style={[
                styles.primaryTab,
                activeSection === "record" && styles.primaryTabActive,
              ]}
            >
              <Ionicons
                name="add-circle-outline"
                size={15}
                color={activeSection === "record" ? "#FFFFFF" : colors.textSecondary}
              />
              <Text
                style={[
                  styles.primaryTabText,
                  activeSection === "record" && styles.primaryTabTextActive,
                ]}
                numberOfLines={1}
              >
                Record
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeSection === "qr" }}
              onPress={() => setActiveSection("qr")}
              style={[
                styles.primaryTab,
                activeSection === "qr" && styles.primaryTabActive,
              ]}
            >
              <Ionicons
                name="qr-code-outline"
                size={15}
                color={activeSection === "qr" ? "#FFFFFF" : colors.textSecondary}
              />
              <Text
                style={[
                  styles.primaryTabText,
                  activeSection === "qr" && styles.primaryTabTextActive,
                ]}
                numberOfLines={1}
              >
                QR & Verify
              </Text>
            </Pressable>
          </View>

          {/* 4. Tab Content */}
          {activeSection === "history" ? (
            <>
              {/* Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tabs}
              >
                {statusFilterTabs.map(([key, label]) => {
                  const isActive = tab === key;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      onPress={() => setTab(key)}
                      style={[styles.tab, isActive && styles.activeTab]}
                    >
                      <Text style={[styles.tabText, isActive && styles.activeTabText]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Search Bar */}
              <View style={styles.search}>
                <Ionicons name="search" size={18} color={colors.textSecondary} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search member or plan..."
                  placeholderTextColor={colors.muted}
                  style={styles.searchInput}
                />
                {search ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setSearch("")}
                    style={{ padding: 4 }}
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>

              {/* Transactions List */}
              <View style={styles.paymentListCard}>
                {activePayments.length > 0 ? (
                  activePayments.map((item, idx) => {
                    const statusMeta = getStatusMeta(item.status);
                    const methodVis = getMethodVisual(item.method);
                    const isLast = idx === activePayments.length - 1;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={`View payment details for ${item.member_name || "Member"}`}
                        onPress={() => setSelectedReceipt(item)}
                        style={[
                          styles.paymentItemRow,
                          isLast && { borderBottomWidth: 0 },
                        ]}
                      >
                        <View
                          style={[
                            styles.paymentMethodIconBox,
                            { backgroundColor: methodVis.bg },
                          ]}
                        >
                          <Ionicons name={methodVis.icon} size={18} color={methodVis.color} />
                        </View>

                        <View style={styles.paymentItemBody}>
                          <View style={styles.paymentNameStatusRow}>
                            <Text numberOfLines={1} style={styles.paymentItemName}>
                              {item.member_name || "Member"}
                            </Text>
                            <View
                              style={[
                                styles.paymentPaidBadge,
                                { backgroundColor: statusMeta.bg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.paymentPaidBadgeText,
                                  { color: statusMeta.fg },
                                ]}
                              >
                                {statusMeta.label}
                              </Text>
                            </View>
                          </View>

                          <Text numberOfLines={1} style={styles.paymentItemMeta}>
                            {item.membership_plan_name || "Custom / No plan"} •{" "}
                            {item.paid_at ? formatDate(item.paid_at) : formatDate(item.created_at)} •{" "}
                            {(item.method || "CASH").toUpperCase()}
                          </Text>
                        </View>

                        <View style={styles.paymentAmountRight}>
                          <Text
                            style={[
                              styles.paymentItemAmount,
                              item.status !== "paid" && { color: colors.ink },
                            ]}
                          >
                            {formatCurrency(item.amount_cents, item.currency || "INR")}
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={14}
                            color={colors.textSecondary}
                          />
                        </View>
                      </Pressable>
                    );
                  })
                ) : (
                  <View style={styles.emptyHistoryWrap}>
                    <Ionicons name="receipt-outline" size={28} color={colors.textSecondary} />
                    <Text style={styles.emptyHistoryTitle}>No payment records found</Text>
                    <Text style={styles.emptyHistorySub}>
                      {search || tab !== "all"
                        ? "Try clearing your search or status filter."
                        : "Tap Record above to log a member payment."}
                    </Text>
                  </View>
                )}
              </View>
            </>
          ) : activeSection === "record" ? (
            <View style={styles.duesPanel}>
              <Text accessibilityRole="header" style={styles.duesPanelTitle}>
                Record Member Payment
              </Text>

              {/* Member Picker */}
              <Text style={styles.label}>Member</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select member"
                onPress={() => setMemberPickerOpen((v) => !v)}
                style={styles.memberSearchBox}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {member
                      ? `${member.first_name?.[0] ?? ""}${member.last_name?.[0] ?? ""}`.toUpperCase() || "M"
                      : "M"}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: member ? colors.ink : colors.muted,
                      fontSize: 14,
                      fontWeight: "700",
                    }}
                  >
                    {memberDisplayName}
                  </Text>
                  {member?.member_code ? (
                    <Text numberOfLines={1} style={styles.muted}>
                      {member.member_code}
                    </Text>
                  ) : null}
                </View>
                <Ionicons
                  name={memberPickerOpen ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>

              {/* Inline Searchable Member Picker */}
              {memberPickerOpen ? (
                <View style={styles.memberScroll}>
                  {setMemberSearch ? (
                    <View style={styles.search}>
                      <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
                      <TextInput
                        value={memberSearch}
                        onChangeText={setMemberSearch}
                        placeholder="Filter unpaid members..."
                        placeholderTextColor={colors.muted}
                        style={styles.searchInput}
                      />
                    </View>
                  ) : null}
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                    <View style={styles.memberList}>
                      {filteredPickerMembers.length === 0 ? (
                        <Text style={[styles.muted, { textAlign: "center", paddingVertical: 12 }]}>
                          No unpaid members match.
                        </Text>
                      ) : (
                        filteredPickerMembers.map((m) => {
                          const isSelected = member?.id === m.id;
                          return (
                            <Pressable
                              key={m.id}
                              accessibilityRole="button"
                              onPress={() => {
                                setMemberId(m.id);
                                setMemberPickerOpen(false);
                              }}
                              style={[styles.member, isSelected && styles.selected]}
                            >
                              <View style={styles.avatar}>
                                <Text style={styles.avatarText}>
                                  {m.first_name[0]}
                                  {m.last_name[0]}
                                </Text>
                              </View>
                              <View style={styles.memberCopy}>
                                <Text style={styles.bold} numberOfLines={1}>
                                  {m.first_name} {m.last_name}
                                </Text>
                                <Text numberOfLines={1} style={styles.muted}>
                                  {m.member_code}
                                </Text>
                              </View>
                              {isSelected ? (
                                <Ionicons name="checkmark-circle" size={18} color="#E91E63" />
                              ) : null}
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                  </ScrollView>
                </View>
              ) : null}

              {/* Membership Plan Grid */}
              <Text style={styles.label}>Membership Plan</Text>
              {activePlans.length === 0 ? (
                <Text style={styles.muted}>No active membership plans available.</Text>
              ) : (
                <View style={styles.plansGrid}>
                  {activePlans.map((p) => {
                    const isSelected = selectedPlanId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => {
                          setPlanId(p.id);
                          setAmount(String(p.price_cents / 100));
                        }}
                        style={[
                          styles.planCardGridItem,
                          isSelected && styles.planCardSelected,
                        ]}
                      >
                        <Text numberOfLines={1} style={styles.planTitleSmall}>
                          {p.name}
                        </Text>
                        <Text style={styles.planPriceSmall}>
                          {formatCurrency(p.price_cents, p.currency)}
                        </Text>
                        {p.duration_days ? (
                          <Text style={styles.planDurationSmall}>
                            {p.duration_days} days
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Amount Input */}
              <Text style={styles.label}>Amount (₹)</Text>
              <View style={styles.inputWrap}>
                <Text style={styles.currencyPrefix}>₹</Text>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                />
              </View>

              {/* Payment Method */}
              <Text style={styles.label}>Payment Method</Text>
              <View style={styles.methodsRow}>
                {paymentMethods.map((item) => {
                  const isSelected = (method || "cash").toLowerCase() === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setMethod(item.key)}
                      style={[styles.methodPill, isSelected && styles.methodPillActive]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={14}
                        color={isSelected ? "#FFFFFF" : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.methodPillText,
                          isSelected && styles.methodPillTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {notice ? <NoticeBanner message={notice} /> : null}
              {save?.error ? (
                <NoticeBanner message={getApiErrorMessage(save.error)} tone="error" />
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm record payment"
                disabled={Boolean(save?.isPending)}
                onPress={() => save?.mutate()}
                style={styles.submitRecordButton}
              >
                {save?.isPending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitRecordButtonText}>Record Payment</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <OwnerMembershipPayments />
          )}

          {/* Receipt Summary Bottom Sheet */}
          <Modal
            visible={Boolean(selectedReceipt)}
            transparent
            animationType="slide"
            onRequestClose={() => setSelectedReceipt(null)}
          >
            <View style={styles.sheetOverlay}>
              {selectedReceipt ? (
                <View accessibilityViewIsModal style={styles.sheetCard}>
                  <View style={styles.sheetGrabber} />
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>Payment Receipt</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close payment receipt"
                      onPress={() => setSelectedReceipt(null)}
                      style={styles.sheetCloseBtn}
                    >
                      <Ionicons name="close" size={18} color={colors.ink} />
                    </Pressable>
                  </View>

                  <View style={styles.sheetHeroAmountBox}>
                    <Text style={styles.sheetHeroAmount}>
                      {formatCurrency(selectedReceipt.amount_cents, selectedReceipt.currency || "INR")}
                    </Text>
                    {(() => {
                      const meta = getStatusMeta(selectedReceipt.status);
                      return (
                        <View style={[styles.paymentPaidBadge, { backgroundColor: meta.bg }]}>
                          <Text style={[styles.paymentPaidBadgeText, { color: meta.fg }]}>
                            {meta.label}
                          </Text>
                        </View>
                      );
                    })()}
                  </View>

                  <View style={styles.sheetDetailsCard}>
                    <View style={styles.sheetDetailRow}>
                      <Text style={styles.sheetDetailLabel}>Member</Text>
                      <Text style={styles.sheetDetailValue}>
                        {selectedReceipt.member_name || "Member"}
                      </Text>
                    </View>
                    <View style={styles.sheetDetailRow}>
                      <Text style={styles.sheetDetailLabel}>Plan</Text>
                      <Text style={styles.sheetDetailValue}>
                        {selectedReceipt.membership_plan_name || "Custom / No plan"}
                      </Text>
                    </View>
                    <View style={styles.sheetDetailRow}>
                      <Text style={styles.sheetDetailLabel}>Method</Text>
                      <Text style={styles.sheetDetailValue}>
                        {(selectedReceipt.method || "CASH").toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.sheetDetailRow}>
                      <Text style={styles.sheetDetailLabel}>Date</Text>
                      <Text style={styles.sheetDetailValue}>
                        {selectedReceipt.paid_at
                          ? formatDate(selectedReceipt.paid_at)
                          : formatDate(selectedReceipt.created_at)}
                      </Text>
                    </View>
                    <View style={[styles.sheetDetailRow, { borderBottomWidth: 0 }]}>
                      <Text style={styles.sheetDetailLabel}>Reference</Text>
                      <Text style={styles.sheetDetailValue}>
                        {shortPaymentRef(selectedReceipt.id)}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          </Modal>
        </ScrollView>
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
      const { onPress, label, s, selected, color, icon, value } = model.props;
      return (
        <Pressable
          accessibilityRole={onPress ? "button" : undefined}
          accessibilityLabel={onPress ? `View ${label} related gyms` : undefined}
          onPress={onPress}
          style={({ pressed }) => [
            s.metric,
            selected && s.metricSelected,
            onPress && pressed && s.metricPressed,
          ]}
        >
          <View style={[s.metricIcon, { backgroundColor: `${color}18` }]}>
            <Ionicons name={icon} size={28} color={color} />
          </View>
          <View>
            <Text style={s.muted}>{label}</Text>
            <Text style={s.metricValue}>{value}</Text>
          </View>
        </Pressable>
      );
    }
  }
}

export function PaymentFiltersView({
  model,
}: {
  model: ReturnType<typeof usePaymentFiltersPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        s,
        colors,
        search,
        setSearch,
        cycle,
        planFilter,
        plans,
        setPlanFilter,
        statusFilter,
        setStatusFilter,
        methodFilter,
        setMethodFilter,
        monthFilter,
        months,
        setMonthFilter,
        monthLabel,
      } = model.props;
      return (
        <View style={s.paymentToolbar}>
          <View style={s.paymentSearch}>
            <Ionicons name="search-outline" size={18} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search name or member ID..."
              placeholderTextColor={colors.muted}
              style={s.paymentSearchInput}
            />
            {search ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setSearch("")}
                accessibilityLabel="Clear search"
                style={{
                  minWidth: controlMetrics.minimumTouchSize,
                  minHeight: controlMetrics.minimumTouchSize,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
          <View style={s.filters}>
            <Pressable
              accessibilityRole="button"
              style={s.filter}
              onPress={() =>
                cycle(
                  planFilter,
                  ["all", ...plans.map((plan: any) => plan.id)],
                  setPlanFilter,
                )
              }
            >
              <Text style={s.small}>
                {planFilter === "all"
                  ? "All Memberships"
                  : (plans.find((plan: any) => plan.id === planFilter)?.name ??
                    "All Memberships")}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={s.filter}
              onPress={() =>
                cycle(
                  statusFilter,
                  ["all", "paid", "pending", "overdue", "refunded"],
                  setStatusFilter,
                )
              }
            >
              <Text style={s.small}>
                {statusFilter === "all" ? "All Status" : statusFilter.toUpperCase()}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={s.filter}
              onPress={() =>
                cycle(
                  methodFilter,
                  ["all", "cash", "upi", "card", "other"],
                  setMethodFilter,
                )
              }
            >
              <Text style={s.small}>
                {methodFilter === "all"
                  ? "Payment Method"
                  : methodFilter.toUpperCase()}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={s.filter}
              onPress={() => cycle(monthFilter, months, setMonthFilter)}
            >
              <Text style={s.small}>{monthLabel}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </Pressable>
          </View>
        </View>
      );
    }
  }
}

export function TableView({
  model,
}: {
  model: ReturnType<typeof useTablePresentation>;
}): React.ReactNode {
  const { colors } = useAppTheme();
  const { data } = model.props;
  return (
    <ScrollView style={{ maxHeight: 460 }} nestedScrollEnabled showsVerticalScrollIndicator>
      {data.map((payment) => (
        <View
          key={payment.id}
          style={{
            paddingVertical: 18,
            gap: 8,
            borderBottomWidth: 1,
            borderColor: colors.border,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: "600", color: colors.ink }}>
              {payment.member_name ?? "Member"}
            </Text>
            <Text style={{ fontSize: 17, fontWeight: "600", color: colors.ink }}>
              {formatCurrency(payment.amount_cents, payment.currency)}
            </Text>
          </View>
          <Text style={{ fontSize: 14, color: colors.muted }}>
            {payment.membership_plan_name ?? "—"}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
            <Text style={{ color: payment.status === "paid" ? colors.success : colors.warning }}>
              {payment.status}
            </Text>
            <Text style={{ color: colors.muted }}>
              {payment.paid_at ? new Date(payment.paid_at).toLocaleDateString() : "—"}
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

export function ChartView({
  model,
}: {
  model: ReturnType<typeof useChartPresentation>;
}): React.ReactNode {
  const { colors } = useAppTheme();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, compact, max, values, monthLabels } = model.props;
      if (!values.some((value: number) => value > 0)) {
        return (
          <View style={s.panel}>
            <Text style={s.panelTitle}>Payment Overview</Text>
            <View style={{ minHeight: 140, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="bar-chart-outline" size={28} color={colors.muted} />
              <Text style={[s.muted, { marginTop: 12 }]}>No paid transactions in this period.</Text>
            </View>
          </View>
        );
      }
      return (
        <View style={[s.panel, s.overviewPanel]}>
          <Text style={s.panelTitle}>Payment Overview</Text>
          <View style={s.chart}>
            <Svg width="100%" height="280" viewBox="0 0 400 280">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
                <Fragment key={`grid-group-${ratio}`}>
                  <Line
                    key={`grid-${ratio}`}
                    x1={88 + ratio * 280}
                    y1="12"
                    x2={88 + ratio * 280}
                    y2="238"
                    stroke="rgba(0, 122, 255,0.16)"
                  />
                  <SvgText
                    key={`axis-${ratio}`}
                    x={88 + ratio * 280}
                    y="270"
                    fill={colors.muted}
                    fontSize="10"
                    textAnchor="middle"
                  >
                    {compact(max * ratio)}
                  </SvgText>
                </Fragment>
              ))}
              {values.map((value: number, index: number) => {
                const rowY = 30 + index * 38;
                const barWidth = Math.max(value ? 5 : 0, (value / max) * 280);
                return (
                  <Fragment key={`value-group-${index}`}>
                    <SvgText
                      key={`date-${index}`}
                      x="76"
                      y={rowY + 4}
                      fill={colors.muted}
                      fontSize="11"
                      textAnchor="end"
                    >
                      {monthLabels[index]}
                    </SvgText>
                    <Line
                      key={`track-${index}`}
                      x1="88"
                      y1={rowY}
                      x2="368"
                      y2={rowY}
                      stroke="rgba(0, 122, 255,0.12)"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <Line
                      key={`bar-${index}`}
                      x1="88"
                      y1={rowY}
                      x2={88 + barWidth}
                      y2={rowY}
                      stroke="#E91E63"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                  </Fragment>
                );
              })}
            </Svg>
          </View>
        </View>
      );
    }
  }
}

export function RecentView({
  model,
}: {
  model: ReturnType<typeof useRecentPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, visibleTransactions } = model.props;
      return (
        <View style={[s.panel, s.recentPanel]}>
          <Text style={s.panelTitle}>Recent Payments</Text>
          {visibleTransactions.map((item: any) => (
            <View key={item.id} style={s.recent}>
              <View>
                <Text style={s.bold}>{item.member_name ?? "Member"}</Text>
                <Text style={s.muted}>{formatDate(item.paid_at)}</Text>
              </View>
              <Text style={s.green}>
                {formatCurrency(item.amount_cents, item.currency)}
              </Text>
            </View>
          ))}
        </View>
      );
    }
  }
}

export function ReceiptModalView({
  model,
}: {
  model: ReturnType<typeof useReceiptModalPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return null;
    }
  }
}

export function ReceiptDetailView({
  model,
}: {
  model: ReturnType<typeof useReceiptDetailPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return null;
    }
  }
}
