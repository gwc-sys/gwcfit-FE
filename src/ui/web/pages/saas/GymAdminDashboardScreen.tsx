import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, Text, useWindowDimensions, View } from "react-native";
import { DataState } from "../../components/DataState";
import { MetricCard } from "../../components/MetricCard";
import { PulseDashboardLayout } from "../../../../components/dashboard/PulseDashboardLayout";
import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { createStyles as createWebStyles } from "../../styles/pages/saas/GymAdminDashboardScreen.styles";
import { relatedDisplayName } from "../../../../utils/displayNames";
import { formatCurrency, formatDate, formatRole, initials, memberStatusTone } from "../../../../utils/formatters";
import type * as React from "react";
import type { useGymAdminDashboardScreenPresentation } from "../../../../screens/saas/GymAdminDashboardScreen";

function formatCompactMemberCode(code?: string | null): string {
  if (!code) return "No ID";
  const trimmed = String(code).trim();
  if (!trimmed) return "No ID";
  if (trimmed.length <= 14) return trimmed;
  return `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}`;
}

function formatStatusLabel(status?: string | null): string {
  const clean = String(status ?? "active").trim();
  if (!clean) return "Active";
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function formatExpiryDisplay(iso?: string | null): { text: string; hasDate: boolean } {
  if (!iso) return { text: "No expiry set", hasDate: false };
  const formatted = formatDate(iso);
  if (!formatted || formatted === "Not set" || formatted === "Invalid Date") {
    return { text: "No expiry set", hasDate: false };
  }
  return { text: formatted, hasDate: true };
}

export function GymAdminDashboardScreenView({ model }: { model: ReturnType<typeof useGymAdminDashboardScreenPresentation> }): React.ReactNode {
  const { colors } = useAppTheme();
  const webStyles = useMemo(() => createWebStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "other">("all");

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { GymOwnerDashboardContent, navigation, statsQuery, recentMembers, recentStaff, userCounts, plansQuery, paymentsQuery, attendanceQuery, workoutsQuery } = model.props;
      return ((
      <GymOwnerDashboardContent
        navigation={navigation}
        stats={statsQuery.data}
        members={recentMembers}
        staff={recentStaff}
        userCounts={userCounts}
        plans={plansQuery.data ?? []}
        payments={paymentsQuery.data ?? []}
        attendance={attendanceQuery.data ?? []}
        workouts={workoutsQuery.data ?? []}
      />
    ));
    }
    case "view2": {
      const {
        dashboardCopy,
        isRefreshing,
        statsQuery,
        membersQuery,
        paymentsQuery,
        plansQuery,
        staffQuery,
        userCountsQuery,
        attendanceQuery,
        user,
        navigation,
        canManageReports,
        styles,
        canManageStaff,
        userCounts,
        canManageMembers,
        canManageAttendance,
        canManagePayments,
        canManageMembershipPlans,
        canManageTrainers,
        paymentStats,
        recentMembers,
        recentStaff,
        roleTone,
      } = model.props;

      const isDesktop = width >= 1080;
      const isTablet = width >= 640 && width < 1080;
      const isTableLayout = width >= 860;

      const todayKey = new Date().toISOString().slice(0, 10);
      const attendanceList = attendanceQuery?.data ?? [];
      const checkinsToday = attendanceList.filter(
        (item: any) => String(item.check_in_at ?? "").slice(0, 10) === todayKey,
      ).length;
      const activeMemberCount = recentMembers.filter(
        (m: any) => String(m.status ?? "").toLowerCase() === "active" || m.is_active,
      ).length;
      const otherMemberCount = Math.max(0, recentMembers.length - activeMemberCount);
      const plansCount = plansQuery.data?.length ?? 0;

      const baseQuickActions = [
        canManageMembers
          ? {
              key: "add-member",
              icon: "person-add-outline" as const,
              title: "Add Member",
              subtitle: "Create new profile",
              bg: colors.primarySoft,
              fg: colors.primary,
              onPress: () => navigation.navigate("AddMember"),
            }
          : null,
        canManageAttendance
          ? {
              key: "attendance",
              icon: "qr-code-outline" as const,
              title: "Attendance",
              subtitle: "Check-in & desk logs",
              bg: colors.successSoft,
              fg: colors.success,
              onPress: () => navigation.navigate("Attendance"),
            }
          : null,
        canManagePayments
          ? {
              key: "payments",
              icon: "card-outline" as const,
              title: "Record Payment",
              subtitle: "Collect dues & receipts",
              bg: colors.primarySoft,
              fg: colors.primary,
              onPress: () => navigation.navigate("Payments"),
            }
          : null,
        canManageTrainers
          ? {
              key: "trainers",
              icon: "barbell-outline" as const,
              title: "Trainers",
              subtitle: "Coaching roster",
              bg: colors.linkSoft,
              fg: colors.link,
              onPress: () => navigation.navigate("Trainers"),
            }
          : null,
        canManageStaff
          ? {
              key: "staff",
              icon: "people-circle-outline" as const,
              title: "Gym Users",
              subtitle: "Manage all accounts",
              bg: colors.linkSoft,
              fg: colors.link,
              onPress: () => navigation.navigate("Staff"),
            }
          : null,
      ].filter((item): item is NonNullable<typeof item> => Boolean(item));

      const quickActions =
        canManageMembershipPlans && baseQuickActions.length < 4
          ? [
              ...baseQuickActions,
              {
                key: "plans",
                icon: "pricetag-outline" as const,
                title: "Membership Plans",
                subtitle: `${plansCount} active offerings`,
                bg: colors.primarySoft,
                fg: colors.primary,
                onPress: () => navigation.navigate("MembershipPlans"),
              },
            ]
          : baseQuickActions;

      const kpiCards = [
        {
          key: "active-members",
          label: "Active Members",
          value: String(activeMemberCount),
          footer: `${recentMembers.length} total members`,
          icon: "people-outline" as const,
          bg: colors.primarySoft,
          fg: colors.primary,
          onPress: () => navigation.navigate("MemberList"),
        },
        {
          key: "checkins-today",
          label: "Check-ins Today",
          value: String(checkinsToday),
          footer: "Recorded today",
          icon: "checkmark-done-outline" as const,
          bg: colors.successSoft,
          fg: colors.success,
          onPress: () => navigation.navigate("Attendance"),
        },
        {
          key: "pending-payments",
          label: "Pending Payments",
          value: String(paymentStats.pending),
          footer: `${paymentStats.paid} paid · ${paymentStats.pending === 0 ? "All clear" : "Needs follow-up"}`,
          icon: "card-outline" as const,
          bg: paymentStats.pending > 0 ? colors.dangerSoft : colors.linkSoft,
          fg: paymentStats.pending > 0 ? colors.danger : colors.link,
          onPress: () => navigation.navigate("Payments"),
        },
        {
          key: "membership-plans",
          label: "Membership Plans",
          value: String(plansCount),
          footer: "Active offerings",
          icon: "pricetag-outline" as const,
          bg: colors.primarySoft,
          fg: colors.primary,
          onPress: () => navigation.navigate("MembershipPlans"),
        },
      ];

      const kpiGridStyle = ({
        display: "grid",
        gridTemplateColumns: isDesktop
          ? "repeat(4, minmax(0, 1fr))"
          : isTablet
            ? "repeat(2, minmax(0, 1fr))"
            : "minmax(0, 1fr)",
        gap: 14,
      } as any);

      const desktopActionCols = quickActions.length <= 4 ? Math.max(quickActions.length, 1) : 3;
      const quickActionsGridStyle = ({
        display: "grid",
        gridTemplateColumns: isDesktop
          ? `repeat(${desktopActionCols}, minmax(0, 1fr))`
          : isTablet
            ? "repeat(2, minmax(0, 1fr))"
            : "minmax(0, 1fr)",
        gap: 14,
      } as any);

      const filteredMembers = recentMembers.filter((member: any) => {
        const isMemberActive =
          String(member.status ?? "").toLowerCase() === "active" || Boolean(member.is_active);
        if (statusFilter === "active" && !isMemberActive) return false;
        if (statusFilter === "other" && isMemberActive) return false;
        return true;
      });

      const resolveStatusColors = (tone: "success" | "warning" | "danger" | "neutral" | "info") => {
        if (tone === "success") return { bg: colors.successSoft, fg: colors.success };
        if (tone === "danger") return { bg: colors.dangerSoft, fg: colors.danger };
        if (tone === "info") return { bg: colors.linkSoft, fg: colors.link };
        if (tone === "warning") return { bg: colors.primarySoft, fg: colors.primary };
        return { bg: colors.disabledSurface, fg: colors.textSecondary };
      };

      const displayedMembers = statusFilter !== "all" ? filteredMembers : filteredMembers.slice(0, 12);

      return ((
    <PulseDashboardLayout
      activeLabel="Dashboard"
      roleLabel={dashboardCopy.headerTitle.replace(" Dashboard", "")}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            statsQuery.refetch();
            membersQuery.refetch();
            paymentsQuery.refetch();
            plansQuery.refetch();
            staffQuery.refetch();
            userCountsQuery.refetch();
            attendanceQuery?.refetch?.();
          }}
        />
      }
    >
      <View style={[webStyles.dashboardStack, { paddingTop: 12 }]}>

      {canManageReports ? (
        <>
          <DataState
            loading={statsQuery.isLoading}
            error={
              statsQuery.error ? getApiErrorMessage(statsQuery.error) : null
            }
          />
          {statsQuery.data ? (
            <View style={styles.metrics}>
              <MetricCard
                label="Active Members"
                value={String(statsQuery.data.active_members)}
                icon="people-outline"
                trend="+12% this month"
                tone="success"
              />
              <MetricCard
                label="Check-ins"
                value={String(statsQuery.data.checkins_today)}
                icon="walk-outline"
                trend="Today"
                tone="info"
              />
              <MetricCard
                label="Revenue"
                value={formatCurrency(statsQuery.data.revenue_cents_this_month)}
                icon="card-outline"
                trend="This month"
                tone="warning"
              />
              <MetricCard
                label="Trainers"
                value={String(statsQuery.data.trainers)}
                icon="barbell-outline"
                trend="Staff"
                tone="primary"
              />
            </View>
          ) : null}
        </>
      ) : null}

      {canManageStaff ? (
        <>
          <DataState
            loading={userCountsQuery.isLoading}
            error={
              userCountsQuery.error
                ? getApiErrorMessage(userCountsQuery.error)
                : null
            }
          />
          {userCountsQuery.data ? (
            <View style={styles.metrics}>
              <MetricCard
                label="Total Users"
                value={String(userCounts.total)}
                icon="people-circle-outline"
                trend="This gym"
                tone="primary"
              />
              <MetricCard
                label="Members"
                value={String(userCounts.member)}
                icon="id-card-outline"
                trend="Member accounts"
                tone="success"
              />
              <MetricCard
                label="Trainers"
                value={String(userCounts.trainer)}
                icon="barbell-outline"
                trend="Coach accounts"
                tone="info"
              />
              <MetricCard
                label="Reception"
                value={String(userCounts.receptionist)}
                icon="headset-outline"
                trend="Front desk"
                tone="warning"
              />
            </View>
          ) : null}
        </>
      ) : null}

      {!canManageReports && !canManageStaff ? (
        <View style={kpiGridStyle}>
          {kpiCards.map((card) => (
            <Pressable
              key={card.key}
              accessibilityRole="button"
              accessibilityLabel={`${card.label}: ${card.value}`}
              onPress={card.onPress}
              style={(state: any) => [
                webStyles.kpiCard,
                state?.hovered && webStyles.kpiCardHovered,
              ]}
            >
              <View style={webStyles.kpiTopRow}>
                <Text style={webStyles.kpiLabel} numberOfLines={1}>
                  {card.label}
                </Text>
                <View style={[webStyles.kpiIconBadge, { backgroundColor: card.bg }]}>
                  <Ionicons name={card.icon} size={18} color={card.fg} />
                </View>
              </View>
              <Text style={webStyles.kpiValue} numberOfLines={1}>
                {card.value}
              </Text>
              <View style={webStyles.kpiFooterRow}>
                <Text style={webStyles.kpiFooterText} numberOfLines={1}>
                  {card.footer}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {quickActions.length > 0 ? (
        <View style={webStyles.sectionBlock}>
          <View style={webStyles.sectionHeaderRow}>
            <View>
              <Text style={webStyles.sectionTitle}>Quick Actions</Text>
              <Text style={webStyles.sectionSubtitle}>
                Jump straight to daily front-desk workflows
              </Text>
            </View>
          </View>
          <View style={quickActionsGridStyle}>
            {quickActions.map((action) => (
              <Pressable
                key={action.key}
                accessibilityRole="button"
                accessibilityLabel={action.title}
                onPress={action.onPress}
                style={(state: any) => [
                  webStyles.actionCard,
                  state?.hovered && webStyles.actionCardHovered,
                ]}
              >
                <View style={[webStyles.actionIconWrap, { backgroundColor: action.bg }]}>
                  <Ionicons name={action.icon} size={20} color={action.fg} />
                </View>
                <View style={webStyles.actionCopy}>
                  <Text style={webStyles.actionTitle} numberOfLines={1}>
                    {action.title}
                  </Text>
                  <Text style={webStyles.actionSubtitle} numberOfLines={1}>
                    {action.subtitle}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {canManageMembers ? (
        <View style={webStyles.directoryPanel}>
          <View style={webStyles.directoryHeader}>
            <View style={webStyles.directoryTitleGroup}>
              <Text style={webStyles.directoryKicker}>Members</Text>
              <View style={webStyles.directoryTitleRow}>
                <Text style={webStyles.directoryTitle}>Recent Members</Text>
                <View style={webStyles.countPill}>
                  <Text style={webStyles.countPillText}>{recentMembers.length}</Text>
                </View>
              </View>
            </View>
            <View style={webStyles.directoryHeaderActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add Member"
                onPress={() => navigation.navigate("AddMember")}
                style={webStyles.primaryCtaBtn}
              >
                <Ionicons name="person-add-outline" size={15} color={colors.white} />
                <Text style={webStyles.primaryCtaText}>Add Member</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View all members"
                onPress={() => navigation.navigate("MemberList")}
                style={webStyles.secondaryCtaBtn}
              >
                <Text style={webStyles.secondaryCtaText}>View all</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <View style={webStyles.toolbarRow}>
            <View style={webStyles.filterPillsRow}>
              {(
                [
                  { key: "all", label: `All (${recentMembers.length})` },
                  { key: "active", label: `Active (${activeMemberCount})` },
                  { key: "other", label: `Other (${otherMemberCount})` },
                ] as const
              ).map((pill) => {
                const isSelected = statusFilter === pill.key;
                return (
                  <Pressable
                    key={pill.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter members ${pill.label}`}
                    onPress={() => setStatusFilter(pill.key)}
                    style={[webStyles.filterPill, isSelected && webStyles.filterPillActive]}
                  >
                    <Text
                      style={[
                        webStyles.filterPillText,
                        isSelected && webStyles.filterPillTextActive,
                      ]}
                    >
                      {pill.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <DataState
            loading={membersQuery.isLoading}
            error={
              membersQuery.error ? getApiErrorMessage(membersQuery.error) : null
            }
            empty={!membersQuery.isLoading && recentMembers.length === 0}
            emptyTitle="No members found"
            emptyMessage="Add the first member profile for this gym."
            emptyActionLabel="Add Member"
            onEmptyAction={() => navigation.navigate("AddMember")}
          />

          {!membersQuery.isLoading && !membersQuery.error && recentMembers.length > 0 ? (
            displayedMembers.length === 0 ? (
              <View style={webStyles.emptyFilterWrap}>
                <Ionicons name="search-outline" size={24} color={colors.textSecondary} />
                <Text style={webStyles.emptyFilterTitle}>No matching members</Text>
                <Text style={webStyles.emptyFilterBody}>
                  No members match the selected status filter.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setStatusFilter("all");
                  }}
                  style={webStyles.secondaryCtaBtn}
                >
                  <Text style={webStyles.secondaryCtaText}>Show all members</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {isTableLayout ? (
                  <View style={webStyles.tableHeaderRow}>
                    <View style={webStyles.memberCol}>
                      <Text style={webStyles.tableHeaderCell}>Member</Text>
                    </View>
                    <View style={webStyles.planCol}>
                      <Text style={webStyles.tableHeaderCell}>Plan</Text>
                    </View>
                    <View style={webStyles.trainerCol}>
                      <Text style={webStyles.tableHeaderCell}>Trainer</Text>
                    </View>
                    <View style={webStyles.expiryCol}>
                      <Text style={webStyles.tableHeaderCell}>Valid Until</Text>
                    </View>
                    <View style={webStyles.statusCol}>
                      <Text style={webStyles.tableHeaderCell}>Status</Text>
                    </View>
                    <View style={webStyles.chevronCol} />
                  </View>
                ) : null}

                {displayedMembers.map((member: any, idx: number) => {
                  const fullName =
                    `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim() ||
                    "Member";
                  const memberInitial =
                    initials(fullName) || fullName.charAt(0).toUpperCase() || "M";
                  const planName = relatedDisplayName(member.membership_plan_name, "");
                  const trainerName = relatedDisplayName(member.trainer_name, "");
                  const expiry = formatExpiryDisplay(member.membership_ends_at);
                  const statusTone = memberStatusTone(member.status);
                  const statusColors = resolveStatusColors(statusTone);
                  const statusLabel = formatStatusLabel(member.status);
                  const isLast = idx === displayedMembers.length - 1;

                  if (!isTableLayout) {
                    return (
                      <Pressable
                        key={member.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Open member profile for ${fullName}`}
                        onPress={() =>
                          navigation.navigate("MemberProfile", { memberId: member.id })
                        }
                        style={(state: any) => [
                          webStyles.directoryRowCompact,
                          isLast && { borderBottomWidth: 0 },
                          state?.hovered && webStyles.directoryRowHovered,
                        ]}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                          <View style={webStyles.avatar}>
                            <Text style={webStyles.avatarText}>{memberInitial}</Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={webStyles.memberName} numberOfLines={1}>
                              {fullName}
                            </Text>
                            <Text style={webStyles.memberCodeText} numberOfLines={1}>
                              {formatCompactMemberCode(member.member_code)}
                            </Text>
                          </View>
                          <View style={[webStyles.statusPill, { backgroundColor: statusColors.bg }]}>
                            <View style={[webStyles.statusDot, { backgroundColor: statusColors.fg }]} />
                            <Text style={[webStyles.statusPillText, { color: statusColors.fg }]}>
                              {statusLabel}
                            </Text>
                          </View>
                        </View>
                        <View style={webStyles.compactMetaGrid}>
                          <Text style={webStyles.compactMetaItem} numberOfLines={1}>
                            {`Plan: ${planName || "Unassigned"}`}
                          </Text>
                          <Text style={webStyles.compactMetaItem} numberOfLines={1}>
                            {`Trainer: ${trainerName || "Unassigned"}`}
                          </Text>
                          <Text style={webStyles.compactMetaItem} numberOfLines={1}>
                            {`Valid: ${expiry.text}`}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  }

                  return (
                    <Pressable
                      key={member.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open member profile for ${fullName}`}
                      onPress={() =>
                        navigation.navigate("MemberProfile", { memberId: member.id })
                      }
                      style={(state: any) => [
                        webStyles.directoryRow,
                        isLast && { borderBottomWidth: 0 },
                        state?.hovered && webStyles.directoryRowHovered,
                      ]}
                    >
                      <View style={webStyles.memberCol}>
                        <View style={webStyles.avatar}>
                          <Text style={webStyles.avatarText}>{memberInitial}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={webStyles.memberName} numberOfLines={1}>
                            {fullName}
                          </Text>
                          <Text style={webStyles.memberCodeText} numberOfLines={1}>
                            {formatCompactMemberCode(member.member_code)}
                          </Text>
                        </View>
                      </View>

                      <View style={webStyles.planCol}>
                        {planName ? (
                          <View style={webStyles.planChip}>
                            <Text style={webStyles.planChipText} numberOfLines={1}>
                              {planName}
                            </Text>
                          </View>
                        ) : (
                          <Text style={webStyles.cellMuted} numberOfLines={1}>
                            Unassigned
                          </Text>
                        )}
                      </View>

                      <View style={webStyles.trainerCol}>
                        <Text
                          style={trainerName ? webStyles.cellValue : webStyles.cellMuted}
                          numberOfLines={1}
                        >
                          {trainerName || "Unassigned"}
                        </Text>
                      </View>

                      <View style={webStyles.expiryCol}>
                        <Text
                          style={expiry.hasDate ? webStyles.cellValue : webStyles.cellMuted}
                          numberOfLines={1}
                        >
                          {expiry.text}
                        </Text>
                      </View>

                      <View style={webStyles.statusCol}>
                        <View style={[webStyles.statusPill, { backgroundColor: statusColors.bg }]}>
                          <View style={[webStyles.statusDot, { backgroundColor: statusColors.fg }]} />
                          <Text style={[webStyles.statusPillText, { color: statusColors.fg }]}>
                            {statusLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={webStyles.chevronCol}>
                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )
          ) : null}
        </View>
      ) : null}

      {canManageStaff ? (
        <View style={webStyles.directoryPanel}>
          <View style={[webStyles.directoryHeader, { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }]}>
            <View style={webStyles.directoryTitleGroup}>
              <Text style={webStyles.directoryKicker}>Accounts</Text>
              <View style={webStyles.directoryTitleRow}>
                <Text style={webStyles.directoryTitle}>Recent Gym Users</Text>
                <View style={webStyles.countPill}>
                  <Text style={webStyles.countPillText}>{recentStaff.length}</Text>
                </View>
              </View>
            </View>
            <View style={webStyles.directoryHeaderActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View all gym users"
                onPress={() => navigation.navigate("Staff")}
                style={webStyles.secondaryCtaBtn}
              >
                <Text style={webStyles.secondaryCtaText}>View all</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <DataState
            loading={staffQuery.isLoading}
            error={
              staffQuery.error ? getApiErrorMessage(staffQuery.error) : null
            }
            empty={!staffQuery.isLoading && recentStaff.length === 0}
            emptyTitle="No gym users found"
            emptyMessage="Member, trainer, reception, and admin signups will appear here."
          />

          {!staffQuery.isLoading && !staffQuery.error && recentStaff.length > 0
            ? recentStaff.map((staffUser: any, idx: number) => {
                const statusColors = resolveStatusColors(roleTone(staffUser.role));
                const isLast = idx === recentStaff.length - 1;
                return (
                  <View
                    key={staffUser.id}
                    style={[
                      webStyles.directoryRow,
                      isLast && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={webStyles.memberCol}>
                      <View style={webStyles.avatar}>
                        <Text style={webStyles.avatarText}>{initials(staffUser.name)}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={webStyles.memberName} numberOfLines={1}>
                          {staffUser.name}
                        </Text>
                        <Text style={webStyles.memberCodeText} numberOfLines={1}>
                          {staffUser.email}
                        </Text>
                      </View>
                    </View>
                    <View style={webStyles.statusCol}>
                      <View style={[webStyles.statusPill, { backgroundColor: statusColors.bg }]}>
                        <View style={[webStyles.statusDot, { backgroundColor: statusColors.fg }]} />
                        <Text style={[webStyles.statusPillText, { color: statusColors.fg }]}>
                          {formatRole(staffUser.role)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            : null}
        </View>
      ) : null}
      </View>
    </PulseDashboardLayout>
  ));
    }
  }
}

export {
  GymOwnerDashboardContentView,
  OwnerProfileMenuView,
  ProfileMenuItemView,
  OwnerMetricView,
  DistributionRowView,
  SimpleChartView,
  StatusPanelView,
  PlansPanelView,
  RevenuePanelView,
  RecentMembersPanelView,
} from "./GymOwnerDashboardScreen";
