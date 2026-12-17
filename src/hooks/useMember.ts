import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { shouldRetryQuery } from "../services/queryClient";
import { memberApi } from "../services/api/member";
import type {
  ActivityDataSourceId,
  ActivityGoalSettingsUpdate,
  DefaultWorkoutProgramKey,
  MemberGoalCreate,
  MemberGoalUpdate,
  MemberGenerateMealPlanPayload,
  MemberHealthSettingsUpdate,
  MemberMealPlanCreate,
  MemberNutritionLogUpdate,
  NutritionReminderSettingsUpdate,
  ReminderSoundUploadPayload,
  MemberProfileUpdate,
  MemberProgressLogCreate,
  TrainerFeedbackPayload,
  GymFeedbackPayload,
  SupportTicketCreate,
  MemberActivitySync,
} from "../types/member";

export const memberQueryKeys = {
  all: ["member"] as const,
  dashboard: () => ["member", "dashboard"] as const,
  profile: () => ["member", "profile"] as const,
  membership: () => ["member", "membership"] as const,
  payments: () => ["member", "payments"] as const,
  attendance: () => ["member", "attendance"] as const,
  workouts: () => ["member", "workouts"] as const,
  workoutScheduleRoot: () => ["member", "workout-schedule"] as const,
  workoutSchedule: (weekOffset = 0, horizonDays = 60) =>
    ["member", "workout-schedule", weekOffset, horizonDays] as const,
  mealsRoot: () => ["member", "meals"] as const,
  meals: (targetDate?: string) => ["member", "meals", targetDate ?? "today"] as const,
  nutritionRoot: () => ["member", "nutrition"] as const,
  nutritionDay: (targetDate?: string) => ["member", "nutrition", targetDate ?? "today"] as const,
  nutritionReminderSettings: () => ["member", "nutrition", "reminder-settings"] as const,
  defaultMealCatalog: (targetDate?: string) => ["member", "nutrition", "default-catalog", targetDate ?? "today"] as const,
  progress: () => ["member", "progress"] as const,
  trainer: () => ["member", "trainer"] as const,
  trainerFeedback: () => ["member", "trainer-feedback"] as const,
  gymFeedback: () => ["member", "gym-feedback"] as const,
  classes: () => ["member", "classes"] as const,
  notifications: (unreadOnly = false) =>
    ["member", "notifications", unreadOnly] as const,
  activity: () => ["member", "activity"] as const,
  activityGoals: () => ["member", "activity-goals"] as const,
  healthSettings: () => ["member", "health-settings"] as const,
  goals: () => ["member", "goals"] as const,
  rewards: () => ["member", "rewards"] as const,
  gamification: () => ["member", "gamification"] as const,
};

function useMemberQuery<T>(
  queryKey: readonly unknown[],
  queryFn: (signal?: AbortSignal) => Promise<T>,
  enabled = true,
) {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => queryFn(signal),
    enabled,
    staleTime: 30_000,
    retry: shouldRetryQuery,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });
}

export function useMemberDashboard() {
  return useMemberQuery(
    memberQueryKeys.dashboard(),
    memberApi.getMemberDashboard,
  );
}

export function useMemberProfile() {
  return useMemberQuery(memberQueryKeys.profile(), memberApi.getMemberProfile);
}

export function useUpdateMemberProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberProfileUpdate) =>
      memberApi.updateMemberProfile(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ["members", "me"] });
    },
  });
}

export function useMemberMembership() {
  return useMemberQuery(
    memberQueryKeys.membership(),
    memberApi.getMemberMembership,
  );
}

export function useMemberPayments() {
  return useMemberQuery(
    memberQueryKeys.payments(),
    memberApi.getMemberPayments,
  );
}

export function useMemberAttendance() {
  return useMemberQuery(
    memberQueryKeys.attendance(),
    memberApi.getMemberAttendance,
  );
}

export function useCheckInMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.checkInMember,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.attendance() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useCheckOutMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.checkOutMember,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.attendance() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useMemberWorkouts() {
  return useMemberQuery(
    memberQueryKeys.workouts(),
    memberApi.getMemberWorkouts,
  );
}

export function useMemberWorkoutSchedule(weekOffset = 0, horizonDays = 60) {
  return useMemberQuery(
    memberQueryKeys.workoutSchedule(weekOffset, horizonDays),
    () => memberApi.getMemberWorkoutSchedule({ weekOffset, horizonDays }),
  );
}

export function useSelectDefaultWorkoutProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (programKey: DefaultWorkoutProgramKey | null) =>
      memberApi.selectDefaultWorkoutProgram(programKey),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.workouts() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.workoutScheduleRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
    },
  });
}

export function useCompleteWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      workoutPlanUuid,
      notes,
      exercises,
      durationMinutes,
      caloriesBurned,
    }: {
      workoutPlanUuid: string;
      notes?: string;
      exercises?: unknown[];
      durationMinutes?: number;
      caloriesBurned?: number;
    }) =>
      memberApi.completeWorkout(workoutPlanUuid, {
        notes,
        exercises,
        ...(typeof durationMinutes === "number" && durationMinutes > 0
          ? { duration_minutes: Math.round(durationMinutes) }
          : {}),
        ...(typeof caloriesBurned === "number" && caloriesBurned > 0
          ? { calories_burned: Math.round(caloriesBurned) }
          : {}),
      }),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.workouts() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.workoutScheduleRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
    },
  });
}

export function useMemberMeals(targetDate?: string) {
  return useMemberQuery(
    memberQueryKeys.meals(targetDate),
    () => memberApi.getMemberMeals(targetDate),
  );
}

export function useMemberNutritionDay(targetDate?: string) {
  return useMemberQuery(
    memberQueryKeys.nutritionDay(targetDate),
    () => memberApi.getMemberNutritionDay(targetDate),
  );
}

export function useMemberDefaultMealCatalog(targetDate?: string) {
  return useMemberQuery(
    memberQueryKeys.defaultMealCatalog(targetDate),
    () => memberApi.getMemberDefaultMealCatalog(targetDate),
  );
}

export function useGenerateMemberMealPlanFromWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberGenerateMealPlanPayload) =>
      memberApi.generateMemberMealPlanFromWorkout(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useLogMemberNutrition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberNutritionLogUpdate) => memberApi.logMemberNutrition(payload),
    retry: false,
    onSuccess: (summary, variables) => {
      queryClient.setQueryData(memberQueryKeys.nutritionDay(variables.target_date), summary);
      if (summary?.date) {
        queryClient.setQueryData(memberQueryKeys.nutritionDay(summary.date), summary);
      }
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useCreateMemberMealPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberMealPlanCreate) => memberApi.createMemberMealPlan(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useCompleteMeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      mealPlanUuid,
      notes,
      waterMl,
      targetDate,
    }: {
      mealPlanUuid: string;
      notes?: string;
      waterMl?: number;
      targetDate?: string;
    }) =>
      memberApi.completeMeal(mealPlanUuid, {
        notes,
        water_ml: waterMl,
        ...(targetDate ? { target_date: targetDate } : {}),
      }),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useDeleteMemberMealPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ mealPlanUuid, targetDate }: { mealPlanUuid: string; targetDate?: string }) =>
      memberApi.deleteMemberMealPlan(mealPlanUuid, targetDate),
    retry: false,
    onSuccess: (summary, variables) => {
      queryClient.setQueryData(memberQueryKeys.nutritionDay(variables.targetDate), summary);
      if (summary?.date) {
        queryClient.setQueryData(memberQueryKeys.nutritionDay(summary.date), summary);
      }
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useDeleteCompletedMemberMeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ mealPlanUuid, targetDate }: { mealPlanUuid: string; targetDate?: string }) =>
      memberApi.deleteCompletedMemberMeal(mealPlanUuid, targetDate),
    retry: false,
    onSuccess: (summary, variables) => {
      queryClient.setQueryData(memberQueryKeys.nutritionDay(variables.targetDate), summary);
      if (summary?.date) {
        queryClient.setQueryData(memberQueryKeys.nutritionDay(summary.date), summary);
      }
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useRestoreDefaultMealPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetDate?: string) => memberApi.restoreDefaultMealPlan(targetDate),
    retry: false,
    onSuccess: (summary, targetDate) => {
      queryClient.setQueryData(memberQueryKeys.nutritionDay(targetDate), summary);
      if (summary?.date) {
        queryClient.setQueryData(memberQueryKeys.nutritionDay(summary.date), summary);
      }
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.mealsRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useNutritionReminderSettings() {
  return useMemberQuery(
    memberQueryKeys.nutritionReminderSettings(),
    memberApi.getNutritionReminderSettings,
  );
}

export function useUpdateNutritionReminderSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NutritionReminderSettingsUpdate) =>
      memberApi.updateNutritionReminderSettings(payload),
    retry: false,
    onSuccess: (settings) => {
      queryClient.setQueryData(memberQueryKeys.nutritionReminderSettings(), settings);
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
    },
  });
}

export function useUploadNutritionReminderSound() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReminderSoundUploadPayload) =>
      memberApi.uploadNutritionReminderSound(payload),
    retry: false,
    onSuccess: (settings) => {
      queryClient.setQueryData(memberQueryKeys.nutritionReminderSettings(), settings);
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
    },
  });
}

export function useDeleteNutritionReminderSound() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => memberApi.deleteNutritionReminderSound(),
    retry: false,
    onSuccess: (settings) => {
      queryClient.setQueryData(memberQueryKeys.nutritionReminderSettings(), settings);
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.nutritionRoot() });
    },
  });
}

export function useCheckDueNutritionReminders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetDate?: string) => memberApi.checkDueNutritionReminders(targetDate),
    retry: false,
    onSuccess: (res) => {
      if (res?.notifications_created > 0) {
        queryClient.invalidateQueries({ queryKey: memberQueryKeys.notifications(true) });
        queryClient.invalidateQueries({ queryKey: memberQueryKeys.notifications(false) });
      }
    },
  });
}

export function useMemberProgress() {
  return useMemberQuery(
    memberQueryKeys.progress(),
    memberApi.getMemberProgress,
  );
}

export function useCreateProgressLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberProgressLogCreate) =>
      memberApi.createProgressLog(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.progress() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useDeleteProgressLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (progressUuid: string) => memberApi.deleteProgressLog(progressUuid),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.progress() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useMemberTrainer() {
  return useMemberQuery(memberQueryKeys.trainer(), memberApi.getMemberTrainer);
}

export function useTrainerFeedback() {
  return useMemberQuery(memberQueryKeys.trainerFeedback(), memberApi.getTrainerFeedback);
}

export function useSaveTrainerFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TrainerFeedbackPayload) => memberApi.saveTrainerFeedback(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.trainerFeedback() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.trainer() });
    },
  });
}

export function useGymFeedback() {
  return useMemberQuery(memberQueryKeys.gymFeedback(), memberApi.getGymFeedback);
}

export function useSaveGymFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GymFeedbackPayload) => memberApi.saveGymFeedback(payload),
    retry: false,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberQueryKeys.gymFeedback() }),
  });
}

export function useMemberClasses() {
  return useMemberQuery(memberQueryKeys.classes(), memberApi.getMemberClasses);
}

export function useBookClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.bookClass,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.classes() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useCancelClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.cancelClass,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.classes() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useMemberNotifications(unreadOnly = false) {
  return useMemberQuery(memberQueryKeys.notifications(unreadOnly), () =>
    memberApi.getMemberNotifications(unreadOnly),
  );
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.markNotificationRead,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member", "notifications"] });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.markAllNotificationsRead,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member", "notifications"] });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useDismissNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.dismissNotification,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member", "notifications"] });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useDeleteSelectedNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.deleteSelectedNotifications,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member", "notifications"] });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useClearAllNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: memberApi.clearAllNotifications,
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member", "notifications"] });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMemberGoals() {
  return useMemberQuery(memberQueryKeys.goals(), memberApi.getMemberGoals);
}

export function useCreateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberGoalCreate) => memberApi.createGoal(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.goals() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useUpdateGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      goalUuid,
      payload,
    }: {
      goalUuid: string;
      payload: MemberGoalUpdate;
    }) => memberApi.updateGoal(goalUuid, payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.goals() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useMemberRewards() {
  return useMemberQuery(memberQueryKeys.rewards(), memberApi.getMemberRewards);
}

export function useMemberGamification() {
  return useMemberQuery(memberQueryKeys.gamification(), memberApi.getMemberGamification);
}

export function useRedeemMemberPerk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (perkId: string) => memberApi.redeemMemberPerk(perkId),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.gamification() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.rewards() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useCreateSupportTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SupportTicketCreate) =>
      memberApi.createSupportTicket(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.profile() });
    },
  });
}


export function useMemberActivity(limit = 30) {
  return useMemberQuery([...memberQueryKeys.activity(), limit], () => memberApi.getActivity(limit));
}

export function useSyncMemberActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberActivitySync) => memberApi.syncActivity(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.healthSettings() });
    },
  });
}

export function useMemberActivityGoals() {
  return useMemberQuery(memberQueryKeys.activityGoals(), memberApi.getActivityGoals);
}

export function useUpdateMemberActivityGoals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ActivityGoalSettingsUpdate) => memberApi.updateActivityGoals(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activityGoals() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.healthSettings() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.goals() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}

export function useMemberHealthSettings() {
  return useMemberQuery(memberQueryKeys.healthSettings(), memberApi.getHealthSettings);
}

export function useUpdateMemberHealthSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: MemberHealthSettingsUpdate) => memberApi.updateHealthSettings(payload),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.healthSettings() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useDisconnectActivitySource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sourceId: ActivityDataSourceId) => memberApi.disconnectActivitySource(sourceId),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.healthSettings() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
    },
  });
}

export function useDeleteMemberActivityHistory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => memberApi.deleteActivityHistory(),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.activity() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.healthSettings() });
      queryClient.invalidateQueries({ queryKey: memberQueryKeys.dashboard() });
    },
  });
}
