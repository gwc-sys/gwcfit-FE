import type * as React from "react";
import { WorkoutPlansScreenView, StatView } from "./WorkoutPlansScreen.presentation";
import { createStyles } from "./WorkoutPlansScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { PrimaryButton } from "../../components/PrimaryButton";
import { Screen } from "../../components/Screen";
import { ResourceCrudPanel } from "../../features/operations/ResourceCrudPanel";
import { workoutPlanConfig } from "../../features/operations/resourceConfigs";
import { workoutPlansApi, trainersApi } from "../../services/api/operations";
import { membersApi } from "../../services/api/members";
import type {
  DayWiseWorkoutAssignPayload,
  WeeklyProgramAssignPayload,
  WorkoutPlanCreatePayload,
  WorkoutPlanUpdatePayload,
} from "../../types/saas";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, spacing, typography } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";
import { AccessDeniedScreen } from "./AccessDeniedScreen";

export function useWorkoutPlansScreenPresentation() {
  const queryClient = useQueryClient();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [createRequest, setCreateRequest] = useState(0);
  const [editRecordId, setEditRecordId] = useState<string | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [scheduleWeekOffset, setScheduleWeekOffset] = useState(0);
  const currentUser = useAuthStore((state) => state.user);
  const isTrainer = currentUser?.role === "trainer";
  const canManage = useAuthStore((state) => state.hasPermission("manage_workouts"));

  const plansQuery = useQuery({
    queryKey: ["operations", "workout-plans"],
    queryFn: () => workoutPlansApi.list({ limit: 50 }),
    enabled: canManage,
    retry: false,
  });

  const defaultCatalogQuery = useQuery({
    queryKey: ["operations", "workout-plans", "default-catalog"],
    queryFn: () => workoutPlansApi.getDefaultCatalog(),
    enabled: canManage,
    retry: false,
  });

  const membersQuery = useQuery({
    queryKey: ["members", "list"],
    queryFn: () => membersApi.list({ limit: 100 }),
    enabled: canManage,
    retry: false,
  });

  useEffect(() => {
    if (!selectedMemberId && membersQuery.data && membersQuery.data.length > 0) {
      setSelectedMemberId(membersQuery.data[0].id);
    }
  }, [membersQuery.data, selectedMemberId]);

  useEffect(() => {
    setScheduleWeekOffset(0);
  }, [selectedMemberId]);

  const memberScheduleQuery = useQuery({
    queryKey: [
      "operations",
      "workout-plans",
      "member-schedule",
      selectedMemberId,
      scheduleWeekOffset,
    ],
    queryFn: () =>
      workoutPlansApi.getMemberWeeklySchedule(selectedMemberId ?? "", {
        weekOffset: scheduleWeekOffset,
      }),
    enabled: canManage && Boolean(selectedMemberId),
    retry: false,
  });

  const trainersQuery = useQuery({
    queryKey: ["trainers", "list"],
    queryFn: () => trainersApi.list({ limit: 50 }),
    enabled: canManage && !isTrainer,
    retry: false,
  });

  const invalidateWorkoutQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["operations", "workout-plans"] });
    queryClient.invalidateQueries({ queryKey: ["crud", "workout-plans"] });
    if (selectedMemberId) {
      queryClient.invalidateQueries({
        queryKey: ["operations", "workout-plans", "member-schedule", selectedMemberId],
      });
    }
  };

  const createPlanMutation = useMutation({
    mutationFn: (payload: WorkoutPlanCreatePayload) => workoutPlansApi.create(payload),
    onSuccess: invalidateWorkoutQueries,
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: WorkoutPlanUpdatePayload }) =>
      workoutPlansApi.update(id, payload),
    onSuccess: invalidateWorkoutQueries,
  });

  const deletePlanMutation = useMutation({
    mutationFn: (id: string) => workoutPlansApi.remove(id),
    onSuccess: invalidateWorkoutQueries,
  });

  const assignDayWiseMutation = useMutation({
    mutationFn: (payload: DayWiseWorkoutAssignPayload) => workoutPlansApi.assignDayWise(payload),
    onSuccess: invalidateWorkoutQueries,
  });

  const assignWeeklyProgramMutation = useMutation({
    mutationFn: (payload: WeeklyProgramAssignPayload) => workoutPlansApi.assignWeeklyProgram(payload),
    onSuccess: invalidateWorkoutQueries,
  });

  if (!canManage) return { kind: "view1" as const, props: {} };
  return {
    kind: "view2" as const,
    props: {
      styles,
      colors,
      setCreateRequest,
      Stat,
      createRequest,
      editRecordId,
      setEditRecordId,
      formModalOpen,
      setFormModalOpen,
      selectedMemberId,
      setSelectedMemberId,
      scheduleWeekOffset,
      setScheduleWeekOffset,
      isTrainer,
      plansQuery,
      defaultCatalogQuery,
      memberScheduleQuery,
      membersQuery,
      trainersQuery,
      createPlanMutation,
      updatePlanMutation,
      deletePlanMutation,
      assignDayWiseMutation,
      assignWeeklyProgramMutation,
      queryClient,
    },
  };
}

export function WorkoutPlansScreen(...args: Parameters<typeof useWorkoutPlansScreenPresentation>): React.JSX.Element {
  return <WorkoutPlansScreenView model={useWorkoutPlansScreenPresentation(...args)} />;
}

export function useStatPresentation({
  icon,
  label,
  value,
  detail,
  tone,
  styles,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  detail: string;
  tone: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return { kind: "view1" as const, props: { styles, tone, icon, label, value, detail } };
}

function Stat(...args: Parameters<typeof useStatPresentation>): React.JSX.Element {
  return <StatView model={useStatPresentation(...args)} />;
}
