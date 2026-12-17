import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Screen } from "../../components/Screen";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { ThemeColors } from "../../theme/theme";
import { GenderWorkoutIllustration } from "../../../../components/GenderWorkoutIllustration";
import { WorkoutLivePill } from "../../../../components/WorkoutLivePill";
import { WorkoutWarmupCard } from "../../../../components/WorkoutWarmupCard";
import type { WarmupLiveTelemetry } from "../../../../utils/workoutLiveTrack";
import { images } from "../../../../assets/images";
import {
  normalizeWorkoutGender,
  resolveGenderExerciseMedia,
} from "../../../../utils/genderWorkoutMedia";
import {
  resolveWarmupForDaySlot,
  resolveWarmupForWorkout,
} from "../../../../utils/workoutWarmup";
import {
  useMemberActivity,
  useMemberAttendance,
  useMemberNotifications,
  useMemberProfile,
  useMemberProgress,
  useMemberWorkouts,
} from "../../../../hooks/useMember";
import { useAuthStore } from "../../../../store/useAuthStore";
import { computeDayWorkoutGoalData } from "../../../../utils/workoutGoalMetrics";
import {
  buildScrollableCalendarDays,
  buildSubscriptionCalendarWeeks,
  formatCalendarMonthYear,
  formatCalendarShortDate,
  getCalendarSourceLabel,
  normalizeWeeklySlot,
  resolveSelectedCalendarDay,
  resolveWorkoutForCalendarDay,
  type CalendarWeekGroup,
  type ResolvedCalendarDay,
} from "../../../../utils/calendarWorkoutSchedule";
import type {
  useButtonPresentation,
  useMemberWorkoutScreenPresentation,
  useMetricPresentation,
  useStatePresentation,
  useWorkoutCardPresentation,
} from "../../../../screens/member/MemberWorkoutScreen";
import type {
  DefaultWorkoutProgramKey,
  MemberWorkout,
  MemberWorkoutScheduleOverview,
  UpcomingWorkoutDaySlot,
} from "../../../../types/member";

type FilterType = "all" | "completed" | "pending" | "not-started";

interface WorkoutDisplayItem {
  id: string;
  title: string;
  tag: string;
  tagType: "not-started" | "pending" | "completed";
  tagColor: string;
  tagBg: string;
  focus: string;
  subtitle: string;
  subtitleColor: string;
  duration: string;
  durationMinutes: number;
  thumbnail: any;
  iconBadgeBg: string;
  iconBadgeName: keyof typeof Ionicons.glyphMap;
  trainer: string;
  trainerInitial: string;
  trainerAvatarBg: string;
  target: string;
  exercises: string;
  status: "not-started" | "pending" | "completed";
  actionButtonLabel: string;
  actionButtonBg: string;
  actionButtonTextColor: string;
  actionButtonBorder?: string;
  scheduleLabel?: string;
  scheduleIconColor?: string;
  rawWorkout: MemberWorkout;
}

function readString(source: unknown, keys: string[], fallback = ""): string {
  if (!source || typeof source !== "object") return fallback;
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    const val = record[key];
    if ((typeof val === "string" || typeof val === "number") && String(val).trim()) {
      return String(val).trim();
    }
  }
  return fallback;
}

function readNumber(source: unknown, keys: string[], fallback = 0): number {
  const raw = readString(source, keys);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function extractExercisesFromWorkout(workout: MemberWorkout): Array<{
  name: string;
  group: string;
  gender: string;
  exerciseId: string;
  durationMinutes: number;
}> {
  const rawSessions = workout.sessions?.length
    ? workout.sessions
    : workout.weekly_plan ?? [];
  const results: Array<{
    name: string;
    group: string;
    gender: string;
    exerciseId: string;
    durationMinutes: number;
  }> = [];

  rawSessions.forEach((sessionItem, idx) => {
    if (!sessionItem || typeof sessionItem !== "object") return;
    const record = sessionItem as Record<string, unknown>;
    if (Array.isArray(record.exercises) && record.exercises.length > 0) {
      record.exercises.forEach((ex, exIdx) => {
        const name = readString(ex, ["name", "title", "exercise_name"], `Exercise ${exIdx + 1}`);
        const group = readString(ex, ["group", "category", "focus", "muscle_group"], workout.goal);
        const gender = readString(ex, ["gender"]);
        const exerciseId = readString(ex, ["exerciseId", "exercise_id", "slug"]);
        const durationMinutes = readNumber(ex, ["duration_minutes", "duration"], 0);
        results.push({ name, group, gender, exerciseId, durationMinutes });
      });
    } else {
      const name = readString(record, ["name", "title", "exercise_name"], "");
      const group = readString(record, ["group", "category", "focus", "muscle_group"], workout.goal);
      const gender = readString(record, ["gender"]);
      const exerciseId = readString(record, ["exerciseId", "exercise_id", "slug"]);
      const durationMinutes = readNumber(record, ["duration_minutes", "duration"], 0);
      if (name) {
        results.push({ name, group, gender, exerciseId, durationMinutes });
      } else if (idx === 0 && durationMinutes > 0) {
        results.push({ name: "", group, gender, exerciseId, durationMinutes });
      }
    }
  });

  return results;
}

function resolveWorkoutThumbnail(
  workout: MemberWorkout,
  exercises: ReturnType<typeof extractExercisesFromWorkout>,
  memberGender?: string | null,
) {
  const first = exercises[0];
  if (typeof resolveGenderExerciseMedia === "function") {
    const media = resolveGenderExerciseMedia({
      memberGender,
      sessionGender: first?.gender ?? null,
      exerciseId: first?.exerciseId ?? null,
      name: first?.name ?? workout.workout_plan_name,
      group: first?.group ?? workout.category ?? workout.goal,
      category: workout.category,
    });
    if (media.image) return media.image;
  }
  return null;
}

function formatDurationLabel(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0m";
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

function formatScheduleLabel(startsAt?: string | null): string {
  if (!startsAt) return "Schedule pending";
  const parsed = new Date(startsAt);
  if (Number.isNaN(parsed.getTime())) return "Schedule pending";
  const now = new Date();
  const isToday =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();
  if (isToday) {
    const hasTime = parsed.getHours() !== 0 || parsed.getMinutes() !== 0;
    if (hasTime) {
      return `${parsed.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} Today`;
    }
    return "Scheduled Today";
  }
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function MemberWorkoutScreenView({
  model,
}: {
  model?: any;
}): React.JSX.Element {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const mutedText = isDark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 28, 30, 0.68)";

  const navigation = useNavigation<any>();
  const user = useAuthStore((s) => s.user);
  const { width } = useWindowDimensions();
  const isNarrow = width < 980;

  const hookQuery = useMemberWorkouts();
  const query = model?.props?.query ?? hookQuery;
  const rawWorkouts = (query.data as MemberWorkout[]) ?? [];
  const workoutSchedule: MemberWorkoutScheduleOverview | null =
    model?.props?.workoutSchedule ?? model?.props?.workoutScheduleQuery?.data ?? null;
  const workoutScheduleQuery = model?.props?.workoutScheduleQuery;
  const scheduleWeekOffset: number =
    typeof model?.props?.scheduleWeekOffset === "number"
      ? model.props.scheduleWeekOffset
      : (workoutSchedule?.week_offset ?? 0);
  const setScheduleWeekOffset = model?.props?.setScheduleWeekOffset;
  const selectDefaultProgram = model?.props?.selectDefaultProgram;
  const isDefaultWorkoutMode =
    workoutSchedule?.source === "default" ||
    (rawWorkouts.length > 0 &&
      rawWorkouts.every((w) => Boolean(w.is_default_plan || w.workout_source === "default")));
  const maxWeekOffset: number = workoutSchedule?.max_week_offset ?? 0;
  const isSubscriptionExpired = workoutSchedule?.subscription_status === "expired";
  const hasCalendarMode = Boolean(workoutSchedule);

  const activityQuery = useMemberActivity();
  const progressQuery = useMemberProgress();
  const attendanceQuery = useMemberAttendance();
  const profileQuery = useMemberProfile();
  const unreadNotificationsQuery = useMemberNotifications(true);

  const profile = model?.props?.profile ?? profileQuery.data;
  const memberGenderRaw = model?.props?.memberGender ?? profile?.gender ?? null;
  const effectiveMemberGender: "Male" | "Female" =
    typeof normalizeWorkoutGender === "function"
      ? normalizeWorkoutGender(memberGenderRaw)
      : String(memberGenderRaw ?? "").trim().toLowerCase().startsWith("f")
        ? "Female"
        : "Male";
  const unreadNotifications = unreadNotificationsQuery.data ?? [];

  // Local UI state: selected calendar day, expandable calendar & split pickers
  const [filter, setFilter] = useState<FilterType>("all");
  const [search, setSearch] = useState("");
  const [selectedCalendarKey, setSelectedCalendarKey] = useState<string | null>(null);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const webLiveTrack = model?.props?.liveTrack;
  const webOnWarmupLiveChange = model?.props?.onWarmupLiveChange as
    | ((telemetry: WarmupLiveTelemetry) => void)
    | undefined;
  const webWarmupStopSignal: number =
    typeof model?.props?.warmupStopSignal === "number" ? model.props.warmupStopSignal : 0;
  const [splitPickerExpanded, setSplitPickerExpanded] = useState(false);
  const [completedWarmupByPlan, setCompletedWarmupByPlan] = useState<Record<string, number>>({});
  const [webCalendarScrollRef] = useState<{
    current: { scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void } | null;
  }>(() => ({ current: null }));
  const [webCalendarScrollX] = useState<{ current: number }>(() => ({ current: 0 }));

  const formatShortIso = (iso?: string | null) =>
    typeof formatCalendarShortDate === "function" ? formatCalendarShortDate(iso) : (iso ?? "");
  const formatMonthIso = (iso?: string | null) =>
    typeof formatCalendarMonthYear === "function" ? formatCalendarMonthYear(iso) : (iso ?? "");

  const scrollableCalendarDays: ResolvedCalendarDay[] = useMemo(() => {
    if (!workoutSchedule) return [];
    if (typeof buildScrollableCalendarDays === "function") {
      return buildScrollableCalendarDays(workoutSchedule);
    }
    if (!Array.isArray(workoutSchedule.weekly_schedule)) return [];
    if (typeof normalizeWeeklySlot === "function") {
      return workoutSchedule.weekly_schedule.map((slot) =>
        normalizeWeeklySlot(slot, Boolean(workoutSchedule.has_trainer_workouts)),
      );
    }
    return [];
  }, [workoutSchedule]);

  const calendarWeeks: CalendarWeekGroup[] = useMemo(() => {
    if (!hasCalendarMode || typeof buildSubscriptionCalendarWeeks !== "function") return [];
    return buildSubscriptionCalendarWeeks(workoutSchedule);
  }, [hasCalendarMode, workoutSchedule]);

  const selectedCalendarDay: ResolvedCalendarDay | null = useMemo(() => {
    if (!hasCalendarMode) return null;
    if (typeof resolveSelectedCalendarDay === "function") {
      return resolveSelectedCalendarDay(workoutSchedule, selectedCalendarKey);
    }
    return scrollableCalendarDays.find((s) => s.isToday) ?? scrollableCalendarDays[0] ?? null;
  }, [hasCalendarMode, workoutSchedule, selectedCalendarKey, scrollableCalendarDays]);

  const nudgeWebCalendar = (direction: -1 | 1) => {
    const step = 128 * 4;
    const nextX = Math.max(0, webCalendarScrollX.current + direction * step);
    const atStartEdge = direction < 0 && webCalendarScrollX.current <= 4;
    if (atStartEdge && setScheduleWeekOffset && scheduleWeekOffset > 0) {
      setSelectedCalendarKey(null);
      setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1));
      return;
    }
    webCalendarScrollX.current = nextX;
    webCalendarScrollRef.current?.scrollTo?.({ x: nextX, animated: true });
    if (setScheduleWeekOffset && scrollableCalendarDays.length <= 7) {
      if (direction > 0 && scheduleWeekOffset < maxWeekOffset) {
        setScheduleWeekOffset(Math.min(maxWeekOffset, scheduleWeekOffset + 1));
      } else if (direction < 0 && scheduleWeekOffset > 0) {
        setScheduleWeekOffset(Math.max(0, scheduleWeekOffset - 1));
      }
    }
  };

  const selectedDayWorkout: MemberWorkout | null = useMemo(() => {
    if (!hasCalendarMode) return null;
    if (typeof resolveWorkoutForCalendarDay === "function") {
      return resolveWorkoutForCalendarDay(rawWorkouts, selectedCalendarDay);
    }
    return selectedCalendarDay?.workoutPlanUuid
      ? (rawWorkouts.find((w) => w.workout_plan_uuid === selectedCalendarDay.workoutPlanUuid) ?? null)
      : null;
  }, [hasCalendarMode, rawWorkouts, selectedCalendarDay]);

  const subscriptionBadgeText = isSubscriptionExpired
    ? "Subscription Expired"
    : workoutSchedule?.subscription_end_date
      ? `Valid until ${formatShortIso(workoutSchedule.subscription_end_date)}${
          typeof workoutSchedule.subscription_days_remaining === "number" &&
          workoutSchedule.subscription_days_remaining > 0
            ? ` • ${workoutSchedule.subscription_days_remaining}d left`
            : ""
        }`
      : null;
  const calendarMonthHeading = workoutSchedule
    ? formatMonthIso(selectedCalendarDay?.workoutDate ?? workoutSchedule.week_start) ||
      `${formatShortIso(workoutSchedule.week_start)} – ${formatShortIso(workoutSchedule.week_end)}`
    : "Schedule";
  const weekRangeHeading = workoutSchedule
    ? `${
        scheduleWeekOffset === 0
          ? "This Week"
          : scheduleWeekOffset === 1
            ? "Next Week"
            : `Week ${scheduleWeekOffset + 1}`
      } (${formatShortIso(workoutSchedule.week_start)} – ${formatShortIso(workoutSchedule.week_end)})`
    : "This Week";

  // Formatted current date for header pill
  const formattedTodayDate = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date()),
    []
  );

  // Map real backend workouts to display items
  const displayPlans = useMemo(() => {
    return rawWorkouts.map((w): WorkoutDisplayItem => {
      const s = (w.completion_status || "").toLowerCase();
      let tType: "not-started" | "pending" | "completed" = "not-started";
      let tColor = "#E91E63";
      let tBg = "rgba(233, 30, 99, 0.15)";
      let tag = "Not Started";
      let actBg = "#E91E63";
      let actText = "#FFFFFF";

      if (s.includes("complete")) {
        tType = "completed";
        tColor = "#34C759";
        tBg = "rgba(52, 199, 89, 0.15)";
        tag = "Completed";
        actBg = "rgba(52, 199, 89, 0.12)";
        actText = "#34C759";
      } else if (s.includes("pending") || s.includes("progress")) {
        tType = "pending";
        tColor = "#007AFF";
        tBg = "rgba(0, 122, 255, 0.15)";
        tag = "Pending Today";
        actBg = "#E91E63";
        actText = "#FFFFFF";
      }

      const extractedExercises = extractExercisesFromWorkout(w);
      const validExerciseNames = extractedExercises.map((e) => e.name).filter(Boolean);
      const exercisesLabel =
        validExerciseNames.length > 0
          ? validExerciseNames.slice(0, 3).join(", ")
          : w.trainer_notes?.trim() || "Assigned trainer exercises";

      const explicitDuration =
        readNumber(w.today_workout, ["duration_minutes", "duration"], 0) ||
        extractedExercises.reduce((sum, e) => sum + e.durationMinutes, 0);
      const durationMinutes =
        explicitDuration > 0
          ? explicitDuration
          : validExerciseNames.length > 0
            ? Math.max(30, validExerciseNames.length * 8)
            : 45;

      const focusLabel =
        extractedExercises[0]?.group ||
        w.category ||
        (w.goal ? `${w.goal} Focus` : "Full Body Focus");

      const isDefaultPlan = Boolean(w.is_default_plan || w.workout_source === "default");
      const rawTrainer = isDefaultPlan
        ? (w.trainer_name || "PulseFit Default").trim()
        : (w.trainer_name || "Assigned Coach").trim();
      const cleanTrainerName = rawTrainer.replace(/^trainer\s+/i, "").trim() || rawTrainer;
      const trainerInitial = isDefaultPlan ? "P" : (cleanTrainerName[0] || "T").toUpperCase();

      const targetCategory = w.category || w.goal || "Full Body";
      const scheduledDaysShort =
        Array.isArray(w.scheduled_days) && w.scheduled_days.length > 0
          ? w.scheduled_days.map((d) => d.slice(0, 3)).join(", ")
          : null;
      const defaultScheduleText = scheduledDaysShort
        ? `${w.is_assigned_today ? "Today • " : ""}${scheduledDaysShort} (${w.weekly_frequency ?? w.scheduled_days?.length ?? 1}x/wk)`
        : formatScheduleLabel(w.starts_at);

      return {
        id: w.workout_plan_uuid,
        title: w.workout_plan_name,
        tag: w.is_assigned_today && isDefaultPlan && tType !== "completed" ? "Today's Workout" : tag,
        tagType: tType,
        tagColor: tColor,
        tagBg: tBg,
        focus: focusLabel.toLowerCase().includes("focus") ? focusLabel : `${focusLabel} Focus`,
        subtitle: isDefaultPlan
          ? `${w.goal || "Fitness"} • ${w.level || "All Levels"} • Repeats ${w.weekly_frequency ?? 1}x/week`
          : `${w.goal || "Fitness"} • ${w.level || "All Levels"}`,
        subtitleColor:
          tType === "completed" ? "#34C759" : tType === "pending" ? "#E91E63" : "#E91E63",
        duration: `${durationMinutes} Mins`,
        durationMinutes,
        thumbnail: resolveWorkoutThumbnail(w, extractedExercises, memberGenderRaw),
        iconBadgeBg:
          tType === "completed" ? "#34C759" : tType === "pending" ? "#007AFF" : "#E91E63",
        iconBadgeName:
          tType === "completed" ? "checkmark" : tType === "pending" ? "flash" : "barbell",
        trainer: isDefaultPlan ? "PulseFit Default Plan" : `Trainer: ${cleanTrainerName}`,
        trainerInitial,
        trainerAvatarBg: isDefaultPlan ? "#007AFF" : tType === "pending" ? "#007AFF" : "#E91E63",
        target: `Target: ${targetCategory}`,
        exercises: exercisesLabel,
        status: tType,
        actionButtonLabel: tType === "completed" ? "Completed" : "Start Workout",
        actionButtonBg: actBg,
        actionButtonTextColor: actText,
        actionButtonBorder: tType === "completed" ? "rgba(52, 199, 89, 0.4)" : undefined,
        scheduleLabel: isDefaultPlan ? defaultScheduleText : formatScheduleLabel(w.starts_at),
        scheduleIconColor: "#007AFF",
        rawWorkout: w,
      };
    });
  }, [rawWorkouts, memberGenderRaw]);

  const todayWarmupDoneMins = useMemo(
    () =>
      rawWorkouts.reduce((sum, w) => {
        if (w.is_assigned_today === false) return sum;
        const mins = completedWarmupByPlan[w.workout_plan_uuid] ?? 0;
        return sum + (mins > 0 ? mins : 0);
      }, 0),
    [rawWorkouts, completedWarmupByPlan],
  );

  // Real Day-Based Workout & Month-Wise Consistency Calculations
  const dayGoalData = useMemo(
    () =>
      computeDayWorkoutGoalData(rawWorkouts, {
        weightKg: profile?.weight,
        completedWarmupMinutes: todayWarmupDoneMins,
      }),
    [rawWorkouts, profile?.weight, todayWarmupDoneMins]
  );

  const completedCount = dayGoalData.completed;
  const completedTarget = dayGoalData.completedTarget;

  const completedTrendText = useMemo(() => {
    if (completedTarget <= 0) return "Rest day";
    return `${completedCount}/${completedTarget} today`;
  }, [completedCount, completedTarget]);

  const completedProgressPct = useMemo(() => {
    if (completedTarget <= 0) return 0;
    return Math.min(100, Math.round((completedCount / completedTarget) * 100));
  }, [completedCount, completedTarget]);

  const consistencyPct = dayGoalData.consistency;

  const consistencyStatusLabel = useMemo(() => {
    if (dayGoalData.monthlyTargetDays > 0) {
      return `${dayGoalData.monthlyCompletedDays}/${dayGoalData.monthlyTargetDays} days`;
    }
    if (consistencyPct >= 70) return "↗ Optimal";
    if (consistencyPct >= 40) return "↗ On Track";
    if (consistencyPct > 0) return "↗ Building";
    return "↗ Start Today";
  }, [consistencyPct, dayGoalData.monthlyCompletedDays, dayGoalData.monthlyTargetDays]);

  const totalCalories = dayGoalData.calories;
  const caloriesTarget = dayGoalData.caloriesTarget;

  const caloriesProgressPct = useMemo(() => {
    if (caloriesTarget <= 0) return 0;
    return Math.min(100, Math.round((totalCalories / caloriesTarget) * 100));
  }, [totalCalories, caloriesTarget]);

  const totalDurationMinutes = dayGoalData.duration;
  const durationTargetMinutes = dayGoalData.durationTarget;

  const durationProgressPct = useMemo(() => {
    if (durationTargetMinutes <= 0) return 0;
    return Math.min(100, Math.round((totalDurationMinutes / durationTargetMinutes) * 100));
  }, [totalDurationMinutes, durationTargetMinutes]);

  // Filter & Search (in Calendar Mode, show ONLY the selected calendar day's single workout!)
  const filteredPlans = useMemo(() => {
    if (hasCalendarMode) {
      if (!selectedDayWorkout) return [];
      const matched = displayPlans.find((item) => item.id === selectedDayWorkout.workout_plan_uuid);
      return matched ? [matched] : [];
    }
    return displayPlans.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (search.trim()) {
        const queryLower = search.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(queryLower);
        const matchesFocus = item.focus.toLowerCase().includes(queryLower);
        const matchesTrainer = item.trainer.toLowerCase().includes(queryLower);
        const matchesExercises = item.exercises.toLowerCase().includes(queryLower);
        return matchesTitle || matchesFocus || matchesTrainer || matchesExercises;
      }
      return true;
    });
  }, [hasCalendarMode, selectedDayWorkout, displayPlans, filter, search]);

  const handleStartWorkout = (item: WorkoutDisplayItem) => {
    if (item.rawWorkout?.workout_plan_uuid) {
      navigation.navigate("MemberWorkoutDetail", {
        workoutPlanUuid: item.rawWorkout.workout_plan_uuid,
      });
    }
  };

  const handleCardPress = (item: WorkoutDisplayItem) => {
    if (item.rawWorkout?.workout_plan_uuid) {
      navigation.navigate("MemberWorkoutDetail", {
        workoutPlanUuid: item.rawWorkout.workout_plan_uuid,
      });
    }
  };

  const handleRefreshAll = () => {
    void query.refetch();
    void workoutScheduleQuery?.refetch?.();
    void activityQuery.refetch();
    void progressQuery.refetch();
    void attendanceQuery.refetch();
  };

  const avatarPhoto = profile?.profile_photo;
  const avatarInitial = (
    profile?.member_name?.[0] ||
    user?.full_name?.[0] ||
    user?.email?.[0] ||
    "M"
  ).toUpperCase();

  return (
    <Screen
      scroll
      maxWidth="none"
      style={styles.screenContainer}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={handleRefreshAll}
          tintColor="#E91E63"
        />
      }
    >
      {/* =================================================================== */}
      {/* 1. TOP HEADER BAR                                                   */}
      {/* =================================================================== */}
      <View style={[styles.headerRow, isNarrow ? styles.headerRowNarrow : null]}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Workouts & Training</Text>
          <Text style={styles.headerSubtitle}>
            Track your workout plans, consistency, and active energy goals
          </Text>
        </View>

        <View style={[styles.headerRight, isNarrow ? styles.headerRightNarrow : null]}>
          {/* Search Bar with ⌘K Badge */}
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={15} color={mutedText} style={{ marginRight: 8 }} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search workouts..."
              placeholderTextColor={mutedText}
              style={styles.searchInput}
            />
            <View style={styles.cmdKeyBadge}>
              <Text style={styles.cmdKeyText}>⌘K</Text>
            </View>
          </View>

          {/* Date Dropdown Pill */}
          <View style={styles.datePill}>
            <Ionicons name="calendar-outline" size={15} color="#E91E63" style={{ marginRight: 6 }} />
            <Text style={styles.dateText}>{formattedTodayDate}</Text>
            <Ionicons name="chevron-down" size={13} color={mutedText} style={{ marginLeft: 6 }} />
          </View>

          {/* Notification Bell Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => navigation.navigate("MemberNotifications")}
            style={({ pressed }) => [styles.iconBtn, pressed ? styles.btnPressed : null]}
          >
            <Ionicons name="notifications-outline" size={18} color={colors.ink} />
            {unreadNotifications.length > 0 ? <View style={styles.notificationDot} /> : null}
          </Pressable>

          {/* Profile Avatar Circle */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Member Profile"
            onPress={() => navigation.navigate("AppTabs", { screen: "MemberProfileHome" })}
            style={({ pressed }) => [
              styles.avatarCircle,
              { overflow: "hidden" },
              pressed ? styles.btnPressed : null,
            ]}
          >
            {avatarPhoto ? (
              <Image
                source={{ uri: avatarPhoto }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="cover"
              />
            ) : (
              <Text style={styles.avatarText}>{avatarInitial}</Text>
            )}
          </Pressable>
        </View>
      </View>

      {/* Auto-Triggered Live Track Dynamic Pill (appears when Warm-Up or Workout starts; click to cycle Warm-Up -> Workout -> Workout Goal) */}
      {webLiveTrack?.isLiveTracking && webLiveTrack?.snapshot && typeof WorkoutLivePill === "function" ? (
        <View style={{ marginBottom: 14 }}>
          <WorkoutLivePill
            visible={webLiveTrack.isLiveTracking}
            activeMode={webLiveTrack.activeMode ?? "warmup"}
            pillText={webLiveTrack.snapshot.pillText}
            pillIcon={webLiveTrack.snapshot.pillIcon}
            accentColor={webLiveTrack.snapshot.pillAccentColor}
            trackColor={webLiveTrack.snapshot.pillTrackColor}
            dark={isDark}
            onCycleMode={() => webLiveTrack.cycleLiveMode?.()}
            onStop={() => webLiveTrack.stopLiveTrack?.()}
          />
        </View>
      ) : null}

      {/* =================================================================== */}
      {/* 2. TOP 4 METRIC CARDS ROW                                           */}
      {/* =================================================================== */}
      <View style={[styles.metricsRow, isNarrow ? styles.metricsRowNarrow : null]}>
        {/* Card 1: Completed Workouts */}
        <View style={[styles.metricCard, isNarrow ? styles.metricCardNarrow : null]}>
          <View style={styles.metricCardHeader}>
            <View style={[styles.squircleBadge, { backgroundColor: "rgba(233, 30, 99, 0.15)", borderColor: "rgba(233, 30, 99, 0.3)" }]}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#E91E63" />
            </View>
            <View style={[styles.metricPillBadge, { backgroundColor: "rgba(233, 30, 99, 0.12)" }]}>
              <Text style={[styles.metricPillBadgeText, { color: "#E91E63" }]}>Today</Text>
            </View>
          </View>

          <View style={styles.metricCardBody}>
            <Text style={styles.metricLabel}>COMPLETED WORKOUTS</Text>
            <View style={styles.metricValueLine}>
              <Text style={styles.metricBigNumber}>{completedCount}</Text>
              <Text style={[styles.metricTrendText, { color: "#34C759" }]}>
                {completedTrendText}
              </Text>
            </View>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${completedProgressPct}%`, backgroundColor: "#E91E63" },
              ]}
            />
          </View>
        </View>

        {/* Card 2: Consistency Target */}
        <View style={[styles.metricCard, isNarrow ? styles.metricCardNarrow : null]}>
          <View style={styles.metricCardHeader}>
            <View style={[styles.squircleBadge, { backgroundColor: "rgba(52, 199, 89, 0.15)", borderColor: "rgba(52, 199, 89, 0.3)" }]}>
              <Ionicons name="pulse" size={18} color="#34C759" />
            </View>
            <View style={[styles.metricPillBadge, { backgroundColor: "rgba(52, 199, 89, 0.12)" }]}>
              <Text style={[styles.metricPillBadgeText, { color: "#34C759" }]}>{dayGoalData.monthLabel}</Text>
            </View>
          </View>

          <View style={styles.metricCardBody}>
            <Text style={styles.metricLabel}>MONTHLY CONSISTENCY</Text>
            <View style={styles.metricValueLine}>
              <Text style={styles.metricBigNumber}>{consistencyPct}%</Text>
              <Text style={[styles.metricTrendText, { color: "#34C759" }]}>
                {consistencyStatusLabel}
              </Text>
            </View>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${consistencyPct}%`, backgroundColor: "#34C759" },
              ]}
            />
          </View>
        </View>

        {/* Card 3: Total Calories */}
        <View style={[styles.metricCard, isNarrow ? styles.metricCardNarrow : null]}>
          <View style={styles.metricCardHeader}>
            <View style={[styles.squircleBadge, { backgroundColor: "rgba(233, 30, 99, 0.15)", borderColor: "rgba(233, 30, 99, 0.3)" }]}>
              <Ionicons name="flame" size={18} color="#E91E63" />
            </View>
            <View style={[styles.metricPillBadge, { backgroundColor: "rgba(233, 30, 99, 0.12)" }]}>
              <Text style={[styles.metricPillBadgeText, { color: "#E91E63" }]}>Active Energy</Text>
            </View>
          </View>

          <View style={styles.metricCardBody}>
            <Text style={styles.metricLabel}>TOTAL CALORIES</Text>
            <View style={styles.metricValueLine}>
              <Text style={styles.metricBigNumber}>
                {totalCalories.toLocaleString("en-US")}
              </Text>
              <Text style={styles.metricUnitText}>
                {` / ${caloriesTarget.toLocaleString("en-US")} kcal`}
              </Text>
            </View>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${caloriesProgressPct}%`, backgroundColor: "#E91E63" },
              ]}
            />
          </View>
        </View>

        {/* Card 4: Total Duration */}
        <View style={[styles.metricCard, isNarrow ? styles.metricCardNarrow : null]}>
          <View style={styles.metricCardHeader}>
            <View style={[styles.squircleBadge, { backgroundColor: "rgba(0, 122, 255, 0.15)", borderColor: "rgba(0, 122, 255, 0.3)" }]}>
              <Ionicons name="time-outline" size={18} color="#007AFF" />
            </View>
            <View style={[styles.metricPillBadge, { backgroundColor: "rgba(0, 122, 255, 0.12)" }]}>
              <Text style={[styles.metricPillBadgeText, { color: "#007AFF" }]}>Today</Text>
            </View>
          </View>

          <View style={styles.metricCardBody}>
            <Text style={styles.metricLabel}>TOTAL DURATION</Text>
            <View style={styles.metricValueLine}>
              <Text style={styles.metricBigNumber}>
                {formatDurationLabel(totalDurationMinutes)}
              </Text>
              <Text style={styles.metricUnitText}>
                {` / ${formatDurationLabel(durationTargetMinutes)}`}
              </Text>
            </View>
          </View>

          <View style={styles.progressBarTrack}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${durationProgressPct}%`, backgroundColor: "#007AFF" },
              ]}
            />
          </View>
        </View>
      </View>

      {/* =================================================================== */}
      {/* 2B. COMPACT INTERACTIVE CALENDAR (CLICK ANY DAY TO VIEW ITS WORKOUT) */}
      {/* =================================================================== */}
      {workoutSchedule ? (
        <View style={styles.defaultScheduleCard}>
          <View style={[styles.defaultScheduleTop, isNarrow ? styles.defaultScheduleTopNarrow : null]}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.defaultBadgesRow}>
                <View style={styles.defaultPillBadge}>
                  <Ionicons name="calendar-outline" size={13} color="#E91E63" />
                  <Text style={[styles.defaultPillText, { color: colors.ink }]}>
                    {calendarMonthHeading}
                  </Text>
                </View>
                <View
                  style={[
                    styles.cycleBadge,
                    workoutSchedule.week_cycle_completed ? styles.cycleBadgeDone : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.cycleBadgeText,
                      workoutSchedule.week_cycle_completed ? styles.cycleBadgeTextDone : null,
                    ]}
                  >
                    {`${workoutSchedule.completed_sessions_this_week}/${workoutSchedule.total_sessions_per_week} done this week`}
                  </Text>
                </View>
                {subscriptionBadgeText ? (
                  <View
                    style={[
                      styles.cycleBadge,
                      isSubscriptionExpired ? styles.subExpiredBadge : styles.cycleBadgeDone,
                    ]}
                  >
                    <Text
                      style={[
                        styles.cycleBadgeText,
                        isSubscriptionExpired ? styles.subExpiredBadgeText : styles.cycleBadgeTextDone,
                      ]}
                    >
                      {subscriptionBadgeText}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.defaultScheduleSub}>
                {`${weekRangeHeading} • Click any date to view its Trainer or Default workout`}
              </Text>
            </View>

            {/* Compact Calendar Controls: Left/Right Scroll + Full Calendar Grid + Weekly Split */}
            <View style={styles.webWeekNavRow}>
              {scrollableCalendarDays.length > 7 || maxWeekOffset > 0 || scheduleWeekOffset > 0 ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous week schedule"
                    onPress={() => nudgeWebCalendar(-1)}
                    style={styles.webWeekNavBtn}
                  >
                    <Ionicons name="chevron-back" size={14} color={colors.ink} />
                    <Text style={styles.webWeekNavBtnText}>Left</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next week schedule"
                    onPress={() => nudgeWebCalendar(1)}
                    style={styles.webWeekNavBtn}
                  >
                    <Text style={styles.webWeekNavBtnText}>Right</Text>
                    <Ionicons name="chevron-forward" size={14} color={colors.ink} />
                  </Pressable>
                </>
              ) : null}

              {calendarWeeks.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={calendarExpanded ? "Hide full calendar" : "Open full calendar"}
                  onPress={() => {
                    setCalendarExpanded((v) => !v);
                    setSplitPickerExpanded(false);
                  }}
                  style={[
                    styles.webWeekNavBtn,
                    calendarExpanded ? styles.webCalendarToolActive : null,
                  ]}
                >
                  <Ionicons name="grid-outline" size={13} color={calendarExpanded ? "#FFFFFF" : colors.ink} />
                  <Text style={[styles.webWeekNavBtnText, calendarExpanded ? { color: "#FFFFFF" } : null]}>Calendar</Text>
                </Pressable>
              ) : null}

              {workoutSchedule.available_programs.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    splitPickerExpanded ? "Hide weekly split options" : "Change weekly split"
                  }
                  onPress={() => {
                    setSplitPickerExpanded((v) => !v);
                    setCalendarExpanded(false);
                  }}
                  style={[
                    styles.webWeekNavBtn,
                    splitPickerExpanded ? styles.webCalendarToolActive : null,
                  ]}
                >
                  <Ionicons name="repeat-outline" size={13} color={splitPickerExpanded ? "#FFFFFF" : colors.ink} />
                  <Text style={[styles.webWeekNavBtnText, splitPickerExpanded ? { color: "#FFFFFF" } : null]}>Split</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Horizontal Scrollable Calendar Strip (Swipe/Scroll Left & Right across valid dates) */}
          <ScrollView
            ref={(node) => {
              webCalendarScrollRef.current = node;
            }}
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(event) => {
              webCalendarScrollX.current = event.nativeEvent?.contentOffset?.x ?? 0;
            }}
            contentContainerStyle={styles.webCalendarScrollRow}
          >
            {scrollableCalendarDays.map((slot) => {
              const isSelected = selectedCalendarDay?.key === slot.key;
              const isExpiredSlot = !slot.isSubscriptionValid || slot.source === "expired";
              const isTrainerSlot = slot.source === "trainer";
              const scopeSuffix =
                typeof getCalendarSourceLabel === "function"
                  ? getCalendarSourceLabel(slot)
                  : isTrainerSlot
                    ? "Trainer"
                    : "Default";
              return (
                <Pressable
                  key={slot.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${slot.day}${slot.dateLabel ? ` ${slot.dateLabel}` : ""}: ${slot.workoutTitle}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedCalendarKey(slot.key)}
                  style={({ pressed }) => [
                    styles.webScrollDayCard,
                    slot.isToday && !isSelected ? styles.webDayCardTodayRing : null,
                    isSelected ? styles.webDayCardToday : null,
                    slot.completed && !isSelected ? styles.webDayCardDone : null,
                    isTrainerSlot && !isSelected ? styles.webDayCardTrainer : null,
                    (slot.isRestDay || isExpiredSlot) && !isSelected ? styles.webDayCardRest : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <View style={styles.webDayHeader}>
                    <Text
                      style={[
                        styles.webDayShort,
                        isSelected ? styles.webDayShortToday : null,
                      ]}
                    >
                      {slot.dateLabel ? `${slot.shortDay} · ${slot.dateLabel}` : slot.shortDay}
                    </Text>
                    {isExpiredSlot ? (
                      <Ionicons name="lock-closed-outline" size={13} color="#FF3B30" />
                    ) : slot.completed ? (
                      <Ionicons name="checkmark-circle" size={14} color="#34C759" />
                    ) : slot.isToday ? (
                      <Text style={styles.webTodayTag}>TODAY</Text>
                    ) : null}
                  </View>
                  <Text style={styles.webDayTitle} numberOfLines={1}>
                    {isExpiredSlot ? "Sub Ended" : slot.isRestDay ? "Rest Day" : slot.focus}
                  </Text>
                  <Text
                    style={[
                      styles.webDayMeta,
                      isTrainerSlot ? { color: "#34C759", opacity: 1 } : null,
                      isExpiredSlot ? { color: "#FF3B30", opacity: 0.9 } : null,
                    ]}
                    numberOfLines={1}
                  >
                    {isExpiredSlot
                      ? "Renew plan"
                      : slot.isRestDay
                        ? "Recovery"
                        : scopeSuffix}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Expandable Full Valid Subscription Calendar Grid (only when "Calendar" clicked) */}
          {calendarExpanded && calendarWeeks.length > 0 ? (
            <View style={styles.webUpcomingSection}>
              <Text style={styles.webProgramRowLabel}>
                {`VALID SUBSCRIPTION CALENDAR (${workoutSchedule.upcoming_days_total ?? 0} DAYS) — CLICK ANY DATE`}
              </Text>
              <View style={{ gap: 10 }}>
                {calendarWeeks.map((group) => (
                  <View key={group.weekIndex} style={{ gap: 6 }}>
                    <Text style={styles.webUpcomingSub}>{group.weekLabel}</Text>
                    <View style={styles.webCalendarChipRow}>
                      {group.days.map((day) => {
                        const isSelected = selectedCalendarDay?.key === day.key;
                        const isTrainerDay = day.source === "trainer";
                        return (
                          <Pressable
                            key={day.key}
                            accessibilityRole="button"
                            accessibilityLabel={`Calendar ${day.dateLabel} ${day.day}: ${day.workoutTitle}`}
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => {
                              setSelectedCalendarKey(day.key);
                              setCalendarExpanded(false);
                              if (setScheduleWeekOffset && group.weekIndex !== scheduleWeekOffset) {
                                setScheduleWeekOffset(group.weekIndex);
                              }
                            }}
                            style={[
                              styles.webCalendarDateChip,
                              isTrainerDay && !isSelected ? styles.webCalendarDateChipTrainer : null,
                              isSelected ? styles.webCalendarDateChipSelected : null,
                            ]}
                          >
                            <Text style={styles.webDayShort}>{`${day.shortDay} ${day.dateLabel}`}</Text>
                            <Text
                              style={[
                                styles.webDayMeta,
                                { color: isTrainerDay ? "#34C759" : day.isRestDay ? mutedText : "#007AFF", opacity: 1 },
                              ]}
                              numberOfLines={1}
                            >
                              {day.isRestDay ? "Rest" : day.focus}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* Collapsible Weekly Frequency / Split Selector (only when "Split" clicked) */}
          {splitPickerExpanded && workoutSchedule.available_programs.length > 0 ? (
            <View style={styles.webProgramRow}>
              <Text style={styles.webProgramRowLabel}>
                {`REPEAT FREQUENCY BY PLAN • ACTIVE: ${workoutSchedule.active_program_name ?? ""}`}
              </Text>
              <View style={styles.webProgramChips}>
                {workoutSchedule.available_programs.map((prog) => (
                  <Pressable
                    key={prog.program_key}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${prog.name}`}
                    disabled={Boolean(selectDefaultProgram?.isPending)}
                    onPress={() => {
                      if (!prog.is_selected) {
                        selectDefaultProgram?.mutate?.(
                          prog.program_key as DefaultWorkoutProgramKey,
                        );
                      }
                    }}
                    style={({ pressed }) => [
                      styles.webProgramChip,
                      prog.is_selected ? styles.webProgramChipActive : null,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.webProgramChipFreq,
                        prog.is_selected ? styles.webProgramChipFreqActive : null,
                      ]}
                    >
                      {prog.repeat_frequency_label}
                    </Text>
                    <Text style={styles.webProgramChipTitle}>{prog.name.replace(/\s*\([^)]*\)\s*$/, "")}</Text>
                    <Text style={styles.webProgramChipSub}>
                      {`${prog.sessions_per_week} days/wk${prog.is_recommended ? " • Recommended" : ""}`}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* =================================================================== */}
      {/* 3. SECTION HEADER: SINGLE SELECTED DAY WORKOUT (TODAY BY DEFAULT)   */}
      {/* =================================================================== */}
      <View style={[styles.sectionHeaderRow, isNarrow ? styles.sectionHeaderRowNarrow : null]}>
        <View style={styles.sectionHeaderLeft}>
          <View style={styles.defaultBadgesRow}>
            <Text style={styles.sectionTitle}>
              {hasCalendarMode && selectedCalendarDay
                ? selectedCalendarDay.isToday
                  ? "Today's Workout"
                  : `${selectedCalendarDay.day}${selectedCalendarDay.dateLabel ? `, ${selectedCalendarDay.dateLabel}` : ""} Workout`
                : isDefaultWorkoutMode
                  ? "Your Default Weekly Workouts"
                  : "Your Assigned Workout Plans"}
            </Text>
            {hasCalendarMode && selectedCalendarDay ? (
              <View
                style={[
                  styles.webUpcomingScopePill,
                  selectedCalendarDay.source === "trainer"
                    ? styles.webUpcomingScopeTrainer
                    : selectedCalendarDay.source === "expired"
                      ? styles.subExpiredBadge
                      : selectedCalendarDay.isRestDay
                        ? styles.webUpcomingScopeRest
                        : styles.webUpcomingScopeDefault,
                ]}
              >
                <Text
                  style={[
                    styles.webUpcomingScopeText,
                    {
                      color:
                        selectedCalendarDay.source === "trainer"
                          ? "#34C759"
                          : selectedCalendarDay.source === "expired"
                            ? "#FF3B30"
                            : selectedCalendarDay.isRestDay
                              ? mutedText
                              : "#007AFF",
                    },
                  ]}
                >
                  {typeof getCalendarSourceLabel === "function"
                    ? getCalendarSourceLabel(selectedCalendarDay)
                    : selectedCalendarDay.source}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.sectionSubtitle}>
            {hasCalendarMode && selectedCalendarDay
              ? selectedCalendarDay.source === "trainer"
                ? "Assigned by your trainer for this date"
                : selectedCalendarDay.isRestDay
                  ? "Scheduled recovery day • Pick another calendar date to preview upcoming sessions"
                  : "Auto-selected Default Workout because no trainer workout is assigned for this day"
              : "Select a workout to begin tracking reps, timer, and calories"}
          </Text>
        </View>

        <View style={[styles.sectionHeaderRight, isNarrow ? styles.sectionHeaderRightNarrow : null]}>
          {hasCalendarMode && selectedCalendarDay && !selectedCalendarDay.isToday ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Today"
              onPress={() => {
                setSelectedCalendarKey(null);
                if (setScheduleWeekOffset && scheduleWeekOffset !== 0) {
                  setScheduleWeekOffset(0);
                }
              }}
              style={styles.webWeekNavBtn}
            >
              <Ionicons name="today-outline" size={14} color="#E91E63" />
              <Text style={styles.webWeekNavBtnText}>Back to Today</Text>
            </Pressable>
          ) : null}

          {!hasCalendarMode ? (
            <View style={styles.filterGroup}>
              {(
                [
                  ["all", "All"],
                  ["completed", "Completed"],
                  ["pending", "Pending"],
                  ["not-started", "Not started"],
                ] as Array<[FilterType, string]>
              ).map(([key, label]) => {
                const active = filter === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} filter`}
                    onPress={() => setFilter(key)}
                    style={({ pressed }) => [
                      styles.filterTab,
                      active ? styles.filterTabActive : null,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterTabText,
                        active ? styles.filterTabTextActive : null,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* "+ New workout" Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create New Workout"
            onPress={() => navigation.navigate("AIWorkoutGenerator")}
            style={({ pressed }) => [
              styles.newWorkoutBtn,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" style={{ marginRight: 2 }} />
            <Text style={styles.newWorkoutBtnText}>New workout</Text>
          </Pressable>
        </View>
      </View>

      {/* =================================================================== */}
      {/* 4. SINGLE SELECTED DAY WORKOUT CARD (OR EMPTY / REST / EXPIRED)     */}
      {/* =================================================================== */}
      <View style={styles.plansList}>
        {query.isLoading && rawWorkouts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="large" color="#E91E63" />
            <Text style={styles.emptyTitle}>Loading workout plans...</Text>
          </View>
        ) : hasCalendarMode && selectedCalendarDay && !selectedCalendarDay.isSubscriptionValid ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="lock-closed-outline" size={38} color="#FF3B30" />
            <Text style={styles.emptyTitle}>Subscription Ended</Text>
            <Text style={styles.emptySubtitle}>
              {workoutSchedule?.subscription_end_date
                ? `Your membership is valid until ${formatShortIso(workoutSchedule.subscription_end_date)}. Renew your plan to unlock workouts on this date.`
                : "Renew your membership plan to unlock upcoming workouts."}
            </Text>
          </View>
        ) : hasCalendarMode && selectedCalendarDay && selectedCalendarDay.isRestDay ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="moon-outline" size={38} color="#007AFF" />
            <Text style={styles.emptyTitle}>Rest & Recovery Day</Text>
            <Text style={styles.emptySubtitle}>
              {`${selectedCalendarDay.day}${
                selectedCalendarDay.dateLabel ? ` (${selectedCalendarDay.dateLabel})` : ""
              } is a recovery day. Click any other date on the calendar to view its workout.`}
            </Text>
          </View>
        ) : hasCalendarMode && selectedCalendarDay && filteredPlans.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="barbell-outline" size={38} color="#007AFF" />
            <Text style={styles.emptyTitle}>{selectedCalendarDay.workoutTitle}</Text>
            <Text style={styles.emptySubtitle}>
              {`${selectedCalendarDay.durationMinutes} min • ${selectedCalendarDay.focus}`}
            </Text>
            {selectedCalendarDay.workoutPlanUuid ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Start ${selectedCalendarDay.workoutTitle}`}
                onPress={() =>
                  navigation.navigate("MemberWorkoutDetail", {
                    workoutPlanUuid: selectedCalendarDay.workoutPlanUuid,
                  })
                }
                style={[styles.startWorkoutBtn, { backgroundColor: "#E91E63", marginTop: 14 }]}
              >
                <Text style={styles.startWorkoutBtnText}>View Workout</Text>
              </Pressable>
            ) : null}
            {typeof WorkoutWarmupCard === "function" &&
            typeof resolveWarmupForDaySlot === "function" ? (
              <View style={{ width: "100%", marginTop: 14 }}>
                <WorkoutWarmupCard
                  warmup={resolveWarmupForDaySlot(selectedCalendarDay, memberGenderRaw)}
                  memberGender={memberGenderRaw}
                  dark={isDark}
                  dayContextLabel={selectedCalendarDay.shortDay}
                  workoutName={selectedCalendarDay.workoutTitle}
                  externalStopSignal={webWarmupStopSignal}
                  onLiveStateChange={webOnWarmupLiveChange}
                  workoutCompleted={Boolean(selectedCalendarDay.completed)}
                  onStartMainWorkout={
                    selectedCalendarDay.workoutPlanUuid
                      ? () =>
                          navigation.navigate("MemberWorkoutSession", {
                            workoutPlanUuid: selectedCalendarDay.workoutPlanUuid,
                          })
                      : undefined
                  }
                />
              </View>
            ) : null}
          </View>
        ) : filteredPlans.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="barbell-outline" size={40} color={mutedText} />
            <Text style={styles.emptyTitle}>
              {rawWorkouts.length === 0 ? "No workout plans assigned yet" : "No workouts found"}
            </Text>
            <Text style={styles.emptySubtitle}>
              {rawWorkouts.length === 0
                ? "Create a new workout or ask your trainer to assign a plan."
                : "Try changing your filter or search query."}
            </Text>
          </View>
        ) : (
          filteredPlans.map((item) => {
            const isCompleted = item.status === "completed";
            const safeThumbnail = item.thumbnail;
            const dayWarmup =
              typeof resolveWarmupForWorkout === "function"
                ? resolveWarmupForWorkout(item.rawWorkout, memberGenderRaw)
                : null;
            return (
              <View key={item.id} style={{ gap: 12 }}>
                {dayWarmup && typeof WorkoutWarmupCard === "function" ? (
                  <WorkoutWarmupCard
                    warmup={dayWarmup}
                    memberGender={memberGenderRaw}
                    dark={isDark}
                    workoutName={item.title}
                    externalStopSignal={webWarmupStopSignal}
                    onLiveStateChange={webOnWarmupLiveChange}
                    workoutCompleted={isCompleted}
                    onStartMainWorkout={() => handleStartWorkout(item)}
                    onWarmupComplete={(mins) =>
                      setCompletedWarmupByPlan((prev) => ({
                        ...prev,
                        [item.id]: mins,
                      }))
                    }
                    dayContextLabel={
                      selectedCalendarDay
                        ? selectedCalendarDay.isToday
                          ? "Today"
                          : `${selectedCalendarDay.shortDay}${selectedCalendarDay.dateLabel ? ` ${selectedCalendarDay.dateLabel}` : ""}`
                        : "Today"
                    }
                  />
                ) : null}
                <View
                  style={[
                    styles.workoutCard,
                    isNarrow ? styles.workoutCardNarrow : null,
                  ]}
                >
                {/* Left & Middle: Thumbnail + Details (Clickable) */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                  onPress={() => handleCardPress(item)}
                  style={({ pressed }) => [
                    styles.cardMainPressable,
                    isNarrow ? styles.cardMainPressableNarrow : null,
                    pressed ? styles.cardPressed : null,
                  ]}
                >
                  {/* Left Side: Gender-Matched Workout Thumbnail / SVG + Badge + Duration */}
                  <View style={styles.thumbWrapper}>
                    {safeThumbnail ? (
                      <Image
                        source={safeThumbnail}
                        style={styles.thumbImage}
                        resizeMode="cover"
                        accessibilityLabel={`${effectiveMemberGender} ${item.title} demonstration`}
                      />
                    ) : typeof GenderWorkoutIllustration === "function" ? (
                      <GenderWorkoutIllustration
                        gender={effectiveMemberGender}
                        category={item.focus}
                        exerciseName={item.title}
                        size={116}
                        dark={isDark}
                      />
                    ) : (
                      <Image
                        source={images.gymDetail}
                        style={styles.thumbImage}
                        resizeMode="cover"
                      />
                    )}
                    {/* Top-Left Floating Squircle Badge */}
                    <View
                      style={[
                        styles.thumbTopBadge,
                        { backgroundColor: item.iconBadgeBg ?? "#E91E63" },
                      ]}
                    >
                      <Ionicons
                        name={item.iconBadgeName}
                        size={14}
                        color="#FFFFFF"
                      />
                    </View>
                    {/* Bottom-Right Pill Badge */}
                    <View style={styles.thumbBottomBadge}>
                      <Text style={styles.thumbDurationText}>{item.duration}</Text>
                    </View>
                  </View>

                  {/* Middle Content */}
                  <View style={styles.cardInfoCol}>
                    {/* Tag line: Pill Badge + Dot + Focus Text */}
                    <View style={styles.cardTagRow}>
                      <View
                        style={[
                          styles.statusTagPill,
                          { backgroundColor: item.tagBg ?? "rgba(233, 30, 99, 0.15)" },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusTagText,
                            { color: item.tagColor ?? "#E91E63" },
                          ]}
                        >
                          {item.tag}
                        </Text>
                      </View>
                      <Text style={styles.tagDot}>•</Text>
                      <Text style={styles.focusText}>{item.focus}</Text>
                      <Text style={styles.tagDot}>•</Text>
                      <Text
                        style={[
                          styles.focusText,
                          {
                            color: effectiveMemberGender === "Female" ? "#E91E63" : "#007AFF",
                            fontWeight: "700",
                          },
                        ]}
                      >
                        {`${effectiveMemberGender} Guide`}
                      </Text>
                    </View>

                    {/* Workout Title */}
                    <Text style={styles.workoutPlanTitle}>{item.title}</Text>

                    {/* Subtitle / Level */}
                    <Text
                      style={[
                        styles.workoutPlanSubtitle,
                        { color: item.subtitleColor ?? "#E91E63" },
                      ]}
                    >
                      {item.subtitle}
                    </Text>

                    {/* Trainer & Target Exercises Row */}
                    <View style={styles.trainerMetaRow}>
                      <View
                        style={[
                          styles.trainerAvatar,
                          { backgroundColor: item.trainerAvatarBg ?? "#E91E63" },
                        ]}
                      >
                        <Text style={styles.trainerAvatarText}>{item.trainerInitial}</Text>
                      </View>
                      <Text numberOfLines={1} style={styles.trainerMetaText}>
                        <Text style={styles.trainerMetaHighlight}>
                          {item.trainer}
                        </Text>
                        {"   •   "}
                        {item.target}
                        {"   •   "}
                        {item.exercises}
                      </Text>
                    </View>
                  </View>
                </Pressable>

                {/* Right Side Action Buttons (Sibling, not nested) */}
                <View
                  style={[
                    styles.cardActionsRow,
                    isNarrow ? styles.cardActionsRowNarrow : null,
                  ]}
                >
                  {isCompleted ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Completed workout"
                      onPress={() => handleStartWorkout(item)}
                      style={({ pressed }) => [
                        styles.completedPillBtn,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={17}
                        color="#34C759"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.completedPillText}>Completed</Text>
                    </Pressable>
                  ) : (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Start Workout"
                        onPress={() => handleStartWorkout(item)}
                        style={({ pressed }) => [
                          styles.startWorkoutBtn,
                          { backgroundColor: item.actionButtonBg ?? "#E91E63" },
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Ionicons
                          name="play"
                          size={13}
                          color="#FFFFFF"
                          style={{ marginRight: 6 }}
                        />
                        <Text style={styles.startWorkoutBtnText}>
                          Start Workout
                        </Text>
                      </Pressable>

                      {item.scheduleLabel ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={item.scheduleLabel}
                          onPress={() => navigation.navigate("MemberClasses")}
                          style={({ pressed }) => [
                            styles.schedulePillBtn,
                            pressed ? styles.btnPressed : null,
                          ]}
                        >
                          <Ionicons
                            name="calendar-outline"
                            size={14}
                            color={item.scheduleIconColor ?? "#007AFF"}
                            style={{ marginRight: 6 }}
                          />
                          <Text style={styles.schedulePillText}>
                            {item.scheduleLabel}
                          </Text>
                        </Pressable>
                      ) : null}
                    </>
                  )}
                </View>
              </View>
              </View>
            );
          })
        )}
      </View>

    </Screen>
  );
}

// --------------------------------------------------------------------------
// BACKWARDS-COMPATIBLE PRESENTATION EXPORTS
// --------------------------------------------------------------------------
export function ButtonView({
  model,
}: {
  model: ReturnType<typeof useButtonPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  const { onPress, ui, secondary, colors, icon, label } = model.props;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        {
          backgroundColor: secondary ? colors.surface : colors.primary,
          borderColor: secondary ? colors.border : colors.primary,
        },
        pressed && ui.pressed,
      ]}
    >
      <Ionicons name={icon} size={19} color={secondary ? colors.ink : "#FFFFFF"} />
      <Text style={[ui.buttonText, { color: secondary ? colors.ink : "#FFFFFF" }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function MetricView({
  model,
}: {
  model: ReturnType<typeof useMetricPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  const { ui, colors, tone, icon, label, value, sub } = model.props;
  return (
    <View
      style={[
        ui.metric,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={[ui.metricIcon, { backgroundColor: tone }]}>
        <Ionicons name={icon} size={24} color="#FFFFFF" />
      </View>
      <View style={ui.metricCopy}>
        <Text style={[ui.metricLabel, { color: colors.ink }]}>{label}</Text>
        <Text style={[ui.metricValue, { color: colors.ink }]}>{value}</Text>
        <Text style={[ui.metricSub, { color: colors.muted }]}>{sub}</Text>
      </View>
    </View>
  );
}

export function WorkoutCardView({
  model,
}: {
  model: ReturnType<typeof useWorkoutCardPresentation>;
}): React.ReactNode {
  if (model == null) return null;
  const { styles, onOpen, imageOf, workout, tone, status, category, exercise, label, colors } =
    model.props;
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.thumbWrap}>
        <Image source={imageOf(workout)} style={styles.thumb} resizeMode="cover" />
        <View style={[styles.thumbBadge, { backgroundColor: tone }]}>
          <Ionicons
            name={status === "completed" ? "checkmark" : "barbell"}
            size={20}
            color="#FFFFFF"
          />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{workout.workout_plan_name}</Text>
        <Text style={[styles.cardCategory, { color: tone }]}>
          {workout.goal} · {workout.level}
        </Text>
        <Text numberOfLines={2} style={styles.cardMeta}>
          Trainer: {workout.trainer_name ?? "Not assigned"} · {category} · {exercise}
        </Text>
      </Pressable>
      <View style={styles.cardActions}>
        <View style={[styles.status, { backgroundColor: `${tone}18` }]}>
          <Text style={[styles.statusText, { color: tone }]}>{label}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onOpen} style={styles.start}>
          <Ionicons name="play" size={14} color="#FFFFFF" />
          <Text style={styles.startText}>
            {status === "pending" ? "Continue" : "Start Workout"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function StateView({
  model,
}: {
  model: ReturnType<typeof useStatePresentation>;
}): React.ReactNode {
  if (model == null) return null;
  const { ui, colors, loading, icon, title, message } = model.props;
  return (
    <View
      style={[
        ui.state,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Ionicons name={icon} size={32} color={colors.primary} />
      {title ? <Text style={[ui.stateTitle, { color: colors.ink }]}>{title}</Text> : null}
      <Text style={[ui.stateText, { color: colors.muted }]}>{message}</Text>
    </View>
  );
}

// --------------------------------------------------------------------------
// STYLESHEET (Universal Adaptive Light & Dark Theme)
// --------------------------------------------------------------------------
const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const bg = colors.background;
  const cardBg = colors.surface;
  const insetBg = isDark ? "rgba(255, 255, 255, 0.05)" : "#F2F2F7";
  const trackBg = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0.09)";
  const border = colors.border;
  const ink = colors.ink;
  const muted = isDark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 28, 30, 0.68)";

  return StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: bg,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 48,
  },

  // 1. Header Row
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
    gap: 16,
  },
  headerRowNarrow: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 16,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: ink,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13,
    color: muted,
    marginTop: 4,
    fontWeight: "400",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "nowrap",
  },
  headerRightNarrow: {
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },
  searchBar: {
    height: 40,
    borderRadius: 20,
    backgroundColor: cardBg,
    borderWidth: 1,
    borderColor: border,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: "row",
    alignItems: "center",
    minWidth: 200,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    color: ink,
    fontSize: 13,
    padding: 0,
    marginRight: 6,
  },
  cmdKeyBadge: {
    backgroundColor: insetBg,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cmdKeyText: {
    fontSize: 11,
    color: muted,
    fontWeight: "600",
  },
  datePill: {
    height: 40,
    borderRadius: 20,
    backgroundColor: cardBg,
    borderWidth: 1,
    borderColor: border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  dateText: {
    color: ink,
    fontSize: 13,
    fontWeight: "500",
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: cardBg,
    borderWidth: 1,
    borderColor: border,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notificationDot: {
    position: "absolute",
    top: 9,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#E91E63",
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#E91E63",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },

  // 2. Metrics Row
  metricsRow: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 24,
  },
  metricsRowNarrow: {
    flexWrap: "wrap",
  },
  metricCard: {
    flex: 1,
    minWidth: 200,
    backgroundColor: cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
    padding: 18,
    justifyContent: "space-between",
  },
  metricCardNarrow: {
    flexBasis: "47%",
  },
  metricCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  squircleBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  metricPillBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metricPillBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  metricCardBody: {
    marginTop: 14,
    marginBottom: 12,
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: muted,
  },
  metricValueLine: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 6,
  },
  metricBigNumber: {
    fontSize: 28,
    fontWeight: "800",
    color: ink,
    fontVariant: ["tabular-nums"],
  },
  metricUnitText: {
    fontSize: 13,
    color: muted,
    fontWeight: "500",
  },
  metricTrendText: {
    fontSize: 12,
    fontWeight: "700",
    marginLeft: 8,
  },
  progressBarTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: trackBg,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 2,
  },

  // 3. Section Header
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
    gap: 16,
  },
  sectionHeaderRowNarrow: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 12,
  },
  sectionHeaderLeft: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: ink,
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: muted,
    marginTop: 4,
    fontWeight: "400",
  },
  sectionHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sectionHeaderRightNarrow: {
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  filterGroup: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
    padding: 3,
  },
  filterTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  filterTabActive: {
    backgroundColor: insetBg,
  },
  filterTabText: {
    fontSize: 12.5,
    fontWeight: "500",
    color: muted,
  },
  filterTabTextActive: {
    color: ink,
    fontWeight: "600",
  },
  newWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E91E63",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  newWorkoutBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  // 4. Workout Plan Cards
  plansList: {
    gap: 16,
  },
  workoutCard: {
    backgroundColor: cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 18,
  },
  workoutCardNarrow: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 14,
  },
  cardMainPressable: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  cardMainPressableNarrow: {
    flexDirection: "column",
    alignItems: "stretch",
    gap: 14,
  },
  cardPressed: {
    opacity: 0.92,
    borderColor: colors.primary,
  },

  // Thumbnail
  thumbWrapper: {
    width: 150,
    height: 96,
    borderRadius: 14,
    overflow: "hidden",
    position: "relative",
    backgroundColor: insetBg,
  },
  thumbImage: {
    width: "100%",
    height: "100%",
  },
  thumbTopBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbBottomBadge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  thumbDurationText: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "600",
  },

  // Info Column
  cardInfoCol: {
    flex: 1,
    justifyContent: "center",
  },
  cardTagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  statusTagPill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: "700",
  },
  tagDot: {
    color: muted,
    fontSize: 12,
  },
  focusText: {
    color: muted,
    fontSize: 12,
    fontWeight: "500",
  },
  workoutPlanTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: ink,
    letterSpacing: -0.2,
  },
  workoutPlanSubtitle: {
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 3,
  },
  trainerMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  trainerAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  trainerAvatarText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  trainerMetaText: {
    fontSize: 12,
    color: muted,
    flex: 1,
  },
  trainerMetaHighlight: {
    color: ink,
    fontWeight: "500",
  },

  // Action Buttons
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardActionsRowNarrow: {
    justifyContent: "flex-start",
    flexWrap: "wrap",
    marginTop: 4,
  },
  startWorkoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  startWorkoutBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  schedulePillBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  schedulePillText: {
    color: ink,
    fontSize: 12.5,
    fontWeight: "500",
  },
  completedPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(52, 199, 89, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.4)",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
  },
  completedPillText: {
    color: "#34C759",
    fontSize: 13,
    fontWeight: "600",
  },

  // Empty State
  emptyContainer: {
    paddingVertical: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: ink,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: muted,
    marginTop: 4,
  },

  btnPressed: {
    opacity: 0.82,
  },
  defaultScheduleCard: {
    backgroundColor: cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
    padding: 20,
    marginBottom: 22,
    gap: 16,
  },
  defaultScheduleTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
  },
  defaultScheduleTopNarrow: {
    flexDirection: "column",
  },
  defaultBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  defaultPillBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0, 122, 255, 0.16)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  defaultPillText: {
    color: "#007AFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  cycleBadge: {
    backgroundColor: "rgba(233, 30, 99, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cycleBadgeDone: {
    backgroundColor: "rgba(52, 199, 89, 0.16)",
  },
  cycleBadgeText: {
    color: "#E91E63",
    fontSize: 11.5,
    fontWeight: "700",
  },
  cycleBadgeTextDone: {
    color: "#34C759",
  },
  defaultScheduleTitle: {
    color: ink,
    fontSize: 18,
    fontWeight: "800",
  },
  defaultScheduleSub: {
    color: muted,
    fontSize: 13,
    lineHeight: 18,
  },
  webWeekGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  webDayCard: {
    flex: 1,
    minWidth: 108,
    backgroundColor: insetBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: border,
    padding: 11,
    gap: 4,
  },
  webDayCardToday: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.12)",
  },
  webDayCardDone: {
    borderColor: "rgba(52, 199, 89, 0.5)",
    backgroundColor: "rgba(52, 199, 89, 0.10)",
  },
  webDayCardRest: {
    opacity: 0.65,
  },
  webDayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  webDayShort: {
    color: muted,
    fontSize: 11.5,
    fontWeight: "700",
  },
  webDayShortToday: {
    color: "#E91E63",
  },
  webTodayTag: {
    color: "#E91E63",
    fontSize: 9.5,
    fontWeight: "800",
  },
  webDayTitle: {
    color: ink,
    fontSize: 13,
    fontWeight: "700",
  },
  webDayMeta: {
    color: muted,
    fontSize: 11,
  },
  webProgramRow: {
    gap: 8,
  },
  webProgramRowLabel: {
    color: muted,
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  webProgramChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  webProgramChip: {
    minWidth: 165,
    flex: 1,
    backgroundColor: insetBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  webProgramChipActive: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  webProgramChipFreq: {
    color: "#007AFF",
    fontSize: 11,
    fontWeight: "800",
  },
  webProgramChipFreqActive: {
    color: "#E91E63",
  },
  webProgramChipTitle: {
    color: ink,
    fontSize: 13,
    fontWeight: "700",
  },
  webProgramChipSub: {
    color: muted,
    fontSize: 11,
  },
  trainerPillBadge: {
    backgroundColor: "rgba(52, 199, 89, 0.16)",
  },
  trainerPillText: {
    color: "#34C759",
  },
  subExpiredBadge: {
    backgroundColor: "rgba(255, 59, 48, 0.16)",
  },
  subExpiredBadgeText: {
    color: "#FF3B30",
  },
  webWeekNavRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  webWeekNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: border,
  },
  webWeekNavBtnDisabled: {
    opacity: 0.38,
  },
  webWeekNavBtnText: {
    color: ink,
    fontSize: 12,
    fontWeight: "700",
  },
  webWeekNavLabel: {
    color: ink,
    fontSize: 12.5,
    fontWeight: "700",
  },
  webDayCardTrainer: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.08)",
  },
  webExpiredBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(255, 59, 48, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.35)",
  },
  webExpiredBannerText: {
    color: "#FF3B30",
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  webUpcomingSection: {
    gap: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: border,
  },
  webUpcomingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  webUpcomingSub: {
    color: muted,
    fontSize: 12,
  },
  webUpcomingFilters: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  webUpcomingFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: border,
  },
  webUpcomingFilterChipActive: {
    backgroundColor: "rgba(233, 30, 99, 0.16)",
    borderColor: "#E91E63",
  },
  webUpcomingFilterText: {
    color: muted,
    fontSize: 11.5,
    fontWeight: "700",
  },
  webUpcomingFilterTextActive: {
    color: "#E91E63",
  },
  webUpcomingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  webUpcomingCard: {
    minWidth: 190,
    flexBasis: "19%",
    flexGrow: 1,
    backgroundColor: insetBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: border,
    padding: 12,
    gap: 5,
  },
  webUpcomingCardToday: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.12)",
  },
  webUpcomingCardTrainer: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.08)",
  },
  webUpcomingScopePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  webUpcomingScopeTrainer: {
    backgroundColor: "rgba(52, 199, 89, 0.16)",
  },
  webUpcomingScopeDefault: {
    backgroundColor: "rgba(0, 122, 255, 0.16)",
  },
  webUpcomingScopeRest: {
    backgroundColor: insetBg,
  },
  webUpcomingScopeText: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  webUpcomingToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: "rgba(0, 122, 255, 0.30)",
  },
  webUpcomingToggleText: {
    color: "#007AFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  webCalendarToolActive: {
    backgroundColor: "#E91E63",
    borderColor: "#E91E63",
  },
  webDayCardTodayRing: {
    borderColor: "rgba(233, 30, 99, 0.45)",
  },
  webCalendarChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  webCalendarDateChip: {
    minWidth: 96,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: insetBg,
    borderWidth: 1,
    borderColor: border,
    gap: 2,
  },
  webCalendarDateChipTrainer: {
    borderColor: "rgba(52, 199, 89, 0.45)",
    backgroundColor: "rgba(52, 199, 89, 0.08)",
  },
  webCalendarDateChipSelected: {
    borderColor: "#E91E63",
    backgroundColor: "rgba(233, 30, 99, 0.14)",
  },
  webCalendarScrollRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
    paddingRight: 8,
  },
  webScrollDayCard: {
    width: 120,
    backgroundColor: insetBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: border,
    padding: 11,
    gap: 4,
  },
});
};
