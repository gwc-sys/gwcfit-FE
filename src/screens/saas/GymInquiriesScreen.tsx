import type * as React from "react";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { existingMemberOnboardingApi } from "../../services/api/existingMemberOnboarding";
import { memberInquiriesApi } from "../../services/api/operations";
import { useAuthStore } from "../../store/useAuthStore";
import type { MemberInquiry } from "../../types/saas";
import {
  buildInvitationShareUrl,
  getRememberedInvitationToken,
  rememberInvitationToken,
} from "../../utils/invitationLinkCache";
import { GymInquiriesScreenView } from "./GymInquiriesScreen.presentation";

export type InquiryFilter = "all" | "new" | "contacted" | "closed" | "invited" | "joined";

export type DirectInquiryInviteResult = {
  inquiryId: string;
  invitationId: string;
  token: string;
  inviteUrl: string;
  recipientLabel: string;
};

export function useGymInquiriesScreenPresentation() {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const user = useAuthStore((state) => state.user);
  const navigation = useNavigation<any>();
  const [filter, setFilter] = useState<InquiryFilter>("all");
  const [search, setSearch] = useState("");
  const [goal, setGoal] = useState("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "name">("newest");
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [lastSentInvite, setLastSentInvite] = useState<DirectInquiryInviteResult | null>(null);
  const queryClient = useQueryClient();

  const inquiries = useQuery({
    queryKey: ["member-inquiries"],
    queryFn: ({ signal }) => memberInquiriesApi.list(signal),
    enabled: hasPermission("manage_members"),
    // Public gym-page submissions happen in a different browser app. Polling
    // keeps this owner CRM and its total in sync without aggressive request bursts.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof memberInquiriesApi.update>[1] }) =>
      memberInquiriesApi.update(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["member-inquiries"] }),
  });

  const create = useMutation({
    mutationFn: memberInquiriesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["member-inquiries"] }),
  });

  const sendDirectInvite = useMutation({
    mutationFn: async (item: MemberInquiry) => {
      const cleanPhone = (item.phone || "").trim();
      if (!cleanPhone) {
        throw new Error("Add a mobile number for this inquiry before sending a join link.");
      }
      const created = await existingMemberOnboardingApi.createInvite({
        phone: cleanPhone,
        invited_name: item.full_name.trim() || undefined,
        expires_in_hours: 168,
      });
      if (item.status === "new") {
        await memberInquiriesApi.update(item.id, { status: "contacted" }).catch(() => undefined);
      }
      return { item, created };
    },
    onSuccess: ({ item, created }) => {
      const saved = rememberInvitationToken({
        invitationId: created.id,
        token: created.token,
        inviteUrl: created.invite_url,
        userId: user?.id,
        gymId: user?.gym_id,
      });
      setLastSentInvite({
        inquiryId: item.id,
        invitationId: created.id,
        token: saved.token,
        inviteUrl: saved.inviteUrl,
        recipientLabel: item.phone ? `${item.full_name} • ${item.phone}` : item.full_name,
      });
      void queryClient.invalidateQueries({ queryKey: ["member-inquiries"] });
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["existing-member-claims"] });
    },
  });

  const openInvitationsForInquiry = (item: MemberInquiry) => {
    setSelectedInquiryId(null);
    navigation.navigate("Invitations", {
      prefillPhone: (item.phone || "").trim(),
      prefillName: (item.full_name || "").trim(),
      prefillEmail: (item.email || "").trim(),
      prefillInquiryId: item.id,
      prefillMode: "existing_member",
      prefillNonce: Date.now(),
    });
  };

  const openMemberClaimsForInquiry = (item: MemberInquiry) => {
    const remembered = item.invitation_id
      ? getRememberedInvitationToken({
          invitationId: item.invitation_id,
          userId: user?.id,
          gymId: user?.gym_id,
        })
      : null;
    const directMatch = lastSentInvite?.inquiryId === item.id ? lastSentInvite : null;
    const token = directMatch?.token || remembered?.token || undefined;
    const inviteUrl = token
      ? directMatch?.inviteUrl || remembered?.inviteUrl || buildInvitationShareUrl(token)
      : undefined;

    let initialTab:
      | "pending_review"
      | "clarification_requested"
      | "approved"
      | "rejected"
      | "all"
      | "invitation_codes" = "all";
    if (item.claim_status === "approved") {
      initialTab = "approved";
    } else if (item.claim_status === "pending_review") {
      initialTab = "pending_review";
    } else if (item.claim_status === "clarification_requested") {
      initialTab = "clarification_requested";
    } else if (item.claim_status === "rejected") {
      initialTab = "rejected";
    } else if (item.invitation_sent && item.invitation_status === "active") {
      initialTab = "invitation_codes";
    } else if (directMatch) {
      initialTab = "invitation_codes";
    }

    setSelectedInquiryId(null);
    navigation.navigate("MemberClaims", {
      invitationId: directMatch?.invitationId || item.invitation_id || undefined,
      token,
      inviteUrl,
      recipientLabel: item.phone ? `${item.full_name} • ${item.phone}` : item.full_name,
      searchQuery: (item.phone || item.full_name || "").trim(),
      initialTab,
    });
  };

  const selectedInquiry = useMemo(
    () => (inquiries.data ?? []).find((item) => item.id === selectedInquiryId) ?? null,
    [inquiries.data, selectedInquiryId],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...(inquiries.data ?? [])]
      .filter((item) => {
        const matchesFilter =
          filter === "all" ||
          (filter === "invited"
            ? Boolean(item.invitation_sent && !item.member_joined)
            : filter === "joined"
              ? Boolean(item.member_joined)
              : item.status === filter);
        const matchesGoal = goal === "all" || item.primary_goal === goal;
        const matchesNeedle =
          !needle ||
          [item.full_name, item.phone, item.email, item.message, item.primary_goal, item.onboarding_stage]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(needle);
        return matchesFilter && matchesGoal && matchesNeedle;
      })
      .sort((a, b) =>
        sort === "name"
          ? a.full_name.localeCompare(b.full_name)
          : sort === "oldest"
            ? +new Date(a.created_at) - +new Date(b.created_at)
            : +new Date(b.created_at) - +new Date(a.created_at),
      );
  }, [filter, goal, inquiries.data, search, sort]);

  const totals = useMemo(() => {
    const list = inquiries.data ?? [];
    return {
      all: list.length,
      new: list.filter((i) => i.status === "new").length,
      contacted: list.filter((i) => i.status === "contacted").length,
      closed: list.filter((i) => i.status === "closed").length,
      invited: list.filter((i) => Boolean(i.invitation_sent && !i.member_joined)).length,
      joined: list.filter((i) => Boolean(i.member_joined)).length,
    };
  }, [inquiries.data]);

  return {
    kind: "view1" as const,
    props: {
      hasPermission: hasPermission("manage_members"),
      inquiries,
      visible,
      totals,
      filter,
      setFilter,
      search,
      setSearch,
      goal,
      setGoal,
      sort,
      setSort,
      update,
      create,
      selectedInquiry,
      selectedInquiryId,
      setSelectedInquiryId,
      sendDirectInvite,
      lastSentInvite,
      clearLastSentInvite: () => setLastSentInvite(null),
      openInvitationsForInquiry,
      openMemberClaimsForInquiry,
    },
  };
}

export function GymInquiriesScreen(...args: Parameters<typeof useGymInquiriesScreenPresentation>): React.JSX.Element {
  return <GymInquiriesScreenView model={useGymInquiriesScreenPresentation(...args)} />;
}
