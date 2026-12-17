import { OwnerMembershipPayments } from "../../../../features/operations/MembershipCheckout";
import { Ionicons } from "@expo/vector-icons";
import { Fragment } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Svg, { Line, Text as SvgText } from "react-native-svg";
import { NoticeBanner } from "../../components/NoticeBanner";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { getApiErrorMessage } from "../../../../services/api/client";
import type { Gym, Member, Payment } from "../../../../types/saas";
import { formatCurrency } from "../../../../utils/formatters";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type * as React from "react";
import type { usePaymentScreenPresentation, useMetricPresentation, usePaymentFiltersPresentation, useTablePresentation, useChartPresentation, useRecentPresentation, useReceiptModalPresentation, useReceiptDetailPresentation } from "../../../../screens/saas/PaymentScreen";

export function PaymentScreenView({ model }: { model: ReturnType<typeof usePaymentScreenPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      
      return (<AccessDeniedScreen />);
    }
    case "view3": {
      const { styles, colors, search, setSearch, Metric, total, pending, members, setTab, tab, PaymentFilters, plans, planFilter, setPlanFilter, statusFilter, setStatusFilter, methodFilter, setMethodFilter, monthFilter, setMonthFilter, Table, shown, Chart, Recent, payments, setShowMembers, member, showMembers, memberSearch, setMemberSearch, setMemberId, setPlanId, planId, amount, setAmount, setMethod, method, notice, save, Quick } = model.props;
      return (
        <Screen scroll keyboard topInset={0} horizontalInset={0} contentContainerStyle={styles.screen}>
          {/* Header Card */}
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>Payments</Text>
              <Text style={styles.sub}>
                Record and update member dues with easy tracking.
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {}}
                style={styles.exportButton}
              >
                <Ionicons name="document-text-outline" size={17} color="#34C759" />
                <Text style={styles.exportText}>Export</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {}}
                style={styles.recordPaymentButton}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.recordPaymentText}>Record Payment</Text>
              </Pressable>
            </View>
          </View>

          {/* Membership payment QR & verification requests */}
          <OwnerMembershipPayments />

          {/* 4 KPI Stat Cards */}
          <View style={styles.metrics}>
            <Metric
              s={styles}
              icon="card-outline"
              color="#E91E63"
              label="Total Collection"
              value={formatCurrency(total, "INR")}
            />
            <Metric
              s={styles}
              icon="checkmark-circle-outline"
              color="#34C759"
              label="Paid This Month"
              value={formatCurrency(total, "INR")}
            />
            <Metric
              s={styles}
              icon="time-outline"
              color="#E91E63"
              label="Pending Dues"
              value={formatCurrency(pending, "INR")}
            />
            <Metric
              s={styles}
              icon="people-outline"
              color="#E91E63"
              label="Total Members"
              value={String(members.length)}
            />
          </View>

          {/* 2-Column Layout */}
          <View style={styles.layout}>
            {/* Left: Table Card */}
            <View style={styles.main}>
              <View style={styles.tableCard}>
                <View style={styles.tabs}>
                  {["all", "paid", "pending", "overdue", "refunded"].map((x) => (
                    <Pressable
                      accessibilityRole="button"
                      key={x}
                      onPress={() => setTab(x)}
                      style={[styles.tab, tab === x && styles.activeTab]}
                    >
                      <Text style={[styles.tabText, tab === x && styles.activeTabText]}>
                        {x === "all" ? "All Payments" : x[0].toUpperCase() + x.slice(1)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.paymentSearch}>
                  <Ionicons name="search" size={18} color={colors.muted} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search name or member ID..."
                    placeholderTextColor={colors.muted}
                    style={styles.paymentSearchInput}
                  />
                  {search ? (
                    <Pressable accessibilityRole="button" onPress={() => setSearch("")}>
                      <Ionicons name="close-circle" size={18} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>

                <Table data={shown} s={styles} />
              </View>
            </View>

            {/* Right: Update Member Dues */}
            <View style={styles.side}>
              <View style={styles.sideCard}>
                <Text style={styles.sideCardTitle}>Update Member Dues</Text>

                <View style={styles.paymentSearch}>
                  <Ionicons name="search" size={18} color={colors.muted} />
                  <TextInput
                    value={memberSearch}
                    onChangeText={(v) => {
                      setMemberSearch(v);
                      if (!showMembers) setShowMembers(true);
                    }}
                    placeholder="Search name or member ID..."
                    placeholderTextColor={colors.muted}
                    style={styles.paymentSearchInput}
                  />
                  {memberSearch ? (
                    <Pressable accessibilityRole="button" onPress={() => setMemberSearch("")}>
                      <Ionicons name="close-circle" size={18} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>

                {memberSearch ? (
                  <ScrollView style={styles.memberScroll} nestedScrollEnabled>
                    <View style={styles.memberList}>
                      {members
                        .filter((m) =>
                          `${m.first_name} ${m.last_name} ${m.member_code}`
                            .toLowerCase()
                            .includes(memberSearch.trim().toLowerCase()),
                        )
                        .map((m) => (
                          <Pressable
                            accessibilityRole="button"
                            key={m.id}
                            onPress={() => {
                              setMemberId(m.id);
                              setMemberSearch("");
                            }}
                            style={[styles.member, member?.id === m.id && styles.selected]}
                          >
                            <Text style={styles.bold}>
                              {m.first_name} {m.last_name} ({m.member_code})
                            </Text>
                          </Pressable>
                        ))}
                    </View>
                  </ScrollView>
                ) : null}

                {member ? (
                  <View style={styles.selectedMemberChip}>
                    <Text style={styles.selectedMemberName}>
                      Selected:{" "}
                      <Text style={styles.boldWhite}>
                        {member.first_name} {member.last_name}
                      </Text>{" "}
                      ({member.member_code})
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.formFieldLabel}>Membership Plan</Text>
                <View style={styles.planGrid}>
                  {plans.map((p) => (
                    <Pressable
                      accessibilityRole="button"
                      key={p.id}
                      onPress={() => setPlanId(p.id)}
                      style={[styles.planCard, planId === p.id && styles.planCardSelected]}
                    >
                      <Text numberOfLines={1} style={styles.planCardName}>{p.name}</Text>
                      <Text style={styles.planCardPrice}>
                        {formatCurrency(p.price_cents, p.currency)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.formFieldLabel}>Amount (₹)</Text>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  style={styles.amountInput}
                />

                <Text style={styles.formFieldLabel}>Payment Method</Text>
                <View style={styles.methodRow}>
                  {["cash", "upi", "card", "other"].map((x) => (
                    <Pressable
                      accessibilityRole="button"
                      key={x}
                      onPress={() => setMethod(x)}
                      style={[styles.methodPill, method === x && styles.methodPillSelected]}
                    >
                      <Text
                        style={[
                          styles.methodPillText,
                          method === x && styles.methodPillTextSelected,
                        ]}
                      >
                        {x.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <NoticeBanner message={notice} />
                <NoticeBanner
                  message={save.error ? getApiErrorMessage(save.error) : null}
                  tone="error"
                />

                <Pressable
                  accessibilityRole="button"
                  disabled={save.isPending}
                  onPress={() => save.mutate()}
                  style={[
                    styles.recordSubmitButton,
                    save.isPending && { opacity: 0.7 },
                  ]}
                >
                  {save.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.recordSubmitText}>Record Payment</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </Screen>
      );
    }
  }
}

export function MetricView({ model }: { model: ReturnType<typeof useMetricPresentation> }): React.ReactNode {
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
            <Ionicons name={icon} size={22} color={color} />
          </View>
          <Text style={s.metricValue}>{value}</Text>
          <View style={s.metricSubRow}>
            <Text style={s.metricLabel}>{label}</Text>
            <Text style={s.metricIncrease}>↑ 8.2% this month</Text>
          </View>
        </Pressable>
      );
    }
  }
}

export function PaymentFiltersView({ model }: { model: ReturnType<typeof usePaymentFiltersPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, colors, search, setSearch, cycle, planFilter, plans, setPlanFilter, statusFilter, setStatusFilter, methodFilter, setMethodFilter, monthFilter, months, setMonthFilter, monthLabel } = model.props;
      return ((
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
          <Pressable accessibilityRole="button" onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      <View style={s.filters}>
        <Pressable accessibilityRole="button"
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
        <Pressable accessibilityRole="button"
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
        <Pressable accessibilityRole="button"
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
        <Pressable accessibilityRole="button"
          style={s.filter}
          onPress={() => cycle(monthFilter, months, setMonthFilter)}
        >
          <Text style={s.small}>{monthLabel}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  ));
    }
  }
}

export function TableView({ model }: { model: ReturnType<typeof useTablePresentation> }): React.ReactNode {
  const { colors } = useAppTheme();
  const { data, s } = model.props;
  if (!data || !data.length) {
    return (
      <View style={{ paddingVertical: 40, alignItems: "center", justifyContent: "center" }}>
        <Text style={[s.emptyText, { fontSize: 13 }]}>No payment records found.</Text>
      </View>
    );
  }

  return (
    <View style={{ width: "100%" }}>
      {/* Table Header */}
      <View style={s.tableHeader}>
        <Text style={[s.thText, { flex: 2 }]}>MEMBER</Text>
        <Text style={[s.thText, { flex: 1.5 }]}>MEMBERSHIP PLAN</Text>
        <Text style={[s.thText, { flex: 1 }]}>AMOUNT</Text>
        <Text style={[s.thText, { flex: 1 }]}>STATUS</Text>
        <Text style={[s.thText, { flex: 1.2 }]}>PAYMENT DATE</Text>
        <Text style={[s.thText, { width: 50, textAlign: "right" }]}>ACTION</Text>
      </View>

      {/* Table Rows */}
      {data.map((payment) => (
        <View key={payment.id} style={s.tableRow}>
          <Text numberOfLines={1} style={[s.memberText, { flex: 2 }]}>
            {payment.member_name ?? "Member"}
          </Text>
          <Text numberOfLines={1} style={[s.planText, { flex: 1.5 }]}>
            {payment.membership_plan_name ?? "—"}
          </Text>
          <Text style={[s.amountText, { flex: 1 }]}>
            {formatCurrency(payment.amount_cents, payment.currency)}
          </Text>
          <View style={{ flex: 1 }}>
            <View
              style={[
                s.statusPill,
                payment.status !== "paid" && { backgroundColor: "rgba(233, 30, 99, 0.12)" },
              ]}
            >
              <Text
                style={[
                  s.statusPillText,
                  payment.status !== "paid" && { color: "#E91E63" },
                ]}
              >
                {payment.status}
              </Text>
            </View>
          </View>
          <Text style={[s.dateText, { flex: 1.2 }]}>
            {payment.paid_at ? new Date(payment.paid_at).toLocaleDateString("en-US") : "—"}
          </Text>
          <View style={{ width: 50, alignItems: "flex-end" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More options"
              style={s.actionButton}
            >
              <Ionicons name="ellipsis-vertical" size={16} color={colors.ink} />
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ChartView({ model }: { model: ReturnType<typeof useChartPresentation> }): React.ReactNode {
  const { colors } = useAppTheme();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, compact, max, values, monthLabels } = model.props;
      return ((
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
                fontSize="8"
                textAnchor="middle"
              >
                {compact(max * ratio)}
              </SvgText>
            </Fragment>
          ))}
          {values.map((value, index) => {
            const rowY = 30 + index * 38;
            const barWidth = Math.max(value ? 5 : 0, (value / max) * 280);
            return (
              <Fragment key={`value-group-${index}`}>
                <SvgText
                  key={`date-${index}`}
                  x="76"
                  y={rowY + 4}
                  fill={colors.muted}
                  fontSize="9"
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
                <SvgText
                  key={`amount-${index}`}
                  x={Math.min(392, 98 + barWidth)}
                  y={rowY + 4}
                  fill="#E91E63"
                  fontSize="9"
                >
                  {compact(value)}
                </SvgText>
              </Fragment>
            );
          })}
        </Svg>
      </View>
    </View>
  ));
    }
  }
}

export function RecentView({ model }: { model: ReturnType<typeof useRecentPresentation> }): React.ReactNode {
  const { colors } = useAppTheme();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, visibleTransactions, setShowPaidRecords, setShowReminders, setShowReceiptMembers, showPaidRecords, paidRecords, showReminders, reminderMembers, showReceiptMembers, monthlyPaidRecords, setReceiptPayment, ReceiptModal, receiptPayment } = model.props;
      return ((
    <>
      <View style={[s.panel, s.recentPanel]}>
        <Text style={s.panelTitle}>Recent Transactions</Text>
        {visibleTransactions.map((p) => (
          <View key={p.id} style={s.recent}>
            <View>
              <Text style={s.bold}>{p.member_name ?? "Member"}</Text>
              <Text style={s.muted}>{p.membership_plan_name ?? p.method}</Text>
            </View>
            <Text style={s.green}>
              + {formatCurrency(p.amount_cents, p.currency)}
            </Text>
          </View>
        ))}
      </View>
      <View style={[s.panel, s.quickPanel]}>
        <Text style={s.panelTitle}>Quick Actions</Text>
        <View style={s.quickRow}>
          {[
            ["wallet", "Record"],
            ["pricetag", "Discount"],
            ["notifications", "Reminder"],
            ["print", "Receipt"],
          ].map(([i, l]) => (
            <Pressable
              accessibilityRole="button"
              key={l}
              onPress={() => {
                if (l === "Record") setShowPaidRecords(true);
                if (l === "Reminder") setShowReminders(true);
                if (l === "Receipt") setShowReceiptMembers(true);
              }}
              style={({ pressed }) => [s.quick, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name={i as any} size={22} color="#E91E63" />
              <Text style={s.muted}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Modal
        transparent
        visible={showPaidRecords}
        animationType="fade"
        onRequestClose={() => setShowPaidRecords(false)}
      >
        <View style={s.recordsBackdrop}>
          <View style={s.recordsModal}>
            <View style={s.recordsHeader}>
              <View>
                <Text style={s.recordsTitle}>Paid Member Records</Text>
                <Text style={s.muted}>
                  {paidRecords.length} successful payments
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowPaidRecords(false)}>
                <Ionicons name="close" size={25} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={s.recordsList}>
              {paidRecords.map((payment) => (
                <View key={payment.id} style={s.recordCard}>
                  <View style={s.recordAvatar}>
                    <Ionicons name="person" size={20} color="#E91E63" />
                  </View>
                  <View style={s.recordCopy}>
                    <Text style={s.bold}>
                      {payment.member_name ?? "Member"}
                    </Text>
                    <Text style={s.muted}>
                      {payment.membership_plan_name ?? "No plan"} ·{" "}
                      {payment.method.toUpperCase()}
                    </Text>
                    <Text style={s.muted}>
                      {payment.paid_at
                        ? new Date(payment.paid_at).toLocaleDateString()
                        : "Date unavailable"}
                    </Text>
                  </View>
                  <View>
                    <Text style={s.green}>
                      {formatCurrency(payment.amount_cents, payment.currency)}
                    </Text>
                    <Text style={s.paidLabel}>PAID</Text>
                  </View>
                </View>
              ))}
              {!paidRecords.length ? (
                <Text style={s.emptyRecords}>No paid records found.</Text>
              ) : null}
            </ScrollView>
            <PrimaryButton
              title="Close"
              onPress={() => setShowPaidRecords(false)}
            />
          </View>
        </View>
      </Modal>
      <Modal
        transparent
        visible={showReminders}
        animationType="fade"
        onRequestClose={() => setShowReminders(false)}
      >
        <View style={s.recordsBackdrop}>
          <View style={s.recordsModal}>
            <View style={s.recordsHeader}>
              <Text style={s.recordsTitle}>Membership Reminders</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowReminders(false)}>
                <Ionicons name="close" size={25} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={s.recordsList}>
              {reminderMembers.map(({ member, days }) => (
                <View key={member.id} style={s.recordCard}>
                  <View style={s.recordCopy}>
                    <Text style={s.bold}>
                      {member.first_name} {member.last_name}
                    </Text>
                    <Text style={s.muted}>
                      {member.email ?? "No email"} ·{" "}
                      {member.phone ?? "No phone"}
                    </Text>
                    <Text style={s.muted}>
                      Expires {member.membership_ends_at}
                    </Text>
                  </View>
                  <Text style={days === 0 ? s.orange : s.green}>
                    {days === 0 ? "Today" : `${days} days left`}
                  </Text>
                </View>
              ))}
              {!reminderMembers.length ? (
                <Text style={s.emptyRecords}>
                  No memberships expire within 5 days.
                </Text>
              ) : null}
            </ScrollView>
            <PrimaryButton
              title="Close"
              onPress={() => setShowReminders(false)}
            />
          </View>
        </View>
      </Modal>
      <Modal
        transparent
        visible={showReceiptMembers}
        animationType="fade"
        onRequestClose={() => setShowReceiptMembers(false)}
      >
        <View style={s.recordsBackdrop}>
          <View style={s.recordsModal}>
            <View style={s.recordsHeader}>
              <View>
                <Text style={s.recordsTitle}>Paid Members This Month</Text>
                <Text style={s.muted}>Select a member to generate receipt</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShowReceiptMembers(false)}>
                <Ionicons name="close" size={25} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={s.recordsList}>
              {monthlyPaidRecords.map((payment) => (
                <Pressable accessibilityRole="button"
                  key={payment.id}
                  onPress={() => {
                    setShowReceiptMembers(false);
                    setReceiptPayment(payment);
                  }}
                  style={s.recordCard}
                >
                  <View style={s.recordAvatar}>
                    <Ionicons name="receipt" size={20} color="#E91E63" />
                  </View>
                  <View style={s.recordCopy}>
                    <Text style={s.bold}>
                      {payment.member_name ?? "Member"}
                    </Text>
                    <Text style={s.muted}>
                      {payment.membership_plan_name ?? "No plan"}
                    </Text>
                    <Text style={s.muted}>
                      {payment.paid_at
                        ? new Date(payment.paid_at).toLocaleDateString()
                        : ""}
                    </Text>
                  </View>
                  <Text style={s.green}>
                    {formatCurrency(payment.amount_cents, payment.currency)}
                  </Text>
                </Pressable>
              ))}
              {!monthlyPaidRecords.length ? (
                <Text style={s.emptyRecords}>
                  No fees were paid this month.
                </Text>
              ) : null}
            </ScrollView>
            <PrimaryButton
              title="Close"
              onPress={() => setShowReceiptMembers(false)}
            />
          </View>
        </View>
      </Modal>
      <ReceiptModal
        payment={receiptPayment}
        onClose={() => setReceiptPayment(null)}
        s={s}
      />
    </>
  ));
    }
  }
}

export function ReceiptModalView({ model }: { model: ReturnType<typeof useReceiptModalPresentation> }): React.ReactNode {
  const { colors } = useAppTheme();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onClose, s, payment, ReceiptDetail, paidDate, downloadReceipt, receiptNumber, printReceipt, shareReceipt } = model.props;
      return ((
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={s.recordsBackdrop}>
        <ScrollView
          style={s.receiptWorkspace}
          contentContainerStyle={s.receiptWorkspaceContent}
          nestedScrollEnabled
          showsVerticalScrollIndicator
        >
          <View style={s.receiptTop}>
            <Text style={s.receiptTitle}>Generate Receipt</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </Pressable>
          </View>
          <View style={s.receiptColumns}>
            <View style={s.receiptSidebar}>
              <View style={s.receiptMember}>
                <View style={s.recordAvatar}>
                  <Ionicons name="person" size={22} color="#E91E63" />
                </View>
                <View>
                  <Text style={s.receiptBold}>
                    {payment.member_name ?? "Member"}
                  </Text>
                  <Text style={s.receiptMuted}>
                    #{payment.member_id.slice(0, 10).toUpperCase()}
                  </Text>
                  <Text style={s.paidLabel}>ACTIVE MEMBER</Text>
                </View>
              </View>
              <Text style={s.receiptSectionTitle}>Payment Details</Text>
              <ReceiptDetail
                s={s}
                label="Membership Plan"
                value={payment.membership_plan_name ?? "No plan"}
              />
              <ReceiptDetail s={s} label="Payment Date" value={paidDate} />
              <ReceiptDetail
                s={s}
                label="Payment Method"
                value={payment.method.toUpperCase()}
              />
              <ReceiptDetail
                s={s}
                label="Transaction ID"
                value={
                  payment.provider_reference ??
                  payment.id.slice(0, 16).toUpperCase()
                }
              />
              <View style={s.totalBox}>
                <Text style={s.receiptMuted}>Total Paid</Text>
                <Text style={s.totalAmount}>
                  {formatCurrency(payment.amount_cents, payment.currency)}
                </Text>
                <PrimaryButton
                  title="Generate Receipt"
                  icon="receipt-outline"
                  onPress={downloadReceipt}
                />
              </View>
            </View>
            <View style={s.receiptPreview}>
              <View style={s.receiptBrandRow}>
                <View>
                  <Text style={s.receiptBrand}>PULSEFIT</Text>
                  <Text style={s.receiptBrandSub}>ENTERPRISE</Text>
                </View>
                <View>
                  <Text style={s.receiptHeading}>Receipt</Text>
                  <Text style={s.receiptMuted}>#{receiptNumber}</Text>
                </View>
              </View>
              <Text style={s.receiptBold}>PulseFit Gym</Text>
              <Text style={s.receiptMuted}>
                123 Fitness Street, Pune, Maharashtra 411001\nPhone: +91 98765
                43210 | Email: info@pulsefit.com
              </Text>
              <View style={s.receiptDivider} />
              <Text style={s.receiptSectionTitle}>Member Details</Text>
              <ReceiptDetail
                s={s}
                label="Name"
                value={payment.member_name ?? "Member"}
              />
              <ReceiptDetail
                s={s}
                label="Member ID"
                value={payment.member_id.slice(0, 12).toUpperCase()}
              />
              <View style={s.receiptDivider} />
              <Text style={s.receiptSectionTitle}>Payment Details</Text>
              <ReceiptDetail
                s={s}
                label="Membership Plan"
                value={payment.membership_plan_name ?? "No plan"}
              />
              <ReceiptDetail s={s} label="Payment Date" value={paidDate} />
              <ReceiptDetail
                s={s}
                label="Payment Method"
                value={payment.method.toUpperCase()}
              />
              <ReceiptDetail
                s={s}
                label="Transaction ID"
                value={
                  payment.provider_reference ??
                  payment.id.slice(0, 16).toUpperCase()
                }
              />
              <View style={s.receiptTotalRow}>
                <Text style={s.receiptSectionTitle}>Total Paid</Text>
                <Text style={s.totalAmount}>
                  {formatCurrency(payment.amount_cents, payment.currency)}
                </Text>
              </View>
              <Text style={s.receiptThanks}>
                Thank you for being with PulseFit!{"\n"}Stay fit, stay healthy.
              </Text>
              <View style={s.signatureBlock}>
                <Text style={s.signature}>PulseFit</Text>
                <Text style={s.receiptMuted}>Authorized Signature</Text>
              </View>
            </View>
          </View>
          <View style={s.receiptActions}>
            <PrimaryButton
              title="Download"
              icon="download-outline"
              variant="secondary"
              onPress={downloadReceipt}
            />
            <PrimaryButton
              title="Print"
              icon="print-outline"
              variant="secondary"
              onPress={printReceipt}
            />
            <PrimaryButton
              title="Share"
              icon="share-social-outline"
              onPress={() => {
                void shareReceipt();
              }}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  ));
    }
  }
}

export function ReceiptDetailView({ model }: { model: ReturnType<typeof useReceiptDetailPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { s, label, value } = model.props;
      return ((
  <View style={s.receiptDetail}>
    <Text style={s.receiptMuted}>{label}</Text>
    <Text style={s.receiptDetailValue}>{value}</Text>
  </View>
));
    }
  }
}
