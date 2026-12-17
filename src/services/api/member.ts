import { apiClient, resolveAbortSignal, type AbortSignalInput } from "./client";
import type {
  ActivityDataSourceId,
  ActivityGoalSettings,
  ActivityGoalSettingsUpdate,
  MemberActivityHistory, MemberActivityDay, MemberActivitySync,
  MemberAttendance,
  MemberAttendanceSummary,
  MemberAttendanceQrToken,
  MemberClass,
  MemberDashboardSummary,
  MemberGoal,
  MemberGoalCreate,
  MemberGoalUpdate,
  MemberHealthSettings,
  MemberHealthSettingsUpdate,
  DefaultMealCatalog,
  DueRemindersCheckResponse,
  MemberGenerateMealPlanPayload,
  MemberMealPlan,
  MemberMealPlanCreate,
  MemberNutritionDaySummary,
  MemberNutritionLogUpdate,
  NutritionReminderSettings,
  NutritionReminderSettingsUpdate,
  ReminderSoundUploadPayload,
  MemberMembership,
  MemberNotification,
  MemberPayment,
  MemberProfile,
  MemberProfileUpdate,
  MemberProgressLog,
  MemberProgressLogCreate,
  MemberReward,
  MemberGamificationSummary,
  RedeemPerkResponse,
  MemberTrainer,
  TrainerFeedback,
  TrainerFeedbackPayload,
  GymFeedback,
  GymFeedbackPayload,
  DefaultWorkoutProgramKey,
  MemberWorkout,
  MemberWorkoutScheduleOverview,
  SupportTicket,
  SupportTicketCreate
} from "../../types/member";

function cleanProfilePayload(payload: MemberProfileUpdate): MemberProfileUpdate {
  return {
    ...(payload.phone !== undefined ? { phone: payload.phone?.trim() || null } : {}),
    ...(payload.address !== undefined ? { address: payload.address?.trim() || null } : {}),
    ...(payload.emergency_contact !== undefined ? { emergency_contact: payload.emergency_contact } : {}),
    ...(payload.height !== undefined ? { height: payload.height } : {}),
    ...(payload.weight !== undefined ? { weight: payload.weight } : {}),
    ...(payload.fitness_goal !== undefined ? { fitness_goal: payload.fitness_goal?.trim() || null } : {}),
    ...(payload.profile_photo !== undefined ? { profile_photo: payload.profile_photo?.trim() || null } : {})
  };
}

export const memberApi = {
  async getActivity(limit = 30, offset = 0) {
    return (await apiClient.get<MemberActivityHistory>("/member/activity", { params: { utc_offset_minutes: -new Date().getTimezoneOffset(), limit, offset } })).data;
  },
  async syncActivity(payload: MemberActivitySync) {
    return (await apiClient.put<MemberActivityDay>("/member/activity", payload)).data;
  },
  async getActivityGoals() {
    return (await apiClient.get<ActivityGoalSettings>("/member/activity/goals")).data;
  },
  async updateActivityGoals(payload: ActivityGoalSettingsUpdate) {
    return (await apiClient.put<ActivityGoalSettings>("/member/activity/goals", payload)).data;
  },
  async getHealthSettings() {
    return (await apiClient.get<MemberHealthSettings>("/member/health-settings")).data;
  },
  async updateHealthSettings(payload: MemberHealthSettingsUpdate) {
    return (await apiClient.put<MemberHealthSettings>("/member/health-settings", payload)).data;
  },
  async disconnectActivitySource(sourceId: ActivityDataSourceId) {
    return (await apiClient.delete<MemberHealthSettings>(`/member/activity/sources/${sourceId}`)).data;
  },
  async deleteActivityHistory() {
    return (await apiClient.delete<{ status: string; deleted_days: number }>("/member/activity/history")).data;
  },
  async getMemberDashboard(signal?: AbortSignalInput) {
    const response = await apiClient.get<MemberDashboardSummary>("/member/dashboard", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },

  async getMemberProfile(signal?: AbortSignalInput) {
    const response = await apiClient.get<MemberProfile>("/member/profile", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },

  async updateMemberProfile(payload: MemberProfileUpdate) {
    const response = await apiClient.patch<MemberProfile>("/member/profile", cleanProfilePayload(payload));
    return response.data;
  },

  async getMemberMembership(signal?: AbortSignalInput) {
    const response = await apiClient.get<MemberMembership>("/member/membership", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },

  async getMemberPayments(signal?: AbortSignalInput) {
    const response = await apiClient.get<MemberPayment[]>("/member/payments", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },

  async getMemberAttendance(signal?: AbortSignalInput) {
    const response = await apiClient.get<MemberAttendanceSummary>("/member/attendance", {
      signal: resolveAbortSignal(signal),
    });
    return response.data;
  },

  async checkInMember() {
    const response = await apiClient.post<MemberAttendance>("/member/attendance/check-in");
    return response.data;
  },

  async checkOutMember() {
    const response = await apiClient.post<MemberAttendance>("/member/attendance/check-out");
    return response.data;
  },

  async createAttendanceQr(action: "check_in" | "check_out") {
    const response = await apiClient.post<MemberAttendanceQrToken>("/member/attendance/qr-token", undefined, { params: { action } });
    return response.data;
  },

  async getMemberWorkouts() {
    const response = await apiClient.get<MemberWorkout[]>("/member/workouts");
    return response.data;
  },

  async getMemberWorkoutSchedule(params?: { weekOffset?: number; horizonDays?: number }) {
    const queryParams: Record<string, number> = {};
    if (typeof params?.weekOffset === "number" && params.weekOffset > 0) {
      queryParams.week_offset = params.weekOffset;
    }
    if (typeof params?.horizonDays === "number" && params.horizonDays > 0) {
      queryParams.horizon_days = params.horizonDays;
    }
    const response = await apiClient.get<MemberWorkoutScheduleOverview>("/member/workouts/schedule", {
      params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    });
    return response.data;
  },

  async selectDefaultWorkoutProgram(programKey: DefaultWorkoutProgramKey | null) {
    const response = await apiClient.put<MemberWorkoutScheduleOverview>("/member/workouts/default-program", {
      program_key: programKey,
    });
    return response.data;
  },

  async completeWorkout(
    workoutPlanUuid: string,
    payload: {
      notes?: string;
      exercises?: unknown[];
      duration_minutes?: number;
      calories_burned?: number;
    } = {},
  ) {
    const response = await apiClient.post<MemberWorkout>(`/member/workouts/${workoutPlanUuid}/complete`, payload);
    return response.data;
  },

  async getMemberMeals(targetDate?: string) {
    const response = await apiClient.get<MemberMealPlan[]>("/member/meals", {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async getMemberNutritionDay(targetDate?: string) {
    const response = await apiClient.get<MemberNutritionDaySummary>("/member/nutrition/day", {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async getMemberDefaultMealCatalog(targetDate?: string) {
    const response = await apiClient.get<DefaultMealCatalog>("/member/nutrition/default-catalog", {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async generateMemberMealPlanFromWorkout(payload: MemberGenerateMealPlanPayload) {
    const response = await apiClient.post<MemberMealPlan>("/member/nutrition/generate-from-workout", payload);
    return response.data;
  },

  async logMemberNutrition(payload: MemberNutritionLogUpdate) {
    const response = await apiClient.post<MemberNutritionDaySummary>("/member/nutrition/log", payload);
    return response.data;
  },

  async createMemberMealPlan(payload: MemberMealPlanCreate) {
    const response = await apiClient.post<MemberMealPlan>("/member/meals", payload);
    return response.data;
  },

  async completeMeal(
    mealPlanUuid: string,
    payload: { notes?: string; water_ml?: number; extra_meal?: unknown; target_date?: string } = {},
  ) {
    const response = await apiClient.post<MemberMealPlan>(`/member/meals/${mealPlanUuid}/complete`, payload);
    return response.data;
  },

  async deleteMemberMealPlan(mealPlanUuid: string, targetDate?: string) {
    const response = await apiClient.delete<MemberNutritionDaySummary>(`/member/meals/${mealPlanUuid}`, {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async deleteCompletedMemberMeal(mealPlanUuid: string, targetDate?: string) {
    const response = await apiClient.delete<MemberNutritionDaySummary>(`/member/meals/${mealPlanUuid}/completed`, {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async restoreDefaultMealPlan(targetDate?: string) {
    const response = await apiClient.post<MemberNutritionDaySummary>("/member/meals/default/restore", undefined, {
      params: targetDate ? { target_date: targetDate } : undefined,
    });
    return response.data;
  },

  async getNutritionReminderSettings() {
    const response = await apiClient.get<NutritionReminderSettings>("/member/nutrition/reminder-settings");
    return response.data;
  },

  async updateNutritionReminderSettings(payload: NutritionReminderSettingsUpdate) {
    const response = await apiClient.put<NutritionReminderSettings>("/member/nutrition/reminder-settings", payload);
    return response.data;
  },

  async uploadNutritionReminderSound(payload: ReminderSoundUploadPayload) {
    const response = await apiClient.post<NutritionReminderSettings>("/member/nutrition/reminder-sound", payload);
    return response.data;
  },

  async deleteNutritionReminderSound() {
    const response = await apiClient.delete<NutritionReminderSettings>("/member/nutrition/reminder-sound");
    return response.data;
  },

  async fetchNutritionReminderSoundBlob(soundId: string): Promise<Blob> {
    const response = await apiClient.get<Blob>(`/member/nutrition/reminder-sound/${soundId}`, {
      responseType: "blob",
    });
    return response.data;
  },

  async checkDueNutritionReminders(targetDate?: string) {
    const response = await apiClient.post<DueRemindersCheckResponse>(
      "/member/nutrition/reminders/check-due",
      undefined,
      { params: targetDate ? { target_date: targetDate } : undefined },
    );
    return response.data;
  },

  async getMemberProgress() {
    const response = await apiClient.get<MemberProgressLog[]>("/member/progress");
    return response.data;
  },

  async createProgressLog(payload: MemberProgressLogCreate) {
    const response = await apiClient.post<MemberProgressLog>("/member/progress", payload);
    return response.data;
  },

  async deleteProgressLog(progressUuid: string) {
    await apiClient.delete(`/member/progress/${progressUuid}`);
  },

  async getMemberTrainer() {
    const response = await apiClient.get<MemberTrainer | null>("/member/trainer");
    return response.data;
  },

  async getTrainerFeedback() {
    return (await apiClient.get<TrainerFeedback | null>("/member/trainer/feedback")).data;
  },

  async saveTrainerFeedback(payload: TrainerFeedbackPayload) {
    return (await apiClient.put<TrainerFeedback>("/member/trainer/feedback", payload)).data;
  },

  async getGymFeedback() {
    return (await apiClient.get<GymFeedback | null>("/member/gym/feedback")).data;
  },

  async saveGymFeedback(payload: GymFeedbackPayload) {
    return (await apiClient.put<GymFeedback>("/member/gym/feedback", payload)).data;
  },

  async getMemberClasses() {
    const response = await apiClient.get<MemberClass[]>("/member/classes");
    return response.data;
  },

  async bookClass(classUuid: string) {
    const response = await apiClient.post<MemberClass>(`/member/classes/${classUuid}/book`);
    return response.data;
  },

  async cancelClass(classUuid: string) {
    const response = await apiClient.post<MemberClass>(`/member/classes/${classUuid}/cancel`);
    return response.data;
  },

  async getMemberNotifications(unreadOnly = false) {
    const response = await apiClient.get<MemberNotification[]>("/member/notifications", {
      params: unreadOnly ? { unread_only: true } : undefined
    });
    return response.data;
  },

  async markNotificationRead(notificationUuid: string) {
    const response = await apiClient.patch<MemberNotification>(`/member/notifications/${notificationUuid}/read`);
    return response.data;
  },

  async markAllNotificationsRead() {
    const response = await apiClient.post<MemberNotification[]>("/member/notifications/read-all");
    return response.data;
  },

  async dismissNotification(notificationUuid: string) {
    const response = await apiClient.delete<{ status: string; notification_uuid: string }>(`/member/notifications/${notificationUuid}`);
    return response.data;
  },

  async deleteSelectedNotifications(notificationIds: string[]) {
    const response = await apiClient.post<{
      status: string;
      deleted_count: number;
      deleted_ids: string[];
    }>("/member/notifications/delete-selected", {
      notification_ids: notificationIds,
    });
    return response.data;
  },

  async clearAllNotifications() {
    const response = await apiClient.post<{ status: string; cleared_count: number }>("/member/notifications/clear-all");
    return response.data;
  },

  async getMemberGoals() {
    const response = await apiClient.get<MemberGoal[]>("/member/goals");
    return response.data;
  },

  async createGoal(payload: MemberGoalCreate) {
    const response = await apiClient.post<MemberGoal>("/member/goals", payload);
    return response.data;
  },

  async updateGoal(goalUuid: string, payload: MemberGoalUpdate) {
    const response = await apiClient.patch<MemberGoal>(`/member/goals/${goalUuid}`, payload);
    return response.data;
  },

  async getMemberRewards() {
    const response = await apiClient.get<MemberReward[]>("/member/rewards");
    return response.data;
  },

  async getMemberGamification() {
    const response = await apiClient.get<MemberGamificationSummary>("/member/gamification");
    return response.data;
  },

  async redeemMemberPerk(perkId: string) {
    const response = await apiClient.post<RedeemPerkResponse>("/member/perks/redeem", {
      perk_id: perkId,
    });
    return response.data;
  },

  async createSupportTicket(payload: SupportTicketCreate) {
    const response = await apiClient.post<SupportTicket>("/member/support-tickets", {
      category: payload.category?.trim() || "support",
      subject: payload.subject.trim(),
      message: payload.message.trim()
    });
    return response.data;
  }
};
