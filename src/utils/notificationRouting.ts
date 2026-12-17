import type { MemberNotification } from "../types/member";
import type { AppNotification, PermissionCode, RoleName } from "../types/saas";

export type NotificationRouteTarget = {
  route: string;
  params?: Record<string, unknown>;
  label: string;
};

const DIRECT_MEMBER_ROUTES: Record<string, string> = {
  MemberMembership: "Membership & Billing",
  MemberWorkout: "Workouts",
  MemberMealPlan: "Nutrition & Meals",
  MemberTrainer: "My Trainer",
  MemberClasses: "Schedule & Classes",
  MemberGoals: "Goals",
  MemberRewards: "Rewards",
  MemberSupport: "Support",
  MemberSettings: "Settings",
};

const TAB_MEMBER_ROUTES: Record<string, string> = {
  MemberHome: "Summary",
  MemberAttendance: "Gym Pass & Attendance",
  MemberProfileHome: "Profile",
};

/**
 * Resolves any Member notification (from payload.route, notification_type, title, or body)
 * to the exact registered Member navigation screen for Web or Mobile.
 */
export function resolveMemberNotificationTarget(
  notification: Pick<MemberNotification, "notification_type" | "title" | "body" | "payload">,
  platformOS: string = "web",
): NotificationRouteTarget {
  const payload = (notification.payload ?? {}) as Record<string, unknown>;
  const explicit = String(payload.route || payload.screen || "").trim();

  if (explicit && explicit !== "MemberNotifications" && explicit !== "Notifications") {
    if (explicit === "MemberProgress") {
      return platformOS === "web"
        ? { route: "AppTabs", params: { screen: "MemberProgress" }, label: "Progress" }
        : { route: "MemberProgress", label: "Progress" };
    }
    if (explicit in DIRECT_MEMBER_ROUTES) {
      return { route: explicit, label: DIRECT_MEMBER_ROUTES[explicit] };
    }
    if (explicit in TAB_MEMBER_ROUTES) {
      return {
        route: "AppTabs",
        params: { screen: explicit },
        label: TAB_MEMBER_ROUTES[explicit],
      };
    }
  }

  const type = String(notification.notification_type || "").toLowerCase();
  const text = `${type} ${notification.title || ""} ${notification.body || ""}`.toLowerCase();

  // 1. Nutrition / Meal / Diet / Water reminders
  if (
    type.includes("meal") ||
    type.includes("diet") ||
    type.includes("water") ||
    type.includes("nutrition") ||
    /\b(meal|diet|nutrition|water|hydrat|calorie|macro|breakfast|lunch|dinner|snack|protein)\b/.test(text)
  ) {
    return { route: "MemberMealPlan", label: "Nutrition & Meals" };
  }

  // 2. Membership expiry / renewal / billing / payment / receipt
  if (
    type.includes("membership") ||
    type.includes("payment") ||
    type.includes("invoice") ||
    type.includes("billing") ||
    /\b(membership|expir|renew|payment|paid|receipt|invoice|bill|subscription|due)\b/.test(text)
  ) {
    return { route: "MemberMembership", label: "Membership & Billing" };
  }

  // 3. Attendance / Check-in / Pass / QR / RFID
  if (
    type.includes("attendance") ||
    type.includes("checkin") ||
    type.includes("check_in") ||
    /\b(check-in|check in|checked in|checked out|attendance|rfid|qr pass|gym access)\b/.test(text)
  ) {
    return {
      route: "AppTabs",
      params: { screen: "MemberAttendance" },
      label: "Gym Pass & Attendance",
    };
  }

  // 4. Classes / Schedule / Bookings
  if (
    type.includes("class") ||
    type.includes("schedule") ||
    /\b(class|booking|booked|schedule|announcement|event|spin|yoga|hiit)\b/.test(text)
  ) {
    return { route: "MemberClasses", label: "Schedule & Classes" };
  }

  // 5. Workouts / Training / Exercise / Warmup
  if (
    type.includes("workout") ||
    type.includes("exercise") ||
    /\b(workout|exercise|training|warmup|warm-up|session|sets|reps|burned|post-workout)\b/.test(text)
  ) {
    return { route: "MemberWorkout", label: "Workouts" };
  }

  // 6. Trainer / Coach / Review / Feedback
  if (
    type.includes("trainer") ||
    type.includes("coach") ||
    /\b(trainer|coach|feedback|review|assigned coach)\b/.test(text)
  ) {
    return { route: "MemberTrainer", label: "My Trainer" };
  }

  // 7. Goals / Daily Activity / Steps / Rings
  if (
    type.includes("goal") ||
    type.includes("activity") ||
    /\b(goal|step|ring|streak|move|active energy|distance)\b/.test(text)
  ) {
    return { route: "MemberGoals", label: "Goals" };
  }

  // 8. Progress / Weight / BMI / Body Composition
  if (
    type.includes("progress") ||
    /\b(progress|weight|bmi|body fat|measurement)\b/.test(text)
  ) {
    return platformOS === "web"
      ? { route: "AppTabs", params: { screen: "MemberProgress" }, label: "Progress" }
      : { route: "MemberProgress", label: "Progress" };
  }

  // 9. Rewards / Badges / Perks / Points
  if (
    type.includes("reward") ||
    type.includes("badge") ||
    /\b(reward|badge|perk|points|challenge|achievement)\b/.test(text)
  ) {
    return { route: "MemberRewards", label: "Rewards" };
  }

  // 10. Support / Help / Ticket
  if (
    type.includes("support") ||
    type.includes("ticket") ||
    /\b(support|ticket|inquiry|help desk|reply)\b/.test(text)
  ) {
    return { route: "MemberSupport", label: "Support" };
  }

  // 11. Security / Account / Password / Settings
  if (
    type.includes("security") ||
    type.includes("password") ||
    /\b(password|security|login|account|settings)\b/.test(text)
  ) {
    return { route: "MemberSettings", label: "Settings" };
  }

  return {
    route: "AppTabs",
    params: { screen: "MemberHome" },
    label: "Summary",
  };
}

/**
 * Resolves any Staff / Owner / Trainer notification to an authorized screen target.
 */
export function resolveStaffNotificationTarget(
  notification: Pick<AppNotification, "route" | "category" | "title" | "body" | "resource_id">,
  userRole: RoleName | string | undefined,
  hasPermission: (code: PermissionCode) => boolean,
): NotificationRouteTarget | null {
  const canOpen = (route: string): boolean => {
    if (route === "Payments") return hasPermission("manage_payments");
    if (route === "Invitations" || route === "Inquiries") {
      return userRole === "gym_owner" || hasPermission("manage_members");
    }
    if (route === "MemberList" || route === "MemberProfile") {
      return userRole === "trainer" || hasPermission("manage_members");
    }
    if (route === "WorkoutPlans") return hasPermission("manage_workouts");
    if (route === "DietPlans") return hasPermission("manage_diet_plans");
    if (route === "Attendance") return hasPermission("manage_attendance");
    if (route === "Reports") return hasPermission("manage_reports");
    if (route === "Profile" || route === "Settings") return true;
    return false;
  };

  const labels: Record<string, string> = {
    Payments: "Payments",
    Invitations: "Invitations",
    Inquiries: "Inquiries",
    MemberList: "Members",
    MemberProfile: "Member Profile",
    WorkoutPlans: "Workout Plans",
    DietPlans: "Diet Plans",
    Attendance: "Attendance",
    Reports: "Reports",
    Profile: "Account & Ratings",
    Settings: "Settings",
  };

  const explicit = String(notification.route || "").trim();
  if (explicit && explicit !== "Notifications" && canOpen(explicit)) {
    if (explicit === "MemberProfile" && notification.resource_id) {
      return {
        route: "MemberProfile",
        params: { memberId: notification.resource_id },
        label: "Member Profile",
      };
    }
    return { route: explicit, label: labels[explicit] || explicit };
  }

  const text = `${notification.category || ""} ${notification.title || ""} ${notification.body || ""}`.toLowerCase();

  if (/\b(payment|invoice|receipt|billing|paid|subscription|renewal|due)\b/.test(text) && canOpen("Payments")) {
    return { route: "Payments", label: "Payments" };
  }
  if (/\b(inquir|lead|trial request|demo)\b/.test(text) && canOpen("Inquiries")) {
    return { route: "Inquiries", label: "Inquiries" };
  }
  if (/\b(invit|join code|onboard)\b/.test(text) && canOpen("Invitations")) {
    return { route: "Invitations", label: "Invitations" };
  }
  if (/\b(diet|meal|nutrition|calorie|macro)\b/.test(text) && canOpen("DietPlans")) {
    return { route: "DietPlans", label: "Diet Plans" };
  }
  if (/\b(workout|exercise|training|routine)\b/.test(text) && canOpen("WorkoutPlans")) {
    return { route: "WorkoutPlans", label: "Workout Plans" };
  }
  if (/\b(attendance|check-in|check in|rfid|qr)\b/.test(text) && canOpen("Attendance")) {
    return { route: "Attendance", label: "Attendance" };
  }
  if (/\b(rating|review|feedback)\b/.test(text) && canOpen("Profile")) {
    return { route: "Profile", params: { view: "ratings" }, label: "Ratings & Feedback" };
  }
  if (/\b(member|client|expir)\b/.test(text) && canOpen("MemberList")) {
    return { route: "MemberList", label: "Members" };
  }
  if (/\b(report|revenue|analytics)\b/.test(text) && canOpen("Reports")) {
    return { route: "Reports", label: "Reports" };
  }
  if (/\b(security|password|setting)\b/.test(text) && canOpen("Settings")) {
    return { route: "Settings", label: "Settings" };
  }
  return null;
}
