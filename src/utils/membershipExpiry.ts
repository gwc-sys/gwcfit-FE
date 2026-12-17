export const EXPIRY_REMINDER_WINDOW_DAYS = 7;

export type MembershipExpiryStatus =
  | "active"
  | "expiring_soon"
  | "expires_today"
  | "expired"
  | "unassigned";

export type MembershipExpiryInput = {
  dashboard?: {
    membership_plan_name?: string | null;
    membership_status?: string | null;
    membership_start_date?: string | null;
    membership_expiry_date?: string | null;
    days_remaining?: number | null;
  } | null;
  membership?: {
    membership_plan_name?: string | null;
    status?: string | null;
    start_date?: string | null;
    expiry_date?: string | null;
    days_remaining?: number | null;
  } | null;
  profile?: {
    membership_plan_name?: string | null;
    membership_status?: string | null;
  } | null;
  /** Optional YYYY-MM-DD override for deterministic unit testing */
  todayIso?: string | null;
};

export type MembershipExpirySummary = {
  planName: string;
  hasPlan: boolean;
  expiryDateIso: string | null;
  formattedExpiryDate: string;
  daysRemaining: number;
  status: MembershipExpiryStatus;
  badgeLabel: string;
  expiryLineText: string;
  countdownText: string;
  reminderText: string | null;
  isReminderWindow: boolean;
  showRenewCta: boolean;
  ctaLabel: string;
  accentColor: string;
  softBgColor: string;
  borderColor: string;
};

const MONTHS_SHORT = [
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

function parseIsoCalendarDate(value?: string | null): { y: number; m: number; d: number } | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isInteger(y) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d };
}

export function formatMembershipExpiryDate(value?: string | null): string {
  const parts = parseIsoCalendarDate(value);
  if (!parts) {
    return value && typeof value === "string" && value.trim() ? value.trim() : "Not set";
  }
  return `${MONTHS_SHORT[parts.m - 1]} ${parts.d}, ${parts.y}`;
}

export function computeInclusiveDaysRemaining(
  expiryDateIso?: string | null,
  todayIso?: string | null,
): number | null {
  const end = parseIsoCalendarDate(expiryDateIso);
  if (!end) return null;

  let startParts = parseIsoCalendarDate(todayIso);
  if (!startParts) {
    const now = new Date();
    startParts = {
      y: now.getFullYear(),
      m: now.getMonth() + 1,
      d: now.getDate(),
    };
  }

  const endUtc = Date.UTC(end.y, end.m - 1, end.d);
  const todayUtc = Date.UTC(startParts.y, startParts.m - 1, startParts.d);
  const diffDays = Math.round((endUtc - todayUtc) / 86_400_000);
  return Math.max(diffDays + 1, 0);
}

/**
 * Pure presentation summary for the Member Summary screen's Membership Plan Expiry card.
 * Uses strictly the 8-color mobile palette accents (#34C759, #E91E63, #FF3B30, #007AFF).
 */
export function computeMembershipExpirySummary(
  input: MembershipExpiryInput,
): MembershipExpirySummary {
  const rawPlanName =
    input.membership?.membership_plan_name ??
    input.dashboard?.membership_plan_name ??
    input.profile?.membership_plan_name ??
    null;
  const planName =
    typeof rawPlanName === "string" && rawPlanName.trim().length > 0
      ? rawPlanName.trim()
      : "No Active Plan";
  const hasPlan = planName !== "No Active Plan";

  const rawExpiry =
    input.membership?.expiry_date ??
    input.dashboard?.membership_expiry_date ??
    null;
  const expiryDateIso =
    typeof rawExpiry === "string" && rawExpiry.trim().length > 0 ? rawExpiry.trim() : null;
  const formattedExpiryDate = expiryDateIso ? formatMembershipExpiryDate(expiryDateIso) : "Not set";

  const rawStatus = String(
    input.membership?.status ??
      input.dashboard?.membership_status ??
      input.profile?.membership_status ??
      "",
  )
    .trim()
    .toLowerCase();

  const backendDays =
    typeof input.membership?.days_remaining === "number" &&
    Number.isFinite(input.membership.days_remaining)
      ? Math.max(0, Math.round(input.membership.days_remaining))
      : typeof input.dashboard?.days_remaining === "number" &&
          Number.isFinite(input.dashboard.days_remaining)
        ? Math.max(0, Math.round(input.dashboard.days_remaining))
        : null;

  const computedDays = computeInclusiveDaysRemaining(expiryDateIso, input.todayIso);
  const daysRemaining =
    input.todayIso && computedDays !== null
      ? computedDays
      : backendDays !== null
        ? backendDays
        : computedDays ?? 0;

  if (!expiryDateIso) {
    if (rawStatus === "expired") {
      return {
        planName,
        hasPlan,
        expiryDateIso: null,
        formattedExpiryDate: "Expired",
        daysRemaining: 0,
        status: "expired",
        badgeLabel: "Expired",
        expiryLineText: "Membership expired",
        countdownText: "Renew your membership plan to restore gym access",
        reminderText: null,
        isReminderWindow: false,
        showRenewCta: true,
        ctaLabel: "Renew",
        accentColor: "#FF3B30",
        softBgColor: "rgba(255, 59, 48, 0.14)",
        borderColor: "rgba(255, 59, 48, 0.35)",
      };
    }

    return {
      planName,
      hasPlan,
      expiryDateIso: null,
      formattedExpiryDate: "Not set",
      daysRemaining: 0,
      status: "unassigned",
      badgeLabel: hasPlan ? "Active" : "No Plan",
      expiryLineText: hasPlan ? "Expiry date not set" : "No active membership expiry date",
      countdownText: hasPlan
        ? "View your membership details & payment history"
        : "Choose or renew a membership plan to track expiry",
      reminderText: null,
      isReminderWindow: false,
      showRenewCta: !hasPlan,
      ctaLabel: hasPlan ? "View Plan" : "Explore Plans",
      accentColor: "#007AFF",
      softBgColor: "rgba(0, 122, 255, 0.14)",
      borderColor: "rgba(0, 122, 255, 0.32)",
    };
  }

  if (rawStatus === "expired" || daysRemaining <= 0) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso,
      formattedExpiryDate,
      daysRemaining: 0,
      status: "expired",
      badgeLabel: "Expired",
      expiryLineText: `Expired on ${formattedExpiryDate}`,
      countdownText: "Renew now to continue uninterrupted gym access",
      reminderText: null,
      isReminderWindow: false,
      showRenewCta: true,
      ctaLabel: "Renew Now",
      accentColor: "#FF3B30",
      softBgColor: "rgba(255, 59, 48, 0.14)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    };
  }

  if (daysRemaining === 1) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso,
      formattedExpiryDate,
      daysRemaining: 1,
      status: "expires_today",
      badgeLabel: "Expires Today",
      expiryLineText: `Expires on ${formattedExpiryDate}`,
      countdownText: "Last day of your plan — renew today",
      reminderText: "Daily expiry reminders active",
      isReminderWindow: true,
      showRenewCta: true,
      ctaLabel: "Renew Now",
      accentColor: "#FF3B30",
      softBgColor: "rgba(255, 59, 48, 0.14)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    };
  }

  if (daysRemaining <= EXPIRY_REMINDER_WINDOW_DAYS) {
    return {
      planName,
      hasPlan: true,
      expiryDateIso,
      formattedExpiryDate,
      daysRemaining,
      status: "expiring_soon",
      badgeLabel: `${daysRemaining} days left`,
      expiryLineText: `Expires on ${formattedExpiryDate}`,
      countdownText: `${daysRemaining} days remaining — renew soon`,
      reminderText: "Daily expiry reminders active",
      isReminderWindow: true,
      showRenewCta: true,
      ctaLabel: "Renew",
      accentColor: "#E91E63",
      softBgColor: "rgba(233, 30, 99, 0.14)",
      borderColor: "rgba(233, 30, 99, 0.35)",
    };
  }

  return {
    planName,
    hasPlan: true,
    expiryDateIso,
    formattedExpiryDate,
    daysRemaining,
    status: "active",
    badgeLabel: "Active",
    expiryLineText: `Expires on ${formattedExpiryDate}`,
    countdownText: `${daysRemaining} days remaining`,
    reminderText: null,
    isReminderWindow: false,
    showRenewCta: false,
    ctaLabel: "View Plan",
    accentColor: "#34C759",
    softBgColor: "rgba(52, 199, 89, 0.14)",
    borderColor: "rgba(52, 199, 89, 0.35)",
  };
}
