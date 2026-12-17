import type { MemberMembership } from "../types/member";
import type { AuthUser, GymSoftwareSubscription, PlanRestrictionReason } from "../types/saas";
import { computeInclusiveDaysRemaining } from "./membershipExpiry";

export type PlanAccessMode = "none" | "member_activation_only" | "owner_activation_only";

export type LockedModuleOption = {
  key: string;
  label: string;
  icon: string;
};

export type PlanAccessState = {
  isRestricted: boolean;
  mode: PlanAccessMode;
  reason: PlanRestrictionReason | null;
  expiryDateIso: string | null;
  title: string;
  description: string;
  disabledModules: readonly LockedModuleOption[];
};

export const LOCKED_MEMBER_MODULES: readonly LockedModuleOption[] = [
  { key: "MemberHome", label: "Summary", icon: "pulse-outline" },
  { key: "MemberWorkout", label: "Workouts", icon: "barbell-outline" },
  { key: "MemberMealPlan", label: "Nutrition", icon: "nutrition-outline" },
  { key: "MemberAttendance", label: "Pass & Check-In", icon: "qr-code-outline" },
  { key: "MemberProfileHome", label: "Profile & Goals", icon: "person-outline" },
];

export const LOCKED_OWNER_MODULES: readonly LockedModuleOption[] = [
  { key: "Dashboard", label: "Dashboard", icon: "grid-outline" },
  { key: "Workflows", label: "Pass & Attendance", icon: "qr-code-outline" },
  { key: "Directory", label: "Members & Staff", icon: "people-outline" },
  { key: "Reports", label: "Payments & Reports", icon: "card-outline" },
  { key: "Profile", label: "Gym Settings", icon: "settings-outline" },
];

export function normalizePlanRestrictionReason(value?: string | null): PlanRestrictionReason | null {
  if (!value || typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (
    normalized === "member_plan_expired" ||
    normalized === "member_pending_approval" ||
    normalized === "gym_plan_expired" ||
    normalized === "gym_plan_unpaid"
  ) {
    return normalized;
  }
  return null;
}

function isMemberMembershipExpiredSnapshot(
  membership: Pick<MemberMembership, "status" | "expiry_date" | "days_remaining"> | null | undefined,
  todayIso?: string | null,
): { known: boolean; expired: boolean; expiryDateIso: string | null } {
  if (!membership) {
    return { known: false, expired: false, expiryDateIso: null };
  }
  const expiryIso =
    typeof membership.expiry_date === "string" && membership.expiry_date.trim()
      ? membership.expiry_date.trim()
      : null;
  const status = String(membership.status ?? "").trim().toLowerCase();

  if (expiryIso) {
    const computedDays = computeInclusiveDaysRemaining(expiryIso, todayIso);
    const days =
      todayIso && computedDays !== null
        ? computedDays
        : typeof membership.days_remaining === "number" && Number.isFinite(membership.days_remaining)
          ? Math.max(0, Math.round(membership.days_remaining))
          : computedDays ?? 0;
    return {
      known: true,
      expired: status === "expired" || days <= 0,
      expiryDateIso: expiryIso,
    };
  }

  return {
    known: true,
    expired: status === "expired",
    expiryDateIso: null,
  };
}

function isOwnerSubscriptionExpiredSnapshot(
  subscription: Pick<GymSoftwareSubscription, "status" | "current_period_ends_at"> | null | undefined,
  nowMs: number,
): { known: boolean; reason: PlanRestrictionReason | null; expiryDateIso: string | null } {
  if (!subscription) {
    return { known: false, reason: null, expiryDateIso: null };
  }
  const status = String(subscription.status ?? "").trim().toLowerCase();
  const rawEnd = subscription.current_period_ends_at ?? null;
  const expiryDateIso =
    typeof rawEnd === "string" && rawEnd.trim().length >= 10 ? rawEnd.trim().slice(0, 10) : null;

  if (status === "past_due") {
    return { known: true, reason: "gym_plan_unpaid", expiryDateIso };
  }
  if (status === "expired" || status === "cancelled" || status === "canceled") {
    return { known: true, reason: "gym_plan_expired", expiryDateIso };
  }
  if (rawEnd) {
    const parsed = Date.parse(rawEnd);
    if (!Number.isNaN(parsed) && parsed <= nowMs) {
      return { known: true, reason: "gym_plan_expired", expiryDateIso };
    }
  }
  return { known: true, reason: null, expiryDateIso };
}

/**
 * Computes whether the logged-in Member or Gym Owner must be locked exclusively
 * to the Membership / Plan Activation window, and automatically clears the lock
 * once reactivation / resubscription makes the plan active again.
 */
export function resolvePlanAccessState(params: {
  user: AuthUser | null | undefined;
  memberMembership?: Pick<MemberMembership, "status" | "expiry_date" | "days_remaining"> | null;
  ownerSubscription?: Pick<GymSoftwareSubscription, "status" | "current_period_ends_at"> | null;
  todayIso?: string | null;
  nowMs?: number;
}): PlanAccessState {
  const { user, memberMembership, ownerSubscription, todayIso, nowMs = Date.now() } = params;
  const unrestricted: PlanAccessState = {
    isRestricted: false,
    mode: "none",
    reason: null,
    expiryDateIso: null,
    title: "",
    description: "",
    disabledModules: [],
  };

  if (!user) return unrestricted;

  if (user.role === "member") {
    const liveStatus = String(memberMembership?.status ?? "").trim().toLowerCase();
    const isLivePendingApproval =
      liveStatus === "pending_payment" || liveStatus === "pending_approval" || liveStatus === "pending";
    const isServerPendingApproval =
      Boolean(user.access_restricted) && user.restriction_reason === "member_pending_approval";

    if (isLivePendingApproval || (!memberMembership && isServerPendingApproval)) {
      return {
        isRestricted: true,
        mode: "member_activation_only",
        reason: "member_pending_approval",
        expiryDateIso: null,
        title: "Account Pending Activation",
        description:
          "Your account is created and signed in, but all gym features are locked until your payment is verified and approved by the gym owner or reception. Complete payment below or check back after front-desk approval.",
        disabledModules: LOCKED_MEMBER_MODULES,
      };
    }

    const live = isMemberMembershipExpiredSnapshot(memberMembership, todayIso);
    const serverRestricted =
      Boolean(user.access_restricted) && user.restriction_reason === "member_plan_expired";

    // Live membership snapshot is authoritative when available so reactivation unlocks immediately.
    const isExpired = live.known ? live.expired : serverRestricted;
    if (!isExpired) return unrestricted;

    return {
      isRestricted: true,
      mode: "member_activation_only",
      reason: "member_plan_expired",
      expiryDateIso: live.expiryDateIso ?? user.plan_expiry_date ?? null,
      title: "Membership Plan Expired",
      description:
        "All other features are disabled until your gym membership is reactivated or renewed. Choose a plan below to restore full access.",
      disabledModules: LOCKED_MEMBER_MODULES,
    };
  }

  if (user.role === "gym_owner") {
    const serverReason = user.access_restricted
      ? normalizePlanRestrictionReason(user.restriction_reason)
      : null;
    const live = isOwnerSubscriptionExpiredSnapshot(ownerSubscription, nowMs);

    // For gym owners, server `/auth/me` also enforces payment_grace & gym.status;
    // keep locked if EITHER server says restricted OR live subscription is expired.
    const effectiveReason: PlanRestrictionReason | null =
      serverReason === "gym_plan_expired" || serverReason === "gym_plan_unpaid"
        ? serverReason
        : live.reason;

    if (!effectiveReason) return unrestricted;

    const isUnpaid = effectiveReason === "gym_plan_unpaid";
    return {
      isRestricted: true,
      mode: "owner_activation_only",
      reason: effectiveReason,
      expiryDateIso: live.expiryDateIso ?? user.plan_expiry_date ?? null,
      title: isUnpaid ? "Platform Payment Overdue" : "Gym Platform Plan Expired",
      description: isUnpaid
        ? "Gym management modules are temporarily disabled until your platform balance is cleared and reactivated."
        : "Your PulseFit platform plan has expired. Only this Plan Activation window is available until your subscription is renewed.",
      disabledModules: LOCKED_OWNER_MODULES,
    };
  }

  return unrestricted;
}
