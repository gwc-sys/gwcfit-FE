import type {
  DefaultWorkoutDaySlot,
  MemberWorkout,
  MemberWorkoutScheduleOverview,
  UpcomingWorkoutDaySlot,
} from "../types/member";

export type ResolvedCalendarDay = {
  key: string;
  workoutDate: string | null;
  dateLabel: string;
  day: string;
  shortDay: string;
  relativeLabel: string | null;
  source: "trainer" | "default" | "rest" | "expired";
  assignmentScope: "date" | "week" | "recurring" | "default" | "rest" | "expired";
  isToday: boolean;
  isRestDay: boolean;
  isSubscriptionValid: boolean;
  workoutPlanUuid: string | null;
  workoutKey: string | null;
  workoutTitle: string;
  focus: string;
  trainerName: string | null;
  durationMinutes: number;
  exerciseCount: number;
  completed: boolean;
};

export type CalendarWeekGroup = {
  weekIndex: number;
  weekLabel: string;
  days: ResolvedCalendarDay[];
};

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatCalendarShortDate(iso?: string | null): string {
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const monthIdx = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(dayNum)) return iso;
  return `${SHORT_MONTHS[monthIdx]} ${dayNum}`;
}

export function formatCalendarMonthYear(iso?: string | null): string {
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const monthIdx = Number(parts[1]) - 1;
  const yearNum = Number(parts[0]);
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(yearNum)) return iso;
  return `${SHORT_MONTHS[monthIdx]} ${yearNum}`;
}

export function slotKeyOf(
  slot: Pick<DefaultWorkoutDaySlot, "workout_date" | "day"> | Pick<UpcomingWorkoutDaySlot, "workout_date" | "day">,
): string {
  return slot.workout_date || slot.day;
}

export function normalizeWeeklySlot(
  slot: DefaultWorkoutDaySlot,
  hasTrainerWorkouts = false,
): ResolvedCalendarDay {
  const isExpired = slot.source === "expired" || slot.is_subscription_valid === false;
  const resolvedSource: ResolvedCalendarDay["source"] = isExpired
    ? "expired"
    : slot.is_rest_day || slot.source === "rest"
      ? "rest"
      : slot.source === "trainer"
        ? "trainer"
        : slot.source === "default"
          ? "default"
          : hasTrainerWorkouts
            ? "trainer"
            : "default";

  const resolvedScope: ResolvedCalendarDay["assignmentScope"] =
    slot.assignment_scope ??
    (resolvedSource === "expired"
      ? "expired"
      : resolvedSource === "rest"
        ? "rest"
        : resolvedSource === "default"
          ? "default"
          : "recurring");

  return {
    key: slotKeyOf(slot),
    workoutDate: slot.workout_date ?? null,
    dateLabel: slot.date_label ?? formatCalendarShortDate(slot.workout_date),
    day: slot.day,
    shortDay: slot.short_day,
    relativeLabel: slot.is_today ? "Today" : null,
    source: resolvedSource,
    assignmentScope: resolvedScope,
    isToday: Boolean(slot.is_today),
    isRestDay: Boolean(slot.is_rest_day || resolvedSource === "rest"),
    isSubscriptionValid: !isExpired,
    workoutPlanUuid: slot.workout_plan_uuid ?? null,
    workoutKey: slot.workout_key ?? null,
    workoutTitle: slot.workout_title,
    focus: slot.focus,
    trainerName: slot.trainer_name ?? null,
    durationMinutes: slot.duration_minutes ?? 0,
    exerciseCount: 0,
    completed: Boolean(slot.completed_this_week),
  };
}

export function normalizeUpcomingSlot(slot: UpcomingWorkoutDaySlot): ResolvedCalendarDay {
  const resolvedSource: ResolvedCalendarDay["source"] =
    slot.is_rest_day || slot.source === "rest"
      ? "rest"
      : slot.source === "trainer"
        ? "trainer"
        : "default";

  return {
    key: slotKeyOf(slot),
    workoutDate: slot.workout_date,
    dateLabel: slot.date_label || formatCalendarShortDate(slot.workout_date),
    day: slot.day,
    shortDay: slot.short_day,
    relativeLabel: slot.relative_label ?? (slot.is_today ? "Today" : null),
    source: resolvedSource,
    assignmentScope:
      slot.assignment_scope ??
      (resolvedSource === "rest" ? "rest" : resolvedSource === "default" ? "default" : "recurring"),
    isToday: Boolean(slot.is_today),
    isRestDay: Boolean(slot.is_rest_day || resolvedSource === "rest"),
    isSubscriptionValid: slot.is_subscription_valid !== false,
    workoutPlanUuid: slot.workout_plan_uuid ?? null,
    workoutKey: slot.workout_key ?? null,
    workoutTitle: slot.workout_title,
    focus: slot.focus,
    trainerName: slot.trainer_name ?? null,
    durationMinutes: slot.duration_minutes ?? 0,
    exerciseCount: slot.exercise_count ?? 0,
    completed: Boolean(slot.completed),
  };
}

/**
 * Resolve the single active calendar day slot based on the user's selected calendar key.
 * Defaults to Today (or the first valid slot in the viewed week when viewing a future week).
 */
export function resolveSelectedCalendarDay(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
  selectedKey: string | null,
): ResolvedCalendarDay | null {
  if (!schedule) return null;

  const weekSlots = Array.isArray(schedule.weekly_schedule)
    ? schedule.weekly_schedule.map((slot) =>
        normalizeWeeklySlot(slot, Boolean(schedule.has_trainer_workouts)),
      )
    : [];
  const upcomingSlots = Array.isArray(schedule.upcoming_days)
    ? schedule.upcoming_days.map(normalizeUpcomingSlot)
    : [];

  if (selectedKey) {
    const inWeek = weekSlots.find((s) => s.key === selectedKey || s.day === selectedKey);
    if (inWeek) return inWeek;
    const inUpcoming = upcomingSlots.find(
      (s) => s.key === selectedKey || s.workoutDate === selectedKey,
    );
    if (inUpcoming) return inUpcoming;
  }

  const todayInWeek = weekSlots.find((s) => s.isToday);
  if (todayInWeek) return todayInWeek;

  const todayInUpcoming = upcomingSlots.find((s) => s.isToday);
  if (todayInUpcoming && (schedule.week_offset ?? 0) === 0) return todayInUpcoming;

  const firstValidInWeek = weekSlots.find((s) => s.isSubscriptionValid && !s.isRestDay);
  if (firstValidInWeek) return firstValidInWeek;

  return weekSlots[0] ?? upcomingSlots[0] ?? null;
}

/**
 * Build a single continuous chronological strip of calendar days for horizontal swipe scrolling
 * (current viewed week + all valid upcoming subscription days, deduplicated and ordered by date).
 */
export function buildScrollableCalendarDays(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
): ResolvedCalendarDay[] {
  if (!schedule) return [];

  const weekSlots = Array.isArray(schedule.weekly_schedule)
    ? schedule.weekly_schedule.map((slot) =>
        normalizeWeeklySlot(slot, Boolean(schedule.has_trainer_workouts)),
      )
    : [];
  const upcomingSlots = Array.isArray(schedule.upcoming_days)
    ? schedule.upcoming_days.map(normalizeUpcomingSlot)
    : [];

  if (upcomingSlots.length === 0) {
    return weekSlots;
  }

  const byKey = new Map<string, ResolvedCalendarDay>();
  for (const slot of weekSlots) {
    byKey.set(slot.key, slot);
  }
  for (const slot of upcomingSlots) {
    const existing = byKey.get(slot.key);
    // Preserve weekly completion flag while preferring upcoming metadata (exerciseCount, relativeLabel)
    byKey.set(slot.key, existing ? { ...slot, completed: slot.completed || existing.completed } : slot);
  }

  const merged = Array.from(byKey.values());
  const allHaveDates = merged.every((d) => Boolean(d.workoutDate));
  if (allHaveDates) {
    merged.sort((a, b) => (a.workoutDate ?? "").localeCompare(b.workoutDate ?? ""));
  }
  return merged;
}

/**
 * Group valid upcoming subscription days by week so the expandable Calendar Grid
 * lets a member tap any valid day through their subscription expiry in 1 click.
 */
export function buildSubscriptionCalendarWeeks(
  schedule: MemberWorkoutScheduleOverview | null | undefined,
): CalendarWeekGroup[] {
  if (!schedule || !Array.isArray(schedule.upcoming_days) || schedule.upcoming_days.length === 0) {
    return [];
  }
  const map = new Map<number, CalendarWeekGroup>();
  for (const raw of schedule.upcoming_days) {
    const day = normalizeUpcomingSlot(raw);
    const existing = map.get(raw.week_index);
    if (existing) {
      existing.days.push(day);
    } else {
      map.set(raw.week_index, {
        weekIndex: raw.week_index,
        weekLabel: raw.week_label,
        days: [day],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.weekIndex - b.weekIndex);
}

/**
 * Find the matching MemberWorkout record for a selected calendar day,
 * optionally narrowing multi-day session arrays to the clicked day's exercises.
 */
export function resolveWorkoutForCalendarDay(
  workouts: MemberWorkout[],
  selectedDay: ResolvedCalendarDay | null,
): MemberWorkout | null {
  if (!selectedDay || selectedDay.isRestDay || !selectedDay.isSubscriptionValid) {
    return null;
  }

  let match: MemberWorkout | undefined;
  if (selectedDay.workoutPlanUuid) {
    match = workouts.find((w) => w.workout_plan_uuid === selectedDay.workoutPlanUuid);
  }
  if (!match && selectedDay.workoutKey) {
    match = workouts.find(
      (w) =>
        w.workout_type === selectedDay.workoutKey &&
        (selectedDay.source === "default" ? Boolean(w.is_default_plan) : true),
    );
  }
  if (!match && selectedDay.workoutTitle) {
    const titleLower = selectedDay.workoutTitle.trim().toLowerCase();
    match = workouts.find((w) => w.workout_plan_name.trim().toLowerCase() === titleLower);
  }
  if (!match) return null;

  // If a trainer plan carries multiple day-tagged sessions, highlight the clicked day's session in today_workout
  if (Array.isArray(match.sessions) && match.sessions.length > 1) {
    const dayLower = selectedDay.day.toLowerCase();
    const shortLower = selectedDay.shortDay.toLowerCase();
    const isoDate = selectedDay.workoutDate;
    const matchedSession = match.sessions.find((sess) => {
      if (!sess || typeof sess !== "object") return false;
      const rec = sess as Record<string, unknown>;
      if (isoDate) {
        if (typeof rec.date === "string" && rec.date.slice(0, 10) === isoDate) return true;
        if (Array.isArray(rec.dates) && rec.dates.some((d) => String(d).slice(0, 10) === isoDate)) {
          return true;
        }
      }
      const rawDay = String(rec.day ?? rec.weekday ?? "").toLowerCase();
      if (rawDay && (rawDay.includes(dayLower) || rawDay.includes(shortLower))) return true;
      if (
        Array.isArray(rec.days) &&
        rec.days.some((d) => {
          const t = String(d).toLowerCase();
          return t === dayLower || t.startsWith(shortLower);
        })
      ) {
        return true;
      }
      return false;
    });
    if (matchedSession) {
      return {
        ...match,
        today_workout: matchedSession,
      };
    }
  }

  return match;
}

export function getCalendarSourceLabel(day: ResolvedCalendarDay): string {
  if (!day.isSubscriptionValid || day.source === "expired") return "Sub Ended";
  if (day.isRestDay || day.source === "rest") return "Rest Day";
  if (day.source === "trainer") {
    if (day.assignmentScope === "date") return "Trainer · Date";
    if (day.assignmentScope === "week") return "Trainer · Week";
    return "Trainer Assigned";
  }
  return "Default Workout";
}
