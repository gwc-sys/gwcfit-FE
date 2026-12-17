import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import type { ReactNode } from "react";

import { getApiErrorMessage } from "../../../../services/api/client";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { formatDate, initials } from "../../../../utils/formatters";
import type { useTrainerDashboardScreenPresentation } from "../../../../screens/saas/TrainerDashboardScreen";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { DataState } from "../../components/DataState";
import { Pressable } from "../../components/NativePressable";
import { Screen } from "../../components/Screen";
import { SegmentedControl } from "../../components/SegmentedControl";
import { getMobileGlassTokens } from "../../theme/theme";

type Props = { model: ReturnType<typeof useTrainerDashboardScreenPresentation> };
type Category = "Workouts" | "Nutrition" | "Attendance";

export function TrainerDashboardScreenView({ model }: Props): ReactNode {
  const { colors: c, isDark } = useAppTheme();
  const glass = getMobileGlassTokens(isDark);
  const [category, setCategory] = useState<Category>("Workouts");
  if (!model || model.kind !== "view1") return null;
  const p = model.props;
  const route = category === "Workouts" ? "WorkoutPlans" : category === "Nutrition" ? "DietPlans" : "Attendance";
  const query = category === "Workouts" ? p.workoutsQuery : category === "Nutrition" ? p.dietsQuery : p.attendanceQuery;
  const records = category === "Workouts" ? p.workoutPlans : category === "Nutrition" ? p.dietPlans : p.attendanceRecords;
  const refresh = () => {
    void p.membersQuery.refetch();
    void p.workoutsQuery.refetch();
    void p.dietsQuery.refetch();
    void p.attendanceQuery.refetch();
  };
  const heading = (title: string, action?: string, onPress?: () => void) => (
    <View style={s.sectionHeader}>
      <Text accessibilityRole="header" style={[s.sectionTitle, { color: c.ink }]}>{title}</Text>
      {action && onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={s.textButton}>
          <Text style={[s.actionText, { color: c.primary }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
  const summary = (label: string, value: number, unavailable: boolean) => (
    <View style={s.stat}>
      <Text style={[s.statNumber, { color: c.ink }]}>{unavailable ? "--" : value}</Text>
      <Text style={[s.caption, { color: glass.textSecondary }]}>{label}</Text>
    </View>
  );
  const primaryAction = (
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    target: string,
    params?: Record<string, unknown>,
  ) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      onPress={() => (params ? p.navigation.navigate(target, params) : p.navigation.navigate(target))}
      style={({ pressed }) => [s.shortcut, { opacity: pressed ? 0.68 : 1 }]}
    >
      <View style={[s.actionIcon, { backgroundColor: c.primarySoft }]}>
        <Ionicons name={icon} size={22} color={c.primary} />
      </View>
      <Text style={[s.shortcutLabel, { color: c.ink }]}>{title}</Text>
    </Pressable>
  );

  return (
    <Screen
      scroll
      keyboard
      reference={false}
      noPadding
      contentContainerStyle={s.page}
      refreshControl={<RefreshControl refreshing={p.isRefreshing} onRefresh={refresh} tintColor={c.primary} />}
    >
      <View style={s.topline}>
        <Text style={[s.eyebrow, { color: c.primary }]}>TRAINER WORKSPACE</Text>
        <View style={s.topActions}>
          <AdaptiveGlassSurface variant="regular" shape="circle" interactive>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              onPress={() => p.navigation.navigate("Notifications")}
              style={s.iconButton}
            >
              <Ionicons name="notifications-outline" size={21} color={c.ink} />
            </Pressable>
          </AdaptiveGlassSurface>
          <AdaptiveGlassSurface variant="tinted" shape="circle" interactive>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="My profile"
              onPress={() => p.navigation.navigate("AppTabs", { screen: "Profile" })}
              style={s.iconButton}
            >
              <Ionicons name="person-circle-outline" size={24} color={c.primary} />
            </Pressable>
          </AdaptiveGlassSurface>
        </View>
      </View>

      <Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>Today</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open attendance"
        onPress={() => p.navigation.navigate("Attendance")}
        style={s.dateButton}
      >
        <Text style={[s.date, { color: glass.textSecondary }]}>
          {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={glass.textSecondary} />
      </Pressable>

      {/* Opaque Apple Fitness Overview Card */}
      <View style={[s.overview, { backgroundColor: c.surface, borderColor: glass.hairline }]}>
        <View style={s.overviewTop}>
          <View style={s.flex}>
            <Text style={[s.caption, { color: glass.textSecondary }]}>TODAY · CHECK-INS</Text>
            <Text style={[s.attendanceNumber, { color: c.ink }]}>
              {p.attendanceQuery.isLoading || p.attendanceQuery.error ? "--" : p.todayAttendance}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => p.navigation.navigate("Attendance")}
            style={({ pressed }) => [
              s.recordButton,
              { backgroundColor: c.primaryButton, opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text style={s.recordLabel}>Record</Text>
          </Pressable>
        </View>
        <View style={[s.stats, { borderTopColor: glass.hairline }]}>
          {summary("Clients", p.assignedMemberCount, p.membersQuery.isLoading || !!p.membersQuery.error)}
          {summary("Active", p.activeMemberCount, p.membersQuery.isLoading || !!p.membersQuery.error)}
          {summary("Completed", p.completedSessions, p.attendanceQuery.isLoading || !!p.attendanceQuery.error)}
        </View>
      </View>

      {heading("Quick actions")}
      <View style={[s.shortcutsCard, { backgroundColor: c.surface, borderColor: glass.hairline }]}>
        <View style={s.shortcuts}>
          {primaryAction("Workouts", "barbell-outline", "WorkoutPlans")}
          {primaryAction("Diets", "nutrition-outline", "DietPlans")}
          {primaryAction("Attendance", "calendar-outline", "Attendance")}
          {primaryAction("Clients", "people-outline", "MemberList")}
          {primaryAction("Messages", "chatbubble-ellipses-outline", "Notifications")}
          {primaryAction("My ratings", "star-outline", "Profile", { view: "ratings" })}
        </View>
      </View>

      {heading("Your clients", "See all", () => p.navigation.navigate("MemberList"))}
      <AdaptiveGlassSurface variant="regular" shape="capsule" interactive style={s.searchShell}>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={glass.textSecondary} />
          <TextInput
            accessibilityLabel="Search clients"
            placeholder="Search clients"
            placeholderTextColor={glass.textTertiary}
            value={p.search}
            onChangeText={p.setSearch}
            autoCorrect={false}
            style={[s.searchInput, { color: c.ink }]}
          />
          {p.search ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => p.setSearch("")}
              style={s.iconButton}
            >
              <Ionicons name="close-circle" size={18} color={glass.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </AdaptiveGlassSurface>

      <DataState
        compact
        loading={p.membersQuery.isLoading}
        error={p.membersQuery.error ? getApiErrorMessage(p.membersQuery.error) : null}
        empty={!p.membersQuery.isLoading && !p.assignedMembers.length}
        emptyTitle={p.search ? "No matching clients" : "Your client list starts here"}
        emptyMessage={p.search ? "Try another name." : "Assigned members will appear here."}
      />
      {!p.membersQuery.isLoading && !p.membersQuery.error && p.assignedMembers.length > 0 ? (
        <View style={[s.listCard, { backgroundColor: c.surface, borderColor: glass.hairline }]}>
          {p.assignedMembers.slice(0, 5).map((member, index, arr) => {
            const planStatus = p.clientPlanStatusByMemberId?.[member.id];
            return (
              <Pressable
                key={member.id}
                accessibilityRole="button"
                onPress={() => p.navigation.navigate("MemberProfile", { memberId: member.id })}
                style={({ pressed }) => [
                  s.client,
                  index < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.hairline },
                  pressed && { opacity: 0.68 },
                ]}
              >
                <View style={[s.avatar, { backgroundColor: c.primarySoft }]}>
                  <Text style={[s.avatarText, { color: c.primary }]}>
                    {initials(`${member.first_name} ${member.last_name}`)}
                  </Text>
                </View>
                <View style={s.flex}>
                  <Text style={[s.clientName, { color: c.ink }]}>
                    {member.first_name} {member.last_name}
                  </Text>
                  <Text style={[s.clientDetail, { color: glass.textSecondary }]}>
                    {member.membership_ends_at
                      ? `Membership ends ${formatDate(member.membership_ends_at)}`
                      : "No membership expiry set"}
                  </Text>
                  <Text
                    style={[
                      s.clientDetail,
                      { color: planStatus?.hasCustomWorkout || planStatus?.hasCustomDiet ? "#34C759" : "#007AFF" },
                    ]}
                    numberOfLines={1}
                  >
                    {`${planStatus?.hasCustomWorkout ? "Custom Workout" : "PulseFit Default Workout"} · ${
                      planStatus?.hasCustomDiet ? "Custom Diet" : "PulseFit Default Diet"
                    }`}
                  </Text>
                  <Text
                    style={[
                      s.status,
                      { color: member.status === "active" ? c.success : glass.textSecondary },
                    ]}
                  >
                    {member.status}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={glass.textTertiary} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {heading("Coaching", "Open", () => p.navigation.navigate(route))}
      <SegmentedControl<Category>
        options={["Workouts", "Nutrition", "Attendance"]}
        value={category}
        onChange={setCategory}
        accentColor={c.primary}
      />
      <View style={s.coachingContent}>
        <DataState
          compact
          loading={query.isLoading}
          error={query.error ? getApiErrorMessage(query.error) : null}
          empty={!query.isLoading && records.length === 0}
          emptyTitle={
            category === "Workouts"
              ? "Build their next workout"
              : category === "Nutrition"
                ? "Plan their next meal"
                : "Ready for the next session"
          }
          emptyMessage={
            category === "Workouts"
              ? "Create a plan tailored to your client."
              : category === "Nutrition"
                ? "Add a nutrition plan to support their training."
                : "Record a check-in when your client arrives."
          }
          emptyActionLabel={
            category === "Workouts"
              ? "Create workout"
              : category === "Nutrition"
                ? "Create nutrition plan"
                : "Record check-in"
          }
          onEmptyAction={() => p.navigation.navigate(route)}
        />
        {!query.isLoading && !query.error && records.length > 0 ? (
          <View style={[s.listCard, { backgroundColor: c.surface, borderColor: glass.hairline }]}>
            {category === "Workouts"
              ? p.workoutPlans.slice(0, 3).map((plan, idx, arr) => (
                  <View
                    key={plan.id}
                    style={[
                      s.record,
                      idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.hairline },
                      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => p.navigation.navigate("WorkoutPlans")}
                      style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.68 }]}
                    >
                      <Text style={[s.clientName, { color: c.ink }]}>{plan.title}</Text>
                      <Text style={[s.clientDetail, { color: glass.textSecondary }]}>
                        {plan.goal} · {plan.level}{plan.member_name ? ` · ${plan.member_name}` : ""}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${plan.title}`}
                      disabled={p.deleteWorkoutPending}
                      onPress={() => p.confirmDeleteWorkoutPlan(plan)}
                      style={({ pressed }) => [
                        {
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          borderWidth: 1,
                          borderColor: "rgba(255, 59, 48, 0.45)",
                          backgroundColor: "rgba(255, 59, 48, 0.12)",
                          opacity: p.deleteWorkoutPending && p.deletingWorkoutId === plan.id ? 0.5 : pressed ? 0.68 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="trash-outline" size={16} color="#FF3B30" />
                    </Pressable>
                  </View>
                ))
              : null}
            {category === "Nutrition"
              ? p.dietPlans.slice(0, 3).map((plan, idx, arr) => (
                  <View
                    key={plan.id}
                    style={[
                      s.record,
                      idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.hairline },
                      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => p.navigation.navigate("DietPlans")}
                      style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.68 }]}
                    >
                      <Text style={[s.clientName, { color: c.ink }]}>{plan.title}</Text>
                      <Text style={[s.clientDetail, { color: glass.textSecondary }]}>
                        {plan.calories_per_day} kcal/day{plan.member_name ? ` · ${plan.member_name}` : ""}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${plan.title}`}
                      disabled={p.deleteDietPending}
                      onPress={() => p.confirmDeleteDietPlan(plan)}
                      style={({ pressed }) => [
                        {
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: "center",
                          justifyContent: "center",
                          borderWidth: 1,
                          borderColor: "rgba(255, 59, 48, 0.45)",
                          backgroundColor: "rgba(255, 59, 48, 0.12)",
                          opacity: p.deleteDietPending && p.deletingDietId === plan.id ? 0.5 : pressed ? 0.68 : 1,
                        },
                      ]}
                    >
                      <Ionicons name="trash-outline" size={16} color="#FF3B30" />
                    </Pressable>
                  </View>
                ))
              : null}
            {category === "Attendance"
              ? p.attendanceRecords.slice(0, 3).map((record, idx, arr) => (
                  <Pressable
                    key={record.id}
                    accessibilityRole="button"
                    onPress={() => p.navigation.navigate("Attendance")}
                    style={({ pressed }) => [
                      s.record,
                      idx < arr.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.hairline },
                      pressed && { opacity: 0.68 },
                    ]}
                  >
                    <Text style={[s.clientName, { color: c.ink }]}>{record.member_name ?? "Member"}</Text>
                    <Text style={[s.clientDetail, { color: glass.textSecondary }]}>
                      {formatDate(record.check_in_at)} · {record.check_out_at ? "Completed" : "Checked in"}
                    </Text>
                  </Pressable>
                ))
              : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  page: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 118,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  flex: { flex: 1, minWidth: 0 },
  topline: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  eyebrow: { fontSize: 12, fontWeight: "700", letterSpacing: 0.9, flexShrink: 1 },
  topActions: { flexDirection: "row", gap: 8 },
  iconButton: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: -0.7, marginTop: 4 },
  dateButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginBottom: 10,
  },
  date: { fontSize: 15, lineHeight: 20, fontWeight: "500" },
  overview: { padding: 18, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  overviewTop: { flexDirection: "row", alignItems: "center", gap: 16 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.4 },
  attendanceNumber: {
    fontSize: 44,
    lineHeight: 52,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1.2,
  },
  recordButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    borderRadius: 999,
  },
  recordLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  stats: {
    flexDirection: "row",
    gap: 12,
    paddingTop: 14,
    marginTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stat: { flex: 1, gap: 3 },
  statNumber: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  shortcutsCard: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 8, paddingHorizontal: 4 },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", rowGap: 6, alignItems: "stretch" },
  shortcut: {
    flexBasis: "33.333%",
    minWidth: 0,
    paddingHorizontal: 4,
    minHeight: 88,
    paddingVertical: 8,
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  actionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  shortcutLabel: { fontSize: 12.5, lineHeight: 17, fontWeight: "600", textAlign: "center" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 22, lineHeight: 28, fontWeight: "600", letterSpacing: -0.35, flex: 1 },
  textButton: { minHeight: 44, justifyContent: "center" },
  actionText: { fontSize: 15, fontWeight: "600" },
  searchShell: { marginBottom: 12 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 14, paddingRight: 6 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, paddingVertical: 10 },
  listCard: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14 },
  client: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 15, fontWeight: "700" },
  clientName: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  clientDetail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  status: { fontSize: 12, lineHeight: 16, marginTop: 3, fontWeight: "600", textTransform: "capitalize" },
  coachingContent: { paddingTop: 10 },
  record: { paddingVertical: 14 },
});
