import { Ionicons } from "@expo/vector-icons";
import type * as React from "react";
import { Linking, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  useMemberListScreenPresentation,
  useMemberRowPresentation,
  useMemberStatPresentation,
} from "../../../../screens/saas/MemberListScreen";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import { getApiErrorMessage } from "../../../../services/api/client";
import { relatedDisplayName } from "../../../../utils/displayNames";
import { formatDate, initials } from "../../../../utils/formatters";
import { DataState } from "../../components/DataState";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { Screen } from "../../components/Screen";
import { createReferenceMemberListStyles } from "../../styles/screens/saas/MemberListScreen.styles";

type MemberFilter = "all" | "active" | "inactive" | "expired" | "frozen";

export function MemberListScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberListScreenPresentation>;
}): React.ReactNode {
  const insets = useSafeAreaInsets();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "view3": {
      const {
        compact,
        membersQuery,
        isTrainer,
        colors,
        setSearch,
        setPage,
        search,
        setMemberFilter,
        memberFilter,
        canManageMembers,
        navigation,
        activeCount,
        inactiveCount = 0,
        frozenCount = 0,
        newThisMonthCount,
        expiredCount,
        setSortDirection,
        sortDirection,
        notice,
        deleteMember,
        visibleMembers,
        MemberRow,
        confirmDelete,
        page,
        pendingClaimsCount = 0,
      } = model.props;

      const s = createReferenceMemberListStyles(colors);
      const totalMembersCount = membersQuery.data?.length ?? 0;
      const activeMembersCount = activeCount ?? 0;
      const newMonthMembersCount = newThisMonthCount ?? 0;
      const expiredMembersCount = expiredCount ?? 0;
      const hasActiveFilters = Boolean(search.trim()) || memberFilter !== "all";

      const filterTabs: Array<{ key: MemberFilter; label: string }> = [
        { key: "all", label: `All (${totalMembersCount})` },
        { key: "active", label: `Active (${activeMembersCount})` },
        { key: "expired", label: `Expired (${expiredMembersCount})` },
        { key: "inactive", label: `Inactive (${inactiveCount})` },
        { key: "frozen", label: `Frozen (${frozenCount})` },
      ];

      return (
        <Screen
          reference={false}
          scroll
          noPadding
          contentContainerStyle={{
            backgroundColor: colors.background,
            minHeight: "100%",
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: 120,
          }}
          refreshControl={
            <RefreshControl
              refreshing={membersQuery.isFetching}
              onRefresh={() => {
                void membersQuery.refetch();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* Compact Header */}
          <View style={s.headerRow}>
            <View style={s.headerLeft}>
              <Text accessibilityRole="header" style={s.title}>
                {isTrainer ? "Clients" : "Members"}
              </Text>
              <Text style={s.subtitle} numberOfLines={1}>
                {isTrainer ? "Your assigned coaching clients" : "Manage gym roster, plans & expiry"}
              </Text>
            </View>
            {canManageMembers ? (
              <View style={s.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Member claims"
                  onPress={() => navigation.navigate("MemberClaims")}
                  style={s.headerClaimsBtn}
                >
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                  {pendingClaimsCount > 0 ? <View style={s.claimsDot} /> : null}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Invite member"
                  onPress={() => navigation.navigate("Invitations", { defaultRole: "member" })}
                  style={s.addMemberButton}
                >
                  <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
                  <Text style={s.addMemberText}>Invite</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Pending Member Claims Alert Strip */}
          {canManageMembers && pendingClaimsCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Review ${pendingClaimsCount} pending member claims`}
              onPress={() => navigation.navigate("MemberClaims")}
              style={s.claimsBanner}
            >
              <View style={s.claimsBannerIcon}>
                <Ionicons name="shield-checkmark-outline" size={17} color={colors.primary} />
              </View>
              <View style={s.claimsBannerBody}>
                <Text style={s.claimsBannerTitle}>Pending Member Claims</Text>
                <Text style={s.claimsBannerSub} numberOfLines={1}>
                  Tap to approve or review onboarding requests
                </Text>
              </View>
              <View style={s.claimsCountPill}>
                <Text style={s.claimsCountText}>{pendingClaimsCount}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}

          {/* Single-Row 4-Metric Glance Bar */}
          <View style={s.glanceCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show all members"
              onPress={() => {
                setMemberFilter("all");
                setPage(0);
              }}
              style={s.glanceCell}
            >
              <Text style={s.glanceValue}>{totalMembersCount}</Text>
              <Text style={s.glanceLabel} numberOfLines={1}>
                Total
              </Text>
            </Pressable>

            <View style={s.glanceDivider} />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter active members"
              onPress={() => {
                setMemberFilter("active");
                setPage(0);
              }}
              style={s.glanceCell}
            >
              <Text style={[s.glanceValue, { color: "#34C759" }]}>{activeMembersCount}</Text>
              <Text style={s.glanceLabel} numberOfLines={1}>
                Active
              </Text>
            </Pressable>

            <View style={s.glanceDivider} />

            <View style={s.glanceCell}>
              <Text style={[s.glanceValue, { color: "#007AFF" }]}>{newMonthMembersCount}</Text>
              <Text style={s.glanceLabel} numberOfLines={1}>
                New
              </Text>
            </View>

            <View style={s.glanceDivider} />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter expired members"
              onPress={() => {
                setMemberFilter("expired");
                setPage(0);
              }}
              style={s.glanceCell}
            >
              <Text style={[s.glanceValue, { color: "#FF3B30" }]}>{expiredMembersCount}</Text>
              <Text style={s.glanceLabel} numberOfLines={1}>
                Expired
              </Text>
            </Pressable>
          </View>

          {/* Streamlined Full-Width Search + Sort Row */}
          <View style={s.searchToolbarRow}>
            <View style={s.searchContainer}>
              <Ionicons name="search-outline" size={18} color={colors.subtle} />
              <TextInput
                autoCapitalize="none"
                maxLength={120}
                onChangeText={(value) => {
                  setSearch(value);
                  setPage(0);
                }}
                placeholder="Search name, phone, or email..."
                placeholderTextColor={colors.subtle}
                style={s.searchInput}
                accessibilityLabel="Search members"
                value={search}
              />
              {search ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => {
                    setSearch("");
                    setPage(0);
                  }}
                  style={{ padding: 4 }}
                >
                  <Ionicons name="close-circle" size={18} color={colors.subtle} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle sort direction"
              onPress={() => setSortDirection((value: "az" | "za") => (value === "az" ? "za" : "az"))}
              style={s.pillActionButton}
            >
              <Ionicons name="swap-vertical-outline" size={16} color={colors.ink} />
              <Text style={s.pillActionText}>{sortDirection === "az" ? "A–Z" : "Z–A"}</Text>
            </Pressable>
          </View>

          {/* Status Filter Pills */}
          <View accessibilityRole="tablist" style={s.tabsStripContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.tabsStrip}
            >
              {filterTabs.map(({ key, label }) => {
                const isSelected = memberFilter === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setMemberFilter(key);
                      setPage(0);
                    }}
                    style={isSelected ? s.tabActive : s.tabInactive}
                  >
                    <Text style={isSelected ? s.tabActiveText : s.tabInactiveText}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {notice || deleteMember.error ? (
            <View style={s.bannerWrap}>
              <NoticeBanner message={notice} />
              <NoticeBanner
                message={deleteMember.error ? getApiErrorMessage(deleteMember.error) : null}
                tone="error"
              />
            </View>
          ) : null}

          <View style={{ paddingHorizontal: 16 }}>
            <DataState
              loading={membersQuery.isLoading}
              error={membersQuery.error ? getApiErrorMessage(membersQuery.error) : null}
              empty={!membersQuery.isLoading && visibleMembers.length === 0}
              emptyTitle={hasActiveFilters ? "No members match" : "No members found"}
              emptyMessage={
                hasActiveFilters
                  ? "Clear your search or choose another status filter."
                  : isTrainer
                    ? "No members are currently assigned to you."
                    : "Invite your first member to start managing this gym."
              }
              emptyActionLabel={
                hasActiveFilters
                  ? "Clear Filters"
                  : canManageMembers
                    ? "Invite Member"
                    : undefined
              }
              onEmptyAction={
                hasActiveFilters
                  ? () => {
                      setSearch("");
                      setMemberFilter("all");
                      setPage(0);
                    }
                  : canManageMembers
                    ? () => navigation.navigate("Invitations", { defaultRole: "member" })
                    : undefined
              }
            />
          </View>

          {/* Clean Full-Width Mobile Member Cards */}
          {visibleMembers.map((item) => (
            <MemberRow
              key={item.id}
              member={item}
              compact={compact}
              isDeleting={deleteMember.isPending}
              onView={() => navigation.navigate("MemberProfile", { memberId: item.id })}
              onPass={() => navigation.navigate("Attendance")}
              onEdit={canManageMembers ? () => navigation.navigate("EditMember", { memberId: item.id }) : undefined}
              onDelete={canManageMembers ? () => confirmDelete(item) : undefined}
            />
          ))}

          {/* Pagination */}
          {page > 0 || totalMembersCount >= 50 ? (
            <View style={s.paginationRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous page"
                accessibilityState={{ disabled: page === 0 || membersQuery.isFetching }}
                disabled={page === 0 || membersQuery.isFetching}
                onPress={() => setPage((v: number) => Math.max(0, v - 1))}
                style={[
                  s.pageButton,
                  (page === 0 || membersQuery.isFetching) && s.pageButtonDisabled,
                ]}
              >
                <Text style={s.pageButtonText}>Previous</Text>
              </Pressable>
              <Text style={s.pageIndicator}>Page {page + 1}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next page"
                accessibilityState={{ disabled: totalMembersCount < 50 || membersQuery.isFetching }}
                disabled={totalMembersCount < 50 || membersQuery.isFetching}
                onPress={() => setPage((v: number) => v + 1)}
                style={[
                  s.pageButton,
                  (totalMembersCount < 50 || membersQuery.isFetching) && s.pageButtonDisabled,
                ]}
              >
                <Text style={s.pageButtonText}>Next</Text>
              </Pressable>
            </View>
          ) : null}
        </Screen>
      );
    }
  }
}

export function MemberRowView({
  model,
}: {
  model: ReturnType<typeof useMemberRowPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { fullName, onView, member, membership, colors, onEdit, onDelete, isDeleting } = model.props;
      const s = createReferenceMemberListStyles(colors);

      const avatarInitials = (initials(fullName) || "--").slice(0, 2).toUpperCase();
      const planName = member.membership_plan_name || "No Plan";
      const isPremium = planName.toLowerCase().includes("premium");
      const rawStatus = String(member.status || "active").toLowerCase();
      const isExpired = membership?.tone === "danger" || rawStatus === "expired";

      const statusMeta = isExpired
        ? { label: "Expired", fg: "#FF3B30", bg: "rgba(255, 59, 48, 0.12)" }
        : rawStatus === "frozen"
          ? { label: "Frozen", fg: "#007AFF", bg: "rgba(0, 122, 255, 0.12)" }
          : rawStatus === "inactive"
            ? { label: "Inactive", fg: colors.textSecondary, bg: colors.surfaceSecondary }
            : { label: "Active", fg: "#34C759", bg: "rgba(52, 199, 89, 0.12)" };

      const avatarTone = isExpired
        ? { bg: "rgba(255, 59, 48, 0.12)", fg: "#FF3B30" }
        : rawStatus === "frozen"
          ? { bg: "rgba(0, 122, 255, 0.12)", fg: "#007AFF" }
          : rawStatus === "inactive"
            ? { bg: colors.surfaceSecondary, fg: colors.textSecondary }
            : { bg: colors.primarySoft, fg: colors.primary };

      const formattedExpiry = member.membership_ends_at
        ? formatDate(member.membership_ends_at)
        : "No expiry set";
      const daysLeft = member.membership_ends_at
        ? Math.ceil(
            (new Date(member.membership_ends_at).getTime() - Date.now()) / 86400000,
          )
        : null;
      const remainingLabel =
        daysLeft == null
          ? null
          : daysLeft <= 0
            ? { text: "Expired", color: "#FF3B30" }
            : daysLeft <= 7
              ? { text: `${daysLeft}d left`, color: "#E91E63" }
              : { text: `${daysLeft}d left`, color: "#34C759" };

      const contactInfo = member.phone || member.email || "No contact info";
      const trainerDisplay = relatedDisplayName(member.trainer_name, "Unassigned");

      return (
        <View style={s.memberCard}>
          {/* Top Identity Row (Tap opens Member Profile) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View ${fullName}`}
            onPress={onView}
            style={s.memberCardTop}
          >
            <View style={[s.avatarCircle, { backgroundColor: avatarTone.bg }]}>
              <Text style={[s.avatarText, { color: avatarTone.fg }]}>{avatarInitials}</Text>
            </View>

            <View style={s.identityBox}>
              <View style={s.nameStatusRow}>
                <Text numberOfLines={1} style={s.memberName}>
                  {fullName}
                </Text>
                <View style={[s.statusPill, { backgroundColor: statusMeta.bg }]}>
                  <View style={[s.statusDot, { backgroundColor: statusMeta.fg }]} />
                  <Text style={[s.statusPillText, { color: statusMeta.fg }]}>
                    {statusMeta.label}
                  </Text>
                </View>
              </View>
              <Text numberOfLines={1} style={s.contactLine}>
                {contactInfo}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Pressable>

          {/* Plan & Expiry Strip */}
          <View style={s.cardInfoRow}>
            <View style={s.cardInfoLeft}>
              <View style={isPremium ? s.planBadgePremium : s.planBadgeBasic}>
                <Text style={isPremium ? s.planBadgePremiumText : s.planBadgeBasicText} numberOfLines={1}>
                  {planName}
                </Text>
              </View>
              <Text numberOfLines={1} style={s.trainerText}>
                Trainer: {trainerDisplay}
              </Text>
            </View>

            <View style={s.cardInfoRight}>
              <Text style={s.expiryDateText} numberOfLines={1}>
                {member.membership_ends_at ? `Exp: ${formattedExpiry}` : formattedExpiry}
              </Text>
              {remainingLabel ? (
                <Text style={[s.expirySubText, { color: remainingLabel.color }]}>
                  {remainingLabel.text}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Bottom Quick-Action Row */}
          <View style={s.cardActionsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Profile ${fullName}`}
              onPress={onView}
              style={s.actionChipBtn}
            >
              <Ionicons name="person-outline" size={14} color={colors.ink} />
              <Text style={s.actionChipText}>Profile</Text>
            </Pressable>

            {onEdit ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${fullName}`}
                onPress={onEdit}
                style={s.actionChipBtn}
              >
                <Ionicons name="create-outline" size={14} color={colors.ink} />
                <Text style={s.actionChipText}>Edit</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Contact ${fullName}`}
              onPress={() => {
                if (member.phone) {
                  void Linking.openURL(`tel:${member.phone}`);
                } else if (member.email) {
                  void Linking.openURL(`mailto:${member.email}`);
                } else {
                  onView();
                }
              }}
              style={s.actionIconBtn}
            >
              <Ionicons
                name={member.phone ? "call-outline" : "mail-outline"}
                size={16}
                color={colors.ink}
              />
            </Pressable>

            {onDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Deactivate ${fullName}`}
                accessibilityState={{ disabled: isDeleting }}
                disabled={isDeleting}
                onPress={onDelete}
                style={[s.actionDeleteBtn, isDeleting && { opacity: 0.5 }]}
              >
                <Ionicons name="ban-outline" size={16} color="#FF3B30" />
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    }
  }
}

export function MemberStatView({
  model,
}: {
  model: ReturnType<typeof useMemberStatPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles, tone, icon, label, value } = model.props;
      return (
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: `${tone}33` }]}>
            <Ionicons name={icon} size={23} color={tone} />
          </View>
          <View style={{ minWidth: 0, gap: 2 }}>
            <Text style={styles.statLabel}>{label}</Text>
            <Text style={styles.statValue}>{value}</Text>
            <Text style={styles.statTrend}>↑ Live data</Text>
          </View>
        </View>
      );
    }
  }
}
