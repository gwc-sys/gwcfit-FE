import { Ionicons } from "@expo/vector-icons";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { DataState } from "../../components/DataState";
import { MetricCard } from "../../components/MetricCard";
import { QuickAction } from "../../components/QuickAction";
import { SectionHeader } from "../../components/SectionHeader";
import { SurfacePanel } from "../../components/SurfacePanel";
import { PulseDashboardLayout } from "../../../../components/dashboard/PulseDashboardLayout";
import { getApiErrorMessage } from "../../../../services/api/client";
import { formatDate, initials } from "../../../../utils/formatters";
import type { Attendance, Member } from "../../../../types/saas";
import type * as React from "react";
import type { useTrainerDashboardScreenPresentation } from "../../../../screens/saas/TrainerDashboardScreen";

export function TrainerDashboardScreenView({ model }: { model: ReturnType<typeof useTrainerDashboardScreenPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { search, setSearch, isRefreshing, membersQuery, workoutsQuery, dietsQuery, attendanceQuery, styles, assignedMemberCount, activeMemberCount, workoutPlanCount, dietPlanCount, todayAttendance, completedSessions, navigation, assignedMembers, workoutPlans, dietPlans, attendanceRecords, clientPlanStatusByMemberId, deletingDietId, deleteDietPending, confirmDeleteDietPlan, deletingWorkoutId, deleteWorkoutPending, confirmDeleteWorkoutPlan } = model.props;
      return ((
    <PulseDashboardLayout
      activeLabel="Dashboard"
      trainerSearchValue={search}
      onTrainerSearchChange={setSearch}
      roleLabel="Trainer"
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            void membersQuery.refetch();
            void workoutsQuery.refetch();
            void dietsQuery.refetch();
            void attendanceQuery.refetch();
          }}
        />
      }
    >
      <View style={styles.metricGrid}>
        <MetricCard label="Assigned Clients" value={String(assignedMemberCount)} icon="people-outline" trend="Your roster" tone="primary" />
        <MetricCard
          label="Active Clients"
          value={String(activeMemberCount)}
          icon="pulse-outline"
          trend={assignedMemberCount > 0 ? `${Math.round((activeMemberCount / assignedMemberCount) * 100)}% active` : "0% active"}
          tone="success"
        />
        <MetricCard label="Workout Plans" value={String(workoutPlanCount)} icon="barbell-outline" trend="Assigned routines" tone="info" />
        <MetricCard label="Diet Plans" value={String(dietPlanCount)} icon="nutrition-outline" trend="Nutrition plans" tone="warning" />
        <MetricCard
          label="Today Attendance"
          value={String(todayAttendance)}
          icon="calendar-outline"
          trend={assignedMemberCount > 0 ? `${Math.round((todayAttendance / assignedMemberCount) * 100)}% checked in` : "Today"}
          tone="info"
        />
        <MetricCard label="Completed Sessions" value={String(completedSessions)} icon="trophy-outline" trend="Checked out" tone="primary" />
      </View>

      <SectionHeader title="Quick Actions" />
      <View style={styles.quickGrid}>
        <QuickAction icon="add-circle-outline" title="Workouts" subtitle="Manage workout plans" tone="primary" onPress={() => navigation.navigate("WorkoutPlans")} />
        <QuickAction icon="restaurant-outline" title="Diets" subtitle="Manage nutrition plans" tone="info" onPress={() => navigation.navigate("DietPlans")} />
        <QuickAction icon="calendar-outline" title="Attendance" subtitle="Check-ins & history" tone="accent" onPress={() => navigation.navigate("Attendance")} />
        <QuickAction icon="people-outline" title="Clients" subtitle="Assigned members" tone="primary" onPress={() => navigation.navigate("MemberList")} />
        <QuickAction icon="chatbubble-ellipses-outline" title="Messages" subtitle="Notifications" tone="info" onPress={() => navigation.navigate("Notifications")} />
        <QuickAction icon="star-outline" title="My Ratings" subtitle="Member reviews" tone="warning" onPress={() => navigation.navigate("Profile", { view: "ratings" })} />
      </View>

      <SurfacePanel title="Assigned Clients" kicker="Clients" icon="people-outline" actionLabel="View all" onAction={() => navigation.navigate("MemberList")}> 
        <DataState
          loading={membersQuery.isLoading}
          error={membersQuery.error ? getApiErrorMessage(membersQuery.error) : null}
          empty={!membersQuery.isLoading && assignedMembers.length === 0}
          emptyTitle={search ? "No clients match" : "No assigned clients yet"}
          emptyMessage={search ? "Try a different search term." : "Members assigned to you by the gym will appear here."}
        />
        <View style={styles.rowList}>
          {assignedMembers.slice(0, 5).map((member) => {
            const planStatus = clientPlanStatusByMemberId?.[member.id];
            const workoutBadgeText = planStatus?.hasCustomWorkout
              ? `Workout: ${planStatus.customWorkoutTitle || "Custom"}`
              : "Workout: PulseFit Default";
            const dietBadgeText = planStatus?.hasCustomDiet
              ? `Diet: ${planStatus.customDietTitle || "Custom"}`
              : "Diet: PulseFit Default";
            return (
              <Pressable accessibilityRole="button"
                key={member.id}
                style={styles.listItem}
                onPress={() => navigation.navigate("MemberProfile", { memberId: member.id })}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initials(`${member.first_name} ${member.last_name}`)}</Text>
                </View>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{member.first_name} {member.last_name}</Text>
                  <Text style={styles.memberMeta}>{member.member_code} • {member.trainer_name ?? "Self"}</Text>
                  <Text style={styles.memberMeta}>Membership ends {formatDate(member.membership_ends_at)}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: planStatus?.hasCustomWorkout
                          ? "rgba(52, 199, 89, 0.14)"
                          : "rgba(0, 122, 255, 0.12)",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: planStatus?.hasCustomWorkout ? "#34C759" : "#007AFF",
                        }}
                        numberOfLines={1}
                      >
                        {workoutBadgeText}
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: planStatus?.hasCustomDiet
                          ? "rgba(52, 199, 89, 0.14)"
                          : "rgba(233, 30, 99, 0.12)",
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: planStatus?.hasCustomDiet ? "#34C759" : "#E91E63",
                        }}
                        numberOfLines={1}
                      >
                        {dietBadgeText}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.statusChip}>
                  <Text style={styles.statusChipText}>{member.status}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </SurfacePanel>

      <SectionHeader title="Workout Management" action="All workouts" onAction={() => navigation.navigate("WorkoutPlans")} />
      <SurfacePanel title="Plans" kicker="Workouts" icon="barbell-outline" actionLabel="Manage" onAction={() => navigation.navigate("WorkoutPlans")}>
        <DataState
          loading={workoutsQuery.isLoading}
          error={workoutsQuery.error ? getApiErrorMessage(workoutsQuery.error) : null}
          empty={!workoutsQuery.isLoading && workoutPlans.length === 0}
          emptyTitle="No workouts yet"
          emptyMessage="Create a workout plan for your member."
          emptyActionLabel="Add workout"
          onEmptyAction={() => navigation.navigate("WorkoutPlans")}
        />
        <View style={styles.rowList}>
          {workoutPlans.slice(0, 4).map((plan) => (
            <View key={plan.id} style={styles.cardRow}>
              <View style={styles.planInfo}>
                <Text style={styles.planTitle}>{plan.title}</Text>
                <Text style={styles.planMeta}>
                  {plan.goal} • {plan.level}{plan.member_name ? ` • ${plan.member_name}` : ""}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={styles.planDate}>{plan.starts_at ? formatDate(plan.starts_at) : "No start"}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${plan.title}`}
                  disabled={deleteWorkoutPending}
                  onPress={() => confirmDeleteWorkoutPlan(plan)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: "rgba(255, 59, 48, 0.45)",
                    backgroundColor: "rgba(255, 59, 48, 0.1)",
                    opacity: deleteWorkoutPending && deletingWorkoutId === plan.id ? 0.5 : 1,
                  }}
                >
                  <Ionicons name="trash-outline" size={15} color="#FF3B30" />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </SurfacePanel>

      <SectionHeader title="Nutrition Management" action="All diets" onAction={() => navigation.navigate("DietPlans")} />
      <SurfacePanel title="Diet plans" kicker="Nutrition" icon="nutrition-outline" actionLabel="Manage" onAction={() => navigation.navigate("DietPlans")}>
        <DataState
          loading={dietsQuery.isLoading}
          error={dietsQuery.error ? getApiErrorMessage(dietsQuery.error) : null}
          empty={!dietsQuery.isLoading && dietPlans.length === 0}
          emptyTitle="No diet plans"
          emptyMessage="Assign a meal plan for a client."
          emptyActionLabel="Create diet"
          onEmptyAction={() => navigation.navigate("DietPlans")}
        />
        <View style={styles.rowList}>
          {dietPlans.slice(0, 4).map((diet) => (
            <View key={diet.id} style={styles.cardRow}>
              <View style={styles.planInfo}>
                <Text style={styles.planTitle}>{diet.title}</Text>
                <Text style={styles.planMeta}>
                  {diet.calories_per_day} kcal • {diet.member_name ?? diet.trainer_name ?? "Coach"}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={styles.planDate}>{diet.starts_at ? formatDate(diet.starts_at) : "No start"}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${diet.title}`}
                  disabled={deleteDietPending}
                  onPress={() => confirmDeleteDietPlan(diet)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 1,
                    borderColor: "rgba(255, 59, 48, 0.45)",
                    backgroundColor: "rgba(255, 59, 48, 0.1)",
                    opacity: deleteDietPending && deletingDietId === diet.id ? 0.5 : 1,
                  }}
                >
                  <Ionicons name="trash-outline" size={15} color="#FF3B30" />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </SurfacePanel>

      <SectionHeader title="Attendance" action="All attendance" onAction={() => navigation.navigate("Attendance")} />
      <SurfacePanel title="Check-ins" kicker="Attendance" icon="walk-outline" actionLabel="Manage" onAction={() => navigation.navigate("Attendance")}>
        <DataState
          loading={attendanceQuery.isLoading}
          error={attendanceQuery.error ? getApiErrorMessage(attendanceQuery.error) : null}
          empty={!attendanceQuery.isLoading && attendanceRecords.length === 0}
          emptyTitle="No attendance records"
          emptyMessage="Track your client sessions with check-ins."
          emptyActionLabel="Record attendance"
          onEmptyAction={() => navigation.navigate("Attendance")}
        />
        <View style={styles.rowList}>
          {attendanceRecords.slice(0, 4).map((attendance) => (
            <View key={attendance.id} style={styles.cardRow}>
              <View style={styles.planInfo}>
                <Text style={styles.planTitle}>{attendance.member_name ?? "Member"}</Text>
                <Text style={styles.planMeta}>{formatDate(attendance.check_in_at)}</Text>
              </View>
              <Text style={styles.planDate}>{attendance.check_out_at ? "Completed" : "Pending"}</Text>
            </View>
          ))}
        </View>
      </SurfacePanel>
    </PulseDashboardLayout>
  ));
    }
  }
}
