import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { DataState } from "../../components/DataState";
import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { ScreenHeader } from "../../components/ScreenHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { SurfacePanel } from "../../components/SurfacePanel";
import { NoticeBanner } from "../../components/NoticeBanner";
import { getApiErrorMessage } from "../../../../services/api/client";
import { relatedDisplayName } from "../../../../utils/displayNames";
import { formatDate, initials, memberStatusTone } from "../../../../utils/formatters";
import { AccessDeniedScreen } from "../../../../screens/saas/AccessDeniedScreen";
import type * as React from "react";
import type {
  useMemberProfileScreenPresentation,
  useMemberProfileBodyPresentation,
  useDetailPresentation,
} from "../../../../screens/saas/MemberProfileScreen";
import type { createStyles as createWebStyles } from "../../styles/pages/saas/MemberProfileScreen.styles";

type WebProfileStyles = ReturnType<typeof createWebStyles>;

function formatMemberCodeDisplay(code?: string | null): string {
  const raw = String(code ?? "").trim();
  if (!raw) return "Not assigned";
  if (raw.length > 18 && raw.toUpperCase().startsWith("MBR-")) {
    return `${raw.slice(0, 8)}…${raw.slice(-4)}`;
  }
  return raw;
}

function formatStatusLabel(status?: string | null): string {
  const raw = String(status ?? "").trim();
  if (!raw) return "Unknown";
  return raw
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function computeMembershipProgress(
  startsAt?: string | null,
  endsAt?: string | null,
): { daysRemaining: number | null; totalDays: number | null; percentElapsed: number } {
  if (!endsAt) {
    return { daysRemaining: null, totalDays: null, percentElapsed: 0 };
  }
  const endDate = new Date(endsAt);
  if (!Number.isFinite(endDate.getTime())) {
    return { daysRemaining: null, totalDays: null, percentElapsed: 0 };
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endMidnight = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
  const msPerDay = 86_400_000;
  const daysRemaining = Math.ceil((endMidnight - todayMidnight) / msPerDay);

  if (!startsAt) {
    return { daysRemaining, totalDays: null, percentElapsed: daysRemaining <= 0 ? 100 : 0 };
  }
  const startDate = new Date(startsAt);
  if (!Number.isFinite(startDate.getTime())) {
    return { daysRemaining, totalDays: null, percentElapsed: daysRemaining <= 0 ? 100 : 0 };
  }
  const startMidnight = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
  const totalDays = Math.max(1, Math.round((endMidnight - startMidnight) / msPerDay) + 1);
  const elapsedDays = Math.min(totalDays, Math.max(0, Math.round((todayMidnight - startMidnight) / msPerDay)));
  const percentElapsed = Math.min(100, Math.max(4, Math.round((elapsedDays / totalDays) * 100)));
  return { daysRemaining, totalDays, percentElapsed };
}

export function MemberProfileScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberProfileScreenPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      return <AccessDeniedScreen />;
    }
    case "view2": {
      const {
        styles: rawStyles,
        member,
        route,
        navigation,
        isSelf,
        isTrainer,
        canManageMembers,
        canManagePayments,
        isLoading,
        error,
        MemberProfileBody,
        user,
      } = model.props;
      const styles = (rawStyles ?? {}) as unknown as WebProfileStyles;
      const headerSubtitle = member
        ? `${member.first_name} ${member.last_name} • ${formatMemberCodeDisplay(member.member_code)}`
        : "Gym member record";
      return (
        <Screen scroll maxWidth={1240} contentContainerStyle={styles.screen}>
          <ScreenHeader
            title={isTrainer ? "Client Profile" : "Member Profile"}
            subtitle={headerSubtitle}
            onBack={route.name === "MemberProfile" ? () => navigation.goBack() : undefined}
            icon={route.name === "MemberProfile" ? undefined : "id-card-outline"}
          />

          <DataState
            loading={isLoading}
            error={error ? getApiErrorMessage(error) : null}
            empty={!isLoading && !member}
            emptyTitle="Profile not found"
            emptyMessage="This member record is not available for your role."
          />

          {member ? (
            <MemberProfileBody
              member={member}
              isSelf={isSelf}
              canAssignTrainer={user?.role === "gym_owner"}
              canManageMembers={canManageMembers}
              canManagePayments={canManagePayments}
              isTrainer={isTrainer}
            />
          ) : null}
        </Screen>
      );
    }
  }
}

export function MemberProfileBodyView({
  model,
}: {
  model: ReturnType<typeof useMemberProfileBodyPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const {
        styles: rawStyles,
        fullName,
        member,
        membership,
        isSelf,
        navigation,
        canAssignTrainer,
        canManageMembers,
        canManagePayments,
        isTrainer,
        setSelectedTrainerId,
        setPickerVisible,
        notice,
        updateMember,
        pickerVisible,
        colors,
        trainersQuery,
        trainers,
        selectedTrainerId,
        confirmAssignment,
        canViewClientPlans,
        canViewClientWorkouts,
        canViewClientDiets,
        clientWorkoutScheduleQuery,
        clientNutritionDayQuery,
        Detail,
      } = model.props;
      const styles = (rawStyles ?? {}) as unknown as WebProfileStyles;
      const isDark =
        String(colors?.background ?? "").toLowerCase() === "#000000" ||
        String(colors?.surface ?? "").toLowerCase() === "#1c1c1e";
      const webTileRim =
        Platform.OS === "web"
          ? ({
              boxShadow: isDark
                ? "inset 0 0 0 1px rgba(255, 255, 255, 0.10)"
                : "inset 0 0 0 1px rgba(15, 23, 42, 0.08)",
            } as any)
          : null;

      const workoutSchedule = clientWorkoutScheduleQuery?.data ?? null;
      const nutritionDay = clientNutritionDayQuery?.data ?? null;
      const workoutSourceLabel =
        workoutSchedule?.source === "trainer"
          ? "Assigned by Trainer"
          : workoutSchedule?.source === "hybrid"
            ? "Mixed (Trainer + Default)"
            : "PulseFit Default";
      const workoutSourceTone =
        workoutSchedule?.source === "trainer" ? "success" : "info";
      const dietSourceLabel =
        nutritionDay?.meal_source === "trainer"
          ? "Assigned by Trainer"
          : nutritionDay?.meal_source === "default" || nutritionDay?.is_default_plan
            ? "PulseFit Default"
            : nutritionDay?.meal_source === "personal"
              ? "Member Personal Plan"
              : "PulseFit Default";
      const dietSourceTone =
        nutritionDay?.meal_source === "trainer" ? "success" : "info";

      const formattedStatus = formatStatusLabel(member.status);
      const showSecondMembershipBadge =
        Boolean(membership?.label) &&
        membership.label.trim().toLowerCase() !== formattedStatus.toLowerCase();
      const shortCode = formatMemberCodeDisplay(member.member_code);
      const genderValue = String(member.gender ?? member.extra_data?.gender ?? "").trim();
      const genderIcon: keyof typeof Ionicons.glyphMap = genderValue.toLowerCase().startsWith("f")
        ? "female-outline"
        : genderValue.toLowerCase().startsWith("m")
          ? "male-outline"
          : "person-outline";
      const { daysRemaining, totalDays, percentElapsed } = computeMembershipProgress(
        member.membership_starts_at,
        member.membership_ends_at,
      );
      const validityHeading =
        daysRemaining === null
          ? "Not scheduled"
          : daysRemaining > 0
            ? `${daysRemaining} day${daysRemaining === 1 ? "" : "s"} left`
            : daysRemaining === 0
              ? "Expires today"
              : `Expired ${Math.abs(daysRemaining)}d ago`;
      const validityToneColor =
        daysRemaining === null
          ? colors.muted
          : daysRemaining <= 0
            ? colors.danger
            : daysRemaining <= 7
              ? colors.primary
              : colors.success;

      return (
        <>
          <View style={styles.hero}>
            <View style={styles.heroIdentity}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(fullName)}</Text>
              </View>
              <View style={styles.heroBody}>
                <Text style={styles.name}>{fullName}</Text>
                <View style={styles.badges}>
                  <StatusBadge label={formattedStatus} tone={memberStatusTone(member.status)} />
                  {showSecondMembershipBadge ? (
                    <StatusBadge label={membership.label} tone={membership.tone} />
                  ) : null}
                  <View
                    accessibilityLabel={`Member ID ${member.member_code}`}
                    style={styles.codePill}
                  >
                    <Ionicons name="id-card-outline" size={13} color={colors.muted} />
                    <Text style={styles.codePillText}>{shortCode}</Text>
                  </View>
                </View>
              </View>
            </View>

            {!isSelf && (canManageMembers || canAssignTrainer || canManagePayments) ? (
              <View style={styles.actionRow}>
                {canManageMembers ? (
                  <PrimaryButton
                    title="Edit Member"
                    icon="create-outline"
                    onPress={() => navigation.navigate("EditMember", { memberId: member.id })}
                    style={styles.actionButton}
                  />
                ) : null}
                {canAssignTrainer ? (
                  <PrimaryButton
                    title={member.trainer_id ? "Change Trainer" : "Assign Trainer"}
                    icon="person-add-outline"
                    variant="secondary"
                    onPress={() => {
                      setSelectedTrainerId(member.trainer_id);
                      setPickerVisible(true);
                    }}
                    style={styles.actionButton}
                  />
                ) : null}
                {canManagePayments ? (
                  <PrimaryButton
                    title="Payments"
                    icon="card-outline"
                    variant="secondary"
                    onPress={() => navigation.navigate("Payments")}
                    style={styles.actionButton}
                  />
                ) : null}
              </View>
            ) : null}

            {!isSelf && isTrainer ? (
              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Workouts"
                  icon="barbell-outline"
                  onPress={() => navigation.navigate("WorkoutPlans")}
                  style={styles.actionButton}
                />
                <PrimaryButton
                  title="Diets"
                  icon="nutrition-outline"
                  variant="secondary"
                  onPress={() => navigation.navigate("DietPlans")}
                  style={styles.actionButton}
                />
                <PrimaryButton
                  title="Check-in"
                  icon="qr-code-outline"
                  variant="secondary"
                  onPress={() => navigation.navigate("Attendance")}
                  style={styles.actionButton}
                />
                {member.phone ? (
                  <PrimaryButton
                    title="Call"
                    icon="call-outline"
                    variant="secondary"
                    onPress={() => {
                      void Linking.openURL(`tel:${member.phone}`);
                    }}
                    style={styles.actionButton}
                  />
                ) : null}
                {member.email ? (
                  <PrimaryButton
                    title="Email"
                    icon="mail-outline"
                    variant="secondary"
                    onPress={() => {
                      void Linking.openURL(`mailto:${member.email}`);
                    }}
                    style={styles.actionButton}
                  />
                ) : null}
              </View>
            ) : null}
          </View>

          <NoticeBanner message={notice} />
          <NoticeBanner
            message={updateMember.error ? getApiErrorMessage(updateMember.error) : null}
            tone="error"
          />

          <View style={styles.kpiGrid}>
            <View style={styles.kpiTile}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>Membership Plan</Text>
                <View style={styles.kpiIconWrap}>
                  <Ionicons name="pricetag-outline" size={16} color={colors.primary} />
                </View>
              </View>
              <Text style={styles.kpiValue} numberOfLines={1}>
                {relatedDisplayName(member.membership_plan_name, "No Plan")}
              </Text>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {membership.label}
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>Validity</Text>
                <View style={styles.kpiIconWrap}>
                  <Ionicons name="calendar-outline" size={16} color={validityToneColor} />
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: daysRemaining !== null && daysRemaining <= 0 ? colors.danger : colors.ink }]} numberOfLines={1}>
                {validityHeading}
              </Text>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {member.membership_ends_at ? `Ends ${formatDate(member.membership_ends_at)}` : "No expiry date"}
              </Text>
            </View>

            <Pressable
              accessibilityRole={canAssignTrainer ? "button" : undefined}
              disabled={!canAssignTrainer}
              onPress={
                canAssignTrainer
                  ? () => {
                      setSelectedTrainerId(member.trainer_id);
                      setPickerVisible(true);
                    }
                  : undefined
              }
              style={styles.kpiTile}
            >
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>Assigned Coach</Text>
                <View style={styles.kpiIconWrap}>
                  <Ionicons name="barbell-outline" size={16} color={colors.primary} />
                </View>
              </View>
              <Text style={styles.kpiValue} numberOfLines={1}>
                {relatedDisplayName(member.trainer_name, "Unassigned")}
              </Text>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {canAssignTrainer ? "Click to update coach" : "Assigned trainer"}
              </Text>
            </Pressable>

            <View style={styles.kpiTile}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>Today's Focus</Text>
                <View style={styles.kpiIconWrap}>
                  <Ionicons name="flash-outline" size={16} color={colors.link} />
                </View>
              </View>
              <Text style={styles.kpiValue} numberOfLines={1}>
                {workoutSchedule?.today_workout_title || formattedStatus}
              </Text>
              <Text style={styles.kpiSub} numberOfLines={1}>
                {workoutSchedule ? workoutSourceLabel : "Account status"}
              </Text>
            </View>
          </View>

          <Modal
            animationType="fade"
            transparent
            visible={pickerVisible}
            onRequestClose={() => setPickerVisible(false)}
          >
            <View style={styles.modalBackdrop}>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalTitle}>Assign Trainer</Text>
                    <Text style={styles.modalSubtitle}>Select a trainer by their mastery</Text>
                  </View>
                  <Pressable
                    accessibilityLabel="Close"
                    accessibilityRole="button"
                    onPress={() => setPickerVisible(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons name="close" size={20} color={colors.ink} />
                  </Pressable>
                </View>

                {trainersQuery.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
                {trainersQuery.error ? (
                  <Text style={styles.errorText}>{getApiErrorMessage(trainersQuery.error)}</Text>
                ) : null}
                {!trainersQuery.isLoading && !trainersQuery.error ? (
                  <ScrollView
                    style={styles.trainerList}
                    contentContainerStyle={styles.trainerListContent}
                  >
                    {trainers.map((trainer) => {
                      const selected = selectedTrainerId === trainer.id;
                      const mastery = trainer.specialties.length
                        ? trainer.specialties.join(" • ")
                        : "General fitness";
                      return (
                        <Pressable
                          accessibilityRole="button"
                          key={trainer.id}
                          onPress={() => setSelectedTrainerId(trainer.id)}
                          style={[
                            styles.trainerOption,
                            selected && styles.trainerOptionSelected,
                          ]}
                        >
                          <View style={styles.trainerAvatar}>
                            <Text style={styles.trainerAvatarText}>
                              {initials(trainer.full_name)}
                            </Text>
                          </View>
                          <View style={styles.trainerInfo}>
                            <Text style={styles.trainerName}>{trainer.full_name}</Text>
                            <Text style={styles.trainerMastery}>Mastery: {mastery}</Text>
                          </View>
                          <Ionicons
                            name={selected ? "checkmark-circle" : "ellipse-outline"}
                            size={22}
                            color={selected ? colors.primary : colors.muted}
                          />
                        </Pressable>
                      );
                    })}
                    {trainers.length === 0 ? (
                      <Text style={styles.emptyText}>
                        No active trainers are available in this gym.
                      </Text>
                    ) : null}
                    {member.trainer_id ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setSelectedTrainerId(null)}
                        style={[
                          styles.trainerOption,
                          selectedTrainerId === null && styles.trainerOptionSelected,
                        ]}
                      >
                        <Ionicons name="person-remove-outline" size={24} color={colors.danger} />
                        <View style={styles.trainerInfo}>
                          <Text style={styles.trainerName}>Remove assigned trainer</Text>
                          <Text style={styles.trainerMastery}>Leave this member unassigned</Text>
                        </View>
                      </Pressable>
                    ) : null}
                  </ScrollView>
                ) : null}
                <View style={styles.modalActions}>
                  <PrimaryButton
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setPickerVisible(false)}
                    style={styles.actionButton}
                  />
                  <PrimaryButton
                    title="Confirm Assignment"
                    disabled={updateMember.isPending || selectedTrainerId === member.trainer_id}
                    onPress={confirmAssignment}
                    style={styles.actionButton}
                  />
                </View>
              </View>
            </View>
          </Modal>

          <View style={styles.bentoGrid}>
            <View style={styles.leftCol}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.cardHeaderIcon}>
                      <Ionicons name="person-outline" size={19} color={colors.primary} />
                    </View>
                    <View>
                      <Text style={styles.cardKicker}>Contact</Text>
                      <Text style={styles.cardTitle}>Profile & Contact</Text>
                    </View>
                  </View>
                  {!isSelf && canManageMembers ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => navigation.navigate("EditMember", { memberId: member.id })}
                      style={styles.inlineLinkButton}
                    >
                      <Ionicons name="create-outline" size={14} color={colors.primary} />
                      <Text style={styles.inlineLinkText}>Edit</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.infoGrid}>
                  <Pressable
                    accessibilityRole={member.email ? "link" : undefined}
                    disabled={!member.email}
                    onPress={member.email ? () => void Linking.openURL(`mailto:${member.email}`) : undefined}
                    style={styles.infoCell}
                  >
                    <View style={styles.infoCellLabelRow}>
                      <Ionicons name="mail-outline" size={14} color={colors.muted} />
                      <Text style={styles.infoCellLabel}>Email</Text>
                    </View>
                    <Text
                      style={member.email ? styles.infoCellValue : styles.infoCellMuted}
                      numberOfLines={1}
                    >
                      {member.email ?? "Not added"}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole={member.phone ? "link" : undefined}
                    disabled={!member.phone}
                    onPress={member.phone ? () => void Linking.openURL(`tel:${member.phone}`) : undefined}
                    style={styles.infoCell}
                  >
                    <View style={styles.infoCellLabelRow}>
                      <Ionicons name="call-outline" size={14} color={colors.muted} />
                      <Text style={styles.infoCellLabel}>Phone</Text>
                    </View>
                    <Text
                      style={member.phone ? styles.infoCellValue : styles.infoCellMuted}
                      numberOfLines={1}
                    >
                      {member.phone ?? "Not added"}
                    </Text>
                  </Pressable>

                  <View style={styles.infoCell}>
                    <View style={styles.infoCellLabelRow}>
                      <Ionicons name={genderIcon} size={14} color={colors.muted} />
                      <Text style={styles.infoCellLabel}>Gender</Text>
                    </View>
                    <Text
                      style={genderValue ? styles.infoCellValue : styles.infoCellMuted}
                      numberOfLines={1}
                    >
                      {genderValue || "Not specified"}
                    </Text>
                  </View>

                  <View style={styles.infoCell}>
                    <View style={styles.infoCellLabelRow}>
                      <Ionicons name="barbell-outline" size={14} color={colors.muted} />
                      <Text style={styles.infoCellLabel}>Trainer</Text>
                    </View>
                    <Text
                      style={member.trainer_name ? styles.infoCellValue : styles.infoCellMuted}
                      numberOfLines={1}
                    >
                      {relatedDisplayName(member.trainer_name, "Not assigned")}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.cardHeaderIcon}>
                      <Ionicons name="pricetag-outline" size={19} color={colors.primary} />
                    </View>
                    <View>
                      <Text style={styles.cardKicker}>Plan & Validity</Text>
                      <Text style={styles.cardTitle}>Membership</Text>
                    </View>
                  </View>
                  {!isSelf && canManagePayments ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => navigation.navigate("Payments")}
                      style={styles.inlineLinkButton}
                    >
                      <Ionicons name="card-outline" size={14} color={colors.primary} />
                      <Text style={styles.inlineLinkText}>Payments</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.detailList}>
                  <Detail
                    icon="ticket-outline"
                    label="Plan"
                    value={relatedDisplayName(member.membership_plan_name, "Not assigned")}
                  />
                  <Detail
                    icon="calendar-outline"
                    label="Starts"
                    value={formatDate(member.membership_starts_at)}
                  />
                  <Detail
                    icon="calendar-number-outline"
                    label="Ends"
                    value={formatDate(member.membership_ends_at)}
                  />
                </View>

                {totalDays !== null && daysRemaining !== null ? (
                  <View style={styles.progressBox}>
                    <View style={styles.progressTop}>
                      <Text style={styles.progressLabel}>Membership cycle ({totalDays} days)</Text>
                      <Text style={[styles.progressValue, { color: validityToneColor }]}>
                        {validityHeading}
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${percentElapsed}%`,
                            backgroundColor: validityToneColor,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            {canViewClientPlans ? (
              <View style={styles.rightCol}>
                <SurfacePanel
                  title="Workout & Diet Plans"
                  kicker="Assigned vs PulseFit Default"
                  icon="fitness-outline"
                >
                  <View style={{ gap: 14 }}>
                    {canViewClientWorkouts ? (
                      <View
                        style={[
                          styles.planSubCard ?? {
                            gap: 12,
                            padding: 16,
                            borderRadius: 14,
                            backgroundColor: colors.background,
                          },
                          webTileRim,
                        ]}
                      >
                        <View
                          style={
                            styles.planSubHeader ?? {
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: 8,
                            }
                          }
                        >
                          <View style={styles.planSubTitleRow ?? { flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Ionicons name="barbell-outline" size={18} color={colors.primary} />
                            <Text style={styles.planSubTitle ?? { fontSize: 15, fontWeight: "700", color: colors.ink }}>
                              Active Workout Plan
                            </Text>
                          </View>
                          {workoutSchedule ? (
                            <StatusBadge label={workoutSourceLabel} tone={workoutSourceTone} />
                          ) : null}
                        </View>
                        {clientWorkoutScheduleQuery?.isLoading ? (
                          <ActivityIndicator color={colors.primary} />
                        ) : clientWorkoutScheduleQuery?.error ? (
                          <Text style={{ fontSize: 12.5, color: colors.danger }}>
                            {getApiErrorMessage(clientWorkoutScheduleQuery.error)}
                          </Text>
                        ) : workoutSchedule ? (
                          <View style={{ gap: 8 }}>
                            <Detail
                              icon="layers-outline"
                              label="Program"
                              value={workoutSchedule.active_program_name || "Custom Workout Schedule"}
                            />
                            <Detail
                              icon="flash-outline"
                              label="Today's Workout"
                              value={workoutSchedule.today_workout_title || "Rest Day"}
                            />
                            {workoutSchedule.weekly_schedule?.length ? (
                              <View style={styles.weekGrid ?? { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                                {workoutSchedule.weekly_schedule.map((slot) => {
                                  const isSlotTrainer = slot.source === "trainer";
                                  const isSlotRest = slot.is_rest_day || slot.source === "rest";
                                  const dayRim =
                                    Platform.OS === "web"
                                      ? ({
                                          boxShadow: isSlotTrainer
                                            ? "inset 0 0 0 1px rgba(52, 199, 89, 0.35)"
                                            : isSlotRest
                                              ? isDark
                                                ? "inset 0 0 0 1px rgba(255, 255, 255, 0.12)"
                                                : "inset 0 0 0 1px rgba(0, 0, 0, 0.08)"
                                              : "inset 0 0 0 1px rgba(0, 122, 255, 0.32)",
                                        } as any)
                                      : null;
                                  return (
                                    <View
                                      key={`${slot.day}-${slot.workout_date ?? ""}`}
                                      style={[
                                        styles.dayChip ?? {
                                          flexGrow: 1,
                                          flexBasis: 132,
                                          minWidth: 118,
                                          paddingHorizontal: 11,
                                          paddingVertical: 9,
                                          borderRadius: 10,
                                          gap: 3,
                                        },
                                        {
                                          borderWidth: 1,
                                          borderColor: isSlotTrainer
                                            ? "rgba(52, 199, 89, 0.35)"
                                            : isSlotRest
                                              ? colors.border
                                              : "rgba(0, 122, 255, 0.3)",
                                          backgroundColor: isSlotTrainer
                                            ? "rgba(52, 199, 89, 0.10)"
                                            : isSlotRest
                                              ? colors.surface
                                              : "rgba(0, 122, 255, 0.08)",
                                        },
                                        dayRim,
                                      ]}
                                    >
                                      <Text
                                        style={{
                                          fontSize: 10.5,
                                          fontWeight: "800",
                                          color: isSlotTrainer
                                            ? "#34C759"
                                            : isSlotRest
                                              ? colors.muted
                                              : "#007AFF",
                                        }}
                                      >
                                        {`${slot.short_day} • ${
                                          isSlotTrainer ? "Trainer" : isSlotRest ? "Rest" : "Default"
                                        }`}
                                      </Text>
                                      <Text
                                        style={{ fontSize: 12, fontWeight: "600", color: colors.ink }}
                                        numberOfLines={1}
                                      >
                                        {slot.workout_title}
                                      </Text>
                                    </View>
                                  );
                                })}
                              </View>
                            ) : null}
                          </View>
                        ) : (
                          <Text style={{ fontSize: 12.5, color: colors.muted }}>
                            Workout schedule unavailable.
                          </Text>
                        )}
                      </View>
                    ) : null}

                    {canViewClientDiets ? (
                      <View
                        style={[
                          styles.planSubCard ?? {
                            gap: 12,
                            padding: 16,
                            borderRadius: 14,
                            backgroundColor: colors.background,
                          },
                          webTileRim,
                        ]}
                      >
                        <View
                          style={
                            styles.planSubHeader ?? {
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: 8,
                            }
                          }
                        >
                          <View style={styles.planSubTitleRow ?? { flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Ionicons name="restaurant-outline" size={18} color={colors.primary} />
                            <Text style={styles.planSubTitle ?? { fontSize: 15, fontWeight: "700", color: colors.ink }}>
                              Active Diet Plan
                            </Text>
                          </View>
                          {nutritionDay ? (
                            <StatusBadge label={dietSourceLabel} tone={dietSourceTone} />
                          ) : null}
                        </View>
                        {clientNutritionDayQuery?.isLoading ? (
                          <ActivityIndicator color={colors.primary} />
                        ) : clientNutritionDayQuery?.error ? (
                          <Text style={{ fontSize: 12.5, color: colors.danger }}>
                            {getApiErrorMessage(clientNutritionDayQuery.error)}
                          </Text>
                        ) : nutritionDay ? (
                          <View style={{ gap: 8 }}>
                            <Detail
                              icon="nutrition-outline"
                              label="Current Plan"
                              value={
                                nutritionDay.plans?.[0]?.meal_plan_name ||
                                nutritionDay.plan_source_label ||
                                "PulseFit Default Diet Plan"
                              }
                            />
                            <Detail
                              icon="flame-outline"
                              label="Daily Target"
                              value={
                                nutritionDay.total_target_kcal || nutritionDay.plans?.[0]?.calories_per_day
                                  ? `${Number(
                                      nutritionDay.total_target_kcal || nutritionDay.plans?.[0]?.calories_per_day || 0
                                    ).toLocaleString()} kcal${
                                      nutritionDay.water_target_ml
                                        ? ` • ${nutritionDay.water_target_ml} ml water`
                                        : ""
                                    }`
                                  : "Auto-calculated"
                              }
                            />
                            {nutritionDay.matched_workout_title ? (
                              <Detail
                                icon="barbell-outline"
                                label="Matched Workout"
                                value={nutritionDay.matched_workout_title}
                              />
                            ) : null}
                          </View>
                        ) : (
                          <Text style={{ fontSize: 12.5, color: colors.muted }}>
                            Diet plan summary unavailable.
                          </Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                </SurfacePanel>
              </View>
            ) : null}
          </View>
        </>
      );
    }
  }
}

export function DetailView({
  model,
}: {
  model: ReturnType<typeof useDetailPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles: rawStyles, icon, colors, label, value } = model.props;
      const styles = (rawStyles ?? {}) as unknown as WebProfileStyles;
      return (
        <View style={styles.detail}>
          <View style={styles.detailLeft}>
            <Ionicons name={icon} size={17} color={colors.muted} />
            <Text style={styles.detailLabel}>{label}</Text>
          </View>
          <Text style={styles.detailValue}>{value}</Text>
        </View>
      );
    }
  }
}
