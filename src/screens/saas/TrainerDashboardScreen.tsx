import type * as React from "react";
import { TrainerDashboardScreenView } from "./TrainerDashboardScreen.presentation";
import { createStyles } from "./TrainerDashboardScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { Platform, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DataState } from "../../components/DataState";
import { MetricCard } from "../../components/MetricCard";
import { QuickAction } from "../../components/QuickAction";
import { SectionHeader } from "../../components/SectionHeader";
import { SurfacePanel } from "../../components/SurfacePanel";
import { PulseDashboardLayout } from "../../components/dashboard/PulseDashboardLayout";
import { attendanceApi, dietPlansApi, workoutPlansApi } from "../../services/api/operations";
import { membersApi } from "../../services/api/members";
import { getApiErrorMessage } from "../../services/api/client";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, spacing, typography } from "../../theme/theme";
import { showAlert } from "../../utils/appAlert";
import { formatDate, initials } from "../../utils/formatters";
import type { Attendance, DietPlan, Member, WorkoutPlan } from "../../types/saas";

function isToday(value: string) {
  const date = new Date(value);
  const today = new Date();
  return (
    date.getUTCFullYear() === today.getUTCFullYear() &&
    date.getUTCMonth() === today.getUTCMonth() &&
    date.getUTCDate() === today.getUTCDate()
  );
}

export function useTrainerDashboardScreenPresentation() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [deletingDietId, setDeletingDietId] = useState<string | null>(null);
  const [deletingWorkoutId, setDeletingWorkoutId] = useState<string | null>(null);
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const compactHeader = width < 900;
  const styles = useMemo(() => createStyles(colors, compactHeader), [colors, compactHeader]);

  const membersQuery = useQuery<Member[]>({
    queryKey: ["members", "trainer-dashboard", search],
    queryFn: () => {
      if (search.trim().length > 0) {
        return membersApi.search(search.trim(), { limit: 50 });
      }
      return membersApi.list({ limit: 50 });
    },
    retry: false
  });

  const workoutsQuery = useQuery<WorkoutPlan[]>({
    queryKey: ["workout-plans", "trainer-dashboard"],
    queryFn: () => workoutPlansApi.list({ limit: 50 }),
    retry: false
  });

  const dietsQuery = useQuery<DietPlan[]>({
    queryKey: ["diet-plans", "trainer-dashboard"],
    queryFn: () => dietPlansApi.list({ limit: 50 }),
    retry: false
  });

  const attendanceQuery = useQuery<Attendance[]>({
    queryKey: ["attendance", "trainer-dashboard"],
    queryFn: () => attendanceApi.list({ limit: 50 }),
    retry: false
  });

  const invalidateDietCaches = () =>
    Promise.all(
      ["operations", "diet-plans", "member", "members", "reports"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const invalidateWorkoutCaches = () =>
    Promise.all(
      ["operations", "workout-plans", "member", "members", "reports"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const deleteWorkoutMutation = useMutation({
    mutationFn: (planId: string) => workoutPlansApi.remove(planId),
    retry: false,
    onSuccess: invalidateWorkoutCaches,
  });

  const confirmDeleteWorkoutPlan = (plan: WorkoutPlan) => {
    const memberLabel = plan.member_name ? ` for ${plan.member_name}` : "";
    showAlert(
      "Delete workout plan",
      `Remove "${plan.title}"${memberLabel}? The member will automatically switch to PulseFit's default workout plan if no other custom workout remains.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Plan",
          style: "destructive",
          onPress: () => {
            setDeletingWorkoutId(plan.id);
            deleteWorkoutMutation.mutate(plan.id, {
              onSettled: () => setDeletingWorkoutId(null),
            });
          },
        },
      ],
    );
  };

  const deleteDietMutation = useMutation({
    mutationFn: (planId: string) => dietPlansApi.remove(planId),
    retry: false,
    onSuccess: invalidateDietCaches,
  });

  const deleteMemberDietsMutation = useMutation({
    mutationFn: (memberId: string) => dietPlansApi.removeAllForMember(memberId),
    retry: false,
    onSuccess: invalidateDietCaches,
  });

  const confirmDeleteDietPlan = (plan: DietPlan) => {
    const memberLabel = plan.member_name ? ` for ${plan.member_name}` : "";
    const actions: Array<{ text: string; style?: "cancel" | "destructive" | "default"; onPress?: () => void }> = [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete Plan",
        style: "destructive",
        onPress: () => {
          setDeletingDietId(plan.id);
          deleteDietMutation.mutate(plan.id, {
            onSettled: () => setDeletingDietId(null),
          });
        },
      },
    ];
    if (plan.member_id) {
      const targetMemberId = plan.member_id;
      actions.splice(1, 0, {
        text: `Delete All for ${plan.member_name || "Client"}`,
        style: "destructive",
        onPress: () => {
          setDeletingDietId(plan.id);
          deleteMemberDietsMutation.mutate(targetMemberId, {
            onSettled: () => setDeletingDietId(null),
          });
        },
      });
    }
    showAlert(
      "Delete diet plan",
      `Remove "${plan.title}"${memberLabel}? The member will automatically switch to PulseFit's default diet plan if no other trainer plan remains.`,
      actions,
    );
  };

  const isRefreshing =
    membersQuery.isFetching ||
    workoutsQuery.isFetching ||
    dietsQuery.isFetching ||
    attendanceQuery.isFetching;

  const assignedMembers = membersQuery.data ?? [];
  const workoutPlans = workoutsQuery.data ?? [];
  const dietPlans = dietsQuery.data ?? [];
  const attendanceRecords = attendanceQuery.data ?? [];

  const assignedMemberCount = assignedMembers.length;
  const activeMemberCount = assignedMembers.filter((member) => member.status === "active").length;
  const workoutPlanCount = workoutPlans.length;
  const dietPlanCount = dietPlans.length;
  const todayAttendance = attendanceRecords.filter((attendance) => isToday(attendance.check_in_at)).length;
  const completedSessions = attendanceRecords.filter((attendance) => attendance.check_out_at !== null).length;

  const clientPlanStatusByMemberId = useMemo(() => {
    const map: Record<
      string,
      {
        hasCustomWorkout: boolean;
        customWorkoutTitle: string | null;
        hasCustomDiet: boolean;
        customDietTitle: string | null;
      }
    > = {};
    for (const member of assignedMembers) {
      map[member.id] = {
        hasCustomWorkout: false,
        customWorkoutTitle: null,
        hasCustomDiet: false,
        customDietTitle: null,
      };
    }
    for (const plan of workoutPlans) {
      if (!plan.member_id) continue;
      if (!map[plan.member_id]) {
        map[plan.member_id] = {
          hasCustomWorkout: false,
          customWorkoutTitle: null,
          hasCustomDiet: false,
          customDietTitle: null,
        };
      }
      map[plan.member_id].hasCustomWorkout = true;
      if (!map[plan.member_id].customWorkoutTitle) {
        map[plan.member_id].customWorkoutTitle = plan.title;
      }
    }
    for (const diet of dietPlans) {
      if (!diet.member_id) continue;
      if (!map[diet.member_id]) {
        map[diet.member_id] = {
          hasCustomWorkout: false,
          customWorkoutTitle: null,
          hasCustomDiet: false,
          customDietTitle: null,
        };
      }
      map[diet.member_id].hasCustomDiet = true;
      if (!map[diet.member_id].customDietTitle) {
        map[diet.member_id].customDietTitle = diet.title;
      }
    }
    return map;
  }, [assignedMembers, workoutPlans, dietPlans]);

  return { kind: "view1" as const, props: { search, setSearch, isRefreshing, membersQuery, workoutsQuery, dietsQuery, attendanceQuery, styles, assignedMemberCount, activeMemberCount, workoutPlanCount, dietPlanCount, todayAttendance, completedSessions, navigation, assignedMembers, workoutPlans, dietPlans, attendanceRecords, clientPlanStatusByMemberId, deletingDietId, deleteDietPending: deleteDietMutation.isPending || deleteMemberDietsMutation.isPending, confirmDeleteDietPlan, deletingWorkoutId, deleteWorkoutPending: deleteWorkoutMutation.isPending, confirmDeleteWorkoutPlan } };
}

export function TrainerDashboardScreen(...args: Parameters<typeof useTrainerDashboardScreenPresentation>): React.JSX.Element {
  return <TrainerDashboardScreenView model={useTrainerDashboardScreenPresentation(...args)} />;
}
