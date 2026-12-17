import type * as React from "react";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { ExistingMemberClaimsScreenView } from "./ExistingMemberClaimsScreen.presentation";
import { createClaimsStyles } from "./ExistingMemberClaimsScreen.styles";
import { membershipPlansApi } from "../../services/api/operations";
import { invitationApi } from "../../services/api/invitations";
import {
  existingMemberOnboardingApi,
  type ExistingMemberClaim,
} from "../../services/api/existingMemberOnboarding";
import { getApiErrorMessage } from "../../services/api/client";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import {
  buildInvitationReferenceCode,
  buildInvitationShareUrl,
  formatInvitationRecipient,
  getRememberedInvitationToken,
  listRememberedInvitationTokens,
  rememberInvitationToken,
} from "../../utils/invitationLinkCache";

export type ShareableMemberInviteItem = {
  id: string;
  recipientLabel: string;
  secondaryLabel: string | null;
  status: string;
  expiresAt: string | null;
  code: string | null;
  shareUrl: string | null;
  isLiveToken: boolean;
  referenceCode: string;
};

export function useExistingMemberClaimsScreenPresentation() {
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const user = useAuthStore((state) => state.user);
  const styles = useMemo(() => createClaimsStyles(colors), [colors]);
  const queryClient = useQueryClient();

  const routeParams = (route?.params ?? {}) as {
    invitationId?: string;
    token?: string;
    inviteUrl?: string;
    recipientLabel?: string;
    searchQuery?: string;
    initialTab?:
      | "pending_review"
      | "clarification_requested"
      | "approved"
      | "rejected"
      | "all"
      | "invitation_codes";
  };

  const hasInviteRouteContext = Boolean(routeParams.invitationId || routeParams.token?.trim());

  const [filter, setFilter] = useState<
    "pending_review" | "clarification_requested" | "approved" | "rejected" | "all" | "invitation_codes"
  >(routeParams.initialTab || (hasInviteRouteContext ? "invitation_codes" : "pending_review"));
  const [search, setSearch] = useState(routeParams.searchQuery ?? "");
  const [activeModal, setActiveModal] = useState<"approve" | "clarify" | "reject" | null>(null);
  const [selectedClaim, setSelectedClaim] = useState<ExistingMemberClaim | null>(null);
  const [clarificationText, setClarificationText] = useState("");
  const [rejectionText, setRejectionText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"success" | "error">("success");
  const [tokenVersion, setTokenVersion] = useState(0);

  useEffect(() => {
    if (routeParams.initialTab) {
      setFilter(routeParams.initialTab);
    } else if (routeParams.invitationId || routeParams.token?.trim()) {
      setFilter("invitation_codes");
    }
    if (typeof routeParams.searchQuery === "string") {
      setSearch(routeParams.searchQuery);
    }
  }, [routeParams.invitationId, routeParams.token, routeParams.initialTab, routeParams.searchQuery]);

  const [approveDraft, setApproveDraft] = useState({
    planId: "",
    joinDate: "",
    expiryDate: "",
    amountDollars: "0.00",
  });

  const claimsFilterForApi = filter === "invitation_codes" ? "all" : filter;

  const claimsQuery = useQuery({
    queryKey: ["existing-member-claims", claimsFilterForApi],
    queryFn: () => existingMemberOnboardingApi.listClaims(claimsFilterForApi),
  });

  const allClaimsQuery = useQuery({
    queryKey: ["existing-member-claims", "all"],
    queryFn: () => existingMemberOnboardingApi.listClaims("all"),
  });

  const plansQuery = useQuery({
    queryKey: ["membership-plans"],
    queryFn: () => membershipPlansApi.list(),
  });

  const invitationsQuery = useQuery({
    queryKey: ["invitations"],
    queryFn: invitationApi.list,
  });

  const reissueInvitation = useMutation({
    mutationFn: (invitationId: string) => invitationApi.reissue(invitationId, 168),
    onSuccess: (fresh) => {
      rememberInvitationToken({
        invitationId: fresh.id,
        token: fresh.token,
        userId: user?.id,
        gymId: user?.gym_id,
      });
      setTokenVersion((v) => v + 1);
      setNoticeTone("success");
      setNotice("Fresh invitation code & shareable link generated.");
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
    },
    onError: (err) => {
      setNoticeTone("error");
      setNotice(getApiErrorMessage(err));
    },
  });

  const isInvitationActive = (inv: { status?: string | null; expires_at?: string | null }) => {
    if (inv.status !== "active") return false;
    if (inv.expires_at) {
      const expMs = Date.parse(inv.expires_at);
      if (!Number.isNaN(expMs) && expMs <= Date.now()) return false;
    }
    return true;
  };

  const serverInvitesById = useMemo(() => {
    const map = new Map<string, (typeof invitationsQuery.data extends Array<infer T> | undefined ? T : never)>();
    for (const inv of invitationsQuery.data ?? []) {
      map.set(inv.id, inv);
    }
    return map;
  }, [invitationsQuery.data]);

  const shareableInvitations = useMemo<ShareableMemberInviteItem[]>(() => {
    void tokenVersion;
    const byId = new Map<string, ShareableMemberInviteItem>();
    const rememberedList = listRememberedInvitationTokens({
      userId: user?.id,
      gymId: user?.gym_id,
    });
    const rememberedById = new Map(rememberedList.map((entry) => [entry.invitationId, entry]));
    const hasServerData = Array.isArray(invitationsQuery.data);

    // 1. Pinned active invitation passed via route params (only if active)
    if (routeParams.token?.trim() || routeParams.invitationId) {
      const id = routeParams.invitationId || "latest-route-invite";
      const serverMatch = routeParams.invitationId ? serverInvitesById.get(routeParams.invitationId) : undefined;
      const allowRouteInvite = serverMatch
        ? serverMatch.role === "member" && isInvitationActive(serverMatch)
        : !hasServerData || Boolean(routeParams.token?.trim());

      if (allowRouteInvite) {
        const remembered = routeParams.invitationId ? rememberedById.get(routeParams.invitationId) : null;
        const code = routeParams.token?.trim() || remembered?.token || null;
        const shareUrl = code
          ? buildInvitationShareUrl(code, routeParams.inviteUrl || remembered?.inviteUrl)
          : null;
        const recipient = serverMatch ? formatInvitationRecipient(serverMatch) : null;
        byId.set(id, {
          id,
          recipientLabel: recipient?.primary || routeParams.recipientLabel || "Active Member Invitation",
          secondaryLabel: recipient?.secondary ?? null,
          status: "active",
          expiresAt: serverMatch?.expires_at ?? null,
          code,
          shareUrl,
          isLiveToken: Boolean(code),
          referenceCode: buildInvitationReferenceCode({ id, role: "member" }),
        });
      }
    }

    // 2. Strictly ACTIVE member invitations from backend
    const activeMemberInvites = (invitationsQuery.data ?? []).filter(
      (inv) => inv.role === "member" && isInvitationActive(inv),
    );
    for (const inv of activeMemberInvites) {
      const remembered = rememberedById.get(inv.id);
      const rawToken = inv.token?.trim() || remembered?.token || null;
      const recipient = formatInvitationRecipient(inv);
      const shareUrl = rawToken
        ? remembered?.inviteUrl || buildInvitationShareUrl(rawToken)
        : null;
      byId.set(inv.id, {
        id: inv.id,
        recipientLabel: recipient.primary,
        secondaryLabel: recipient.secondary,
        status: inv.status,
        expiresAt: inv.expires_at,
        code: rawToken,
        shareUrl,
        isLiveToken: Boolean(rawToken),
        referenceCode: buildInvitationReferenceCode(inv),
      });
    }

    // 3. Locally remembered tokens only before server data loads (never re-add used/revoked/expired invites)
    if (!hasServerData) {
      for (const entry of rememberedList) {
        if (byId.has(entry.invitationId)) continue;
        byId.set(entry.invitationId, {
          id: entry.invitationId,
          recipientLabel: "Member Invitation",
          secondaryLabel: null,
          status: "active",
          expiresAt: null,
          code: entry.token,
          shareUrl: entry.inviteUrl || buildInvitationShareUrl(entry.token),
          isLiveToken: true,
          referenceCode: buildInvitationReferenceCode({ id: entry.invitationId, role: "member" }),
        });
      }
    }

    return Array.from(byId.values());
  }, [
    invitationsQuery.data,
    routeParams.invitationId,
    routeParams.inviteUrl,
    routeParams.recipientLabel,
    routeParams.token,
    serverInvitesById,
    tokenVersion,
    user?.gym_id,
    user?.id,
  ]);

  const filteredShareableInvitations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shareableInvitations;
    return shareableInvitations.filter((inv) =>
      [
        inv.recipientLabel,
        inv.secondaryLabel ?? "",
        inv.code ?? "",
        inv.referenceCode,
        inv.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [shareableInvitations, search]);

  const resolveClaimInvite = (claim: ExistingMemberClaim) => {
    void tokenVersion;
    const serverMatch = serverInvitesById.get(claim.invitation_id);
    if (!serverMatch || !isInvitationActive(serverMatch)) {
      return null;
    }
    const remembered = getRememberedInvitationToken({
      invitationId: claim.invitation_id,
      userId: user?.id,
      gymId: user?.gym_id,
    });
    const code = serverMatch.token?.trim() || remembered?.token || null;
    const shareUrl = code ? remembered?.inviteUrl || buildInvitationShareUrl(code) : null;
    return {
      invitationId: claim.invitation_id,
      code,
      shareUrl,
      isLiveToken: Boolean(code),
      referenceCode: buildInvitationReferenceCode({ id: claim.invitation_id, role: "member" }),
    };
  };

  const allClaims = allClaimsQuery.data ?? [];
  const stats = useMemo(() => {
    return {
      pending: allClaims.filter((c) => c.status === "pending_review").length,
      clarification: allClaims.filter((c) => c.status === "clarification_requested").length,
      approved: allClaims.filter((c) => c.status === "approved").length,
      rejected: allClaims.filter((c) => c.status === "rejected").length,
    };
  }, [allClaims]);

  const reviewMutation = useMutation({
    mutationFn: ({ claimId, payload }: { claimId: string; payload: any }) =>
      existingMemberOnboardingApi.reviewClaim(claimId, payload),
    onSuccess: (updated) => {
      setActiveModal(null);
      setSelectedClaim(null);
      setClarificationText("");
      setRejectionText("");
      const actionLabel =
        updated.status === "approved"
          ? "Membership claim approved and member activated!"
          : updated.status === "clarification_requested"
          ? "Clarification request sent to member."
          : "Claim was rejected.";
      setNoticeTone("success");
      setNotice(actionLabel);
      void queryClient.invalidateQueries({ queryKey: ["existing-member-claims"] });
      void queryClient.invalidateQueries({ queryKey: ["members"] });
      void queryClient.invalidateQueries({ queryKey: ["member-inquiries"] });
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
    },
    onError: (err) => {
      setNoticeTone("error");
      setNotice(getApiErrorMessage(err));
    },
  });

  const toIsoDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const computeEndDateForPlan = (startIso: string, planId: string) => {
    const plan = (plansQuery.data ?? []).find((p) => p.id === planId);
    const duration = plan?.duration_days ?? 30;
    const parts = startIso.split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return startIso;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + Math.max(1, duration) - 1);
    return toIsoDate(d);
  };

  const openApproveModal = (claim: ExistingMemberClaim) => {
    setSelectedClaim(claim);
    const resolvedPlanId = claim.membership_plan_id || (plansQuery.data?.[0]?.id ?? "");
    const startIso = claim.original_join_date || toIsoDate(new Date());
    const matchedPlan = (plansQuery.data ?? []).find((p) => p.id === resolvedPlanId);
    const computedEnd = resolvedPlanId
      ? computeEndDateForPlan(startIso, resolvedPlanId)
      : claim.claimed_expiry_date;
    const amountCents =
      claim.amount_paid_cents > 0 ? claim.amount_paid_cents : (matchedPlan?.price_cents ?? 0);
    setApproveDraft({
      planId: resolvedPlanId,
      joinDate: startIso,
      expiryDate: computedEnd || claim.claimed_expiry_date,
      amountDollars: (amountCents / 100).toFixed(2),
    });
    setActiveModal("approve");
  };

  const updateApproveDraft: React.Dispatch<React.SetStateAction<typeof approveDraft>> = (updater) => {
    setApproveDraft((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      const planChanged = next.planId !== prev.planId;
      const startChanged = next.joinDate !== prev.joinDate;
      const expiryManuallyEdited = next.expiryDate !== prev.expiryDate;

      if ((planChanged || startChanged) && !expiryManuallyEdited && /^\d{4}-\d{2}-\d{2}$/.test(next.joinDate)) {
        const matchedPlan = (plansQuery.data ?? []).find((p) => p.id === next.planId);
        return {
          ...next,
          expiryDate: computeEndDateForPlan(next.joinDate, next.planId),
          amountDollars:
            planChanged && matchedPlan
              ? (matchedPlan.price_cents / 100).toFixed(2)
              : next.amountDollars,
        };
      }
      return next;
    });
  };

  const openClarifyModal = (claim: ExistingMemberClaim) => {
    setSelectedClaim(claim);
    setClarificationText(claim.clarification_notes || "");
    setActiveModal("clarify");
  };

  const openRejectModal = (claim: ExistingMemberClaim) => {
    setSelectedClaim(claim);
    setRejectionText(claim.rejection_reason || "");
    setActiveModal("reject");
  };

  const closeModal = () => {
    setActiveModal(null);
    setSelectedClaim(null);
  };

  const confirmApprove = () => {
    if (!selectedClaim) return;
    const amountCents = Math.round(parseFloat(approveDraft.amountDollars || "0") * 100);
    reviewMutation.mutate({
      claimId: selectedClaim.id,
      payload: {
        decision: "approve",
        verified_plan_id: approveDraft.planId || undefined,
        verified_join_date: approveDraft.joinDate || undefined,
        verified_expiry_date: approveDraft.expiryDate || undefined,
        verified_amount_cents: isNaN(amountCents) ? undefined : amountCents,
      },
    });
  };

  const confirmClarify = () => {
    if (!selectedClaim) return;
    reviewMutation.mutate({
      claimId: selectedClaim.id,
      payload: {
        decision: "request_clarification",
        clarification_notes: clarificationText.trim(),
      },
    });
  };

  const confirmReject = () => {
    if (!selectedClaim) return;
    reviewMutation.mutate({
      claimId: selectedClaim.id,
      payload: {
        decision: "reject",
        rejection_reason: rejectionText.trim() || undefined,
      },
    });
  };

  const rawClaims = claimsQuery.data ?? [];
  const claims = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawClaims;
    return rawClaims.filter((c) =>
      [
        c.claimed_name,
        c.claimed_phone,
        c.claimed_email ?? "",
        c.membership_plan_name ?? "",
        c.verified_plan_name ?? "",
        c.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rawClaims, search]);
  const plans = plansQuery.data ?? [];

  const goBackToInvitations = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else {
      navigation?.navigate?.("Invitations");
    }
  };

  return {
    kind: "view1" as const,
    props: {
      styles,
      colors,
      gymDisplayName: user?.gym_name?.trim() || "ZD Fitness",
      filter,
      setFilter,
      search,
      setSearch,
      claims,
      claimsQuery,
      invitationsQuery,
      stats,
      shareableInvitations: filteredShareableInvitations,
      totalShareableInvitations: shareableInvitations.length,
      resolveClaimInvite,
      reissueInvitation,
      activeModal,
      selectedClaim,
      approveDraft,
      setApproveDraft: updateApproveDraft,
      clarificationText,
      setClarificationText,
      rejectionText,
      setRejectionText,
      plans,
      openApproveModal,
      openClarifyModal,
      openRejectModal,
      closeModal,
      confirmApprove,
      confirmClarify,
      confirmReject,
      reviewMutation,
      notice,
      noticeTone,
      setNotice,
      navigation,
      goBackToInvitations,
    },
  };
}

export function ExistingMemberClaimsScreen(
  ...args: Parameters<typeof useExistingMemberClaimsScreenPresentation>
): React.JSX.Element {
  return <ExistingMemberClaimsScreenView model={useExistingMemberClaimsScreenPresentation(...args)} />;
}
