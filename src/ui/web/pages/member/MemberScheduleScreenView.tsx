import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Screen } from "../../components/Screen";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { ThemeColors } from "../../../../theme/theme";
import { useAuthStore } from "../../../../store/useAuthStore";
import type {
  DefaultWorkoutDaySlot,
  MemberClass,
  MemberWorkout,
  MemberWorkoutScheduleOverview,
  UpcomingWorkoutDaySlot,
} from "../../../../types/member";

type ScheduleTab = "overview" | "workouts" | "classes";

interface ClassItem {
  id: string;
  tag: string;
  tagColor: string;
  tagBg: string;
  spotsLeft: string;
  spotsAlert?: boolean;
  title: string;
  description: string;
  coach: string;
  coachColor: string;
  time: string;
  booked?: boolean;
}

interface ScheduledWorkoutItem {
  key: string;
  workoutPlanUuid: string | null;
  title: string;
  focus: string;
  source: "trainer" | "default";
  trainerName: string | null;
  programName: string | null;
  isoDate: string;
  monthShort: string;
  dayNumber: string;
  fullDateLabel: string;
  relativeBadge: string;
  isToday: boolean;
  timeLabel: string;
  durationMinutes: number;
  caloriesKcal: number;
  exerciseCount: number;
}

interface CompletedWorkoutItem {
  key: string;
  workoutPlanUuid: string | null;
  title: string;
  focus: string;
  dateLabel: string;
  durationMinutes: number;
  caloriesKcal: number;
  source: "trainer" | "default";
}

const DEFAULT_TIME_SLOTS = [
  "06:30 AM",
  "08:00 AM",
  "10:00 AM",
  "12:30 PM",
  "04:30 PM",
  "06:00 PM",
  "07:30 PM",
];

function parseIsoToLocalDate(iso: string | null | undefined): Date | null {
  if (!iso || typeof iso !== "string") return null;
  const trimmed = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateBadgeParts(date: Date): {
  monthShort: string;
  dayNumber: string;
  fullDateLabel: string;
} {
  const monthShort = date
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();
  const dayNumber = String(date.getDate());
  const fullDateLabel = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return { monthShort, dayNumber, fullDateLabel };
}

function computeRelativeBadge(date: Date, today: Date): { label: string; isToday: boolean } {
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startTarget.getTime() - startToday.getTime()) / 86400000);
  if (diffDays === 0) return { label: "TODAY", isToday: true };
  if (diffDays === 1) return { label: "TOMORROW", isToday: false };
  if (diffDays > 1 && diffDays <= 6) {
    return {
      label: date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
      isToday: false,
    };
  }
  return { label: "UPCOMING", isToday: false };
}

function buildNextSevenDateChoices(today: Date): Array<{ iso: string; label: string; shortLabel: string }> {
  const choices: Array<{ iso: string; label: string; shortLabel: string }> = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const iso = toIsoDate(d);
    const shortLabel =
      i === 0
        ? "Today"
        : i === 1
          ? "Tomorrow"
          : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    const label = d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    choices.push({ iso, label, shortLabel });
  }
  return choices;
}

export function MemberScheduleScreenView({
  model,
}: {
  model?: any;
}): React.JSX.Element {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const mutedText = isDark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 28, 30, 0.68)";

  const fallbackNavigation = useNavigation<any>();
  const storeUser = useAuthStore((s) => s.user);
  const { width } = useWindowDimensions();
  const isNarrow = width < 980;

  // Props injected by shared controller (useMemberClassesScreenPresentation) — strict Dual-UI isolation
  const props = model?.props ?? {};
  const navigation = props.navigation ?? fallbackNavigation;
  const user = props.user ?? storeUser;
  const query = props.query ?? { data: [], isRefetching: false, refetch: () => {} };
  const workoutsQuery = props.workoutsQuery ?? { data: [], isRefetching: false, refetch: () => {} };
  const workoutScheduleQuery = props.workoutScheduleQuery ?? {
    data: null,
    isRefetching: false,
    refetch: () => {},
  };
  const workoutSchedule: MemberWorkoutScheduleOverview | null =
    props.workoutSchedule ?? workoutScheduleQuery?.data ?? null;
  const bookClassMutation = props.bookClass;
  const cancelClassMutation = props.cancelClass;

  const todayDate = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toIsoDate(todayDate), [todayDate]);
  const todayHeaderLabel = useMemo(
    () =>
      todayDate.toLocaleDateString("en-US", {
        weekday: "short",
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    [todayDate],
  );
  const rescheduleDateChoices = useMemo(
    () => buildNextSevenDateChoices(todayDate),
    [todayDate],
  );

  // Local UI state (per-session rescheduling & skip support)
  const [activeTab, setActiveTab] = useState<ScheduleTab>("overview");
  const [dismissedKeys, setDismissedKeys] = useState<Record<string, boolean>>({});
  const [rescheduledSlots, setRescheduledSlots] = useState<
    Record<string, { isoDate: string; timeLabel: string }>
  >({});
  const [rescheduleTarget, setRescheduleTarget] = useState<ScheduledWorkoutItem | null>(null);
  const [selectedRescheduleDate, setSelectedRescheduleDate] = useState<string>(todayIso);
  const [selectedRescheduleTime, setSelectedRescheduleTime] = useState<string>("10:00 AM");
  const [selectedCompletedSummary, setSelectedCompletedSummary] =
    useState<CompletedWorkoutItem | null>(null);

  const workouts = (workoutsQuery?.data as MemberWorkout[] | undefined) ?? [];

  // Map workouts for quick metadata lookup (calories, duration, exercises, UUID)
  const workoutLookup = useMemo(() => {
    const byUuid = new Map<string, MemberWorkout>();
    const byTitle = new Map<string, MemberWorkout>();
    for (const w of workouts) {
      if (w.workout_plan_uuid) byUuid.set(w.workout_plan_uuid, w);
      if (w.workout_plan_name) byTitle.set(w.workout_plan_name.trim().toLowerCase(), w);
    }
    return { byUuid, byTitle };
  }, [workouts]);

  // Real upcoming workouts strictly derived from the member's date-wise workout schedule
  const upcomingScheduledWorkouts: ScheduledWorkoutItem[] = useMemo(() => {
    const items: ScheduledWorkoutItem[] = [];
    const seenKeys = new Set<string>();

    const buildItemFromSlot = (
      slot: UpcomingWorkoutDaySlot | DefaultWorkoutDaySlot,
      idx: number,
    ) => {
      if (slot.is_rest_day || slot.source === "rest" || slot.source === "expired") return;
      if ("is_subscription_valid" in slot && slot.is_subscription_valid === false) return;
      const isCompleted =
        "completed" in slot ? Boolean(slot.completed) : Boolean(slot.completed_this_week && slot.is_today);
      if (isCompleted) return;

      const parsedDate = parseIsoToLocalDate(slot.workout_date);
      if (parsedDate) {
        const startToday = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
        const startTarget = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
        if (startTarget.getTime() < startToday.getTime()) return;
      }

      const rawIso = slot.workout_date || toIsoDate(
        new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() + idx),
      );
      const baseKey = `${rawIso}::${slot.workout_plan_uuid || slot.workout_key || slot.workout_title}`;
      if (seenKeys.has(baseKey)) return;
      seenKeys.add(baseKey);

      const override = rescheduledSlots[baseKey];
      const effectiveIso = override?.isoDate || rawIso;
      const effectiveDate = parseIsoToLocalDate(effectiveIso) ?? todayDate;
      const { monthShort, dayNumber, fullDateLabel } = formatDateBadgeParts(effectiveDate);
      const rel = computeRelativeBadge(effectiveDate, todayDate);

      const matchedWorkout =
        (slot.workout_plan_uuid ? workoutLookup.byUuid.get(slot.workout_plan_uuid) : undefined) ??
        workoutLookup.byTitle.get((slot.workout_title || "").trim().toLowerCase());

      const durationMinutes =
        slot.duration_minutes ||
        matchedWorkout?.today_duration_minutes ||
        Number((matchedWorkout?.today_workout as any)?.estimated_duration_minutes) ||
        30;

      const caloriesKcal =
        matchedWorkout?.today_calories_kcal ||
        Number((matchedWorkout?.today_workout as any)?.calories_burned) ||
        Math.round(durationMinutes * 7);

      const exerciseCount =
        ("exercise_count" in slot && typeof slot.exercise_count === "number"
          ? slot.exercise_count
          : 0) ||
        matchedWorkout?.sessions?.length ||
        0;

      const source: "trainer" | "default" = slot.source === "trainer" ? "trainer" : "default";
      const scheduledTimeFromWorkout =
        typeof (matchedWorkout?.today_workout as any)?.scheduled_time === "string"
          ? String((matchedWorkout?.today_workout as any).scheduled_time)
          : null;
      const timeLabel = override?.timeLabel || scheduledTimeFromWorkout || "10:00 AM";

      items.push({
        key: baseKey,
        workoutPlanUuid: slot.workout_plan_uuid ?? matchedWorkout?.workout_plan_uuid ?? null,
        title: slot.workout_title || matchedWorkout?.workout_plan_name || "Scheduled Workout",
        focus:
          slot.focus && slot.focus.trim().toLowerCase() !== (slot.workout_title || "").trim().toLowerCase()
            ? slot.focus
            : matchedWorkout?.goal || "Guided Training Session",
        source,
        trainerName: source === "trainer" ? (slot.trainer_name || matchedWorkout?.trainer_name || null) : null,
        programName:
          source === "default"
            ? workoutSchedule?.active_program_name || matchedWorkout?.program_name || "PulseFit Default"
            : null,
        isoDate: effectiveIso,
        monthShort,
        dayNumber,
        fullDateLabel,
        relativeBadge: rel.label,
        isToday: rel.isToday,
        timeLabel,
        durationMinutes,
        caloriesKcal,
        exerciseCount,
      });
    };

    const upcomingDays = workoutSchedule?.upcoming_days ?? [];
    if (upcomingDays.length > 0) {
      upcomingDays.forEach((slot, idx) => buildItemFromSlot(slot, idx));
    } else if (workoutSchedule?.weekly_schedule?.length) {
      workoutSchedule.weekly_schedule.forEach((slot, idx) => buildItemFromSlot(slot, idx));
    } else {
      // Only if schedule overview isn't loaded yet, show today's assigned workout(s) rather than dumping unrelated plans
      const todayOrFirst = workouts.filter(
        (w) => w.completion_status !== "completed" && !w.completed_today && (w.is_assigned_today !== false),
      );
      const fallbackList = todayOrFirst.length > 0 ? todayOrFirst : workouts.filter((w) => w.completion_status !== "completed").slice(0, 1);
      fallbackList.forEach((w, idx) => {
        const key = `${todayIso}::${w.workout_plan_uuid || idx}`;
        const override = rescheduledSlots[key];
        const effectiveIso = override?.isoDate || todayIso;
        const effectiveDate = parseIsoToLocalDate(effectiveIso) ?? todayDate;
        const { monthShort, dayNumber, fullDateLabel } = formatDateBadgeParts(effectiveDate);
        const rel = computeRelativeBadge(effectiveDate, todayDate);
        const durationMinutes =
          w.today_duration_minutes ||
          Number((w.today_workout as any)?.estimated_duration_minutes) ||
          30;
        const caloriesKcal =
          w.today_calories_kcal ||
          Number((w.today_workout as any)?.calories_burned) ||
          Math.round(durationMinutes * 7);
        const source: "trainer" | "default" =
          w.is_default_plan === true || String(w.workout_source ?? "").toLowerCase() === "default"
            ? "default"
            : "trainer";
        items.push({
          key,
          workoutPlanUuid: w.workout_plan_uuid ?? null,
          title: w.workout_plan_name,
          focus: w.goal || "Guided Training Session",
          source,
          trainerName: source === "trainer" ? (w.trainer_name || null) : null,
          programName: source === "default" ? w.program_name || "PulseFit Default" : null,
          isoDate: effectiveIso,
          monthShort,
          dayNumber,
          fullDateLabel,
          relativeBadge: rel.label,
          isToday: rel.isToday,
          timeLabel: override?.timeLabel || "10:00 AM",
          durationMinutes,
          caloriesKcal,
          exerciseCount: w.sessions?.length || 0,
        });
      });
    }

    return items
      .filter((item) => !dismissedKeys[item.key])
      .sort((a, b) => a.isoDate.localeCompare(b.isoDate))
      .slice(0, 7);
  }, [workoutSchedule, workouts, workoutLookup, todayDate, todayIso, dismissedKeys, rescheduledSlots]);

  const dismissedCount = useMemo(
    () => Object.values(dismissedKeys).filter(Boolean).length,
    [dismissedKeys],
  );

  // Strictly REAL completed workouts — zero hardcoded dummy rows
  const completedItems: CompletedWorkoutItem[] = useMemo(() => {
    const out: CompletedWorkoutItem[] = [];
    const seen = new Set<string>();

    for (const slot of workoutSchedule?.weekly_schedule ?? []) {
      if (!slot.completed_this_week || slot.is_rest_day) continue;
      const key = `${slot.workout_date || slot.day}::${slot.workout_title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const parsed = parseIsoToLocalDate(slot.workout_date);
      const matched =
        (slot.workout_plan_uuid ? workoutLookup.byUuid.get(slot.workout_plan_uuid) : undefined) ??
        workoutLookup.byTitle.get((slot.workout_title || "").trim().toLowerCase());
      const durationMinutes = slot.duration_minutes || matched?.today_completed_duration_minutes || 30;
      const caloriesKcal = matched?.today_completed_calories_kcal || Math.round(durationMinutes * 7);
      out.push({
        key,
        workoutPlanUuid: slot.workout_plan_uuid ?? matched?.workout_plan_uuid ?? null,
        title: slot.workout_title,
        focus: slot.focus || matched?.goal || "Completed Session",
        dateLabel: parsed ? formatDateBadgeParts(parsed).fullDateLabel : slot.date_label || slot.day,
        durationMinutes,
        caloriesKcal,
        source: slot.source === "trainer" ? "trainer" : "default",
      });
    }

    for (const w of workouts) {
      if (w.completion_status !== "completed" && !w.completed_today) continue;
      const key = `${todayIso}::${w.workout_plan_name}`;
      if (seen.has(key) || out.some((item) => item.title.toLowerCase() === w.workout_plan_name.toLowerCase())) {
        continue;
      }
      seen.add(key);
      const durationMinutes =
        w.today_completed_duration_minutes ||
        w.today_duration_minutes ||
        Number((w.today_workout as any)?.estimated_duration_minutes) ||
        30;
      const caloriesKcal =
        w.today_completed_calories_kcal ||
        w.today_calories_kcal ||
        Math.round(durationMinutes * 7);
      out.push({
        key,
        workoutPlanUuid: w.workout_plan_uuid ?? null,
        title: w.workout_plan_name,
        focus: w.goal || "Completed Session",
        dateLabel: formatDateBadgeParts(todayDate).fullDateLabel,
        durationMinutes,
        caloriesKcal,
        source:
          w.is_default_plan === true || String(w.workout_source ?? "").toLowerCase() === "default"
            ? "default"
            : "trainer",
      });
    }

    return out;
  }, [workoutSchedule, workouts, workoutLookup, todayDate, todayIso]);

  // Real Gym Classes mapped from backend API (query.data)
  const mappedClasses: ClassItem[] = useMemo(() => {
    return ((query?.data as MemberClass[] | undefined) ?? []).map((c: MemberClass) => {
      const isBooked = c.booking_status === "booked";
      const typeLower = (c.class_type || "").toLowerCase();
      let tagColor = "#E91E63";
      let tagBg = "rgba(233, 30, 99, 0.14)";
      if (typeLower.includes("yoga") || typeLower.includes("flex")) {
        tagColor = "#34C759";
        tagBg = "rgba(52, 199, 89, 0.14)";
      } else if (typeLower.includes("spin") || typeLower.includes("cycle")) {
        tagColor = "#007AFF";
        tagBg = "rgba(0, 122, 255, 0.14)";
      }

      return {
        id: c.class_uuid,
        tag: c.class_type?.toUpperCase() || "FITNESS",
        tagColor,
        tagBg,
        spotsLeft: isBooked
          ? "Booked (Reserved)"
          : `${c.available_seats} spot${c.available_seats === 1 ? "" : "s"} left`,
        spotsAlert: !isBooked && c.available_seats <= 3,
        title: c.class_name,
        description:
          (c as any).description ||
          (typeLower.includes("hiit")
            ? "High intensity interval training designed for maximum calorie burn."
            : typeLower.includes("yoga")
              ? "Flowing movement and breathing techniques to improve flexibility and core strength."
              : "Coach-led group fitness session structured for endurance and strength."),
        coach: c.trainer_name || "Gym Coach",
        coachColor: tagColor,
        time: c.time || "Scheduled session",
        booked: isBooked,
      };
    });
  }, [query?.data]);

  const handleToggleBookClass = (item: ClassItem) => {
    if (item.booked) {
      cancelClassMutation?.mutate?.(item.id, {
        onSuccess: () => {
          void query?.refetch?.();
        },
      });
    } else {
      bookClassMutation?.mutate?.(item.id, {
        onSuccess: () => {
          void query?.refetch?.();
        },
      });
    }
  };

  const handleStartSession = (item: ScheduledWorkoutItem) => {
    if (!item.isToday) return;
    if (item.workoutPlanUuid) {
      navigation.navigate("MemberWorkoutSession", { workoutPlanUuid: item.workoutPlanUuid });
    } else {
      navigation.navigate("MemberWorkout");
    }
  };

  const openRescheduleModal = (item: ScheduledWorkoutItem) => {
    setRescheduleTarget(item);
    setSelectedRescheduleDate(item.isoDate);
    setSelectedRescheduleTime(item.timeLabel);
  };

  const handleConfirmReschedule = () => {
    if (rescheduleTarget) {
      setRescheduledSlots((prev) => ({
        ...prev,
        [rescheduleTarget.key]: {
          isoDate: selectedRescheduleDate,
          timeLabel: selectedRescheduleTime,
        },
      }));
    }
    setRescheduleTarget(null);
  };

  const handleSkipWorkout = (key: string) => {
    setDismissedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const handleRestoreSkipped = () => {
    setDismissedKeys({});
  };

  const isRefreshing = Boolean(
    query?.isRefetching || workoutsQuery?.isRefetching || workoutScheduleQuery?.isRefetching,
  );

  return (
    <Screen
      scroll
      maxWidth="none"
      style={styles.screenContainer}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => {
            void query?.refetch?.();
            void workoutsQuery?.refetch?.();
            void workoutScheduleQuery?.refetch?.();
          }}
          tintColor="#E91E63"
        />
      }
    >
      {/* 1. TOP HEADER BAR */}
      <View style={[styles.headerRow, isNarrow && styles.headerRowNarrow]}>
        <View style={styles.headerLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [styles.backButton, pressed && styles.btnPressed]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.ink} />
          </Pressable>
          <View>
            <Text style={styles.headerTitle}>Schedule</Text>
            <Text style={styles.headerSubtitle}>
              Upcoming workouts with dates, times &amp; gym classes
            </Text>
          </View>
        </View>

        <View style={[styles.headerRight, isNarrow && styles.headerRightNarrow]}>
          {/* Real Today Date Pill */}
          <View style={styles.datePill} accessibilityLabel={`Today: ${todayHeaderLabel}`}>
            <Ionicons
              name="calendar-outline"
              size={15}
              color="#E91E63"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.dateText}>{todayHeaderLabel}</Text>
          </View>

          {/* Book Class Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Book Class"
            onPress={() => setActiveTab("classes")}
            style={({ pressed }) => [styles.bookClassBtn, pressed && styles.btnPressed]}
          >
            <Ionicons name="add" size={16} color="#E91E63" style={{ marginRight: 4 }} />
            <Text style={styles.bookClassBtnText}>Book Class</Text>
          </Pressable>

          {/* Workouts Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Workouts"
            onPress={() => navigation.navigate("MemberWorkout")}
            style={({ pressed }) => [styles.addWorkoutBtn, pressed && styles.btnPressed]}
          >
            <Ionicons
              name="barbell-outline"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.addWorkoutBtnText}>My Workouts</Text>
          </Pressable>

          {/* User Avatar Circle */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Member Profile"
            onPress={() => navigation.navigate("AppTabs", { screen: "MemberProfileHome" })}
            style={({ pressed }) => [styles.avatarCircle, pressed && styles.btnPressed]}
          >
            <Text style={styles.avatarText}>
              {(user?.full_name?.[0] || user?.email?.[0] || "M").toUpperCase()}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 2. FILTER TABS BAR */}
      <View style={[styles.filterBarRow, isNarrow && styles.filterBarRowNarrow]}>
        <View style={styles.filterTabsPillBox}>
          {(
            [
              ["overview", "Overview"],
              ["workouts", "Workouts"],
              ["classes", "Gym Classes"],
            ] as Array<[ScheduleTab, string]>
          ).map(([key, label]) => {
            const active = activeTab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`${label} Tab`}
                onPress={() => setActiveTab(key)}
                style={[styles.filterTab, active && styles.filterTabActive]}
              >
                <Text
                  style={[styles.filterTabText, active && styles.filterTabTextActive]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {dismissedCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Restore skipped workouts"
            onPress={handleRestoreSkipped}
            style={styles.restoreChipBtn}
          >
            <Ionicons name="refresh-outline" size={14} color="#E91E63" />
            <Text style={styles.restoreBtnText}>
              Restore {dismissedCount} skipped
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* 3. SECTION 1: UPCOMING WORKOUTS (REAL SCHEDULE WITH DATE & TIME) */}
      {activeTab !== "classes" && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderLine}>
            <View style={styles.sectionTitleWithIcon}>
              <Ionicons
                name="time-outline"
                size={18}
                color="#E91E63"
                style={{ marginRight: 8 }}
              />
              <Text style={styles.sectionTitleText}>Upcoming Workouts</Text>
            </View>
            <Text style={styles.sectionSubCount}>
              {`${upcomingScheduledWorkouts.length} ${
                upcomingScheduledWorkouts.length === 1 ? "session" : "sessions"
              } scheduled`}
            </Text>
          </View>

          {upcomingScheduledWorkouts.length > 0 ? (
            <View style={styles.workoutCardsList}>
              {upcomingScheduledWorkouts.map((item) => {
                const isTrainerPlan = item.source === "trainer";
                return (
                  <View
                    key={item.key}
                    style={[
                      styles.workoutScheduleCard,
                      isNarrow && styles.workoutScheduleCardNarrow,
                      item.isToday && styles.workoutScheduleCardToday,
                    ]}
                  >
                    <View style={styles.workoutCardLeft}>
                      {/* Calendar Date Tile */}
                      <View
                        style={[
                          styles.dateTileBox,
                          item.isToday && styles.dateTileBoxToday,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dateTileMonth,
                            item.isToday && styles.dateTileMonthToday,
                          ]}
                        >
                          {item.monthShort}
                        </Text>
                        <Text
                          style={[
                            styles.dateTileDay,
                            item.isToday && styles.dateTileDayToday,
                          ]}
                        >
                          {item.dayNumber}
                        </Text>
                      </View>

                      {/* Workout Details */}
                      <View style={styles.workoutCopyBox}>
                        <View style={styles.workoutTitleRow}>
                          <Text style={styles.workoutMainTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <View
                            style={[
                              styles.upcomingPill,
                              item.isToday && styles.todayPill,
                            ]}
                          >
                            <Text
                              style={[
                                styles.upcomingPillText,
                                item.isToday && styles.todayPillText,
                              ]}
                            >
                              {item.relativeBadge}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.sourcePill,
                              isTrainerPlan ? styles.sourcePillTrainer : styles.sourcePillDefault,
                            ]}
                          >
                            <Text
                              style={[
                                styles.sourcePillText,
                                isTrainerPlan
                                  ? styles.sourcePillTextTrainer
                                  : styles.sourcePillTextDefault,
                              ]}
                            >
                              {isTrainerPlan ? "Trainer Assigned" : "PulseFit Default"}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.workoutFocusText} numberOfLines={1}>
                          {item.focus}
                        </Text>

                        {/* Explicit Date & Time + Duration + Calories + Source Meta Row */}
                        <View style={styles.workoutMetaRow}>
                          <View style={styles.dateTimeChip}>
                            <Ionicons
                              name="calendar-outline"
                              size={12.5}
                              color="#E91E63"
                              style={{ marginRight: 5 }}
                            />
                            <Text style={styles.dateTimeChipText}>
                              {`${item.fullDateLabel} • ${item.timeLabel}`}
                            </Text>
                          </View>

                          <View style={styles.metaItem}>
                            <Ionicons
                              name="time-outline"
                              size={13}
                              color={mutedText}
                              style={{ marginRight: 4 }}
                            />
                            <Text style={styles.metaText}>{`${item.durationMinutes} min`}</Text>
                          </View>

                          <Text style={styles.metaDot}>•</Text>

                          <View style={styles.metaItem}>
                            <Ionicons
                              name="flame"
                              size={13}
                              color="#E91E63"
                              style={{ marginRight: 4 }}
                            />
                            <Text style={styles.metaText}>{`~${item.caloriesKcal} kcal`}</Text>
                          </View>

                          {item.trainerName || item.programName ? (
                            <>
                              <Text style={styles.metaDot}>•</Text>
                              <View style={styles.metaItem}>
                                <Ionicons
                                  name={isTrainerPlan ? "person-outline" : "layers-outline"}
                                  size={13}
                                  color={mutedText}
                                  style={{ marginRight: 4 }}
                                />
                                <Text style={styles.metaText}>
                                  {item.trainerName || item.programName}
                                </Text>
                              </View>
                            </>
                          ) : null}
                        </View>
                      </View>
                    </View>

                    {/* Action Buttons — Start Session strictly enabled ONLY for Today's workout */}
                    <View
                      style={[
                        styles.workoutCardRight,
                        isNarrow && styles.workoutCardRightNarrow,
                      ]}
                    >
                      {item.isToday ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Start Session ${item.title}`}
                          onPress={() => handleStartSession(item)}
                          style={({ pressed }) => [
                            styles.startSessionBtn,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <Ionicons
                            name="play"
                            size={13}
                            color="#FFFFFF"
                            style={{ marginRight: 6 }}
                          />
                          <Text style={styles.startSessionBtnText}>Start Session</Text>
                        </Pressable>
                      ) : (
                        <View
                          style={styles.scheduledLockedBadge}
                          accessibilityLabel={`Scheduled for ${item.fullDateLabel}`}
                        >
                          <Ionicons
                            name="lock-closed-outline"
                            size={13}
                            color={mutedText}
                            style={{ marginRight: 5 }}
                          />
                          <Text style={styles.scheduledLockedText}>
                            {item.relativeBadge === "TOMORROW"
                              ? "Starts Tomorrow"
                              : `Starts ${item.monthShort} ${item.dayNumber}`}
                          </Text>
                        </View>
                      )}

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Reschedule ${item.title}`}
                        onPress={() => openRescheduleModal(item)}
                        style={({ pressed }) => [
                          styles.rescheduleBtn,
                          pressed && styles.btnPressed,
                        ]}
                      >
                        <Ionicons
                          name="calendar-outline"
                          size={14}
                          color={colors.ink}
                          style={{ marginRight: 6 }}
                        />
                        <Text style={styles.rescheduleBtnText}>Reschedule</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Skip ${item.title}`}
                        onPress={() => handleSkipWorkout(item.key)}
                        style={({ pressed }) => [
                          styles.deleteIconBtn,
                          pressed && styles.btnPressed,
                        ]}
                      >
                        <Ionicons name="trash-outline" size={16} color={mutedText} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptySessionBox}>
              <Ionicons name="calendar-outline" size={30} color={mutedText} />
              <Text style={styles.emptySessionTitle}>No upcoming workouts scheduled</Text>
              <Text style={styles.emptySessionText}>
                Open My Workouts to select a weekly split or check your trainer&apos;s plan.
              </Text>
              {dismissedCount > 0 ? (
                <Pressable onPress={handleRestoreSkipped} style={styles.restoreBtn}>
                  <Text style={styles.restoreBtnText}>Restore skipped workouts</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      )}

      {/* 4. SECTION 2: COMPLETED WORKOUTS (STRICTLY REAL DATA) */}
      {activeTab !== "classes" && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderLine}>
            <View style={styles.sectionTitleWithIcon}>
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color="#34C759"
                style={{ marginRight: 8 }}
              />
              <Text style={styles.sectionTitleText}>Completed Workouts</Text>
            </View>
            <Text style={styles.sectionSubCount}>
              {`${completedItems.length} completed`}
            </Text>
          </View>

          {completedItems.length > 0 ? (
            <View style={styles.workoutCardsList}>
              {completedItems.map((item) => (
                <View
                  key={item.key}
                  style={[styles.completedCard, isNarrow && styles.workoutScheduleCardNarrow]}
                >
                  <View style={styles.completedCardLeft}>
                    <View style={styles.greenCheckSquare}>
                      <Ionicons name="checkmark" size={18} color="#34C759" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.completedTitle}>{item.title}</Text>
                      <Text style={styles.completedSubtitle}>
                        {`${item.dateLabel} • ${item.caloriesKcal} kcal burned • ${item.durationMinutes} mins`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.completedCardRight}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`View Summary for ${item.title}`}
                      onPress={() => setSelectedCompletedSummary(item)}
                      style={({ pressed }) => [
                        styles.viewSummaryBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.viewSummaryBtnText}>View Summary</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Repeat ${item.title}`}
                      onPress={() => {
                        if (item.workoutPlanUuid) {
                          navigation.navigate("MemberWorkoutSession", {
                            workoutPlanUuid: item.workoutPlanUuid,
                          });
                        } else {
                          navigation.navigate("MemberWorkout");
                        }
                      }}
                      style={({ pressed }) => [
                        styles.repeatWorkoutBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.repeatWorkoutBtnText}>Repeat Workout</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptySessionBox}>
              <Text style={styles.emptySessionText}>
                No completed workouts logged yet. Start an upcoming workout above to record your session.
              </Text>
            </View>
          )}
        </View>
      )}

      {/* 5. SECTION 3: GYM CLASSES */}
      {activeTab !== "workouts" && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderLine}>
            <View>
              <View style={styles.sectionTitleWithIcon}>
                <Ionicons
                  name="people-outline"
                  size={18}
                  color="#007AFF"
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.sectionTitleText}>Gym Classes</Text>
              </View>
              <Text style={styles.sectionSubtitle}>
                Join group fitness sessions led by gym coaches
              </Text>
            </View>
            <View style={styles.countBadgePill}>
              <Text style={styles.countBadgeText}>{`${mappedClasses.length} Available`}</Text>
            </View>
          </View>

          {mappedClasses.length === 0 ? (
            <View style={styles.emptyClassesContainer}>
              <Ionicons name="calendar-outline" size={38} color={mutedText} />
              <Text style={styles.emptyClassesTitle}>No gym classes available right now</Text>
              <Text style={styles.emptyClassesSubtitle}>
                Check back later for newly scheduled group classes.
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.classesGridRow,
                isNarrow && styles.classesGridRowNarrow,
              ]}
            >
              {mappedClasses.map((item) => (
                <View key={item.id} style={styles.classCard}>
                  <View style={styles.classCardTopRow}>
                    <View style={[styles.classTagPill, { backgroundColor: item.tagBg }]}>
                      <Text style={[styles.classTagText, { color: item.tagColor }]}>
                        {item.tag}
                      </Text>
                    </View>

                    <View style={styles.spotsRow}>
                      <Ionicons
                        name={item.spotsAlert ? "flame" : "people-outline"}
                        size={13}
                        color={item.spotsAlert ? "#E91E63" : mutedText}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={[
                          styles.spotsText,
                          item.spotsAlert && { color: "#E91E63" },
                        ]}
                      >
                        {item.spotsLeft}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.classCardBody}>
                    <Text style={styles.classTitle}>{item.title}</Text>
                    <Text numberOfLines={2} style={styles.classDescription}>
                      {item.description}
                    </Text>
                  </View>

                  <View style={styles.classMetaRow}>
                    <View style={styles.metaItem}>
                      <Ionicons
                        name="person-outline"
                        size={13}
                        color={item.coachColor}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={styles.metaText}>{item.coach}</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons
                        name="time-outline"
                        size={13}
                        color={mutedText}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={styles.metaText}>{item.time}</Text>
                    </View>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.booked ? "Cancel Booking" : "Book Class"}
                    onPress={() => handleToggleBookClass(item)}
                    style={({ pressed }) => [
                      styles.bookClassActionBtn,
                      item.booked && styles.bookClassActionBtnActive,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bookClassActionBtnText,
                        item.booked && styles.bookClassActionBtnTextActive,
                      ]}
                    >
                      {item.booked ? "✓ Booked" : "Book Class"}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* 6. MODAL: VIEW WORKOUT SUMMARY (REAL COMPLETED SESSION DATA) */}
      <Modal
        visible={selectedCompletedSummary !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedCompletedSummary(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Workout Summary</Text>
              <Pressable onPress={() => setSelectedCompletedSummary(null)}>
                <Ionicons name="close" size={20} color={mutedText} />
              </Pressable>
            </View>

            {selectedCompletedSummary ? (
              <View style={styles.modalBody}>
                <Text style={styles.summaryWorkoutTitle}>
                  {selectedCompletedSummary.title}
                </Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Completed On:</Text>
                  <Text style={styles.summaryVal}>{selectedCompletedSummary.dateLabel}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Calories Burned:</Text>
                  <Text style={[styles.summaryVal, { color: "#E91E63" }]}>
                    {`${selectedCompletedSummary.caloriesKcal} kcal`}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Duration:</Text>
                  <Text style={styles.summaryVal}>
                    {`${selectedCompletedSummary.durationMinutes} minutes`}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Focus:</Text>
                  <Text style={styles.summaryVal}>{selectedCompletedSummary.focus}</Text>
                </View>
              </View>
            ) : null}

            <Pressable
              onPress={() => setSelectedCompletedSummary(null)}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* 7. MODAL: RESCHEDULE WORKOUT (PER-SESSION DATE + TIME PICKER) */}
      <Modal
        visible={rescheduleTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRescheduleTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reschedule Workout</Text>
              <Pressable onPress={() => setRescheduleTarget(null)}>
                <Ionicons name="close" size={20} color={mutedText} />
              </Pressable>
            </View>

            <Text style={styles.rescheduleSubtitle}>
              {`Choose a new date and time for ${rescheduleTarget?.title || "your workout"}:`}
            </Text>

            <Text style={styles.modalFieldLabel}>DATE</Text>
            <View style={styles.timeSlotsGrid}>
              {rescheduleDateChoices.map((choice) => {
                const active = selectedRescheduleDate === choice.iso;
                return (
                  <Pressable
                    key={choice.iso}
                    accessibilityRole="button"
                    accessibilityLabel={`Select date ${choice.label}`}
                    onPress={() => setSelectedRescheduleDate(choice.iso)}
                    style={[
                      styles.timeSlotPill,
                      active && styles.timeSlotPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeSlotText,
                        active && styles.timeSlotTextActive,
                      ]}
                    >
                      {choice.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.modalFieldLabel}>TIME</Text>
            <View style={styles.timeSlotsGrid}>
              {DEFAULT_TIME_SLOTS.map((t) => {
                const active = selectedRescheduleTime === t;
                return (
                  <Pressable
                    key={t}
                    accessibilityRole="button"
                    accessibilityLabel={`Select time ${t}`}
                    onPress={() => setSelectedRescheduleTime(t)}
                    style={[
                      styles.timeSlotPill,
                      active && styles.timeSlotPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeSlotText,
                        active && styles.timeSlotTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm Reschedule"
              onPress={handleConfirmReschedule}
              style={styles.modalPrimaryBtn}
            >
              <Text style={styles.modalPrimaryBtnText}>Confirm Reschedule</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

// --------------------------------------------------------------------------
// STYLESHEET (Universal Adaptive Light & Dark Theme)
// --------------------------------------------------------------------------
const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const bg = colors.background;
  const cardBg = colors.surface;
  const insetBg = isDark ? "rgba(255, 255, 255, 0.06)" : "#F2F2F7";
  const border = colors.border;
  const subtleBorder = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.07)";
  const modalBackdropBg = isDark ? "rgba(0, 0, 0, 0.75)" : "rgba(0, 0, 0, 0.45)";
  const ink = colors.ink;
  const muted = isDark ? "rgba(255, 255, 255, 0.68)" : "rgba(28, 28, 30, 0.68)";
  const cardShadow = isDark
    ? {}
    : {
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.045,
        shadowRadius: 8,
        elevation: 1,
      };
  const noOutline = { outlineStyle: "none" } as any;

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

    // 1. Header Bar
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 20,
      gap: 16,
    },
    headerRowNarrow: {
      flexDirection: "column",
      alignItems: "stretch",
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    backButton: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: cardBg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      ...noOutline,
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
      marginTop: 2,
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
      fontWeight: "600",
    },
    bookClassBtn: {
      height: 40,
      borderRadius: 20,
      backgroundColor: cardBg,
      borderWidth: 1,
      borderColor: "rgba(233, 30, 99, 0.35)",
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      ...noOutline,
    },
    bookClassBtnText: {
      color: ink,
      fontSize: 13,
      fontWeight: "700",
    },
    addWorkoutBtn: {
      height: 40,
      borderRadius: 20,
      backgroundColor: "#E91E63",
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      ...noOutline,
    },
    addWorkoutBtnText: {
      color: "#FFFFFF",
      fontSize: 13,
      fontWeight: "700",
    },
    avatarCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: "#E91E63",
      alignItems: "center",
      justifyContent: "center",
      ...noOutline,
    },
    avatarText: {
      color: "#FFFFFF",
      fontSize: 15,
      fontWeight: "700",
    },

    // 2. Filter Bar
    filterBarRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 22,
      gap: 16,
    },
    filterBarRowNarrow: {
      flexDirection: "column",
      alignItems: "flex-start",
      gap: 10,
    },
    filterTabsPillBox: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: cardBg,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      padding: 4,
      gap: 2,
    },
    filterTab: {
      paddingHorizontal: 16,
      paddingVertical: 7,
      borderRadius: 16,
      ...noOutline,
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
      fontWeight: "700",
    },
    restoreChipBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 16,
      backgroundColor: "rgba(233, 30, 99, 0.1)",
      borderWidth: 1,
      borderColor: "rgba(233, 30, 99, 0.25)",
      ...noOutline,
    },

    // 3. Section Blocks Common
    sectionBlock: {
      marginBottom: 28,
    },
    sectionHeaderLine: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
    },
    sectionTitleWithIcon: {
      flexDirection: "row",
      alignItems: "center",
    },
    sectionTitleText: {
      fontSize: 17,
      fontWeight: "800",
      color: ink,
    },
    sectionSubtitle: {
      fontSize: 12.5,
      color: muted,
      marginTop: 2,
    },
    sectionSubCount: {
      fontSize: 12.5,
      fontWeight: "600",
      color: muted,
    },
    workoutCardsList: {
      gap: 12,
    },

    // Upcoming Workouts Card (cleanly separated with Date Tile + Date/Time Chip)
    workoutScheduleCard: {
      backgroundColor: cardBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      padding: 18,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      ...cardShadow,
    },
    workoutScheduleCardNarrow: {
      flexDirection: "column",
      alignItems: "stretch",
    },
    workoutScheduleCardToday: {
      borderColor: "rgba(233, 30, 99, 0.35)",
    },
    workoutCardLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      flex: 1,
      minWidth: 0,
    },
    dateTileBox: {
      width: 54,
      height: 58,
      borderRadius: 14,
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    dateTileBoxToday: {
      backgroundColor: "rgba(233, 30, 99, 0.12)",
      borderColor: "rgba(233, 30, 99, 0.32)",
    },
    dateTileMonth: {
      fontSize: 10.5,
      fontWeight: "800",
      color: muted,
      letterSpacing: 0.6,
    },
    dateTileMonthToday: {
      color: "#E91E63",
    },
    dateTileDay: {
      fontSize: 20,
      fontWeight: "800",
      color: ink,
      lineHeight: 24,
    },
    dateTileDayToday: {
      color: "#E91E63",
    },
    workoutCopyBox: {
      gap: 4,
      flex: 1,
      minWidth: 0,
    },
    workoutTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
    },
    workoutMainTitle: {
      fontSize: 16.5,
      fontWeight: "800",
      color: ink,
      letterSpacing: -0.2,
    },
    upcomingPill: {
      backgroundColor: insetBg,
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: border,
    },
    todayPill: {
      backgroundColor: "rgba(233, 30, 99, 0.14)",
      borderColor: "rgba(233, 30, 99, 0.3)",
    },
    upcomingPillText: {
      color: muted,
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.4,
    },
    todayPillText: {
      color: "#E91E63",
    },
    sourcePill: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 8,
      borderWidth: 1,
    },
    sourcePillTrainer: {
      backgroundColor: "rgba(52, 199, 89, 0.12)",
      borderColor: "rgba(52, 199, 89, 0.3)",
    },
    sourcePillDefault: {
      backgroundColor: "rgba(0, 122, 255, 0.12)",
      borderColor: "rgba(0, 122, 255, 0.28)",
    },
    sourcePillText: {
      fontSize: 10,
      fontWeight: "700",
    },
    sourcePillTextTrainer: {
      color: "#34C759",
    },
    sourcePillTextDefault: {
      color: "#007AFF",
    },
    workoutFocusText: {
      fontSize: 12.5,
      fontWeight: "500",
      color: muted,
    },
    workoutMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 4,
      flexWrap: "wrap",
    },
    dateTimeChip: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "rgba(233, 30, 99, 0.14)" : "rgba(233, 30, 99, 0.08)",
      borderRadius: 8,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    dateTimeChipText: {
      fontSize: 12,
      fontWeight: "700",
      color: ink,
    },
    metaItem: {
      flexDirection: "row",
      alignItems: "center",
    },
    metaText: {
      fontSize: 12,
      fontWeight: "500",
      color: muted,
    },
    metaDot: {
      color: muted,
      fontSize: 12,
    },
    workoutCardRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    workoutCardRightNarrow: {
      flexWrap: "wrap",
      justifyContent: "flex-start",
    },
    startSessionBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "#E91E63",
      paddingHorizontal: 16,
      height: 38,
      borderRadius: 19,
      ...noOutline,
    },
    startSessionBtnText: {
      color: "#FFFFFF",
      fontSize: 12.5,
      fontWeight: "700",
    },
    scheduledLockedBadge: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      height: 38,
      borderRadius: 19,
    },
    scheduledLockedText: {
      color: muted,
      fontSize: 12,
      fontWeight: "600",
    },
    rescheduleBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 14,
      height: 38,
      borderRadius: 19,
      ...noOutline,
    },
    rescheduleBtnText: {
      color: ink,
      fontSize: 12.5,
      fontWeight: "600",
    },
    deleteIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      ...noOutline,
    },
    emptySessionBox: {
      backgroundColor: cardBg,
      borderRadius: 18,
      padding: 24,
      alignItems: "center",
      gap: 6,
      borderWidth: 1,
      borderColor: border,
      ...cardShadow,
    },
    emptySessionTitle: {
      color: ink,
      fontSize: 15,
      fontWeight: "700",
      marginTop: 4,
    },
    emptySessionText: {
      color: muted,
      fontSize: 13,
      textAlign: "center",
    },
    restoreBtn: {
      marginTop: 8,
    },
    restoreBtnText: {
      color: "#E91E63",
      fontSize: 12.5,
      fontWeight: "700",
    },

    // Completed Workouts Card
    completedCard: {
      backgroundColor: cardBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      padding: 18,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      ...cardShadow,
    },
    completedCardLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      flex: 1,
    },
    greenCheckSquare: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: "rgba(52, 199, 89, 0.14)",
      borderWidth: 1,
      borderColor: "rgba(52, 199, 89, 0.3)",
      alignItems: "center",
      justifyContent: "center",
    },
    completedTitle: {
      fontSize: 15.5,
      fontWeight: "700",
      color: ink,
    },
    completedSubtitle: {
      fontSize: 12.5,
      color: muted,
      marginTop: 3,
    },
    completedCardRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    viewSummaryBtn: {
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 15,
      height: 36,
      borderRadius: 18,
      justifyContent: "center",
      ...noOutline,
    },
    viewSummaryBtnText: {
      color: ink,
      fontSize: 12.5,
      fontWeight: "600",
    },
    repeatWorkoutBtn: {
      backgroundColor: "rgba(52, 199, 89, 0.12)",
      borderWidth: 1,
      borderColor: "rgba(52, 199, 89, 0.35)",
      paddingHorizontal: 15,
      height: 36,
      borderRadius: 18,
      justifyContent: "center",
      ...noOutline,
    },
    repeatWorkoutBtnText: {
      color: "#34C759",
      fontSize: 12.5,
      fontWeight: "700",
    },

    // Gym Classes Section
    countBadgePill: {
      backgroundColor: cardBg,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: border,
    },
    countBadgeText: {
      color: ink,
      fontSize: 12,
      fontWeight: "700",
    },
    classesGridRow: {
      flexDirection: "row",
      gap: 16,
      flexWrap: "wrap",
    },
    classesGridRowNarrow: {
      flexDirection: "column",
    },
    classCard: {
      flex: 1,
      minWidth: 260,
      backgroundColor: cardBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      padding: 18,
      justifyContent: "space-between",
      ...cardShadow,
    },
    classCardTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    classTagPill: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 6,
    },
    classTagText: {
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 0.4,
    },
    spotsRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    spotsText: {
      fontSize: 12,
      fontWeight: "600",
      color: muted,
    },
    classCardBody: {
      marginVertical: 4,
    },
    classTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: ink,
      marginBottom: 4,
    },
    classDescription: {
      fontSize: 12.5,
      color: muted,
      lineHeight: 18,
    },
    classMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 12,
      marginBottom: 14,
      gap: 8,
    },
    bookClassActionBtn: {
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      paddingVertical: 10,
      alignItems: "center",
      justifyContent: "center",
      ...noOutline,
    },
    bookClassActionBtnActive: {
      backgroundColor: "rgba(52, 199, 89, 0.14)",
      borderColor: "rgba(52, 199, 89, 0.4)",
    },
    bookClassActionBtnText: {
      color: ink,
      fontSize: 13,
      fontWeight: "700",
    },
    bookClassActionBtnTextActive: {
      color: "#34C759",
    },
    emptyClassesContainer: {
      backgroundColor: cardBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      paddingVertical: 32,
      alignItems: "center",
      justifyContent: "center",
      ...cardShadow,
    },
    emptyClassesTitle: {
      fontSize: 15.5,
      fontWeight: "700",
      color: ink,
      marginTop: 10,
    },
    emptyClassesSubtitle: {
      fontSize: 13,
      color: muted,
      marginTop: 4,
    },

    // Modals Common
    modalBackdrop: {
      flex: 1,
      backgroundColor: modalBackdropBg,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    modalContent: {
      width: "100%",
      maxWidth: 440,
      backgroundColor: cardBg,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: border,
      padding: 22,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 14,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: ink,
    },
    modalBody: {
      gap: 12,
      marginBottom: 20,
    },
    summaryWorkoutTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: "#34C759",
      marginBottom: 4,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: subtleBorder,
      paddingBottom: 8,
    },
    summaryLabel: {
      fontSize: 13,
      color: muted,
    },
    summaryVal: {
      fontSize: 13,
      fontWeight: "600",
      color: ink,
    },
    modalPrimaryBtn: {
      backgroundColor: "#E91E63",
      paddingVertical: 12,
      borderRadius: 14,
      alignItems: "center",
      ...noOutline,
    },
    modalPrimaryBtnText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "700",
    },

    // Reschedule specifics
    rescheduleSubtitle: {
      fontSize: 13,
      color: muted,
      marginBottom: 14,
    },
    modalFieldLabel: {
      fontSize: 11,
      fontWeight: "800",
      color: muted,
      letterSpacing: 0.7,
      marginBottom: 8,
    },
    timeSlotsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 16,
    },
    timeSlotPill: {
      backgroundColor: insetBg,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      ...noOutline,
    },
    timeSlotPillActive: {
      borderColor: "#E91E63",
      backgroundColor: "rgba(233, 30, 99, 0.14)",
    },
    timeSlotText: {
      color: ink,
      fontSize: 12,
      fontWeight: "500",
    },
    timeSlotTextActive: {
      color: "#E91E63",
      fontWeight: "700",
    },
    btnPressed: {
      opacity: 0.82,
    },
  });
};

export { MemberScheduleScreenView as MemberClassesScreenView };
