import type { ActivityNotificationPreferences } from "../types/member";

export type NotificationCategoryKey =
  | "step_goal_achieved"
  | "calorie_goal_achieved"
  | "distance_goal_achieved"
  | "activity_reminder"
  | "inactivity_reminder"
  | "workout_reminder"
  | "weekly_summary"
  | "membership_expiry"
  | "gym_announcements";

export const FITNESS_NOTIFICATION_CATEGORIES: ReadonlyArray<{
  key: NotificationCategoryKey;
  title: string;
  description: string;
}> = [
  {
    key: "step_goal_achieved",
    title: "Daily Step Goal Achieved",
    description: "Celebrate once per day when you hit your step goal.",
  },
  {
    key: "calorie_goal_achieved",
    title: "Daily Calorie Goal Achieved",
    description: "Alert once per day when you reach your active kcal target.",
  },
  {
    key: "distance_goal_achieved",
    title: "Daily Distance Goal Achieved",
    description: "Notify when your walking or running distance goal is met.",
  },
  {
    key: "activity_reminder",
    title: "Daily Activity Reminders",
    description: "Gentle nudge at your chosen reminder time if goals remain open.",
  },
  {
    key: "inactivity_reminder",
    title: "Inactivity Reminders",
    description: "Optional stretch & movement reminder during quiet stretches.",
  },
  {
    key: "workout_reminder",
    title: "Workout Reminders",
    description: "Upcoming scheduled workouts and booked gym classes.",
  },
  {
    key: "weekly_summary",
    title: "Weekly Fitness Summaries",
    description: "End-of-week recap of steps, distance, active kcal, and streak.",
  },
  {
    key: "membership_expiry",
    title: "Membership Expiry Alerts",
    description: "Renewal reminders before your gym membership expires.",
  },
  {
    key: "gym_announcements",
    title: "Gym Announcements",
    description: "Important schedule updates and messages from your gym.",
  },
];

export const DEFAULT_ACTIVITY_NOTIFICATION_PREFS: ActivityNotificationPreferences = {
  step_goal_achieved: true,
  calorie_goal_achieved: true,
  distance_goal_achieved: true,
  activity_reminder: true,
  inactivity_reminder: false,
  workout_reminder: true,
  weekly_summary: true,
  membership_expiry: true,
  gym_announcements: true,
  reminder_time: "18:00",
  quiet_start: "22:00",
  quiet_end: "07:00",
  timezone: null,
};

function parseMinutesOfDay(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function isWithinQuietHours(
  nowMinutesOfDay: number,
  quietStart?: string | null,
  quietEnd?: string | null,
): boolean {
  const start = parseMinutesOfDay(quietStart);
  const end = parseMinutesOfDay(quietEnd);
  if (start === null || end === null || start === end) return false;
  if (start < end) {
    return nowMinutesOfDay >= start && nowMinutesOfDay < end;
  }
  // Wraps midnight (e.g., 22:00 -> 07:00)
  return nowMinutesOfDay >= start || nowMinutesOfDay < end;
}

/**
 * Determines whether a local/push fitness notification should be delivered.
 * Strictly blocks delivery without OS permission, when category is disabled,
 * during quiet hours, or if the same daily event key has already been delivered.
 */
export function shouldDeliverActivityNotification(params: {
  osPermissionGranted: boolean;
  category: NotificationCategoryKey;
  preferences: ActivityNotificationPreferences;
  eventKey: string;
  sentEventKeys: ReadonlySet<string>;
  nowMinutesOfDay: number;
}): boolean {
  if (!params.osPermissionGranted) return false;
  if (!params.preferences[params.category]) return false;
  if (params.sentEventKeys.has(params.eventKey)) return false;
  if (
    isWithinQuietHours(
      params.nowMinutesOfDay,
      params.preferences.quiet_start,
      params.preferences.quiet_end,
    )
  ) {
    return false;
  }
  return true;
}
